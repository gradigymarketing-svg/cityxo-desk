const test = require("node:test");
const assert = require("node:assert/strict");
const DD = require("../logic.js");

const creators = [
  { id: "a", name: "Asha", handle: "asha", niche: ["food", "lifestyle"], city: "Jabalpur", languages: ["hindi"], followers: 40000, avgViews: 20000, avgEngagements: 1200, rateReel: 8000, rateStory: 1500, status: "onboarded" },
  { id: "b", name: "Bhav", handle: "bhav", niche: ["fitness"], city: "Bhopal", languages: ["hindi"], followers: 90000, avgViews: 30000, avgEngagements: 600, rateReel: 20000, status: "onboarded" },
  { id: "c", name: "Chitra", handle: "chitra", niche: ["travel"], city: "Jabalpur", languages: ["english"], followers: 20000, avgViews: 9000, avgEngagements: 500, rateReel: 5000, status: "onboarded" },
  { id: "d", name: "Dev", handle: "dev", niche: ["tech"], city: "Indore", followers: 15000, avgViews: 5000, rateReel: 4000, status: "invited" },
];

test("formatting", () => {
  assert.equal(DD.fmtINR(1234567), "₹12,34,567");
  assert.equal(DD.fmtINR(950), "₹950");
  assert.equal(DD.fmtCompact(125000), "1.3L");
  assert.equal(DD.fmtCompact(12500), "12.5K");
  assert.equal(DD.fmtCompact(999), "999");
});

test("signal score is higher with more signals and decays with age", () => {
  const none = DD.signalScore({ signals: {} }, "2026-12-01");
  const some = DD.signalScore({ signals: { newLaunch: true, runningAds: true, hiringMarketing: true } }, "2026-12-01");
  assert.equal(none.score, 0);
  assert.ok(some.score >= 70 && some.score <= 100, "3 strong signals read as hot: " + some.score);
  const old = DD.signalScore({ signals: { newLaunch: true, runningAds: true, hiringMarketing: true }, signalDate: "2026-06-01" }, "2026-12-01");
  assert.ok(old.score < some.score);
});

test("creator fit rewards niche and city, penalises over-budget", () => {
  const brand = { category: "cafe", city: "Jabalpur", budgetBand: "<25k" };
  const asha = DD.creatorFit(brand, creators[0]);
  const bhav = DD.creatorFit(brand, { ...creators[1], rateReel: 40000 });
  assert.ok(asha.score > bhav.score);
  assert.ok(asha.reasons.some(r => r.startsWith("Niche match")));
  assert.ok(asha.reasons.some(r => r.startsWith("Same city")));
  assert.ok(bhav.flags.some(r => r.includes("above this budget")));
});

test("matchCreators sorts best first and drops zero scores", () => {
  const m = DD.matchCreators({ category: "cafe", city: "Jabalpur", budgetBand: "25k-1L" }, creators, { n: 3 });
  assert.equal(m[0].creator.id, "a");
  assert.ok(m.every(x => x.score > 0));
  assert.ok(m.length <= 3);
});

test("lead priority labels", () => {
  const hot = DD.leadPriority({ category: "cafe", city: "Jabalpur", budgetBand: "25k-1L", signals: { newLaunch: true, runningAds: true, hiringMarketing: true } }, creators, "2026-12-01");
  assert.equal(hot.label, "Hot");
  const cold = DD.leadPriority({ category: "other", city: "Delhi", signals: {} }, creators, "2026-12-01");
  assert.equal(cold.label, "Cold");
});

test("outreach copy mentions the strongest signal and uses contact first name", () => {
  const t = DD.outreachLine({ name: "Lakeview Cafe", city: "Jabalpur", contact: { name: "Rohit Jain" }, signals: { newOutlet: true, runningAds: true } }, { name: "Gradigy", owner: "Sam" });
  assert.match(t, /^Hi Rohit,/);
  assert.match(t, /new outlet/i);
  assert.match(t, /Gradigy/);
  const h = DD.outreachLine({ name: "X", city: "Jabalpur", signals: {} }, {}, { tone: "hinglish" });
  assert.match(h, /Hum Jabalpur/);
});

test("pitch totals, fee and cost per 1000 views", () => {
  const p = DD.buildPitch({ name: "Lakeview" }, [{ creator: creators[0], reels: 2, stories: 2 }, { creator: creators[2], reels: 1 }], { name: "Agency" }, { feePct: 10 });
  assert.equal(p.totalCost, 2 * 8000 + 2 * 1500 + 5000);
  assert.equal(p.fee, Math.round(p.totalCost * 0.1));
  assert.equal(p.totalViews, 2 * 20000 + 9000);
  assert.ok(Math.abs(p.cpm - p.total / p.totalViews * 1000) < 1e-9);
  assert.match(p.text, /estimate, not a guarantee/);
});

test("rate check needs 3 peers, then compares to roster median", () => {
  const few = DD.rateCheck(creators[0], creators.slice(0, 2));
  assert.equal(few.status, "few");
  const roster = [
    { id: "1", avgViews: 10000, rateReel: 5000 }, { id: "2", avgViews: 10000, rateReel: 6000 },
    { id: "3", avgViews: 10000, rateReel: 7000 }, { id: "4", avgViews: 10000, rateReel: 6000 },
  ];
  assert.equal(DD.rateCheck({ id: "x", avgViews: 10000, rateReel: 15000 }, roster).status, "high");
  assert.equal(DD.rateCheck({ id: "x", avgViews: 10000, rateReel: 6000 }, roster).status, "ok");
  assert.equal(DD.rateCheck({ id: "x", avgViews: 10000, rateReel: 2000 }, roster).status, "low");
  assert.equal(DD.rateCheck({ id: "x" }, roster).status, "missing");
});

test("checklist progress", () => {
  const p = DD.checklistProgress({ checklist: { consent: true, pan: true } });
  assert.equal(p.done, 2);
  assert.equal(p.total, DD.CHECKLIST.length);
  assert.equal(p.missing.length, DD.CHECKLIST.length - 2);
});

test("validation", () => {
  assert.ok(DD.validateCreator({}).length >= 3);
  assert.deepEqual(DD.validateCreator({ name: "A", handle: "@a.b_c", followers: "1,200", email: "a@b.co" }), []);
  assert.ok(DD.validateCreator({ name: "A", handle: "bad handle!", followers: 5 }).length);
  assert.ok(DD.validateBrand({ name: "" }).length);
});

test("follow-ups due and pipeline stats", () => {
  const brands = [
    { id: 1, stage: "pitched", nextFollowUp: "2026-11-30" }, { id: 2, stage: "pitched", nextFollowUp: "2026-12-05" },
    { id: 3, stage: "won", nextFollowUp: "2026-11-01" }, { id: 4, stage: "replied" }, { id: 5, stage: "lead" },
  ];
  assert.deepEqual(DD.followUpsDue(brands, "2026-12-02").map(b => b.id), [1]);
  const s = DD.pipelineStats(brands);
  assert.equal(s.pitched, 4);
  assert.equal(s.replyRate, 2 / 4);
  assert.equal(s.winRate, 1 / 4);
  assert.equal(DD.pipelineStats([]).replyRate, null);
});

test("campaign metrics and case study", () => {
  const c = { title: "Monsoon", budget: 30000, results: { views: 150000, reach: 90000, likes: 6000, comments: 300, saves: 900, shares: 400, clicks: 800, sales: 120000 }, quote: "Great reach." };
  const m = DD.campaignMetrics(c);
  assert.equal(m.engagements, 7600);
  assert.ok(Math.abs(m.er - 7600 / 150000) < 1e-9);
  assert.equal(m.cpm, 200);
  assert.equal(m.roas, 4);
  const t = DD.caseStudyText(c, { name: "Lakeview" }, [creators[0]], { name: "Agency" });
  assert.match(t, /1\.5L views/);
  assert.match(t, /4\.0x of spend/);
  assert.match(DD.caseStudyText({ title: "x" }, { name: "B" }, [], {}), /Add results/);
  assert.equal(DD.campaignMetrics({ results: {} }).er, null);
});

test("csv parse handles quotes, commas, CRLF, BOM", () => {
  const rows = DD.parseCSV('﻿Name,Handle,Niche\r\n"Asha, K",@asha,"food,lifestyle"\r\nBhav,bhav,fitness\r\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, "Asha, K");
  assert.equal(rows[0].niche, "food,lifestyle");
  assert.equal(DD.parseCSV("").length, 0);
});

test("csv export escapes quotes and blocks formula injection", () => {
  const out = DD.toCSV([{ a: '=HYPERLINK("x")', b: 'say "hi", ok', c: -5 }], ["a", "b", "c"]);
  assert.ok(out.includes("\"'=HYPERLINK"));
  assert.ok(out.includes('"say ""hi"", ok"'));
  assert.ok(out.endsWith(",-5"));
});

test("creator and brand rows", () => {
  const c = DD.creatorFromRow({ name: "Z", handle: "@z", niche: "food;travel", followers: "12,000", avg_views: "4000", rate_reel: "3000" });
  assert.deepEqual(c.niche, ["food", "travel"]);
  assert.equal(c.followers, 12000);
  assert.equal(c.handle, "z");
  const b = DD.brandFromRow({ name: "B", category: "Cafe", newlaunch: "yes", runningads: "0" });
  assert.equal(b.category, "cafe");
  assert.equal(b.signals.newLaunch, true);
  assert.equal(b.signals.runningAds, false);
});

test("join code round trip, unicode, and rejects garbage", () => {
  const c = { name: "Ananya शर्मा", handle: "@ananya", niche: ["food"], city: "Jabalpur", languages: ["hindi"], followers: 5000, avgViews: 2000, rateReel: 2500, email: "a@b.co", consent: true };
  const code = DD.encodeJoin(c);
  assert.ok(code.startsWith("DD1."));
  const back = DD.decodeJoin(code);
  assert.equal(back.name, "Ananya शर्मा");
  assert.equal(back.handle, "ananya");
  assert.equal(back.status, "invited");
  assert.equal(back.checklist.consent, true);
  assert.throws(() => DD.decodeJoin("hello"), /creator code/);
  assert.throws(() => DD.decodeJoin("DD1.%%%"), /damaged/);
  assert.throws(() => DD.decodeJoin("DD1." + Buffer.from('{"name":""}').toString("base64")), /required/);
  assert.throws(() => DD.decodeJoin("DD1." + Buffer.from("[1]").toString("base64")), /damaged/);
});

test("dates", () => {
  assert.equal(DD.addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(DD.daysBetween("2026-11-01", "2026-12-01"), 30);
});

test("pitch allows stories only and zero reels", () => {
  const p = DD.buildPitch({ name: "B" }, [{ creator: creators[0], reels: 0, stories: 2 }], {}, {});
  assert.equal(p.totalCost, 3000);
  assert.equal(p.totalViews, 0);
  assert.match(p.text, /Deliverables: 2 Stories/);
  assert.equal(p.cpm, null);
});

test("parseCityXO cleans a CITY XO export", () => {
  const H = ["Submitted (IST)","Full name","Instagram username","WhatsApp number","Email ID","Date of birth","Gender","City","Content category","Languages","Contact consent","CTA / source","Page","Lead ID"].join("\t");
  const row = (n,h,p,e,dob,city,cat) => ["1 Jan 2026, 1:00 pm IST",n,h,p,e,dob,"Female",city,cat,"Hindi, English","Given","x","/join-us","id"+h].join("\t");
  const txt = [H,
    row("riya jain","@riya_j","+911","riya@x.com","1 Jan 2005 (age 21)","JABALPUR","Food"),
    row("Riya Jain","@Riya_J","+911","riya@x.com","1 Jan 2005 (age 21)","Jabalpur, MP","Food"),
    row("Teen One","@teen1","+912","t@x.com","1 Jan 2010 (age 16)","Jabalpur","Fashion"),
    row("Bad Dob","@baddob","+913","b@gamail.com","1 Oct 2026 (age 0)","Delhi","Other"),
    row("testing","@testing","+914","t@x.com","1 Oct 2026 (age 0)","x","Food")].join("\n");
  const r = DD.parseCityXO(txt);
  assert.equal(r.ok, true); assert.equal(r.creators.length, 3); assert.equal(r.tests, 1); assert.equal(r.merged, 1);
  assert.equal(r.minors, 1); assert.equal(r.badEmail, 1);
  const riya = r.creators.find(c => c.handle.toLowerCase() === "riya_j");
  assert.equal(riya.name, "Riya Jain"); assert.equal(riya.city, "Jabalpur"); assert.deepEqual(riya.niche, ["food"]); assert.equal(riya.status, "invited");
  assert.ok(r.creators.find(c => c.handle === "teen1").notes.includes("MINOR"));
  assert.deepEqual(r.creators.find(c => c.handle === "baddob").niche, []);
  assert.equal(DD.parseCityXO("a,b\n1,2").ok, false);
});

test("creatorFit: minors, dropped creators and creators with no stats", () => {
  const brand = { name: "Cafe X", category: "cafe", city: "Jabalpur", budgetBand: "25k-1L" };
  const minor = DD.creatorFit(brand, { niche: ["food"], city: "Jabalpur", followers: 5000, minor: true });
  assert.equal(minor.score, 0); assert.equal(minor.excluded, true);
  assert.equal(DD.creatorFit(brand, { niche: ["food"], city: "Jabalpur", followers: 5000, age: 16 }).excluded, true);
  assert.equal(DD.creatorFit(brand, { niche: ["food"], followers: 5000, vet: "drop" }).excluded, true);
  const nostats = DD.creatorFit(brand, { niche: ["food", "cafe"], city: "Jabalpur", languages: ["hindi"], followers: 0, status: "onboarded" });
  assert.ok(nostats.score <= 55); assert.ok(nostats.flags.some(f => f.startsWith("No stats"))); assert.equal(nostats.confidence, "low");
});

test("creatorFit: engagement is judged against account size, competitors and history", () => {
  const brand = { name: "Cafe X", category: "cafe", city: "Jabalpur", budgetBand: "25k-1L", competitors: "Brew Bros, Mocha Hub" };
  const base = { niche: ["food"], city: "Jabalpur", followers: 50000, avgViews: 20000, rateReel: 8000, status: "onboarded" };
  const strong = DD.creatorFit(brand, { ...base, avgEngagements: 2500 });   // 5% of followers
  const weak = DD.creatorFit(brand, { ...base, avgEngagements: 300 });      // 0.6%
  assert.ok(strong.score > weak.score);
  assert.ok(strong.reasons.some(r => r.startsWith("Engagement well above")));
  assert.ok(weak.flags.some(f => f.startsWith("Low engagement")));
  const conflict = DD.creatorFit(brand, { ...base, avgEngagements: 2500, pastBrands: ["Mocha Hub"] });
  assert.ok(conflict.flags.some(f => f.includes("competitor"))); assert.ok(conflict.score < strong.score);
  const repeat = DD.creatorFit(brand, { ...base, avgEngagements: 2500, pastBrands: ["cafe x"] });
  assert.ok(repeat.reasons.includes("Has worked with this brand before"));
  const vetted = DD.creatorFit(brand, { ...base, avgEngagements: 2500, vet: "proceed" });
  assert.equal(vetted.confidence, "high"); assert.ok(vetted.score >= strong.score);
  const busy = DD.creatorFit(brand, { ...base, avgEngagements: 2500, availability: "busy" });
  assert.ok(busy.flags.includes("Marked busy"));
});

test("matchCreators filters", () => {
  const brand = { name: "B", category: "cafe", city: "Jabalpur", budgetBand: "25k-1L" };
  const list = [
    { id: "1", name: "A", niche: ["food"], city: "Jabalpur", followers: 8000, avgViews: 3000, avgEngagements: 300, status: "onboarded", vet: "proceed", tags: ["top"] },
    { id: "2", name: "B", niche: ["food"], city: "Indore", followers: 9000, avgViews: 3000, avgEngagements: 300, status: "onboarded" },
    { id: "3", name: "C", niche: ["food"], city: "Jabalpur", followers: 0, status: "invited" },
  ];
  assert.equal(DD.matchCreators(brand, list, { n: 9 }).length, 3);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, sameCityOnly: true }).map(m => m.creator.id).sort(), ["1", "3"]);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, requireStats: true }).map(m => m.creator.id).sort(), ["1", "2"]);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, vettedOnly: true }).map(m => m.creator.id), ["1"]);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, tag: "TOP" }).map(m => m.creator.id), ["1"]);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, onboardedOnly: true }).map(m => m.creator.id).sort(), ["1", "2"]);
  assert.deepEqual(DD.matchCreators(brand, list, { n: 9, minFollowers: 8500 }).map(m => m.creator.id), ["2"]);
  assert.ok(DD.matchCreators(brand, list, { n: 9, hideFlagged: true }).every(m => m.flags.length === 0));
});

test("database health: issues, completeness, duplicates, merge", () => {
  const all = [
    { id: "1", name: "Z One", handle: "z1", phone: "+91 98765 43210", email: "z@x.com", niche: ["food"], followers: 0, tags: ["a"], notes: "n1", status: "invited" },
    { id: "2", name: "Z Two", handle: "z2", phone: "9876543210", email: "", niche: [], followers: 9000, avgViews: 3000, rateReel: 2000, city: "Delhi", tags: ["b", "A"], pastBrands: ["Cafe X"], status: "onboarded", log: [{ date: "2026-01-01", type: "note", note: "hi" }] },
    { id: "3", name: "Solo", handle: "solo", phone: "1111111111", email: "bad", niche: ["travel"], followers: 5000, age: 16 },
  ];
  assert.deepEqual(DD.creatorIssues(all[0], all).sort(), ["dup", "nostats"]);
  assert.deepEqual(DD.creatorIssues(all[2], all).sort(), ["bademail", "minor", "norate"]);
  assert.ok(DD.completeness(all[1]) > DD.completeness(all[0]));
  const groups = DD.findDuplicates(all); assert.equal(groups.length, 1); assert.deepEqual(groups[0].map(c => c.id), ["1", "2"]);
  const m = DD.mergeCreators(all[0], all[1]);
  assert.equal(m.followers, 9000); assert.equal(m.city, "Delhi"); assert.equal(m.status, "onboarded"); assert.equal(m.handle, "z1");
  assert.deepEqual(m.tags, ["a", "b"]); assert.deepEqual(m.pastBrands, ["cafe x"]); assert.ok(m.notes.includes("Merged with @z2")); assert.equal(m.log.length, 1);
  assert.equal(DD.engagementBenchmark(3000) > DD.engagementBenchmark(2000000), true);
});

test("mergeWorkspaces combines two diverged copies without losing data", () => {
  const base = () => ({ agency: { name: "A", owner: "", email: "", city: "" }, creators: [], brands: [], campaigns: [] });
  const mine = base(), theirs = base();
  mine.creators.push({ id: "c1", name: "Riya", handle: "riya", city: "Jabalpur", followers: 10000, rateReel: 0, phone: "1", niche: ["food"], tags: ["a"], status: "invited", notes: "mine note", log: [{ date: "2026-12-01", note: "called" }], checklist: { pan: true } });
  theirs.creators.push({ id: "zz9", name: "Riya J", handle: "Riya", city: "Jabalpur", followers: 12000, rateReel: 5000, phone: "", niche: ["food", "travel"], tags: ["b"], status: "onboarded", notes: "their note", log: [{ date: "2026-12-02", note: "sent brief" }], checklist: { gst: true }, lastContact: "2026-12-02" });
  theirs.creators.push({ id: "c9", name: "New", handle: "newbie", followers: 500 });
  mine.creators.push({ id: "c5", name: "Only mine", handle: "onlymine" });
  mine.brands.push({ id: "b1", name: "Cafe X", city: "Jabalpur", stage: "lead", signals: { newLaunch: true }, contact: {}, history: [] });
  theirs.brands.push({ id: "bx", name: "cafe x", city: "jabalpur", stage: "pitched", signals: { runningAds: true }, contact: { email: "e@x.com" }, history: [{ date: "2026-12-02", type: "note", note: "pinged" }] });
  theirs.campaigns.push({ id: "k1", brandId: "bx", title: "Launch", creatorIds: ["zz9", "c9"], results: { views: 1000 } });
  const first = DD.mergeWorkspaces(mine, theirs);
  const m = first.merged;
  assert.equal(m.creators.length, 3); assert.equal(first.stats.addedCreators, 1); assert.equal(first.stats.combined >= 1, true);
  const riya = m.creators.find(c => c.id === "c1");
  assert.equal(riya.rateReel, 5000);                    // blank filled from theirs
  assert.equal(riya.phone, "1");                         // kept mine
  assert.equal(riya.status, "onboarded");                // progress wins
  assert.deepEqual(riya.niche.sort(), ["food", "travel"]); assert.deepEqual(riya.tags.sort(), ["a", "b"]);
  assert.equal(riya.log.length, 2); assert.ok(riya.notes.includes("mine note") && riya.notes.includes("their note"));
  assert.deepEqual(Object.keys(riya.checklist).sort(), ["gst", "pan"]); assert.equal(riya.lastContact, "2026-12-02");
  assert.equal(first.conflicts.length >= 2, true);       // followers differ, brand stage differs
  assert.equal(riya.followers, 10000);                   // conflict defaults to mine
  const bkey = first.conflicts.find(c => c.field === "stage").key, fkey = first.conflicts.find(c => c.field === "followers").key;
  const second = DD.mergeWorkspaces(mine, theirs, { [bkey]: "theirs", [fkey]: "theirs" }).merged;
  assert.equal(second.creators.find(c => c.id === "c1").followers, 12000); assert.equal(second.brands[0].stage, "pitched");
  assert.equal(m.brands.length, 1); assert.equal(m.brands[0].contact.email, "e@x.com"); assert.equal(m.brands[0].signals.runningAds, true); assert.equal(m.brands[0].signals.newLaunch, true);
  assert.equal(m.campaigns.length, 1); assert.equal(m.campaigns[0].brandId, "b1"); assert.deepEqual(m.campaigns[0].creatorIds, ["c1", "c9"]);
  // merging the same copy twice changes nothing
  const again = DD.mergeWorkspaces(m, theirs).merged; assert.equal(again.creators.length, 3); assert.equal(again.campaigns.length, 1);
  // inputs untouched
  assert.equal(mine.creators.length, 2);
});

test("social links: handles, pasted links, and unsafe values", () => {
  assert.equal(DD.socialUrl("instagram", "@asha.food"), "https://www.instagram.com/asha.food");
  assert.equal(DD.socialUrl("youtube", "ashafood"), "https://www.youtube.com/@ashafood");
  assert.equal(DD.socialUrl("youtube", "youtube.com/@ashafood"), "https://youtube.com/@ashafood");
  assert.equal(DD.socialUrl("youtube", "https://m.youtube.com/channel/UCabc"), "https://m.youtube.com/channel/UCabc");
  assert.equal(DD.socialUrl("youtube", "https://evil.com/youtube.com"), "");
  assert.equal(DD.socialUrl("youtube", "https://youtube.com.evil.com/x"), "");
  assert.equal(DD.socialUrl("website", "javascript:alert(1)"), "");
  assert.equal(DD.socialUrl("website", "data:text/html,hi"), "");
  assert.equal(DD.socialUrl("website", "http://a.in/x"), "https://a.in/x");
  assert.equal(DD.socialUrl("website", "https://user:pw@a.in"), "");
  assert.equal(DD.socialUrl("x", "bad name"), "");
  const l = DD.socialLinks({ handle: "asha", social: { youtube: "ashatv", website: "javascript:1" } });
  assert.deepEqual(l.map(x => x.key), ["instagram", "youtube"]);
  assert.ok(DD.validateCreator({ name: "A", handle: "a", followers: 5, social: { x: "bad name" } }).length === 1);
  const m = DD.mergeCreators({ handle: "a", social: { youtube: "k" } }, { handle: "b", social: { youtube: "d", x: "dx" } });
  assert.equal(m.social.youtube, "k"); assert.equal(m.social.x, "dx");
});

test("photos and logos survive merges without overwriting", () => {
  const m = DD.mergeCreators({ handle: "a" }, { handle: "b", photo: "data:image/jpeg;base64,AAAA" });
  assert.equal(m.photo, "data:image/jpeg;base64,AAAA");
  const m2 = DD.mergeCreators({ handle: "a", photo: "mine" }, { handle: "b", photo: "theirs" });
  assert.equal(m2.photo, "mine");
  const base = () => ({ v: 1, agency: {}, creators: [], brands: [], campaigns: [] }); const mine = base(), theirs = base();
  mine.creators.push({ id: "1", name: "A", handle: "a" }); mine.brands.push({ id: "b1", name: "B", city: "X", contact: {}, history: [], signals: {} });
  theirs.creators.push({ id: "9", name: "A", handle: "a", photo: "p" }); theirs.brands.push({ id: "b9", name: "B", city: "X", logo: "l", contact: {}, history: [], signals: {} });
  const r = DD.mergeWorkspaces(mine, theirs).merged;
  assert.equal(r.creators[0].photo, "p"); assert.equal(r.brands[0].logo, "l");
});
