/* CityXO Desk logic: pure functions, no DOM. Works in the browser (window.DD) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DD = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------ constants */
  var STAGES = ["lead", "pitched", "replied", "negotiating", "won", "lost"];
  var STAGE_LABEL = { lead: "Lead", pitched: "Pitched", replied: "Replied", negotiating: "Negotiating", won: "Won", lost: "Not interested" };

  // Signals a brand may be about to spend on influencers. Weights are heuristics, not measured facts.
  var SIGNALS = [
    { key: "newLaunch", label: "New launch or rebrand", weight: 20 },
    { key: "runningAds", label: "Running Instagram/Meta ads", weight: 18 },
    { key: "hiringMarketing", label: "Hiring marketing or social role", weight: 14 },
    { key: "newOutlet", label: "New outlet or product line", weight: 14 },
    { key: "festivalSeason", label: "Festival or season push coming", weight: 10 },
    { key: "recentFunding", label: "Recently funded or expanding", weight: 10 },
    { key: "noInfluencerYet", label: "Posts little creator content yet", weight: 8 },
    { key: "igActive", label: "Active on Instagram (posts weekly)", weight: 6 }
  ];

  // Category -> creator niches that fit it. "ugc" is a content style, not a topic, so it is not listed here (it would match every creator who makes UGC).
  var CATEGORY_NICHES = {
    hotel: ["travel", "hotel", "lifestyle", "food", "luxury", "staycation"],
    restaurant: ["food", "foodie", "food reviews", "lifestyle", "nightlife"],
    cafe: ["food", "foodie", "lifestyle", "coffee"],
    bakery: ["food", "foodie", "baking", "cafe", "lifestyle"],
    bar: ["nightlife", "food", "mocktails", "music", "lifestyle"],
    cloudkitchen: ["food", "foodie", "street food", "food reviews", "lifestyle"],
    packagedfood: ["food", "healthy eating", "cooking", "vegan", "lifestyle"],
    grocery: ["food", "cooking", "healthy eating", "family", "lifestyle"],
    fmcg: ["lifestyle", "food", "family", "beauty", "home"],
    fashion: ["fashion", "streetwear", "ethnic wear", "thrift fashion", "lifestyle", "beauty", "luxury"],
    beauty: ["beauty", "makeup", "skincare", "haircare", "fashion", "lifestyle"],
    personalcare: ["beauty", "skincare", "haircare", "grooming", "lifestyle"],
    salon: ["beauty", "skincare", "haircare", "grooming", "fashion", "lifestyle", "bridal"],
    jewellery: ["fashion", "wedding", "bridal", "luxury", "lifestyle", "jewellery"],
    luxury: ["luxury", "lifestyle", "fashion", "travel", "jewellery"],
    retail: ["lifestyle", "fashion", "food", "home"],
    ecommerce: ["lifestyle", "fashion", "tech", "home", "gadgets"],
    furniture: ["home", "lifestyle", "decor", "diy"],
    appliances: ["home", "decor", "cooking", "tech", "lifestyle"],
    electronics: ["tech", "gadgets", "mobile reviews", "gaming"],
    kids: ["parenting", "family", "kids", "pregnancy"],
    pets: ["pets", "family", "lifestyle"],
    gifting: ["lifestyle", "couple", "wedding", "family"],
    fitness: ["fitness", "yoga", "health", "wellness", "sports", "lifestyle"],
    wellness: ["wellness", "health", "nutrition", "yoga", "ayurveda", "fitness", "mental health"],
    clinic: ["health", "wellness", "skincare", "parenting", "mental health", "lifestyle"],
    sports: ["sports", "fitness", "esports", "lifestyle"],
    fintech: ["finance", "personal finance", "investing", "fintech", "business", "tech", "career"],
    insurance: ["finance", "personal finance", "family", "career", "business"],
    investing: ["investing", "finance", "personal finance", "business", "fintech"],
    tech: ["tech", "gadgets", "ai", "software", "education", "gaming"],
    saas: ["tech", "business", "startup", "software", "ai", "career"],
    apps: ["tech", "apps", "gadgets", "lifestyle"],
    gaming: ["gaming", "esports", "tech", "comedy"],
    ott: ["movies", "ott reviews", "comedy", "music", "memes", "podcast"],
    telecom: ["tech", "gadgets", "mobile reviews", "lifestyle"],
    education: ["education", "exam prep", "career", "tech", "lifestyle"],
    realestate: ["lifestyle", "finance", "home", "travel", "real estate"],
    auto: ["auto", "bikes", "tech", "lifestyle", "travel"],
    travel: ["travel", "adventure", "road trips", "lifestyle", "food"],
    wedding: ["wedding", "bridal", "fashion", "photography", "lifestyle", "beauty"],
    events: ["lifestyle", "nightlife", "music", "food", "city page"],
    services: ["lifestyle", "home", "family", "local guide", "city page"],
    ngo: ["motivation", "education", "family", "lifestyle", "city page"],
    government: ["education", "career", "city page", "lifestyle"],
    other: []
  };
  var CATEGORY_LABELS = { realestate: "Real estate", cloudkitchen: "Cloud kitchen and food delivery", packagedfood: "Packaged food and drinks", personalcare: "Personal care", fmcg: "FMCG", ecommerce: "E-commerce and marketplace", appliances: "Home and kitchen appliances", electronics: "Mobile and electronics", kids: "Baby and kids", gifting: "Gifting and flowers", clinic: "Clinic and hospital", wellness: "Wellness and supplements", fintech: "Fintech and payments", insurance: "Insurance and banking", investing: "Investing and trading", saas: "SaaS and B2B", apps: "Apps and consumer tech", ott: "OTT, media and entertainment", telecom: "Telecom", auto: "Automobile", bar: "Bar, pub and nightlife", services: "Local services", ngo: "NGO and social cause", government: "Government and public campaigns", jewellery: "Jewellery", ugc: "UGC" };
  /* Extra rules to remember before pitching or running a campaign in these categories. */
  var CATEGORY_NOTES = {
    fintech: "SEBI bars the entities it regulates, and the agencies working for them, from associating with unregistered finfluencers. If this brand is SEBI-regulated, use creators who give no investment advice or return claims, and check with the brand's compliance team.",
    insurance: "If the brand is regulated (for example by SEBI), check its rules on influencer partners before you pitch. Avoid return or benefit claims unless the brand supplies approved wording.",
    investing: "SEBI bars the entities it regulates, and the agencies working for them, from associating with unregistered finfluencers. Keep creators to education without advice or return claims, and get the brand's compliance team to approve scripts.",
    clinic: "ASCI and the Department of Consumer Affairs apply extra rules to health and wellness endorsements. Avoid medical claims and use only wording the clinic has approved.",
    wellness: "ASCI and the Department of Consumer Affairs apply extra rules to health and wellness endorsements. Avoid medical claims and use only wording the brand has approved.",
    packagedfood: "Health claims about food and drinks need backing. Use only the claims the brand has approved."
  };
  /* Creator niches, grouped for the picker. All lower case so they match the category lists above. */
  var NICHE_GROUPS = [
    ["Food and drink", ["food", "foodie", "cafe", "street food", "food reviews", "cooking", "baking", "coffee", "mocktails", "healthy eating", "vegan", "nightlife"]],
    ["Lifestyle and home", ["lifestyle", "luxury", "home", "decor", "diy", "sustainability", "minimalism", "couple", "city page", "local guide"]],
    ["Fashion and beauty", ["fashion", "streetwear", "ethnic wear", "thrift fashion", "beauty", "makeup", "skincare", "haircare", "grooming", "bridal", "jewellery"]],
    ["Health and fitness", ["fitness", "yoga", "health", "wellness", "nutrition", "mental health", "ayurveda", "sports"]],
    ["Money, business and career", ["finance", "personal finance", "investing", "fintech", "business", "startup", "career", "education", "exam prep", "real estate"]],
    ["Tech and gaming", ["tech", "gadgets", "mobile reviews", "apps", "ai", "software", "gaming", "esports"]],
    ["Entertainment and arts", ["comedy", "memes", "music", "dance", "movies", "ott reviews", "podcast", "art", "photography", "books", "storytelling"]],
    ["Family and pets", ["parenting", "family", "kids", "pregnancy", "pets"]],
    ["Travel and auto", ["travel", "adventure", "staycation", "hotel", "road trips", "auto", "bikes"]],
    ["Content style", ["ugc", "reels", "vlog", "cinematic", "voiceover"]],
    ["More", ["wedding", "spirituality", "motivation", "agriculture"]]
  ];
  function categoryLabel(cat) { var k = lc(cat); return CATEGORY_LABELS[k] || titleCase(k || "other"); }

  var BUDGET_BANDS = {
    "<25k": { min: 0, max: 25000 },
    "25k-1L": { min: 25000, max: 100000 },
    "1L-5L": { min: 100000, max: 500000 },
    "5L+": { min: 500000, max: 5000000 },
    unknown: { min: 0, max: Infinity }
  };

  var CHECKLIST = [
    { key: "consent", label: "Consent to share profile with brands" },
    { key: "contract", label: "Signed creator agreement" },
    { key: "pan", label: "PAN collected" },
    { key: "gst", label: "GST status confirmed (registered or not)" },
    { key: "bank", label: "Payment details collected (by your finance process)" },
    { key: "disclosure", label: "Briefed on ad disclosure rules (#ad / paid partnership label)" }
  ];

  /* ------------------------------------------------------------ helpers */
  function num(x, d) {
    var n = typeof x === "number" ? x : parseFloat(String(x == null ? "" : x).replace(/[, ₹]/g, ""));
    return isFinite(n) ? n : d === undefined ? 0 : d;
  }
  function lc(s) { return String(s == null ? "" : s).trim().toLowerCase(); }
  function splitList(s) {
    if (Array.isArray(s)) return s.map(lc).filter(Boolean);
    return String(s == null ? "" : s).split(/[,;|/]/).map(lc).filter(Boolean);
  }
  function median(arr) {
    var a = arr.filter(function (x) { return isFinite(x); }).sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    var m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function daysBetween(a, b) { return Math.floor((new Date(b) - new Date(a)) / 86400000); }
  function todayISO(d) {
    if (d) return new Date(d).toISOString().slice(0, 10);
    var x = new Date(); // local calendar date, so IST mornings do not show yesterday
    return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
  }
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function fmtINR(n) {
    n = Math.round(num(n));
    var s = String(Math.abs(n)), last = s.slice(-3), rest = s.slice(0, -3);
    if (rest) last = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last;
    return (n < 0 ? "-" : "") + "₹" + last;
  }
  function fmtCompact(n) {
    n = num(n);
    if (n >= 1e7) return (n / 1e7).toFixed(1).replace(/\.0$/, "") + "Cr";
    if (n >= 1e5) return (n / 1e5).toFixed(1).replace(/\.0$/, "") + "L";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(Math.round(n));
  }
  function uid(prefix) { return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }

  /* ------------------------------------------------------------ brand signal score */
  // Signals decay: a signal noted long ago counts less. signalDate is optional (ISO); no date = full weight.
  function signalScore(brand, today) {
    var s = (brand && brand.signals) || {};
    var age = brand && brand.signalDate ? daysBetween(brand.signalDate, today || todayISO()) : 0;
    var decay = age <= 30 ? 1 : age <= 60 ? 0.75 : age <= 120 ? 0.5 : 0.3;
    var total = 0, reasons = [];
    SIGNALS.forEach(function (sig) {
      if (s[sig.key]) { total += sig.weight; reasons.push(sig.label); }
    });
    var max = SIGNALS.reduce(function (a, x) { return a + x.weight; }, 0);
    // Normalise so that ~3 strong signals already read as "hot": scale to 100 with a soft cap.
    var raw = Math.min(100, Math.round((total / (max * 0.55)) * 100 * decay));
    return { score: raw, reasons: reasons, decay: decay, ageDays: age };
  }

  /* ------------------------------------------------------------ creator fit */
  function categoryNiches(cat) { return CATEGORY_NICHES[lc(cat)] || []; }

  // Rule-of-thumb Instagram engagement benchmarks by account size (interactions / followers).
  // Published averages differ by source and year, so these are a sanity check, not a verdict.
  function engagementBenchmark(followers) {
    var f = num(followers);
    if (f < 5000) return 0.048;
    if (f < 20000) return 0.035;
    if (f < 100000) return 0.025;
    if (f < 500000) return 0.018;
    if (f < 1000000) return 0.014;
    return 0.012;
  }
  function listOf(v) { return splitList(v).map(lc); }
  function confidenceOf(c) {
    var pts = 0;
    if (num(c.followers) > 0) pts++;
    if (num(c.avgViews) > 0) pts++;
    if (num(c.rateReel) > 0) pts++;
    if (c.vet === "proceed") pts++;
    if (c.status === "onboarded") pts++;
    return pts >= 4 ? "high" : pts >= 2 ? "medium" : "low";
  }
  function isMinor(c) { return c.minor === true || (typeof c.age === "number" && c.age > 0 && c.age < 18); }

  function creatorFit(brand, creator) {
    var reasons = [], flags = [], score = 0;
    if (isMinor(creator)) return { score: 0, reasons: [], flags: ["Minor: needs parent/guardian consent, not matched"], confidence: "low", excluded: true };
    if (creator.vet === "drop") return { score: 0, reasons: [], flags: ["Marked 'drop' in vetting"], confidence: "low", excluded: true };
    var want = categoryNiches(brand.category);
    var have = splitList(creator.niche);
    // "lifestyle" appears in most categories, so on its own it is only a weak signal.
    var strongWant = want.filter(function (n) { return n !== "lifestyle"; });
    var overlap = have.filter(function (n) { return strongWant.indexOf(n) >= 0; });
    if (overlap.length) { score += Math.min(40, 28 + 8 * (overlap.length - 1)); reasons.push("Niche match: " + overlap.join(", ")); }
    else if (have.indexOf(lc(brand.category)) >= 0) { score += 36; reasons.push("Niche match: " + lc(brand.category)); }
    else if (have.indexOf("lifestyle") >= 0 && want.indexOf("lifestyle") >= 0) { score += 10; reasons.push("General lifestyle creator"); }

    var bc = lc(brand.city), cc = lc(creator.city);
    if (bc && cc && bc === cc) { score += 20; reasons.push("Same city: " + creator.city); }
    else if (bc && cc) { score += 3; }

    var bl = splitList(brand.languages), cl = splitList(creator.languages);
    var langOverlap = bl.filter(function (l) { return cl.indexOf(l) >= 0; });
    if (langOverlap.length) { score += 6; reasons.push("Language: " + langOverlap.join(", ")); }

    var views = num(creator.avgViews), followers = num(creator.followers), eng = num(creator.avgEngagements);
    var perFollower = followers > 0 && eng > 0 ? eng / followers : null;
    if (perFollower != null) {
      var ratio = perFollower / engagementBenchmark(followers);
      if (ratio >= 1.5) { score += 10; reasons.push("Engagement well above typical for this size (" + (perFollower * 100).toFixed(1) + "%)"); }
      else if (ratio >= 0.8) { score += 6; reasons.push("Engagement in line for this size (" + (perFollower * 100).toFixed(1) + "%)"); }
      else if (ratio < 0.4 && followers >= 10000) { score -= 8; flags.push("Low engagement for " + fmtCompact(followers) + " followers: check audience quality"); }
    } else {
      var er = engagementRate(creator);
      if (er != null) {
        if (er >= 0.05) { score += 10; reasons.push("Strong engagement (" + (er * 100).toFixed(1) + "%)"); }
        else if (er >= 0.025) { score += 6; reasons.push("Healthy engagement (" + (er * 100).toFixed(1) + "%)"); }
        else if (er >= 0.01) score += 2;
      }
    }
    if (followers > 0 && views > 0) {
      var vf = views / followers;
      if (vf >= 0.3) { score += 4; reasons.push("Views hold up vs followers (" + Math.round(vf * 100) + "%)"); }
    }

    var band = BUDGET_BANDS[brand.budgetBand] || BUDGET_BANDS.unknown;
    var rate = num(creator.rateReel);
    if (rate > 0 && band.max !== Infinity) {
      if (rate <= band.max * 0.5) { score += 6; reasons.push("Rate fits budget (" + fmtINR(rate) + "/reel)"); }
      else if (rate > band.max) { score -= 15; flags.push("Reel rate is above this budget band"); }
    }

    // Brand history and conflicts (past partners, competitors)
    var past = listOf(creator.pastBrands), bname = lc(brand.name);
    if (bname && past.some(function (p) { return p === bname; })) { score += 6; reasons.push("Has worked with this brand before"); }
    var comps = listOf(brand.competitors);
    var clash = comps.filter(function (cp) { return past.some(function (p) { return p.indexOf(cp) >= 0 || cp.indexOf(p) >= 0; }); });
    if (clash.length) { score -= 20; flags.push("Has worked with a competitor: " + clash.join(", ")); }

    if (creator.vet === "proceed") { score += 5; reasons.push("Vetted: proceed"); }
    else if (creator.vet === "conditional") { score -= 5; flags.push("Vetting is conditional"); }
    if (creator.availability === "busy") { score -= 10; flags.push("Marked busy"); }
    if (creator.status && creator.status !== "onboarded") { score -= 10; flags.push("Not onboarded yet"); }

    if (!(followers > 0)) { flags.push("No stats yet: add followers and views to trust this score"); score = Math.min(score, 55); }
    else if (!(rate > 0)) flags.push("No rate yet");
    return { score: Math.max(0, Math.min(100, Math.round(score))), reasons: reasons, flags: flags, confidence: confidenceOf(creator), excluded: false };
  }

  function engagementRate(c) {
    var v = num(c.avgViews), e = num(c.avgEngagements);
    if (v > 0 && e > 0) return e / v;
    var f = num(c.followers), er = num(c.er);
    if (er > 0) return er > 1 ? er / 100 : er;
    if (f > 0 && e > 0) return e / f;
    return null;
  }

  // opts: n, sameCityOnly, requireStats, vettedOnly, tag, minFollowers, hideFlagged, onboardedOnly
  function matchCreators(brand, creators, opts) {
    opts = opts || {};
    var n = opts.n || 5, tag = lc(opts.tag || "");
    var scored = (creators || []).filter(function (c) {
      if (opts.onboardedOnly && c.status !== "onboarded") return false;
      if (opts.sameCityOnly && lc(c.city) !== lc(brand.city)) return false;
      if (opts.requireStats && !(num(c.followers) > 0)) return false;
      if (opts.vettedOnly && c.vet !== "proceed") return false;
      if (opts.minFollowers && num(c.followers) < num(opts.minFollowers)) return false;
      if (tag && listOf(c.tags).indexOf(tag) < 0) return false;
      return true;
    }).map(function (c) {
      var f = creatorFit(brand, c);
      return { creator: c, score: f.score, reasons: f.reasons, flags: f.flags, confidence: f.confidence };
    }).filter(function (x) { return !(opts.hideFlagged && x.flags.length); });
    scored.sort(function (a, b) { return b.score - a.score || num(b.creator.avgViews) - num(a.creator.avgViews); });
    return scored.filter(function (x) { return x.score > 0; }).slice(0, n);
  }

  /* ------------------------------------------------------------ creator database health */
  function digits(s) { return String(s || "").replace(/\D/g, "").slice(-10); }
  function creatorIssues(c, all) {
    var out = [];
    if (isMinor(c)) out.push("minor");
    if (!(num(c.followers) > 0)) out.push("nostats");
    else if (!(num(c.rateReel) > 0)) out.push("norate");
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email).trim())) out.push("bademail");
    if (!splitList(c.niche).length) out.push("noniche");
    if (all) {
      var p = digits(c.phone), em = lc(c.email);
      if (all.some(function (x) { return x !== c && ((p && digits(x.phone) === p) || (em && lc(x.email) === em)); })) out.push("dup");
    }
    return out;
  }
  function completeness(c) {
    var checks = [num(c.followers) > 0, num(c.avgViews) > 0, num(c.rateReel) > 0, splitList(c.niche).length > 0, !!c.city, splitList(c.languages).length > 0, !!(c.email || c.phone), !!c.vet];
    return Math.round(checks.filter(Boolean).length / checks.length * 100);
  }
  // Groups of creators that share a phone number or email. Different handles may still be one person.
  function findDuplicates(creators) {
    var groups = [], seen = {};
    (creators || []).forEach(function (a) {
      if (seen[a.id]) return;
      var g = (creators || []).filter(function (b) {
        return a === b || (digits(a.phone) && digits(a.phone) === digits(b.phone)) || (lc(a.email) && lc(a.email) === lc(b.email));
      });
      if (g.length > 1) { g.forEach(function (x) { seen[x.id] = true; }); groups.push(g); }
    });
    return groups;
  }
  function mergeCreators(keep, drop) {
    var m = Object.assign({}, keep);
    ["name", "city", "email", "phone", "vet", "availability", "lastContact", "photo"].forEach(function (k) { if (!m[k] && drop[k]) m[k] = drop[k]; });
    ["followers", "avgViews", "avgEngagements", "rateReel", "rateStory", "rateStatic"].forEach(function (k) { if (!(num(m[k]) > 0) && num(drop[k]) > 0) m[k] = drop[k]; });
    ["niche", "languages", "tags", "pastBrands"].forEach(function (k) {
      var seenK = {}; m[k] = splitList(m[k]).concat(splitList(drop[k])).filter(function (v) { var key = lc(v); if (seenK[key]) return false; seenK[key] = true; return true; });
    });
    m.social = Object.assign({}, drop.social || {}, keep.social || {});
    Object.keys(m.social).forEach(function (k) { if (!m.social[k] && (drop.social || {})[k]) m.social[k] = drop.social[k]; });
    m.minor = isMinor(keep) || isMinor(drop);
    m.notes = [keep.notes, "Merged with @" + drop.handle + ".", drop.notes].filter(Boolean).join(" ");
    m.log = (keep.log || []).concat(drop.log || []);
    m.checklist = Object.assign({}, drop.checklist || {}, keep.checklist || {});
    if (keep.status !== "onboarded" && drop.status === "onboarded") m.status = "onboarded";
    return m;
  }

  /* ------------------------------------------------------------ lead priority */
  function leadPriority(brand, creators, today) {
    var sig = signalScore(brand, today);
    var matches = matchCreators(brand, creators, { n: 3 });
    var fit = matches.length ? Math.round(matches.reduce(function (a, m) { return a + m.score; }, 0) / matches.length) : 0;
    var priority = Math.round(0.6 * sig.score + 0.4 * fit);
    var label = priority >= 65 ? "Hot" : priority >= 40 ? "Warm" : "Cold";
    return { priority: priority, label: label, signal: sig, fit: fit, matches: matches };
  }

  /* ------------------------------------------------------------ outreach copy */
  function pickSignalHook(brand) {
    var s = brand.signals || {};
    var order = ["newLaunch", "newOutlet", "festivalSeason", "runningAds", "hiringMarketing", "recentFunding", "noInfluencerYet", "igActive"];
    for (var i = 0; i < order.length; i++) if (s[order[i]]) return order[i];
    return null;
  }

  function outreachLine(brand, agency, opts) {
    opts = opts || {};
    var name = brand.name || "your brand";
    var contact = brand.contact && brand.contact.name ? brand.contact.name.split(" ")[0] : "";
    var hi = contact ? "Hi " + contact + "," : "Hi team,";
    var hook = pickSignalHook(brand);
    var openers = {
      newLaunch: "Saw the new launch at " + name + ". Congratulations.",
      newOutlet: "Noticed the new outlet from " + name + ". Congratulations on the expansion.",
      festivalSeason: "With the festive season coming, " + name + " is likely planning its push.",
      runningAds: "Noticed " + name + " is running ads on Instagram right now.",
      hiringMarketing: "Saw " + name + " is growing its marketing team.",
      recentFunding: "Congratulations on the recent growth at " + name + ".",
      noInfluencerYet: "I went through " + name + "'s Instagram and there is a clear space for creator-led content.",
      igActive: "Your Instagram at " + name + " is active, and that is a good base for creator work."
    };
    var open = hook ? openers[hook] : "I follow what " + name + " is doing on Instagram.";
    var city = brand.city ? " in " + brand.city : "";
    var pitch = "We work with local creators" + city + " and match them to brands by audience and budget. I can share 3 creators who fit " + name + " with their numbers, plus a simple plan.";
    var ask = "Would it be useful if I sent that over this week?";
    var sign = (agency && agency.name ? "\n" + (agency.owner || "") + (agency.owner ? ", " : "") + agency.name : "");
    if (opts.tone === "hinglish") {
      return hi + "\n" + open + " Hum " + (brand.city || "local") + " ke creators ke saath kaam karte hain aur brand ke audience aur budget ke hisaab se match karte hain. Kya main 3 creators ke numbers aur ek simple plan bhej sakta/sakti hoon?" + sign;
    }
    return hi + "\n" + open + " " + pitch + " " + ask + sign;
  }

  function followUpLine(brand, daysSince) {
    var name = brand.name || "your team";
    var contact = brand.contact && brand.contact.name ? brand.contact.name.split(" ")[0] : "";
    var hi = contact ? "Hi " + contact + "," : "Hi,";
    if (daysSince >= 14) return hi + "\nI will close this loop on my side. If creator content becomes a priority for " + name + " later, I am happy to pick it up then. Thanks for your time.";
    return hi + "\nFollowing up on my earlier note. I put together a short shortlist for " + name + " with creators, expected views and costs. Shall I share it here?";
  }

  /* ------------------------------------------------------------ pitch */
  function expectedViews(creator) { return Math.round(num(creator.avgViews)); }

  function buildPitch(brand, picks, agency, opts) {
    opts = opts || {};
    var lines = [];
    var perCreator = picks.map(function (p) {
      var c = p.creator || p;
      var reels = p.reels !== undefined ? Math.max(0, num(p.reels)) : Math.max(0, num(opts.reelsEach, 1));
      var stories = Math.max(0, num(p.stories !== undefined ? p.stories : opts.storiesEach, 0));
      var cost = reels * num(c.rateReel) + stories * num(c.rateStory);
      var views = reels * expectedViews(c);
      return { creator: c, reels: reels, stories: stories, cost: cost, views: views };
    });
    var totalCost = perCreator.reduce(function (a, x) { return a + x.cost; }, 0);
    var totalViews = perCreator.reduce(function (a, x) { return a + x.views; }, 0);
    var feePct = num(opts.feePct, 0);
    var fee = Math.round(totalCost * feePct / 100);
    var grand = totalCost + fee;
    var cpm = totalViews > 0 ? grand / totalViews * 1000 : null;

    lines.push("Creator plan for " + (brand.name || "your brand"));
    if (agency && agency.name) lines.push("Prepared by " + agency.name);
    lines.push("");
    lines.push("Goal: " + (opts.goal || "reach local customers with creator-led Reels"));
    lines.push("");
    lines.push("Shortlist");
    perCreator.forEach(function (x, i) {
      var c = x.creator;
      lines.push((i + 1) + ". " + c.name + (c.handle ? " (@" + String(c.handle).replace(/^@/, "") + ")" : "") + " - " +
        fmtCompact(c.followers) + " followers, avg " + fmtCompact(c.avgViews) + " views per Reel" +
        (c.city ? ", " + c.city : ""));
      lines.push("   Deliverables: " + [x.reels ? x.reels + " Reel" + (x.reels > 1 ? "s" : "") : "", x.stories ? x.stories + " Stor" + (x.stories > 1 ? "ies" : "y") : ""].filter(Boolean).join(" + ") + " | Cost " + fmtINR(x.cost));
    });
    lines.push("");
    lines.push("Creator cost: " + fmtINR(totalCost));
    if (fee) lines.push("Agency fee (" + feePct + "%): " + fmtINR(fee));
    lines.push("Total: " + fmtINR(grand));
    if (totalViews > 0) {
      lines.push("");
      lines.push("Expected views: about " + fmtCompact(totalViews) + " if each Reel performs near the creator's recent average. This is an estimate, not a guarantee.");
      lines.push("Implied cost per 1,000 views: " + fmtINR(cpm));
    }
    lines.push("");
    lines.push("How we measure: a promo code or link per creator, plus views, reach and engagement from each post's own insights.");
    lines.push("");
    lines.push("How we measure: a promo code or link per creator, plus views, reach and engagement from each post's own insights.");
    lines.push("");
    lines.push("Next step: confirm creators and dates, then we send briefs and agreements.");
    return { text: lines.join("\n"), totalCost: totalCost, fee: fee, total: grand, totalViews: totalViews, cpm: cpm, items: perCreator };
  }

  /* ------------------------------------------------------------ rates and onboarding */
  function reelCPM(c) {
    var r = num(c.rateReel), v = num(c.avgViews);
    return r > 0 && v > 0 ? r / v * 1000 : null;
  }

  // Compares a creator's cost per 1,000 views against the other onboarded creators in the roster. No outside data.
  function rateCheck(creator, roster) {
    var mine = reelCPM(creator);
    if (mine == null) return { status: "missing", message: "Add average views and Reel rate to check this." };
    var peers = (roster || []).filter(function (c) { return c.id !== creator.id; }).map(reelCPM).filter(function (x) { return x != null; });
    if (peers.length < 3) return { status: "few", cpm: mine, peers: peers.length, message: "Cost per 1,000 views is " + fmtINR(mine) + ". Add at least 3 other creators to compare against your roster." };
    var med = median(peers), ratio = mine / med;
    var status = ratio > 1.6 ? "high" : ratio < 0.5 ? "low" : "ok";
    var msg = status === "high" ? "About " + ratio.toFixed(1) + "x your roster median. Brands may push back; check recent views or negotiate."
      : status === "low" ? "Well below your roster median. You may be under-pricing this creator."
        : "In line with your roster.";
    return { status: status, cpm: mine, median: med, ratio: ratio, peers: peers.length, message: msg };
  }

  function checklistProgress(creator) {
    var c = creator.checklist || {};
    var done = CHECKLIST.filter(function (i) { return c[i.key]; }).length;
    return { done: done, total: CHECKLIST.length, pct: Math.round(done / CHECKLIST.length * 100), missing: CHECKLIST.filter(function (i) { return !c[i.key]; }).map(function (i) { return i.label; }) };
  }


  // Social profile links. Instagram comes from the handle; the rest are stored in creator.social.
  var SOCIALS = [
    { key: "instagram", label: "Instagram", short: "IG", hosts: ["instagram.com"], base: "https://www.instagram.com/" },
    { key: "youtube", label: "YouTube", short: "YT", hosts: ["youtube.com", "youtu.be"], base: "https://www.youtube.com/@" },
    { key: "facebook", label: "Facebook", short: "FB", hosts: ["facebook.com", "fb.com", "fb.me"], base: "https://www.facebook.com/" },
    { key: "linkedin", label: "LinkedIn", short: "IN", hosts: ["linkedin.com"], base: "https://www.linkedin.com/in/" },
    { key: "x", label: "X (Twitter)", short: "X", hosts: ["x.com", "twitter.com"], base: "https://x.com/" },
    { key: "website", label: "Website", short: "Web", hosts: null, base: "" }
  ];
  // Returns a safe https URL for a pasted link or a bare handle, or "" when it can't be trusted.
  function socialUrl(key, value, kind) {
    var def = SOCIALS.filter(function (d) { return d.key === key; })[0]; var v = String(value == null ? "" : value).trim();
    if (!def || !v) return "";
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:\/\//i.test(v)) return "";   // javascript:, data: etc.
    if (!/^https?:\/\//i.test(v) && /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(v) && (def.key === "website" || (def.hosts || []).some(function (h) { return v.toLowerCase().replace(/^www\./, "").indexOf(h) === 0; }))) v = "https://" + v;
    if (/^https?:\/\//i.test(v)) {
      var u; try { u = new URL(v); } catch (e) { return ""; }
      if (u.username || u.password) return "";
      var host = u.hostname.toLowerCase().replace(/^www\.|^m\./, "");
      if (def.hosts && !def.hosts.some(function (h) { return host === h || host.slice(-h.length - 1) === "." + h; })) return "";
      if (!def.hosts && host.indexOf(".") < 0) return "";
      u.protocol = "https:"; return u.href;
    }
    var h = v.replace(/^@/, "");
    var base = kind === "brand" && key === "linkedin" ? "https://www.linkedin.com/company/" : def.base;
    if (!base || !/^[A-Za-z0-9._-]{1,60}$/.test(h)) return "";
    return base + h;
  }
  function socialLinks(c, kind) {
    var out = []; if (!c) return out;
    SOCIALS.forEach(function (d) {
      var raw = d.key === "instagram" ? c.handle : (c.social || {})[d.key];
      var url = socialUrl(d.key, raw, kind); if (url) out.push({ key: d.key, label: d.label, short: d.short, url: url });
    });
    return out;
  }

  function validateCreator(c, opts) {
    var errs = [];
    if (!c.name || !String(c.name).trim()) errs.push("Name is required.");
    if (!c.handle || !String(c.handle).trim()) errs.push("Instagram handle is required.");
    else if (!/^@?[A-Za-z0-9._]{1,30}$/.test(String(c.handle).trim())) errs.push("Instagram handle can use letters, numbers, dots and underscores only.");
    if (!(opts && opts.allowNoStats && !c.followers) && !(num(c.followers) > 0)) errs.push("Followers must be a number above 0.");
    if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email).trim())) errs.push("Email looks invalid.");
    ["avgViews", "rateReel", "rateStory", "rateStatic"].forEach(function (k) {
      if (c[k] !== undefined && c[k] !== "" && num(c[k], -1) < 0) errs.push(k + " must be a positive number.");
    });
    SOCIALS.forEach(function (d) {
      var v = d.key === "instagram" ? "" : (c.social || {})[d.key];
      if (v && !socialUrl(d.key, v)) errs.push(d.label + " link or username looks wrong. Paste the profile link or just the username.");
    });
    return errs;
  }

  function validateBrand(b) {
    var errs = [];
    if (!b.name || !String(b.name).trim()) errs.push("Brand name is required.");
    if (b.contact && b.contact.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(b.contact.email).trim())) errs.push("Contact email looks invalid.");
    return errs;
  }

  /* ------------------------------------------------------------ pipeline */
  function followUpsDue(brands, today) {
    today = today || todayISO();
    return (brands || []).filter(function (b) {
      return b.nextFollowUp && b.nextFollowUp <= today && b.stage !== "won" && b.stage !== "lost";
    }).sort(function (a, b) { return a.nextFollowUp < b.nextFollowUp ? -1 : 1; });
  }

  function pipelineStats(brands) {
    var counts = {};
    STAGES.forEach(function (s) { counts[s] = 0; });
    (brands || []).forEach(function (b) { if (counts[b.stage] !== undefined) counts[b.stage]++; });
    var pitched = counts.pitched + counts.replied + counts.negotiating + counts.won + counts.lost;
    var replied = counts.replied + counts.negotiating + counts.won;
    var won = counts.won;
    return {
      counts: counts,
      pitched: pitched,
      replyRate: pitched ? replied / pitched : null,
      winRate: pitched ? won / pitched : null
    };
  }

  function stageHistoryEntry(type, note, date) { return { date: date || todayISO(), type: type, note: note || "" }; }

  /* ------------------------------------------------------------ case study */
  function campaignMetrics(c) {
    var r = c.results || {};
    var views = num(r.views), reach = num(r.reach);
    var eng = num(r.likes) + num(r.comments) + num(r.saves) + num(r.shares);
    var spend = num(c.budget);
    var out = {
      views: views, reach: reach, likes: num(r.likes), comments: num(r.comments), saves: num(r.saves), shares: num(r.shares),
      clicks: num(r.clicks), sales: num(r.sales), engagements: eng,
      er: views > 0 ? eng / views : null,
      cpm: views > 0 && spend > 0 ? spend / views * 1000 : null,
      cpc: num(r.clicks) > 0 && spend > 0 ? spend / num(r.clicks) : null,
      roas: num(r.sales) > 0 && spend > 0 ? num(r.sales) / spend : null,
      spend: spend
    };
    return out;
  }

  function caseStudyText(campaign, brand, creators, agency) {
    var m = campaignMetrics(campaign);
    var L = [];
    L.push((agency && agency.name ? agency.name + " | " : "") + "Case study: " + (brand ? brand.name : "Brand") + " - " + (campaign.title || "Creator campaign"));
    L.push("");
    L.push("What we did");
    L.push((creators || []).length + " creator" + ((creators || []).length === 1 ? "" : "s") + ": " + (creators || []).map(function (c) { return c.name; }).join(", ") + ".");
    if (campaign.start || campaign.end) L.push("Ran " + (campaign.start || "") + (campaign.end ? " to " + campaign.end : "") + ".");
    L.push("");
    L.push("Results");
    if (m.views) L.push("- " + fmtCompact(m.views) + " views" + (m.reach ? ", " + fmtCompact(m.reach) + " accounts reached" : ""));
    if (m.engagements) L.push("- " + fmtCompact(m.engagements) + " engagements (likes, comments, saves, shares)" + (m.er != null ? ", " + (m.er * 100).toFixed(1) + "% of views" : ""));
    if (m.clicks) L.push("- " + fmtCompact(m.clicks) + " link clicks" + (m.cpc != null ? " at " + fmtINR(m.cpc) + " per click" : ""));
    if (m.sales) L.push("- " + fmtINR(m.sales) + " sales attributed" + (m.roas != null ? " (" + m.roas.toFixed(1) + "x of spend)" : ""));
    if (m.cpm != null) L.push("- " + fmtINR(m.cpm) + " cost per 1,000 views");
    if (!m.views && !m.engagements && !m.clicks && !m.sales) L.push("- Add results to see them here.");
    if (campaign.quote) { L.push(""); L.push("In the brand's words: \"" + campaign.quote + "\""); }
    if (campaign.learnings) { L.push(""); L.push("What worked: " + campaign.learnings); }
    return L.join("\n");
  }

  /* ------------------------------------------------------------ outreach cadence, onboarding, brief, deals */
  var CADENCE = [
    { day: 0, key: "first", label: "First touch" },
    { day: 3, key: "bump", label: "Bump" },
    { day: 7, key: "proof", label: "New proof point" },
    { day: 12, key: "breakup", label: "Break-up note" }
  ];
  var CHANNELS = { instagram: "Instagram DM", whatsapp: "WhatsApp", email: "Email", call: "Call", visit: "Visit" };
  var ONBOARD_STEPS = [
    { key: "kickoff", label: "Kickoff call", hint: "Confirm the one goal, budget, dates, city and audience." },
    { key: "headline", label: "Agree the headline number", hint: "One number that defines success: cost per sale, code uses, or reach." },
    { key: "assets", label: "Collect brand inputs", hint: "Logo, handle, offers, dos and don'ts, product or menu, hashtag, approver." },
    { key: "shortlist", label: "Client approves creator shortlist", hint: "Send 5 to 8 profiles; client picks 3 to 5." },
    { key: "agreement", label: "Agreement signed", hint: "Scope, price, advance, usage rights, exclusivity, approvals, disclosure." },
    { key: "brief", label: "Brief sent and confirmed by creators", hint: "One page, confirmed in writing." },
    { key: "tracking", label: "Promo codes or tracking set up", hint: "A code or link per creator, and a way to count walk-ins." },
    { key: "approvals", label: "Drafts approved, posts live", hint: "Check disclosure and links on every post." },
    { key: "report", label: "Report sent", hint: "Results against the headline number, within a week of the last post." },
    { key: "renewal", label: "Next round proposed", hint: "Propose the next round while the results are fresh." }
  ];
  var USAGE = { none: "Not agreed yet", organic: "Creator's page only", brandorganic: "Brand's own pages (organic)", paid: "Paid ads", };
  var BRIEF_FIELDS = [
    ["goal", "Goal"], ["message", "Key message"], ["mustSay", "Must say"], ["mustAvoid", "Must avoid"],
    ["deliverables", "Deliverables"], ["dates", "Dates and approval deadline"], ["tags", "Tag, hashtag and location"], ["extra", "Anything else"]
  ];

  function firstName(s) { return String(s || "").trim().split(/\s+/)[0] || ""; }
  function primaryContact(b) {
    var cs = (b && b.contacts) || [];
    for (var i = 0; i < cs.length; i++) if (cs[i].primary) return cs[i];
    return cs[0] || (b && b.contact) || {};
  }
  function syncPrimary(b) {
    var p = primaryContact(b);
    b.contact = { name: p.name || "", email: p.email || "", phone: p.phone || "" };
    return b;
  }
  function onlyDigits(s) { return String(s || "").replace(/\D/g, ""); }
  function waLink(phone, text) {
    var d = onlyDigits(phone); if (!d) return "";
    if (d.length === 10) d = "91" + d;
    if (d.length < 11 || d.length > 15) return "";
    return "https://wa.me/" + d + (text ? "?text=" + encodeURIComponent(text) : "");
  }
  function mailLink(email, subject, body) {
    email = String(email || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return "";
    return "mailto:" + email + "?subject=" + encodeURIComponent(subject || "") + "&body=" + encodeURIComponent(body || "");
  }
  /* The cadence only runs for a brand that has been touched at least once and has not replied. */
  function cadenceState(b, today) {
    today = today || todayISO();
    var t = (b.touches || []);
    if (b.doNotContact) return { done: true, reason: "Do not contact", step: t.length };
    if (b.stage === "won" || b.stage === "lost") return { done: true, reason: "Closed", step: t.length };
    if (b.stage === "replied" || b.stage === "negotiating") return { done: true, reason: "Replied, so the sequence stops", step: t.length };
    if (t.length >= CADENCE.length) return { done: true, reason: "Sequence finished", step: t.length };
    var step = t.length, first = t.length ? t[0].date : today;
    var due = addDays(first, CADENCE[step].day);
    return { done: false, step: step, label: CADENCE[step].label, key: CADENCE[step].key, due: due, overdue: !!t.length && due <= today, started: t.length > 0 };
  }
  /* Records one touch and sets the next follow-up date from the cadence. */
  function applyTouch(b, channel, note, today) {
    today = today || todayISO();
    b.touches = b.touches || []; b.history = b.history || [];
    var idx = b.touches.length;
    b.touches.push({ date: today, channel: CHANNELS[channel] ? channel : "instagram", step: idx < CADENCE.length ? CADENCE[idx].key : "extra", note: note || "" });
    b.lastTouch = today;
    if (b.stage === "lead") b.stage = "pitched";
    b.history.push(stageHistoryEntry("touch", (idx < CADENCE.length ? CADENCE[idx].label : "Extra touch") + " via " + (CHANNELS[channel] || "Instagram DM") + (note ? ": " + note : "") + ".", today));
    var st = cadenceState(b, today);
    b.nextFollowUp = st.done ? "" : st.due;
    return st;
  }
  function touchMessages(b, agency, opts) {
    opts = opts || {};
    var c = primaryContact(b), n = firstName(c.name), hi = n ? "Hi " + n + "," : "Hi,";
    var brand = b.name || "your brand", city = b.city || "your city";
    var why = String(b.trigger || "").trim();
    var who = (agency && agency.owner ? agency.owner + ", " : "") + (agency && agency.name ? agency.name : "");
    var noticed = why ? "I noticed " + why + "." : "I have been following " + brand + " on Instagram.";
    var proof = String(opts.proof || "").trim();
    var offer = "We work with local " + city + " creators. A small test with 3 to 5 of them, with reach and walk-ins measured, can show quickly if it works for " + brand + ".";
    var out = {};
    out.first = {
      label: "First touch",
      dm: hi + " " + noticed + " " + (proof ? proof + " " : "") + offer + " Would you be open to a 20-minute call this week or next?" + (who ? "\n" + who : ""),
      emailSubject: brand + ": 3 local creators" + (why ? " for " + why.replace(/^(the|a|an) /i, "") : ""),
      email: hi + "\n\n" + noticed + (proof ? " " + proof : "") + "\n\n" + offer + "\n\nDo you have 20 minutes this week or next?\n\n" + who
    };
    out.bump = {
      label: "Bump",
      dm: hi + " bumping this up in case it got buried. Still happy to share a creator shortlist for " + brand + ".",
      emailSubject: "Re: " + brand + ": 3 local creators",
      email: hi + "\n\nBumping this up in case it got buried. Still happy to share the creator shortlist for " + brand + ".\n\n" + who
    };
    out.proof = {
      label: "New proof point",
      dm: hi + " one quick example: " + (proof || "[a short result from a campaign you ran, or a creator who already posts for a similar brand]") + " Happy to show how that could work for " + brand + ".",
      emailSubject: "Re: " + brand + ": 3 local creators",
      email: hi + "\n\nOne quick example: " + (proof || "[a short result from a campaign you ran, or a creator who already posts for a similar brand]") + "\n\nHappy to show how that could work for " + brand + ".\n\n" + who
    };
    out.breakup = {
      label: "Break-up note",
      dm: hi + " I will stop here so I do not clutter your inbox. If creators become a priority for " + brand + ", message me and I will send the shortlist.",
      emailSubject: "Re: " + brand + ": 3 local creators",
      email: hi + "\n\nI will stop here so I do not clutter your inbox. If creators become a priority for " + brand + ", reply and I will send the shortlist.\n\n" + who
    };
    out.yes = {
      label: "After a yes",
      dm: hi + " thanks for the time. I am sending a one-page plan with creators, dates and price. Reply with questions and I will adjust it.",
      emailSubject: brand + ": creator plan",
      email: hi + "\n\nThanks for the time. I am sending a one-page plan with creators, dates and price. Reply with questions and I will adjust it.\n\n" + who
    };
    return out;
  }
  function onboardProgress(b) {
    var o = (b && b.onboarding) || {}, done = 0;
    ONBOARD_STEPS.forEach(function (s) { if (o[s.key] && o[s.key].done) done++; });
    return { done: done, total: ONBOARD_STEPS.length, pct: Math.round(done / ONBOARD_STEPS.length * 100) };
  }
  function briefText(b, agency, brief) {
    brief = brief || b.brief || {};
    var L = ["Creator brief: " + (b.name || "Brand"), agency && agency.name ? "From " + agency.name : "", ""];
    BRIEF_FIELDS.forEach(function (f) { if (String(brief[f[0]] || "").trim()) { L.push(f[1]); L.push(String(brief[f[0]]).trim()); L.push(""); } });
    L.push("Disclosure");
    L.push("This is a paid or gifted collaboration. Label the post clearly as an advertisement, for example with #ad or #collab, at the start of the caption and on screen for video. A note in your bio does not count. Do not use filters that change how the product looks.");
    L.push("");
    L.push("Approval");
    L.push("Send the draft for approval before posting. Do not post until it is approved.");
    return L.filter(function (x, i, a) { return !(x === "" && a[i - 1] === ""); }).join("\n").trim();
  }
  /* Deals: one per creator per campaign. */
  function dealIssues(cp, today) {
    today = today || todayISO();
    var out = [], d = cp.deals || {};
    (cp.creatorIds || []).forEach(function (id) {
      var x = d[id] || {}, name = x._name || id;
      if (x.posted && !x.disclosureOk) out.push({ id: id, level: "bad", text: "Posted but disclosure not checked" });
      var stg = dealStage(x), material = num(x.fee) > 0 || num(x.barterValue) > 0 || !!String(x.barterItem || "").trim() || dealTypeOf(x) === "commission";
      if (!x.disclosureOk && material && (stg === "draft" || stg === "changes")) out.push({ id: id, level: "warn", text: "Check the draft has a disclosure label (#collab or paid partnership). Free stays, meals and products count." });
      if (x.approved && !x.balancePaid && num(x.fee) > 0) out.push({ id: id, level: "warn", text: "Approved but balance not paid" });
      if (!x.usage || x.usage === "none") out.push({ id: id, level: "warn", text: "Usage rights not agreed" });
      if (num(x.barterValue) > 0 && !String(x.barterItem || "").trim()) out.push({ id: id, level: "warn", text: "Barter value entered but no description of what is given (stay, meal, product)" });
      if (String(x.barterItem || "").trim() && !num(x.barterValue)) out.push({ id: id, level: "warn", text: "Barter given but no rupee value; add one so the real cost is tracked" });
      if (x.usage && x.usage !== "none" && x.usage !== "organic" && x.usageEnd && x.usageEnd < today) out.push({ id: id, level: "bad", text: "Usage rights ended " + x.usageEnd + "; stop reusing the content" });
      else if (x.usageEnd && x.usageEnd >= today && daysBetween(today, x.usageEnd) <= 30) out.push({ id: id, level: "warn", text: "Usage rights end " + x.usageEnd });
      if (x.usage === "paid" && !String(x.adCode || "").trim()) out.push({ id: id, level: "warn", text: "Paid ads agreed but no partnership ad code saved" });
      if (x.payDue && x.payDue < today && !x.balancePaid && num(x.fee) > 0 && dealStage(x) !== "briefed") out.push({ id: id, level: "bad", text: "Payment overdue since " + x.payDue });
    });
    return out;
  }
  function dealTotals(cp) {
    var d = cp.deals || {}, fee = 0, paid = 0, codeUses = 0, barter = 0;
    (cp.creatorIds || []).forEach(function (id) {
      var x = d[id] || {}, f = num(x.fee); barter += num(x.barterValue);
      fee += f; if (x.advancePaid) paid += f / 2; if (x.balancePaid) paid += f / 2;
      codeUses += num(x.codeUses);
    });
    return { fee: fee, paid: Math.round(paid), due: Math.round(fee - paid), codeUses: codeUses, barter: barter };
  }

  /* Campaign types, deal types, visit planner, brief templates. */
  var CAMPAIGN_TYPES = [
    { id: "sponsored", label: "Sponsored post or reel", visits: false, what: "A creator posts about the brand for a fee.", deliver: "1 reel, 3 stories, 1 link in bio", kpi: "Views, saves, clicks", check: ["Brief approved", "Draft approved", "Disclosure label on post", "7-day results recorded"] },
    { id: "gifting", label: "Gifting or seeding", visits: false, what: "Free product or kit sent, with no promise of a post.", deliver: "Kit sent; a story or post if they like it", kpi: "Posts received per kit sent", check: ["Kit sent and logged", "Follow-up after 7 days", "Disclosure label if they post", "Tag and reshare their post"] },
    { id: "barter", label: "Barter (free stay or meal for content)", visits: true, what: "Free stay, meal or service in exchange for content.", deliver: "1 reel, 3 stories, location tag", kpi: "Views, saves, enquiries", check: ["Written barter terms agreed", "Rupee value of the barter noted", "Visit confirmed", "Disclosure label on post", "Ask your accountant about GST on barter"] },
    { id: "giveaway", label: "Giveaway or contest", visits: false, what: "A prize and entry rules, run through a creator's page.", deliver: "1 announcement reel, 2 reminder stories, winner story", kpi: "Entries, new followers, reach", check: ["Prize and value fixed", "Entry rules and dates written", "Winner picked with proof", "Disclosure label on every post", "Platform rules followed"] },
    { id: "opening", label: "Outlet opening", visits: true, what: "Creators visit around the opening to create buzz.", deliver: "Teaser story, live stories on the day, reel within 48 hours", kpi: "Footfall, code uses, views", check: ["Creator slots confirmed", "Teaser date set", "Offer code live for the week", "Story and reel deadlines set", "Counter staff briefed to tally codes"] },
    { id: "visit", label: "Visit, tasting or review", visits: true, what: "A creator visits the venue and posts about it.", deliver: "1 reel, 3 stories, location tag", kpi: "Views, saves, code uses", check: ["Visit slot confirmed", "What the venue gives, with its rupee value", "Reel due within 48 hours of the visit", "Disclosure label on post"] },
    { id: "event", label: "Event", visits: true, what: "A launch, party or festival with creators invited.", deliver: "Live stories, recap reel within 48 hours", kpi: "Attendance, views, sign-ups", check: ["Guest list and RSVPs", "Run-of-show shared", "Recap reel deadline set", "Disclosure label on posts"] },
    { id: "citypage", label: "City-page campaign", visits: false, what: "City or local-interest pages feature the brand.", deliver: "Listicle slot or feature post", kpi: "Reach in the city, saves", check: ["Audience in your city checked", "Slot and price agreed", "Disclosure label on post"] },
    { id: "ugc", label: "UGC (content for the brand's own use)", visits: false, what: "Creators make content that the brand posts or uses in ads.", deliver: "Agreed number of videos or photos, raw files", kpi: "Assets delivered, cost per asset", check: ["Number of assets agreed", "Raw files received", "Usage terms and end date agreed", "Revision limit agreed"] },
    { id: "whitelist", label: "Whitelisting / paid partnership ads", visits: false, what: "The brand runs ads through the creator's handle.", deliver: "Ad permission and partnership ad code", kpi: "Ad results, cost per result", check: ["Ad permission granted", "Ad code saved", "Run dates and rights end date agreed", "Fee agreed on top of the base rate"] },
    { id: "affiliate", label: "Affiliate or promo code", visits: false, what: "The creator is paid by sales or sign-ups from a code or link.", deliver: "Code and tracked link in post", kpi: "Code uses, sales", check: ["Code and link created per creator", "Commission rule written down", "Counter staff tally sheet", "Payout date agreed"] },
    { id: "live", label: "Live shopping or takeover", visits: false, what: "A live session or a short page takeover to sell.", deliver: "1 live session with a promo", kpi: "Orders during the session", check: ["Session date and promo planned", "Product available", "Disclosure said on the live"] },
    { id: "ambassador", label: "Ambassador (long term)", visits: false, what: "A creator works with the brand for months.", deliver: "Monthly posts against a quota", kpi: "Posts delivered, results per month", check: ["Monthly quota agreed", "Renewal date set", "Review results before renewing", "Disclosure label on every post"] },
    { id: "cocreate", label: "Co-created product", visits: false, what: "A product made with a creator, often with a revenue share.", deliver: "Milestones: design, sample, launch", kpi: "Units sold, revenue share", check: ["Milestones and dates agreed", "Revenue share written down", "Approval steps agreed"] }
  ];
  function campaignType(id) { return CAMPAIGN_TYPES.filter(function (t) { return t.id === id; })[0] || null; }
  var DEAL_TYPES = [["paid", "Paid"], ["barter", "Barter"], ["hybrid", "Paid + barter"], ["commission", "Commission / code"], ["retainer", "Retainer"]];
  function dealTypeOf(x) {
    x = x || {};
    if (DEAL_TYPES.some(function (t) { return t[0] === x.dealType; })) return x.dealType;
    var hasBarter = num(x.barterValue) > 0 || !!String(x.barterItem || "").trim();
    return hasBarter && num(x.fee) > 0 ? "hybrid" : hasBarter ? "barter" : "paid";
  }
  var VISIT_STATUS = [["", "Not planned"], ["invited", "Invited"], ["confirmed", "Confirmed"], ["attended", "Attended"], ["noshow", "No-show"]];
  function visitIssues(cp, today) {
    today = today || todayISO();
    var out = [], d = cp.deals || {};
    (cp.creatorIds || []).forEach(function (id) {
      var x = d[id] || {}, st = x.visitStatus || "", vd = x.visitDate || "";
      if (!st && !vd) return;
      var when = vd ? " on " + vd + (x.visitTime ? " at " + x.visitTime : "") : "";
      if (st === "noshow") { out.push({ id: id, kind: "visit", level: "bad", text: "No-show" + when + ". Reschedule or swap in a backup." }); return; }
      if (st === "attended") { if (!x.postDue && vd) out.push({ id: id, kind: "visit", level: "warn", text: "Visited" + when + ". Set the post due date (suggest " + addDays(vd, 2) + ", 48 hours after the visit)." }); return; }
      if (vd && vd < today) out.push({ id: id, kind: "visit", level: "warn", text: "Visit date " + vd + " has passed. Mark it attended or no-show." });
      else if (vd === today && st === "confirmed") out.push({ id: id, kind: "visit", level: "warn", text: "Visit today" + (x.visitTime ? " at " + x.visitTime : "") + "." });
      else if (vd && daysBetween(today, vd) <= 2 && st === "invited") out.push({ id: id, kind: "visit", level: "warn", text: "Visit in " + daysBetween(today, vd) + " day" + (daysBetween(today, vd) === 1 ? "" : "s") + " but not confirmed yet." });
    });
    return out;
  }
  function visitSummary(cp) {
    var d = cp.deals || {}, s = { total: 0, invited: 0, confirmed: 0, attended: 0, noshow: 0, turnoutPct: null };
    (cp.creatorIds || []).forEach(function (id) { var st = (d[id] || {}).visitStatus; if (!st) return; s.total++; s[st]++; });
    var decided = s.attended + s.noshow; s.turnoutPct = decided ? Math.round(s.attended / decided * 100) : null;
    return s;
  }
  function openingTimeline(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return [];
    return [[-7, "Send briefs and confirm creator slots"], [-3, "Teaser story goes live"], [-1, "Check the offer code works and counter staff know it"], [0, "Opening day: creators visit, live stories"], [2, "Reels due (48 hours after the visit)"], [7, "Record 7-day results and code uses"], [30, "Record 30-day results; send the report"]].map(function (r) { return { date: addDays(date, r[0]), text: r[1] }; });
  }
  var DISCLOSURE_LINE = "Add a clear disclosure, such as #collab or the Instagram paid partnership label, in the first line or on the video. It is needed even when the stay, meal or product is free.";
  function campaignBrief(ctx) {
    ctx = ctx || {};
    var cp = ctx.campaign || {}, b = ctx.brand || {}, c = ctx.creator || {}, x = ctx.deal || {}, ag = ctx.agency || {}, t = campaignType(cp.type) || campaignType("sponsored");
    var L = [], put = function (k, v) { L.push(k + ": " + v); };
    L.push("Hi " + (c.name ? String(c.name).split(" ")[0] : "[creator]") + ", here is the brief for " + (b.name || "[brand]") + (cp.title ? " (" + cp.title + ")" : "") + ".");
    L.push("");
    put("Type", t.label);
    var gives = String(x.barterItem || "").trim();
    if (t.visits || gives) put("What you get", gives || "[what the venue gives]" );
    if (num(x.fee) > 0) put("Fee", "INR " + num(x.fee));
    if (t.visits) put("Visit", x.visitDate ? x.visitDate + (x.visitTime ? " at " + x.visitTime : "") : "[date and time]");
    put("What to post", t.deliver);
    if (cp.type === "visit" || cp.type === "opening" || cp.type === "barter") put("What to show", "[dishes, room or features to cover]");
    put("One message to land", "[one line about " + (b.name || "the brand") + "]");
    if (cp.type === "giveaway") { put("Prize", "[prize and value]"); put("Entry rules and dates", "[rules, start and end date]"); put("Winner", "[how the winner is picked; save proof]"); }
    if (cp.type === "ugc") { put("Assets", "[number of videos or photos]"); put("Raw files", "Send the raw files with the final cut"); put("Revisions", "[number] rounds included"); put("Usage", "[where and until when the brand can use it]"); }
    if (cp.type === "whitelist") { put("Ad permission", "Allow the brand to run ads through your handle and send the partnership ad code"); put("Rights until", x.usageEnd || "[date]"); }
    if (cp.type === "affiliate") put("Commission", "[rule, for example 10 percent of sales through your code]");
    if (cp.type === "gifting") put("Note", "There is no obligation to post. If you do post, follow the disclosure rule below.");
    if (x.code) put("Your code", x.code);
    if (cp.baseUrl) put("Link", cp.baseUrl);
    var due = x.postDue || (x.visitDate ? addDays(x.visitDate, 2) : "");
    if (cp.type !== "gifting") put("Draft and post", (x.draftDue ? "draft by " + x.draftDue + ", " : "") + (due ? "post by " + due : "post within 48 hours of the visit"));
    put("Tag", "@" + String(b.handle || b.name || "brand").replace(/^@/, "") + (t.visits ? " and the location" : ""));
    put("Disclosure", DISCLOSURE_LINE);
    L.push("");
    L.push("Send the draft for approval before posting. Do not post until it is approved.");
    if (ag.name) L.push("Thanks, " + ag.name);
    return L.join("\n");
  }

  /* Calendar: custom events and lives, plus dates taken from campaigns and deals. */
  var EVENT_TYPES = [["live", "Live"], ["event", "Event"], ["shoot", "Shoot"], ["meeting", "Meeting"], ["other", "Other"]];
  var CAL_KINDS = [["event", "Events and lives"], ["visit", "Visits"], ["deadline", "Deadlines"], ["pay", "Payments"], ["campaign", "Campaign dates"], ["festival", "Festivals"]];
  /* Fixed dates are certain. Lunar ones (lunar: true) shift with the moon, and sources differ by a day, so the app tells you to check. */
  var FESTIVALS = [
    { d: "2026-12-25", n: "Christmas" }, { d: "2026-12-31", n: "New Year's Eve" }, { d: "2027-01-01", n: "New Year's Day" },
    { d: "2027-01-13", n: "Lohri", lunar: true }, { d: "2027-01-14", n: "Makar Sankranti", lunar: true }, { d: "2027-01-26", n: "Republic Day" },
    { d: "2027-02-14", n: "Valentine's Day" }, { d: "2027-03-08", n: "Women's Day" }, { d: "2027-03-10", n: "Eid-ul-Fitr", lunar: true },
    { d: "2027-03-22", n: "Holi", lunar: true }, { d: "2027-08-15", n: "Independence Day" }, { d: "2027-09-04", n: "Ganesh Chaturthi", lunar: true },
    { d: "2027-09-12", n: "Onam", lunar: true }, { d: "2027-09-30", n: "Sharad Navratri begins (30 Sep or 1 Oct)", lunar: true }, { d: "2027-10-09", n: "Dussehra", lunar: true },
    { d: "2027-10-18", n: "Karva Chauth", lunar: true }, { d: "2027-10-29", n: "Diwali", lunar: true }, { d: "2027-12-25", n: "Christmas" }
  ];
  /* "7:30 pm", "7pm", "19:30" -> "19:30". Anything else -> "". */
  function parseTime(str) {
    var m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*$/i.exec(String(str || ""));
    if (!m) return "";
    var h = parseInt(m[1], 10), mi = m[2] ? parseInt(m[2], 10) : 0, ap = m[3] ? m[3].charAt(0).toLowerCase() : "";
    if (mi > 59) return "";
    if (ap) { if (h < 1 || h > 12) return ""; if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0; } else if (h > 23) return "";
    return (h < 10 ? "0" : "") + h + ":" + (mi < 10 ? "0" : "") + mi;
  }
  function timeMinutes(t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ""); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null; }
  function validateEvent(e) {
    var errs = [];
    if (!String(e.title || "").trim()) errs.push("Give the event a title.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) errs.push("Pick a date.");
    if (e.endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(e.endDate) || e.endDate < e.date)) errs.push("The end date cannot be before the start date.");
    if (e.time && !parseTime(e.time)) errs.push("Start time should look like 19:30.");
    if (e.endTime && !parseTime(e.endTime)) errs.push("End time should look like 21:00.");
    if (e.time && e.endTime && (!e.endDate || e.endDate === e.date) && timeMinutes(parseTime(e.endTime)) <= timeMinutes(parseTime(e.time))) errs.push("The end time must be after the start time.");
    return errs;
  }
  function monthGrid(year, month0) {
    var first = new Date(Date.UTC(year, month0, 1)), dim = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
    var dow = (first.getUTCDay() + 6) % 7, start = addDays(first.toISOString().slice(0, 10), -dow), rows = Math.ceil((dow + dim) / 7), out = [];
    for (var r = 0; r < rows; r++) { var row = []; for (var c = 0; c < 7; c++) { var d = addDays(start, r * 7 + c); row.push({ date: d, inMonth: new Date(d + "T00:00:00Z").getUTCMonth() === month0 }); } out.push(row); }
    return out;
  }
  function calendarItems(data, from, to, opts) {
    opts = opts || {};
    var today = opts.today || todayISO(), kinds = opts.kinds || CAL_KINDS.map(function (k) { return k[0]; }), want = function (k) { return kinds.indexOf(k) >= 0; };
    var cr = {}, br = {}, cps = {}; (data.creators || []).forEach(function (c) { cr[c.id] = c; }); (data.brands || []).forEach(function (b) { br[b.id] = b; }); (data.campaigns || []).forEach(function (c) { cps[c.id] = c; });
    var typeLabel = {}; EVENT_TYPES.forEach(function (t) { typeLabel[t[0]] = t[1]; });
    var out = [];
    function add(it) {
      var end = it.endDate || it.date; if (!it.date || it.date > to || end < from) return;
      if (opts.campaignId && it.cid !== opts.campaignId) return;
      it.crids = it.crids || []; if (!it.done && end < today && (it.kind === "deadline" || it.kind === "pay" || it.kind === "visit")) it.level = it.level || "bad";
      out.push(it);
    }
    (data.events || []).forEach(function (e) {
      if (!want("event")) return;
      var names = (e.creatorIds || []).map(function (id) { return cr[id] ? cr[id].name : ""; }).filter(Boolean);
      var cp = cps[e.campaignId];
      add({ key: "event:" + e.id, kind: "event", etype: e.type || "other", date: e.date, endDate: e.endDate && e.endDate > e.date ? e.endDate : "", time: parseTime(e.time), endTime: parseTime(e.endTime), label: e.title, sub: [typeLabel[e.type] || "Event", e.location, names.join(", "), cp ? cp.title : ""].filter(Boolean).join(" · "), cid: cp ? cp.id : "", eid: e.id, crids: (e.creatorIds || []).filter(function (id) { return cr[id]; }), done: e.status === "done" || e.status === "cancelled", cancelled: e.status === "cancelled" });
    });
    (data.campaigns || []).forEach(function (cp) {
      var b = br[cp.brandId], who = (b ? b.name + ": " : "") + cp.title;
      if (want("campaign")) {
        add({ key: "cstart:" + cp.id, kind: "campaign", date: cp.start, label: "Starts: " + who, sub: "Campaign start", cid: cp.id });
        add({ key: "cend:" + cp.id, kind: "campaign", date: cp.end, label: "Ends: " + who, sub: "Campaign end", cid: cp.id });
        add({ key: "copen:" + cp.id, kind: "campaign", date: cp.openingDate, label: "Opening or event: " + who, sub: (campaignType(cp.type) || {}).label || "Campaign", cid: cp.id });
      }
      (cp.creatorIds || []).forEach(function (id) {
        var x = (cp.deals || {})[id] || {}, c = cr[id]; if (!c) return;
        var stg = dealStage(x), nm = c.name, sub = who;
        if (want("visit") && x.visitDate) add({ key: "visit:" + cp.id + ":" + id, kind: "visit", date: x.visitDate, time: parseTime(x.visitTime), label: "Visit: " + nm, sub: sub + (x.visitStatus ? " · " + x.visitStatus : ""), cid: cp.id, crids: [id], done: x.visitStatus === "attended" || x.visitStatus === "noshow", level: x.visitStatus === "noshow" ? "bad" : "" });
        if (want("deadline") && x.draftDue) add({ key: "draft:" + cp.id + ":" + id, kind: "deadline", date: x.draftDue, label: "Draft due: " + nm, sub: sub, cid: cp.id, crids: [], done: stg === "draft" || stg === "approved" || stg === "posted" });
        if (want("deadline") && x.postDue) add({ key: "post:" + cp.id + ":" + id, kind: "deadline", date: x.postDue, label: "Post due: " + nm, sub: sub, cid: cp.id, crids: [], done: stg === "posted" });
        if (want("deadline") && x.usageEnd && x.usage && x.usage !== "none" && x.usage !== "organic") add({ key: "rights:" + cp.id + ":" + id, kind: "deadline", date: x.usageEnd, label: "Rights end: " + nm, sub: sub, cid: cp.id, crids: [], done: false });
        if (want("pay") && x.payDue && num(x.fee) > 0) add({ key: "pay:" + cp.id + ":" + id, kind: "pay", date: x.payDue, label: "Pay by: " + nm, sub: sub + " · INR " + num(x.fee), cid: cp.id, crids: [], done: !!x.balancePaid });
      });
    });
    if (want("festival") && !opts.campaignId) FESTIVALS.forEach(function (f) { add({ key: "fest:" + f.d + ":" + f.n, kind: "festival", date: f.d, label: f.n, sub: f.lunar ? "Date can move with the moon. Check before you book." : "", cid: "", done: false }); });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || "") < (b.time || "") ? -1 : (a.time || "") > (b.time || "") ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.label < b.label ? -1 : 1; });
    return out;
  }
  function itemsOn(items, iso) { return items.filter(function (i) { return i.date <= iso && (i.endDate || i.date) >= iso; }); }
  /* A creator booked twice on the same day (visits, events, lives), unless both have times at least 2 hours apart. */
  function calendarClashes(items, creators) {
    var name = {}; (creators || []).forEach(function (c) { name[c.id] = c.name; });
    var by = {}, out = [];
    items.forEach(function (i) { if ((i.kind !== "visit" && i.kind !== "event") || i.done) return; (i.crids || []).forEach(function (id) { var d = i.date; for (var n = 0; n < 31; n++) { var day = addDays(d, n); if (day > (i.endDate || i.date)) break; (by[id + "|" + day] = by[id + "|" + day] || []).push(i); } }); });
    Object.keys(by).forEach(function (k) {
      var list = by[k]; if (list.length < 2) return;
      for (var a = 0; a < list.length; a++) for (var b = a + 1; b < list.length; b++) {
        var ta = timeMinutes(list[a].time), tb = timeMinutes(list[b].time);
        if (ta != null && tb != null && Math.abs(ta - tb) >= 120) continue;
        var id = k.split("|")[0], day = k.split("|")[1];
        out.push({ date: day, crid: id, level: "warn", text: (name[id] || "A creator") + " is booked twice on " + day + ": " + list[a].label + " and " + list[b].label + "." });
      }
    });
    return out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }
  function calendarHints(events, today) {
    today = today || todayISO(); var out = [];
    (events || []).forEach(function (e) {
      if (e.status === "done" || e.status === "cancelled" || !e.date) return;
      var days = daysBetween(today, e.date);
      if (days < 0) { out.push({ eid: e.id, level: "warn", text: e.title + " was on " + e.date + ". Mark it done or cancelled." }); return; }
      if (e.type === "live" && days <= 7 && !e.reminderDone) out.push({ eid: e.id, level: "warn", text: "Live \"" + e.title + "\" is " + (days === 0 ? "today" : "in " + days + " day" + (days === 1 ? "" : "s")) + ". Share a reminder post so followers can opt in; Instagram sends reminders 24 hours and 15 minutes before." });
      if (e.type === "live" && days > 90) out.push({ eid: e.id, level: "ok", text: "Live \"" + e.title + "\" is more than 90 days away. Instagram schedules a live up to 90 days ahead, so set it up from " + addDays(e.date, -90) + "." });
      if (e.type === "event" && days <= 3 && !(e.creatorIds || []).length) out.push({ eid: e.id, level: "warn", text: "Event \"" + e.title + "\" is in " + days + " day" + (days === 1 ? "" : "s") + " and no creators are added." });
    });
    return out;
  }
  function icsText(s) { return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\;").replace(/,/g, "\\,"); }
  function icsFold(line) { var out = []; while (line.length > 60) { out.push(line.slice(0, 60)); line = " " + line.slice(60); } out.push(line); return out.join("\r\n"); }
  function icsDate(iso) { return iso.replace(/-/g, ""); }
  function toICS(items, stamp) {
    stamp = stamp || new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CityXO Desk//Calendar//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:CityXO Desk"];
    items.forEach(function (i) {
      L.push("BEGIN:VEVENT", "UID:" + String(i.key).replace(/[^A-Za-z0-9:_.-]/g, "-") + "@cityxo-desk", "DTSTAMP:" + stamp);
      var t = i.time, endDay = i.endDate || i.date;
      if (t) {
        var start = timeMinutes(t), em = i.endTime ? timeMinutes(i.endTime) : null, endM = em != null ? em : Math.min(start + 60, 24 * 60 - 1), hh = function (m) { return (Math.floor(m / 60) < 10 ? "0" : "") + Math.floor(m / 60) + (m % 60 < 10 ? "0" : "") + (m % 60) + "00"; };
        L.push("DTSTART:" + icsDate(i.date) + "T" + hh(start), "DTEND:" + icsDate(endDay) + "T" + hh(endM));
      } else L.push("DTSTART;VALUE=DATE:" + icsDate(i.date), "DTEND;VALUE=DATE:" + icsDate(addDays(endDay, 1)));
      L.push("SUMMARY:" + icsText(i.label));
      if (i.sub) L.push("DESCRIPTION:" + icsText(i.sub));
      if (t) L.push("BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(i.label), "END:VALARM");
      L.push("END:VEVENT");
    });
    L.push("END:VCALENDAR");
    return L.map(icsFold).join("\r\n") + "\r\n";
  }
  /* Execution: stages, deadlines, tracking kit, payout, results checks, backups. */
  var DEAL_STAGES = [["briefed", "Briefed"], ["draft", "Draft in"], ["changes", "Changes asked"], ["approved", "Approved"], ["posted", "Posted"]];
  function dealStage(x) {
    x = x || {};
    if (x.stage && DEAL_STAGES.some(function (s) { return s[0] === x.stage; })) return x.stage;
    return x.posted ? "posted" : x.approved ? "approved" : "briefed";
  }
  function syncStage(x) { x.stage = dealStage(x); x.approved = x.stage === "approved" || x.stage === "posted"; x.posted = x.stage === "posted"; return x; }
  /* What is late or waiting, per creator. Paused deals are listed once and never nagged. */
  function deliveryIssues(cp, today) {
    today = today || todayISO();
    var out = [], d = cp.deals || {};
    (cp.creatorIds || []).forEach(function (id) {
      var x = d[id] || {}, st = dealStage(x);
      if (st === "posted") return;
      if (x.paused) { out.push({ id: id, kind: "pause", level: "warn", text: "Paused" + (x.pauseReason ? ": " + x.pauseReason : "") + ". Set a new date when it resumes." }); return; }
      if ((st === "briefed" || st === "changes") && x.draftDue && x.draftDue < today) out.push({ id: id, kind: "draft", level: "bad", days: daysBetween(x.draftDue, today), text: (st === "changes" ? "Revised draft" : "Draft") + " overdue by " + daysBetween(x.draftDue, today) + " day" + (daysBetween(x.draftDue, today) === 1 ? "" : "s") });
      if (x.postDue && x.postDue < today) out.push({ id: id, kind: "post", level: "bad", days: daysBetween(x.postDue, today), text: "Post overdue by " + daysBetween(x.postDue, today) + " day" + (daysBetween(x.postDue, today) === 1 ? "" : "s") });
      if (st === "draft") out.push({ id: id, kind: "review", level: "warn", text: x.clientOk ? "Draft in, client has approved it. Tell the creator." : "Draft in, waiting for your review" + (cp.clientReview ? " and the client's" : "") });
      if (num(x.rounds) >= 3) out.push({ id: id, kind: "rounds", level: "warn", text: num(x.rounds) + " revision rounds so far. Agree what is final." });
    });
    return out;
  }
  /* Matches a logo file name (giva.png, "Third Wave Coffee.jpg") to one brand. Returns the brand, or null when there is no match or more than one. */
  function matchLogoFile(fileName, brands) {
    var norm = function (x) { return String(x || "").toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]/g, ""); };
    var f = norm(String(fileName || "").replace(/\.[a-z0-9]+$/i, "")); if (f.length < 2) return null;
    var exact = brands.filter(function (b) { return norm(b.name) === f || norm(b.handle) === f; });
    if (exact.length) return exact.length === 1 ? exact[0] : null;
    if (f.length < 4) return null;
    var pre = brands.filter(function (b) { return norm(b.name).indexOf(f) === 0; });
    return pre.length === 1 ? pre[0] : null;
  }

  /* ------------------------------------------------------------ proposals */
  var TIERS = [["nano", "Nano (under 10K)"], ["micro", "Micro (10K-100K)"], ["mid", "Mid (100K-500K)"], ["hero", "Hero (500K+)"]];
  function tierOf(followers) { var f = num(followers); if (!(f > 0)) return ""; return f < 10000 ? "nano" : f < 100000 ? "micro" : f < 500000 ? "mid" : "hero"; }
  function safeHttp(u) { u = String(u || "").trim(); return /^https?:\/\/[^\s<>"']+$/i.test(u) ? u : ""; }
  function hasStats(c) { return num(c.followers) > 0 && engagementRate(c) != null; }
  /* How strong the creator network is, by category, city, tier and language. Counts people, so a creator with two niches appears in both. */
  function networkRollup(creators, opts) {
    opts = opts || {};
    var list = (creators || []).filter(function (c) { return !c.sample || opts.includeSample !== false; });
    var maps = { cat: {}, city: {}, lang: {}, tier: {} }, ers = [], verified = 0, onboarded = 0, followers = 0, inCity = 0, cityKey = lc(opts.city || "");
    function bump(m, key, label) { if (!key) return; var k = lc(key); m[k] = m[k] || { key: label || key, count: 0 }; m[k].count++; }
    list.forEach(function (c) {
      var niches = (c.niche || []).filter(Boolean); if (!niches.length) niches = ["uncategorised"];
      niches.forEach(function (n) { bump(maps.cat, n, titleCase(n)); });
      if (c.city) bump(maps.city, String(c.city).trim(), titleCase(String(c.city).trim()));
      (c.languages || []).forEach(function (l) { bump(maps.lang, l, titleCase(l)); });
      var t = tierOf(c.followers); if (t) bump(maps.tier, t, t);
      if (hasStats(c)) { verified++; ers.push(engagementRate(c)); }
      if (c.status === "onboarded") onboarded++;
      followers += num(c.followers);
      if (cityKey && lc(c.city) === cityKey) inCity++;
    });
    function sorted(m) { return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.count - a.count || (a.key < b.key ? -1 : 1); }); }
    return {
      total: list.length, onboarded: onboarded, verified: verified, verifiedPct: list.length ? Math.round(verified / list.length * 100) : 0,
      avgEr: ers.length ? ers.reduce(function (a, b) { return a + b; }, 0) / ers.length : null, followers: followers,
      byCategory: sorted(maps.cat), byCity: sorted(maps.city), byLanguage: sorted(maps.lang),
      byTier: TIERS.map(function (t) { return { key: t[0], label: t[1], count: (maps.tier[t[0]] || { count: 0 }).count }; }),
      inCity: inCity, city: opts.city || ""
    };
  }
  /* Things still to confirm before a creator's numbers go in front of a brand. */
  function shortlistGates(c) {
    var g = [];
    if (!(num(c.followers) > 0)) g.push("followers");
    if (engagementRate(c) == null) g.push("engagement");
    if (!(num(c.rateReel) > 0)) g.push("Reel rate");
    if (c.status && c.status !== "onboarded") g.push("not onboarded");
    if (c.vet !== "proceed") g.push("not vetted");
    if (!c.city) g.push("city");
    return g;
  }
  var GATE_LABEL = { followers: "Followers to enter", engagement: "Engagement to enter", "Reel rate": "Reel rate to confirm", "not onboarded": "Consent to confirm", "not vetted": "Vetting to complete", city: "City to enter" };
  function proposalScenario(sc, creators, agency) {
    sc = sc || {}; var reels = num(sc.reels), stories = num(sc.stories), posts = num(sc.posts);
    var fees = 0, missing = 0;
    (creators || []).forEach(function (c) {
      var r = num(c.rateReel), st = num(c.rateStory), po = num(c.rateStatic) || num(c.ratePost);
      if ((reels && !(r > 0)) || (stories && !(st > 0))) missing++;
      fees += reels * r + stories * st + posts * po;
    });
    var production = num(sc.production), paid = num(sc.paid), rights = num(sc.rights), seeding = num(sc.seeding);
    var feePct = sc.agencyFeePct != null && sc.agencyFeePct !== "" ? num(sc.agencyFeePct) : num(agency && agency.feePct);
    var agencyFee = Math.round((fees + production) * feePct / 100);
    var subtotal = fees + production + paid + rights + seeding + agencyFee;
    var contingency = Math.round(subtotal * num(sc.contingencyPct) / 100);
    var gst = Math.round((agencyFee + production) * num(sc.gstPct) / 100);
    var lines = [
      { key: "creators", label: "Creator fees", amount: fees }, { key: "production", label: "Production and editing", amount: production },
      { key: "paid", label: "Paid amplification", amount: paid }, { key: "rights", label: "Usage rights", amount: rights },
      { key: "seeding", label: "Seeding (product, meals or stays)", amount: seeding }, { key: "agency", label: "Agency fee (" + feePct + "%)", amount: agencyFee },
      { key: "contingency", label: "Contingency (" + num(sc.contingencyPct) + "%)", amount: contingency }, { key: "gst", label: "GST on agency fee and production (" + num(sc.gstPct) + "%)", amount: gst }
    ];
    return { lines: lines, total: subtotal + contingency + gst, creatorFees: fees, missingRates: missing };
  }
  function proposalTimeline(startISO) {
    if (!startISO) return [];
    var steps = [["brief", "Brief and shortlist sent", 0, "Creators confirm availability"], ["approve", "Brand approves shortlist and scenario", 3, "Staged gate: verify before production spend"], ["dispatch", "Product, meals or stays dispatched", 5, ""],
      ["draft", "First drafts due", 10, ""], ["signoff", "Brand approves drafts", 14, "Revisions included per terms"], ["live", "Content goes live", 18, ""], ["read14", "Day 14 read: revise or reallocate", 32, "14 days after go-live"], ["report35", "Day 35 report: scale, pause or redesign", 53, "35 days after go-live"]];
    return steps.map(function (x) { return { key: x[0], label: x[1], date: addDays(startISO, x[2]), note: x[3] }; });
  }
  function proposalDefaults(brand, agency) {
    return {
      decision: "Approve the budget, creator shortlist and start date" + (brand && brand.name ? " for " + brand.name : ""), kpi: "", target: "", audience: "",
      deliverables: "Each creator posts the agreed Reels and Stories on their own handle. You review every draft before it goes live.",
      measurement: "Every creator gets their own tracked link or code. We check results 7 and 30 days after each post and report against one primary KPI. The attribution rule is fixed before anything is posted.",
      terms: "Usage: organic posting on the creator's handle. Paid use or whitelisting is priced separately. Revisions: two rounds included. Payment terms: agreed in writing before booking. Disclosure: every post carries a clear paid-partnership label at the start. We cannot guarantee results.",
      risk: "If a creator drops out or slips, a backup from the same city and category replaces them. You are told the same day.",
      next: "Choose a scenario and confirm the start date by the validity date. We then verify creators and confirm rights before any production spend.",
      rightsUsage: "organic", rightsDays: 0, exclusivity: "", paymentTerms: "", stagedApproval: true,
      gate1: "Gate 1: you approve outreach and creator verification only. No production spend is released.",
      gate2: "Gate 2: production starts once audience data, rights pricing and creator availability are confirmed.",
      stopRule: "If the primary KPI is below half of its target at the Day 14 read, we pause new spend and agree a fix or a stop with you."
    };
  }
  function proposalIssues(p, creators) {
    var out = [];
    if (!p.brandId) out.push("Choose the brand.");
    if (!String(p.decision || "").trim()) out.push("State the decision you need from the brand.");
    if (!String(p.kpi || "").trim() || !String(p.target || "").trim()) out.push("Set one primary KPI with a numeric target.");
    if (!p.validUntil) out.push("Add a validity date so the brand has a deadline.");
    if (!(p.shortlistIds || []).length) out.push("Pick at least one creator for the shortlist.");
    if (!p.start) out.push("Add a start date to build the timeline.");
    if (!(p.scenarios || []).length) out.push("Add at least one budget scenario.");
    var sl = (creators || []).filter(function (c) { return (p.shortlistIds || []).indexOf(c.id) >= 0; });
    var gated = sl.filter(function (c) { return shortlistGates(c).length; }).length;
    if (gated) out.push(gated + " shortlisted creator" + (gated === 1 ? " has" : "s have") + " details still to confirm. They are marked in the proposal.");
    if (p.rightsUsage && p.rightsUsage !== "organic" && !(num(p.rightsDays) > 0)) out.push("Paid or brand-page use is chosen but no usage duration is set.");
    if (p.stagedApproval && !String(p.stopRule || "").trim()) out.push("Add a stop rule so the brand knows when spend pauses.");
    if (complianceChecklist(p).some(function (x) { return x.key === "tds" && x.applies && !x.done; })) out.push("Seeding is in the budget: confirm the TDS item in the compliance checklist.");
    sl.forEach(function (c) { var rc = rateCheck(c, creators); if (rc.status === "high" || rc.status === "low") out.push(c.name + ": " + rc.message); });
    (p.scenarios || []).forEach(function (sc) { var r = proposalScenario(sc, sl, {}); if (r.missingRates) out.push("Scenario \"" + (sc.name || "Untitled") + "\": " + r.missingRates + " creator" + (r.missingRates === 1 ? " has" : "s have") + " no rate for the chosen deliverables, so fees are understated."); });
    return out;
  }

  /* Rights ending soon or recently ended across every campaign deal. Organic-only use needs no register. */
  function rightsRegister(campaigns, creators, brands, today) {
    today = today || todayISO(); var out = [];
    (campaigns || []).forEach(function (cp) {
      var b = (brands || []).filter(function (x) { return x.id === cp.brandId; })[0];
      Object.keys(cp.deals || {}).forEach(function (id) {
        var d = cp.deals[id]; if (!d || !d.usageEnd || !d.usage || d.usage === "none" || d.usage === "organic") return;
        var cr = (creators || []).filter(function (x) { return x.id === id; })[0], days = daysBetween(today, d.usageEnd);
        if (days > 60 || days < -90) return;
        out.push({ campaignId: cp.id, title: cp.title || "", brand: b ? b.name : "", creator: cr ? cr.name : "", usage: d.usage, end: d.usageEnd, days: days, status: days < 0 ? "ended" : days <= 30 ? "soon" : "ok" });
      });
    });
    return out.sort(function (a, z) { return a.days - z.days; });
  }
  var COMPLIANCE = [
    { key: "disclosure", label: "Paid-partnership label at the start of every post", detail: "Verbal disclosure too on YouTube and live streams. Brand reviews content before it goes live." },
    { key: "claims", label: "Product and health claims reviewed before posting", detail: "Creators use only approved claims." },
    { key: "tds", label: "TDS on non-cash benefits", detail: "Products, meals or stays above Rs 20,000 a year per creator attract 10% TDS under section 194R. Record the fair market value and issue the certificate. Confirm with your CA." },
    { key: "gst", label: "GST invoicing", detail: "Creators who need GST registration invoice properly. Agency GST is shown on the agency fee and production." },
    { key: "sebi", label: "Finance or investment content", detail: "Creators giving investment advice hold SEBI registration as an adviser or analyst. Skip if not relevant." },
    { key: "dpdp", label: "Customer data", detail: "Any data collected through codes or forms has consent, a stated purpose and a retention period." }
  ];
  function complianceChecklist(p) {
    var seeds = (p.scenarios || []).some(function (sc) { return num(sc.seeding) > 0; });
    return COMPLIANCE.map(function (c) { return { key: c.key, label: c.label, detail: c.detail, applies: c.key === "tds" ? seeds : true, done: !!(p.compliance && p.compliance[c.key]) }; });
  }
  function median2(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : 0; }
  /* Rates compared with your own roster, not an outside market guess. Needs three rated creators in a tier. */
  function rateBenchmarks(creators) {
    var g = {};
    (creators || []).forEach(function (c) { var t = tierOf(c.followers); if (t && num(c.rateReel) > 0) (g[t] = g[t] || []).push(num(c.rateReel)); });
    var out = {};
    TIERS.forEach(function (t) { var a = g[t[0]]; if (a && a.length >= 3) out[t[0]] = { tier: t[0], label: t[1], n: a.length, median: Math.round(median2(a)), min: Math.min.apply(null, a), max: Math.max.apply(null, a) }; });
    return out;
  }
  function proposalTotal(p, creators, agency) {
    var sc = (p.scenarios || [])[0]; if (!sc) return 0;
    var chosen = (p.scenarios || []).filter(function (x) { return x.id === p.chosenScenario; })[0] || sc;
    return proposalScenario(chosen, (creators || []).filter(function (c) { return (p.shortlistIds || []).indexOf(c.id) >= 0; }), agency).total;
  }
  var SIZE_BANDS = [["Under Rs 50K", 0, 50000], ["Rs 50K to 2 lakh", 50000, 200000], ["Over Rs 2 lakh", 200000, Infinity]];
  function proposalStats(proposals, brands, creators, agency, today) {
    today = today || todayISO();
    var dec = (proposals || []).filter(function (p) { return p.status === "won" || p.status === "lost"; });
    var won = dec.filter(function (p) { return p.status === "won"; }).length;
    function grp(keyFn) {
      var m = {}; dec.forEach(function (p) { var k = keyFn(p); if (!k) return; m[k] = m[k] || { key: k, won: 0, lost: 0 }; m[k][p.status]++; });
      return Object.keys(m).map(function (k) { var x = m[k]; x.rate = Math.round(x.won / (x.won + x.lost) * 100); return x; }).sort(function (a, b) { return (b.won + b.lost) - (a.won + a.lost); });
    }
    var brandOf = function (p) { return (brands || []).filter(function (b) { return b.id === p.brandId; })[0]; };
    var reasons = {};
    dec.filter(function (p) { return p.status === "lost" && String(p.lostReason || "").trim(); }).forEach(function (p) { var k = String(p.lostReason).trim().toLowerCase(); reasons[k] = (reasons[k] || 0) + 1; });
    return {
      decided: dec.length, won: won, lost: dec.length - won, rate: dec.length ? Math.round(won / dec.length * 100) : null,
      byCategory: grp(function (p) { var b = brandOf(p); return b ? categoryLabel(b.category || "other") : ""; }),
      bySize: grp(function (p) { var t = proposalTotal(p, creators, agency); var band = SIZE_BANDS.filter(function (x) { return t >= x[1] && t < x[2]; })[0]; return t > 0 && band ? band[0] : ""; }),
      reasons: Object.keys(reasons).map(function (k) { return { reason: k, count: reasons[k] }; }).sort(function (a, b) { return b.count - a.count; }),
      followUps: (proposals || []).filter(function (p) { return p.status === "sent" && p.followUpOn && p.followUpOn <= today; })
    };
  }
  /* Turns an approved proposal into a campaign with creators, fees, dates and usage rights filled in. */
  function proposalToCampaign(p, brand, creators, agency) {
    var chosen = (p.scenarios || []).filter(function (x) { return x.id === p.chosenScenario; })[0] || (p.scenarios || [])[0] || {};
    var sl = (creators || []).filter(function (c) { return (p.shortlistIds || []).indexOf(c.id) >= 0; });
    var tl = proposalTimeline(p.start), at = function (k) { var x = tl.filter(function (y) { return y.key === k; })[0]; return x ? x.date : ""; };
    var live = at("live"), usage = p.rightsUsage === "paid" || p.rightsUsage === "brandorganic" ? p.rightsUsage : "organic";
    var deals = {};
    sl.forEach(function (c) {
      var fee = num(chosen.reels) * num(c.rateReel) + num(chosen.stories) * num(c.rateStory) + num(chosen.posts) * (num(c.rateStatic) || num(c.ratePost));
      var d = { fee: fee, usage: usage, usageEnd: usage !== "organic" && num(p.rightsDays) > 0 && live ? addDays(live, num(p.rightsDays)) : "", exclusivity: p.exclusivity || "", draftDue: at("draft"), postDue: live, stage: "briefed" };
      deals[c.id] = syncStage(d);
    });
    var base = String(p.title || "").replace(/^influencer campaign proposal( for)?/i, "").trim(), campTitle = !base || (brand && lc(base) === lc(brand.name)) ? (brand ? brand.name + " campaign" : "Campaign") : (brand && lc(base).indexOf(lc(brand.name)) < 0 ? brand.name + " - " + base : base);
    return {
      id: uid("cp"), brandId: p.brandId, proposalId: p.id, title: campTitle,
      creatorIds: sl.map(function (c) { return c.id; }), budget: proposalScenario(chosen, sl, agency).total, start: p.start || "", end: at("report35"),
      results: {}, postLinks: [], quote: "", learnings: "", deals: deals, baseUrl: "", window: 14, tieBreaker: "code", clientReview: false,
      backupIds: (p.backupIds || []).filter(function (id) { return (p.shortlistIds || []).indexOf(id) < 0; }), headline: "views", reportSent: "", renewalDone: false
    };
  }
  function slugify(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); }
  /* One link and one code per creator, with the attribution rules stated up front. */
  function trackingKit(cp, creator, x) {
    x = x || {};
    var base = String(cp.baseUrl || "").trim(), link = "";
    if (/^https?:\/\//i.test(base)) {
      var q = "utm_source=instagram&utm_medium=influencer&utm_campaign=" + encodeURIComponent(slugify(cp.title) || "campaign") + "&utm_content=" + encodeURIComponent(slugify(creator && (creator.handle || creator.name)) || "creator");
      link = base + (base.indexOf("?") >= 0 ? "&" : "?") + q;
    }
    var code = String(x.code || "").trim();
    return { link: link, code: code, rule: attributionRule(cp) };
  }
  function attributionRule(cp) {
    var w = num(cp.window) || 14;
    return "A sale counts for a creator if their link was clicked or their code was used within " + w + " days of the post. If a link and a code point to different creators, " + (cp.tieBreaker === "link" ? "the link wins." : "the code wins.");
  }
  /* Money: TDS is on the fee before GST. Rates are whatever you set; nothing is assumed. */
  function payout(x) {
    x = x || {};
    var fee = num(x.fee), tds = Math.round(fee * num(x.tdsPct) / 100), gst = x.gst ? Math.round(fee * 0.18) : 0;
    return { fee: fee, tds: tds, gst: gst, invoiced: fee + gst, net: fee + gst - tds, invoice: String(x.invoiceNo || "") };
  }
  function payoutTotals(cp) {
    var t = { fee: 0, tds: 0, gst: 0, net: 0 };
    (cp.creatorIds || []).forEach(function (id) { var p = payout((cp.deals || {})[id]); t.fee += p.fee; t.tds += p.tds; t.gst += p.gst; t.net += p.net; });
    return t;
  }
  /* A results check is due 7 and 30 days after each post, until ticked off. */
  var CHECK_DAYS = [7, 30];
  function resultChecks(campaigns, today) {
    today = today || todayISO();
    var out = [];
    (campaigns || []).forEach(function (cp) {
      (cp.creatorIds || []).forEach(function (id) {
        var x = (cp.deals || {})[id] || {}; if (!x.postedOn) return;
        CHECK_DAYS.forEach(function (n) { var due = addDays(x.postedOn, n); if (due <= today && !x["checked" + n]) out.push({ cp: cp, id: id, day: n, due: due }); });
      });
    });
    return out.sort(function (a, b) { return a.due < b.due ? -1 : 1; });
  }
  /* Swap a creator for the first backup. Returns the new id, or "" when there is no backup. */
  function swapCreator(cp, fromId, toId) {
    var bk = (cp.backupIds || []).filter(function (id) { return id !== fromId && (cp.creatorIds || []).indexOf(id) < 0; });
    toId = toId || bk[0]; if (!toId) return "";
    cp.creatorIds = (cp.creatorIds || []).map(function (id) { return id === fromId ? toId : id; });
    cp.backupIds = (cp.backupIds || []).filter(function (id) { return id !== toId; });
    if (cp.deals && cp.deals[fromId]) { cp.deals[toId] = cp.deals[toId] || { fee: cp.deals[fromId].fee, usage: cp.deals[fromId].usage, usageEnd: cp.deals[fromId].usageEnd, draftDue: cp.deals[fromId].draftDue, postDue: cp.deals[fromId].postDue }; delete cp.deals[fromId]; }
    return toId;
  }
  function nudgeText(kind, c, cp, brandName, agency) {
    var first = String((c && c.name) || "").split(" ")[0] || "there", who = agency && agency.owner ? agency.owner : "", camp = (brandName ? brandName + " " : "") + (cp.title || "campaign");
    var x = ((cp.deals || {})[c && c.id]) || {};
    var body = { draft: "the draft for " + camp + " was due" + (x.draftDue ? " on " + x.draftDue : "") + ". Could you send it today, or tell me the new date?",
      post: "the post for " + camp + " was due" + (x.postDue ? " on " + x.postDue : "") + ". Please share when it will go live. Remember the paid partnership label and your link or code.",
      changes: "thanks for the draft for " + camp + ". The brand has a few changes. I will send them in a list. Could you send a revised draft by " + (x.draftDue || "the date we agreed") + "?",
      approved: "your draft for " + camp + " is approved. You can post it" + (x.postDue ? " by " + x.postDue : "") + ". Please use the paid partnership label and send me the link once it is live.",
      paid: "payment for " + camp + " has been sent" + (x.invoiceNo ? " against invoice " + x.invoiceNo : "") + ". Please confirm when it reaches you." }[kind] || "";
    return body ? "Hi " + first + ", " + body + (who ? "\n\n" + who : "") : "";
  }
  /* After a campaign: a report is due 14 days after it ends, a renewal talk 7 days after the report goes out. */
  function afterCampaign(campaigns, today) {
    today = today || todayISO();
    var out = [];
    (campaigns || []).forEach(function (cp) {
      if (cp.renewalDone) return;
      if (cp.reportSent) { var due = addDays(cp.reportSent, 7); if (due <= today) out.push({ cp: cp, kind: "renewal", due: due }); }
      else if (cp.end) { var d2 = addDays(cp.end, 7); if (d2 <= today) out.push({ cp: cp, kind: "report", due: d2 }); }
    });
    return out.sort(function (a, b) { return a.due < b.due ? -1 : 1; });
  }
  function brandCreatorHistory(b, campaigns, creators) {
    var ids = {}, out = [];
    (campaigns || []).forEach(function (cp) { if (cp.brandId === b.id) (cp.creatorIds || []).forEach(function (id) { ids[id] = "Campaign: " + (cp.title || "campaign"); }); });
    (creators || []).forEach(function (c) { if (!ids[c.id] && (c.pastBrands || []).some(function (p) { return lc(p) === lc(b.name); })) ids[c.id] = "Listed as past partner"; });
    (creators || []).forEach(function (c) { if (ids[c.id]) out.push({ creator: c, why: ids[c.id] }); });
    return out;
  }
  function clientReportText(cp, brand, creators, agency) {
    var m = campaignMetrics(cp), L = [];
    var head = { views: ["Views", m.views, fmtCompact], reach: ["Accounts reached", m.reach, fmtCompact], clicks: ["Link clicks", m.clicks, fmtCompact], sales: ["Sales attributed", m.sales, fmtINR], codes: ["Promo code uses", dealTotals(cp).codeUses, fmtCompact] }[cp.headline || "views"];
    L.push((agency && agency.name ? agency.name + " | " : "") + "Campaign report: " + (brand ? brand.name : "Brand") + " - " + (cp.title || "Creator campaign"));
    if (cp.start || cp.end) L.push("Ran " + (cp.start || "") + (cp.end ? " to " + cp.end : "") + ".");
    L.push("");
    L.push("The headline number");
    L.push(head[0] + ": " + (head[1] ? head[2](head[1]) : "not recorded yet"));
    L.push("");
    L.push("Supporting numbers");
    if (m.views) L.push("- Views: " + fmtCompact(m.views));
    if (m.reach) L.push("- Accounts reached: " + fmtCompact(m.reach));
    if (m.engagements) L.push("- Engagements (likes, comments, saves, shares): " + fmtCompact(m.engagements) + (m.er != null ? ", " + (m.er * 100).toFixed(1) + "% of views" : ""));
    if (m.clicks) L.push("- Link clicks: " + fmtCompact(m.clicks));
    if (m.sales) L.push("- Sales attributed: " + fmtINR(m.sales));
    if (m.spend) L.push("- Spend: " + fmtINR(m.spend));
    if (m.cpm != null) L.push("- Cost per 1,000 views: " + fmtINR(m.cpm));
    if (m.spend && m.engagements) L.push("- Cost per engagement: " + fmtINR(m.spend / m.engagements));
    if (m.cpc != null) L.push("- Cost per click: " + fmtINR(m.cpc));
    if (m.roas != null) L.push("- Sales for every rupee spent: " + m.roas.toFixed(1));
    L.push("");
    L.push("Creators");
    var d = cp.deals || {};
    (creators || []).forEach(function (c) {
      var x = d[c.id] || {};
      L.push("- " + c.name + (c.handle ? " (@" + String(c.handle).replace(/^@/, "") + ")" : "") + (x.code ? " | code " + x.code + (num(x.codeUses) ? " used " + num(x.codeUses) + " times" : "") : "") + (/^https?:\/\//i.test(x.postUrl || "") ? " | " + x.postUrl : ""));
    });
    if (cp.learnings) { L.push(""); L.push("What worked"); L.push(cp.learnings); }
    L.push("");
    L.push("Next step");
    L.push("Based on these results we suggest a second round that repeats what worked. Reply and we will send a plan.");
    return L.join("\n");
  }

  /* ------------------------------------------------------------ CSV */
  function parseCSV(text, delim) {
    delim = delim || ",";
    var rows = [], row = [], field = "", inQ = false, i = 0;
    text = String(text || "").replace(/^﻿/, "");
    while (i < text.length) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === delim) { row.push(field); field = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else field += ch;
      i++;
    }
    if (field !== "" || row.length) { row.push(field); if (row.length > 1 || row[0] !== "") rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return lc(h).replace(/\s+/g, "_"); });
    return rows.slice(1).map(function (r) {
      var o = {};
      head.forEach(function (h, idx) { o[h] = (r[idx] || "").trim(); });
      return o;
    });
  }

  function toCSV(rows, cols) {
    function q(v) { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    // Guard against spreadsheet formula injection when exporting user text.
    function safe(v) { v = v == null ? "" : String(v); return /^[=+\-@]/.test(v) && isNaN(Number(v)) ? "'" + v : v; }
    return [cols.join(",")].concat(rows.map(function (r) { return cols.map(function (c) { return q(safe(r[c])); }).join(","); })).join("\n");
  }

  function creatorFromRow(r) {
    return {
      id: uid("cr"), name: r.name || "", handle: (r.handle || r.instagram || "").replace(/^@/, ""),
      niche: splitList(r.niche), city: r.city || "", languages: splitList(r.languages || r.language),
      followers: num(r.followers), avgViews: num(r.avg_views || r.avgviews), avgEngagements: num(r.avg_engagements),
      rateReel: num(r.rate_reel || r.reel_rate), rateStory: num(r.rate_story || r.story_rate), rateStatic: num(r.rate_static),
      email: r.email || "", phone: r.phone || "", status: "onboarded", checklist: {}, notes: r.notes || "", createdAt: todayISO(),
      social: { youtube: r.youtube || "", facebook: r.facebook || "", linkedin: r.linkedin || "", x: r.x || r.twitter || "", website: r.website || "" }
    };
  }


  /* ------------------------------------------------------------ CITY XO sign-up export (cityxo.com form -> Excel/CSV/TSV) */
  function titleCase(s) { return String(s || "").toLowerCase().replace(/(^|[\s,])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function fixName(n) {
    return String(n || "").replace(/\s+/g, " ").trim().split(" ").map(function (w) {
      return (w === w.toLowerCase() || (w.length > 1 && w === w.toUpperCase())) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
    }).join(" ");
  }
  function cityXOAge(dobText) {
    var m = /\(age (\d+)\)/.exec(String(dobText || "")); if (!m) return null;
    var a = +m[1]; return (a < 10 || a > 80) ? null : a;   // 0 and 114 etc. are form junk, not ages
  }
  function parseCityXO(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var first = text.split(/\r?\n/)[0] || "";
    var delim = first.indexOf("\t") >= 0 ? "\t" : ",";
    var rows = parseCSV(text, delim);
    var out = { creators: [], tests: 0, merged: 0, minors: 0, noAge: 0, badEmail: 0, samePhone: 0, total: rows.length, ok: true };
    if (!rows.length || !("instagram_username" in rows[0]) || !("full_name" in rows[0])) { out.ok = false; return out; }
    var groups = {}, order = [];
    rows.forEach(function (r) {
      var h = String(r.instagram_username || "").replace(/^@/, "").trim(), nm = r.full_name || "";
      if (!h || !nm) return;
      if (/(^|[^a-z])test/i.test(nm) || /^test/i.test(h) || /^(fddd|dddd)$/i.test(nm)) { out.tests++; return; }
      var k = h.toLowerCase(); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(r);
    });
    var phones = {};
    order.forEach(function (k) { var p = groups[k][groups[k].length - 1].whatsapp_number; phones[p] = (phones[p] || 0) + 1; });
    order.forEach(function (k) {
      var g = groups[k], L = g[g.length - 1], notes = [];
      var ages = g.map(function (r) { return cityXOAge(r.date_of_birth); }).filter(function (a) { return a !== null; });
      var age = ages.length ? ages[ages.length - 1] : null, minor = ages.some(function (a) { return a < 18; });
      var email = String(L.email_id || "").trim().toLowerCase(), emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && !/gamail\.com$/.test(email);
      notes.push("Signed up via CITY XO " + String(L["submitted_(ist)"] || "").replace(/ IST$/, "") + ". Contact consent given.");
      if (L.gender) notes.push("Gender: " + L.gender + ".");
      notes.push(age !== null ? "Age: " + age + "." : "Age: unknown (date of birth in the form looks invalid).");
      if (minor) { notes.push("MINOR: do not pitch to brands or contact without a parent/guardian's consent."); out.minors++; }
      else if (age === null) out.noAge++;
      if (!emailOk) { notes.push("Check email: looks mistyped."); out.badEmail++; }
      if (phones[L.whatsapp_number] > 1) { notes.push("Same WhatsApp number as another sign-up; possible duplicate or second account."); out.samePhone++; }
      if (g.length > 1) { notes.push("Submitted the form " + g.length + " times; latest answers kept."); out.merged += g.length - 1; }
      notes.push("Followers, views and rates not provided yet.");
      var cat = String(L.content_category || "").toLowerCase();
      out.creators.push({
        id: uid("cr"), name: fixName(L.full_name), handle: String(L.instagram_username).replace(/^@/, "").trim(),
        niche: cat && cat !== "other" ? [cat] : [], city: titleCase(String(L.city || "").replace(/,?\s*MP$/i, "").trim()),
        languages: splitList(String(L.languages || "").toLowerCase()), followers: 0, avgViews: 0, avgEngagements: 0, rateReel: 0, rateStory: 0, rateStatic: 0,
        email: emailOk ? email : String(L.email_id || ""), phone: L.whatsapp_number || "", status: "invited", checklist: {}, notes: notes.join(" "),
        createdAt: todayISO(), source: "cityxo.com", leadId: L.lead_id || "", minor: minor, age: age, gender: String(L.gender || ""), tags: ["cityxo"], pastBrands: [], vet: "", availability: "", lastContact: "", log: []
      });
    });
    return out;
  }


  /* ------------------------------------------------------------ merging two copies of the workspace */
  function blankV(v) { return v === "" || v == null || v === 0 || (Array.isArray(v) && !v.length); }
  function uniqLower(a, b) {
    var seen = {}; return splitList(a).concat(splitList(b)).filter(function (v) { var k = lc(v); if (seen[k]) return false; seen[k] = true; return true; });
  }
  function unionLog(a, b, keyFn) {
    var seen = {}, out = [];
    (a || []).concat(b || []).forEach(function (x) { var k = keyFn(x); if (seen[k]) return; seen[k] = true; out.push(x); });
    return out.sort(function (p, q) { return String(p.date || "").localeCompare(String(q.date || "")); });
  }
  function mergeNotes(a, b) { a = String(a || ""); b = String(b || ""); if (!b || a.indexOf(b) >= 0) return a; if (!a) return b; if (b.indexOf(a) >= 0) return b; return a + "\n" + b; }
  // Combines two copies (mine, theirs). Nothing is lost: records only one side has are added, blanks are filled,
  // lists and logs are unioned, and a field is a conflict only when both sides hold different real values.
  // choices: { "<kind>:<id>:<field>": "theirs" }; anything not chosen keeps mine.
  function mergeWorkspaces(mine, theirs, choices) {
    choices = choices || {};
    var out = JSON.parse(JSON.stringify(mine)), conflicts = [], stats = { addedCreators: 0, addedBrands: 0, addedCampaigns: 0, combined: 0 };
    var cmap = {}, bmap = {};
    function pick(kind, rec, label, field, a, b, setter) {
      var key = kind + ":" + rec.id + ":" + field;
      if (blankV(a) && !blankV(b)) { setter(b); return true; }
      if (blankV(b) || a === b || String(a) === String(b)) return false;
      conflicts.push({ key: key, kind: kind, label: label, field: field, mine: a, theirs: b });
      if (choices[key] === "theirs") setter(b);
      return false;
    }
    (theirs.creators || []).forEach(function (t) {
      var m = out.creators.filter(function (x) { return x.id === t.id || (lc(x.handle) && lc(x.handle) === lc(t.handle)); })[0];
      if (!m) { out.creators.push(JSON.parse(JSON.stringify(t))); cmap[t.id] = t.id; stats.addedCreators++; return; }
      cmap[t.id] = m.id; var changed = false, label = m.name + " (@" + m.handle + ")";
      ["name", "city", "email", "phone", "followers", "avgViews", "avgEngagements", "rateReel", "rateStory", "rateStatic", "vet", "availability"].forEach(function (f) {
        if (pick("creator", m, label, f, m[f], t[f], function (v) { m[f] = v; })) changed = true;
      });
      if (m.status !== t.status) { if (t.status === "onboarded") { m.status = "onboarded"; changed = true; } }
      if (String(t.lastContact || "") > String(m.lastContact || "")) { m.lastContact = t.lastContact; changed = true; }
      ["niche", "languages", "tags", "pastBrands"].forEach(function (f) { var u = uniqLower(m[f], t[f]); if (u.length !== splitList(m[f]).length) changed = true; m[f] = u; });
      var nn = mergeNotes(m.notes, t.notes); if (nn !== (m.notes || "")) { m.notes = nn; changed = true; }
      var lg = unionLog(m.log, t.log, function (x) { return x.date + "|" + x.note; }); if (lg.length !== (m.log || []).length) { m.log = lg; changed = true; }
      m.checklist = m.checklist || {}; Object.keys(t.checklist || {}).forEach(function (k) { if (t.checklist[k] && !m.checklist[k]) { m.checklist[k] = true; changed = true; } });
      if (!m.photo && t.photo) { m.photo = t.photo; changed = true; }
      Object.keys(t.social || {}).forEach(function (k) { m.social = m.social || {}; if (t.social[k] && !m.social[k]) { m.social[k] = t.social[k]; changed = true; } });
      if (t.minor === true && m.minor !== true) { m.minor = true; changed = true; }
      if (m.age == null && t.age != null) { m.age = t.age; changed = true; }
      if (changed) stats.combined++;
    });
    (theirs.brands || []).forEach(function (t) {
      var m = out.brands.filter(function (x) { return x.id === t.id || (lc(x.name) === lc(t.name) && lc(x.city) === lc(t.city)); })[0];
      if (!m) { out.brands.push(JSON.parse(JSON.stringify(t))); bmap[t.id] = t.id; stats.addedBrands++; return; }
      bmap[t.id] = m.id; var changed = false, label = m.name;
      ["handle", "category", "city", "budgetBand", "stage", "nextFollowUp", "signalDate"].forEach(function (f) {
        if (pick("brand", m, label, f, m[f], t[f], function (v) { m[f] = v; })) changed = true;
      });
      if (!m.logo && t.logo) { m.logo = t.logo; changed = true; }
      m.contact = m.contact || {}; ["name", "email", "phone"].forEach(function (f) { if (blankV(m.contact[f]) && !blankV((t.contact || {})[f])) { m.contact[f] = t.contact[f]; changed = true; } });
      m.signals = m.signals || {}; Object.keys(t.signals || {}).forEach(function (k) { if (t.signals[k] && !m.signals[k]) { m.signals[k] = true; changed = true; } });
      var cu = uniqLower(m.competitors, t.competitors); if (cu.length !== splitList(m.competitors).length) changed = true; m.competitors = cu;
      if (String(t.lastTouch || "") > String(m.lastTouch || "")) { m.lastTouch = t.lastTouch; changed = true; }
      var nn = mergeNotes(m.notes, t.notes); if (nn !== (m.notes || "")) { m.notes = nn; changed = true; }
      var h = unionLog(m.history, t.history, function (x) { return x.date + "|" + x.type + "|" + x.note; }); if (h.length !== (m.history || []).length) { m.history = h; changed = true; }
      // contacts, outreach touches, onboarding, brief, trigger, socials
      var ckey = function (c) { return lc((c && c.email) || "") || String((c && c.phone) || "").replace(/\D/g, "") || lc((c && c.name) || ""); };
      m.contacts = m.contacts || []; (t.contacts || []).forEach(function (c) { var k = ckey(c); if (k && !m.contacts.some(function (x) { return ckey(x) === k; })) { m.contacts.push(JSON.parse(JSON.stringify(c))); changed = true; } else if (k) { var mine = m.contacts.filter(function (x) { return ckey(x) === k; })[0]; if (c.optOut && !mine.optOut) { mine.optOut = true; changed = true; } } });
      m.touches = m.touches || []; (t.touches || []).forEach(function (x) { var k = x.id || JSON.stringify(x); if (!m.touches.some(function (y) { return (y.id || JSON.stringify(y)) === k; })) { m.touches.push(JSON.parse(JSON.stringify(x))); changed = true; } });
      ["onboarding", "brief", "social"].forEach(function (f) { m[f] = m[f] || {}; Object.keys(t[f] || {}).forEach(function (k) { if (blankV(m[f][k]) && !blankV(t[f][k])) { m[f][k] = t[f][k]; changed = true; } }); });
      if (!m.trigger && t.trigger) { m.trigger = t.trigger; changed = true; }
      if (t.doNotContact === true && m.doNotContact !== true) { m.doNotContact = true; changed = true; }
      if (changed) stats.combined++;
    });
    (theirs.campaigns || []).forEach(function (t) {
      var tb = bmap[t.brandId] || t.brandId;
      var m = out.campaigns.filter(function (x) { return x.id === t.id || (x.brandId === tb && lc(x.title) === lc(t.title)); })[0];
      var tcr = (t.creatorIds || []).map(function (id) { return cmap[id] || id; });
      if (!m) { var cp = JSON.parse(JSON.stringify(t)); cp.brandId = tb; cp.creatorIds = tcr; out.campaigns.push(cp); stats.addedCampaigns++; return; }
      m.creatorIds = (m.creatorIds || []).concat(tcr).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
      m.deals = m.deals || {}; Object.keys(t.deals || {}).forEach(function (id) { var mid = cmap[id] || id; if (!m.deals[mid]) m.deals[mid] = JSON.parse(JSON.stringify(t.deals[id])); });
      m.type = m.type || t.type || ""; m.openingDate = m.openingDate || t.openingDate || "";
      m.postLinks = (m.postLinks || []).concat((t.postLinks || []).filter(function (u) { return (m.postLinks || []).indexOf(u) < 0; }));
      m.results = m.results || {};
      Object.keys(t.results || {}).forEach(function (f) { pick("campaign", m, m.title, "results." + f, m.results[f], t.results[f], function (v) { m.results[f] = v; }); });
    });
    out.events = out.events || []; stats.addedEvents = 0;
    (theirs.events || []).forEach(function (t) {
      var cid = (t.creatorIds || []).map(function (id) { return cmap[id] || id; });
      if (out.events.some(function (x) { return x.id === t.id || (lc(x.title) === lc(t.title) && x.date === t.date); })) return;
      var e = JSON.parse(JSON.stringify(t)); e.creatorIds = cid; e.campaignId = e.campaignId || ""; out.events.push(e); stats.addedEvents++;
    });
    out.proposals = out.proposals || []; stats.addedProposals = 0;
    var rank = { draft: 0, sent: 1, lost: 2, won: 3 };
    (theirs.proposals || []).forEach(function (t) {
      var m = out.proposals.filter(function (x) { return x.id === t.id; })[0];
      if (!m) { var p = JSON.parse(JSON.stringify(t)); p.brandId = bmap[t.brandId] || t.brandId; p.shortlistIds = (t.shortlistIds || []).map(function (id) { return cmap[id] || id; }); out.proposals.push(p); stats.addedProposals++; return; }
      if ((rank[t.status] || 0) > (rank[m.status] || 0)) { m.status = t.status; if (t.lostReason && !m.lostReason) m.lostReason = t.lostReason; if (t.sentOn && !m.sentOn) m.sentOn = t.sentOn; if (t.campaignId && !m.campaignId) m.campaignId = t.campaignId; stats.combined++; }
    });
    ["name", "owner", "email", "city"].forEach(function (f) { if (!out.agency[f] && theirs.agency && theirs.agency[f]) out.agency[f] = theirs.agency[f]; });
    return { merged: out, conflicts: conflicts, stats: stats };
  }

  function contactFromRow(r, pre, primary) {
    var g = function (k) { return String(r[pre + k] == null ? "" : r[pre + k]).trim(); };
    var c = { id: uid("ct"), name: g("name"), role: g("role"), phone: g("phone"), email: g("email"), handle: g("handle").replace(/^@/, ""), linkedin: g("linkedin"), source: g("source"), primary: !!primary, optOut: /^(1|yes|true|y)$/i.test(g("optout")) };
    return c.name || c.phone || c.email || c.handle || c.linkedin ? c : null;
  }
  function brandFromRow(r) {
    var sig = {};
    SIGNALS.forEach(function (s) { var v = lc(r[lc(s.key)] || r[s.key]); sig[s.key] = v === "1" || v === "yes" || v === "true" || v === "y"; });
    var contacts = [];
    var c1 = contactFromRow(r, "dm_", true) || contactFromRow(r, "contact_", true); if (c1) contacts.push(c1);
    var c2 = contactFromRow(r, "contact2_", false); if (c2) contacts.push(c2);
    var p = contacts[0] || {};
    return {
      id: uid("br"), name: r.name || r.brand || "", handle: (r.handle || r.instagram || "").replace(/^@/, ""),
      category: lc(r.category) || "other", city: r.city || "", languages: splitList(r.languages),
      budgetBand: r.budget_band || r.budget || "unknown",
      contact: { name: p.name || "", email: p.email || "", phone: p.phone || "" }, contacts: contacts,
      social: { youtube: r.youtube || "", facebook: r.facebook || "", linkedin: r.linkedin || "", x: r.x || r.twitter || "", website: r.website || "" },
      trigger: r.trigger || r.why_now || "", doNotContact: /^(1|yes|true|y)$/i.test(String(r.do_not_contact || "")),
      touches: [], onboarding: {}, brief: {},
      signals: sig, signalDate: r.signal_date || todayISO(), stage: STAGES.indexOf(lc(r.stage)) >= 0 ? lc(r.stage) : "lead",
      lastTouch: "", nextFollowUp: "", history: [], notes: r.notes || "", createdAt: todayISO()
    };
  }
  function sameBrand(a, b) {
    var ha = lc(a.handle), hb = lc(b.handle);
    if (ha && hb) return ha === hb;
    return lc(a.name) === lc(b.name) && lc(a.city) === lc(b.city);
  }
  function sameContact(a, b) {
    if (a.email && b.email && lc(a.email) === lc(b.email)) return true;
    if (digits(a.phone) && digits(a.phone) === digits(b.phone)) return true;
    return !!lc(a.name) && lc(a.name) === lc(b.name);
  }
  /* Adds what the incoming row knows to an existing brand without overwriting anything. Returns how many contacts were added. */
  function mergeBrandRow(ex, inc) {
    ["handle", "city", "trigger", "notes"].forEach(function (k) { if (!ex[k] && inc[k]) ex[k] = inc[k]; });
    if ((!ex.category || ex.category === "other") && inc.category) ex.category = inc.category;
    ex.social = ex.social || {}; ["youtube", "facebook", "linkedin", "x", "website"].forEach(function (k) { if (!ex.social[k] && inc.social && inc.social[k]) ex.social[k] = inc.social[k]; });
    ex.contacts = ex.contacts || []; var added = 0;
    (inc.contacts || []).forEach(function (c) {
      var m = ex.contacts.filter(function (x) { return sameContact(x, c); })[0];
      if (m) { ["role", "phone", "email", "handle", "linkedin", "source"].forEach(function (k) { if (!m[k] && c[k]) m[k] = c[k]; }); return; }
      c.primary = false; ex.contacts.push(c); added++;
    });
    if (ex.contacts.length && !ex.contacts.some(function (x) { return x.primary; })) ex.contacts[0].primary = true;
    syncPrimary(ex);
    return added;
  }
  /* Data gaps a person can act on. */
  function brandIssues(b, all) {
    var out = [], cs = b.contacts || [], p = primaryContact(b);
    if (!cs.some(function (c) { return c.name; })) out.push("nodm");
    else if (!(p.phone || p.email || p.handle)) out.push("noreach");
    if (b.doNotContact || cs.some(function (c) { return c.optOut; })) out.push("dnc");
    if ((all || []).some(function (o) { return o !== b && sameBrand(o, b); })) out.push("dup");
    return out;
  }
  var BRAND_COLS = ["name", "handle", "youtube", "facebook", "linkedin", "x", "website", "category", "city", "stage", "trigger", "dm_name", "dm_role", "dm_phone", "dm_email", "dm_handle", "dm_linkedin", "dm_source", "contact2_name", "contact2_role", "contact2_phone", "contact2_email", "contact2_handle", "contact2_linkedin", "do_not_contact", "last_touch", "notes"];
  function brandsToRows(brands) {
    return (brands || []).map(function (b) {
      var cs = b.contacts || [], p = primaryContact(b), o = cs.filter(function (c) { return c !== p; })[0] || {};
      var sc = b.social || {};
      return { name: b.name, handle: b.handle, youtube: sc.youtube || "", facebook: sc.facebook || "", linkedin: sc.linkedin || "", x: sc.x || "", website: sc.website || "", category: b.category, city: b.city, stage: b.stage, trigger: b.trigger || "", dm_name: p.name || "", dm_role: p.role || "", dm_phone: p.phone || "", dm_email: p.email || "", dm_handle: p.handle || "", dm_linkedin: p.linkedin || "", dm_source: p.source || "",
        contact2_name: o.name || "", contact2_role: o.role || "", contact2_phone: o.phone || "", contact2_email: o.email || "", contact2_handle: o.handle || "", contact2_linkedin: o.linkedin || "", do_not_contact: b.doNotContact ? "yes" : "", last_touch: b.lastTouch || "", notes: b.notes || "" };
    });
  }

  /* ------------------------------------------------------------ join code (creator -> agency, no server) */
  function utf8ToB64(s) {
    if (typeof Buffer !== "undefined") return Buffer.from(s, "utf8").toString("base64");
    return btoa(unescape(encodeURIComponent(s)));
  }
  function b64ToUtf8(b) {
    if (typeof Buffer !== "undefined") return Buffer.from(b, "base64").toString("utf8");
    return decodeURIComponent(escape(atob(b)));
  }
  function encodeJoin(creator) {
    var slim = {
      name: creator.name, handle: creator.handle, niche: creator.niche, city: creator.city, languages: creator.languages,
      followers: creator.followers, avgViews: creator.avgViews, avgEngagements: creator.avgEngagements,
      rateReel: creator.rateReel, rateStory: creator.rateStory, rateStatic: creator.rateStatic,
      email: creator.email, phone: creator.phone, consent: !!creator.consent, notes: creator.notes
    };
    return "DD1." + utf8ToB64(JSON.stringify(slim));
  }
  function decodeJoin(code) {
    code = String(code || "").trim();
    if (code.indexOf("DD1.") !== 0) throw new Error("This does not look like a creator code (it should start with DD1.).");
    var obj;
    try { obj = JSON.parse(b64ToUtf8(code.slice(4))); } catch (e) { throw new Error("The creator code is damaged. Ask the creator to copy it again."); }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("The creator code is damaged. Ask the creator to copy it again.");
    var c = {
      id: uid("cr"), name: String(obj.name || "").slice(0, 120), handle: String(obj.handle || "").replace(/^@/, "").slice(0, 40),
      niche: splitList(obj.niche), city: String(obj.city || "").slice(0, 80), languages: splitList(obj.languages),
      followers: num(obj.followers), avgViews: num(obj.avgViews), avgEngagements: num(obj.avgEngagements),
      rateReel: num(obj.rateReel), rateStory: num(obj.rateStory), rateStatic: num(obj.rateStatic),
      email: String(obj.email || "").slice(0, 120), phone: String(obj.phone || "").slice(0, 30),
      status: "invited", checklist: { consent: !!obj.consent }, notes: String(obj.notes || "").slice(0, 500), createdAt: todayISO()
    };
    var errs = validateCreator(c);
    if (errs.length) throw new Error(errs.join(" "));
    return c;
  }

  return {
    SOCIALS: SOCIALS, socialUrl: socialUrl, socialLinks: socialLinks, parseCityXO: parseCityXO, mergeWorkspaces: mergeWorkspaces, creatorIssues: creatorIssues, completeness: completeness, findDuplicates: findDuplicates, mergeCreators: mergeCreators, engagementBenchmark: engagementBenchmark, isMinor: isMinor, STAGES: STAGES, STAGE_LABEL: STAGE_LABEL, SIGNALS: SIGNALS, CATEGORY_NICHES: CATEGORY_NICHES, BUDGET_BANDS: BUDGET_BANDS, CHECKLIST: CHECKLIST,
    num: num, lc: lc, splitList: splitList, median: median, daysBetween: daysBetween, todayISO: todayISO, addDays: addDays,
    fmtINR: fmtINR, fmtCompact: fmtCompact, uid: uid,
    signalScore: signalScore, creatorFit: creatorFit, engagementRate: engagementRate, matchCreators: matchCreators, leadPriority: leadPriority,
    outreachLine: outreachLine, followUpLine: followUpLine, buildPitch: buildPitch,
    reelCPM: reelCPM, rateCheck: rateCheck, checklistProgress: checklistProgress, validateCreator: validateCreator, validateBrand: validateBrand,
    followUpsDue: followUpsDue, pipelineStats: pipelineStats, stageHistoryEntry: stageHistoryEntry,
    campaignMetrics: campaignMetrics, caseStudyText: caseStudyText,
    parseCSV: parseCSV, toCSV: toCSV, creatorFromRow: creatorFromRow, brandFromRow: brandFromRow,
    encodeJoin: encodeJoin, decodeJoin: decodeJoin,
    CADENCE: CADENCE, CHANNELS: CHANNELS, ONBOARD_STEPS: ONBOARD_STEPS, USAGE: USAGE, BRIEF_FIELDS: BRIEF_FIELDS, primaryContact: primaryContact, syncPrimary: syncPrimary, waLink: waLink, mailLink: mailLink,
    cadenceState: cadenceState, applyTouch: applyTouch, touchMessages: touchMessages, onboardProgress: onboardProgress, briefText: briefText,
    CATEGORY_LABELS: CATEGORY_LABELS, CATEGORY_NOTES: CATEGORY_NOTES, NICHE_GROUPS: NICHE_GROUPS, categoryLabel: categoryLabel, EVENT_TYPES: EVENT_TYPES, CAL_KINDS: CAL_KINDS, FESTIVALS: FESTIVALS, parseTime: parseTime, validateEvent: validateEvent, monthGrid: monthGrid, calendarItems: calendarItems, itemsOn: itemsOn, calendarClashes: calendarClashes, calendarHints: calendarHints, toICS: toICS, dealIssues: dealIssues, dealTotals: dealTotals, CAMPAIGN_TYPES: CAMPAIGN_TYPES, campaignType: campaignType, DEAL_TYPES: DEAL_TYPES, dealTypeOf: dealTypeOf, VISIT_STATUS: VISIT_STATUS, visitIssues: visitIssues, visitSummary: visitSummary, openingTimeline: openingTimeline, DISCLOSURE_LINE: DISCLOSURE_LINE, campaignBrief: campaignBrief, DEAL_STAGES: DEAL_STAGES, dealStage: dealStage, syncStage: syncStage, deliveryIssues: deliveryIssues, trackingKit: trackingKit, attributionRule: attributionRule, payout: payout, payoutTotals: payoutTotals, resultChecks: resultChecks, CHECK_DAYS: CHECK_DAYS, swapCreator: swapCreator, nudgeText: nudgeText, slugify: slugify, matchLogoFile: matchLogoFile, TIERS: TIERS, tierOf: tierOf, safeHttp: safeHttp, hasStats: hasStats, networkRollup: networkRollup, shortlistGates: shortlistGates, GATE_LABEL: GATE_LABEL, proposalScenario: proposalScenario, proposalTimeline: proposalTimeline, proposalDefaults: proposalDefaults, proposalIssues: proposalIssues, rightsRegister: rightsRegister, COMPLIANCE: COMPLIANCE, complianceChecklist: complianceChecklist, rateBenchmarks: rateBenchmarks, proposalTotal: proposalTotal, proposalStats: proposalStats, proposalToCampaign: proposalToCampaign, afterCampaign: afterCampaign, brandCreatorHistory: brandCreatorHistory, clientReportText: clientReportText,
    sameBrand: sameBrand, mergeBrandRow: mergeBrandRow, brandIssues: brandIssues, brandsToRows: brandsToRows, BRAND_COLS: BRAND_COLS
  };
});
