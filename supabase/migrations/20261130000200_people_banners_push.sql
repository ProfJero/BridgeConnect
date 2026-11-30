-- =============================================================================
-- BridgeConnect · Round 4 (2/2) · People, home banners, push notifications
--
-- 1. People follow people: user_follows with follower/following counters on
--    profiles (following counts people + organisations), profile cover image.
-- 2. Home banners managed by administrators (appearance.manage), scheduled with
--    start/end times; the public sees only live banners.
-- 3. Web push: per-device subscriptions owned by the user, an outbox filled by a
--    trigger on notifications, and two token-guarded RPCs the Worker's
--    scheduled job uses to claim and report deliveries. The token's SHA-256
--    hash lives in a private table; the token itself is a Worker secret.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. People follows
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column follower_count int not null default 0 check (follower_count >= 0),
  add column following_count int not null default 0 check (following_count >= 0),
  add column cover_path text check (cover_path ~ '^users/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
alter table public.profiles add constraint profiles_cover_owned
  check (cover_path is null or cover_path like 'users/' || id::text || '/%');
grant update (cover_path) on public.profiles to authenticated;

create table public.user_follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index user_follows_followee_idx on public.user_follows (followee_id, created_at desc);

create or replace function private.user_follow_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set follower_count = follower_count + 1 where id = new.followee_id;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    perform private.notify(new.followee_id, 'social.new_follower',
      coalesce((select display_name from public.profiles where id = new.follower_id), 'Someone') || ' started following you',
      null, '/people/' || new.follower_id::text);
  else
    update public.profiles set follower_count = greatest(follower_count - 1, 0) where id = old.followee_id;
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger user_follows_counter after insert or delete on public.user_follows
  for each row execute function private.user_follow_changed();

-- Following an organisation also counts towards "following".
create or replace function private.entity_follow_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.entities set follower_count = follower_count + 1 where id = new.entity_id;
    update public.profiles set following_count = following_count + 1 where id = new.user_id;
  else
    update public.entities set follower_count = greatest(follower_count - 1, 0) where id = old.entity_id;
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.user_id;
  end if;
  return coalesce(new, old);
end;
$$;
update public.profiles p set following_count = (select count(*) from public.entity_follows f where f.user_id = p.id);

alter table public.user_follows enable row level security;
-- Follow lists are public between active accounts (like most social apps).
grant select, delete on public.user_follows to anon, authenticated;
revoke delete on public.user_follows from anon;
grant insert (followee_id) on public.user_follows to authenticated;
create policy "Follows between active people are visible"
  on public.user_follows for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.id = follower_id and p.account_status = 'active')
         and exists (select 1 from public.profiles p where p.id = followee_id and p.account_status = 'active'));
create policy "Active users follow active people"
  on public.user_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and private.is_active_user()
              and exists (select 1 from public.profiles p where p.id = followee_id and p.account_status = 'active'));
create policy "Users unfollow people"
  on public.user_follows for delete to authenticated
  using (follower_id = (select auth.uid()));

-- Rate limit: 200 new follows per day stops follow-spam.
create or replace function private.limit_follows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.user_follows
      where follower_id = new.follower_id and created_at > now() - interval '1 day') >= 200 then
    raise exception 'You have followed a lot of people today. Please try again tomorrow.' using errcode = '54000';
  end if;
  return new;
end;
$$;
create trigger user_follows_limit before insert on public.user_follows
  for each row execute function private.limit_follows();

-- -----------------------------------------------------------------------------
-- 2. Home banners
-- -----------------------------------------------------------------------------
insert into public.permissions (key, category, description) values
  ('appearance.manage', 'Appearance', 'Manage home page banners and occasion decorations')
on conflict (key) do update set category = excluded.category, description = excluded.description;
insert into public.role_permissions (role_id, permission_key)
select r.id, 'appearance.manage' from public.roles r where r.key in ('platform_owner', 'platform_admin')
on conflict do nothing;

create table public.home_banners (
  id uuid primary key default gen_random_uuid(),
  eyebrow text check (char_length(eyebrow) <= 40),
  title text not null check (char_length(title) between 3 and 80),
  body text check (char_length(body) <= 160),
  cta_label text check (char_length(cta_label) <= 30),
  href text check (href ~ '^/[A-Za-z0-9/_\-?=&.%]*$' or href ~ '^https://[A-Za-z0-9.\-]+(/[^\s<>"]*)?$'),
  image_path text check (image_path ~ '^(users|entities)/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'),
  tone text not null default 'brand' check (tone in ('brand', 'green', 'sunset', 'royal', 'ocean', 'festive')),
  position int not null default 0 check (position between 0 and 999),
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index home_banners_live_idx on public.home_banners (is_active, position);
create trigger home_banners_set_updated_at before update on public.home_banners
  for each row execute function private.set_updated_at();
create trigger audit_home_banners after insert or update or delete on public.home_banners
  for each row execute function private.audit_row_change();

alter table public.home_banners enable row level security;
grant select on public.home_banners to anon, authenticated;
grant insert (eyebrow, title, body, cta_label, href, image_path, tone, position, is_active, starts_at, ends_at),
  update (eyebrow, title, body, cta_label, href, image_path, tone, position, is_active, starts_at, ends_at),
  delete on public.home_banners to authenticated;
create policy "Live banners are public"
  on public.home_banners for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()));
create policy "Appearance managers see all banners"
  on public.home_banners for select to authenticated
  using (private.has_permission('appearance.manage'));
create policy "Appearance managers add banners"
  on public.home_banners for insert to authenticated
  with check (private.has_permission('appearance.manage'));
create policy "Appearance managers edit banners"
  on public.home_banners for update to authenticated
  using (private.has_permission('appearance.manage'))
  with check (private.has_permission('appearance.manage'));
create policy "Appearance managers delete banners"
  on public.home_banners for delete to authenticated
  using (private.has_permission('appearance.manage'));

-- The occasion setting is changed from the Appearance page as well.
create policy "Appearance managers update the occasion"
  on public.platform_settings for update to authenticated
  using (key = 'appearance.occasion' and private.has_permission('appearance.manage'))
  with check (key = 'appearance.occasion' and private.has_permission('appearance.manage'));

-- -----------------------------------------------------------------------------
-- 3. Web push
-- -----------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://[A-Za-z0-9.\-]+(:[0-9]+)?/' and char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}$'),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
grant select (id, endpoint, user_agent, created_at, last_success_at), delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;
create policy "Users see their devices"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Active users register their devices"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_active_user()
              and (select count(*) from public.push_subscriptions s where s.user_id = (select auth.uid())) < 10);
create policy "Users remove their devices"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Re-subscribing the same browser moves the endpoint to the current user.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not private.is_active_user() then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  if (select count(*) from public.push_subscriptions where user_id = uid and endpoint <> p_endpoint) >= 10 then
    raise exception 'Too many devices. Remove one in Settings first.' using errcode = '54000';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, created_at = now();
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

create table private.push_outbox (
  notification_id uuid primary key references public.notifications (id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts int not null default 0
);
create index push_outbox_pending_idx on private.push_outbox (claimed_at nulls first, created_at);

create table private.push_dispatch (
  id boolean primary key default true check (id),
  token_sha256 text not null check (token_sha256 ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now()
);

create or replace function private.enqueue_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.push_subscriptions s where s.user_id = new.recipient_id) then
    insert into private.push_outbox (notification_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger notifications_enqueue_push after insert on public.notifications
  for each row execute function private.enqueue_push();

create or replace function private.push_token_ok(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_token is not null and char_length(p_token) >= 32 and exists (
    select 1 from private.push_dispatch d
    where d.token_sha256 = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex'));
$$;

-- Claim up to p_limit pending notifications (re-claiming ones stuck for 5 min).
create or replace function public.push_claim(p_token text, p_limit int default 25)
returns table (outbox_id uuid, endpoint text, p256dh text, auth text, title text, body text, link text, tag text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.push_token_ok(p_token) then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  delete from private.push_outbox where attempts >= 3 or created_at < now() - interval '1 day';
  return query
  with picked as (
    select o.notification_id from private.push_outbox o
    where o.claimed_at is null or o.claimed_at < now() - interval '5 minutes'
    order by o.created_at
    limit least(greatest(p_limit, 1), 100)
    for update skip locked
  ), marked as (
    update private.push_outbox o set claimed_at = now(), attempts = o.attempts + 1
    from picked where o.notification_id = picked.notification_id
    returning o.notification_id
  )
  select m.notification_id, s.endpoint, s.p256dh, s.auth, n.title, n.body, coalesce(n.link, '/notifications'), n.type
  from marked m
  join public.notifications n on n.id = m.notification_id
  join public.push_subscriptions s on s.user_id = n.recipient_id;
end;
$$;

-- Report results: delivered notifications leave the outbox, dead endpoints are removed.
create or replace function public.push_report(p_token text, p_delivered uuid[], p_gone text[], p_ok text[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.push_token_ok(p_token) then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  delete from private.push_outbox where notification_id = any (coalesce(p_delivered, '{}'));
  delete from public.push_subscriptions where endpoint = any (coalesce(p_gone, '{}'));
  update public.push_subscriptions set last_success_at = now() where endpoint = any (coalesce(p_ok, '{}'));
end;
$$;
revoke all on function public.push_claim(text, int) from public;
revoke all on function public.push_report(text, uuid[], text[], text[]) from public;
-- The Worker's scheduled job has no user session; the token is the credential.
grant execute on function public.push_claim(text, int) to anon, authenticated;
grant execute on function public.push_report(text, uuid[], text[], text[]) to anon, authenticated;
revoke all on function private.push_token_ok(text) from public, anon, authenticated;
