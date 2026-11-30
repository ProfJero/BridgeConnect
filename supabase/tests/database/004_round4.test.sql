-- =============================================================================
-- BridgeConnect · Automatic approval, admin limits, people follows, banners, push (pgTAP)
-- Personas: a…01 platform owner · a…02 district admin (AAK) · a…03 moderator (AAK)
--           a…05 business owner · a…07 resident (Kwamankese) · a…08 resident (Cape Coast)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

create or replace function pg_temp.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create or replace function pg_temp.superuser() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on function pg_temp.login(uuid), pg_temp.logout(), pg_temp.superuser() to anon, authenticated;
grant select on all tables in schema extensions to anon, authenticated;

-- Fixtures (inserted as superuser so ids are known)
update public.profiles set home_community_id = '30000000-0000-4000-8000-000000000001'
where id = 'a0000000-0000-4000-8000-000000000007';
insert into public.entity_applications (id, applicant_id, entity_type, proposed_name, sector, community_id,
  description, contact_phone, contact_email, address, latitude, longitude) values
  -- complete, low-risk business → approved automatically
  ('c0000000-0000-4000-8000-0000000000a1', 'a0000000-0000-4000-8000-000000000007', 'business',
   'Akua Fresh Bakery', 'commerce', '30000000-0000-4000-8000-000000000001',
   'We bake fresh bread, meat pies and cakes every morning for families, schools and shops around Kwamankese.',
   '+233 24 222 0001', 'akua@example.com', 'Near the lorry station', 5.2, -1.2),
  -- health facility → always manual
  ('c0000000-0000-4000-8000-0000000000a2', 'a0000000-0000-4000-8000-000000000007', 'health_facility',
   'Akua Herbal Clinic', 'health', '30000000-0000-4000-8000-000000000001',
   'A small herbal clinic offering consultations and remedies to the community every weekday morning.',
   '+233 24 222 0002', 'clinic@example.com', 'Main road', 5.2, -1.2),
  -- thin application → score too low
  ('c0000000-0000-4000-8000-0000000000a3', 'a0000000-0000-4000-8000-000000000008', 'business',
   'Kofi Phones', 'commerce', '30000000-0000-4000-8000-000000000002',
   'We sell phones and accessories here.', '+233 24 222 0003', null, null, null, null);

-- ---------------------------------------------------------------------------
-- 1. Settings: ranges and permissions
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000001');
select throws_ok($$update public.platform_settings set value = '0' where key = 'community.max_posts_per_day'$$,
  '22023', null, 'posts per day below 1 is rejected');
select throws_ok($$update public.platform_settings set value = '50' where key = 'uploads.max_image_mb'$$,
  '22023', null, 'upload limit above the 10 MB hard cap is rejected');
select throws_ok($$update public.platform_settings set value = '["spaceship"]' where key = 'applications.auto_approve_types'$$,
  '22023', null, 'unknown organisation types are rejected');
select throws_ok($$update public.platform_settings set value = '{"mode":"party"}' where key = 'appearance.occasion'$$,
  '22023', null, 'unknown occasions are rejected');
select lives_ok($$update public.platform_settings set value = '3' where key = 'community.max_posts_per_day'$$,
  'the owner sets posts per day');
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
update public.platform_settings set value = '500' where key = 'community.max_posts_per_day';
select pg_temp.superuser();
select is((select value::text from public.platform_settings where key = 'community.max_posts_per_day'), '3',
  'residents cannot change settings');
select pg_temp.logout();
select ok(exists (select 1 from public.platform_settings where key = 'uploads.max_avatar_mb'),
  'upload limits are public so forms can show them');
select ok(not exists (select 1 from public.platform_settings where key = 'applications.auto_approve_min_score'),
  'approval rules are not public');

-- ---------------------------------------------------------------------------
-- 2. Daily post limit
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select is(public.my_posts_left_today(), 3 - (select count(*)::int from public.posts
  where author_id = 'a0000000-0000-4000-8000-000000000008' and entity_id is null and created_at > now() - interval '1 day'),
  'my_posts_left_today reflects the setting');
select pg_temp.superuser();
update public.platform_settings set value = '200' where key = 'community.max_posts_per_hour';
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
insert into public.posts (community_id, kind, body)
select '30000000-0000-4000-8000-000000000002', 'general', 'Daily limit test post ' || g
from generate_series(1, greatest(public.my_posts_left_today(), 0)) g;
select throws_ok($$insert into public.posts (community_id, kind, body) values
  ('30000000-0000-4000-8000-000000000002', 'general', 'One post too many today')$$,
  '54000', null, 'the daily post limit is enforced');
select is(public.my_posts_left_today(), 0, 'no posts left today');
select pg_temp.logout();
select throws_ok($$select public.my_posts_left_today()$$, '42501', null, 'anonymous visitors cannot call my_posts_left_today');

-- ---------------------------------------------------------------------------
-- 3. Upload size limit
-- ---------------------------------------------------------------------------
select pg_temp.superuser();
update public.platform_settings set value = '1' where key = 'uploads.max_image_mb';
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select throws_ok($$insert into public.media_assets (storage_path, mime_type, size_bytes) values
  ('users/a0000000-0000-4000-8000-000000000007/d0000000-0000-4000-8000-000000000001.jpg', 'image/jpeg', 2000000)$$,
  '22023', null, 'photos above the admin limit are rejected');
select lives_ok($$insert into public.media_assets (storage_path, mime_type, size_bytes) values
  ('users/a0000000-0000-4000-8000-000000000007/d0000000-0000-4000-8000-000000000002.jpg', 'image/jpeg', 900000)$$,
  'photos within the limit are accepted');

-- ---------------------------------------------------------------------------
-- 4. Automatic approval
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select throws_ok($$select public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a1')$$,
  'P0002', null, 'nobody can run the check on someone else''s application');
select pg_temp.logout();
select throws_ok($$select public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a1')$$,
  '42501', null, 'anonymous visitors cannot run the check');

select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select is((public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a1') ->> 'approved')::boolean, true,
  'a complete low-risk business is approved instantly');
select pg_temp.superuser();
select ok((select e.verification_method = 'automatic' and e.status = 'active' and e.verified_by is null
           from public.entities e join public.entity_applications a on a.entity_id = e.id
           where a.id = 'c0000000-0000-4000-8000-0000000000a1'), 'the entity is active and marked automatic');
select ok(exists (select 1 from public.entity_memberships m join public.entity_applications a on a.entity_id = m.entity_id
                  where a.id = 'c0000000-0000-4000-8000-0000000000a1'
                    and m.user_id = 'a0000000-0000-4000-8000-000000000007' and m.role = 'owner'),
  'the applicant owns the new workspace');
select ok(exists (select 1 from public.audit_logs where action = 'verification.auto_approved'), 'automatic approval is audited');
select ok(exists (select 1 from public.notifications where recipient_id = 'a0000000-0000-4000-8000-000000000007'
                  and type = 'verification.approved'), 'the applicant is notified');

select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select is((public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a2') ->> 'approved')::boolean, false,
  'health facilities are held for staff');
select pg_temp.superuser();
select is((select status::text from public.entity_applications where id = 'c0000000-0000-4000-8000-0000000000a2'),
  'submitted', 'a held application stays in the staff queue');
select ok(exists (select 1 from public.application_events where application_id = 'c0000000-0000-4000-8000-0000000000a2'
                  and is_internal and note like 'Automatic check:%'), 'staff see why it was held');

select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select ok((select (r ->> 'approved')::boolean = false and exists (
             select 1 from jsonb_array_elements(r -> 'blockers') b where b ->> 'key' = 'score')
           from (select public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a3') as r) x),
  'a thin application is held with a score reason and tips');

-- duplicate names are held
select pg_temp.superuser();
insert into public.entity_applications (id, applicant_id, entity_type, proposed_name, sector, community_id,
  description, contact_phone, contact_email, address, latitude, longitude) values
  ('c0000000-0000-4000-8000-0000000000a4', 'a0000000-0000-4000-8000-000000000008', 'business',
   'Akua Fresh Bakery Ltd.', 'commerce', '30000000-0000-4000-8000-000000000001',
   'We bake fresh bread, meat pies and cakes every morning for families, schools and shops around Kwamankese.',
   '+233 24 222 0004', 'copy@example.com', 'Near the lorry station', 5.2, -1.2);
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select ok((select exists (select 1 from jsonb_array_elements(r -> 'blockers') b where b ->> 'key' = 'duplicate')
           from (select public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a4') as r) x),
  'a near-duplicate name in the same community is held');

-- switched off → nothing is approved automatically
select pg_temp.superuser();
update public.platform_settings set value = 'false' where key = 'applications.auto_approve';
insert into public.entity_applications (id, applicant_id, entity_type, proposed_name, sector, community_id,
  description, contact_phone, contact_email, address, latitude, longitude) values
  ('c0000000-0000-4000-8000-0000000000a5', 'a0000000-0000-4000-8000-000000000007', 'business',
   'Akua Tailoring', 'commerce', '30000000-0000-4000-8000-000000000001',
   'We sew kaba and slit, school uniforms and church cloth for families across the district.',
   '+233 24 222 0005', 'tailor@example.com', 'Behind the church', 5.2, -1.2);
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select is((public.auto_review_entity_application('c0000000-0000-4000-8000-0000000000a5') ->> 'approved')::boolean, false,
  'with automatic approval off, applications wait for staff');
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select throws_ok($$update public.entities set verification_method = 'manual'
  where name = 'Akua Fresh Bakery'$$, '42501', null, 'owners cannot change how they were verified');

-- ---------------------------------------------------------------------------
-- 5. People follows
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select lives_ok($$insert into public.user_follows (followee_id) values ('a0000000-0000-4000-8000-000000000007')$$,
  'a resident follows another resident');
select throws_ok($$insert into public.user_follows (followee_id) values ('a0000000-0000-4000-8000-000000000008')$$,
  '23514', null, 'nobody can follow themselves');
select throws_ok($$insert into public.user_follows (follower_id, followee_id) values
  ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000007')$$,
  '42501', null, 'nobody can follow on behalf of someone else');
select pg_temp.superuser();
select is((select follower_count from public.profiles where id = 'a0000000-0000-4000-8000-000000000007'), 1,
  'follower count goes up');
select ok(exists (select 1 from public.notifications where recipient_id = 'a0000000-0000-4000-8000-000000000007'
                  and type = 'social.new_follower'), 'the followed person is notified');
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select throws_ok($$update public.profiles set follower_count = 999 where id = 'a0000000-0000-4000-8000-000000000008'$$,
  '42501', null, 'counts cannot be edited by users');
select pg_temp.login('a0000000-0000-4000-8000-000000000005');
delete from public.user_follows where follower_id = 'a0000000-0000-4000-8000-000000000008';
select pg_temp.superuser();
select is((select count(*)::int from public.user_follows where follower_id = 'a0000000-0000-4000-8000-000000000008'), 1,
  'nobody can remove someone else''s follow');

-- ---------------------------------------------------------------------------
-- 6. Home banners
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select throws_ok($$insert into public.home_banners (title) values ('Free money')$$,
  '42501', null, 'residents cannot add banners');
select pg_temp.login('a0000000-0000-4000-8000-000000000001');
select lives_ok($$insert into public.home_banners (title, href, tone) values ('Merry Christmas', '/marketplace', 'festive'),
  ('Next year', '/jobs', 'brand')$$, 'the owner adds banners');
update public.home_banners set starts_at = now() + interval '30 days' where title = 'Next year';
select throws_ok($$insert into public.home_banners (title, href) values ('Bad link', 'javascript:alert(1)')$$,
  '23514', null, 'banner links must be internal paths or https');
select pg_temp.logout();
select is((select count(*)::int from public.home_banners where title in ('Merry Christmas', 'Next year')), 1,
  'the public sees only live banners');

-- ---------------------------------------------------------------------------
-- 7. Push notifications
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-4000-8000-000000000007');
select lives_ok($$select public.save_push_subscription('https://push.example.com/send/abc',
  'B' || repeat('A', 86), 'abcdefghijklmnopqrstuv', 'Test browser')$$, 'a user registers a device');
select pg_temp.login('a0000000-0000-4000-8000-000000000008');
select is((select count(*)::int from public.push_subscriptions), 0, 'people cannot see others'' devices');
select pg_temp.superuser();
select private.notify('a0000000-0000-4000-8000-000000000007', 'test.push', 'Hello');
select ok(exists (select 1 from private.push_outbox o join public.notifications n on n.id = o.notification_id
                  where n.type = 'test.push'), 'notifications for subscribed users are queued for push');
insert into private.push_dispatch (token_sha256)
values (encode(extensions.digest(convert_to('test-token-0123456789-0123456789-abc', 'UTF8'), 'sha256'), 'hex'));
select pg_temp.logout();
select throws_ok($$select * from public.push_claim('wrong-token-0123456789-0123456789')$$,
  '42501', null, 'claiming pushes needs the dispatch token');
select ok((select count(*) from public.push_claim('test-token-0123456789-0123456789-abc') where title = 'Hello') = 1,
  'the dispatcher claims queued pushes with the token');

select * from finish();
rollback;
