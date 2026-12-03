# CityXO Desk

A free, no-install web tool for influencer agencies whose goal is to **land brands and get work**. It runs entirely in your browser: no server, no account, no tracking. Your data stays on your device.

**Live app:** https://gradigymarketing-svg.github.io/cityxo-desk/

## What it does

| Screen | What it is for |
|---|---|
| **Brand Radar** | List brands you want to win. Tick the signals you have noticed (new launch, running ads, hiring marketing, new outlet, festival push, funding). CityXO Desk ranks them Hot, Warm or Cold from how strong and how recent the signals are and how well your creators fit. |
| **Outreach drafts** | One click writes a first message from the brand's strongest signal, in English or Hinglish, and sets a follow-up date. |
| **Pitch Match** | Choose a brand. Your creators are ranked for it (niche, city, language, engagement, rate vs budget). Pick deliverables and get the total cost, expected views, cost per 1,000 views, and a pitch you can copy or print. |
| **Pipeline** | Lead, Pitched, Replied, Negotiating, Won, Not interested. Follow-ups due show on the dashboard and as a badge in the menu. Reply rate and win rate are calculated for you. |
| **Creators and onboarding** | Roster with a checklist (consent, agreement, PAN, GST, payment, ad disclosure), a rate check, and a printable media kit per creator. Creators can onboard themselves from a link (see below). |
| **Case Studies** | Enter what a campaign delivered and get a one-page case study (views, engagement, cost per 1,000 views, cost per click, sales) to print or copy. |

## Try it

1. Open the live app, or download this repo and open `index.html` in a browser.
2. Click **Load sample data** to explore every screen. All sample names and numbers are invented and tagged "Sample". Remove them any time in Data & Settings.
3. Add your own brands and creators, or import them from CSV.

## Creator self-onboarding without a server

On the Creators page, copy the join link and send it to a creator. They fill the form on their phone and get a short code (`DD1.…`) to send you on WhatsApp or email. Paste the code into CityXO Desk to add them to your roster. Their details never touch a server.

## Creator database

The Creators page is a small influencer CRM that runs in your browser (and stays encrypted):

- Filters for status, city, niche, tag and vetting decision; search; sorting; 50 per page.
- Data-health chips: no stats, no rate, minors, possible duplicates, bad email, no niche, not vetted.
- Select many creators, then tag, set status, set vetting or availability, mark contacted, export or delete in one go.
- Social buttons on every creator (Instagram from the handle, plus YouTube, Facebook, LinkedIn, X and website). Paste a link or just a username; links open in a new tab and only safe https addresses are accepted.
- Profile photo for each creator and logo for each brand (PNG, JPG or WebP). Images are shrunk on your device and saved inside the encrypted workspace; nothing is uploaded anywhere.
- Admin page: workspace health, security status (failed unlock attempts, last unlock, last backup), this-device details and a searchable, exportable activity log. The log is stored inside the encrypted workspace. A browser-only app cannot see IP addresses; that needs a server.
- **Brand Database**: every brand with its decision-maker and second contact, search by person, role, phone or email, filters for stage and data gaps (no decision-maker, no way to reach them, do not contact, possible duplicates), CSV import that merges contacts into existing brands without overwriting, and CSV export.
- **Brand page** (open any brand from Pipeline or Radar): several contacts per brand with WhatsApp, email and Instagram buttons, a "why now" trigger note, a Day 1, 3, 7, 12 outreach sequence with ready-made messages, a 10-step client onboarding checklist, and a printable creator brief with disclosure wording.
- **Deals and payments** (inside a campaign): per-creator fee, advance and balance, usage rights and end date, exclusivity, disclosure check, promo code and uses, with alerts on the dashboard.
- **Client report and renewals**: a printable report built around one headline number, and reminders to send the report and propose the next round.
- Do-not-contact flags stop outreach messages. Reminders appear when you open the app; a static page cannot send them while closed.
- Edit followers, average views and Reel rate straight in the table.
- Duplicate finder (same phone or email) with a merge that fills the gaps.
- Per-creator tags, past brand partners, vetting decision (proceed, conditional, drop), availability and a contact log.
- Import the cityxo.com sign-up export (cleans names and cities, merges repeat sign-ups, skips test rows, flags under-18s).

## How Pitch Match works

Each creator is scored 0 to 100 for the chosen brand from: niche fit, same city, language, engagement judged against account size, budget fit, past work with the brand, competitor conflicts, vetting status and availability. Every point is explained, and warnings are shown separately. The signals follow what agency and creator-platform guidance keeps recommending: topical fit, audience and engagement quality over raw follower count, brand history and safety, and vetting before each campaign (sources: Sprout Social, Modash, Collabstr, HypeAuditor, Influencity and Kolsquare feature pages, HubSpot's LinkedIn creator-vetting scorecard).

Rules that are never overridden: creators under 18 and creators marked "drop" are not matched, and a creator with no stats is capped at 55 and marked low confidence. Filters narrow the shortlist (same city, onboarded only, has stats, vetted only, tag, minimum followers, hide warnings). The engagement benchmarks are rules of thumb, not market data.

## Working as a team (two copies that drift apart)

Each person's browser holds its own encrypted copy. To bring two copies together, use Data & Settings, then "Merge a teammate's backup":

1. Your teammate downloads an encrypted backup and sends you the file (their passphrase can differ from yours).
2. You pick the file, enter its passphrase, and review: new creators, brands and campaigns are added, blanks are filled, tags, notes and contact logs are combined.
3. Only real conflicts (you both typed different followers, rates, stage and so on) are listed. Pick Mine or Theirs for each.
4. A backup of your current data is downloaded first, then the merge is applied.

Creators are matched by internal id, then by Instagram handle, so people who imported the same sign-up export separately still line up. Deletions are not merged (a deleted creator returns if the other copy still has them), and "Restore" still replaces everything. Pass the merged copy back to your teammate the same way, or agree one person owns the master. For live shared data with per-person logins, a backend is needed.

Destructive actions (Delete all data, Erase workspace, bulk delete) use a two-step guard: read the summary and tick to continue, then type DELETE or ERASE. An encrypted backup can download first.

## Security model (read this)

CityXO Desk is a static site, so there is no server and no server-side login. Instead the whole workspace is **encrypted in your browser** and unlocked with a team passphrase.

- Data is encrypted with AES-256-GCM. The key comes from your passphrase via PBKDF2-SHA256 (600,000 iterations, random salt). A fresh IV is used on every save. Tampering is detected.
- The passphrase and key stay in memory only. Locking, reloading or closing the tab discards them. Auto-lock runs after 5 to 60 minutes of inactivity.
- Backups are encrypted `.ddvault` files that are safe to keep in Drive. Creator join codes are encrypted to your workspace key (ECDH P-256 + AES-GCM), so a code intercepted on WhatsApp is unreadable.
- A strict Content-Security-Policy blocks outside scripts and all network requests from the page.
- Never commit real creator data to this repo. Import it in the browser; it is stored encrypted.

Limits, stated plainly:
- There is no passphrase recovery. Lose it and the data is gone.
- Anyone who gets your passphrase can open a backup. Use a long passphrase and a password manager.
- Malware or a keylogger on a team member's device defeats any browser app.
- Data lives per browser. Sharing happens through encrypted backups and the shared passphrase, not live sync.
- Per-person accounts, revoking one teammate, MFA and live shared data need a backend (for example Supabase or Firebase with MFA).

## How the scores work

These are rules of thumb you can inspect in `logic.js`, not predictions.

- **Priority** = 60% signal score + 40% average fit of your best three creators.
- **Signal score**: each signal has a weight (new launch 20, running ads 18, hiring marketing 14, new outlet 14, festival push 10, funding 10, little creator content 8, active on Instagram 6). Signals lose weight as they age: full for 30 days, then 75%, 50%, 30%.
- **Creator fit**: niche match counts most (a generic "lifestyle" tag counts little), then same city, shared language, engagement, views relative to followers, and whether the Reel rate fits the budget band.
- **Rate check** compares a creator's cost per 1,000 views with the other onboarded creators in **your** roster (needs 3 or more peers). It does not use outside market rates.
- **Expected views** in a pitch assume each Reel performs near the creator's recent average. It is an estimate and the pitch says so.

## What it does not do

- It does not scrape Instagram or look up brand data. You enter the signals you notice. This keeps it within platform rules and honest about what it knows.
- It is not a replacement for contracts, invoicing or a finance system. Keep PAN, bank and other sensitive numbers in your own secure process; the checklist only records that you collected them.
- Data lives in your browser's local storage. Clearing browser data deletes it, so use **Data & Settings → Download backup** regularly. Two people cannot share one roster live; share backups or CSV exports instead.

## Develop

No build step. Plain HTML, CSS and JavaScript.

```
logic.js      pure functions (scoring, matching, pitch, CSV, join codes)
app.js        the interface
sample.js     invented sample data
style.css     styles, including print layouts
tests/        unit tests for the logic
```

```
node --test tests/logic.test.js
python3 -m http.server 8000   # then open http://localhost:8000
```

## Publish your own copy

Fork or upload this repo, then in **Settings → Pages** choose "Deploy from a branch", branch `main`, folder `/ (root)`.

## Licence

MIT.

## Campaign execution

On each campaign, per creator:

- **Delivery tracker:** stage (briefed, draft in, changes asked, approved, posted), draft and post due dates, revision rounds, a pause flag with a reason. Late drafts and posts show on the campaign page and the dashboard, with a ready WhatsApp or copy-able reminder.
- **Draft approval:** optional client-review tick per campaign. Moving a draft to "changes asked" counts a revision round.
- **Tracking kit:** one UTM link and one code per creator, an attribution window and a written tie-breaker rule (code wins or link wins). There is no QR code yet.
- **Payout sheet:** fee, TDS (percent you set; nothing is assumed), optional 18% GST, net payable, invoice number, pay-by date. Not tax advice.
- **Backups:** pick backup creators; "Swap in a backup" carries over fee, rights and dates.
- **Rights and ads:** a partnership ad code field, and an alert when paid ads are agreed without one.
- **Results checks:** reminders 7 and 30 days after each post until you tick them off.

Reminders show only while the app is open.

## Proposals

Proposals (sidebar) builds a brand-ready proposal from data already in the workspace: a decision summary with one KPI, audience, campaign proof with links to live posts (added on each campaign), creator network strength by category, city, tier and language, a scored shortlist with details still to confirm, deliverables, a dated timeline, up to three itemised budget scenarios, measurement, rights and terms, backups and a next step with a validity date. Print or save as PDF from the page. Status (draft, sent, won, lost) and the reason a proposal was lost are tracked for a win rate. Proposals are stored in the encrypted workspace and included in backups.

Also on each proposal: usage rights and payment terms, a compliance checklist for India (disclosure, claims, TDS on non-cash benefits, GST, SEBI, data), two approval gates with a stop rule, backup creators, an optional rate card by tier taken from your own roster, a one-page version, a standalone HTML download, and a one-click "Create campaign from this" that fills creators, fees, dates and usage rights. The Proposals page also lists proposals to follow up, a usage rights register (rights ending within 60 days or ended in the last 90) and win rate by category, size and lost reason.
