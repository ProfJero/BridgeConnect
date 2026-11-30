# Administration guide

For Digital Bridge Initiative staff. Open **Profile → Open Administration** (or `/admin`). On a phone, tap the
menu icon at the top left to open the side menu. You only see the sections your role allows; every action is
checked again by the database and recorded in **Audit logs**.

## Roles

| Role | Scope | Typical use |
| --- | --- | --- |
| Platform Owner | Whole platform | DBI leadership. Everything, including roles. Their own organisations are set up instantly. |
| Platform Administrator | Whole platform | Runs the platform day to day (all except roles management). |
| Regional / District Administrator | One region / district | Local operations. |
| Verification Officer | District | Reviews applications that were not approved automatically. |
| Community Moderator | District | Posts, comments and reports. |
| Emergency Coordinator | District | Emergency alerts and contacts. |
| Support Agent | Platform | Support desk. |

Assign roles in **Users → (person) → Assign role**. You can never give more than you have.

## Business and organisation applications

### Automatic approval
New applications are scored out of 100 the moment they are submitted:

| Check | Points |
| --- | --- |
| Email confirmed | 15 |
| Clear description (80+ characters, 12+ words; 10 points for 40+ characters) | 20 |
| Phone number | 10 |
| Another way to reach them (email, WhatsApp, website or social media) | 10 |
| Address or landmark | 10 |
| Map pin | 10 |
| Applicant has chosen a home community | 10 |
| No rejected application in the last 90 days | 15 |

An application is approved **instantly** only if **all** of these are true:

- automatic approval is switched on;
- the score is at least the **score needed** (default 60);
- the type is in the **allowed types** list (default: business, cooperative, community group, faith organisation, NGO);
- there is no business or organisation with a similar name in the same community (names are compared without
  spaces, punctuation and words like "Ltd" or "Enterprise");
- the name does not use a reserved word (ministry, government, assembly, police, court, military, army,
  official, authority, commission, embassy) unless it is a government agency;
- the person has not reached the daily limit of automatic approvals (default 2);
- the account is active.

Otherwise the application stays in the **Verification queue** with an internal note explaining why, and the
applicant sees their score and tips. They can fix the issues and tap **Check again**.

Change the rules in **Platform settings → Automatic approval**.

### Spot checks
**Verification queue → Approved automatically — spot check** lists recent automatic approvals. Open the
business in **Businesses** or **Organisations** to suspend it if something is wrong. Entities carry
`verification_method` = `automatic`, `manual` or `owner`.

### Manual review
Open an application → **Start review** → **Approve**, **Request information** or **Reject** (a reason is required).
You cannot review your own application.

## Platform settings

| Setting | Default | Range | Effect |
| --- | --- | --- | --- |
| Posts per day | 20 | 1–500 | Per person and per organisation, enforced by the database. The composer shows how many are left. |
| Posts per hour | 10 | 1–200 | Burst limit for personal posts. |
| Comments per hour | 40 | 1–500 | |
| Approve posts before they appear | off | | Residents' posts wait for a moderator. |
| Profile photos & logos | 2 MB | 0.5–10 | Upload limit shown in every photo picker. |
| Post & listing photos | 5 MB | 0.5–10 | Also enforced by the database when photos are saved. |
| Verification documents | 10 MB | 1–10 | |
| Automatic approval | on | | See above. |

10 MB is the system maximum (Storage bucket limit). Changes apply within about a minute.

## Appearance: home banners and occasions

**Administration → Appearance** (permission `appearance.manage`, given to Platform Owner and Platform Administrator).

### Home banners
- **Add banner**: title, short text, small label, button text, where it opens (`/marketplace` or an `https://` link),
  colour, optional background photo, order, and optional **show from / show until** dates (Ghana time).
- Live banners slide at the top of the home page in order. Use the eye button to hide one, the bin to delete.
- With no live banners, the home page shows the built-in slides.

### Occasions and holidays
- **Automatic** follows the calendar on the page: Christmas (1–29 Dec), New Year, Independence Day (1–7 Mar),
  Women's Day, Eid al-Fitr and Eid al-Adha, Easter, Republic Day, Founders' Day, Kwame Nkrumah Memorial Day,
  Farmers' Day (first Friday of December), Valentine's Day, Mother's Day, Father's Day and Children's Day.
- **Show now** forces one occasion (useful when Eid is announced on a different day). **Off** disables them.
- Each occasion adds a decoration on the logo (for example a Santa hat at Christmas or a Ghana flag on national
  days), a greeting card on the home page, and a short animation (snow, confetti, hearts, stars). Memorial days
  have no animation. People can turn animations off in their own Settings.
- Add an optional extra message, e.g. opening hours over the holidays.

## Moderation and reports
- **Reports** lists what people reported. Posts reported by 5 different people are hidden automatically until checked.
- **Moderation** shows posts waiting for approval and recent actions. Every action needs a reason and is audited.

## Riders and drivers
**Riders & drivers** lists applications. Approve, reject or suspend. Only approved riders can go online.

## Emergency
**Emergency** issues alerts for a region, district or community. Critical alerts show a banner to everyone in the
area and appear in notifications (and as push notifications on devices that turned them on).

## Notifications
**Notifications → Broadcast** sends an in-app notification to everyone in an area. Devices with push turned on
also receive it on the phone within about a minute.

## Good practice
- Use the smallest role that does the job; remove roles when people change jobs.
- Check **Audit logs** weekly.
- Spot-check automatic approvals weekly.
