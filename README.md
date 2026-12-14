# CSS Prep — Setup Guide (Stage 1 + Stage 2)

Your app is a **PWA** (Progressive Web App): one website that you can **install on Android and on your laptop**, which works **offline**. Everything below is free.

There are 3 parts:

- **Part A (required, ~10 min):** Put the app online with GitHub Pages so you get a link.
- **Part B (required, ~2 min per device):** Install the app on your Android phone and laptop.
- **Part C (optional, ~10 min):** Turn on cloud sync, so your phone and laptop share the same progress.

You do NOT need to install any programming tools.

---

## Part A — Put the app online (GitHub Pages)

### A1. Unzip the files
1. Download `css-prep-app.zip`.
2. Right-click it → **Extract All** (Windows) / double-click (Mac).
3. Open the extracted folder. You should see: `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest`, `supabase-setup.sql`, `README.md`, and two folders: `js` and `icons`.

### A2. Create a free GitHub account
1. Go to **https://github.com/signup**
2. Enter your email, a password and a username (example: `ali-css2028`). Remember the username.
3. Verify your email.

### A3. Create a repository (a project folder on GitHub)
1. Go to **https://github.com/new**
2. **Repository name:** type `css-prep`
3. Select **Public** (GitHub Pages is free only for public repositories; your study data is NOT stored here — only the app's code).
4. Tick **Add a README file**.
5. Click **Create repository**.

### A4. Upload the app files
1. On your new repository page, click **Add file** → **Upload files**.
2. Open the extracted folder on your computer, select **everything inside it** (all files AND the `js` and `icons` folders) and drag them into the browser window.
   - Important: drag the *contents* of the folder, not the folder itself. After upload, `index.html` must be at the top level of the repository, not inside another folder.
3. Wait until all files are listed, then click the green **Commit changes** button.
4. Check: on the repository page you should see `index.html`, `js`, `icons`, etc. Click the `js` folder — it should contain 5 files (`app.js`, `data.js`, `db.js`, `logic.js`, `sync.js`).

### A5. Turn on GitHub Pages
1. In your repository click **Settings** (top menu).
2. In the left menu click **Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Under **Branch**, choose **main** and **/ (root)**, then click **Save**.
5. Wait 1–2 minutes, then refresh the page. You will see: *"Your site is live at `https://YOUR-USERNAME.github.io/css-prep/`"*.
6. Open that link. The app should appear. **Bookmark this link.**

---

## Part B — Install the app

### On Android (Chrome)
1. Open **Chrome** on your phone and go to `https://YOUR-USERNAME.github.io/css-prep/`
2. Tap the **⋮** menu (top right) → **Add to Home screen** (or **Install app**) → **Install**.
3. The **CSS Prep** icon appears on your home screen. Open it from there — it runs full-screen like a normal app.
4. Open it once while online. After that it works **without internet**.

### On a laptop (Chrome or Edge)
1. Open the same link in Chrome or Edge.
2. Click the **install icon** (a small monitor with an arrow) at the right end of the address bar → **Install**.
   - Edge: **⋯** menu → **Apps** → **Install this site as an app**.
3. The app opens in its own window and gets a desktop/Start-menu icon.

> Without Part C, each device keeps its **own separate** data. Use **Settings → Download backup** regularly in that case.

---

## Part C — Cloud sync between phone and laptop (optional, free)

### C1. Create a Supabase account and project
1. Go to **https://supabase.com** → **Start your project** → sign up (you can use "Continue with GitHub").
2. Click **New project**.
   - **Name:** `css-prep`
   - **Database Password:** click **Generate a password** and save it somewhere (you won't need it in the app).
   - **Region:** choose the closest one (e.g. Mumbai / Singapore).
   - Plan: **Free**.
3. Click **Create new project** and wait ~2 minutes until it is ready.

### C2. Create the sync table
1. In the left menu click **SQL Editor** → **New query**.
2. Open the file `supabase-setup.sql` (from the app folder) with Notepad, **copy everything**, paste into the SQL Editor.
3. Click **Run**. You should see "Success. No rows returned".

### C3. (Recommended) Allow sign-in without email confirmation
1. Left menu → **Authentication** → **Sign In / Providers** (or **Providers**) → **Email**.
2. Turn **OFF** "Confirm email" → **Save**.
   (If you keep it ON, you must click the link in the confirmation email before signing in.)

### C4. Copy your two keys
1. Left menu → **Project Settings** (gear icon) → **API** (or **Data API** / **API Keys**).
2. Copy **Project URL** — looks like `https://abcdxyz.supabase.co`
3. Copy the **anon public** key — a long text starting with `eyJ...` (or a "publishable" key starting with `sb_publishable_`).
   - ⚠️ Never use the **service_role** / **secret** key in the app.

### C5. Connect the app (do this on BOTH phone and laptop)
1. Open CSS Prep → **Settings** → **Cloud sync**.
2. Paste **Project URL** and **anon public key** → **Save sync settings**.
3. First device: type your email and a password (6+ characters) → **Create account**.
   Other devices: type the same email/password → **Sign in**.
4. Status should show **✓ Synced**. The small dot next to "CSS Prep" turns green.

Sync then happens automatically: after every change, every 2 minutes, when you reopen the app, and as soon as internet comes back.

---

## Daily use (quick guide)

| What | How |
|---|---|
| Study a planned task | **Today** → **▶ Start** → study → **■ Finish** → confirm minutes → tick *"I have finished this unit"* when the unit is done |
| Already studied without timer | Tap **✓** on the task and enter the real minutes |
| Study something not in the plan | **＋ Log other study** |
| Change a unit's status | **Syllabus** → subject → open a topic → status dropdown |
| Write notes on a unit | **📝** button next to the unit |
| Changed daily hours | **Settings** → save → **Today** → **↻ Re-plan** |

**How numbers are calculated**
- **Today / Week / Month %** = minutes you completed on planned tasks ÷ planned minutes (each task capped at its planned time). Days you didn't open the app count as 0%.
- **Syllabus %** = completed units weighted by official FPSC marks (equal split where FPSC gives no marks).
- **Streak** = consecutive days with at least 30 minutes of logged study (changeable in Settings). Opening the app does not count.
- **XP** = 1 per minute studied + 25 per completed unit + 10 per revision. Level up every 300 XP.
- **Revision**: when you complete a unit, revisions are scheduled after 1 → 3 → 7 → 21 → 45 days and appear in your daily plan.

---

## Updating the app later
When I give you new files (Stage 2 etc.): GitHub repository → **Add file → Upload files** → drag the new files → **Commit changes**. Your study data is not affected (it lives on your devices and in Supabase, not on GitHub). Close and reopen the app twice to get the new version.

## Troubleshooting
- **Blank page on GitHub link:** make sure `index.html` is at the top level of the repository (step A4) and wait 2 minutes after enabling Pages.
- **No "Install" option:** use Chrome (Android) or Chrome/Edge (laptop) and make sure the address starts with `https://`.
- **Sync error "Invalid API key":** re-copy the anon key (Settings → Remove sync setup → paste again).
- **Sync error mentioning "records":** run `supabase-setup.sql` again (step C2).
- **Free Supabase projects pause after ~1 week with no activity.** If sync stops, open supabase.com → your project → **Restore**. Your local data is safe meanwhile.

---

# Stage 2 — what was added (M1–M6)

| Milestone | Features |
|---|---|
| M1 | Computer Science activated (official FPSC syllabus); per-subject daily minutes; 7 statuses; pass/mastery thresholds |
| M2 | Practice: 184 AI-generated MCQs, 26 AI written questions, past-paper library (import pack), written answers with word count |
| M3 | Timed MCQ and written mocks (auto-save, mark for review, auto-submit); evaluation rubric; "Copy for Claude evaluation" |
| M4 | Test-driven statuses (Test Passed / Needs Improvement / Mastered); Revision Center; Analytics |
| M5 | Vocabulary (spaced repetition, Roman Urdu), Newspaper log, optional free Gemini helper |
| M6 | Private library (Supabase Storage, private bucket) |

## Updating the app
Settings → Download backup → upload the new files to GitHub (Add file → Upload files → Commit) → wait 10 minutes → close and reopen the app twice. No database reset ever happens; upgrades only add new storage.

## Past papers (private)
`css-past-papers-CSPs.json` is **not** uploaded to GitHub. Import it once: Practice → Past Papers → Import. It syncs privately to your other devices.

## Gemini (optional, free tier)
Settings → AI helper → paste your key from aistudio.google.com/apikey. The key stays on that device only. Never enable billing. Free-tier prompts may be used by Google to improve its products.

## Private library (Supabase Storage)
Run `supabase-storage-setup.sql` once in Supabase → SQL Editor (already done for your project on 14 Dec 2026). Free plan: about 1 GB total, 50 MB per file. You must be signed in to cloud sync to upload or open files.

## Rollback
GitHub → Commits → open an earlier commit → "Browse files" shows the old version; re-upload those files to go back. Your data is not stored on GitHub, so rolling back the code does not delete progress.
