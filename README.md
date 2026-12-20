# MODDHO PARA JAMA MASJID — Mosque Management Web App

Pure HTML + JavaScript (ES modules) + Firebase (Authentication, Cloud Firestore). **No build step, no npm install, no paid services** (Firebase Spark free plan is enough).

## Features
- Public site: landing page, live prayer times, announcements, events, Janazah, Ramadan timetable, public finance totals.
- Members: register / login with **mobile number + password**, profile, change password, contact committee, maintenance requests.
- Separate **Admin Login** (`#/admin-login`) and Admin Panel with roles: Super Admin, Chairman, Treasurer, Secretary, Imam (enforced in Firestore Rules).
- Donations (General, Zakat, Sadaqah, Jumu'ah, Ramadan, anonymous) + **PDF receipts**; Expenses; automatic balance (Donations − Expenses); monthly stats; **PDF financial reports**.
- Staff & committee, salaries, attendance; Members (search, edit, deactivate); Madrasah (students, teachers, classes, attendance, results); Announcements; Events; Ramadan/Sehri/Iftar/Taraweeh; Janazah; private Nikah records; PDF export on every module.
- Real-time updates (Firestore listeners). All numbers come from the database — no fake statistics.

## Setup (10 minutes)
1. **Firebase Console → Build → Authentication → Get started → Sign-in method → enable "Email/Password".**
   (The app turns mobile numbers into hidden logins like `9XXXXXXXXX@moddhopara.app`; no email is ever sent.)
2. **Build → Firestore Database → Create database** (production mode).
3. **Publish the security rules** — either paste `firestore.rules` into Firestore → Rules → Publish, or run `firebase deploy --only firestore:rules`.
4. Run the app (any static server — Firebase config is already in `js/firebase.js`):
   ```
   cd moddho-para-jama-masjid
   python3 -m http.server 8080      # then open http://localhost:8080
   ```
   (Opening index.html by double-click will NOT work because ES modules need http.) `localhost` is authorised in Firebase Auth by default.
5. **Create the first Super Admin immediately** (before sharing the link): open `http://localhost:8080/#/admin-login` → click **"First-time setup"** → enter name, mobile, password. This works only once; after that the link disappears and only a Super Admin can create more admins (Admin Panel → Admin Accounts).
6. In the Admin Panel set **Prayer Schedule**, then add announcements, events, donations, etc.

## Deployment
### Option A — Firebase Hosting (recommended, free)
```
npm i -g firebase-tools
firebase login
firebase deploy          # deploys hosting + firestore rules (project: moddho-para-jama-masjid)
```
### Option B — Vercel / Netlify / GitHub Pages
Upload the folder as a static site (no build command, output directory `.`).
### After deploying to any custom domain
Firebase Console → Authentication → Settings → **Authorized domains** → add your domain (Firebase Hosting domains are added automatically).

## Customisation
- Currency: `CUR` / `CUR_PDF` in `js/modules.js` (default ₹ / "Rs."; use ৳ / "BDT" for Bangladesh).
- Fields of any module (donations, madrasah, …): edit the `MODULES` list in `js/modules.js`.
- Mosque name & logo: `assets/logo.png`, `NAME` in `js/modules.js`, `index.html`.

## Security notes
- The Firebase web config/API key is **meant to be public**; real protection comes from `firestore.rules`. Never skip step 3.
- Admin roles live in the `admins` collection and can only be written by a Super Admin. Users cannot give themselves roles.
- Donor details, members, staff, madrasah, Nikah records are readable by authorised admins only. The public sees just totals in `stats/finance`.
- "Remove admin" deletes the role (access ends immediately). The underlying login can be deleted in Authentication → Users.
- Deactivating a member blocks login in the app; to hard-block, also disable the user in Firebase Authentication.
- Optional hardening: enable Firebase App Check and set daily budget alerts.

## Known limits
- PDFs use a built-in Latin font: English text prints perfectly; Bengali/Arabic text will not render in PDF files (it displays correctly on screen).
- Totals in `stats/finance` are updated when a donation/expense is added or deleted (donations/expenses are add/delete only, so audit history stays honest).
- Prayer times are entered by the Imam/admin (no automatic calculation).

## Structure
```
index.html  manifest.json  firebase.json  .firebaserc  firestore.rules

js/firebase.js (config) · js/modules.js (roles + module definitions) · js/app.js (app logic)
```

> NOTE: This is the FLAT version. All files sit in one folder (no sub-folders), so it can be uploaded from a phone. Upload every file in this folder to the repository root.

## Members: add, reset, remove
- Admin Panel → Members → **+ Add member** creates a login (mobile + temporary password) for someone without a smartphone.
- Forgotten member password: Firebase Console → Authentication → Users → delete that login, delete the old member record in Members, then **+ Add member** again with a new temporary password. (Setting another person's password directly needs Cloud Functions, which requires the paid Blaze plan.)
- Every admin can change their own password under **My Password**.
