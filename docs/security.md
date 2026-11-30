# Security model

## Principles

1. **Never trust the client.** The browser holds only the publishable key and the user's session.
2. **PostgreSQL is the authorization boundary.** RLS + column grants + `SECURITY DEFINER` functions.
3. **Defence in depth.** Server Actions validate with Zod and re-check identity; pages check permissions to render
   the right state; the UI hides what you cannot do. Removing any single layer must not open a hole.
4. **Least privilege.** No service-role key in the app. Default privileges on `public` are revoked; every table
   grants only the columns a role may write.
5. **Everything sensitive is audited.** `audit_logs` is append-only (no write grants to any API role).

## Identity

- Supabase Auth (email + password, **min 8 characters, no character-class rules**, plus a block-list of the most
  common passwords — length matters most (NIST SP 800-63B) and many users are new to smartphones; enforce the same
  minimum in the hosted project, Authentication → Providers → Email). A show/hide button helps people check what
  they typed. Passwords are never handled by app code beyond passing them to
  Supabase.
- `@supabase/ssr` stores the session in HTTP-only-capable cookies; the proxy refreshes it; the DAL validates it with
  `auth.getUser()`.
- A profile row is created by trigger. Only harmless preferences (display name, home community) are read from
  client-controlled `user_metadata`; privileged flags (`is_demo`) come from `app_metadata`.
- Sign-in, sign-up and password reset return identical messages whether or not an account exists (no enumeration).
  Post-auth redirects are restricted to same-origin paths (`safeRedirectPath`).

## Authorization: three orthogonal contexts

| Context | Source | Checked by |
| --- | --- | --- |
| **Resident** | Any active, signed-in account | `private.is_active_user()` |
| **Platform roles** | `user_role_assignments` → `roles` → `role_permissions` | `private.has_permission(perm, community, district, region)` |
| **Entity membership** | `entity_memberships` (owner › manager › editor › member) + capabilities | `private.entity_can(entity, capability, min_role)` |

### Scoped roles

A role assignment is scoped to the **platform**, a **region**, a **district** or a **community**. A grant covers a
target if it is platform-wide, or its region/district/community contains the target. Scoped grants never imply
platform-wide power. Examples (seeded system roles):

| Role | Broadest scope | Highlights |
| --- | --- | --- |
| `platform_owner` | platform | Everything, including `roles.manage` and `platform.owner` |
| `platform_admin` | platform | Everything except role definitions |
| `regional_admin` / `district_admin` | region / district | Users, verification, moderation, marketplace, emergency, analytics, audit in scope |
| `verification_officer` | district | Review applications |
| `moderator` | district | Posts, comments, reports, jobs/events moderation |
| `emergency_coordinator` | district | Alerts and emergency contacts |

**Escalation is impossible by construction:** `admin_assign_role` requires `roles.assign` at the target scope *and*
that the granter already holds every permission of the role at that scope; nobody can change their own roles;
custom roles cannot receive permissions their editor lacks; system roles are immutable; platform owners can only
be suspended by another owner.

### Entity capabilities

`entity_type_capabilities` defines which modules each type gets (e.g. businesses: products, orders, jobs, ads…;
NGOs: no products/orders; health facilities and government agencies: emergency alerts). Administrators can override
per entity (`entity_capability_overrides`, audited). Workspace writes require an **active** entity, the capability
and a sufficient membership role. Suspending an entity instantly removes it and all its listings from public view.

## Trust workflow

`entity_applications` → `review_entity_application(start_review | request_info | approve | reject | note)`:
- reviewer must hold `entities.verify` covering the application's community and cannot review their own;
- approval requires the `under_review` state and atomically creates the entity, its type profile and the owner
  membership, notifies the applicant and writes an audit entry;
- verification-only data (registration numbers, documents) never reaches the public entity row.

## Data protection highlights

- **Orders:** `place_order` prices every line from the database, checks stock with row locks, enforces rate limits
  and supports only legal status transitions. Clients cannot insert orders directly.
- **Content:** residents' posts/comments are rate-limited, may require approval (`community.posts_require_approval`)
  and auto-hide after N distinct reports. Announcements are reserved for verified entities.
- **Storage:** `public-media` (images only, 5 MB, writes limited to `users/{uid}/` or `entities/{id}/` for members
  with the media capability); `verification-documents` (private; applicant + in-scope reviewers via signed URLs);
  `job-applications` (private PDFs; applicant + the hiring entity's editors). Buckets enforce MIME/size; SVG and
  HTML are rejected.
- **Cloudinary (public images):** the browser never sees the API secret. `signMediaUploadAction` signs one upload
  for one exact `public_id` inside the caller's own folder (or a workspace they belong to), with `overwrite=false`
  and `allowed_formats=jpg,png,webp`. Registration then asks Cloudinary for the real size/format (≤ 5 MB) and
  deletes anything that fails; `media_assets` RLS + CHECK still decide ownership. Verification documents and CVs
  never go to Cloudinary.
- **Links:** notification links and ad destinations must be in-app paths (prevents phishing/open redirects).
- **Output:** all user content is rendered as text by React. The only `dangerouslySetInnerHTML` is the JSON-LD
  component (`components/shared/json-ld.tsx`), which escapes `<` as `\u003c` (unit-tested).
- **Headers:** CSP (self + the Supabase project + Cloudinary), `X-Frame-Options: DENY`, `nosniff`, strict referrer policy,
  HSTS in production.
- **Errors:** only deliberate, user-safe database messages are shown; everything else is replaced and reported.

## Engagement features (Nov 2026 release)

- **Reviews:** one per user per entity; members can't review their own entity; only the entity's managers can
  reply (`respond_to_review`); the rating is recomputed by trigger; reviews are reportable, auto-held after N
  reports and moderated with `moderate_content('review', …)`.
- **Inbox:** residents ↔ verified entities only. No client write grants — `start_conversation` / `send_message`
  derive the sender side server-side (no impersonating the business), rate-limit (60/h) and notify only when the
  recipient had caught up. Managers can block a contact (audited). Realtime is RLS-filtered.
- **Bookings:** `request_booking` checks the service is active, bookable and public, the date window, duplicates
  and a daily limit; `update_booking_status` enforces who may move a booking to which state.
- **Polls:** options only by the author and frozen once voting starts; one vote per user; closing time enforced.
- **Support desk:** tickets visible to the requester and `support.manage` (platform scope) only. Suspended users can
  still open tickets (to appeal).
- **Privacy:** `/account/export` returns only the caller's rows (RLS); `delete_my_account` refuses sole owners and
  the last platform owner, deletes the account, or — when marketplace orders must be kept for sellers —
  anonymises the profile, scrambles the login and bans it.
- **Owner bootstrap:** granted only to an address in `private.owner_bootstrap` (not readable by API roles) after the
  email is confirmed; consumed on use.

## Mobility & rentals (Nov 2026, round 2)

- **Riders** register themselves but always start `pending` (trigger), can't write `status`, and can only go online
  when approved. Staff with `mobility.manage` covering the rider's community decide; nobody reviews themselves.
  Approximate coordinates are stored for sorting jobs but **no API role can SELECT them** (column grants).
- **Trips** have no client write grants. `request_trip` validates the community, delivery details, an optional
  order (buyer or seller with `orders` only), rate limits and active-trip caps. Riders see open jobs through
  `open_trip_requests`, which hides the customer's phone until a rider has accepted. `accept_trip` is atomic
  (first accept wins); each status change is checked against who may make it.
- **Rentals** are owned by residents; owners can't set `removed` (moderators only), enquiries are visible only to
  the sender and the landlord, photos must be the owner's own uploads, listings are reportable and moderated.
- **Owner fast-track** requires `platform.owner` and the caller's own application, and is audited.

## Round 4 (Nov 2026): automatic approval, limits, people, banners, push

| Area | Control |
| --- | --- |
| Automatic approval | `auto_review_entity_application` is callable only by the applicant for a `submitted` application; the decision is computed in `private.application_assessment` (score, type allow-list, duplicate names, reserved words, daily cap, account state) and written by `private.create_entity_from_application` — the client cannot influence it. Approvals are audited (`verification.auto_approved`) and entities record `verification_method`. |
| Limits | Daily post limit in the `posts` trigger (per person and per organisation); photo size enforced by a `media_assets` trigger against `uploads.max_image_mb`, by `registerMediaAction` (Cloudinary size checked server-side) and by the Storage bucket hard cap (10 MB). Setting values are range-checked by a trigger. |
| People follows | `user_follows`: insert only as yourself, no self-follow, active accounts only, 200 follows/day; counters maintained by trigger and not writable by users (no column grant). |
| Home banners | `appearance.manage` only; public sees only active banners inside their schedule; links must be in-app paths or `https://`. |
| Push | `push_subscriptions` owned per user (RLS, ≤10 devices). The dispatcher has **no** database privileges beyond `push_claim`/`push_report`, which require a 32+ character token whose SHA-256 is in `private.push_dispatch`. VAPID private key and token are Worker secrets. Payloads are end-to-end encrypted (RFC 8291). |
| Offline pages | Saved only on the person's own device, never for admin, workspace, rider, account, messages, support or auth pages, and deleted after sign-out. |
| Front door | Only signed-out, cookie-free HTML is shared from KV; session pages are never cached. Non-GET requests are never retried. |

## Verifying it

- `npm run test:db` — 177 pgTAP assertions: anonymous access, cross-user, cross-entity, cross-community, role
  escalation, manipulated inserts, suspended users.
- `npm run test:integration` — the same attacks through the public Supabase API, plus Storage access control.
- `npm run test:e2e` — direct-URL access, 403/404 behaviour, XSS rendering, open-redirect, full workflows.

## Supabase advisor baseline

After `20261024051808_advisor_hardening` the Security Advisor reports only expected warnings:

- **0029 – signed-in users can execute SECURITY DEFINER functions.** These are the platform's privileged RPCs
  (`admin_*`, `review_*`, `moderate_content`, `place_order`, `issue_emergency_alert`, …). Calling them is the
  intended path for sensitive transitions; each one checks `private.has_permission` / `private.entity_can` and
  scope before doing anything, and pgTAP covers the negative cases.
- **0028 – anon can execute `record_ad_click`.** Intentional: anonymous visitors clicking an ad are counted.

Any other finding is a regression. Performance "unused index" notices are expected until real traffic arrives.
