/**
 * User-facing documents shown in the app (/help, /guidelines, /privacy, /terms) and exported to docs/ as
 * Markdown by `npm run docs:export`. Written in plain, short sentences: many BridgeConnect users are new to
 * smartphones. Legal texts are a strong draft and must be reviewed by Digital Bridge Initiative's lawyer
 * before launch (see docs/launch-checklist.md).
 */
export type DocSection = { heading: string; paragraphs?: string[]; bullets?: string[]; steps?: string[] };
export type PlatformDocument = {
  slug: "help" | "guidelines" | "privacy" | "terms";
  title: string;
  summary: string;
  updated: string;
  sections: DocSection[];
};

const UPDATED = "30 November 2026";

export const HELP: PlatformDocument = {
  slug: "help",
  title: "How to use BridgeConnect",
  summary: "A simple guide for residents, businesses, organisations, riders and landlords.",
  updated: UPDATED,
  sections: [
    {
      heading: "Getting started",
      steps: [
        "Tap Join and enter your name, email and a password of at least 8 characters. A short phrase like “mango tree 24” is easy to remember. Tap the eye to see what you typed.",
        "Open the email we send you and tap the link to confirm your account.",
        "Choose your community so you see news, alerts and businesses near you.",
        "Add a profile photo and a cover photo under Profile → Edit profile.",
      ],
    },
    {
      heading: "Finding things",
      bullets: [
        "Home shows banners, alerts, quick services and popular businesses near you.",
        "Explore lists verified businesses, schools, clinics, NGOs and groups.",
        "Use the search box (magnifying glass) to find anything by name.",
        "Every business page has Call, WhatsApp (if they use it) and Directions buttons. Directions opens Google Maps to their exact pin.",
      ],
    },
    {
      heading: "Community: post, like, follow and share",
      bullets: [
        "Tap Create a post to share news, ask a question, report lost and found, ask for or offer help, or start a poll.",
        "Tap the heart to like a post, and Share to send it by WhatsApp, Facebook, X or a copied link.",
        "Tap a person's name to see their profile. Tap Follow to follow them. Follow businesses and organisations to get their updates.",
        "Your profile shows how many followers you have and how many people and organisations you follow. Tap the numbers to see the lists.",
        "To keep things friendly there is a daily posting limit. The composer shows how many posts you have left today.",
      ],
    },
    {
      heading: "Buying, booking and ordering",
      bullets: [
        "Add products to your cart and place an order. Prices are always set by the seller, never by your phone.",
        "Choose pickup or delivery. You can ask a dispatch rider to deliver an order.",
        "Book a service and the provider confirms the time.",
        "Track orders under Profile → My orders.",
      ],
    },
    {
      heading: "Rides and deliveries",
      bullets: [
        "Open Rides & delivery, choose okada, tricycle (pragya), taxi or van, enter pickup and destination, and request.",
        "Follow your trip live and call or WhatsApp the rider from the trip page.",
        "Rate your rider after the trip.",
      ],
    },
    {
      heading: "Houses, rooms and shops for rent",
      bullets: [
        "Browse Rentals by type and budget, then request a viewing.",
        "Landlords list properties under Profile → List a property for rent, with photos and an optional map pin.",
        "Never pay before you have seen a property and met the landlord.",
      ],
    },
    {
      heading: "Register a business or organisation",
      steps: [
        "Go to Profile → Register a business or organisation.",
        "Fill in the name, what you do, your phone, a separate WhatsApp number (only if you use WhatsApp), email, website and social media.",
        "Add your logo and a cover photo, and pin your location on the map.",
        "Submit. Complete applications from businesses, shops, cooperatives, NGOs, churches, mosques and community groups are usually approved instantly. You will see a score and tips if something is missing — fix it and tap Check again.",
        "Schools, clinics and government offices are always checked by our team, usually within two working days.",
      ],
    },
    {
      heading: "Your business dashboard",
      bullets: [
        "Open Profile → My dashboards and pick your business. On a phone, tap the menu icon to open the side menu.",
        "Add products and services with photos, manage orders and bookings, reply to messages and reviews.",
        "Post updates, jobs and events, invite your team and see your analytics.",
        "Update your logo, cover photo, opening hours, WhatsApp, social media and map pin under Business profile at any time.",
      ],
    },
    {
      heading: "Riders and drivers",
      bullets: [
        "Go to Profile → Become a rider or driver and register your vehicle.",
        "After our team verifies you, open the rider dashboard and switch Online when you are ready to work, Offline when you stop.",
        "Accept a job, mark arrival, start and complete the trip. See your trips and earnings under Trips & earnings.",
      ],
    },
    {
      heading: "Notifications",
      bullets: [
        "The bell shows messages, orders, rides, new followers and emergency alerts.",
        "Turn on Push notifications in Settings to be notified on your phone even when the app is closed. On iPhone, add BridgeConnect to your Home Screen first.",
      ],
    },
    {
      heading: "Using BridgeConnect with little or no data",
      bullets: [
        "Install the app: in your browser menu choose Add to Home screen or Install app.",
        "Pages you open are saved on your phone. Without data you can still read them, and the app shows “Offline — showing saved pages”.",
        "Saved pages are deleted from the phone when you sign out, so the next person using the phone cannot read them.",
        "Photos are kept small to save data. Administrators set the size limits.",
      ],
    },
    {
      heading: "Appearance and festive days",
      bullets: [
        "Choose light or dark mode and one of six colour themes in Settings → Appearance.",
        "On holidays such as Christmas, Independence Day and Eid the logo gets a small decoration and a short animation plays. You can turn animations off in Settings.",
      ],
    },
    {
      heading: "Safety and getting help",
      bullets: [
        "In an emergency call 112 (police 191, fire 192, ambulance 193).",
        "Use Report on any post, review or listing that is false, abusive or dangerous.",
        "For help, open Profile → Help & support and send us a message.",
      ],
    },
  ],
};

export const GUIDELINES: PlatformDocument = {
  slug: "guidelines",
  title: "Community guidelines",
  summary: "Simple rules that keep BridgeConnect safe, friendly and useful for everyone.",
  updated: UPDATED,
  sections: [
    { heading: "Be respectful", bullets: ["No insults, threats, bullying or hate against anyone's tribe, religion, gender, disability or politics.", "Disagree politely."] },
    { heading: "Be truthful", bullets: ["Do not post rumours, fake news, fake reviews or fake emergencies.", "Businesses must describe products, prices and services honestly."] },
    { heading: "Keep people safe", bullets: ["Do not share other people's phone numbers, addresses or photos without permission.", "No content about violence, weapons, drugs or anything illegal.", "Never ask for money in advance for jobs, rentals or prizes. Report anyone who does."] },
    { heading: "No spam", bullets: ["Do not post the same thing many times. There is a daily posting limit.", "Advertise through your business dashboard (Promote), not in community posts."] },
    { heading: "What happens if rules are broken", paragraphs: ["Moderators may hide or remove content, ask for changes, or suspend accounts. Posts reported by many people are hidden automatically until a moderator checks them. If you think a decision was wrong, contact Help & support."] },
  ],
};

export const PRIVACY: PlatformDocument = {
  slug: "privacy",
  title: "Privacy policy",
  summary: "What information BridgeConnect collects, why, who can see it and your rights under Ghana's Data Protection Act, 2012 (Act 843).",
  updated: UPDATED,
  sections: [
    { heading: "Who we are", paragraphs: ["BridgeConnect is run by Digital Bridge Initiative (DBI), Ghana. DBI is the data controller for the information described here. Contact us through Help & support in the app."] },
    {
      heading: "What we collect",
      bullets: [
        "Account: name, email, password (stored only as a secure hash by our login provider), home community, optional username, bio, profile and cover photos.",
        "What you post: posts, comments, likes, reviews, messages, listings, orders, bookings, rides, rentals and follows.",
        "Businesses and organisations: details you submit, including contact numbers, social links, map location, logo and verification documents.",
        "Riders: vehicle details and, while you are online, your approximate location so customers can be matched to you.",
        "Device: if you turn on push notifications, a technical address for your browser. Pages you open may be saved on your own phone for offline use.",
        "Security records: actions such as approvals, role changes and suspensions are logged.",
      ],
    },
    {
      heading: "Why we use it",
      bullets: [
        "To run the service: show content in your community, deliver orders, rides and messages, and send notifications you asked for.",
        "To keep people safe: verify businesses and riders, prevent spam and fraud, and handle reports.",
        "To improve BridgeConnect with anonymous statistics.",
      ],
      paragraphs: ["We do not sell your personal information and we do not show you ads based on tracking you across other websites."],
    },
    {
      heading: "Who can see what",
      bullets: [
        "Public: your name, photos, bio, community, public posts and who you follow and who follows you.",
        "Only the people involved: messages, orders, bookings, trips and rental enquiries.",
        "Only you and authorised staff: your email, phone numbers you give for orders and trips, and verification documents.",
        "Staff access is limited by role and area, and is logged.",
      ],
    },
    {
      heading: "Where it is stored",
      paragraphs: ["Data is stored with Supabase (database and files) and served through Cloudflare. Public photos may be stored with Cloudinary. These providers process data for us under contract and may store it outside Ghana with appropriate safeguards."],
    },
    {
      heading: "How long we keep it",
      paragraphs: ["We keep your information while your account is open. When you delete your account, your profile and personal content are removed. Some records (such as orders and security logs) are kept as long as the law requires, then deleted."],
    },
    {
      heading: "Your rights",
      bullets: [
        "See your data: Settings → Download my data.",
        "Correct your data: edit your profile at any time.",
        "Delete your account: Settings → Delete account.",
        "Stop push notifications: Settings → Notifications.",
        "Complain to the Data Protection Commission of Ghana if you think we have misused your data.",
      ],
    },
    { heading: "Children", paragraphs: ["BridgeConnect is for people aged 13 and over. Children under 18 should use it with a parent or guardian's permission."] },
    { heading: "Changes", paragraphs: ["We will tell you in the app before important changes to this policy take effect."] },
  ],
};

export const TERMS: PlatformDocument = {
  slug: "terms",
  title: "Terms of use",
  summary: "The agreement between you and Digital Bridge Initiative when you use BridgeConnect.",
  updated: UPDATED,
  sections: [
    { heading: "Using BridgeConnect", bullets: ["You must give true information and keep your password private.", "You are responsible for what you post and for following the community guidelines.", "You must be 13 or older."] },
    {
      heading: "Businesses, organisations, landlords and riders",
      bullets: [
        "You must be allowed to act for the business or organisation you register.",
        "Some applications are approved automatically from the information you give. DBI may check any listing later and suspend it if information is false.",
        "You are responsible for your products, prices, services, properties, trips and deliveries, and for following Ghanaian law, including tax and licensing rules.",
      ],
    },
    {
      heading: "Deals between users",
      paragraphs: ["BridgeConnect connects people. Sales, rentals, bookings, rides and deliveries are agreements between the users involved. DBI is not a party to them and does not hold payments. Meet in safe places, check goods and properties before paying, and report problems."],
    },
    { heading: "Content", paragraphs: ["You keep ownership of what you post. You allow DBI to show it on BridgeConnect and in previews when it is shared. DBI may remove content that breaks these terms or the law."] },
    { heading: "Suspension", paragraphs: ["DBI may limit or suspend accounts that break these terms, harm others or misuse the service. You may delete your account at any time."] },
    { heading: "Availability", paragraphs: ["We work to keep BridgeConnect running but cannot promise it will always be available or error-free. Emergency information in the app does not replace calling 112."] },
    { heading: "Liability", paragraphs: ["To the extent the law allows, DBI is not liable for losses caused by other users or by events outside its control."] },
    { heading: "Law", paragraphs: ["These terms are governed by the laws of the Republic of Ghana."] },
  ],
};

export const DOCUMENTS = { help: HELP, guidelines: GUIDELINES, privacy: PRIVACY, terms: TERMS } as const;
