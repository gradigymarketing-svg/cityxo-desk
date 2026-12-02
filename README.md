# dealdesk

A free, no-install web tool for influencer agencies whose goal is to **land brands and get work**. It runs entirely in your browser: no server, no account, no tracking. Your data stays on your device.

**Live app:** https://gradigymarketing-svg.github.io/dealdesk/

## What it does

| Screen | What it is for |
|---|---|
| **Brand Radar** | List brands you want to win. Tick the signals you have noticed (new launch, running ads, hiring marketing, new outlet, festival push, funding). dealdesk ranks them Hot, Warm or Cold from how strong and how recent the signals are and how well your creators fit. |
| **Outreach drafts** | One click writes a first message from the brand's strongest signal, in English or Hinglish, and sets a follow-up date. |
| **Pitch Match** | Choose a brand. Your creators are ranked for it (niche, city, language, engagement, rate vs budget). Pick deliverables and get the total cost, expected views, cost per 1,000 views, and a pitch you can copy or print. |
| **Pipeline** | Lead, Pitched, Replied, Negotiating, Won, Lost. Follow-ups due show on the dashboard and as a badge in the menu. Reply rate and win rate are calculated for you. |
| **Creators and onboarding** | Roster with a checklist (consent, agreement, PAN, GST, payment, ad disclosure), a rate check, and a printable media kit per creator. Creators can onboard themselves from a link (see below). |
| **Case Studies** | Enter what a campaign delivered and get a one-page case study (views, engagement, cost per 1,000 views, cost per click, sales) to print or copy. |

## Try it

1. Open the live app, or download this repo and open `index.html` in a browser.
2. Click **Load sample data** to explore every screen. All sample names and numbers are invented and tagged "Sample". Remove them any time in Data & Settings.
3. Add your own brands and creators, or import them from CSV.

## Creator self-onboarding without a server

On the Creators page, copy the join link and send it to a creator. They fill the form on their phone and get a short code (`DD1.…`) to send you on WhatsApp or email. Paste the code into dealdesk to add them to your roster. Their details never touch a server.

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
