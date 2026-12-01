# Launch checklist

Things only Digital Bridge Initiative can do (accounts, money, legal), plus final checks.

## Accounts and billing
- [ ] **Cloudflare Workers Paid plan ($5/month)** on the account that owns `bridgeconnect`. The Free plan's
      ~10 ms CPU limit causes occasional "Error 1101". The front door hides most of these, but only the paid plan
      removes them. Workers & Pages → Plans.
- [ ] Supabase: Authentication → URL configuration — Site URL `https://dbibridgeconnect.pages.dev`, redirect URLs
      `https://dbibridgeconnect.pages.dev/auth/callback` and `/auth/confirm`.
- [ ] Supabase: Authentication → Providers → Email — minimum password length **8**, no character requirements
      (matches the app), and turn on leaked-password protection if your plan includes it.
- [ ] Supabase: custom SMTP (Authentication → Emails → SMTP) so sign-up and reset emails arrive reliably.
- [ ] **Cloudinary for media (decided 1 Dec 2026).** All public images — profile photos, covers, logos, posts,
      products, rentals, banners — go to Cloudinary; private files (verification documents, CVs) stay in Supabase
      Storage behind short-lived signed URLs. The app already supports this; to switch it on:
      1. Tell the developer the Cloudinary **cloud name** (public) — it goes in `.env.production` as
         `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`.
      2. Add `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` yourself as **secrets** on the `bridgeconnect` Worker
         (Cloudflare → Workers & Pages → bridgeconnect → Settings → Variables and Secrets → Add → type *Secret*).
         Never paste the secret in chat, email or the repository.
      3. Rebuild and promote, then upload a test photo. Once Cloudinary is on, image URLs point to Cloudinary, so the
         few photos already in Supabase Storage (3 on 1 Dec 2026) are copied to Cloudinary at the same paths during
         the switch.

## Legal
- [ ] Have a lawyer review `/privacy`, `/terms` and `/guidelines` (source: `src/content/documents.ts`).
- [ ] Register with the Data Protection Commission of Ghana as a data controller.

## Content
- [ ] Add home banners in Administration → Appearance.
- [ ] Check the occasion calendar (Eid dates follow the moon sighting).
- [ ] Review Platform settings: posts per day, upload limits, automatic approval.
- [ ] Remove demo data (`profiles.is_demo`) if any was loaded into production (none is by default).

## Final checks
- [ ] Sign up, confirm email, sign in on a low-end Android phone over mobile data.
- [ ] Register a business → instant approval → add a product → order it from another account.
- [ ] Turn on push notifications and receive one (e.g. follow the account from another one).
- [ ] Turn on airplane mode and open a page you visited — it should load from the phone.
- [ ] Google Search Console: verify the site and submit `/sitemap.xml`.
