-- =============================================================================
-- BridgeConnect · Round 4 (1/2) · Admin controls and automatic approval
--
-- 1. New administrator settings: posts per day, upload size limits, automatic
--    approval rules, occasion theme. Values are range-checked per key.
-- 2. Daily post limit enforced in the posts trigger (all authors).
-- 3. Upload size limits enforced on media_assets (hard cap 10 MB; the admin
--    setting can only lower it) and the public-media bucket raised to 10 MB.
-- 4. Logo and cover at registration (entity_applications.logo_path/cover_path).
-- 5. Automatic approval of low-risk applications:
--      private.application_assessment()  -> transparent score + blocking reasons
--      public.auto_review_entity_application()  (applicant calls it after submit)
--    Every approval path now goes through private.create_entity_from_application.
--    Entities record how they were verified (manual / automatic / owner) so
--    staff can spot-check automatic approvals.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Settings
-- -----------------------------------------------------------------------------
insert into public.platform_settings (key, value, description, is_public) values
  ('community.max_posts_per_day', '20',
   'Maximum community posts one account (or one organisation) may publish per day. 1–500.', true),
  ('uploads.max_avatar_mb', '2',
   'Largest profile photo or logo people may upload, in MB. 0.5–10.', true),
  ('uploads.max_image_mb', '5',
   'Largest photo people may attach to posts, listings and banners, in MB. 0.5–10.', true),
  ('uploads.max_document_mb', '10',
   'Largest verification document (PDF or photo), in MB. 1–10.', true),
  ('applications.auto_approve', 'true',
   'Approve low-risk business and organisation applications automatically, without waiting for staff.', false),
  ('applications.auto_approve_min_score', '60',
   'Score (0–100) an application needs for automatic approval. Higher is stricter.', false),
  ('applications.auto_approve_types',
   '["business", "cooperative", "community_group", "faith_organisation", "ngo"]',
   'Organisation types that may be approved automatically. Schools, health facilities and government agencies are best kept for manual review.', false),
  ('applications.auto_approve_daily_limit', '2',
   'Most automatic approvals one person can receive in 24 hours. 1–20.', false),
  ('appearance.occasion', '{"mode": "auto", "message": null}',
   'Occasion decorations: "auto" follows the holiday calendar, "off" disables them, or an occasion key forces one.', true)
on conflict (key) do nothing;

-- Range checks for numeric settings (the existing trigger keeps the JSON type stable).
create or replace function private.validate_setting_range()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  n numeric;
  ranges constant jsonb := '{
    "community.max_posts_per_day": [1, 500],
    "community.max_posts_per_hour": [1, 200],
    "community.max_comments_per_hour": [1, 500],
    "uploads.max_avatar_mb": [0.5, 10],
    "uploads.max_image_mb": [0.5, 10],
    "uploads.max_document_mb": [1, 10],
    "applications.auto_approve_min_score": [0, 100],
    "applications.auto_approve_daily_limit": [1, 20],
    "reports.auto_hide_threshold": [1, 100]
  }';
  occasion_keys constant text[] := array['auto', 'off', 'christmas', 'new_year', 'independence', 'republic_day',
    'founders_day', 'nkrumah_day', 'farmers_day', 'easter', 'eid_al_fitr', 'eid_al_adha', 'valentines',
    'mothers_day', 'fathers_day', 'womens_day', 'childrens_day'];
begin
  if ranges ? new.key then
    if jsonb_typeof(new.value) <> 'number' then
      raise exception 'Setting % must be a number', new.key using errcode = '22023';
    end if;
    n := (new.value #>> '{}')::numeric;
    if n < (ranges -> new.key ->> 0)::numeric or n > (ranges -> new.key ->> 1)::numeric then
      raise exception 'Setting % must be between % and %', new.key, ranges -> new.key ->> 0, ranges -> new.key ->> 1
        using errcode = '22023';
    end if;
  elsif new.key = 'applications.auto_approve_types' then
    if jsonb_typeof(new.value) <> 'array' or exists (
      select 1 from jsonb_array_elements_text(new.value) t(v)
      where t.v not in (select unnest(enum_range(null::public.entity_type))::text)
    ) then
      raise exception 'Unknown organisation type in automatic approval list' using errcode = '22023';
    end if;
  elsif new.key = 'appearance.occasion' then
    if jsonb_typeof(new.value) <> 'object' or not (new.value ->> 'mode' = any (occasion_keys))
       or char_length(coalesce(new.value ->> 'message', '')) > 120 then
      raise exception 'Unknown occasion or message too long' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger platform_settings_validate_range before insert or update on public.platform_settings
  for each row execute function private.validate_setting_range();

-- -----------------------------------------------------------------------------
-- 2. Daily post limit (personal and organisation posts)
-- -----------------------------------------------------------------------------
create or replace function private.prepare_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hourly_limit int := coalesce((private.setting('community.max_posts_per_hour'))::int, 10);
  daily_limit int := coalesce((private.setting('community.max_posts_per_day'))::int, 20);
  needs_approval boolean := coalesce((private.setting('community.posts_require_approval'))::boolean, false);
begin
  if tg_op = 'INSERT' then
    if new.entity_id is not null then
      new.community_id := private.entity_community(new.entity_id);
      new.status := 'published';
      if (select count(*) from public.posts
          where entity_id = new.entity_id and created_at > now() - interval '1 day') >= daily_limit then
        raise exception 'Daily posting limit reached (% posts a day). Please try again tomorrow.', daily_limit
          using errcode = '54000';
      end if;
    else
      if new.kind = 'announcement' then
        raise exception 'Announcements can only be published by verified entities'
          using errcode = '42501';
      end if;
      new.status := case when needs_approval then 'pending_review' else 'published' end;
      if (select count(*) from public.posts
          where author_id = new.author_id and entity_id is null and created_at > now() - interval '1 day') >= daily_limit then
        raise exception 'Daily posting limit reached (% posts a day). Please try again tomorrow.', daily_limit
          using errcode = '54000';
      end if;
      if (select count(*) from public.posts
          where author_id = new.author_id and created_at > now() - interval '1 hour') >= hourly_limit then
        raise exception 'Posting limit reached. Please try again later.' using errcode = '54000';
      end if;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.body is distinct from old.body or new.title is distinct from old.title then
      new.edited_at := now();
    end if;
    if new.kind = 'announcement' and new.entity_id is null then
      raise exception 'Announcements can only be published by verified entities' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- Number of posts the caller may still publish today (for the composer).
create or replace function public.my_posts_left_today(p_entity uuid default null)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, coalesce((private.setting('community.max_posts_per_day'))::int, 20) - (
    select count(*)::int from public.posts
    where created_at > now() - interval '1 day'
      and case when p_entity is null then author_id = (select auth.uid()) and entity_id is null
               else entity_id = p_entity and private.is_entity_member(p_entity) end
  ));
$$;
revoke all on function public.my_posts_left_today(uuid) from public, anon;
grant execute on function public.my_posts_left_today(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Upload limits
-- -----------------------------------------------------------------------------
update storage.buckets set file_size_limit = 10485760 where id = 'public-media';

alter table public.media_assets drop constraint if exists media_assets_size_bytes_check;
alter table public.media_assets add constraint media_assets_size_bytes_check
  check (size_bytes > 0 and size_bytes <= 10485760);

create or replace function private.enforce_media_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_mb numeric := coalesce((private.setting('uploads.max_image_mb') #>> '{}')::numeric, 5);
begin
  if new.size_bytes > max_mb * 1048576 then
    raise exception 'Photos must be % MB or smaller.', max_mb using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger media_assets_enforce_size before insert on public.media_assets
  for each row execute function private.enforce_media_size();

-- -----------------------------------------------------------------------------
-- 4. Logo and cover chosen at registration
-- -----------------------------------------------------------------------------
alter table public.entity_applications
  add column logo_path text check (logo_path ~ '^users/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  add column cover_path text check (cover_path ~ '^users/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  add column auto_review jsonb;
alter table public.entity_applications add constraint entity_applications_media_owned check (
  (logo_path is null or logo_path like 'users/' || applicant_id::text || '/%')
  and (cover_path is null or cover_path like 'users/' || applicant_id::text || '/%')
);
grant insert (logo_path, cover_path), update (logo_path, cover_path) on public.entity_applications to authenticated;

-- How an entity was verified. Automatic approvals are listed for staff spot checks.
alter table public.entities
  add column verification_method text not null default 'manual'
    check (verification_method in ('manual', 'automatic', 'owner'));
create index entities_verification_method_idx on public.entities (verification_method, verified_at desc)
  where verification_method = 'automatic';

-- -----------------------------------------------------------------------------
-- 5. One way to turn an application into an entity
-- -----------------------------------------------------------------------------
create or replace function private.create_entity_from_application(
  p_application uuid, p_actor uuid, p_method text, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.entity_applications%rowtype;
  new_entity uuid;
begin
  select * into app from public.entity_applications where id = p_application for update;
  insert into public.entities (
    entity_type, name, slug, description, sector, community_id, address, phone, email,
    whatsapp, website, social_links, latitude, longitude, logo_path, cover_path, verified_by, verification_method)
  values (
    app.entity_type, app.proposed_name, private.unique_slug('public.entities', app.proposed_name),
    app.description, app.sector, app.community_id, app.address, app.contact_phone, app.contact_email,
    app.whatsapp, app.website, app.social_links, app.latitude, app.longitude, app.logo_path, app.cover_path,
    p_actor, p_method)
  returning id into new_entity;

  if app.entity_type = 'business' then
    insert into public.business_profiles (entity_id) values (new_entity);
  else
    insert into public.organisation_profiles (entity_id) values (new_entity);
  end if;
  insert into public.entity_memberships (entity_id, user_id, role, invited_by)
  values (new_entity, app.applicant_id, 'owner', coalesce(p_actor, app.applicant_id));

  update public.entity_applications
  set status = 'approved', reviewer_id = p_actor, decided_at = now(), entity_id = new_entity,
      decision_reason = left(p_reason, 2000)
  where id = p_application;
  insert into public.application_events (application_id, actor_id, event, note)
  values (p_application, p_actor, 'approved', left(p_reason, 2000));
  perform private.notify(app.applicant_id, 'verification.approved',
    app.proposed_name || ' is verified', 'Your dashboard is ready. Add your products, services and photos.',
    '/workspace/' || new_entity::text);
  return new_entity;
end;
$$;

create or replace function public.review_entity_application(
  p_application uuid,
  p_action text,
  p_note text default null,
  p_internal boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.entity_applications%rowtype;
  reviewer uuid := (select auth.uid());
  new_entity uuid;
begin
  select * into app from public.entity_applications where id = p_application for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if not private.has_permission('entities.verify', app.community_id) then
    raise exception 'Not permitted to review applications in this community' using errcode = '42501';
  end if;
  if app.applicant_id = reviewer then
    raise exception 'You cannot review your own application' using errcode = '42501';
  end if;

  if p_action = 'note' then
    insert into public.application_events (application_id, actor_id, event, note, is_internal)
    values (p_application, reviewer, 'note', left(p_note, 2000), coalesce(p_internal, true));
    return null;
  end if;

  if app.status not in ('submitted', 'under_review', 'info_requested') then
    raise exception 'Application has already been decided' using errcode = '22023';
  end if;

  if p_action = 'start_review' then
    if app.status <> 'submitted' then
      raise exception 'Only submitted applications can enter review' using errcode = '22023';
    end if;
    update public.entity_applications set status = 'under_review', reviewer_id = reviewer
    where id = p_application;
    insert into public.application_events (application_id, actor_id, event)
    values (p_application, reviewer, 'review_started');
    perform private.notify(app.applicant_id, 'verification.review_started',
      'Your application is being reviewed', app.proposed_name, '/apply/' || app.id::text);

  elsif p_action = 'request_info' then
    if char_length(coalesce(trim(p_note), '')) < 10 then
      raise exception 'Explain what information is needed' using errcode = '22023';
    end if;
    update public.entity_applications set status = 'info_requested', reviewer_id = reviewer
    where id = p_application;
    insert into public.application_events (application_id, actor_id, event, note)
    values (p_application, reviewer, 'info_requested', left(p_note, 2000));
    perform private.notify(app.applicant_id, 'verification.info_requested',
      'More information needed for ' || app.proposed_name, left(p_note, 300),
      '/apply/' || app.id::text);

  elsif p_action = 'reject' then
    if char_length(coalesce(trim(p_note), '')) < 10 then
      raise exception 'A rejection reason is required' using errcode = '22023';
    end if;
    update public.entity_applications
    set status = 'rejected', reviewer_id = reviewer, decision_reason = left(p_note, 2000), decided_at = now()
    where id = p_application;
    insert into public.application_events (application_id, actor_id, event, note)
    values (p_application, reviewer, 'rejected', left(p_note, 2000));
    perform private.notify(app.applicant_id, 'verification.rejected',
      'Application not approved: ' || app.proposed_name, left(p_note, 300),
      '/apply/' || app.id::text);

  elsif p_action = 'approve' then
    if app.status <> 'under_review' then
      raise exception 'Applications must be under review before approval' using errcode = '22023';
    end if;
    new_entity := private.create_entity_from_application(p_application, reviewer, 'manual', p_note);
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;

  perform private.write_audit('verification.' || p_action, 'entity_applications',
    p_application::text,
    jsonb_build_object('note', left(p_note, 500), 'entity_id', new_entity),
    app.community_id);
  return new_entity;
end;
$$;

create or replace function public.fast_track_entity_application(p_application uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.entity_applications%rowtype;
  uid uuid := (select auth.uid());
  new_entity uuid;
begin
  select * into app from public.entity_applications where id = p_application for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if app.applicant_id <> uid or not private.has_permission('platform.owner') then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  if app.status not in ('submitted', 'under_review', 'info_requested') then
    raise exception 'Application has already been decided' using errcode = '22023';
  end if;
  new_entity := private.create_entity_from_application(p_application, uid, 'owner', 'Set up directly by a platform owner');
  perform private.write_audit('verification.owner_fast_track', 'entity_applications', p_application::text,
    jsonb_build_object('entity_id', new_entity, 'name', app.proposed_name), app.community_id);
  return new_entity;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Automatic approval
-- -----------------------------------------------------------------------------
-- Normalised name for duplicate detection ("Ama's Shop Ltd." = "amas shop").
create or replace function private.normalise_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(lower(coalesce(p, '')), '\m(ltd|limited|enterprise|enterprises|ventures|company|co|the)\M', '', 'g'),
    '[^a-z0-9]', '', 'g');
$$;

-- Transparent, explainable assessment. Returns
--   { score, min_score, eligible, checks: [{key, ok, points, max, tip}], blockers: [{key, message}] }
create or replace function private.application_assessment(p_application uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  app public.entity_applications%rowtype;
  enabled boolean := coalesce((private.setting('applications.auto_approve'))::boolean, false);
  min_score int := coalesce((private.setting('applications.auto_approve_min_score'))::int, 60);
  daily_limit int := coalesce((private.setting('applications.auto_approve_daily_limit'))::int, 2);
  types jsonb := coalesce(private.setting('applications.auto_approve_types'), '[]'::jsonb);
  checks jsonb := '[]'::jsonb;
  blockers jsonb := '[]'::jsonb;
  score int := 0;
  words int;
  confirmed boolean;
  acct public.profiles%rowtype;
  norm text;

begin
  select * into app from public.entity_applications where id = p_application;
  select * into acct from public.profiles where id = app.applicant_id;
  select u.email_confirmed_at is not null into confirmed from auth.users u where u.id = app.applicant_id;
  words := coalesce(array_length(regexp_split_to_array(trim(app.description), '\s+'), 1), 0);
  norm := private.normalise_name(app.proposed_name);

  -- Points (100 in total) ----------------------------------------------------
  checks := checks || jsonb_build_object('key', 'email', 'ok', coalesce(confirmed, false), 'max', 15,
    'points', case when confirmed then 15 else 0 end, 'tip', 'Confirm your email address.');
  checks := checks || jsonb_build_object('key', 'description', 'ok', char_length(app.description) >= 80 and words >= 12, 'max', 20,
    'points', case when char_length(app.description) >= 80 and words >= 12 then 20
                   when char_length(app.description) >= 40 then 10 else 0 end,
    'tip', 'Describe what you do in a few sentences (at least 12 words).');
  checks := checks || jsonb_build_object('key', 'phone', 'ok', true, 'max', 10, 'points', 10, 'tip', null);
  checks := checks || jsonb_build_object('key', 'reach',
    'ok', app.contact_email is not null or app.whatsapp is not null or app.website is not null
          or coalesce(app.social_links, '{}'::jsonb) <> '{}'::jsonb,
    'max', 10,
    'points', case when app.contact_email is not null or app.whatsapp is not null or app.website is not null
                        or coalesce(app.social_links, '{}'::jsonb) <> '{}'::jsonb then 10 else 0 end,
    'tip', 'Add an email, WhatsApp number, website or social media page.');
  checks := checks || jsonb_build_object('key', 'address', 'ok', char_length(coalesce(trim(app.address), '')) >= 5, 'max', 10,
    'points', case when char_length(coalesce(trim(app.address), '')) >= 5 then 10 else 0 end,
    'tip', 'Add your street, area or a landmark.');
  checks := checks || jsonb_build_object('key', 'location', 'ok', app.latitude is not null, 'max', 10,
    'points', case when app.latitude is not null then 10 else 0 end,
    'tip', 'Pin your location on the map so customers can find you.');
  checks := checks || jsonb_build_object('key', 'profile', 'ok', acct.home_community_id is not null, 'max', 10,
    'points', case when acct.home_community_id is not null then 10 else 0 end,
    'tip', 'Choose your home community in your profile.');
  checks := checks || jsonb_build_object('key', 'history',
    'ok', not exists (select 1 from public.entity_applications r where r.applicant_id = app.applicant_id
                      and r.status = 'rejected' and r.decided_at > now() - interval '90 days'),
    'max', 15,
    'points', case when exists (select 1 from public.entity_applications r where r.applicant_id = app.applicant_id
                                and r.status = 'rejected' and r.decided_at > now() - interval '90 days') then 0 else 15 end,
    'tip', 'A recent application was not approved.');
  select coalesce(sum((c ->> 'points')::int), 0) into score from jsonb_array_elements(checks) c;

  -- Blockers (any one sends the application to staff) -------------------------
  if not enabled then
    blockers := blockers || jsonb_build_object('key', 'disabled', 'message', 'Automatic approval is switched off.');
  end if;
  if acct.account_status <> 'active' then
    blockers := blockers || jsonb_build_object('key', 'account', 'message', 'The applicant account is not active.');
  end if;
  if not (types ? app.entity_type::text) then
    blockers := blockers || jsonb_build_object('key', 'type',
      'message', 'This type of organisation is always checked by our team.');
  end if;
  if app.entity_type <> 'government_agency' and app.proposed_name ~* '\m(ministry|government|assembly|police|court|military|army|official|authority|commission|embassy)\M' then
    blockers := blockers || jsonb_build_object('key', 'reserved_name',
      'message', 'The name uses a word reserved for public institutions, so our team will check it.');
  end if;
  if char_length(norm) < 2 or exists (
      select 1 from public.entities e
      where e.community_id = app.community_id and e.status <> 'archived'
        and private.normalise_name(e.name) = norm)
     or exists (
      select 1 from public.entity_applications o
      where o.id <> app.id and o.community_id = app.community_id and o.applicant_id <> app.applicant_id
        and o.status in ('submitted', 'under_review', 'info_requested', 'approved')
        and private.normalise_name(o.proposed_name) = norm) then
    blockers := blockers || jsonb_build_object('key', 'duplicate',
      'message', 'A business or organisation with a similar name already exists in this community.');
  end if;
  if (select count(*) from public.entities e
      join public.entity_memberships m on m.entity_id = e.id and m.user_id = app.applicant_id and m.role = 'owner'
      where e.verification_method = 'automatic' and e.verified_at > now() - interval '1 day') >= daily_limit then
    blockers := blockers || jsonb_build_object('key', 'velocity',
      'message', 'You have reached today''s limit for automatic approvals.');
  end if;
  if score < min_score then
    blockers := blockers || jsonb_build_object('key', 'score',
      'message', format('Your application scored %s of %s needed. Complete the tips below to be approved instantly.', score, min_score));
  end if;

  return jsonb_build_object('score', score, 'min_score', min_score, 'eligible', jsonb_array_length(blockers) = 0,
    'checks', checks, 'blockers', blockers, 'assessed_at', now());
end;
$$;

-- Called by the applicant right after submitting (or resubmitting). Approves
-- instantly when eligible; otherwise stores the assessment and leaves the
-- application in the staff queue with an internal note explaining why.
create or replace function public.auto_review_entity_application(p_application uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  app public.entity_applications%rowtype;
  uid uuid := (select auth.uid());
  result jsonb;
  new_entity uuid;
begin
  select * into app from public.entity_applications where id = p_application for update;
  if not found or app.applicant_id <> uid then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if app.status <> 'submitted' then
    raise exception 'Only submitted applications can be assessed' using errcode = '22023';
  end if;

  result := private.application_assessment(p_application);
  update public.entity_applications set auto_review = result where id = p_application;

  if (result ->> 'eligible')::boolean then
    new_entity := private.create_entity_from_application(p_application, null, 'automatic',
      format('Approved automatically (score %s/100).', result ->> 'score'));
    perform private.write_audit('verification.auto_approved', 'entity_applications', p_application::text,
      jsonb_build_object('entity_id', new_entity, 'score', result -> 'score', 'name', app.proposed_name),
      app.community_id);
    return result || jsonb_build_object('approved', true, 'entity_id', new_entity);
  end if;

  insert into public.application_events (application_id, actor_id, event, note, is_internal)
  values (p_application, null, 'note',
    left('Automatic check: score ' || (result ->> 'score') || '/100. Needs staff review: ' ||
         coalesce((select string_agg(b ->> 'message', ' ') from jsonb_array_elements(result -> 'blockers') b), ''), 2000),
    true);
  perform private.write_audit('verification.auto_review_held', 'entity_applications', p_application::text,
    jsonb_build_object('score', result -> 'score', 'blockers', result -> 'blockers'), app.community_id);
  return result || jsonb_build_object('approved', false);
end;
$$;
revoke all on function public.auto_review_entity_application(uuid) from public, anon;
grant execute on function public.auto_review_entity_application(uuid) to authenticated;
revoke all on function private.application_assessment(uuid) from public, anon, authenticated;
revoke all on function private.create_entity_from_application(uuid, uuid, text, text) from public, anon, authenticated;

-- Staff: recent automatic approvals for spot checks are visible through the
-- existing entity policies (entities.read_all in scope); verification_method is
-- readable via the table-level select grant.
