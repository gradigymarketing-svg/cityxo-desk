/* CityXO Desk app: all data stays in this browser, encrypted with your passphrase (see vault.js). No server, no tracking. */
(function () {
  "use strict";
  var D = window.DD, V = window.DDV;
  var VKEY = "dealdesk.vault.v1";      // encrypted workspace
  var LEGACY_KEY = "dealdesk.v1";       // old plaintext storage, migrated then deleted

  /* ---------------------------------------------------------------- utils */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function today() { return D.todayISO(); }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function catList(extra) {
    var k = Object.keys(D.CATEGORY_NICHES); if (extra && k.indexOf(extra) < 0) k.push(extra);
    return k.sort(function (a, b) { if (a === "other") return 1; if (b === "other") return -1; return D.categoryLabel(a) < D.categoryLabel(b) ? -1 : 1; });
  }
  function titleCase(s) { return String(s || "").replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function socialBtns(c, short, kind) {
    var l = D.socialLinks(c, kind); if (!l.length) return "";
    return '<span class="socs no-print">' + l.map(function (x) { return '<a class="soc ' + x.key + '" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" title="Open ' + esc(x.label) + ' in a new tab" aria-label="Open ' + esc(c.name) + "'s " + esc(x.label) + ' in a new tab">' + esc(short ? x.short : x.label) + "</a>"; }).join("") + "</span>";
  }
  var IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]{20,70000}$/;
  function safeImg(v) { return typeof v === "string" && IMG_RE.test(v) ? v : ""; }
  function initialsOf(n) { var p = String(n || "?").replace(/\(sample\)/i, "").trim().split(/\s+/).filter(Boolean); return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase(); }
  function toneOf(id) { var s = String(id || ""), h = 0, i; for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 4; }
  function avatar(x, kind, size) {
    var src = safeImg(kind === "logo" ? x.logo : x.photo);
    return '<span class="av tone-' + toneOf(x.id) + (kind === "logo" ? " sq" : "") + (size ? " " + size : "") + '" aria-hidden="true">' + (src ? '<img src="' + src + '" alt="">' : esc(initialsOf(x.name))) + "</span>";
  }
  function imgField(kind, x) {
    var photo = kind === "photo", cur = safeImg(photo ? x.photo : x.logo);
    return '<div class="field imgfield" style="grid-column:1/-1"><label class="f">' + (photo ? "Profile photo" : "Brand logo") + '</label><div class="row"><span class="imgprev" id="img-prev">' + avatar(x.id ? x : { id: "new", name: x.name || "" }, photo ? "photo" : "logo", "xl") + "</span>" +
      '<input type="hidden" name="' + (photo ? "photo" : "logo") + '" id="img-val" value="' + cur + '">' +
      '<label class="btn sm filebtn">' + (photo ? "Choose photo" : "Choose logo") + '<input type="file" class="visually-hidden" accept="image/png,image/jpeg,image/webp" data-change="img-pick" data-kind="' + kind + '"></label>' +
      '<button type="button" class="btn sm ghost" data-act="img-clear" data-kind="' + kind + '">Remove</button></div><div class="hint">PNG, JPG or WebP. It is shrunk on this device and stored encrypted with the rest of your data. Nothing is uploaded.</div></div>';
  }
  function resizeImage(file, kind) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Please choose a PNG, JPG or WebP image."));
      if (file.size > 8 * 1024 * 1024) return reject(new Error("That image is over 8 MB. Pick a smaller one."));
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error("Could not read that image.")); };
      fr.onload = function () {
        var im = new Image();
        im.onerror = function () { reject(new Error("That file is not a usable image.")); };
        im.onload = function () {
          var N = 192, cv = document.createElement("canvas"); cv.width = N; cv.height = N; var cx = cv.getContext("2d");
          cx.fillStyle = "#fff"; cx.fillRect(0, 0, N, N);
          var w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return reject(new Error("That file is not a usable image."));
          var sc = kind === "logo" ? Math.min(N / w, N / h) : Math.max(N / w, N / h), dw = w * sc, dh = h * sc;
          cx.drawImage(im, (N - dw) / 2, (N - dh) / 2, dw, dh);
          var q = 0.82, out = cv.toDataURL("image/jpeg", q);
          while (out.length > 40000 && q > 0.4) { q -= 0.12; out = cv.toDataURL("image/jpeg", q); }
          if (!safeImg(out)) return reject(new Error("Could not process that image."));
          resolve(out);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function handleLink(h) { return h ? "@" + esc(String(h).replace(/^@/, "")) : ""; }
  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T00:00:00");
    return isNaN(d) ? esc(iso) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }
  function relDay(iso) {
    if (!iso) return "";
    var n = D.daysBetween(today(), iso);
    if (n === 0) return "today";
    if (n === 1) return "tomorrow";
    if (n === -1) return "yesterday";
    return n > 0 ? "in " + n + " days" : Math.abs(n) + " days ago";
  }

  /* ---------------------------------------------------------------- state */
  var memoryOnly = false;
  function blank() { return { v: 1, agency: { name: "", owner: "", email: "", city: "", feePct: 15 }, creators: [], brands: [], campaigns: [], proposals: [], events: [], keys: null, settings: { autoLockMin: 15 }, audit: [], meta: {} }; }
  function migrateBrand(x) {
      x.signals = x.signals || {}; x.contact = x.contact || {}; x.competitors = x.competitors || []; x.history = x.history || []; x.stage = D.STAGES.indexOf(x.stage) >= 0 ? x.stage : "lead";
      x.contacts = Array.isArray(x.contacts) ? x.contacts : []; x.touches = Array.isArray(x.touches) ? x.touches : []; x.onboarding = x.onboarding && typeof x.onboarding === "object" ? x.onboarding : {}; x.brief = x.brief && typeof x.brief === "object" ? x.brief : {}; x.trigger = x.trigger || ""; x.doNotContact = !!x.doNotContact;
      if (!x.contacts.length && (x.contact.name || x.contact.email || x.contact.phone)) x.contacts = [{ id: D.uid("ct"), name: x.contact.name || "", role: "", phone: x.contact.phone || "", email: x.contact.email || "", handle: "", source: "", primary: true, optOut: false }];
  }
  function migrateProposal(x) {
    var d = D.proposalDefaults(null, null);
    ["title", "brandId", "status", "lostReason", "validUntil", "start", "city", "createdAt"].forEach(function (k) { x[k] = typeof x[k] === "string" ? x[k] : ""; });
    if (["draft", "sent", "won", "lost"].indexOf(x.status) < 0) x.status = "draft";
    ["decision", "kpi", "target", "audience", "deliverables", "measurement", "terms", "risk", "next"].forEach(function (k) { x[k] = typeof x[k] === "string" ? x[k] : d[k] || ""; });
    x.sections = x.sections && typeof x.sections === "object" ? x.sections : {};
    x.caseIds = Array.isArray(x.caseIds) ? x.caseIds : []; x.shortlistIds = Array.isArray(x.shortlistIds) ? x.shortlistIds : [];
    x.scenarios = Array.isArray(x.scenarios) ? x.scenarios : [];
    ["gate1", "gate2", "stopRule", "exclusivity", "paymentTerms", "sentOn", "followUpOn", "chosenScenario", "campaignId"].forEach(function (k) { x[k] = typeof x[k] === "string" ? x[k] : d[k] || ""; });
    x.rightsUsage = x.rightsUsage === "paid" || x.rightsUsage === "brandorganic" ? x.rightsUsage : "organic"; x.rightsDays = D.num(x.rightsDays);
    x.stagedApproval = x.stagedApproval !== false; x.short = !!x.short;
    x.compliance = x.compliance && typeof x.compliance === "object" ? x.compliance : {}; x.backupIds = Array.isArray(x.backupIds) ? x.backupIds : [];
  }
  function normalize(o) {
    var b = blank();
    if (!o || typeof o !== "object") return b;
    b.agency = Object.assign(b.agency, o.agency || {});
    b.settings = Object.assign(b.settings, o.settings || {});
    b.keys = o.keys && o.keys.pub && o.keys.priv ? o.keys : null;
    b.audit = Array.isArray(o.audit) ? o.audit.slice(-1000) : []; b.meta = o.meta && typeof o.meta === "object" ? o.meta : {};
    b.creators = Array.isArray(o.creators) ? o.creators : [];
    b.brands = Array.isArray(o.brands) ? o.brands : [];
    b.campaigns = Array.isArray(o.campaigns) ? o.campaigns : [];
    b.proposals = Array.isArray(o.proposals) ? o.proposals : [];
    b.events = (Array.isArray(o.events) ? o.events : []).filter(function (e) { return e && typeof e === "object"; });
    b.events.forEach(function (e) { e.id = e.id || D.uid("ev"); e.title = String(e.title || ""); e.type = D.EVENT_TYPES.some(function (t) { return t[0] === e.type; }) ? e.type : "other"; e.date = e.date || ""; e.endDate = e.endDate || ""; e.time = e.time || ""; e.endTime = e.endTime || ""; e.creatorIds = Array.isArray(e.creatorIds) ? e.creatorIds : []; e.campaignId = e.campaignId || ""; e.location = e.location || ""; e.notes = e.notes || ""; e.status = ["planned", "done", "cancelled"].indexOf(e.status) >= 0 ? e.status : "planned"; e.reminderDone = !!e.reminderDone; });
    b.brands.forEach(migrateBrand);
    b.proposals.forEach(migrateProposal);
    b.creators.forEach(function (x) { x.checklist = x.checklist || {}; x.niche = x.niche || []; x.languages = x.languages || []; x.tags = x.tags || []; x.pastBrands = x.pastBrands || []; x.vet = x.vet || ""; x.availability = x.availability || ""; x.lastContact = x.lastContact || ""; x.log = x.log || []; });
    b.campaigns.forEach(function (x) { x.results = x.results || {}; x.postLinks = Array.isArray(x.postLinks) ? x.postLinks : []; x.creatorIds = x.creatorIds || []; x.deals = x.deals && typeof x.deals === "object" ? x.deals : {}; x.headline = x.headline || "views"; x.reportSent = x.reportSent || ""; x.renewalDone = !!x.renewalDone; x.type = D.campaignType(x.type) ? x.type : ""; x.openingDate = x.openingDate || ""; });
    return b;
  }
  var S = null;                 // decrypted workspace; null while locked
  var vaultKey = null, vaultMeta = null;   // AES key (non-extractable) and salt/iterations; memory only
  var saveChain = Promise.resolve();
  function readVault() { try { return localStorage.getItem(VKEY); } catch (e) { return null; } }
  function writeVault(env) { try { localStorage.setItem(VKEY, env); return true; } catch (e) { return false; } }
  // Encrypts a snapshot of the workspace and stores it. Saves are queued so they cannot overtake each other.
  function save() {
    if (!S || !vaultKey) return saveChain;
    var snapshot = JSON.stringify(S), key = vaultKey, meta = vaultMeta;
    saveChain = saveChain.then(function () { return V.seal(snapshot, key, meta); }).then(function (env) {
      if (!writeVault(env) && !memoryOnly) { memoryOnly = true; toast("Your browser blocked saving. Download an encrypted backup before closing.", true); }
    }).catch(function () { toast("Could not save. Download an encrypted backup now.", true); });
    return saveChain;
  }

  /* ---------------------------------------------------------------- activity log (encrypted, per workspace) */
  var SEC_KEY = "dealdesk.sec.v1";   // plain counter of failed unlocks; holds no workspace data
  function secRead() { try { return JSON.parse(localStorage.getItem(SEC_KEY)) || { fails: 0, last: "" }; } catch (e) { return { fails: 0, last: "" }; } }
  function secWrite(o) { try { localStorage.setItem(SEC_KEY, JSON.stringify(o)); } catch (e) { } }
  function recordFail() { var s = secRead(); s.fails = (s.fails || 0) + 1; s.last = new Date().toISOString(); s.total = (s.total || 0) + 1; secWrite(s); }
  function devInfo() {
    var ua = navigator.userAgent || "", br = "Browser", os = "Unknown OS", m;
    if ((m = /Edg\/(\d+)/.exec(ua))) br = "Edge " + m[1]; else if ((m = /OPR\/(\d+)/.exec(ua))) br = "Opera " + m[1]; else if ((m = /Firefox\/(\d+)/.exec(ua))) br = "Firefox " + m[1];
    else if ((m = /Chrome\/(\d+)/.exec(ua))) br = "Chrome " + m[1]; else if ((m = /Version\/(\d+).*Safari/.exec(ua))) br = "Safari " + m[1];
    if (/Windows/.test(ua)) os = "Windows"; else if (/Android/.test(ua)) os = "Android"; else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS"; else if (/Mac OS X/.test(ua)) os = "macOS"; else if (/CrOS/.test(ua)) os = "ChromeOS"; else if (/Linux/.test(ua)) os = "Linux";
    var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { }
    return { browser: br, os: os, mobile: /Mobi|Android|iPhone/.test(ua), screen: (window.screen ? screen.width + "x" + screen.height : ""), lang: navigator.language || "", tz: tz, online: navigator.onLine };
  }
  function devShort() { var d = devInfo(); return d.browser + " on " + d.os + (d.mobile ? " (phone)" : ""); }
  function logEvent(type, note) {
    if (!S) return; S.audit = S.audit || [];
    S.audit.push({ t: new Date().toISOString(), type: type, note: String(note || "").slice(0, 220), dev: devShort() });
    if (S.audit.length > 1000) S.audit = S.audit.slice(-1000);
  }

  /* ---------------------------------------------------------------- ui helpers */
  var toastTimer;
  function toast(msg, isErr) {
    var root = $("#toast-root");
    root.innerHTML = '<div class="toast' + (isErr ? " err" : "") + '" role="status">' + esc(msg) + "</div>";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { root.innerHTML = ""; }, isErr ? 5000 : 2600);
  }
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { }
      document.body.removeChild(ta); toast(ok ? okMsg || "Copied" : "Copy failed. Select the text and copy it manually.", !ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast(okMsg || "Copied"); }, fallback);
    else fallback();
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  var lastFocus = null;
  function openModal(html, wide) {
    lastFocus = document.activeElement;
    $("#modal-root").innerHTML = '<div class="modal-back" data-act="modal-bg"><div class="modal' + (wide ? " wide" : "") + '" role="dialog" aria-modal="true">' + html + "</div></div>";
    var first = $("#modal-root input:not([type=hidden]), #modal-root textarea, #modal-root select, #modal-root button");
    if (first) first.focus();
  }
  function closeModal() { $("#modal-root").innerHTML = ""; if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { } }
  function confirmBox(msg, okLabel, onOk, danger) {
    openModal('<h2>Please confirm</h2><p>' + esc(msg) + '</p><div class="foot"><button class="btn" data-act="close">Cancel</button><button class="btn ' + (danger ? "danger" : "primary") + '" id="confirm-ok">' + esc(okLabel || "OK") + "</button></div>");
    $("#confirm-ok").onclick = function () { closeModal(); onOk(); };
  }

  // Two-step guard for destructive actions: (1) read what will happen and tick to continue, (2) type a word to unlock the final button.
  // o: { title, summary (html), word, finalLabel, canBackup, run }
  function dangerFlow(o) {
    var haveBackup = !!(o.canBackup && S && vaultKey);
    openModal('<h2>' + esc(o.title) + ' <span class="badge b-bad">Step 1 of 2</span></h2><div class="callout bad" role="alert">' + o.summary + "</div>" +
      (haveBackup ? '<label class="check" style="margin:12px 0 4px"><input type="checkbox" id="df-backup" checked> Download an encrypted backup first (recommended)</label>' : '<p class="hint">There is no way to download a backup from here. If you need this data, cancel and unlock the workspace first.</p>') +
      '<label class="check" style="margin:8px 0"><input type="checkbox" id="df-ack"> I understand this cannot be undone</label><div class="foot"><button class="btn" data-act="close">Cancel</button><button class="btn danger" id="df-next" disabled>Continue</button></div>');
    $("#df-ack").onchange = function () { $("#df-next").disabled = !this.checked; };
    $("#df-next").onclick = function () {
      var wantBackup = !!($("#df-backup") && $("#df-backup").checked);
      openModal('<h2>' + esc(o.title) + ' <span class="badge b-bad">Step 2 of 2</span></h2><p>To confirm, type <b>' + esc(o.word) + '</b> below (capital letters).</p><div class="field"><input type="text" id="df-word" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type ' + esc(o.word) + ' to confirm" placeholder="' + esc(o.word) + '"></div>' +
        (wantBackup ? '<p class="hint">An encrypted backup will download first.</p>' : "") + '<div class="foot"><button class="btn" data-act="close">Cancel</button><button class="btn danger" id="df-go" disabled>' + esc(o.finalLabel) + "</button></div>");
      $("#df-word").focus();
      $("#df-word").oninput = function () { $("#df-go").disabled = this.value !== o.word; };
      $("#df-go").onclick = async function () {
        if ($("#df-word").value !== o.word) return;
        this.disabled = true;
        try {
          if (wantBackup) { var env = await V.seal(JSON.stringify(S), vaultKey, vaultMeta); download("cityxo-desk-before-delete-" + today() + ".ddvault", env, "application/json"); }
          closeModal(); o.run();
        } catch (err) { toast(err.message || "Something went wrong. Nothing was deleted.", true); this.disabled = false; }
      };
    };
  }

  /* ---------------------------------------------------------------- routing */
  var NAV = [
    ["dashboard", "Dashboard", "◧"], ["radar", "Brand Radar", "◎"], ["pipeline", "Pipeline", "▤"], ["brands", "Brand Database", "▦"], ["pitch", "Pitch Match", "✦"], ["proposals", "Proposals", "✎"],
    ["creators", "Creators", "☺"], ["campaigns", "Case Studies", "▣"], ["calendar", "Calendar", "◷"], ["admin", "Admin", "◈"], ["data", "Data & Settings", "⚙"]
  ];
  var qrCurrent = null, lastGenerated = "", pendingRestore = "", pendingMergeText = "", pendingMerge = null;
  var ui = { brands: { q: "", cat: "", city: "", stage: "", issue: "", n: 100 }, admin: { type: "", q: "", n: 50 }, radar: { q: "", cat: "", pri: "" }, creators: crInit(), pitch: pitchInit(), cal: calInit() };
  function calInit() { var t = today(); return { y: parseInt(t.slice(0, 4), 10), m: parseInt(t.slice(5, 7), 10) - 1, view: window.innerWidth < 700 ? "agenda" : "month", kinds: D.CAL_KINDS.map(function (k) { return k[0]; }), campaignId: "", cache: {} }; }
  function crInit() { return { q: "", status: "", city: "", niche: "", tag: "", vet: "", quality: "", sort: "newest", page: 1, sel: {} }; }
  function pitchInit() { return { brandId: "", band: "", fee: null, goal: "", picks: {}, f: { sameCity: false, requireStats: false, vettedOnly: false, hideFlagged: false, onboardedOnly: false, tag: "", minFollowers: "" } }; }

  function route() {
    var h = (location.hash || "#/dashboard").replace(/^#\/?/, "");
    var q = h.split("?")[1] || "";
    var parts = h.split("?")[0].split("/");
    return { name: parts[0] || "dashboard", id: parts[1] || "", query: new URLSearchParams(q) };
  }
  function render() {
    var r = route();
    var main = $("#main"), side = $("#sidebar");
    if (r.name !== "join" && !S) { renderGate(); return; }
    if (r.name === "join") {
      side.style.display = "none"; $("#app").style.display = "block";
      main.className = ""; main.style.padding = "0"; main.style.maxWidth = "none";
      main.innerHTML = viewJoin(r.query); bindJoin(); document.title = "Join a creator roster"; return;
    }
    side.style.display = ""; $("#app").style.display = ""; main.style.padding = ""; main.style.maxWidth = "";
    S.brands.forEach(migrateBrand);
    var due = D.followUpsDue(S.brands, today()).length;
    side.innerHTML = '<div class="logo"><img src="cityxo-logo.png" alt="CityXO"><span>Desk</span></div><div class="ws-label">WORKSPACE</div>' + (S.agency.name ? '<div class="ws-switch" title="' + esc(S.agency.name) + '">' + esc(S.agency.name) + '</div>' : '<a class="ws-switch" href="#/data" style="display:block;color:#b4f0d5">Set your agency name</a>') + '<nav class="nav">' + NAV.map(function (n) {
      var on = r.name === n[0] || (n[0] === "brands" && r.name === "brand") || (n[0] === "creators" && r.name === "creator") || (n[0] === "campaigns" && r.name === "campaign") || (n[0] === "proposals" && r.name === "proposal");
      return '<a href="#/' + n[0] + '"' + (on ? ' class="on" aria-current="page"' : "") + '><span class="ico">' + n[2] + "</span>" + n[1] +
        (n[0] === "pipeline" && due ? '<span class="count" title="Follow-ups due">' + due + "</span>" : "") + "</a>";
    }).join("") + '</nav><div class="side-bottom"><div class="secure-note"><span class="secure-dot"></span><div><b>' + (memoryOnly ? "Not saving" : "Vault secured") + '</b><small>' + (memoryOnly ? "Download an encrypted backup from Data." : "Encrypted on this device") + '</small></div></div><button class="btn sm lock-btn" data-act="lock">Lock now</button><div class="user-chip"><span class="av tone-0 nom">' + esc(initialsOf(S.agency.owner || S.agency.name || "Me")) + '</span><div><b>' + esc(S.agency.owner || "Your team") + '</b><small>' + esc(S.agency.name || "Agency workspace") + '</small></div></div></div>';
    var views = { dashboard: viewDashboard, radar: viewRadar, pipeline: viewPipeline, brands: viewBrands, pitch: viewPitch, creators: viewCreators, creator: viewCreator, campaigns: viewCampaigns, campaign: viewCampaign, calendar: viewCalendar, proposals: viewProposals, proposal: viewProposal, statsfill: viewStatsFill, brand: viewBrand, data: viewData, admin: viewAdmin };
    var fn = views[r.name] || viewDashboard;
    var t = (NAV.filter(function (n) { return n[0] === r.name || (n[0] === "brands" && r.name === "brand") || (n[0] === "creators" && r.name === "creator") || (n[0] === "campaigns" && r.name === "campaign"); })[0] || [0, "CityXO Desk"])[1];
    var body = fn(r).replace(/(<div class="page-head[^>]*><div>)(<h1>)/, '$1<div class="eyebrow">' + esc((S.agency.name || "Your agency") + " · CityXO Desk") + "</div>$2");
    main.innerHTML = '<header class="topbar no-print"><div class="crumb">Workspace <span>/</span> ' + esc(t) + '</div><label class="gsearch"><span aria-hidden="true">&#8981;</span><input id="gsearch" type="search" placeholder="Search creators or brands, then press Enter" aria-label="Search creators and brands" autocomplete="off"></label><div class="top-actions"><span class="av tone-0 sm nom" title="' + esc(S.agency.owner || "You") + '">' + esc(initialsOf(S.agency.owner || S.agency.name || "Me")) + "</span></div></header>" + '<div class="page">' + body + "</div>";
    document.title = t + " - CityXO Desk";
    if (r.name === "radar") renderRadarList();
    if (r.name === "brands") renderBrandList();
    if (r.name === "creators") renderCreatorList();
    if (r.name === "pitch") updatePitchPreview();
    if (r.name === "campaign") bindCampaign();
    if (r.name === "proposal") bindProposal();
    if (r.name === "brand") renderBriefPreview();
  }
  window.addEventListener("hashchange", function () { closeModal(); render(); window.scrollTo(0, 0); });

  /* ---------------------------------------------------------------- shared fragments */
  function priBadge(p) { return '<span class="badge b-' + p.label.toLowerCase() + '">' + p.label + "</span>"; }
  function sampleBadge(x) { return x.sample ? ' <span class="badge b-sample">Sample</span>' : ""; }
  function emptyData() { return !S.brands.length && !S.creators.length && !S.campaigns.length; }
  function loadSampleBtn() { return '<button class="btn primary" data-act="load-sample">Load sample data</button>'; }

  /* ---------------------------------------------------------------- dashboard */

  function dashCalendar() {
    var t = today(), data = calData();
    var next = D.calendarItems(data, t, D.addDays(t, 7), { today: t }).filter(function (i) { return !i.done; });
    var late = D.calendarItems(data, D.addDays(t, -30), D.addDays(t, -1), { today: t, kinds: ["visit", "deadline", "pay"] }).filter(function (i) { return !i.done && i.level === "bad"; });
    function row(i) {
      var cls = "cal-chip k-" + i.kind + (i.kind === "event" ? " t-" + i.etype : "") + (i.level === "bad" ? " late" : ""), pre = i.kind === "event" && i.etype === "live" ? "LIVE " : i.kind === "festival" ? "* " : "";
      return '<div class="cal-row"><span class="small muted" style="min-width:92px">' + esc(i.date === t ? "Today" : relDay(i.date)) + (i.time ? " " + esc(i.time) : "") + '</span><a class="' + cls + '" href="' + (i.cid ? "#/campaign/" + esc(i.cid) : "#/calendar") + '">' + pre + esc(i.label) + "</a>" + (i.sub ? '<span class="small muted">' + esc(i.sub) + "</span>" : "") + "</div>";
    }
    var h = '<div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Next 7 days</h2><a class="btn sm no-print" href="#/calendar">Open calendar</a></div>';
    if (late.length) h += '<h3 style="margin:12px 0 4px" class="due">Overdue (' + late.length + ")</h3>" + late.slice(0, 6).map(row).join("") + (late.length > 6 ? '<p class="small muted">And ' + (late.length - 6) + ' more in the calendar.</p>' : "");
    h += next.length ? (late.length ? '<h3 style="margin:12px 0 4px">Coming up</h3>' : "") + next.slice(0, 10).map(row).join("") + (next.length > 10 ? '<p class="small muted">And ' + (next.length - 10) + ' more in the calendar.</p>' : "") : (late.length ? "" : '<p class="muted">Nothing planned for the next 7 days. Add an event or a live in the calendar.</p>');
    return h + "</div>";
  }
  function viewDashboard() {
    var t = today();
    var pri = S.brands.filter(function (b) { return b.stage === "lead"; }).map(function (b) { return { b: b, p: D.leadPriority(b, S.creators, t) }; })
      .sort(function (a, b) { return b.p.priority - a.p.priority; });
    var hot = pri.filter(function (x) { return x.p.label === "Hot"; });
    var due = D.followUpsDue(S.brands, t);
    var st = D.pipelineStats(S.brands);
    var onboarded = S.creators.filter(function (c) { return c.status === "onboarded"; }).length;
    var incomplete = S.creators.filter(function (c) { return D.checklistProgress(c).done < D.CHECKLIST.length; });
    var h = '<div class="page-head"><div><h1>' + (S.agency.name ? esc(S.agency.name) : "Welcome") + '</h1><p>Find brands about to spend, pitch them with the right creators, and keep every follow-up in one place.</p></div>' +
      '<div class="row no-print"><a class="btn primary" href="#/radar">Open Brand Radar</a><a class="btn" href="#/pitch">New pitch</a></div></div>';
    if (emptyData()) {
      h += '<div class="empty"><h3>Start with sample data or add your own</h3><p>Sample data is invented and clearly marked. You can remove it in one click from Data &amp; Settings.</p><div class="row" style="justify-content:center;margin-top:12px">' + loadSampleBtn() +
        '<a class="btn" href="#/radar">Add a brand</a><a class="btn" href="#/creators">Add a creator</a></div></div>';
      return h;
    }
    h += '<div class="grid g4" style="margin-bottom:16px">' +
      stat(hot.length, "Hot leads to pitch", "hot") + stat(due.length, "Follow-ups due", due.length ? "hot" : "") +
      stat(st.replyRate == null ? "-" : Math.round(st.replyRate * 100) + "%", "Reply rate (" + st.pitched + " pitched)", "ok") +
      stat(onboarded + "/" + S.creators.length, "Creators onboarded", "") + "</div>";
    h += '<div class="grid g2">';
    h += '<div class="card"><h2>Follow up today</h2>' + (due.length ? due.slice(0, 6).map(function (b) {
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div class="who">' + avatar(b, "logo") + '<div><b>' + esc(b.name) + '</b><div class="small due">Due ' + relDay(b.nextFollowUp) + "</div></div></div>" +
        '<div class="row no-print"><button class="btn sm primary" data-act="followup" data-id="' + esc(b.id) + '">Draft message</button></div></div>';
    }).join("") : '<p class="muted">Nothing due. Pitched brands get a follow-up date automatically.</p>') + "</div>";
    h += '<div class="card"><h2>Best leads right now</h2>' + (pri.length ? pri.slice(0, 5).map(function (x) {
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div class="who">' + avatar(x.b, "logo") + '<div><b>' + esc(x.b.name) + "</b> " + priBadge(x.p) +
        '<div class="small muted">' + (x.p.signal.reasons.slice(0, 2).join(", ") || "No signals yet") + "</div></div></div>" +
        '<a class="btn sm no-print" href="#/radar">View</a></div>';
    }).join("") : '<p class="muted">No open leads. Add brands in Brand Radar.</p>') + "</div></div>";
    h += '<div class="grid g2" style="margin-top:16px"><div class="card"><h2>Pipeline</h2>' + funnel(st) + "</div>";
    h += '<div class="card"><h2>Creator onboarding</h2>' + (incomplete.length ? incomplete.slice(0, 5).map(function (c) {
      var p = D.checklistProgress(c);
      return '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between"><div class="who">' + avatar(c, "photo", "sm") + '<a href="#/creator/' + esc(c.id) + '"><b>' + esc(c.name) + '</b></a></div><span class="small muted">' + p.done + "/" + p.total + '</span></div><div class="progress"><i style="width:' + p.pct + '%"></i></div></div>';
    }).join("") : '<p class="muted">Every creator has a complete checklist.</p>') + "</div></div>";
    h += dashCalendar();
    h += dashboardExtras();
    return h;
  }
  function stat(n, label, cls) { return '<div class="card stat ' + (cls || "") + '"><div class="n">' + esc(n) + '</div><div class="l">' + esc(label) + "</div></div>"; }
  function funnel(st) {
    var max = Math.max(1, Math.max.apply(null, D.STAGES.map(function (s) { return st.counts[s]; })));
    return D.STAGES.map(function (s) {
      return '<div class="bar"><span class="l">' + D.STAGE_LABEL[s] + '</span><span class="t"><i style="width:' + Math.round(st.counts[s] / max * 100) + '%"></i></span><b>' + st.counts[s] + "</b></div>";
    }).join("") + (st.winRate != null ? '<p class="small muted" style="margin-bottom:0">Win rate on pitched brands: ' + Math.round(st.winRate * 100) + "%</p>" : "");
  }

  /* ---------------------------------------------------------------- brand radar */
  function viewRadar() {
    var cats = catList();
    return '<div class="page-head"><div><h1>Brand Radar</h1><p>Brands ranked by how likely they are to spend on creators now, and how well your roster fits them. You enter the signals you notice; nothing is scraped.</p></div>' +
      '<div class="row no-print"><button class="btn" data-act="import-brands">Import CSV</button><button class="btn primary" data-act="brand-new">Add brand</button></div></div>' +
      '<div class="toolbar no-print"><input type="search" id="radar-q" placeholder="Search brands" aria-label="Search brands" value="' + esc(ui.radar.q) + '">' +
      '<select id="radar-cat" aria-label="Category"><option value="">All categories</option>' + cats.map(function (c) { return '<option value="' + c + '"' + (ui.radar.cat === c ? " selected" : "") + ">" + esc(D.categoryLabel(c)) + "</option>"; }).join("") + "</select>" +
      '<select id="radar-pri" aria-label="Priority"><option value="">All priorities</option>' + ["Hot", "Warm", "Cold"].map(function (c) { return '<option value="' + c + '"' + (ui.radar.pri === c ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></div>" +
      '<div id="radar-list"></div><input type="file" id="file-brands" accept=".csv,text/csv" hidden>';
  }
  function renderRadarList() {
    var t = today(), q = D.lc(ui.radar.q);
    var items = S.brands.filter(function (b) { return b.stage === "lead" || b.stage === "pitched"; }).map(function (b) { return { b: b, p: D.leadPriority(b, S.creators, t) }; })
      .filter(function (x) {
        if (ui.radar.cat && x.b.category !== ui.radar.cat) return false;
        if (ui.radar.pri && x.p.label !== ui.radar.pri) return false;
        if (q && (D.lc(x.b.name) + " " + D.lc(x.b.city) + " " + D.lc(x.b.category)).indexOf(q) < 0) return false;
        return true;
      }).sort(function (a, b) { return b.p.priority - a.p.priority; });
    var el = $("#radar-list"); if (!el) return;
    if (!items.length) {
      el.innerHTML = S.brands.length ? '<div class="empty"><h3>No brands match these filters</h3></div>' :
        '<div class="empty"><h3>No brands yet</h3><p>Add a brand you want to win, tick the signals you have noticed, and CityXO Desk ranks it against your creators.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + '<button class="btn" data-act="brand-new">Add a brand</button></div></div>';
      return;
    }
    el.innerHTML = items.map(function (x) {
      var b = x.b, p = x.p;
      var stale = p.signal.ageDays > 60 ? '<span class="badge b-warm" title="Signals were noted a while ago">Signals ' + p.signal.ageDays + " days old</span> " : "";
      return '<article class="lead"><div><div class="title">' + avatar(b, "logo", "sm") + '<b><a href="#/brand/' + esc(b.id) + '">' + esc(b.name) + "</a></b>" + sampleBadge(b) + ' <span class="chip plain">' + esc(D.categoryLabel(b.category)) + "</span>" + (b.city ? '<span class="muted small">' + esc(b.city) + "</span>" : "") +
        (b.stage === "pitched" ? ' <span class="badge b-muted">Already pitched</span>' : "") + "</div>" +
        '<div>' + (p.signal.reasons.length ? p.signal.reasons.map(function (r) { return '<span class="chip">' + esc(r) + "</span>"; }).join("") : '<span class="muted small">No signals ticked yet. Edit the brand to add what you have noticed.</span>') + "</div>" +
        '<div class="small muted" style="margin-top:6px">' + stale + (p.matches.length ? "Best fit: " + p.matches.map(function (m) { return esc(m.creator.name) + " (" + m.score + ")"; }).join(", ") : "No creator fits yet. Add creators or adjust the category.") + "</div>" +
        '<div class="actions no-print"><button class="btn sm primary" data-act="outreach" data-id="' + esc(b.id) + '">Draft outreach</button><a class="btn sm" href="#/pitch?b=' + esc(b.id) + '" data-act="to-pitch" data-id="' + esc(b.id) + '">Build pitch</a>' +
        '<button class="btn sm" data-act="brand-edit" data-id="' + esc(b.id) + '">Edit</button><button class="btn sm danger ghost" data-act="brand-del" data-id="' + esc(b.id) + '">Delete</button></div></div>' +
        '<div class="prio">' + priBadge(p) + '<div class="score" style="margin-top:6px">' + p.priority + '</div><div class="tiny muted">priority</div></div></article>';
    }).join("");
  }

  function brandForm(b) {
    b = b || { category: "cafe", budgetBand: "25k-1L", signals: {}, contact: {}, signalDate: today(), city: S.agency.city || "", languages: ["hindi"] };
    var cats = catList(b.category);
    var bands = Object.keys(D.BUDGET_BANDS);
    function sf(id, name, label, b, key, ph) { return '<div class="field"><label class="f" for="' + id + '">' + label + '</label><input type="text" id="' + id + '" name="' + name + '" value="' + esc((b.social || {})[key] || "") + '"' + (ph ? ' placeholder="' + ph + '"' : "") + '></div>'; }
    return '<h2>' + (b.id ? "Edit brand" : "Add brand") + '</h2><form id="brand-form" data-id="' + esc(b.id || "") + '" novalidate><div id="form-errs"></div>' +
      '<div class="fgrid">' + imgField("logo", b) + '<div class="field"><label class="f" for="bf-name">Brand name *</label><input type="text" id="bf-name" name="name" value="' + esc(b.name) + '" required></div>' +
      '<div class="field"><label class="f" for="bf-handle">Instagram handle</label><input type="text" id="bf-handle" name="handle" value="' + esc(b.handle) + '" placeholder="brandname"></div>' +
      sf("bf-yt", "s_youtube", "YouTube (link or channel)", b, "youtube", "youtube.com/@brand") + sf("bf-fb", "s_facebook", "Facebook page (link or name)", b, "facebook", "") + sf("bf-li", "s_linkedin", "LinkedIn company page (link or name)", b, "linkedin", "linkedin.com/company/brand") + sf("bf-x", "s_x", "X / Twitter (link or username)", b, "x", "") + sf("bf-web", "s_website", "Website", b, "website", "https://") +
      '<div class="field"><label class="f" for="bf-cat">Category</label><select id="bf-cat" name="category">' + cats.map(function (c) { return '<option value="' + c + '"' + (b.category === c ? " selected" : "") + ">" + esc(D.categoryLabel(c)) + '</option>'; }).join("") + '</select><div id="bf-cat-note" class="small muted" style="margin-top:6px">' + esc(D.CATEGORY_NOTES[b.category] || "") + "</div></div>" +
      '<div class="field"><label class="f" for="bf-city">City</label><input type="text" id="bf-city" name="city" value="' + esc(b.city) + '"></div>' +
      '<div class="field"><label class="f" for="bf-band">Likely budget (per campaign, INR)</label><select id="bf-band" name="budgetBand">' + bands.map(function (c) { return '<option value="' + c + '"' + (b.budgetBand === c ? " selected" : "") + ">" + (c === "unknown" ? "Not sure" : c.replace("<", "Under ").replace("L", " lakh").replace("k", "k")) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label class="f" for="bf-lang">Languages</label><input type="text" id="bf-lang" name="languages" value="' + esc((b.languages || []).join(", ")) + '" placeholder="hindi, english"></div>' +
      '<div class="field"><label class="f" for="bf-comp">Competitor brands (comma separated)</label><input type="text" id="bf-comp" name="competitors" value="' + esc((b.competitors || []).join(", ")) + '" placeholder="used to flag creators who promoted them"></div>' +
      '<div class="field"><label class="f" for="bf-trig">Why now (what just happened)</label><input type="text" id="bf-trig" name="trigger" value="' + esc(b.trigger) + '" placeholder="the new outlet opening next month"></div><div class="field"><label class="f" for="bf-cp">Contact WhatsApp or phone</label><input type="text" id="bf-cp" name="contactPhone" value="' + esc(b.contact.phone) + '" inputmode="tel"></div>' +
      '<div class="field"><label class="f" for="bf-cr">Contact role</label><input type="text" id="bf-cr" name="contactRole" value="' + esc((D.primaryContact(b) || {}).role) + '" placeholder="Owner, GM, marketing head"></div>' +
      '<div class="field"><label class="f" for="bf-cn">Contact name</label><input type="text" id="bf-cn" name="contactName" value="' + esc(b.contact.name) + '"></div>' +
      '<div class="field"><label class="f" for="bf-ce">Contact email</label><input type="email" id="bf-ce" name="contactEmail" value="' + esc(b.contact.email) + '"></div></div>' +
      '<div class="field"><label class="f">Signals you have noticed</label><div class="checks">' + D.SIGNALS.map(function (s) {
        return '<label class="check"><input type="checkbox" name="sig_' + s.key + '"' + (b.signals[s.key] ? " checked" : "") + "> " + esc(s.label) + "</label>";
      }).join("") + '</div></div><div class="field"><label class="f" for="bf-sd">When did you notice these?</label><input type="date" id="bf-sd" name="signalDate" value="' + esc(b.signalDate || today()) + '"><div class="hint">Older signals count for less in the priority score.</div></div>' +
      '<div class="field"><label class="f" for="bf-notes">Notes</label><textarea id="bf-notes" name="notes">' + esc(b.notes) + '</textarea></div>' +
      '<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save brand</button></div></form>';
  }
  function showErrs(errs) {
    var el = $("#form-errs"); if (!el) return;
    el.innerHTML = errs.length ? '<ul class="err-list" role="alert">' + errs.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>" : "";
    if (errs.length) el.scrollIntoView({ block: "nearest" });
  }
  function submitBrand(form) {
    var f = new FormData(form), id = form.getAttribute("data-id");
    var b = id ? byId(S.brands, id) : null;
    var obj = {
      name: String(f.get("name") || "").trim(), handle: String(f.get("handle") || "").replace(/^@/, "").trim(), category: f.get("category"), city: String(f.get("city") || "").trim(),
      budgetBand: f.get("budgetBand"), languages: D.splitList(f.get("languages")), contact: { name: String(f.get("contactName") || "").trim(), email: String(f.get("contactEmail") || "").trim(), phone: String(f.get("contactPhone") || "").trim() }, trigger: String(f.get("trigger") || "").trim(),
      signalDate: f.get("signalDate") || today(), notes: f.get("notes") || "", competitors: D.splitList(f.get("competitors")), logo: safeImg(String(f.get("logo") || "")), signals: {},
      social: { youtube: String(f.get("s_youtube") || "").trim(), facebook: String(f.get("s_facebook") || "").trim(), linkedin: String(f.get("s_linkedin") || "").trim(), x: String(f.get("s_x") || "").trim(), website: String(f.get("s_website") || "").trim() }
    };
    D.SIGNALS.forEach(function (s) { obj.signals[s.key] = f.get("sig_" + s.key) === "on"; });
    var errs = D.validateBrand(obj); if (errs.length) return showErrs(errs);
    var target = b;
    if (b) Object.assign(b, obj);
    else { target = Object.assign({ id: D.uid("br"), stage: "lead", lastTouch: "", nextFollowUp: "", history: [], touches: [], onboarding: {}, brief: {}, contacts: [], doNotContact: false, createdAt: today() }, obj); S.brands.push(target); }
    if (obj.contact.name || obj.contact.email || obj.contact.phone) {
      target.contacts = target.contacts || []; var pcx = D.primaryContact(target);
      if (pcx && pcx.id) { pcx.role = String(f.get("contactRole") || "").trim(); pcx.name = obj.contact.name; pcx.email = obj.contact.email; pcx.phone = obj.contact.phone; }
      else target.contacts.unshift({ id: D.uid("ct"), name: obj.contact.name, role: String(f.get("contactRole") || "").trim(), phone: obj.contact.phone, email: obj.contact.email, handle: "", source: "", primary: true, optOut: false });
      D.syncPrimary(target);
    }
    save(); closeModal(); render(); toast("Brand saved");
  }

  function outreachModal(b, tone) {
    tone = tone || "english";
    var text = D.outreachLine(b, S.agency, { tone: tone });
    openModal('<h2>Outreach for ' + esc(b.name) + '</h2><div class="row" style="margin-bottom:10px"><label class="check"><input type="radio" name="tone" value="english"' + (tone === "english" ? " checked" : "") + '> English</label><label class="check"><input type="radio" name="tone" value="hinglish"' + (tone === "hinglish" ? " checked" : "") + '> Hinglish</label></div>' +
      '<pre class="copy" id="out-text"></pre><p class="hint">Edit before sending: add a detail only you would know. Personal messages get replies.</p>' +
      '<div class="foot"><button class="btn" data-act="close">Close</button><button class="btn" id="out-copy">Copy</button><button class="btn primary" id="out-sent">Copy and mark as pitched</button></div>');
    $("#out-text").textContent = text;
    $$('input[name=tone]').forEach(function (r) { r.onchange = function () { outreachModal(b, r.value); }; });
    $("#out-copy").onclick = function () { copyText(text, "Message copied"); };
    $("#out-sent").onclick = function () { copyText(text, "Copied. Brand moved to Pitched. Next follow-up in 3 days."); markPitched(b, "Outreach sent."); closeModal(); render(); };
  }
  function markPitched(b, note) {
    if (b.stage === "lead" && !(b.touches || []).length) { D.applyTouch(b, "instagram", note || "", today()); save(); return; }
    b.stage = b.stage === "lead" ? "pitched" : b.stage; b.lastTouch = today(); b.nextFollowUp = D.addDays(today(), 4);
    b.history.push(D.stageHistoryEntry("pitched", note || "", today())); save();
  }

  /* ---------------------------------------------------------------- pipeline */
  function viewPipeline() {
    var st = D.pipelineStats(S.brands), t = today();
    var h = '<div class="page-head"><div><h1>Pipeline</h1><p>Every brand you are working, by stage. Moving a brand to Pitched sets a follow-up date four days out.</p></div><div class="row no-print"><button class="btn primary" data-act="brand-new">Add brand</button></div></div>';
    h += '<div class="row" style="margin-bottom:14px"><span class="badge b-muted">Pitched: ' + st.pitched + '</span><span class="badge b-muted">Reply rate: ' + (st.replyRate == null ? "-" : Math.round(st.replyRate * 100) + "%") + '</span><span class="badge b-muted">Win rate: ' + (st.winRate == null ? "-" : Math.round(st.winRate * 100) + "%") + "</span></div>";
    if (!S.brands.length) return h + '<div class="empty"><h3>No brands in the pipeline</h3><p>Add a brand to start tracking outreach.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + "</div></div>";
    h += '<div class="kanban">' + D.STAGES.map(function (s) {
      var items = S.brands.filter(function (b) { return b.stage === s; });
      return '<section class="col" aria-label="' + D.STAGE_LABEL[s] + '"><h3>' + D.STAGE_LABEL[s] + "<span>" + items.length + "</span></h3>" + items.map(function (b) {
        var dueNow = b.nextFollowUp && b.nextFollowUp <= t && s !== "won" && s !== "lost";
        return '<div class="kcard"><b>' + avatar(b, "logo", "sm") + '<a href="#/brand/' + esc(b.id) + '">' + esc(b.name) + "</a>" + sampleBadge(b) + '</b><div class="muted small">' + esc(D.categoryLabel(b.category)) + (b.city ? " · " + esc(b.city) : "") + "</div>" + socialBtns(b, true, "brand") +
          (b.lastTouch ? '<div class="small muted">Last touch ' + relDay(b.lastTouch) + "</div>" : "") +
          (b.nextFollowUp && s !== "won" && s !== "lost" ? '<div class="small ' + (dueNow ? "due" : "muted") + '">Follow up ' + relDay(b.nextFollowUp) + "</div>" : "") +
          '<select aria-label="Move ' + esc(b.name) + ' to stage" data-change="stage" data-id="' + esc(b.id) + '">' + D.STAGES.map(function (x) { return '<option value="' + x + '"' + (x === s ? " selected" : "") + ">" + D.STAGE_LABEL[x] + "</option>"; }).join("") + "</select>" +
          '<div class="actions no-print"><button class="btn sm" data-act="log" data-id="' + esc(b.id) + '">Log</button>' + (dueNow ? '<button class="btn sm primary" data-act="followup" data-id="' + esc(b.id) + '">Follow up</button>' : "") +
          (s === "won" ? '<button class="btn sm primary" data-act="campaign-from" data-id="' + esc(b.id) + '">Add campaign</button>' : "") + "</div></div>";
      }).join("") + "</section>";
    }).join("") + "</div>";
    return h;
  }
  function moveStage(b, stage) {
    var prev = b.stage; if (prev === stage) return;
    b.stage = stage;
    if (stage === "pitched") { b.lastTouch = today(); if (!b.nextFollowUp || b.nextFollowUp < today()) b.nextFollowUp = D.addDays(today(), 4); }
    if (stage === "won" || stage === "lost") b.nextFollowUp = "";
    if (stage === "replied" || stage === "negotiating") { b.lastTouch = today(); b.nextFollowUp = D.addDays(today(), 3); }
    b.history.push(D.stageHistoryEntry(stage, "Moved from " + D.STAGE_LABEL[prev] + " to " + D.STAGE_LABEL[stage] + ".", today()));
    save(); render();
    if (stage === "won") toast("Won. Add the campaign when it runs to build a case study.");
  }
  function logModal(b) {
    openModal('<h2>Log for ' + esc(b.name) + '</h2><form id="log-form" data-id="' + esc(b.id) + '"><div class="field"><label class="f" for="lg-note">What happened?</label><textarea id="lg-note" name="note" placeholder="Called Rohit, asked for a plan for 3 Reels"></textarea></div>' +
      '<div class="field"><label class="f" for="lg-next">Next follow-up date</label><input type="date" id="lg-next" name="next" value="' + esc(b.nextFollowUp || "") + '"></div>' +
      (b.history.length ? '<h3>History</h3><div class="small">' + b.history.slice().reverse().slice(0, 8).map(function (e) { return '<div style="padding:4px 0;border-bottom:1px solid var(--line)"><b>' + fmtDate(e.date) + "</b> · " + esc(e.note || e.type) + "</div>"; }).join("") + "</div>" : "") +
      '<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>');
  }
  function followUpModal(b) {
    var cst = D.cadenceState(b, today());
    if ((b.touches || []).length && !cst.done) return touchModal(b, cst.key);
    var days = b.lastTouch ? D.daysBetween(b.lastTouch, today()) : 0;
    var text = D.followUpLine(b, days);
    openModal('<h2>Follow up with ' + esc(b.name) + '</h2><pre class="copy" id="fu-text"></pre><div class="foot"><button class="btn" data-act="close">Close</button><button class="btn primary" id="fu-copy">Copy and push follow-up by 3 days</button></div>');
    $("#fu-text").textContent = text;
    $("#fu-copy").onclick = function () { copyText(text, "Copied. Next follow-up in 3 days."); b.lastTouch = today(); b.nextFollowUp = D.addDays(today(), 3); b.history.push(D.stageHistoryEntry("followup", "Follow-up sent.", today())); save(); closeModal(); render(); };
  }

  /* ---------------------------------------------------------------- pitch match */
  function viewPitch(r) {
    var qb = r && r.query && r.query.get("b");
    if (qb && byId(S.brands, qb) && ui.pitch.brandId !== qb) { ui.pitch.brandId = qb; ui.pitch.band = ""; ui.pitch.picks = null; }
    if (ui.pitch.fee == null) ui.pitch.fee = S.agency.feePct == null ? 15 : S.agency.feePct;
    var h = '<div class="page-head"><div><h1>Pitch Match</h1><p>Pick a brand and CityXO Desk ranks your creators for it, adds up the cost and expected views, and writes the pitch.</p></div></div>';
    if (!S.brands.length || !S.creators.length) {
      return h + '<div class="empty"><h3>You need at least one brand and one creator</h3><p>Brands: ' + S.brands.length + " · Creators: " + S.creators.length + '</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + '<a class="btn" href="#/radar">Add brand</a><a class="btn" href="#/creators">Add creator</a></div></div>';
    }
    var cur = byId(S.brands, ui.pitch.brandId);
    h += '<div class="card no-print" style="margin-bottom:16px"><div class="fgrid three"><div class="field" style="margin:0"><label class="f" for="pt-brand">Brand</label><select id="pt-brand" data-change="pitch-brand"><option value="">Choose a brand</option>' +
      S.brands.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === ui.pitch.brandId ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field" style="margin:0"><label class="f" for="pt-band">Budget band</label><select id="pt-band" data-change="pitch-band">' + Object.keys(D.BUDGET_BANDS).map(function (c) {
        var sel = (ui.pitch.band || (cur && cur.budgetBand) || "unknown") === c; return '<option value="' + c + '"' + (sel ? " selected" : "") + ">" + (c === "unknown" ? "Not sure" : c) + "</option>";
      }).join("") + '</select></div><div class="field" style="margin:0"><label class="f" for="pt-fee">Agency fee on top (%)</label><input type="number" id="pt-fee" min="0" max="100" step="1" value="' + esc(ui.pitch.fee) + '" data-pitch="1"></div></div></div>';
    if (!cur) return h + '<div class="empty"><h3>Choose a brand to see matches</h3></div>';
    var brand = Object.assign({}, cur, { budgetBand: ui.pitch.band || cur.budgetBand });
    var pf = ui.pitch.f, mo = { n: 8, sameCityOnly: pf.sameCity, requireStats: pf.requireStats, vettedOnly: pf.vettedOnly, hideFlagged: pf.hideFlagged, onboardedOnly: pf.onboardedOnly, tag: pf.tag, minFollowers: D.num(pf.minFollowers, 0) };
    var matches = D.matchCreators(brand, S.creators, mo);
    function pchk(k, label) { return '<label class="check"><input type="checkbox" data-change="pitch-filter" data-k="' + k + '"' + (pf[k] ? " checked" : "") + "> " + label + "</label>"; }
    var tags = distinct(function (c) { return D.splitList(c.tags); });
    h += '<div class="card no-print" style="margin-bottom:16px"><h2>Narrow the shortlist</h2><div class="checks">' + pchk("sameCity", "Same city as the brand only") + pchk("onboardedOnly", "Onboarded creators only") + pchk("requireStats", "Only creators with stats") + pchk("vettedOnly", "Only vetted (proceed)") + pchk("hideFlagged", "Hide creators with warnings") + "</div>" +
      '<div class="fgrid" style="margin-top:10px"><div class="field" style="margin:0"><label class="f" for="pf-tag">Tag</label><select id="pf-tag" data-change="pitch-filter" data-k="tag">' + optList(tags, pf.tag, "Any tag") + '</select></div><div class="field" style="margin:0"><label class="f" for="pf-min">Minimum followers</label><input type="number" id="pf-min" min="0" data-change="pitch-filter" data-k="minFollowers" value="' + esc(pf.minFollowers) + '"></div></div>' +
      '<details style="margin-top:12px"><summary class="small" style="cursor:pointer">How the match score works</summary><p class="small muted" style="margin-top:8px">Built from what agencies and creator platforms say matters most: topical fit with the brand, same city and language, engagement judged against account size (not raw follower count), brand history (past partners, competitor conflicts), vetting status, availability and budget fit. Creators under 18 and creators marked "drop" are never matched. A creator with no stats is capped at 55 and marked low confidence. Scores are a ranking aid, so confirm with the creator\'s real insights before you pitch.</p></details></div>';
    if (!ui.pitch.picks) { ui.pitch.picks = {}; matches.slice(0, 3).forEach(function (m) { ui.pitch.picks[m.creator.id] = { on: true, reels: 1, stories: 0 }; }); }
    if (!matches.length) return h + '<div class="empty"><h3>No creator fits ' + esc(cur.name) + ' with these filters</h3><p>Loosen a filter above, or add creators with niches such as ' + esc((D.CATEGORY_NICHES[cur.category] || []).join(", ") || "the brand's category") + ".</p></div>";
    h += '<div class="split"><div class="card"><h2>Matched creators</h2>' + matches.map(function (m) {
      var c = m.creator, pk = ui.pitch.picks[c.id] || { on: false, reels: 1, stories: 0 };
      return '<div class="pickrow"><input type="checkbox" data-pitch="1" data-pick="' + esc(c.id) + '" aria-label="Include ' + esc(c.name) + '"' + (pk.on ? " checked" : "") + '><div>' + avatar(c, "photo", "sm") + '<b>' + esc(c.name) + '</b> <span class="score-pill">' + m.score + '</span> <span class="badge ' + (m.confidence === "high" ? "b-ok" : m.confidence === "medium" ? "b-warm" : "b-muted") + '" title="How complete the data behind this score is">' + m.confidence + ' confidence</span><div class="small muted">' + D.fmtCompact(c.followers) + " followers · " + D.fmtCompact(c.avgViews) + " avg views · " + D.fmtINR(c.rateReel) + "/Reel" + "</div></div>" +
        '<label class="mini small">Reels <input type="number" min="0" max="20" data-pitch="1" data-reels="' + esc(c.id) + '" value="' + pk.reels + '"></label><label class="mini small">Stories <input type="number" min="0" max="50" data-pitch="1" data-stories="' + esc(c.id) + '" value="' + pk.stories + '"></label>' +
        '<div class="why">' + esc(m.reasons.join(" · ") || "Low fit") + "</div>" + (m.flags.length ? '<div class="flags">' + m.flags.map(function (f) { return '<span class="flag">' + esc(f) + "</span>"; }).join("") + "</div>" : "") + "</div>";
    }).join("") + '<div class="field" style="margin-top:14px"><label class="f" for="pt-goal">Campaign goal (shown in the pitch)</label><input type="text" id="pt-goal" data-pitch="1" value="' + esc(ui.pitch.goal) + '" placeholder="Drive walk-ins to the new outlet"></div></div>' +
      '<div class="card"><h2>Your pitch</h2><div id="pitch-preview"></div></div></div>';
    return h;
  }
  function readPitchInputs() {
    var p = ui.pitch; if (!p.picks) p.picks = {};
    $$("[data-pick]").forEach(function (el) { var id = el.getAttribute("data-pick"); p.picks[id] = p.picks[id] || { on: false, reels: 1, stories: 0 }; p.picks[id].on = el.checked; });
    $$("[data-reels]").forEach(function (el) { var id = el.getAttribute("data-reels"); p.picks[id] = p.picks[id] || { on: false, reels: 1, stories: 0 }; p.picks[id].reels = Math.max(0, Math.min(20, parseInt(el.value, 10) || 0)); });
    $$("[data-stories]").forEach(function (el) { var id = el.getAttribute("data-stories"); p.picks[id] = p.picks[id] || { on: false, reels: 1, stories: 0 }; p.picks[id].stories = Math.max(0, Math.min(50, parseInt(el.value, 10) || 0)); });
    var fee = $("#pt-fee"); if (fee) p.fee = Math.max(0, Math.min(100, D.num(fee.value, 0)));
    var goal = $("#pt-goal"); if (goal) p.goal = goal.value;
  }
  var lastPitch = null;
  function updatePitchPreview() {
    var el = $("#pitch-preview"); if (!el) return;
    var brand = byId(S.brands, ui.pitch.brandId); if (!brand) return;
    var picks = Object.keys(ui.pitch.picks || {}).filter(function (id) { return ui.pitch.picks[id].on && byId(S.creators, id); }).map(function (id) {
      var pk = ui.pitch.picks[id]; return { creator: byId(S.creators, id), reels: pk.reels, stories: pk.stories };
    }).filter(function (x) { return x.reels > 0 || x.stories > 0; });
    if (!picks.length) { lastPitch = null; el.innerHTML = '<div class="empty" style="padding:20px">Tick at least one creator with one or more deliverables.</div>'; return; }
    var p = D.buildPitch(brand, picks, S.agency, { feePct: ui.pitch.fee, goal: ui.pitch.goal });
    lastPitch = p;
    var gaps = picks.filter(function (x) { return !(D.num(x.creator.rateReel) > 0) || !(D.num(x.creator.followers) > 0); }).map(function (x) { return x.creator.name; });
    el.innerHTML = (gaps.length ? '<div class="callout warn" role="alert"><b>Add missing numbers before sending:</b> ' + esc(gaps.join(", ")) + ' has no rate or stats yet, so the total and views are understated.</div>' : "") + '<div class="tiles"><div class="tile"><div class="n">' + D.fmtINR(p.total) + '</div><div class="l">Total</div></div><div class="tile"><div class="n">' + D.fmtCompact(p.totalViews) + '</div><div class="l">Expected views</div></div><div class="tile"><div class="n">' + (p.cpm == null ? "-" : D.fmtINR(p.cpm)) + '</div><div class="l">Per 1,000 views</div></div></div>' +
      '<pre class="copy" id="pitch-text"></pre><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="pitch-copy">Copy pitch</button><button class="btn" data-act="print">Print / Save as PDF</button><button class="btn" data-act="pitch-sent">Mark brand as pitched</button></div>';
    $("#pitch-text").textContent = p.text;
  }

  /* ---------------------------------------------------------------- creators */

  /* quick entry for creators who still have no follower / views / engagement numbers */
  function viewStatsFill() {
    var all = S.creators.filter(function (c) { return !c.minor; });
    var need = all.filter(function (c) { return !D.hasStats(c); });
    var shown = need.slice(0, 25);
    var h = '<div class="page-head"><div><h1>Fill missing stats</h1><p>' + (all.length - need.length) + " of " + all.length + ' creators have stats. Open each Instagram profile, copy the followers, average reel views and average likes + comments, and type them in. Proposals, rate checks and matching depend on these numbers. Minors are left out on purpose.</p></div><div class="row no-print"><a class="btn" href="#/creators">Back to creators</a></div></div>';
    if (!need.length) return h + '<div class="empty"><h3>All creators have stats</h3><p>Nothing left to fill in.</p></div>';
    function fld(c, k, label, val) { return '<div class="field"><label class="f" for="sf-' + esc(c.id) + "-" + k + '">' + label + '</label><input type="number" min="0" id="sf-' + esc(c.id) + "-" + k + '" name="sf:' + esc(c.id) + ":" + k + '" value="' + esc(val || "") + '" inputmode="numeric"></div>'; }
    h += '<form id="sf-form" class="stack">' + shown.map(function (c) {
      return '<div class="card"><div class="who">' + avatar(c, "photo", "sm") + "<b>" + esc(c.name) + "</b> <span class='muted small'>" + esc([c.city, c.handle ? "@" + c.handle : ""].filter(Boolean).join(" · ")) + "</span> " + (c.handle ? extLink(D.socialUrl("instagram", c.handle), "Open Instagram") : "") + "</div>" +
        '<div class="fgrid four">' + fld(c, "followers", "Followers", c.followers) + fld(c, "avgViews", "Avg reel views", c.avgViews) + fld(c, "avgEngagements", "Avg likes + comments", c.avgEngagements) + fld(c, "rateReel", "Reel rate (INR, optional)", c.rateReel) + "</div></div>";
    }).join("") + '<div class="row"><button class="btn primary" type="submit">Save these</button><span class="muted small">' + (need.length > shown.length ? "Showing " + shown.length + " of " + need.length + " still to do. Save, and the next ones appear." : need.length + " left.") + " Rows you leave blank stay as they are.</span></div></form>";
    return h;
  }
  function viewCreators() {
    var link = location.origin && location.origin !== "null" && S.keys ? location.origin + location.pathname + "#/join?k=" + V.pubToParam(S.keys.pub) + (S.agency.name ? "&a=" + encodeURIComponent(S.agency.name) : "") : "";
    return '<div class="page-head"><div><h1>Creators</h1><p>Your roster. Send the join link to a creator, they fill the form and send back a code, and you paste it here. No accounts, no server.</p></div>' +
      '<div class="row no-print"><a class="btn" href="#/statsfill">Fill missing stats (' + S.creators.filter(function (c) { return !c.minor && !D.hasStats(c); }).length + ')</a><button class="btn" data-act="import-cityxo">Import CITY XO export</button><button class="btn" data-act="import-creators">Import CSV</button><button class="btn" data-act="export-creators">Export CSV</button><button class="btn primary" data-act="creator-new">Add creator</button></div></div>' +
      '<div class="card no-print" style="margin-bottom:16px"><h2>Onboard a creator</h2><div class="split"><div><label class="f">1. Send this link</label>' + (link ? '<div class="row"><input type="text" readonly value="' + esc(link) + '" id="join-link" aria-label="Join link"><button class="btn" data-act="copy-join">Copy</button></div>' : '<p class="small muted">Open CityXO Desk from its web address (GitHub Pages) to get a shareable join link.</p>') +
      '<div class="hint">The creator fills a form on their phone and gets an encrypted code that only your workspace can open.</div></div><div><label class="f" for="join-code">2. Paste the code they send back</label><div class="row"><input type="text" id="join-code" placeholder="DD1...."><button class="btn primary" data-act="import-code">Add to roster</button></div></div></div></div>' +
      crToolbar() +
      '<div id="creator-list"></div><input type="file" id="file-creators" accept=".csv,text/csv" hidden><input type="file" id="file-cityxo" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" hidden>';
  }
  var QUALITY = { nostats: "No stats", norate: "No rate", minor: "Minors", dup: "Possible duplicates", bademail: "Bad email", noniche: "No niche", unvetted: "Not vetted" };
  function distinct(fn) { var seen = {}, out = []; S.creators.forEach(function (c) { fn(c).forEach(function (v) { var k = D.lc(v); if (k && !seen[k]) { seen[k] = true; out.push(v); } }); }); return out.sort(); }
  function optList(vals, cur, label) { return '<option value="">' + label + "</option>" + vals.map(function (v) { return '<option value="' + esc(v) + '"' + (D.lc(cur) === D.lc(v) ? " selected" : "") + ">" + esc(v) + "</option>"; }).join(""); }
  function crToolbar() {
    var u = ui.creators;
    var sorts = { newest: "Newest first", name: "Name A-Z", followers: "Most followers", complete: "Most complete data", stale: "Longest since contact" };
    return '<div class="toolbar no-print"><input type="search" id="cr-q" placeholder="Search name, handle, city, tag" aria-label="Search creators" value="' + esc(u.q) + '">' +
      '<select id="cr-status" data-change="cr-f" data-k="status" aria-label="Status"><option value="">All statuses</option><option value="onboarded"' + (u.status === "onboarded" ? " selected" : "") + '>Onboarded</option><option value="invited"' + (u.status === "invited" ? " selected" : "") + '>Invited</option></select>' +
      '<select data-change="cr-f" data-k="city" aria-label="City">' + optList(distinct(function (c) { return c.city ? [c.city] : []; }), u.city, "All cities") + "</select>" +
      '<select data-change="cr-f" data-k="niche" aria-label="Niche">' + optList(distinct(function (c) { return D.splitList(c.niche); }), u.niche, "All niches") + "</select>" +
      '<select data-change="cr-f" data-k="tag" aria-label="Tag">' + optList(distinct(function (c) { return D.splitList(c.tags); }), u.tag, "All tags") + "</select>" +
      '<select data-change="cr-f" data-k="vet" aria-label="Vetting"><option value="">Any vetting</option>' + ["proceed", "conditional", "drop"].map(function (v) { return '<option value="' + v + '"' + (u.vet === v ? " selected" : "") + ">" + titleCase(v) + "</option>"; }).join("") + "</select>" +
      '<select data-change="cr-f" data-k="sort" aria-label="Sort">' + Object.keys(sorts).map(function (k) { return '<option value="' + k + '"' + (u.sort === k ? " selected" : "") + ">" + sorts[k] + "</option>"; }).join("") + "</select></div>";
  }
  function crFiltered() {
    var u = ui.creators, q = D.lc(u.q);
    var items = S.creators.filter(function (c) {
      if (u.status && c.status !== u.status) return false;
      if (u.city && D.lc(c.city) !== D.lc(u.city)) return false;
      if (u.niche && D.splitList(c.niche).indexOf(D.lc(u.niche)) < 0) return false;
      if (u.tag && D.splitList(c.tags).indexOf(D.lc(u.tag)) < 0) return false;
      if (u.vet && c.vet !== u.vet) return false;
      if (u.quality) {
        if (u.quality === "unvetted") { if (c.vet) return false; }
        else if (D.creatorIssues(c, S.creators).indexOf(u.quality) < 0) return false;
      }
      return !q || (D.lc(c.name) + " " + D.lc(c.handle) + " " + D.splitList(c.niche).join(" ") + " " + D.lc(c.city) + " " + D.splitList(c.tags).join(" ")).indexOf(q) >= 0;
    });
    var sorters = {
      newest: function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); },
      name: function (a, b) { return D.lc(a.name).localeCompare(D.lc(b.name)); },
      followers: function (a, b) { return D.num(b.followers) - D.num(a.followers); },
      complete: function (a, b) { return D.completeness(b) - D.completeness(a); },
      stale: function (a, b) { return String(a.lastContact || "").localeCompare(String(b.lastContact || "")); }
    };
    return items.slice().sort(sorters[u.sort] || sorters.newest);
  }
  var PAGE = 50;
  function inl(c, field, label) { var v = D.num(c[field]); return '<input class="inl" type="number" min="0" inputmode="numeric" data-change="inline" data-id="' + esc(c.id) + '" data-field="' + field + '" value="' + (v > 0 ? v : "") + '" placeholder="-" aria-label="' + label + " for " + esc(c.name) + '">'; }
  function renderCreatorList() {
    var el = $("#creator-list"); if (!el) return;
    var u = ui.creators;
    if (!S.creators.length) { el.innerHTML = '<div class="empty"><h3>No creators yet</h3><p>Add a creator, import a CSV, or send them the join link.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + '<button class="btn" data-act="creator-new">Add creator</button></div></div>'; return; }
    // data health chips (counts over the whole roster)
    var counts = {}; Object.keys(QUALITY).forEach(function (k) { counts[k] = 0; });
    S.creators.forEach(function (c) { D.creatorIssues(c, S.creators).forEach(function (k) { counts[k]++; }); if (!c.vet) counts.unvetted++; });
    var chips = '<div class="chips no-print" role="group" aria-label="Data health">' + '<button class="chip btn-chip' + (!u.quality ? " on" : "") + '" data-act="cr-quality" data-q="">All ' + S.creators.length + "</button>" +
      Object.keys(QUALITY).filter(function (k) { return counts[k] > 0; }).map(function (k) { return '<button class="chip btn-chip' + (u.quality === k ? " on" : "") + '" data-act="cr-quality" data-q="' + k + '">' + QUALITY[k] + " " + counts[k] + "</button>"; }).join("") +
      (counts.dup ? '<button class="btn sm" data-act="dedupe">Review duplicates</button>' : "") + "</div>";
    var items = crFiltered(), total = items.length, pages = Math.max(1, Math.ceil(total / PAGE));
    if (u.page > pages) u.page = pages; if (u.page < 1) u.page = 1;
    var shown = items.slice((u.page - 1) * PAGE, u.page * PAGE);
    var selIds = Object.keys(u.sel).filter(function (id) { return u.sel[id] && byId(S.creators, id); }), nsel = selIds.length;
    var allSel = total > 0 && items.every(function (c) { return u.sel[c.id]; });
    var bulk = nsel ? '<div class="bulk no-print" role="region" aria-label="Bulk actions"><b>' + nsel + ' selected</b>' +
      '<select data-change="bk-status" aria-label="Set status"><option value="">Set status</option><option value="onboarded">Onboarded</option><option value="invited">Invited</option></select>' +
      '<select data-change="bk-vet" aria-label="Set vetting"><option value="">Set vetting</option><option value="proceed">Proceed</option><option value="conditional">Conditional</option><option value="drop">Drop</option><option value="clear">Clear</option></select>' +
      '<select data-change="bk-av" aria-label="Set availability"><option value="">Set availability</option><option value="available">Available</option><option value="busy">Busy</option><option value="clear">Clear</option></select>' +
      '<input type="text" id="bk-tag" placeholder="tag name" aria-label="Tag name" style="width:120px"><button class="btn sm" data-act="bk-addtag">Add tag</button><button class="btn sm" data-act="bk-rmtag">Remove tag</button>' +
      '<button class="btn sm" data-act="bk-contact">Mark contacted today</button><button class="btn sm" data-act="bk-export">Export selected</button><button class="btn sm danger" data-act="bk-del">Delete</button><button class="btn sm" data-act="bk-clear">Clear</button></div>' : "";
    if (!total) { el.innerHTML = chips + bulk + '<div class="empty"><h3>No creators match</h3><p>Try clearing a filter.</p></div>'; return; }
    var pager = pages > 1 ? '<div class="row no-print" style="justify-content:space-between;margin-top:10px"><span class="small muted">Showing ' + ((u.page - 1) * PAGE + 1) + "-" + Math.min(total, u.page * PAGE) + " of " + total + '</span><span class="row"><button class="btn sm" data-act="cr-page" data-p="' + (u.page - 1) + '"' + (u.page <= 1 ? " disabled" : "") + '>Previous</button><span class="small">Page ' + u.page + " / " + pages + '</span><button class="btn sm" data-act="cr-page" data-p="' + (u.page + 1) + '"' + (u.page >= pages ? " disabled" : "") + ">Next</button></span></div>" : '<div class="small muted" style="margin-top:8px">' + total + " creators</div>";
    el.innerHTML = chips + bulk + '<div class="tablewrap"><table class="dbtable"><thead><tr><th style="width:32px"><input type="checkbox" data-change="cr-selall" aria-label="Select all ' + total + ' matching creators"' + (allSel ? " checked" : "") + '></th><th>Creator</th><th>Niche · City · Tags</th><th>Followers</th><th>Avg views</th><th>Reel rate</th><th>Data</th><th>Last contact</th></tr></thead><tbody>' + shown.map(function (c) {
      var iss = D.creatorIssues(c, S.creators), pc = D.completeness(c);
      var badges = (c.status === "onboarded" ? '<span class="badge b-ok">Onboarded</span>' : '<span class="badge b-warm">Invited</span>') +
        (iss.indexOf("minor") >= 0 ? ' <span class="badge b-bad">Minor</span>' : "") + (iss.indexOf("dup") >= 0 ? ' <span class="badge b-warm">Duplicate?</span>' : "") +
        (c.vet ? ' <span class="badge ' + (c.vet === "proceed" ? "b-ok" : c.vet === "drop" ? "b-bad" : "b-warm") + '">' + titleCase(c.vet) + "</span>" : "") + (c.availability === "busy" ? ' <span class="badge b-muted">Busy</span>' : "");
      return '<tr><td><input type="checkbox" data-change="cr-sel" data-id="' + esc(c.id) + '" aria-label="Select ' + esc(c.name) + '"' + (u.sel[c.id] ? " checked" : "") + '></td><td><div class="who">' + avatar(c, "photo") + '<div><a href="#/creator/' + esc(c.id) + '"><b>' + esc(c.name) + "</b></a>" + sampleBadge(c) + '<div class="small muted">' + handleLink(c.handle) + " " + badges + "</div>" + socialBtns(c, true) + "</div></div></td>" +
        "<td>" + D.splitList(c.niche).map(function (n) { return '<span class="chip">' + esc(n) + "</span>"; }).join("") + '<div class="small muted">' + esc(c.city) + "</div>" + D.splitList(c.tags).map(function (n) { return '<span class="chip plain">#' + esc(n) + "</span>"; }).join("") + "</td><td>" + inl(c, "followers", "Followers") + "</td><td>" + inl(c, "avgViews", "Average views") + "</td><td>" + inl(c, "rateReel", "Reel rate") +
        '</td><td style="min-width:90px"><div class="small">' + pc + '%</div><div class="progress"><i style="width:' + pc + '%"></i></div></td><td class="small">' + (c.lastContact ? esc(fmtDate(c.lastContact)) : '<span class="muted">never</span>') + "</td></tr>";
    }).join("") + "</tbody></table></div>" + pager;
  }
  function creatorsCSV(list) {
    return D.toCSV(list.map(function (c) { return Object.assign({}, c, { niche: (c.niche || []).join(";"), languages: (c.languages || []).join(";"), tags: (c.tags || []).join(";"), pastBrands: (c.pastBrands || []).join(";"), instagram_url: (D.socialLinks(c)[0] || {}).url || "", youtube: (c.social || {}).youtube || "", facebook: (c.social || {}).facebook || "", linkedin: (c.social || {}).linkedin || "", x: (c.social || {}).x || "", website: (c.social || {}).website || "" }); }),
      ["name", "handle", "niche", "city", "languages", "followers", "avgViews", "avgEngagements", "rateReel", "rateStory", "rateStatic", "email", "phone", "status", "tags", "vet", "availability", "pastBrands", "lastContact", "notes", "instagram_url", "youtube", "facebook", "linkedin", "x", "website"]);
  }
  function selectedCreators() { return S.creators.filter(function (c) { return ui.creators.sel[c.id]; }); }
  function dedupeModal() {
    var groups = D.findDuplicates(S.creators);
    if (!groups.length) { toast("No duplicates found"); return; }
    openModal('<h2>Possible duplicates</h2><p class="small muted">These creators share a phone number or email. They may be one person with two accounts, or a shared contact. Merge keeps the first one and fills its gaps from the second.</p>' + groups.map(function (g) {
      return '<div class="card" style="margin-bottom:10px">' + g.map(function (c) { return "<div><b>" + esc(c.name) + "</b> " + handleLink(c.handle) + ' <span class="small muted">' + esc(c.city) + " · " + D.fmtCompact(c.followers) + " followers</span></div>"; }).join("") +
        g.slice(1).map(function (c) { return '<button class="btn sm" style="margin-top:8px" data-act="merge" data-keep="' + esc(g[0].id) + '" data-id="' + esc(c.id) + '">Merge @' + esc(c.handle) + " into @" + esc(g[0].handle) + "</button> "; }).join("") + "</div>";
    }).join("") + '<div class="foot"><button class="btn" data-act="close">Close</button></div>');
  }
  function nichePicker(sel) {
    var have = (sel || []).map(D.lc);
    return '<div class="field" style="grid-column:1/-1"><details class="niche-pick"' + (have.length ? "" : " open") + '><summary class="small" style="cursor:pointer">Pick niches (tap to add or remove)</summary>' + D.NICHE_GROUPS.map(function (g) {
      return '<div class="small muted" style="margin:8px 0 2px">' + esc(g[0]) + '</div><div class="chips">' + g[1].map(function (n) { var on = have.indexOf(n) >= 0; return '<button type="button" class="chip niche-btn' + (on ? " on" : "") + '" aria-pressed="' + on + '" data-act="niche-toggle" data-n="' + esc(n) + '">' + esc(n) + "</button>"; }).join("") + "</div>";
    }).join("") + "</details></div>";
  }
  function creatorFields(c) {
    c = c || {};
    function inp(id, name, label, val, type, extra) { return '<div class="field"><label class="f" for="' + id + '">' + label + '</label><input type="' + (type || "text") + '" id="' + id + '" name="' + name + '" value="' + esc(val == null ? "" : val) + '" ' + (extra || "") + "></div>"; }
    return '<div class="fgrid">' + imgField("photo", c) + inp("cf-name", "name", "Name *", c.name) + inp("cf-handle", "handle", "Instagram handle *", c.handle, "text", 'placeholder="username"') +
      inp("cf-niche", "niche", "Niche (comma separated)", (c.niche || []).join(", "), "text", 'placeholder="food, lifestyle"') + nichePicker(c.niche || []) + inp("cf-city", "city", "City", c.city) +
      inp("cf-lang", "languages", "Languages", (c.languages || []).join(", "), "text", 'placeholder="hindi, english"') + inp("cf-fol", "followers", "Followers *", c.followers || "", "number", 'min="0"') +
      inp("cf-views", "avgViews", "Average Reel views (last 10 Reels)", c.avgViews || "", "number", 'min="0"') + inp("cf-eng", "avgEngagements", "Average likes+comments+saves+shares per Reel", c.avgEngagements || "", "number", 'min="0"') +
      inp("cf-rr", "rateReel", "Rate per Reel (INR)", c.rateReel || "", "number", 'min="0"') + inp("cf-rs", "rateStory", "Rate per Story (INR)", c.rateStory || "", "number", 'min="0"') +
      inp("cf-email", "email", "Email", c.email, "email") + inp("cf-phone", "phone", "Phone / WhatsApp", c.phone) +
      inp("cf-yt", "s_youtube", "YouTube (link or username)", (c.social || {}).youtube, "text", 'placeholder="youtube.com/@name"') + inp("cf-fb", "s_facebook", "Facebook (link or username)", (c.social || {}).facebook) +
      inp("cf-li", "s_linkedin", "LinkedIn (link or username)", (c.social || {}).linkedin) + inp("cf-x", "s_x", "X / Twitter (link or username)", (c.social || {}).x) +
      inp("cf-web", "s_website", "Website / link-in-bio", (c.social || {}).website, "text", 'placeholder="https://"') + "</div>";
  }
  function readCreator(form) {
    var f = new FormData(form);
    var base = {
      name: String(f.get("name") || "").trim(), handle: String(f.get("handle") || "").trim().replace(/^@/, ""), niche: D.splitList(f.get("niche")), city: String(f.get("city") || "").trim(),
      languages: D.splitList(f.get("languages")), followers: D.num(f.get("followers")), avgViews: D.num(f.get("avgViews")), avgEngagements: D.num(f.get("avgEngagements")),
      rateReel: D.num(f.get("rateReel")), rateStory: D.num(f.get("rateStory")), rateStatic: Math.round(D.num(f.get("rateReel")) * 0.6),
      email: String(f.get("email") || "").trim(), phone: String(f.get("phone") || "").trim(),
      photo: safeImg(String(f.get("photo") || "")),
      social: { youtube: String(f.get("s_youtube") || "").trim(), facebook: String(f.get("s_facebook") || "").trim(), linkedin: String(f.get("s_linkedin") || "").trim(), x: String(f.get("s_x") || "").trim(), website: String(f.get("s_website") || "").trim() }, notes: f.get("notes") !== null ? f.get("notes") : undefined, status: f.get("status") || undefined
    }, extra = {};
    if (f.get("tags") !== null) { extra.tags = D.splitList(f.get("tags")); extra.pastBrands = D.splitList(f.get("pastBrands")); extra.vet = String(f.get("vet") || ""); extra.availability = String(f.get("availability") || ""); }
    return Object.assign(base, extra);
  }
  function creatorModal() {
    openModal('<h2>Add creator</h2><form id="creator-new-form" novalidate><div id="form-errs"></div>' + creatorFields() + '<div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save creator</button></div></form>');
  }

  function viewCreator(r) {
    var c = byId(S.creators, r.id);
    if (!c) return '<div class="empty"><h3>Creator not found</h3><a class="btn" href="#/creators">Back to creators</a></div>';
    var onb = S.creators.filter(function (x) { return x.status === "onboarded"; });
    var rc = D.rateCheck(c, onb), pr = D.checklistProgress(c);
    var er = D.engagementRate(c);
    var past = S.campaigns.filter(function (cp) { return cp.creatorIds.indexOf(c.id) >= 0; });
    var h = '<div class="page-head no-print"><div><h1>' + avatar(c, "photo", "xl") + esc(c.name) + sampleBadge(c) + "</h1><p>" + handleLink(c.handle) + " · " + (c.status === "onboarded" ? "Onboarded" : "Invited, not yet onboarded") + "</p>" + socialBtns(c, false) + '</div><div class="row"><a class="btn" href="#/creators">Back</a><button class="btn danger" data-act="creator-del" data-id="' + esc(c.id) + '">Delete</button></div></div>';
    h += '<div class="split"><div class="no-print"><form id="creator-edit-form" data-id="' + esc(c.id) + '" class="card" novalidate><h2>Details</h2><div id="form-errs"></div>' + creatorFields(c) +
      '<div class="field"><label class="f" for="cf-status">Status</label><select id="cf-status" name="status"><option value="invited"' + (c.status === "invited" ? " selected" : "") + '>Invited</option><option value="onboarded"' + (c.status === "onboarded" ? " selected" : "") + '>Onboarded</option></select></div>' +
      '<h3 style="margin-top:6px">Agency tracking</h3><div class="fgrid"><div class="field"><label class="f" for="cf-tags">Tags (comma separated)</label><input type="text" id="cf-tags" name="tags" value="' + esc((c.tags || []).join(", ")) + '" placeholder="top, jabalpur-food"></div><div class="field"><label class="f" for="cf-past">Past brand partners (comma separated)</label><input type="text" id="cf-past" name="pastBrands" value="' + esc((c.pastBrands || []).join(", ")) + '" placeholder="used to flag competitor conflicts"></div>' +
      '<div class="field"><label class="f" for="cf-vet">Vetting decision</label><select id="cf-vet" name="vet"><option value="">Not vetted</option>' + ["proceed", "conditional", "drop"].map(function (v) { return '<option value="' + v + '"' + (c.vet === v ? " selected" : "") + ">" + titleCase(v) + "</option>"; }).join("") + '</select></div><div class="field"><label class="f" for="cf-av">Availability</label><select id="cf-av" name="availability"><option value="">Not set</option><option value="available"' + (c.availability === "available" ? " selected" : "") + '>Available</option><option value="busy"' + (c.availability === "busy" ? " selected" : "") + ">Busy</option></select></div></div>" +
      '<div class="hint">Vetting: check identity, audience quality (comments, follower growth), recent content and sponsored-post disclosure, then record proceed, conditional or drop. Re-check before each new campaign.</div>' +
      '<div class="field"><label class="f" for="cf-notes">Notes</label><textarea id="cf-notes" name="notes">' + esc(c.notes) + '</textarea></div><button class="btn primary" type="submit">Save changes</button></form>' +
      '<div class="card" style="margin-top:16px"><h2>Contact log</h2><div class="row"><input type="text" id="cl-note" placeholder="Called, shared brief, waiting for rates" aria-label="Contact note"><button class="btn primary" data-act="creator-log" data-id="' + esc(c.id) + '">Add</button></div>' + ((c.log || []).length ? '<ul class="loglist">' + (c.log || []).slice(-10).reverse().map(function (x) { return "<li><span class=\"small muted\">" + esc(fmtDate(x.date)) + "</span> " + esc(x.note) + "</li>"; }).join("") + "</ul>" : '<p class="small muted">No contact logged yet.</p>') + "</div>" +
      '<div class="card" style="margin-top:16px"><h2>Onboarding checklist</h2><div class="progress" style="margin-bottom:10px"><i style="width:' + pr.pct + '%"></i></div>' + D.CHECKLIST.map(function (i) {
        return '<label class="check" style="margin-bottom:8px"><input type="checkbox" data-change="check" data-id="' + esc(c.id) + '" data-key="' + i.key + '"' + (c.checklist[i.key] ? " checked" : "") + "> " + esc(i.label) + "</label>";
      }).join("") + '<p class="hint">This tracks what you have collected. Keep sensitive numbers in your own secure system, not here.</p></div>' +
      '<div class="card" style="margin-top:16px"><h2>Rate check</h2><div class="callout ' + (rc.status === "high" ? "bad" : rc.status === "low" ? "warn" : "") + '">' + esc(rc.message) + (rc.median ? " Your roster median is " + D.fmtINR(rc.median) + " per 1,000 views." : "") + '</div><p class="hint">Compares only against the other onboarded creators in your roster, not outside market data.</p></div></div>';
    h += '<div><div class="kit" id="kit"><div class="kit-top"><span>' + esc(S.agency.name || "Creator media kit") + '</span><span>Creator media kit</span></div><h1>' + avatar(c, "photo", "xl") + esc(c.name) + '</h1><div class="muted">' + handleLink(c.handle) + (c.city ? " · " + esc(c.city) : "") + '</div><div style="margin-top:8px">' +
      D.splitList(c.niche).map(function (n) { return '<span class="chip">' + esc(n) + "</span>"; }).join("") + D.splitList(c.languages).map(function (n) { return '<span class="chip plain">' + esc(n) + "</span>"; }).join("") + "</div>" +
      '<div class="tiles"><div class="tile"><div class="n">' + D.fmtCompact(c.followers) + '</div><div class="l">Followers</div></div><div class="tile"><div class="n">' + D.fmtCompact(c.avgViews) + '</div><div class="l">Avg Reel views</div></div><div class="tile"><div class="n">' + (er == null ? "-" : (er * 100).toFixed(1) + "%") + '</div><div class="l">Engagement of views</div></div></div>' +
      '<h3>Rates</h3><table><tbody><tr><td>Reel</td><td><b>' + D.fmtINR(c.rateReel) + '</b></td></tr><tr><td>Story</td><td><b>' + D.fmtINR(c.rateStory) + '</b></td></tr><tr><td>Static post</td><td><b>' + D.fmtINR(c.rateStatic) + "</b></td></tr></tbody></table>" +
      '<p class="small muted">Stats are self-reported or entered by the agency, updated ' + fmtDate(c.createdAt) + ". Rates exclude GST.</p>" +
      (past.length ? "<h3>Past campaigns with " + esc(S.agency.name || "us") + "</h3>" + past.map(function (cp) { var br = byId(S.brands, cp.brandId), m = D.campaignMetrics(cp); return "<p><b>" + esc(br ? br.name : "Brand") + "</b> - " + esc(cp.title) + (m.views ? ": " + D.fmtCompact(m.views) + " views across the campaign" : "") + "</p>"; }).join("") : "") +
      (S.agency.email || S.agency.owner ? '<p style="margin-top:18px"><b>Book via ' + esc(S.agency.name || "the agency") + ":</b> " + esc(S.agency.owner || "") + " " + esc(S.agency.email || "") + "</p>" : "") + '</div><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="print">Print / Save as PDF</button><button class="btn" data-act="kit-copy" data-id="' + esc(c.id) + '">Copy as text</button></div></div></div>';
    return h;
  }
  function kitText(c) {
    var er = D.engagementRate(c);
    return [c.name + " (@" + c.handle + ")", (c.city || "") + (D.splitList(c.niche).length ? " | " + D.splitList(c.niche).join(", ") : ""), "", "Followers: " + D.fmtCompact(c.followers), "Avg Reel views: " + D.fmtCompact(c.avgViews), "Engagement of views: " + (er == null ? "n/a" : (er * 100).toFixed(1) + "%"),
      "", "Reel: " + D.fmtINR(c.rateReel), "Story: " + D.fmtINR(c.rateStory), "Static post: " + D.fmtINR(c.rateStatic), "(Rates exclude GST)", S.agency.name ? "\nBook via " + S.agency.name : ""].join("\n");
  }

  /* ---------------------------------------------------------------- campaigns / case studies */
  function viewCampaigns() {
    var h = '<div class="page-head"><div><h1>Case Studies</h1><p>Log what each campaign delivered and get a one-page case study to send the next brand.</p></div><div class="row no-print"><button class="btn primary" data-act="campaign-new">New campaign</button></div></div>';
    if (!S.campaigns.length) return h + '<div class="empty"><h3>No campaigns yet</h3><p>Add a campaign after a brand is won, enter the results, and print the case study.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + "</div></div>";
    return h + '<div class="tablewrap"><table><thead><tr><th>Campaign</th><th>Type</th><th>Brand</th><th>Views</th><th>Engagement</th><th>Cost / 1K views</th><th></th></tr></thead><tbody>' + S.campaigns.map(function (cp) {
      var b = byId(S.brands, cp.brandId), m = D.campaignMetrics(cp);
      return '<tr><td><b>' + esc(cp.title) + "</b>" + sampleBadge(cp) + '</td><td>' + esc((D.campaignType(cp.type) || {}).label || "-") + '</td><td>' + esc(b ? b.name : "-") + "</td><td>" + (m.views ? D.fmtCompact(m.views) : "-") + "</td><td>" + (m.er == null ? "-" : (m.er * 100).toFixed(1) + "%") + "</td><td>" + (m.cpm == null ? "-" : D.fmtINR(m.cpm)) + '</td><td><a class="btn sm" href="#/campaign/' + esc(cp.id) + '">Open</a></td></tr>';
    }).join("") + "</tbody></table></div>";
  }
  function viewCampaign(r) {
    var cp = r.id === "new" ? campaignDraft() : byId(S.campaigns, r.id);
    if (!cp) return '<div class="empty"><h3>Campaign not found</h3><a class="btn" href="#/campaigns">Back</a></div>';
    campaignCurrent = JSON.parse(JSON.stringify(cp)); cp = campaignCurrent;
    var isNew = !byId(S.campaigns, cp.id);
    function n(id, name, label, val) { return '<div class="field"><label class="f" for="' + id + '">' + label + '</label><input type="number" min="0" id="' + id + '" name="' + name + '" value="' + esc(val || "") + '" data-cp="1"></div>'; }
    var h = '<div class="page-head no-print"><div><h1>' + (isNew ? "New campaign" : esc(cp.title || "Campaign")) + '</h1><p>Enter what the campaign delivered. The case study on the right updates as you type.</p></div><div class="row"><a class="btn" href="#/campaigns">Back</a>' + (!isNew ? '<button class="btn danger" data-act="campaign-del" data-id="' + esc(cp.id) + '">Delete</button>' : "") + "</div></div>";
    h += '<div class="split"><form id="cp-form" class="card no-print" novalidate><div id="form-errs"></div><div class="fgrid"><div class="field"><label class="f" for="cp-brand">Brand *</label><select id="cp-brand" name="brandId" data-cp="1"><option value="">Choose</option>' + S.brands.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === cp.brandId ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label class="f" for="cp-title">Campaign title *</label><input type="text" id="cp-title" name="title" value="' + esc(cp.title) + '" data-cp="1"></div><div class="field"><label class="f" for="cp-start">Start</label><input type="date" id="cp-start" name="start" value="' + esc(cp.start) + '" data-cp="1"></div><div class="field"><label class="f" for="cp-end">End</label><input type="date" id="cp-end" name="end" value="' + esc(cp.end) + '" data-cp="1"></div>' +
      n("cp-budget", "budget", "Total spend (INR)", cp.budget) + '<div class="field"><label class="f" for="cp-type-sel">Campaign type</label><select id="cp-type-sel" name="type" data-cp="1"><option value="">Not set</option>' + D.CAMPAIGN_TYPES.map(function (t) { return '<option value="' + t.id + '"' + (cp.type === t.id ? " selected" : "") + ">" + esc(t.label) + "</option>"; }).join("") + '</select></div><div class="field"><label class="f" for="cp-open">Opening or event date (if any)</label><input type="date" id="cp-open" name="openingDate" value="' + esc(cp.openingDate || "") + '" data-cp="1"></div></div><div id="cp-typepanel"></div>' +
      '<div class="field"><label class="f">Creators</label><div class="checks">' + (S.creators.length ? S.creators.map(function (c) { return '<label class="check"><input type="checkbox" name="cr_' + esc(c.id) + '" data-cp="1"' + (cp.creatorIds.indexOf(c.id) >= 0 ? " checked" : "") + "> " + esc(c.name) + "</label>"; }).join("") : '<span class="muted small">Add creators first.</span>') + '</div></div>' +
      '<h3>Tracking, review and backups</h3><div class="fgrid"><div class="field"><label class="f" for="cp-base">Landing page or booking link</label><input type="text" id="cp-base" name="baseUrl" value="' + esc(cp.baseUrl || "") + '" placeholder="https://" data-cp="1"></div><div class="field"><label class="f" for="cp-win">Attribution window (days)</label><input type="number" min="1" id="cp-win" name="window" value="' + esc(cp.window || 14) + '" data-cp="1"></div><div class="field"><label class="f" for="cp-tie">If a link and a code point to different creators</label><select id="cp-tie" name="tieBreaker" data-cp="1"><option value="code"' + (cp.tieBreaker !== "link" ? " selected" : "") + '>The code wins</option><option value="link"' + (cp.tieBreaker === "link" ? " selected" : "") + '>The link wins</option></select></div></div><div class="checks" style="margin-bottom:12px"><label class="check"><input type="checkbox" name="clientReview" data-cp="1"' + (cp.clientReview ? " checked" : "") + '> The client reviews drafts too</label></div>' +
      '<div class="field"><label class="f">Backup creators (used if someone slips)</label><div class="checks">' + (S.creators.length ? S.creators.map(function (c) { return '<label class="check"><input type="checkbox" name="bk_' + esc(c.id) + '" data-cp="1"' + ((cp.backupIds || []).indexOf(c.id) >= 0 ? " checked" : "") + "> " + esc(c.name) + "</label>"; }).join("") : '<span class="muted small">Add creators first.</span>') + '</div></div><div id="cp-deals"></div>' +
      "<h3>Results</h3><div class=\"fgrid three\">" + n("r-reach", "reach", "Accounts reached", cp.results.reach) + n("r-views", "views", "Views", cp.results.views) + n("r-likes", "likes", "Likes", cp.results.likes) + n("r-comments", "comments", "Comments", cp.results.comments) + n("r-saves", "saves", "Saves", cp.results.saves) + n("r-shares", "shares", "Shares / sends", cp.results.shares) + n("r-clicks", "clicks", "Link clicks", cp.results.clicks) + n("r-sales", "sales", "Sales attributed (INR)", cp.results.sales) + "</div>" +
      '<div class="field"><label class="f" for="cp-links">Links to the live posts (one per line, used as proof in proposals)</label><textarea id="cp-links" name="postLinks" data-cp="1" placeholder="https://www.instagram.com/reel/...">' + esc((cp.postLinks || []).join("\n")) + '</textarea></div><div class="field"><label class="f" for="cp-quote">Brand quote (only if they said it and agreed to share it)</label><input type="text" id="cp-quote" name="quote" value="' + esc(cp.quote) + '" data-cp="1"></div><div class="field"><label class="f" for="cp-learn">What worked</label><textarea id="cp-learn" name="learnings" data-cp="1">' + esc(cp.learnings) + '</textarea></div>' +
      '<h3>Reporting and renewal</h3><div class="fgrid"><div class="field"><label class="f" for="cp-head">Headline number for the client</label><select id="cp-head" name="headline" data-cp="1">' + [["views", "Views"], ["reach", "Accounts reached"], ["clicks", "Link clicks"], ["sales", "Sales attributed"], ["codes", "Promo code uses"]].map(function (o) { return '<option value="' + o[0] + '"' + ((cp.headline || "views") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></div><div class="field"><label class="f" for="cp-rs">Report sent on</label><input type="date" id="cp-rs" name="reportSent" value="' + esc(cp.reportSent || "") + '" data-cp="1"></div></div><div class="checks" style="margin-bottom:12px"><label class="check"><input type="checkbox" name="renewalDone" data-cp="1"' + (cp.renewalDone ? " checked" : "") + '> Next round discussed (clears the renewal reminder)</label></div><button class="btn primary" type="submit">Save campaign</button></form>' +
      '<div><div class="card"><h2>Case study</h2><div id="cp-preview"></div></div><div class="card" id="cp-report-card" style="margin-top:16px"><h2>Client report</h2><pre class="copy" id="cp-report"></pre><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="report-print">Print / Save as PDF</button><button class="btn" data-act="report-copy">Copy report</button></div></div></div></div>';
    return h;
  }
  var campaignCurrent = null;

  /* ---------------------------------------------------------------- calendar */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  function calData() { return { creators: S.creators, brands: S.brands, campaigns: S.campaigns, events: S.events || [] }; }
  function calOpts(extra) { var c = ui.cal, o = { today: today(), kinds: c.kinds, campaignId: c.campaignId || "" }; Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); return o; }
  function fmtDay(iso) { var d = new Date(iso + "T00:00:00Z"); return DOW[(d.getUTCDay() + 6) % 7] + ", " + fmtDate(iso); }
  function calChip(i) {
    var pre = i.kind === "event" && i.etype === "live" ? "LIVE " : i.kind === "festival" ? "* " : "";
    return '<button type="button" class="cal-chip k-' + i.kind + (i.kind === "event" ? " t-" + i.etype : "") + (i.done ? " done" : "") + (i.level === "bad" ? " late" : "") + '" data-act="cal-open" data-key="' + esc(i.key) + '" title="' + esc(i.label + (i.sub ? " - " + i.sub : "")) + '">' + (i.time ? esc(i.time) + " " : "") + pre + esc(i.label) + "</button>";
  }
  function viewCalendar() {
    var c = ui.cal, t = today(), inAgenda = c.view === "agenda";
    var grid = D.monthGrid(c.y, c.m), from = inAgenda ? t : grid[0][0].date, to = inAgenda ? D.addDays(t, 60) : grid[grid.length - 1][6].date;
    var items = D.calendarItems(calData(), from, to, calOpts()); c.cache = {}; items.forEach(function (i) { c.cache[i.key] = i; });
    var soon = D.calendarItems(calData(), t, D.addDays(t, 90), calOpts({ kinds: ["event", "visit"], campaignId: "" }));
    var clashes = D.calendarClashes(soon, S.creators), hints = D.calendarHints(S.events || [], t), all = clashes.concat(hints);
    var h = '<div class="page-head"><div><h1>Calendar</h1><p>Events, lives, visits, deadlines and payments in one place. Dates from your campaigns appear on their own; add anything else yourself.</p></div><div class="row no-print"><button class="btn" data-act="cal-ics">Export to calendar (.ics)</button><button class="btn primary" data-act="cal-add">Add event</button></div></div>';
    h += '<div class="card no-print" style="margin-bottom:12px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px">' +
      '<div class="row" style="gap:6px">' + (inAgenda ? '<b>Next 60 days</b>' : '<button class="btn sm" data-act="cal-prev" aria-label="Previous month">&lsaquo;</button><b style="min-width:140px;text-align:center">' + MONTHS[c.m] + " " + c.y + '</b><button class="btn sm" data-act="cal-next" aria-label="Next month">&rsaquo;</button><button class="btn sm" data-act="cal-today">Today</button>') + "</div>" +
      '<div class="row" style="gap:6px"><select data-change="cal-camp" aria-label="Filter by campaign"><option value="">All campaigns</option>' + S.campaigns.map(function (cp) { return '<option value="' + esc(cp.id) + '"' + (c.campaignId === cp.id ? " selected" : "") + ">" + esc(cp.title || "Campaign") + "</option>"; }).join("") + '</select><button class="btn sm' + (inAgenda ? "" : " primary") + '" data-act="cal-view" data-v="month">Month</button><button class="btn sm' + (inAgenda ? " primary" : "") + '" data-act="cal-view" data-v="agenda">Agenda</button></div></div>' +
      '<div class="cal-legend">' + D.CAL_KINDS.map(function (k) { return '<label class="check"><input type="checkbox" data-change="cal-kind" data-kind="' + k[0] + '"' + (c.kinds.indexOf(k[0]) >= 0 ? " checked" : "") + '><span class="cal-sw k-' + k[0] + '"></span> ' + k[1] + "</label>"; }).join("") + "</div></div>";
    if (all.length) h += '<div class="notice no-print"><b>Needs a look</b><ul>' + all.slice(0, 8).map(function (i) { return "<li>" + esc(i.text) + (i.eid ? ' <button class="btn sm" data-act="cal-open" data-key="event:' + esc(i.eid) + '">Open</button>' : "") + "</li>"; }).join("") + (all.length > 8 ? "<li>And " + (all.length - 8) + " more.</li>" : "") + "</ul></div>";
    if (inAgenda) {
      if (!items.length) return h + '<div class="empty"><h3>Nothing in the next 60 days</h3><p>Add an event or a live, or turn on more categories above.</p></div>';
      var last = "";
      h += '<div class="card">' + items.map(function (i) {
        var head = i.date !== last ? '<h3 style="margin:14px 0 4px">' + esc(fmtDay(i.date)) + (i.date === t ? ' <span class="badge b-ok">Today</span>' : "") + "</h3>" : ""; last = i.date;
        return head + '<div class="cal-row">' + calChip(i) + (i.sub ? '<span class="small muted">' + esc(i.sub) + "</span>" : "") + "</div>";
      }).join("") + "</div>";
      return h;
    }
    h += '<div class="cal-grid">' + DOW.map(function (d) { return '<div class="cal-dow">' + d + "</div>"; }).join("") + grid.map(function (row) {
      return row.map(function (cell) {
        var its = D.itemsOn(items, cell.date), shown = its.slice(0, 3);
        return '<div class="cal-cell' + (cell.inMonth ? "" : " out") + (cell.date === t ? " today" : "") + '"><button type="button" class="cal-num" data-act="cal-day" data-date="' + cell.date + '" aria-label="' + esc(fmtDay(cell.date)) + '">' + parseInt(cell.date.slice(8), 10) + "</button>" + shown.map(calChip).join("") + (its.length > 3 ? '<button type="button" class="cal-more" data-act="cal-day" data-date="' + cell.date + '">+' + (its.length - 3) + " more</button>" : "") + "</div>";
      }).join("");
    }).join("") + "</div>";
    if (!(S.events || []).length && !items.some(function (i) { return i.kind !== "festival"; })) h += '<p class="hint" style="margin-top:10px">Nothing planned yet. Add an event or a live, or set visit and deadline dates inside a campaign and they will show up here.</p>';
    return h;
  }
  function eventForm(e, date) {
    var isNew = !e; e = e || { id: "", title: "", type: "event", date: date || today(), endDate: "", time: "", endTime: "", creatorIds: [], campaignId: "", location: "", notes: "", status: "planned", reminderDone: false };
    function f(id, name, label, type, val, extra) { return '<div class="field"><label class="f" for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" name="' + name + '" value="' + esc(val || "") + '"' + (extra || "") + "></div>"; }
    return '<h2>' + (isNew ? "Add event" : "Edit event") + '</h2><form id="ev-form" data-id="' + esc(e.id) + '" novalidate><div id="form-errs"></div><div class="fgrid">' +
      f("ev-title", "title", "Title *", "text", e.title, ' placeholder="Live tasting with the chef"') +
      '<div class="field"><label class="f" for="ev-type">Type</label><select id="ev-type" name="type">' + D.EVENT_TYPES.map(function (o) { return '<option value="' + o[0] + '"' + (e.type === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
      f("ev-date", "date", "Date *", "date", e.date) + f("ev-end", "endDate", "Last day (for multi-day)", "date", e.endDate) + f("ev-time", "time", "Start time", "time", e.time) + f("ev-etime", "endTime", "End time", "time", e.endTime) + "</div>" +
      '<div class="fgrid"><div class="field"><label class="f" for="ev-camp">Campaign (optional)</label><select id="ev-camp" name="campaignId"><option value="">None</option>' + S.campaigns.map(function (cp) { return '<option value="' + esc(cp.id) + '"' + (e.campaignId === cp.id ? " selected" : "") + ">" + esc(cp.title || "Campaign") + "</option>"; }).join("") + "</select></div>" + f("ev-loc", "location", "Where", "text", e.location, ' placeholder="Venue, or Instagram"') + "</div>" +
      '<div class="field"><label class="f">Creators</label><div class="checks" style="max-height:150px;overflow:auto">' + (S.creators.length ? S.creators.map(function (c) { return '<label class="check"><input type="checkbox" name="evc_' + esc(c.id) + '"' + (e.creatorIds.indexOf(c.id) >= 0 ? " checked" : "") + "> " + esc(c.name) + "</label>"; }).join("") : '<span class="muted small">Add creators first.</span>') + "</div></div>" +
      '<div class="field"><label class="f" for="ev-notes">Notes</label><textarea id="ev-notes" name="notes">' + esc(e.notes) + "</textarea></div>" +
      '<div class="fgrid"><div class="field"><label class="f" for="ev-status">Status</label><select id="ev-status" name="status">' + [["planned", "Planned"], ["done", "Done"], ["cancelled", "Cancelled"]].map(function (o) { return '<option value="' + o[0] + '"' + (e.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + '</select></div><div class="field"><label class="check" style="margin-top:24px"><input type="checkbox" name="reminderDone"' + (e.reminderDone ? " checked" : "") + '> Reminder post shared (for lives)</label></div></div>' +
      '<p class="hint">For a live, Instagram lets you schedule it up to 90 days ahead and sends followers reminders 24 hours and 15 minutes before.</p>' +
      '<div class="foot">' + (isNew ? "" : '<button type="button" class="btn danger" data-act="ev-del" data-id="' + esc(e.id) + '">Delete</button>') + '<button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save</button></div></form>';
  }
  function saveEvent(f) {
    var fd = new FormData(f), id = f.getAttribute("data-id"), o = { title: String(fd.get("title") || "").trim(), type: fd.get("type"), date: fd.get("date") || "", endDate: fd.get("endDate") || "", time: fd.get("time") || "", endTime: fd.get("endTime") || "", campaignId: fd.get("campaignId") || "", location: String(fd.get("location") || "").trim(), notes: String(fd.get("notes") || "").trim(), status: fd.get("status"), reminderDone: fd.get("reminderDone") === "on" };
    o.creatorIds = S.creators.filter(function (c) { return fd.get("evc_" + c.id) === "on"; }).map(function (c) { return c.id; });
    var errs = D.validateEvent(o); if (errs.length) return showErrs(errs);
    S.events = S.events || []; var ex = id ? byId(S.events, id) : null;
    if (ex) Object.assign(ex, o); else S.events.push(Object.assign({ id: D.uid("ev") }, o));
    ui.cal.y = parseInt(o.date.slice(0, 4), 10); ui.cal.m = parseInt(o.date.slice(5, 7), 10) - 1;
    logEvent("edit", (ex ? "Edited" : "Added") + " calendar event " + o.title); save(); closeModal(); render(); toast("Event saved");
  }
  function calItemModal(it) {
    var cp = it.cid ? byId(S.campaigns, it.cid) : null;
    openModal("<h2>" + esc(it.label) + "</h2><p><b>" + esc(fmtDate(it.date)) + (it.endDate ? " to " + esc(fmtDate(it.endDate)) : "") + "</b>" + (it.time ? " at " + esc(it.time) : "") + "</p>" + (it.sub ? "<p>" + esc(it.sub) + "</p>" : "") + (it.done ? '<p><span class="badge b-ok">Done</span></p>' : it.level === "bad" ? '<p><span class="badge b-bad">Overdue</span></p>' : "") +
      '<div class="foot"><button class="btn" data-act="close">Close</button>' + (cp ? '<a class="btn primary" href="#/campaign/' + esc(cp.id) + '">Open campaign</a>' : "") + "</div>");
  }

  /* ---------------------------------------------------------------- proposals */
  var PP_SECTIONS = [["summary", "Decision summary"], ["audience", "Brand and audience"], ["proof", "Campaign proof"], ["network", "Creator network"], ["shortlist", "Proposed shortlist"], ["deliverables", "Deliverables"], ["timeline", "Timeline"], ["commercials", "Commercials"], ["ratecard", "Rate card by tier"], ["measurement", "Measurement"], ["terms", "Rights and terms"], ["risk", "Risk and backups"], ["next", "Next step"]];
  var PP_STATUS = [["draft", "Draft"], ["sent", "Sent"], ["won", "Won"], ["lost", "Lost"]];
  var PP_SHORT = ["summary", "network", "shortlist", "commercials", "next"];
  function ppOn(p, k) { if (p.short) return PP_SHORT.indexOf(k) >= 0 && p.sections[k] !== false; return k === "ratecard" ? p.sections.ratecard === true : p.sections[k] !== false; }
  var proposalCurrent = null;
  function scenarioDraft(name) { return { id: D.uid("sc"), name: name || "Standard", reels: 1, stories: 3, posts: 0, production: 0, paid: 0, rights: 0, seeding: 0, contingencyPct: 5, agencyFeePct: "", gstPct: 18 }; }
  function proposalDraft() {
    var bid = route().query.get("b"), b = bid ? byId(S.brands, bid) : null, d = D.proposalDefaults(b, S.agency);
    var p = { id: D.uid("pp"), brandId: b ? b.id : "", title: b ? "Influencer campaign proposal for " + b.name : "", status: "draft", lostReason: "", validUntil: D.addDays(today(), 14), start: "", city: b ? b.city || "" : "", createdAt: today(), sections: {}, caseIds: [], shortlistIds: [], scenarios: [scenarioDraft("Standard")] };
    Object.keys(d).forEach(function (k) { p[k] = d[k]; });
    migrateProposal(p);
    return p;
  }
  function viewProposals() {
    var won = S.proposals.filter(function (p) { return p.status === "won"; }).length, lost = S.proposals.filter(function (p) { return p.status === "lost"; }).length;
    var h = '<div class="page-head"><div><h1>Proposals</h1><p>Build a brand-ready proposal from your creators, past campaigns and rates.' + (won + lost ? " Win rate on decided proposals: " + Math.round(won / (won + lost) * 100) + "% (" + won + " won, " + lost + " lost)." : "") + '</p></div><div class="row no-print"><button class="btn primary" data-act="proposal-new">New proposal</button></div></div>';
    var st = D.proposalStats(S.proposals, S.brands, S.creators, S.agency, today()), reg = D.rightsRegister(S.campaigns, S.creators, S.brands, today());
    if (st.followUps.length) h += '<div class="notice"><b>Follow up today</b><ul>' + st.followUps.map(function (p) { var b = byId(S.brands, p.brandId); return '<li><a href="#/proposal/' + esc(p.id) + '">' + esc(p.title || "Untitled") + "</a>" + (b ? " (" + esc(b.name) + ")" : "") + " sent " + esc(fmtDate(p.sentOn)) + "</li>"; }).join("") + "</ul></div>";
    if (reg.length) h += '<div class="card" style="margin-bottom:16px"><h2>Usage rights register</h2><p class="small muted">Paid or brand-page rights ending within 60 days, or ended in the last 90. Stop reusing content once rights end.</p><div class="tablewrap"><table><thead><tr><th>Campaign</th><th>Creator</th><th>Rights</th><th>Ends</th><th></th></tr></thead><tbody>' + reg.map(function (x) { return '<tr><td><a href="#/campaign/' + esc(x.campaignId) + '">' + esc(x.title) + "</a>" + (x.brand ? '<div class="small muted">' + esc(x.brand) + "</div>" : "") + "</td><td>" + esc(x.creator || "-") + "</td><td>" + esc(D.USAGE[x.usage] || x.usage) + "</td><td>" + esc(fmtDate(x.end)) + '</td><td><span class="badge ' + (x.status === "ended" ? "b-hot" : x.status === "soon" ? "b-warm" : "b-muted") + '">' + (x.status === "ended" ? "Ended " + (-x.days) + " days ago" : "In " + x.days + " days") + "</span></td></tr>"; }).join("") + "</tbody></table></div></div>";
    if (st.decided) h += '<div class="card" style="margin-bottom:16px"><h2>Win rate</h2><p><b>' + st.rate + "%</b> of " + st.decided + " decided proposals (" + st.won + " won, " + st.lost + ' lost).</p><div class="pp-cols">' +
      '<div><h4>By category</h4>' + st.byCategory.map(function (x) { return '<div class="pbar"><span>' + esc(x.key) + '</span><div class="progress"><i style="width:' + x.rate + '%"></i></div><b>' + x.won + "/" + (x.won + x.lost) + "</b></div>"; }).join("") + '</div>' +
      '<div><h4>By size</h4>' + st.bySize.map(function (x) { return '<div class="pbar"><span>' + esc(x.key) + '</span><div class="progress"><i style="width:' + x.rate + '%"></i></div><b>' + x.won + "/" + (x.won + x.lost) + "</b></div>"; }).join("") + '</div>' +
      '<div><h4>Why lost</h4>' + (st.reasons.length ? st.reasons.map(function (x) { return '<div class="small">' + esc(x.reason) + " (" + x.count + ")</div>"; }).join("") : '<span class="small muted">No reasons logged.</span>') + "</div></div></div>";
    if (!S.proposals.length) return h + '<div class="empty"><h3>No proposals yet</h3><p>Open a brand and choose New proposal, or start one here. It pulls in your network, past campaigns and rates.</p></div>';
    var chip = { draft: "b-muted", sent: "b-warm", won: "b-ok", lost: "b-hot" };
    return h + '<div class="tablewrap"><table><thead><tr><th>Proposal</th><th>Brand</th><th>Status</th><th>Valid until</th><th>Total (chosen or first scenario)</th><th></th></tr></thead><tbody>' + S.proposals.slice().sort(function (a, b) { return (b.createdAt || "") < (a.createdAt || "") ? -1 : 1; }).map(function (p) {
      var b = byId(S.brands, p.brandId), tot = D.proposalTotal(p, S.creators, S.agency);
      var late = p.status === "sent" && p.validUntil && p.validUntil < today();
      return '<tr><td><b>' + esc(p.title || "Untitled") + '</b></td><td>' + esc(b ? b.name : "-") + '</td><td><span class="badge ' + chip[p.status] + '">' + esc(titleCase(p.status)) + '</span>' + (late ? ' <span class="badge b-hot">Expired</span>' : "") + (p.status === "lost" && p.lostReason ? '<div class="small muted">' + esc(p.lostReason) + "</div>" : "") + '</td><td>' + (p.validUntil ? esc(fmtDate(p.validUntil)) : "-") + '</td><td>' + (tot ? D.fmtINR(tot) : "-") + '</td><td><a class="btn sm" href="#/proposal/' + esc(p.id) + '">Open</a></td></tr>';
    }).join("") + "</tbody></table></div>";
  }
  function proposalCreators(p) { return S.creators.filter(function (c) { return (p.shortlistIds || []).indexOf(c.id) >= 0; }); }
  function viewProposal(r) {
    var p = r.id === "new" ? proposalDraft() : byId(S.proposals, r.id);
    if (!p) return '<div class="empty"><h3>Proposal not found</h3><a class="btn" href="#/proposals">Back</a></div>';
    proposalCurrent = JSON.parse(JSON.stringify(p)); p = proposalCurrent;
    var isNew = !byId(S.proposals, p.id);
    function t(id, name, label, val, type, extra) { return '<div class="field"><label class="f" for="pp-' + id + '">' + label + '</label><input type="' + (type || "text") + '" id="pp-' + id + '" name="' + name + '" value="' + esc(val || "") + '" data-pp="1"' + (extra || "") + "></div>"; }
    function ta(id, name, label, val) { return '<div class="field"><label class="f" for="pp-' + id + '">' + label + '</label><textarea id="pp-' + id + '" name="' + name + '" data-pp="1">' + esc(val || "") + "</textarea></div>"; }
    var h = '<div class="page-head no-print"><div><h1>' + (isNew ? "New proposal" : esc(p.title || "Proposal")) + '</h1><p>Fill the form on the left. The proposal on the right updates as you type, and prints as a PDF.</p></div><div class="row"><a class="btn" href="#/proposals">Back</a>' + (!isNew ? '<button class="btn danger" data-act="proposal-del" data-id="' + esc(p.id) + '">Delete</button>' : "") + "</div></div>";
    h += '<div class="split"><form id="pp-form" class="card no-print" novalidate><div id="form-errs"></div><div id="pp-issues"></div>' +
      '<div class="fgrid"><div class="field"><label class="f" for="pp-brand">Brand *</label><select id="pp-brand" name="brandId" data-pp="1"><option value="">Choose</option>' + S.brands.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === p.brandId ? " selected" : "") + ">" + esc(b.name) + "</option>"; }).join("") + "</select></div>" +
      t("title", "title", "Title *", p.title) + '<div class="field"><label class="f" for="pp-status">Status</label><select id="pp-status" name="status" data-pp="1">' + PP_STATUS.map(function (o) { return '<option value="' + o[0] + '"' + (p.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
      t("lost", "lostReason", "Why lost (if lost)", p.lostReason) + t("fu", "followUpOn", "Follow up on (when sent)", p.followUpOn, "date") + '<div class="field"><label class="f" for="pp-chosen">Scenario the brand chose</label><select id="pp-chosen" name="chosenScenario" data-pp="1"><option value="">Not chosen yet</option>' + p.scenarios.map(function (sc) { return '<option value="' + esc(sc.id) + '"' + (p.chosenScenario === sc.id ? " selected" : "") + ">" + esc(sc.name || "Scenario") + "</option>"; }).join("") + "</select></div>" + t("valid", "validUntil", "Valid until", p.validUntil, "date") + t("start", "start", "Campaign start date", p.start, "date") + t("city", "city", "Campaign city", p.city) + "</div>" +
      "<h3>Decision and measurement</h3>" + t("decision", "decision", "Decision you need from the brand", p.decision) + '<div class="fgrid">' + t("kpi", "kpi", "Primary KPI (one only)", p.kpi, "text", ' placeholder="Orders, bookings, cost per click"') + t("target", "target", "Target and deadline", p.target, "text", ' placeholder="120 orders in 45 days"') + "</div>" +
      ta("aud", "audience", "Audience: who buys, where, in which language", p.audience) + ta("meas", "measurement", "How results are measured", p.measurement) +
      '<h3>Sections to include</h3><label class="check"><input type="checkbox" name="short" data-pp="1"' + (p.short ? " checked" : "") + '> One-page version (decision, network, shortlist, commercials, next step only)</label><div class="checks">' + PP_SECTIONS.map(function (o) { return '<label class="check"><input type="checkbox" name="sec_' + o[0] + '" data-pp="1"' + (ppOn({ short: false, sections: p.sections }, o[0]) ? " checked" : "") + "> " + o[1] + "</label>"; }).join("") + "</div>" +
      '<h3>Campaign proof</h3><p class="hint">Only tick campaigns the brand agreed you can share. The brand name and results show in the proposal.</p><div class="checks">' + (S.campaigns.length ? S.campaigns.map(function (cp) { var b = byId(S.brands, cp.brandId); return '<label class="check"><input type="checkbox" name="case_' + esc(cp.id) + '" data-pp="1"' + (p.caseIds.indexOf(cp.id) >= 0 ? " checked" : "") + "> " + esc(cp.title) + (b ? " (" + esc(b.name) + ")" : "") + "</label>"; }).join("") : '<span class="muted small">No campaigns logged yet. Add one under Case Studies, with links to the live posts.</span>') + "</div>" +
      '<h3>Shortlist</h3><div id="pp-short"></div>' +
      '<h3>Budget scenarios</h3><div id="pp-sc"></div><div class="row"><button type="button" class="btn sm" data-act="pp-sc-add">Add scenario</button></div>' +
      '<h3>Rights and payment</h3><div class="fgrid"><div class="field"><label class="f" for="pp-ru">Usage the brand gets</label><select id="pp-ru" name="rightsUsage" data-pp="1">' + [["organic", "Creator's page only"], ["brandorganic", "Brand's own pages (organic)"], ["paid", "Paid ads and whitelisting"]].map(function (o) { return '<option value="' + o[0] + '"' + (p.rightsUsage === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" + t("rd", "rightsDays", "Extra usage days after go-live", p.rightsDays || "", "number", ' min="0"') + t("ex", "exclusivity", "Exclusivity (days and category)", p.exclusivity) + t("pt", "paymentTerms", "Payment terms", p.paymentTerms, "text", ' placeholder="50% on booking, balance within 15 days of posting"') + "</div>" +
      '<h3>Approval gates and stop rule</h3><label class="check"><input type="checkbox" name="stagedApproval" data-pp="1"' + (p.stagedApproval ? " checked" : "") + "> Ask for approval in two gates</label>" + ta("g1", "gate1", "Gate 1", p.gate1) + ta("g2", "gate2", "Gate 2", p.gate2) + ta("stop", "stopRule", "Stop rule", p.stopRule) +
      '<h3>Compliance checklist (not legal advice)</h3><p class="hint">Tick what you will commit to. Ticked items show in the proposal under rights and terms.</p><div class="checks" id="pp-comp"></div>' +
      '<h3>Backup creators</h3><p class="hint">Tick up to five. If none, the proposal suggests the three best fits.</p><div id="pp-bk"></div>' +
      '<h3>Deliverables, terms, risk and next step</h3>' + ta("deliv", "deliverables", "Deliverables", p.deliverables) + ta("terms", "terms", "Rights and terms", p.terms) + ta("risk", "risk", "Risk and backups", p.risk) + ta("next", "next", "Next step", p.next) +
      '<div class="row" style="margin-top:14px"><button class="btn primary" type="submit">Save proposal</button><button type="button" class="btn" data-act="pp-print">Print / Save as PDF</button><button type="button" class="btn" data-act="pp-download">Download as HTML file</button>' + (!isNew ? (p.campaignId && byId(S.campaigns, p.campaignId) ? '<a class="btn" href="#/campaign/' + esc(p.campaignId) + '">Open campaign</a>' : '<button type="button" class="btn" data-act="pp-to-campaign">Create campaign from this</button>') : "") + '</div></form>' +
      '<div class="card"><h2>Preview</h2><div id="pp-preview"></div></div></div>';
    return h;
  }
  function ppShortHtml() {
    var p = proposalCurrent, b = byId(S.brands, p.brandId), cs = S.creators.slice();
    if (!cs.length) return '<span class="muted small">Add creators first.</span>';
    var rows = cs.map(function (c) {
      var fit = b ? D.creatorFit(b, c) : null, g = D.shortlistGates(c);
      var rc = D.rateCheck(c, S.creators); return { c: c, fit: fit, g: g, rc: rc.status === "high" || rc.status === "low" ? rc : null, sameCity: p.city && D.lc(c.city) === D.lc(p.city) };
    }).sort(function (a, z) { return (z.sameCity ? 1 : 0) - (a.sameCity ? 1 : 0) || (z.fit ? z.fit.score : 0) - (a.fit ? a.fit.score : 0); });
    return '<div class="checks">' + rows.slice(0, 60).map(function (x) {
      return '<label class="check"><input type="checkbox" name="sl_' + esc(x.c.id) + '" data-pp="1"' + (p.shortlistIds.indexOf(x.c.id) >= 0 ? " checked" : "") + "> " + esc(x.c.name) + ' <span class="small muted">' + esc(x.c.city || "no city") + (x.fit ? " · fit " + x.fit.score : "") + (x.g.length ? " · to confirm: " + esc(x.g.join(", ")) : "") + (x.rc ? " · rate: " + esc(x.rc.status) + " vs roster" : "") + "</span></label>";
    }).join("") + "</div>" + (rows.length > 60 ? '<p class="small muted">Showing the top 60 of ' + rows.length + " creators, same city first.</p>" : "");
  }
  function ppScenarioHtml() {
    var p = proposalCurrent;
    return p.scenarios.map(function (sc, i) {
      function n(k, label, extra) { return '<div class="field"><label class="f" for="sc-' + esc(sc.id) + "-" + k + '">' + label + '</label><input type="number" min="0" id="sc-' + esc(sc.id) + "-" + k + '" name="sc:' + esc(sc.id) + ":" + k + '" value="' + esc(sc[k] == null || sc[k] === "" ? "" : sc[k]) + '" data-pp="1"></div>'; }
      return '<div class="deal"><div class="row" style="justify-content:space-between"><b>Scenario ' + (i + 1) + '</b>' + (p.scenarios.length > 1 ? '<button type="button" class="btn sm danger" data-act="pp-sc-del" data-id="' + esc(sc.id) + '">Remove</button>' : "") + '</div><div class="fgrid"><div class="field"><label class="f" for="sc-' + esc(sc.id) + '-name">Name</label><input type="text" id="sc-' + esc(sc.id) + '-name" name="sc:' + esc(sc.id) + ':name" value="' + esc(sc.name) + '" data-pp="1"></div></div>' +
        '<div class="fgrid three">' + n("reels", "Reels per creator") + n("stories", "Stories per creator") + n("posts", "Posts per creator") + n("production", "Production and editing (INR)") + n("paid", "Paid amplification (INR)") + n("rights", "Usage rights (INR)") + n("seeding", "Seeding value: product, meals, stays (INR)") + n("contingencyPct", "Contingency %") + n("agencyFeePct", "Agency fee % (blank = your default " + esc(S.agency.feePct || 0) + ")", "blank") + n("gstPct", "GST % on agency fee and production") + "</div></div>";
    }).join("");
  }
  function ppCompHtml() {
    var p = proposalCurrent;
    return D.complianceChecklist(p).map(function (c) { return '<label class="check"><input type="checkbox" name="comp_' + c.key + '" data-pp="1"' + (c.done ? " checked" : "") + "> <span><b>" + esc(c.label) + "</b>" + (c.key === "tds" && c.applies ? ' <span class="badge b-warm">Applies: seeding in budget</span>' : "") + '<br><span class="small muted">' + esc(c.detail) + "</span></span></label>"; }).join("");
  }
  function ppBackupHtml() {
    var p = proposalCurrent, b = byId(S.brands, p.brandId);
    var pool = S.creators.filter(function (c) { return p.shortlistIds.indexOf(c.id) < 0; }).map(function (c) { return { c: c, f: (b ? D.creatorFit(b, c).score : 0) + (p.city && D.lc(c.city) === D.lc(p.city) ? 20 : 0) }; }).sort(function (a, z) { return z.f - a.f; }).slice(0, 20);
    return pool.length ? '<div class="checks">' + pool.map(function (x) { return '<label class="check"><input type="checkbox" name="bk_' + esc(x.c.id) + '" data-pp="1"' + (p.backupIds.indexOf(x.c.id) >= 0 ? " checked" : "") + "> " + esc(x.c.name) + ' <span class="small muted">' + esc(x.c.city || "no city") + "</span></label>"; }).join("") + "</div>" : '<span class="muted small">No other creators yet.</span>';
  }
  function readProposal() {
    var form = $("#pp-form"); if (!form) return proposalCurrent;
    var f = new FormData(form), p = proposalCurrent;
    ["brandId", "title", "status", "lostReason", "validUntil", "start", "city", "decision", "kpi", "target", "audience", "measurement", "deliverables", "terms", "risk", "next"].forEach(function (k) { if (f.has(k)) p[k] = String(f.get(k) || "").trim(); });
    if (f.has("brandId") || f.has("title")) { p.sections = {}; PP_SECTIONS.forEach(function (o) { p.sections[o[0]] = f.get("sec_" + o[0]) === "on"; });
      p.short = f.get("short") === "on"; p.stagedApproval = f.get("stagedApproval") === "on"; p.rightsUsage = ["organic", "brandorganic", "paid"].indexOf(f.get("rightsUsage")) >= 0 ? f.get("rightsUsage") : "organic"; p.rightsDays = Math.max(0, D.num(f.get("rightsDays")));
      ["gate1", "gate2", "stopRule", "exclusivity", "paymentTerms", "followUpOn", "chosenScenario"].forEach(function (k) { p[k] = String(f.get(k) || "").trim(); });
      p.compliance = {}; D.COMPLIANCE.forEach(function (c) { p.compliance[c.key] = f.get("comp_" + c.key) === "on"; });
      p.backupIds = S.creators.filter(function (c) { return f.get("bk_" + c.id) === "on" && p.shortlistIds.indexOf(c.id) < 0; }).map(function (c) { return c.id; });
      if (p.status === "sent" && !p.sentOn) p.sentOn = today(); if (p.status === "sent" && !p.followUpOn) p.followUpOn = D.addDays(p.sentOn, 3);
      var fuEl = $("#pp-fu"); if (fuEl && fuEl.value !== p.followUpOn) fuEl.value = p.followUpOn; }
    p.caseIds = S.campaigns.filter(function (cp) { return f.get("case_" + cp.id) === "on"; }).map(function (cp) { return cp.id; });
    if ($("#pp-short .checks")) p.shortlistIds = S.creators.filter(function (c) { return f.get("sl_" + c.id) === "on"; }).map(function (c) { return c.id; });
    p.scenarios.forEach(function (sc) {
      ["name"].forEach(function (k) { if (f.has("sc:" + sc.id + ":" + k)) sc[k] = String(f.get("sc:" + sc.id + ":" + k) || "").trim(); });
      ["reels", "stories", "posts", "production", "paid", "rights", "seeding", "contingencyPct", "gstPct"].forEach(function (k) { if (f.has("sc:" + sc.id + ":" + k)) sc[k] = D.num(f.get("sc:" + sc.id + ":" + k)); });
      if (f.has("sc:" + sc.id + ":agencyFeePct")) { var v = String(f.get("sc:" + sc.id + ":agencyFeePct") || "").trim(); sc.agencyFeePct = v === "" ? "" : D.num(v); }
    });
    return p;
  }
  function paras(text) { return String(text || "").split(/\n+/).filter(function (x) { return x.trim(); }).map(function (x) { return "<p>" + esc(x) + "</p>"; }).join(""); }
  function barRows(items, label) {
    var max = items.reduce(function (m, x) { return Math.max(m, x.count); }, 0) || 1;
    return items.map(function (x) { return '<div class="pbar"><span>' + esc(label ? label(x) : x.key) + '</span><div class="progress"><i style="width:' + Math.round(x.count / max * 100) + '%"></i></div><b>' + x.count + "</b></div>"; }).join("");
  }
  function proposalHtml(p) {
    var b = byId(S.brands, p.brandId), sl = proposalCreators(p), n = 0;
    var on = function (k) { return ppOn(p, k); };
    var sec = function (k, title, body) { if (!on(k) || !body) return ""; n++; return '<section class="pp-sec"><h2><span>' + n + "</span>" + esc(title) + "</h2>" + body + "</section>"; };
    var sc = p.scenarios.map(function (x) { return { s: x, r: D.proposalScenario(x, sl, S.agency) }; });
    var real = S.creators.filter(function (c) { return !c.sample; }).length;
    var net = D.networkRollup(S.creators, { city: p.city, includeSample: real === 0 });
    var summary = "<p><b>Decision needed:</b> " + esc(p.decision || "") + (p.validUntil ? " by " + esc(fmtDate(p.validUntil)) : "") + ".</p>" +
      (p.kpi ? '<p><b>One measure of success:</b> ' + esc(p.kpi) + (p.target ? ", target " + esc(p.target) : "") + ".</p>" : "") +
      (sc.length ? '<div class="tiles">' + sc.map(function (x) { return '<div class="tile"><div class="n">' + (x.r.total ? D.fmtINR(x.r.total) : "-") + '</div><div class="l">' + esc(x.s.name || "Scenario") + "</div></div>"; }).join("") + (sl.length ? '<div class="tile"><div class="n">' + sl.length + '</div><div class="l">Creators</div></div>' : "") + "</div>" : "");
    var audience = p.audience ? paras(p.audience) : "";
    var cases = p.caseIds.map(function (id) { return byId(S.campaigns, id); }).filter(Boolean);
    var proof = cases.map(function (cp) {
      var cb = byId(S.brands, cp.brandId), m = D.campaignMetrics(cp);
      var tiles = [[m.views, "Views", D.fmtCompact], [m.reach, "Reached", D.fmtCompact], [m.er, "Engagement of views", function (x) { return (x * 100).toFixed(1) + "%"; }], [m.clicks, "Link clicks", D.fmtCompact], [m.sales, "Sales", D.fmtINR], [m.cpm, "Cost / 1K views", D.fmtINR]].filter(function (x) { return x[0] != null && x[0] > 0; });
      var links = (cp.postLinks || []).map(D.safeHttp).filter(Boolean);
      return '<div class="pp-case"><h3>' + esc(cp.title) + (cb ? ' <span class="muted">for ' + esc(cb.name) + "</span>" : "") + "</h3>" + (tiles.length ? '<div class="tiles">' + tiles.map(function (x) { return '<div class="tile"><div class="n">' + x[2](x[0]) + '</div><div class="l">' + x[1] + "</div></div>"; }).join("") + "</div>" : '<p class="muted small">No results entered yet.</p>') +
        (cp.learnings ? "<p>" + esc(cp.learnings) + "</p>" : "") + (cp.quote ? '<p class="pp-quote">"' + esc(cp.quote) + '"</p>' : "") +
        (links.length ? '<p class="small"><b>Live posts:</b> ' + links.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)) + "</a>"; }).join(" · ") + "</p>" : "") + "</div>";
    }).join("");
    var network = net.total ? '<div class="tiles"><div class="tile"><div class="n">' + net.total + '</div><div class="l">Creators</div></div><div class="tile"><div class="n">' + net.byCity.length + '</div><div class="l">Cities</div></div><div class="tile"><div class="n">' + net.verifiedPct + '%</div><div class="l">With stats entered</div></div>' + (net.avgEr != null ? '<div class="tile"><div class="n">' + (net.avgEr * 100).toFixed(1) + '%</div><div class="l">Avg engagement</div></div>' : "") + "</div>" +
      (p.city ? '<p><b>In ' + esc(p.city) + ":</b> " + net.inCity + " creator" + (net.inCity === 1 ? "" : "s") + ".</p>" : "") +
      '<div class="pp-cols"><div><h4>Categories</h4>' + barRows(net.byCategory.slice(0, 8)) + '</div><div><h4>Cities</h4>' + barRows(net.byCity.slice(0, 8)) + '</div><div><h4>Reach tiers</h4>' + barRows(net.byTier, function (x) { return x.label; }) + "</div></div>" +
      (net.byLanguage.length ? '<p class="small"><b>Languages:</b> ' + net.byLanguage.slice(0, 8).map(function (x) { return esc(x.key) + " (" + x.count + ")"; }).join(", ") + "</p>" : "") +
      '<p class="small muted">A creator with two categories is counted in both. Engagement averages only the ' + net.verified + " creators with stats entered.</p>" : "";
    var shortlist = sl.length ? '<div class="tablewrap"><table><thead><tr><th>Creator</th><th>City</th><th>Categories</th><th>Followers</th><th>Engagement</th>' + (b ? "<th>Fit</th>" : "") + "<th>To confirm</th></tr></thead><tbody>" + sl.map(function (c) {
      var er = D.engagementRate(c), g = D.shortlistGates(c).map(function (x) { return D.GATE_LABEL[x] || x; });
      return "<tr><td><b>" + esc(c.name) + "</b>" + (c.handle ? '<div class="small muted">@' + esc(c.handle) + "</div>" : "") + "</td><td>" + esc(c.city || "-") + "</td><td>" + esc((c.niche || []).map(titleCase).join(", ") || "-") + "</td><td>" + (D.num(c.followers) ? D.fmtCompact(c.followers) : "-") + "</td><td>" + (er == null ? "-" : (er * 100).toFixed(1) + "%") + "</td>" + (b ? "<td>" + D.creatorFit(b, c).score + "</td>" : "") + '<td class="small">' + (g.length ? esc(g.join("; ")) : "Ready") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : "";
    var deliverables = paras(p.deliverables) + (sc.length ? "<ul>" + sc.map(function (x) { var s = x.s, bits = []; if (D.num(s.reels)) bits.push(D.num(s.reels) + " Reel" + (D.num(s.reels) === 1 ? "" : "s")); if (D.num(s.stories)) bits.push(D.num(s.stories) + " Stor" + (D.num(s.stories) === 1 ? "y" : "ies")); if (D.num(s.posts)) bits.push(D.num(s.posts) + " post" + (D.num(s.posts) === 1 ? "" : "s")); return "<li><b>" + esc(s.name || "Scenario") + ":</b> " + (bits.join(", ") || "none set") + " per creator</li>"; }).join("") + "</ul>" : "");
    var tl = D.proposalTimeline(p.start);
    var timeline = tl.length ? '<div class="tablewrap"><table><thead><tr><th>Date</th><th>Step</th><th></th></tr></thead><tbody>' + tl.map(function (x) { return "<tr><td>" + esc(fmtDate(x.date)) + "</td><td>" + esc(x.label) + '</td><td class="small muted">' + esc(x.note) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="muted small">Add a start date to see the timeline.</p>';
    var keys = ["creators", "production", "paid", "rights", "seeding", "agency", "contingency", "gst"];
    var commercials = sc.length ? '<div class="tablewrap"><table><thead><tr><th></th>' + sc.map(function (x) { return "<th>" + esc(x.s.name || "Scenario") + "</th>"; }).join("") + "</tr></thead><tbody>" + keys.filter(function (k) { return k === "creators" || k === "agency" || sc.some(function (x) { return x.r.lines.filter(function (l) { return l.key === k; })[0].amount > 0; }); }).map(function (k) {
      return "<tr><td>" + esc(sc[0].r.lines.filter(function (l) { return l.key === k; })[0].label) + "</td>" + sc.map(function (x) { var a = x.r.lines.filter(function (l) { return l.key === k; })[0].amount; return "<td>" + (a ? D.fmtINR(a) : "-") + "</td>"; }).join("") + "</tr>";
    }).join("") + "<tr><td><b>Total</b></td>" + sc.map(function (x) { return "<td><b>" + D.fmtINR(x.r.total) + "</b></td>"; }).join("") + "</tr></tbody></table></div>" + '<p class="small muted">Creator fees use each creator\'s rate card. Each line is shown separately so you can compare it with any other quote.</p>' : "";
    var bm = D.rateBenchmarks(S.creators), bk = Object.keys(bm);
    var rateCard = bk.length ? '<div class="tablewrap"><table><thead><tr><th>Reach tier</th><th>Creators rated</th><th>Lowest Reel</th><th>Typical Reel</th><th>Highest Reel</th></tr></thead><tbody>' + D.TIERS.filter(function (t) { return bm[t[0]]; }).map(function (t) { var x = bm[t[0]]; return "<tr><td>" + esc(t[1]) + "</td><td>" + x.n + "</td><td>" + D.fmtINR(x.min) + "</td><td>" + D.fmtINR(x.median) + "</td><td>" + D.fmtINR(x.max) + "</td></tr>"; }).join("") + '</tbody></table></div><p class="small muted">Taken from this agency\'s own roster. Rates exclude GST. A tier needs three rated creators to appear.</p>' : "";
    var usageLabel = { organic: "Creator's page only", brandorganic: "Brand's own pages (organic)", paid: "Paid ads and whitelisting" }[p.rightsUsage];
    var rightsTable = '<div class="tablewrap"><table><tbody><tr><td>Usage</td><td>' + esc(usageLabel) + (p.rightsUsage !== "organic" && p.rightsDays ? " for " + p.rightsDays + " days after go-live" : "") + "</td></tr>" + (p.exclusivity ? "<tr><td>Exclusivity</td><td>" + esc(p.exclusivity) + "</td></tr>" : "") + (p.paymentTerms ? "<tr><td>Payment terms</td><td>" + esc(p.paymentTerms) + "</td></tr>" : "") + "</tbody></table></div>";
    var ticked = D.complianceChecklist(p).filter(function (c) { return c.done; });
    var commit = ticked.length ? "<p><b>Compliance commitments</b></p><ul>" + ticked.map(function (c) { return "<li>" + esc(c.label) + "</li>"; }).join("") + "</ul>" : "";
    var backups = "";
    if (p.backupIds.length) { var chosenB = p.backupIds.map(function (id) { return byId(S.creators, id); }).filter(Boolean); if (chosenB.length) backups = '<p><b>Backups ready:</b> ' + chosenB.map(function (c) { return esc(c.name) + (c.city ? " (" + esc(c.city) + ")" : ""); }).join(", ") + ".</p>"; }
    else if (b) { var pool = S.creators.filter(function (c) { return p.shortlistIds.indexOf(c.id) < 0 && c.status === "onboarded" && !D.creatorFit(b, c).excluded; }).map(function (c) { return { c: c, f: D.creatorFit(b, c).score + (p.city && D.lc(c.city) === D.lc(p.city) ? 20 : 0) }; }).sort(function (a, z) { return z.f - a.f; }).slice(0, 3);
      if (pool.length) backups = '<p><b>Backups ready:</b> ' + pool.map(function (x) { return esc(x.c.name) + (x.c.city ? " (" + esc(x.c.city) + ")" : ""); }).join(", ") + ".</p>"; }
    var gates = p.stagedApproval ? "<ul>" + [p.gate1, p.gate2].filter(Boolean).map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ul>" + (p.stopRule ? "<p><b>Stop rule:</b> " + esc(p.stopRule) + "</p>" : "") : "";
    var nextHtml = paras(p.next) + gates + (p.validUntil ? '<p><b>This proposal is valid until ' + esc(fmtDate(p.validUntil)) + ".</b></p>" : "");
    var head = '<div class="pp-cover"><div class="pp-ag">' + esc(S.agency.name || "Your agency") + "</div><h1>" + esc(p.title || "Influencer campaign proposal") + "</h1><p>" + (b ? "Prepared for " + esc(b.name) + " · " : "") + esc(fmtDate(p.createdAt || today())) + (S.agency.owner ? " · " + esc(S.agency.owner) : "") + "</p></div>";
    return '<div class="pp-doc">' + head + sec("summary", "Decision summary", summary) + sec("audience", "Brand and audience", audience) + sec("proof", "Campaign proof", proof) + sec("network", "Creator network", network) + sec("shortlist", "Proposed shortlist", shortlist) + sec("deliverables", "Deliverables", deliverables) + sec("timeline", "Timeline", timeline) + sec("commercials", "Commercials", commercials) + sec("ratecard", "Rate card by tier", rateCard) + sec("measurement", "Measurement", paras(p.measurement)) + sec("terms", "Rights and terms", rightsTable + paras(p.terms) + commit) + sec("risk", "Risk and backups", paras(p.risk) + backups) + sec("next", "Next step", nextHtml) + "</div>";
  }
  function renderProposalPreview() {
    var el = $("#pp-preview"); if (!el || !proposalCurrent) return;
    var p = readProposal(), sl = proposalCreators(p), iss = D.proposalIssues(p, S.creators);
    var box = $("#pp-issues"); if (box) box.innerHTML = iss.length ? '<div class="notice"><b>Before you send</b><ul>' + iss.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul></div>" : '<div class="notice ok"><b>Ready to send.</b> Every check passes.</div>';
    el.innerHTML = proposalHtml(p);
  }
  function bindProposal() { if (!proposalCurrent) return; var a = $("#pp-short"), b = $("#pp-sc"), c = $("#pp-comp"), k = $("#pp-bk"); if (a) a.innerHTML = ppShortHtml(); if (b) b.innerHTML = ppScenarioHtml(); if (c) c.innerHTML = ppCompHtml(); if (k) k.innerHTML = ppBackupHtml(); renderProposalPreview(); }
  function campaignDraft() {
    var q = route().query, b = q.get("b");
    return { id: D.uid("cp"), brandId: b && byId(S.brands, b) ? b : "", title: "", creatorIds: [], budget: "", start: "", end: "", results: {}, postLinks: [], quote: "", learnings: "", deals: {}, baseUrl: "", window: 14, tieBreaker: "code", clientReview: false, backupIds: [], headline: "views", reportSent: "", renewalDone: false, type: "", openingDate: "" };
  }
  function readCampaign() {
    var form = $("#cp-form"); if (!form) return campaignCurrent;
    var f = new FormData(form), cp = campaignCurrent;
    cp.brandId = f.get("brandId") || ""; cp.title = String(f.get("title") || "").trim(); cp.start = f.get("start") || ""; cp.end = f.get("end") || ""; cp.budget = D.num(f.get("budget"));
    cp.creatorIds = S.creators.filter(function (c) { return f.get("cr_" + c.id) === "on"; }).map(function (c) { return c.id; });
    ["reach", "views", "likes", "comments", "saves", "shares", "clicks", "sales"].forEach(function (k) { cp.results[k] = D.num(f.get(k)); });
    cp.postLinks = String(f.get("postLinks") || "").split(/\s+/).map(D.safeHttp).filter(Boolean).slice(0, 12);
    cp.quote = String(f.get("quote") || "").trim(); cp.learnings = String(f.get("learnings") || "").trim();
    cp.baseUrl = String(f.get("baseUrl") || "").trim(); cp.window = Math.max(1, D.num(f.get("window")) || 14); cp.tieBreaker = f.get("tieBreaker") === "link" ? "link" : "code"; cp.clientReview = f.get("clientReview") === "on";
    cp.backupIds = S.creators.filter(function (c) { return f.get("bk_" + c.id) === "on" && cp.creatorIds.indexOf(c.id) < 0; }).map(function (c) { return c.id; });
    cp.type = D.campaignType(f.get("type")) ? f.get("type") : ""; cp.openingDate = f.get("openingDate") || ""; cp.headline = f.get("headline") || "views"; cp.reportSent = f.get("reportSent") || ""; cp.renewalDone = f.get("renewalDone") === "on";
    readDeals(cp, f);
    return cp;
  }
  function renderCampaignPreview() {
    var el = $("#cp-preview"); if (!el) return;
    var cp = readCampaign(), b = byId(S.brands, cp.brandId), m = D.campaignMetrics(cp);
    var cs = cp.creatorIds.map(function (id) { return byId(S.creators, id); }).filter(Boolean);
    var tiles = [[m.views, "Views", D.fmtCompact], [m.reach, "Reached", D.fmtCompact], [m.engagements, "Engagements", D.fmtCompact], [m.er, "Engagement of views", function (x) { return (x * 100).toFixed(1) + "%"; }], [m.cpm, "Cost / 1K views", D.fmtINR], [m.cpc, "Cost / click", D.fmtINR], [m.roas, "Sales / spend", function (x) { return x.toFixed(1) + "x"; }]]
      .filter(function (t) { return t[0] != null && t[0] > 0; });
    el.innerHTML = '<div class="tiles">' + (tiles.length ? tiles.map(function (t) { return '<div class="tile"><div class="n">' + t[2](t[0]) + '</div><div class="l">' + t[1] + "</div></div>"; }).join("") : '<div class="muted">Enter results to see numbers.</div>') + '</div><pre class="copy" id="cp-text"></pre><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="print">Print / Save as PDF</button><button class="btn" data-act="cp-copy">Copy text</button></div>';
    $("#cp-text").textContent = D.caseStudyText(cp, b, cs, S.agency);
    renderCampaignExtras();
  }
  function renderTypePanel() {
    var el = $("#cp-typepanel"); if (!el || !campaignCurrent) return;
    var cp = readCampaign(), t = D.campaignType(cp.type);
    if (!t) { el.innerHTML = '<p class="hint">Pick a campaign type to see the suggested deliverables, a checklist and a brief template.</p>'; return; }
    var vs = D.visitSummary(cp), tl = (cp.type === "opening" || cp.type === "event") ? D.openingTimeline(cp.openingDate) : [];
    el.innerHTML = '<div class="notice"><b>' + esc(t.label) + "</b><br>" + esc(t.what) + '<div class="small" style="margin-top:6px"><b>Suggested deliverables:</b> ' + esc(t.deliver) + "<br><b>Watch:</b> " + esc(t.kpi) + '</div><ul class="small" style="margin:8px 0 0 18px">' + t.check.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul></div>" +
      (t.visits && vs.total ? '<p class="small"><b>Visits:</b> ' + vs.confirmed + " confirmed, " + vs.attended + " attended, " + vs.noshow + " no-show" + (vs.turnoutPct == null ? "" : " (turnout " + vs.turnoutPct + "%)") + "</p>" : "") +
      (tl.length ? '<h3>Timeline from the date</h3><ul class="small" style="margin:0 0 10px 18px">' + tl.map(function (r) { return "<li><b>" + esc(fmtDate(r.date)) + "</b>: " + esc(r.text) + "</li>"; }).join("") + "</ul>" : (cp.type === "opening" || cp.type === "event" ? '<p class="hint">Add the opening or event date to get a day-by-day timeline.</p>' : ""));
  }
  function bindCampaign() { renderDeals(); renderTypePanel(); renderCampaignPreview(); }

  /* ---------------------------------------------------------------- brand page: contacts, outreach cadence, onboarding, brief */
  function printSection(sel) {
    var el = $(sel); if (!el) return;
    document.body.classList.add("printing"); el.classList.add("print-target");
    var done = function () { document.body.classList.remove("printing"); el.classList.remove("print-target"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done); window.print();
  }
  function extLink(url, label, cls) { return url ? '<a class="' + (cls || "btn sm") + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + "</a>" : ""; }
  function contactLinks(c, text, subject) {
    return extLink(D.waLink(c.phone, text), "WhatsApp") + extLink(D.mailLink(c.email, subject || "", text || ""), "Email") + (c.handle ? extLink(D.socialUrl("instagram", c.handle), "Instagram") : "") + (c.linkedin ? extLink(D.socialUrl("linkedin", c.linkedin), "LinkedIn") : "");
  }
  function viewBrand(r) {
    var b = byId(S.brands, r.id);
    if (!b) return '<div class="empty"><h3>Brand not found</h3><a class="btn" href="#/pipeline">Back to pipeline</a></div>';
    var t = today(), cs = D.cadenceState(b, t), op = D.onboardProgress(b), hist = D.brandCreatorHistory(b, S.campaigns, S.creators);
    var cps = S.campaigns.filter(function (c) { return c.brandId === b.id; });
    var igUrl = b.handle ? D.socialUrl("instagram", b.handle) : "";
    var h = '<div class="page-head"><div><h1>' + avatar(b, "logo", "xl") + esc(b.name) + sampleBadge(b) + "</h1><p>" + esc(D.categoryLabel(b.category)) + (b.city ? " · " + esc(b.city) : "") + " · " + D.STAGE_LABEL[b.stage] +
      (b.doNotContact ? ' · <span class="badge b-hot">Do not contact</span>' : "") + "</p>" + (b.trigger ? '<p class="small"><b>Why now:</b> ' + esc(b.trigger) + "</p>" : "") + socialBtns(b, false, "brand") + '</div><div class="row no-print"><a class="btn" href="#/pipeline">Back</a><button class="btn" data-act="brand-edit" data-id="' + esc(b.id) + '">Edit</button><a class="btn primary" href="#/proposal/new?b=' + esc(b.id) + '">New proposal</a><a class="btn" href="#/pitch?b=' + esc(b.id) + '" data-act="to-pitch" data-id="' + esc(b.id) + '">Match creators</a><button class="btn" data-act="campaign-from" data-id="' + esc(b.id) + '">Add campaign</button></div></div>';
    h += '<div class="grid g2">';
    /* contacts */
    h += '<div class="card"><div class="row" style="justify-content:space-between"><h2>Contacts</h2><button class="btn sm no-print" data-act="contact-new" data-id="' + esc(b.id) + '">Add contact</button></div>' +
      ((b.contacts || []).length ? b.contacts.map(function (c) {
        return '<div class="crow"><div><b>' + esc(c.name || "Unnamed") + "</b>" + (c.role ? ' <span class="chip plain">' + esc(c.role) + "</span>" : "") + (c.primary ? ' <span class="badge b-ok">Decision-maker</span>' : "") + (c.optOut ? ' <span class="badge b-hot">Opted out</span>' : "") +
          '<div class="small muted">' + [c.phone, c.email, c.handle ? "@" + String(c.handle).replace(/^@/, "") : ""].filter(Boolean).map(esc).join(" · ") + '</div></div><div class="row no-print">' + (c.optOut ? "" : contactLinks(c)) +
          '<button class="btn sm" data-act="contact-edit" data-id="' + esc(b.id) + '" data-cid="' + esc(c.id) + '">Edit</button></div></div>';
      }).join("") : '<p class="muted">No contacts yet. Add the decision-maker and one day-to-day person.</p>') +
      '<p class="hint">Reach the person who signs, and keep a second contact so the deal does not stall. Record only what you need and where you found it.</p></div>';
    /* sequence */
    h += '<div class="card"><h2>Outreach sequence</h2><div class="steps">' + D.CADENCE.map(function (s, i) {
      var tc = (b.touches || [])[i], cls = tc ? "done" : (!cs.done && cs.step === i ? "next" : "todo");
      var note = tc ? "Sent " + fmtDate(tc.date) + " via " + esc(D.CHANNELS[tc.channel] || tc.channel) : (cls === "next" ? (cs.started ? '<span class="' + (cs.overdue ? "due" : "") + '">Due ' + relDay(cs.due) + "</span>" : "Not started") : "Day " + s.day);
      return '<div class="step ' + cls + '"><span class="dot">' + (tc ? "&#10003;" : i + 1) + "</span><div><b>" + s.label + '</b><div class="small muted">' + note + "</div></div></div>";
    }).join("") + "</div>" +
      (cs.done ? '<p class="small muted">' + esc(cs.reason) + ".</p>" : '<div class="row no-print" style="margin-top:10px"><button class="btn primary" data-act="touch-open" data-id="' + esc(b.id) + '" data-key="' + cs.key + '">' + (cs.started ? "Open: " : "Start: ") + cs.label + "</button></div>") +
      '<div class="row no-print" style="margin-top:8px"><button class="btn sm" data-act="touch-open" data-id="' + esc(b.id) + '" data-key="yes">Message after a yes</button><button class="btn sm ' + (b.doNotContact ? "" : "danger ghost") + '" data-act="dnc-toggle" data-id="' + esc(b.id) + '">' + (b.doNotContact ? "Allow contact again" : "Mark do not contact") + "</button></div>" +
      '<p class="hint">Day 1, 3, 7 and 12. The sequence stops when the brand replies. Marking a message as sent sets the next follow-up date.</p>' +
      ((b.touches || []).length ? '<h3>Touches</h3><div class="small">' + b.touches.slice().reverse().map(function (x) { return '<div style="padding:4px 0;border-bottom:1px solid var(--line)"><b>' + fmtDate(x.date) + "</b> · " + esc(D.CHANNELS[x.channel] || x.channel) + (x.note ? " · " + esc(x.note) : "") + "</div>"; }).join("") + "</div>" : "") + "</div>";
    /* onboarding */
    h += '<div class="card"><h2>Client onboarding</h2><div class="progress" style="margin-bottom:10px"><i style="width:' + op.pct + '%"></i></div><div class="small muted" style="margin-bottom:8px">' + op.done + " of " + op.total + " steps done</div>" +
      D.ONBOARD_STEPS.map(function (s) {
        var o = (b.onboarding || {})[s.key] || {};
        return '<div class="obrow"><label class="check"><input type="checkbox" data-change="ob-check" data-id="' + esc(b.id) + '" data-key="' + s.key + '"' + (o.done ? " checked" : "") + '> <span><b>' + esc(s.label) + '</b><span class="small muted" style="display:block">' + esc(s.hint) + '</span></span></label><input type="date" class="inl" data-change="ob-due" data-id="' + esc(b.id) + '" data-key="' + s.key + '" value="' + esc(o.due || "") + '" aria-label="Due date for ' + esc(s.label) + '"></div>';
      }).join("") + "</div>";
    /* history + campaigns */
    h += '<div class="card"><h2>Creators and campaigns</h2>' + (cps.length ? cps.map(function (cp) { return '<div style="padding:6px 0;border-bottom:1px solid var(--line)"><a href="#/campaign/' + esc(cp.id) + '"><b>' + esc(cp.title) + '</b></a> <span class="small muted">' + (cp.start ? fmtDate(cp.start) : "") + "</span></div>"; }).join("") : '<p class="muted">No campaigns yet.</p>') +
      "<h3>Creators who already know this brand</h3>" + (hist.length ? hist.map(function (x) { return '<div class="who" style="padding:5px 0">' + avatar(x.creator, "photo", "sm") + '<div><a href="#/creator/' + esc(x.creator.id) + '"><b>' + esc(x.creator.name) + '</b></a><div class="small muted">' + esc(x.why) + "</div></div></div>"; }).join("") + '<p class="hint">A creator who already posts for this brand is a warm way in.</p>' : '<p class="muted small">None yet. Add the brand to a creator\'s past partners to track this.</p>') + "</div>";
    h += "</div>";
    /* brief */
    var br = b.brief || {};
    h += '<div class="split" style="margin-top:16px"><form id="brief-form" class="card no-print" data-id="' + esc(b.id) + '" novalidate><h2>Creator brief</h2>' + D.BRIEF_FIELDS.map(function (f) {
      return '<div class="field"><label class="f" for="bf_' + f[0] + '">' + f[1] + '</label><textarea id="bf_' + f[0] + '" name="' + f[0] + '" data-brief="1" rows="2">' + esc(br[f[0]] || "") + "</textarea></div>";
    }).join("") + '<button class="btn primary" type="submit">Save brief</button></form><div class="card" id="brief-doc"><h2>Brief preview</h2><pre class="copy" id="brief-pre"></pre><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="brief-print">Print / Save as PDF</button><button class="btn" data-act="brief-copy" data-id="' + esc(b.id) + '">Copy brief</button></div></div></div>';
    return h;
  }
  function readBrief() {
    var f = $("#brief-form"); if (!f) return null; var o = {};
    D.BRIEF_FIELDS.forEach(function (x) { o[x[0]] = String(f.elements[x[0]].value || "").trim(); });
    return o;
  }
  function renderBriefPreview() {
    var pre = $("#brief-pre"), form = $("#brief-form"); if (!pre || !form) return;
    var b = byId(S.brands, form.getAttribute("data-id")); if (!b) return;
    pre.textContent = D.briefText(b, S.agency, readBrief());
  }
  function contactModal(b, c) {
    c = c || { primary: !(b.contacts || []).length };
    openModal('<h2>' + (c.id ? "Edit contact" : "Add contact") + '</h2><form id="contact-form" data-id="' + esc(b.id) + '" data-cid="' + esc(c.id || "") + '" novalidate><div id="form-errs"></div><div class="fgrid">' +
      '<div class="field"><label class="f" for="ct-n">Name *</label><input type="text" id="ct-n" name="name" value="' + esc(c.name) + '"></div><div class="field"><label class="f" for="ct-r">Role</label><input type="text" id="ct-r" name="role" value="' + esc(c.role) + '" placeholder="Owner, GM, marketing"></div>' +
      '<div class="field"><label class="f" for="ct-p">WhatsApp or phone</label><input type="text" id="ct-p" name="phone" value="' + esc(c.phone) + '" inputmode="tel"></div><div class="field"><label class="f" for="ct-e">Email</label><input type="email" id="ct-e" name="email" value="' + esc(c.email) + '"></div>' +
      '<div class="field"><label class="f" for="ct-h">Instagram handle</label><input type="text" id="ct-h" name="handle" value="' + esc(c.handle) + '"></div><div class="field"><label class="f" for="ct-li">LinkedIn (profile link or name)</label><input type="text" id="ct-li" name="linkedin" value="' + esc(c.linkedin) + '" placeholder="linkedin.com/in/name"></div><div class="field"><label class="f" for="ct-s">Where you found this contact</label><input type="text" id="ct-s" name="source" value="' + esc(c.source) + '" placeholder="Brand bio, website, referral"></div></div>' +
      '<div class="checks"><label class="check"><input type="checkbox" name="primary"' + (c.primary ? " checked" : "") + '> Decision-maker (main contact)</label><label class="check"><input type="checkbox" name="optOut"' + (c.optOut ? " checked" : "") + '> Asked not to be contacted</label></div>' +
      '<div class="foot">' + (c.id ? '<button type="button" class="btn danger ghost" data-act="contact-del" data-id="' + esc(b.id) + '" data-cid="' + esc(c.id) + '">Remove</button>' : "") + '<button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save contact</button></div></form>');
  }
  function submitContact(f) {
    var b = byId(S.brands, f.getAttribute("data-id")), fd = new FormData(f), cid = f.getAttribute("data-cid"); if (!b) return;
    var o = { name: String(fd.get("name") || "").trim(), role: String(fd.get("role") || "").trim(), phone: String(fd.get("phone") || "").trim(), email: String(fd.get("email") || "").trim(), handle: String(fd.get("handle") || "").replace(/^@/, "").trim(), linkedin: String(fd.get("linkedin") || "").trim(), source: String(fd.get("source") || "").trim(), primary: fd.get("primary") === "on", optOut: fd.get("optOut") === "on" };
    var errs = []; if (!o.name) errs.push("Name is required."); if (o.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email)) errs.push("Email looks invalid.");
    if (errs.length) return showErrs(errs);
    b.contacts = b.contacts || [];
    var c = cid ? byId(b.contacts, cid) : null;
    if (c) Object.assign(c, o); else { c = Object.assign({ id: D.uid("ct") }, o); b.contacts.push(c); }
    if (o.primary) b.contacts.forEach(function (x) { x.primary = x.id === c.id; });
    else if (!b.contacts.some(function (x) { return x.primary; })) b.contacts[0].primary = true;
    D.syncPrimary(b); save(); closeModal(); render(); toast("Contact saved");
  }
  function touchModal(b, key, state) {
    state = state || { channel: "instagram", proof: "", kind: "dm" };
    var msgs = D.touchMessages(b, S.agency, { proof: state.proof }), m = msgs[key] || msgs.first, pc = D.primaryContact(b);
    var text = state.kind === "email" ? m.email : m.dm;
    var stepIdx = D.CADENCE.map(function (s) { return s.key; }).indexOf(key);
    openModal('<h2>' + esc(m.label) + " for " + esc(b.name) + "</h2>" +
      (b.doNotContact || pc.optOut ? '<div class="callout bad" role="alert">This brand or contact is marked do not contact. Do not send this.</div>' : "") +
      '<div class="row" style="margin-bottom:10px"><label class="check"><input type="radio" name="kind" value="dm"' + (state.kind === "dm" ? " checked" : "") + '> Short message (DM or WhatsApp)</label><label class="check"><input type="radio" name="kind" value="email"' + (state.kind === "email" ? " checked" : "") + '> Email</label></div>' +
      (key === "first" || key === "proof" ? '<div class="field"><label class="f" for="tm-proof">One proof point (optional)</label><input type="text" id="tm-proof" value="' + esc(state.proof) + '" placeholder="We got 18K views for a Jabalpur cafe with 3 local creators"><div class="hint">Use a real result only. If you have none yet, leave it blank.</div></div>' : "") +
      (state.kind === "email" ? '<div class="small muted">Subject: ' + esc(m.emailSubject) + "</div>" : "") +
      '<pre class="copy" id="tm-text"></pre><p class="hint">Edit before sending: add one detail only you would know. Personal messages get replies.</p>' +
      '<div class="field"><label class="f" for="tm-ch">Sent via</label><select id="tm-ch">' + Object.keys(D.CHANNELS).map(function (k) { return '<option value="' + k + '"' + (state.channel === k ? " selected" : "") + ">" + D.CHANNELS[k] + "</option>"; }).join("") + "</select></div>" +
      '<div class="row no-print">' + contactLinks(pc, text, m.emailSubject) + '<button class="btn" id="tm-copy">Copy</button></div>' +
      '<div class="foot"><button class="btn" data-act="close">Close</button>' + (stepIdx >= 0 ? '<button class="btn primary" id="tm-sent">Mark as sent</button>' : "") + "</div>");
    $("#tm-text").textContent = text;
    $$('input[name=kind]').forEach(function (r) { r.onchange = function () { touchModal(b, key, { channel: $("#tm-ch").value, proof: ($("#tm-proof") || {}).value || state.proof, kind: r.value }); }; });
    var pf = $("#tm-proof"); if (pf) pf.onchange = function () { touchModal(b, key, { channel: $("#tm-ch").value, proof: pf.value, kind: state.kind }); };
    $("#tm-copy").onclick = function () { copyText(text, "Message copied"); };
    var sent = $("#tm-sent"); if (sent) sent.onclick = function () {
      if (b.doNotContact || pc.optOut) { toast("Marked do not contact.", true); return; }
      var st = D.applyTouch(b, $("#tm-ch").value, "", today()); save(); closeModal(); render();
      toast(st.done ? "Marked as sent. Sequence finished." : "Marked as sent. Next: " + st.label + " " + relDay(st.due) + ".");
    };
  }

  /* campaign deals */
  function renderDeals() {
    var el = $("#cp-deals"); if (!el || !campaignCurrent) return;
    var cp = campaignCurrent; cp.deals = cp.deals || {}; var tinfo = D.campaignType(cp.type);
    if (!cp.creatorIds.length) { el.innerHTML = ""; return; }
    function fld(id, k, label, type, val, extra) { return '<div class="field"><label class="f" for="dl-' + esc(id) + "-" + k + '">' + label + '</label><input type="' + type + '" id="dl-' + esc(id) + "-" + k + '" name="dl:' + esc(id) + ":" + k + '" value="' + esc(val == null ? "" : val) + '" data-cp="1"' + (extra || "") + "></div>"; }
    function chk(id, k, label, on) { return '<label class="check"><input type="checkbox" name="dl:' + esc(id) + ":" + k + '" data-cp="1"' + (on ? " checked" : "") + "> " + label + "</label>"; }
    el.innerHTML = '<h3>Deals, delivery and payments</h3><div id="cp-issues"></div>' + cp.creatorIds.map(function (id) {
      var c = byId(S.creators, id); if (!c) return "";
      var x = cp.deals[id] || {}, st = D.dealStage(x);
      return '<div class="deal"><div class="who">' + avatar(c, "photo", "sm") + "<b>" + esc(c.name) + '</b> <button type="button" class="btn sm" data-act="cp-brief" data-id="' + esc(id) + '">Copy brief</button> <span class="badge ' + (c.checklist && c.checklist.consent ? "b-ok" : "b-warm") + '">' + (c.checklist && c.checklist.consent ? "Consent to share profile" : "No consent recorded") + '</span></div>' +
        '<div class="fgrid three"><div class="field"><label class="f" for="dl-' + esc(id) + '-dealType">Deal type</label><select id="dl-' + esc(id) + '-dealType" name="dl:' + esc(id) + ':dealType" data-cp="1">' + D.DEAL_TYPES.map(function (o) { return '<option value="' + o[0] + '"' + (D.dealTypeOf(x) === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" + (tinfo && tinfo.visits ? '<div class="field"><label class="f" for="dl-' + esc(id) + '-visitStatus">Visit status</label><select id="dl-' + esc(id) + '-visitStatus" name="dl:' + esc(id) + ':visitStatus" data-cp="1">' + D.VISIT_STATUS.map(function (o) { return '<option value="' + o[0] + '"' + ((x.visitStatus || "") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" + fld(id, "visitDate", "Visit date", "date", x.visitDate || "") + fld(id, "visitTime", "Visit time", "text", x.visitTime || "", ' placeholder="7:30 pm"') : "") + '<div class="field"><label class="f" for="dl-' + esc(id) + '-stage">Delivery stage</label><select id="dl-' + esc(id) + '-stage" name="dl:' + esc(id) + ':stage" data-cp="1">' + D.DEAL_STAGES.map(function (o) { return '<option value="' + o[0] + '"' + (st === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" +
        fld(id, "draftDue", "Draft due", "date", x.draftDue || "") + fld(id, "postDue", "Post due", "date", x.postDue || "") + fld(id, "postedOn", "Posted on", "date", x.postedOn || "") + fld(id, "rounds", "Revision rounds", "number", x.rounds || "", ' min="0"') +
        fld(id, "fee", "Fee (INR)", "number", x.fee || "", ' min="0"') + fld(id, "barterItem", "Barter given (stay, meal, product)", "text", x.barterItem || "", ' placeholder="2 nights for 2, dinner for 4"') + fld(id, "barterValue", "Barter value (INR, at your cost or rate card)", "number", x.barterValue || "", ' min="0"') + '<div class="field"><label class="f" for="dl-' + esc(id) + '-usage">Usage rights</label><select id="dl-' + esc(id) + '-usage" name="dl:' + esc(id) + ':usage" data-cp="1">' + Object.keys(D.USAGE).map(function (k) { return '<option value="' + k + '"' + ((x.usage || "none") === k ? " selected" : "") + ">" + D.USAGE[k] + "</option>"; }).join("") + "</select></div>" +
        fld(id, "usageEnd", "Rights end", "date", x.usageEnd || "") + fld(id, "exclusivity", "Exclusivity (who, how long)", "text", x.exclusivity || "") + fld(id, "code", "Promo code", "text", x.code || "") + fld(id, "codeUses", "Code uses", "number", x.codeUses || "", ' min="0"') + fld(id, "adCode", "Partnership ad code", "text", x.adCode || "", ' autocomplete="off"') + "</div>" +
        fld(id, "postUrl", "Post link", "text", x.postUrl || "", ' placeholder="https://"') +
        '<div class="fgrid three">' + fld(id, "tdsPct", "TDS % (check with your accountant)", "number", x.tdsPct == null || x.tdsPct === 0 ? "" : x.tdsPct, ' min="0" max="100" step="0.1"') + fld(id, "invoiceNo", "Creator invoice no.", "text", x.invoiceNo || "") + fld(id, "payDue", "Pay by", "date", x.payDue || "") + "</div>" +
        fld(id, "pauseReason", "Pause reason (leave empty if running)", "text", x.pauseReason || "", ' placeholder="news event, venue closed"') +
        '<div class="checks">' + chk(id, "advancePaid", "Advance paid", x.advancePaid) + (cp.clientReview ? chk(id, "clientOk", "Client approved draft", x.clientOk) : "") + chk(id, "disclosureOk", "Disclosure checked", x.disclosureOk) + chk(id, "gst", "Creator charges 18% GST", x.gst) + chk(id, "paused", "Paused", x.paused) + chk(id, "balancePaid", "Balance paid", x.balancePaid) + chk(id, "checked7", "7-day results recorded", x.checked7) + chk(id, "checked30", "30-day results recorded", x.checked30) + "</div></div>";
    }).join("");
  }
  function readDeals(cp, f) {
    cp.deals = cp.deals || {};
    cp.creatorIds.forEach(function (id) {
      if (!f.has("dl:" + id + ":usage")) return;   // section not drawn yet: keep what is stored
      var x = cp.deals[id] = cp.deals[id] || {}, prev = D.dealStage(x);
      if (f.has("dl:" + id + ":dealType")) x.dealType = D.DEAL_TYPES.some(function (o) { return o[0] === f.get("dl:" + id + ":dealType"); }) ? f.get("dl:" + id + ":dealType") : "";
      if (f.has("dl:" + id + ":visitStatus")) { var vs = f.get("dl:" + id + ":visitStatus"); x.visitStatus = D.VISIT_STATUS.some(function (o) { return o[0] === vs; }) ? vs : ""; x.visitDate = f.get("dl:" + id + ":visitDate") || ""; x.visitTime = String(f.get("dl:" + id + ":visitTime") || "").trim().slice(0, 20); }
      ["barterItem", "exclusivity", "code", "postUrl", "usageEnd", "draftDue", "postDue", "postedOn", "adCode", "invoiceNo", "payDue", "pauseReason"].forEach(function (k) { x[k] = String(f.get("dl:" + id + ":" + k) || "").trim(); });
      x.usage = D.USAGE[f.get("dl:" + id + ":usage")] ? f.get("dl:" + id + ":usage") : "none";
      x.fee = D.num(f.get("dl:" + id + ":fee")); x.barterValue = D.num(f.get("dl:" + id + ":barterValue")); x.codeUses = D.num(f.get("dl:" + id + ":codeUses")); x.rounds = D.num(f.get("dl:" + id + ":rounds")); x.tdsPct = Math.min(100, Math.max(0, D.num(f.get("dl:" + id + ":tdsPct"))));
      ["advancePaid", "clientOk", "disclosureOk", "balancePaid", "gst", "paused", "checked7", "checked30"].forEach(function (k) { if (k === "clientOk" && !cp.clientReview) return; x[k] = f.get("dl:" + id + ":" + k) === "on"; });
      var st = f.get("dl:" + id + ":stage"); x.stage = D.DEAL_STAGES.some(function (o) { return o[0] === st; }) ? st : prev;
      if (x.stage === "changes" && prev !== "changes") x.rounds = (x.rounds || 0) + 1;
      if (x.stage === "posted" && !x.postedOn) x.postedOn = today();
      D.syncStage(x);
    });
  }
  function copyBtn(label, val, cls) { return val ? '<button type="button" class="' + (cls || "btn sm") + '" data-act="val-copy" data-val="' + esc(val) + '">' + label + "</button>" : ""; }
  function renderIssues(cp) {
    var el = $("#cp-issues"); if (!el) return;
    var tot = D.dealTotals(cp), pt = D.payoutTotals(cp), t = today();
    var is = D.dealIssues(cp, t).map(function (i) { i.kind = ""; return i; }).concat(D.deliveryIssues(cp, t), D.visitIssues(cp, t));
    var brand = byId(S.brands, cp.brandId), hasBackup = (cp.backupIds || []).length > 0;
    function nudges(i, c) {
      if (!c || !({ draft: 1, post: 1 }[i.kind] || (i.kind === "review" && (cp.deals[i.id] || {}).clientOk))) return "";
      var k = i.kind === "review" ? "approved" : i.kind, txt = D.nudgeText(k, c, cp, brand && brand.name, S.agency);
      return ' <span class="row" style="display:inline-flex;gap:6px;margin-left:6px">' + extLink(D.waLink(c.phone, txt), "WhatsApp") + copyBtn("Copy message", txt) + (hasBackup && (i.kind === "draft" || i.kind === "post") ? '<button type="button" class="btn sm" data-act="cp-swap" data-from="' + esc(i.id) + '">Swap in a backup</button>' : "") + "</span>";
    }
    var rows = cp.creatorIds.map(function (id) { var c = byId(S.creators, id); return c ? { c: c, x: cp.deals[id] || {}, p: D.payout(cp.deals[id]), kit: D.trackingKit(cp, c, cp.deals[id]) } : null; }).filter(Boolean);
    el.innerHTML = '<div class="tiles"><div class="tile"><div class="n">' + D.fmtINR(tot.fee) + '</div><div class="l">Creator fees</div></div><div class="tile"><div class="n">' + D.fmtINR(tot.paid) + '</div><div class="l">Paid so far</div></div><div class="tile"><div class="n">' + D.fmtINR(tot.due) + '</div><div class="l">Still to pay</div></div>' + (tot.barter ? '<div class="tile"><div class="n">' + D.fmtINR(tot.barter) + '</div><div class="l">Barter given (stays, meals, products)</div></div>' : "") + '</div>' + (tot.barter ? '<p class="small muted">Barter is a real cost to the client and may count as taxable income for the creator. Confirm the treatment with your accountant.</p>' : "") +
      is.map(function (i) { var c = byId(S.creators, i.id); return '<div class="callout ' + (i.level === "bad" ? "bad" : "warn") + '"><b>' + esc(c ? c.name : "Creator") + ":</b> " + esc(i.text) + nudges(i, c) + "</div>"; }).join("") +
      (rows.length ? '<h3>Payout sheet</h3><div class="tablewrap"><table><thead><tr><th>Creator</th><th>Fee</th><th>TDS</th><th>GST</th><th>Net payable</th><th>Invoice</th><th>Pay by</th><th>Status</th></tr></thead><tbody>' + rows.map(function (r) {
        var paid = r.x.balancePaid ? "Paid" : r.x.advancePaid ? "Advance paid" : "Unpaid";
        return "<tr><td>" + esc(r.c.name) + "</td><td>" + D.fmtINR(r.p.fee) + "</td><td>" + (r.p.tds ? D.fmtINR(r.p.tds) : "-") + "</td><td>" + (r.p.gst ? D.fmtINR(r.p.gst) : "-") + "</td><td><b>" + D.fmtINR(r.p.net) + "</b></td><td>" + esc(r.p.invoice || "-") + "</td><td>" + esc(r.x.payDue || "-") + "</td><td>" + paid + "</td></tr>";
      }).join("") + '<tr><td><b>Total</b></td><td>' + D.fmtINR(pt.fee) + "</td><td>" + D.fmtINR(pt.tds) + "</td><td>" + D.fmtINR(pt.gst) + "</td><td><b>" + D.fmtINR(pt.net) + '</b></td><td colspan="3"></td></tr></tbody></table></div><div class="hint">Net payable = fee + GST - TDS. TDS is worked on the fee before GST. Deposit the TDS yourself and keep the creator invoice. Not tax advice.</div>' +
      '<h3>Tracking kit</h3><div class="hint">' + esc(D.attributionRule(cp)) + " " + copyBtn("Copy rule", D.attributionRule(cp)) + '</div><div class="tablewrap"><table><thead><tr><th>Creator</th><th>Tracked link</th><th>QR</th><th>Code</th></tr></thead><tbody>' + rows.map(function (r) {
        return "<tr><td>" + esc(r.c.name) + '</td><td class="small">' + (r.kit.link ? copyBtn("Copy link", r.kit.link) : '<span class="muted">Add a landing page link above</span>') + '</td><td>' + (r.kit.link ? '<button type="button" class="btn sm" data-act="kit-qr" data-id="' + esc(r.c.id) + '">QR code</button>' : "") + "</td><td>" + (r.kit.code ? "<b>" + esc(r.kit.code) + "</b> " + copyBtn("Copy", r.kit.code) : '<span class="muted">No code yet</span>') + "</td></tr>";
      }).join("") + "</tbody></table></div>" : "");
  }
  function renderCampaignExtras() {
    renderIssues(campaignCurrent);
    var el = $("#cp-report"); if (!el) return;
    var cp = campaignCurrent, b = byId(S.brands, cp.brandId), cs = cp.creatorIds.map(function (id) { return byId(S.creators, id); }).filter(Boolean);
    el.textContent = D.clientReportText(cp, b, cs, S.agency);
  }

  /* ---------------------------------------------------------------- dashboard extras */
  function dashboardExtras() {
    var t = today(), after = D.afterCampaign(S.campaigns, t), alerts = [];
    S.campaigns.forEach(function (cp) { D.dealIssues(cp, t).filter(function (i) { return i.level === "bad" || /not paid|ends/.test(i.text); }).forEach(function (i) { alerts.push({ cp: cp, i: i }); }); });
    var late = [], checks = D.resultChecks(S.campaigns, t);
    S.campaigns.forEach(function (cp) { D.deliveryIssues(cp, t).filter(function (i) { return i.kind === "draft" || i.kind === "post" || i.kind === "pause"; }).forEach(function (i) { late.push({ cp: cp, i: i }); }); });
    var exec = (late.length || checks.length) ? '<div class="card" style="margin-top:16px"><h2>Late deliveries and results to record</h2>' + late.slice(0, 8).map(function (x) {
      var c = byId(S.creators, x.i.id); return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>' + esc(c ? c.name : "Creator") + '</b> <span class="small muted">' + esc(x.cp.title) + '</span><div class="small ' + (x.i.level === "bad" ? "due" : "muted") + '">' + esc(x.i.text) + '</div></div><a class="btn sm" href="#/campaign/' + esc(x.cp.id) + '">Open</a></div>';
    }).join("") + checks.slice(0, 8).map(function (x) {
      var c = byId(S.creators, x.id); return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>' + esc(c ? c.name : "Creator") + '</b> <span class="small muted">' + esc(x.cp.title) + '</span><div class="small due">Record the ' + x.day + '-day results (due ' + esc(x.due) + ')</div></div><a class="btn sm" href="#/campaign/' + esc(x.cp.id) + '">Open</a></div>';
    }).join("") + "</div>" : "";
    if (!after.length && !alerts.length) return exec;
    return exec + '<div class="grid g2" style="margin-top:16px"><div class="card"><h2>After the campaign</h2>' + (after.length ? after.slice(0, 6).map(function (x) {
      var b = byId(S.brands, x.cp.brandId);
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>' + esc(b ? b.name : "Brand") + '</b><div class="small ' + (x.kind === "report" ? "due" : "muted") + '">' + (x.kind === "report" ? "Send the report for " : "Propose the next round after ") + esc(x.cp.title) + "</div></div><a class=\"btn sm\" href=\"#/campaign/" + esc(x.cp.id) + '">Open</a></div>';
    }).join("") : '<p class="muted">Nothing waiting.</p>') + '</div><div class="card"><h2>Contract and payment alerts</h2>' + (alerts.length ? alerts.slice(0, 6).map(function (x) {
      var c = byId(S.creators, x.i.id); return '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>' + esc(c ? c.name : "Creator") + '</b> <span class="small muted">' + esc(x.cp.title) + '</span><div class="small ' + (x.i.level === "bad" ? "due" : "muted") + '">' + esc(x.i.text) + "</div></div>";
    }).join("") : '<p class="muted">No open alerts.</p>') + "</div></div>";
  }

  /* feature events (kept apart from the main switch) */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]"); if (!t || !S) return;
    var act = t.getAttribute("data-act"), id = t.getAttribute("data-id"), b = id ? byId(S.brands, id) : null;
    if (act === "touch-open" && b) { e.preventDefault(); touchModal(b, t.getAttribute("data-key") || "first"); }
    else if (act === "contact-new" && b) { e.preventDefault(); contactModal(b); }
    else if (act === "contact-edit" && b) { e.preventDefault(); contactModal(b, byId(b.contacts || [], t.getAttribute("data-cid"))); }
    else if (act === "contact-del" && b) { e.preventDefault(); var cid = t.getAttribute("data-cid"); confirmBox("Remove this contact?", "Remove", function () { b.contacts = (b.contacts || []).filter(function (x) { return x.id !== cid; }); if (b.contacts.length && !b.contacts.some(function (x) { return x.primary; })) b.contacts[0].primary = true; D.syncPrimary(b); save(); closeModal(); render(); toast("Contact removed"); }, true); }
    else if (act === "dnc-toggle" && b) { e.preventDefault(); if (b.doNotContact) { b.doNotContact = false; save(); render(); toast("Contact allowed again"); } else confirmBox("Mark " + b.name + " as do not contact? Outreach messages will be blocked and follow-ups cleared.", "Mark", function () { b.doNotContact = true; b.nextFollowUp = ""; b.history.push(D.stageHistoryEntry("note", "Marked do not contact.", today())); save(); render(); toast("Marked do not contact"); }); }
    else if (act === "brief-copy" && b) { e.preventDefault(); copyText(D.briefText(b, S.agency, readBrief()), "Brief copied"); }
    else if (act === "brief-print") { e.preventDefault(); printSection("#brief-doc"); }
    else if (act === "val-copy") { e.preventDefault(); copyText(t.getAttribute("data-val") || "", "Copied"); }
    else if (act === "cp-swap") {
      e.preventDefault(); var cpx = readCampaign();
      if (!cpx.title || !cpx.brandId) { toast("Add a brand and title, then try again.", true); return; }
      var from = t.getAttribute("data-from"), to = D.swapCreator(cpx, from);
      if (!to) { toast("No backup creator left.", true); return; }
      var ix0 = S.campaigns.map(function (x) { return x.id; }).indexOf(cpx.id), cl = JSON.parse(JSON.stringify(cpx));
      if (ix0 < 0) S.campaigns.push(cl); else S.campaigns[ix0] = cl;
      save(); render(); toast("Swapped in " + ((byId(S.creators, to) || {}).name || "the backup") + ". Fee and dates carried over.");
    }
    else if (act === "report-copy") { e.preventDefault(); copyText($("#cp-report").textContent, "Report copied"); }
    else if (act === "report-print") { e.preventDefault(); printSection("#cp-report-card"); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target, ch = t.getAttribute && t.getAttribute("data-change"); if (!S || !ch) return;
    if (ch === "ob-check" || ch === "ob-due") {
      var b = byId(S.brands, t.getAttribute("data-id")), k = t.getAttribute("data-key"); if (!b) return;
      b.onboarding = b.onboarding || {}; var o = b.onboarding[k] = b.onboarding[k] || {};
      if (ch === "ob-check") { o.done = t.checked; o.doneOn = t.checked ? today() : ""; } else o.due = t.value;
      save(); if (ch === "ob-check") render();
    }
  });
  document.addEventListener("input", function (e) {
    var t = e.target; if (!S || !t.getAttribute) return;
    if (t.getAttribute("data-brief")) renderBriefPreview();
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!S) return;
    if (f.id === "contact-form") submitContact(f);
    else if (f.id === "brief-form") { var b = byId(S.brands, f.getAttribute("data-id")); if (b) { b.brief = readBrief(); save(); toast("Brief saved"); } }
  });

  /* ---------------------------------------------------------------- brand database */
  var BDB_ISSUE = { nodm: "No decision-maker", noreach: "No phone, email or handle", dnc: "Do not contact", dup: "Possible duplicate" };
  function bdbFiltered() {
    var f = ui.brands, q = D.lc(f.q);
    return S.brands.map(function (b) { return { b: b, iss: D.brandIssues(b, S.brands) }; }).filter(function (x) {
      var b = x.b, p = D.primaryContact(b);
      if (f.cat && b.category !== f.cat) return false;
      if (f.stage && b.stage !== f.stage) return false;
      if (f.city && D.lc(b.city) !== D.lc(f.city)) return false;
      if (f.issue && x.iss.indexOf(f.issue) < 0) return false;
      if (q && (D.lc(b.name) + " " + D.lc(b.handle) + " " + D.lc(b.city) + " " + D.lc(b.category) + " " + (b.contacts || []).map(function (c) { return D.lc(c.name) + " " + D.lc(c.role) + " " + D.lc(c.email) + " " + D.lc(c.phone); }).join(" ")).indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return D.lc(a.b.name) < D.lc(b.b.name) ? -1 : 1; });
  }
  function viewBrands() {
    var f = ui.brands, cats = catList(), cities = [];
    S.brands.forEach(function (b) { if (b.city && cities.map(D.lc).indexOf(D.lc(b.city)) < 0) cities.push(b.city); });
    cities.sort();
    var withDm = S.brands.filter(function (b) { return (b.contacts || []).some(function (c) { return c.name; }); }).length;
    var h = '<div class="page-head"><div><h1>Brand Database</h1><p>Every brand you track, with its decision-makers and how to reach them. ' + withDm + " of " + S.brands.length + ' brands have a named decision-maker.</p></div>' +
      '<div class="row no-print"><button class="btn" data-act="import-brands">Import CSV</button><button class="btn" data-act="bulk-logos" title="Pick many image files named after the brands, like giva.png">Add logos in bulk</button><button class="btn" data-act="export-brands">Export CSV</button><button class="btn primary" data-act="brand-new">Add brand</button></div></div>';
    h += '<div class="toolbar no-print"><input type="search" id="bdb-q" placeholder="Search brand, person, role, phone or email" aria-label="Search brands" value="' + esc(f.q) + '">' +
      '<select data-change="bdb-f" data-k="cat" aria-label="Category"><option value="">All categories</option>' + cats.map(function (c) { return '<option value="' + c + '"' + (f.cat === c ? " selected" : "") + ">" + esc(D.categoryLabel(c)) + "</option>"; }).join("") + "</select>" +
      '<select data-change="bdb-f" data-k="city" aria-label="City"><option value="">All cities</option>' + cities.map(function (c) { return '<option value="' + esc(c) + '"' + (D.lc(f.city) === D.lc(c) ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>" +
      '<select data-change="bdb-f" data-k="stage" aria-label="Stage"><option value="">All stages</option>' + D.STAGES.map(function (c) { return '<option value="' + c + '"' + (f.stage === c ? " selected" : "") + ">" + D.STAGE_LABEL[c] + "</option>"; }).join("") + "</select>" +
      '<select data-change="bdb-f" data-k="issue" aria-label="Data check"><option value="">All records</option>' + Object.keys(BDB_ISSUE).map(function (k) { return '<option value="' + k + '"' + (f.issue === k ? " selected" : "") + ">" + BDB_ISSUE[k] + "</option>"; }).join("") + "</select></div>";
    h += '<div id="bdb-list"></div><input type="file" id="file-brands" accept=".csv,text/csv" hidden><input type="file" id="file-logos" accept="image/png,image/jpeg,image/webp" multiple hidden>';
    h += '<details class="card no-print" style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">CSV format for import</summary><p class="small muted" style="margin-top:8px">Columns: ' + D.BRAND_COLS.join(", ") + '. Only <b>name</b> is required. <b>dm_*</b> is the decision-maker and <b>contact2_*</b> a second contact. Exports are plain text and not encrypted, so delete them after use. Importing a brand that already exists (same handle, or same name and city) adds new contacts and fills blanks without overwriting anything.</p><button class="btn sm" data-act="brand-template">Download a template</button></details>';
    return h;
  }
  function renderBrandList() {
    var el = $("#bdb-list"); if (!el) return;
    var items = bdbFiltered(), n = ui.brands.n;
    if (!S.brands.length) { el.innerHTML = '<div class="empty"><h3>No brands yet</h3><p>Import a CSV of brands and their decision-makers, or add one at a time.</p><div class="row" style="justify-content:center;margin-top:10px"><button class="btn primary" data-act="import-brands">Import CSV</button><button class="btn" data-act="brand-new">Add brand</button>' + loadSampleBtn() + "</div></div>"; return; }
    if (!items.length) { el.innerHTML = '<div class="empty"><h3>No brands match these filters</h3></div>'; return; }
    el.innerHTML = '<div class="small muted" style="margin-bottom:8px">' + items.length + ' brand' + (items.length === 1 ? "" : "s") + '</div><div class="tablewrap"><table class="dbtable"><thead><tr><th>Brand</th><th>Decision-maker</th><th>Reach</th><th>Stage</th><th>Last touch</th><th>Checks</th></tr></thead><tbody>' + items.slice(0, n).map(function (x) {
      var b = x.b, p = D.primaryContact(b), extra = (b.contacts || []).length - 1;
      return "<tr><td><div class=\"who\">" + avatar(b, "logo", "sm") + '<div><a href="#/brand/' + esc(b.id) + '"><b>' + esc(b.name) + "</b></a>" + sampleBadge(b) + '<div class="small muted">' + esc(D.categoryLabel(b.category)) + (b.city ? " · " + esc(b.city) : "") + "</div>" + socialBtns(b, true, "brand") + "</div></div></td>" +
        "<td>" + (p.name ? "<b>" + esc(p.name) + "</b>" + (p.role ? '<div class="small muted">' + esc(p.role) + "</div>" : "") + (extra > 0 ? '<div class="small muted">+' + extra + " more</div>" : "") : '<span class="muted small">Not added</span>') + "</td>" +
        '<td><div class="small">' + [p.phone, p.email].filter(Boolean).map(esc).join("<br>") + '</div><div class="row no-print" style="gap:4px;margin-top:4px">' + (p.optOut || b.doNotContact ? "" : contactLinks(p.name || p.phone || p.email || p.handle ? p : { handle: b.handle })) + "</div></td>" +
        "<td>" + D.STAGE_LABEL[b.stage] + "</td><td>" + (b.lastTouch ? relDay(b.lastTouch) : '<span class="muted">-</span>') + "</td>" +
        "<td>" + (x.iss.length ? x.iss.map(function (k) { return '<span class="badge ' + (k === "dnc" ? "b-hot" : "b-warm") + '">' + BDB_ISSUE[k] + "</span>"; }).join(" ") : '<span class="badge b-ok">Complete</span>') + "</td></tr>";
    }).join("") + "</tbody></table></div>" + (items.length > n ? '<div class="row" style="justify-content:center;margin-top:12px"><button class="btn" data-act="bdb-more">Show more</button></div>' : "");
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]"); if (!t || !S) return;
    var act = t.getAttribute("data-act");
    if (act === "bdb-more") { e.preventDefault(); ui.brands.n += 100; renderBrandList(); }
    else if (act === "brand-template") { e.preventDefault(); var ex = { name: "Lakeview Cafe", handle: "lakeviewcafe", youtube: "", facebook: "lakeviewcafe", linkedin: "lakeview-cafe", x: "", website: "https://lakeview.example", category: "cafe", city: "Jabalpur", stage: "lead", trigger: "new outlet opening next month", dm_name: "Rohit Sen", dm_role: "Owner", dm_phone: "9876543210", dm_email: "rohit@example.com", dm_handle: "", dm_linkedin: "rohit-sen", dm_source: "Brand bio", contact2_name: "Neha", contact2_role: "Social media", contact2_phone: "", contact2_email: "", contact2_handle: "", contact2_linkedin: "", do_not_contact: "", last_touch: "", notes: "Example row, delete it" }; download("brands-template.csv", D.toCSV([ex], D.BRAND_COLS), "text/csv"); }
  });
  document.addEventListener("change", function (e) {
    var t = e.target; if (!S || !t.getAttribute) return;
    if (t.getAttribute("data-change") === "bdb-f") { ui.brands[t.getAttribute("data-k")] = t.value; ui.brands.n = 100; renderBrandList(); }
  });
  document.addEventListener("input", function (e) { var t = e.target; if (S && t.id === "bdb-q") { ui.brands.q = t.value; ui.brands.n = 100; renderBrandList(); } });

  /* ---------------------------------------------------------------- lock screen, unlock, auto-lock */
  var gateNote = "", failCount = 0, blockedUntil = 0, idleTimer = null, lastActive = Date.now(), idleBound = false;
  function hasLegacy() { try { return !!localStorage.getItem(LEGACY_KEY); } catch (e) { return false; } }
  function strengthHtml(p) {
    if (!p) return "";
    var c = V.passphraseCheck(p), pct = Math.max(8, Math.min(100, Math.round(c.bits / 90 * 100)));
    return '<div class="progress" style="margin:6px 0"><i style="width:' + pct + '%;background:' + (c.ok ? "var(--accent)" : "var(--hot)") + '"></i></div><div class="small ' + (c.ok ? "muted" : "due") + '">' + (c.ok ? "Strength: " + c.level : esc(c.problems[0])) + "</div>";
  }
  function renderGate() {
    var main = $("#main");
    $("#sidebar").style.display = "none"; $("#app").style.display = "block"; main.style.padding = "0"; main.style.maxWidth = "none";
    var exists = !!readVault();
    var restore = '<details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">Restore from an encrypted backup</summary><form id="gate-restore-form" style="margin-top:12px"><div class="field"><label class="f" for="gr-file">Backup file (.ddvault)</label><input type="file" id="gr-file" accept=".ddvault,application/json"></div><div class="field"><label class="f" for="gr-pass">Passphrase of that backup</label><input type="password" id="gr-pass" autocomplete="current-password"></div><div class="hint">' + (exists ? "This replaces the workspace stored in this browser." : "This sets up this browser with that workspace.") + '</div><button class="btn" type="submit" style="margin-top:10px">Restore</button></form></details>';
    if (!exists) {
      main.innerHTML = '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><img src="cityxo-logo.png" alt="CityXO"><span>Desk</span></div><h1 style="margin-top:12px">Create your private workspace</h1><p class="muted">Everything you add is encrypted with this passphrase before it is saved, and it never leaves this browser. ' +
        (hasLegacy() ? "Your existing data will be encrypted and the readable copy deleted." : "") + '</p><form id="gate-create-form" class="card" novalidate><div id="form-errs"></div>' +
        '<div class="field"><label class="f" for="gc-pass">Team passphrase</label><input type="password" id="gc-pass" autocomplete="new-password" data-gate="strength"><div id="gc-strength"></div></div>' +
        '<div class="field"><label class="f" for="gc-pass2">Repeat passphrase</label><input type="password" id="gc-pass2" autocomplete="new-password"></div>' +
        '<div class="row" style="margin-bottom:12px"><button type="button" class="btn sm" data-act="gen-pass">Generate a strong passphrase</button></div><div id="gc-generated"></div>' +
        '<label class="check" style="margin-bottom:14px"><input type="checkbox" id="gc-ack"> I understand that if the passphrase is lost, the data cannot be recovered by anyone, including the developer.</label>' +
        '<button class="btn primary" type="submit">Create workspace</button></form>' + restore + "</div>";
    } else {
      main.innerHTML = '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><img src="cityxo-logo.png" alt="CityXO"><span>Desk</span></div><h1 style="margin-top:12px">Unlock workspace</h1><p class="muted">' + esc(gateNote || "Enter your team passphrase. Data is decrypted only in this browser tab.") +
        '</p><form id="gate-unlock-form" class="card" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="gu-pass">Passphrase</label><input type="password" id="gu-pass" autocomplete="current-password"></div><button class="btn primary" type="submit" id="gu-btn">Unlock</button></form>' +
        restore + '<p style="margin-top:16px"><button class="btn sm danger ghost" data-act="erase-vault">Erase this workspace from this browser</button></p></div>';
    }
    document.title = "Unlock - CityXO Desk";
    var f = $("#gc-pass") || $("#gu-pass"); if (f) f.focus();
  }
  function lockNow(note) {
    if (S) { logEvent("lock", note && /inactiv/i.test(note) ? "Auto-locked after inactivity" : "Locked manually"); save(); }
    S = null; vaultKey = null; vaultMeta = null; saveChain = Promise.resolve(); clearTimeout(idleTimer);
    lastPitch = null; campaignCurrent = null; pendingMerge = null; pendingMergeText = ""; pendingRestore = "";
    ui.radar = { q: "", cat: "", pri: "" }; ui.creators = crInit(); ui.pitch = pitchInit(); ui.admin = { type: "", q: "", n: 50 };
    $("#modal-root").innerHTML = ""; $("#toast-root").innerHTML = ""; $("#main").innerHTML = ""; $("#sidebar").innerHTML = "";
    gateNote = note || "Locked."; render();
  }
  function idleLimitMs() { var m = S && S.settings ? D.num(S.settings.autoLockMin, 15) : 15; return Math.max(1, m) * 60000; }
  function armIdle() {
    clearTimeout(idleTimer); lastActive = Date.now();
    if (!S) return;
    idleTimer = setTimeout(function () { if (S) lockNow("Locked after " + Math.round(idleLimitMs() / 60000) + " minutes of inactivity."); }, idleLimitMs());
  }
  function startAutoLock() {
    if (!idleBound) {
      idleBound = true;
      ["pointerdown", "keydown", "input", "touchstart"].forEach(function (ev) { document.addEventListener(ev, function () { if (S) armIdle(); }, true); });
      document.addEventListener("visibilitychange", function () { if (!document.hidden && S && Date.now() - lastActive > idleLimitMs()) lockNow("Locked after a period of inactivity."); });
    }
    armIdle();
  }
  async function finishUnlock(plain, key, meta) {
    S = normalize(JSON.parse(plain)); vaultKey = key; vaultMeta = meta; failCount = 0; gateNote = "";
    if (!S.keys) { S.keys = await V.generateJoinKeys(); }
    var sec = secRead(); if (!S.meta.createdAt && !S.meta.trackingSince) S.meta.trackingSince = new Date().toISOString();
    logEvent("unlock", sec.fails ? "Unlocked after " + sec.fails + " failed attempt" + (sec.fails > 1 ? "s" : "") + " (last " + new Date(sec.last).toLocaleString("en-IN") + ")" : "Unlocked");
    S.meta.lastFailBeforeUnlock = sec.fails || 0; secWrite({ fails: 0, last: "", total: sec.total || 0 });
    await save(); startAutoLock(); location.hash = "#/dashboard"; render();
  }
  async function createWorkspace(pass) {
    var v = await V.createVault(pass), legacy = null;
    try { var raw = localStorage.getItem(LEGACY_KEY); if (raw) legacy = JSON.parse(raw); } catch (e) { legacy = null; }
    vaultKey = v.key; vaultMeta = v.meta; S = legacy ? normalize(legacy) : blank();
    S.keys = await V.generateJoinKeys(); S.meta.createdAt = new Date().toISOString(); logEvent("workspace-created", legacy ? "Workspace created (moved from older unencrypted data)" : "Workspace created");
    var env = await V.seal(JSON.stringify(S), vaultKey, vaultMeta);
    if (!writeVault(env)) { S = null; vaultKey = null; throw new Error("Your browser blocked saving, so a private workspace cannot be created here. Check that cookies and site data are allowed."); }
    try { localStorage.removeItem(LEGACY_KEY); } catch (e) { }
    startAutoLock(); location.hash = "#/dashboard"; render();
  }
  function readFileText(file, max) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("Choose a backup file first."));
      if (file.size > (max || 20 * 1024 * 1024)) return reject(new Error("That file is too large."));
      var rd = new FileReader(); rd.onload = function () { resolve(String(rd.result)); }; rd.onerror = function () { reject(new Error("Could not read that file.")); }; rd.readAsText(file);
    });
  }
  function setBusy(btn, busy) {
    if (!btn) return;
    if (busy) { btn.dataset.t = btn.textContent; btn.textContent = "Working…"; btn.disabled = true; }
    else { btn.disabled = false; if (btn.dataset.t) btn.textContent = btn.dataset.t; }
  }
  async function handleGateSubmit(f) {
    var btn = $("button[type=submit]", f);
    try {
      if (f.id === "gate-create-form") {
        var p1 = $("#gc-pass").value, p2 = $("#gc-pass2").value, chk = V.passphraseCheck(p1), errs = [];
        if (!chk.ok) errs = errs.concat(chk.problems); if (p1 !== p2) errs.push("The two passphrases do not match.");
        if (!$("#gc-ack").checked) errs.push("Please confirm you understand the passphrase cannot be recovered.");
        if (errs.length) return showErrs(errs);
        showErrs([]); setBusy(btn, true); await createWorkspace(p1);
      } else if (f.id === "gate-unlock-form") {
        var wait = blockedUntil - Date.now();
        if (wait > 0) return showErrs(["Too many attempts. Try again in " + Math.ceil(wait / 1000) + " seconds."]);
        showErrs([]); setBusy(btn, true);
        try { var o = await V.open(readVault(), $("#gu-pass").value); await finishUnlock(o.plaintext, o.key, o.meta); }
        catch (err) {
          recordFail(); failCount++; blockedUntil = Date.now() + Math.min(30, Math.pow(2, failCount - 1)) * 1000;
          showErrs([err.message + (failCount > 2 ? " Waiting a few seconds between tries." : "")]); $("#gu-pass").select();
        }
      } else if (f.id === "gate-restore-form") {
        var text = await readFileText($("#gr-file").files[0]); V.parseEnvelope(text);
        setBusy(btn, true);
        var r = await V.open(text, $("#gr-pass").value);
        if (!writeVault(text)) throw new Error("Your browser blocked saving.");
        await finishUnlock(r.plaintext, r.key, r.meta); toast("Backup restored");
      }
    } catch (err) { toast(err.message || "Something went wrong.", true); }
    finally { setBusy(btn, false); }
  }

  /* ---------------------------------------------------------------- admin */
  var EVT = { "workspace-created": ["Workspace created", "b-ok"], unlock: ["Unlock", "b-ok"], lock: ["Lock", "b-muted"], backup: ["Backup", "b-ok"], export: ["Export", "b-warm"], import: ["Import", "b-cold"], merge: ["Merge", "b-cold"],
    restore: ["Restore", "b-warm"], "delete": ["Delete", "b-bad"], passphrase: ["Passphrase", "b-warm"], keys: ["Join links", "b-warm"], sample: ["Sample data", "b-muted"], settings: ["Settings", "b-muted"] };
  function fmtDT(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  function adminLog() {
    var u = ui.admin, q = D.lc(u.q);
    return (S.audit || []).slice().reverse().filter(function (e) { return (!u.type || e.type === u.type) && (!q || (D.lc(e.note) + " " + D.lc(e.dev) + " " + D.lc(e.type)).indexOf(q) >= 0); });
  }
  function adminRows() {
    var u = ui.admin, all = adminLog(), shown = all.slice(0, u.n);
    return (shown.length ? '<div class="tablewrap"><table class="dbtable"><thead><tr><th>When</th><th>Event</th><th>Details</th><th>Device</th></tr></thead><tbody>' + shown.map(function (e) {
      var m = EVT[e.type] || [e.type, "b-muted"];
      return '<tr><td class="small" style="white-space:nowrap">' + esc(fmtDT(e.t)) + '</td><td><span class="badge ' + m[1] + '">' + esc(m[0]) + '</span></td><td>' + esc(e.note) + '</td><td class="small muted">' + esc(e.dev || "") + "</td></tr>";
    }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>No activity matches</h3></div>') +
      '<div class="small muted" style="margin-top:8px">Showing ' + shown.length + " of " + all.length + (all.length > shown.length ? ' <button class="btn sm" data-act="ad-more">Show more</button>' : "") + "</div>";
  }
  function viewAdmin() {
    var d = devInfo(), sec = secRead(), au = S.audit || [], onb = S.creators.filter(function (c) { return c.status === "onboarded"; }).length;
    var photos = S.creators.filter(function (c) { return safeImg(c.photo); }).length + S.brands.filter(function (b) { return safeImg(b.logo); }).length;
    var stored = (readVault() || "").length, kb = Math.round(stored / 1024), pct = Math.min(100, Math.round(stored / (5 * 1024 * 1024) * 100));
    var unlocks = au.filter(function (e) { return e.type === "unlock"; }), lastU = unlocks.length > 1 ? unlocks[unlocks.length - 2] : null;
    var lastB = S.meta.lastBackupAt;
    var daysB = lastB ? Math.floor((Date.now() - new Date(lastB).getTime()) / 86400000) : null;
    function kv(k, v) { return '<div class="kv"><span>' + k + "</span><b>" + v + "</b></div>"; }
    var h = '<div class="page-head"><div><h1>Admin</h1><p>Workspace health, security status and an activity log. Everything here is stored inside your encrypted workspace.</p></div></div>';
    h += '<div class="grid g4" style="margin-bottom:16px">' + stat(1, "Workspace on this device", "adm ok") + stat(S.creators.length, "Creators (" + onb + " onboarded)", "adm") + stat(S.brands.length, "Brands tracked", "adm") + stat(au.length, "Logged events", "adm") + "</div>";
    h += '<div class="grid g2"><div class="card"><h2>Workspace</h2>' +
      kv("Created", S.meta.createdAt ? esc(fmtDT(S.meta.createdAt)) : "Before logging began (tracking since " + esc(fmtDT(S.meta.trackingSince)) + ")") +
      kv("Agency", esc(S.agency.name || "Not set")) + kv("Campaigns", String(S.campaigns.length)) + kv("Photos and logos stored", String(photos)) +
      kv("Encrypted size", kb + " KB of about 5,000 KB browser space (" + pct + "%)") +
      kv("Last encrypted backup", lastB ? esc(fmtDT(lastB)) + (daysB > 7 ? ' <span class="badge b-warm">' + daysB + " days ago</span>" : "") : '<span class="badge b-bad">Never</span>') +
      (pct > 70 ? '<div class="callout warn" style="margin-top:10px">Browser storage is getting full. Download a backup and consider smaller photos.</div>' : "") + "</div>";
    h += '<div class="card"><h2>Security</h2>' +
      kv("Failed unlock attempts since last success", sec.fails ? '<span class="badge b-bad">' + sec.fails + "</span> last " + esc(fmtDT(sec.last)) : "None") +
      kv("Previous unlock", lastU ? esc(fmtDT(lastU.t)) + " · " + esc(lastU.dev || "") : "None recorded") +
      kv("Auto-lock", D.num(S.settings.autoLockMin, 15) + " minutes") + kv("Passphrase last changed", S.meta.passChangedAt ? esc(fmtDT(S.meta.passChangedAt)) : "Not since logging began") +
      kv("Join links last reset", S.meta.keysResetAt ? esc(fmtDT(S.meta.keysResetAt)) : "Never") +
      '<div class="hint">Failed attempts are counted in a small plain counter (no data in it) because the encrypted log cannot be opened without the right passphrase. They are added to this log at the next successful unlock.</div></div></div>';
    h += '<div class="grid g2" style="margin-top:16px"><div class="card"><h2>This device</h2>' + kv("Browser", esc(d.browser)) + kv("System", esc(d.os) + (d.mobile ? " (phone)" : "")) + kv("Screen", esc(d.screen)) + kv("Language", esc(d.lang)) + kv("Time zone", esc(d.tz)) + kv("Network", d.online ? "Online" : "Offline") +
      '<div class="callout" style="margin-top:10px"><b>IP address:</b> not available here. This app runs entirely in the browser and is blocked from contacting any server, so it cannot see your IP address or anyone else\u2019s. That is also why it protects your creators\u2019 data.</div></div>';
    h += '<div class="card"><h2>Several workspaces and team logins</h2><p class="small muted">Each browser holds its own separate encrypted workspace, so one screen cannot show how many workspaces exist across your team, who logged in from where, or their IP addresses. Doing that needs a small server with real user accounts: it would record sign-ins, IP addresses and device details, and let an owner remove a person\u2019s access. Creator data would stay encrypted in the browser.</p><p class="small muted" style="margin-bottom:0">Ask for \u201cadd a server for team logins\u201d when you want to build that.</p></div></div>';
    h += '<div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Activity log</h2><button class="btn sm" data-act="ad-export">Export log (CSV, not encrypted)</button></div><div class="toolbar no-print" style="margin:12px 0"><input type="search" id="ad-q" placeholder="Search the log" aria-label="Search the log" value="' + esc(ui.admin.q) + '"><select data-change="ad-f" aria-label="Filter by event"><option value="">All events</option>' +
      Object.keys(EVT).map(function (k) { return '<option value="' + k + '"' + (ui.admin.type === k ? " selected" : "") + ">" + EVT[k][0] + "</option>"; }).join("") + '</select></div><div id="ad-rows">' + adminRows() + "</div></div>";
    return h;
  }

  /* ---------------------------------------------------------------- data & settings */
  function viewData() {
    var sample = S.brands.concat(S.creators, S.campaigns).filter(function (x) { return x.sample; }).length;
    return '<div class="page-head"><div><h1>Data &amp; Settings</h1><p>Everything lives in this browser. Export a backup regularly, and before clearing browser data.</p></div></div><div class="grid g2">' +
      '<form class="card" id="agency-form"><h2>Your agency</h2><div class="field"><label class="f" for="ag-name">Agency name</label><input type="text" id="ag-name" name="name" value="' + esc(S.agency.name) + '"></div><div class="fgrid"><div class="field"><label class="f" for="ag-owner">Your name</label><input type="text" id="ag-owner" name="owner" value="' + esc(S.agency.owner) + '"></div><div class="field"><label class="f" for="ag-city">Home city</label><input type="text" id="ag-city" name="city" value="' + esc(S.agency.city) + '"></div><div class="field"><label class="f" for="ag-email">Email</label><input type="email" id="ag-email" name="email" value="' + esc(S.agency.email) + '"></div><div class="field"><label class="f" for="ag-fee">Default agency fee (%)</label><input type="number" id="ag-fee" name="feePct" min="0" max="100" value="' + esc(S.agency.feePct) + '"></div></div><button class="btn primary" type="submit">Save</button></form>' +
            '<div class="card"><h2>Security</h2><p class="small muted">Stored only in this browser, encrypted with AES-256-GCM. The passphrase is never saved or sent anywhere.</p><div class="row"><button class="btn primary" data-act="lock">Lock now</button><button class="btn" data-act="change-pass">Change passphrase</button></div>' +
      '<div class="field" style="margin-top:12px"><label class="f" for="al">Auto-lock after inactivity</label><select id="al" data-change="autolock">' + [5, 15, 30, 60].map(function (m) { return '<option value="' + m + '"' + (D.num(S.settings.autoLockMin, 15) === m ? " selected" : "") + ">" + m + " minutes</option>"; }).join("") + '</select></div>' +
      '<div class="row"><button class="btn" data-act="rotate-keys">Reset join links</button></div><div class="hint">Makes old join links and unused creator codes stop working.</div></div>' +
      '<div class="card"><h2>Backup</h2><p class="small muted">Encrypted backups are safe to keep in Drive or send to a teammate. They open only with your passphrase. Share the passphrase separately, ideally through a password manager.</p><div class="row"><button class="btn primary" data-act="export-vault">Download encrypted backup</button><button class="btn" data-act="import-vault">Restore encrypted backup</button></div><div class="row" style="margin-top:8px"><button class="btn" data-act="merge-vault">Merge a teammate\'s backup</button></div><div class="hint">Restore replaces everything here. Merge combines your copy with another one: it adds what is missing, fills blanks, and asks you only about real conflicts.</div>' +
      '<h3 style="margin-top:14px">Plain-text exports</h3><p class="small muted">CSV files are NOT encrypted. Keep them safe and delete them after use.</p><div class="row"><button class="btn" data-act="export-creators">Export creators CSV</button><button class="btn" data-act="export-brands">Export brands CSV</button></div><input type="file" id="file-vault" accept=".ddvault,application/json" hidden><input type="file" id="file-merge" accept=".ddvault,application/json" hidden></div>' +
'<div class="card"><h2>Sample data</h2><p class="muted small">Invented brands, creators and a campaign so you can try every screen. ' + sample + " sample items loaded.</p><div class=\"row\">" + loadSampleBtn() + '<button class="btn" data-act="remove-sample"' + (sample ? "" : " disabled") + ">Remove sample data</button></div></div>" +
      '<div class="card"><h2>Reset</h2><p class="muted small">Delete the data but keep your passphrase, or erase the whole workspace including the passphrase.</p><div class="row"><button class="btn danger" data-act="reset">Delete all data</button><button class="btn danger" data-act="erase-vault">Erase workspace</button></div></div></div>' +
      '<div class="card" style="margin-top:16px"><h2>How the scores work</h2><p class="small">Priority = 60% signal score + 40% creator fit. Signal weights: ' + D.SIGNALS.map(function (s) { return esc(s.label) + " (" + s.weight + ")"; }).join(", ") + '. Signals lose weight as they age (full for 30 days, then 75%, 50%, 30%). Creator fit rewards niche match, same city, shared language, engagement and a Reel rate that fits the budget. These are rules of thumb you can judge for yourself, not predictions.</p></div>';
  }

  /* ---------------------------------------------------------------- join (creator-facing) */
  function viewJoin(q) {
    var agency = q.get("a") || "", keyOk = true;
    try { V.paramToPub(q.get("k")); } catch (e) { keyOk = false; }
    if (!keyOk) return '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><img src="cityxo-logo.png" alt="CityXO"><span>Desk</span></div><h1 style="margin-top:12px">This link is incomplete</h1><p class="muted">It is missing the agency\'s encryption key, so your details cannot be protected. Please ask ' + (agency ? esc(agency) : "the agency") + " for a fresh join link.</p></div>";
    return '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><img src="cityxo-logo.png" alt="CityXO"><span>Desk</span></div><h1 style="margin-top:12px">Join ' + (agency ? esc(agency) + "'s" : "the") + ' creator roster</h1><p class="muted">Fill this in. Nothing is uploaded: your details are encrypted on this device so only ' + (agency ? esc(agency) : "the agency") + " can read them. You get a code to send on WhatsApp or email.</p>" +
      '<form id="join-form" class="card" novalidate><div id="form-errs"></div>' + creatorFields({}) + '<div class="field"><label class="f" for="cf-notes">Anything else brands should know?</label><textarea id="cf-notes" name="notes"></textarea></div><label class="check" style="margin-bottom:14px"><input type="checkbox" name="consent"> I agree to share this profile with brands through the agency.</label><button class="btn primary" type="submit">Create my code</button></form>' +
      '<div id="join-result" class="card" style="margin-top:16px" hidden><h2>Your code</h2><p class="small muted">Copy this and send it to ' + (agency ? esc(agency) : "the agency") + '.</p><textarea id="join-out" readonly style="min-height:110px;font-family:monospace;font-size:12.5px"></textarea><div class="row" style="margin-top:10px"><button class="btn primary" data-act="copy-join-out">Copy code</button></div></div></div>';
  }
  function bindJoin() { /* handled by delegated submit */ }

  /* ---------------------------------------------------------------- events */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]"); if (!t) return;
    var act = t.getAttribute("data-act"), id = t.getAttribute("data-id");
    if (!S && ["gen-pass", "copy-gen", "erase-vault", "copy-join-out", "close", "modal-bg", "niche-toggle"].indexOf(act) < 0) return;
    if (act === "modal-bg") { if (e.target === t) closeModal(); return; }
    if (act === "to-pitch") { ui.pitch.brandId = id; ui.pitch.band = ""; ui.pitch.picks = null; return; }
    e.preventDefault && act !== "to-pitch" && e.preventDefault();
    var b = id ? byId(S.brands, id) : null;
    switch (act) {
      case "close": closeModal(); break;
      case "ad-more": ui.admin.n += 100; $("#ad-rows").innerHTML = adminRows(); break;
      case "ad-export": { var lg = adminLog().map(function (e) { return { time: e.t, event: e.type, details: e.note, device: e.dev }; }); download("cityxo-desk-activity-log-" + today() + ".csv", D.toCSV(lg, ["time", "event", "details", "device"]), "text/csv"); logEvent("export", "Activity log CSV (" + lg.length + " rows, not encrypted)"); save(); break; }
      case "img-clear": { var iv = $("#img-val"), nm = t.closest("form") && t.closest("form").elements.name; if (iv) { iv.value = ""; $("#img-prev").innerHTML = avatar({ id: "p", name: nm ? nm.value : "" }, t.getAttribute("data-kind"), "xl"); } break; }
      case "lock": lockNow("Locked."); break;
      case "gen-pass": {
        lastGenerated = V.generatePassphrase(); $("#gc-pass").value = lastGenerated; $("#gc-pass2").value = lastGenerated; $("#gc-strength").innerHTML = strengthHtml(lastGenerated);
        $("#gc-generated").innerHTML = '<div class="callout warn"><b>Save this passphrase now</b> in your team password manager. It is shown only here.<div style="font-family:monospace;font-size:16px;margin:8px 0" id="gen-text"></div><button type="button" class="btn sm" data-act="copy-gen">Copy</button></div>';
        $("#gen-text").textContent = lastGenerated; break;
      }
      case "copy-gen": if (lastGenerated) copyText(lastGenerated, "Passphrase copied. Paste it into your password manager."); break;
      case "erase-vault": dangerFlow({ title: "Erase workspace", word: "ERASE", finalLabel: "Erase workspace", canBackup: true,
        summary: "This removes the encrypted workspace <b>and its passphrase</b> from this browser" + (S ? " (" + S.brands.length + " brands, " + S.creators.length + " creators, " + S.campaigns.length + " campaigns)" : "") + ". Without an encrypted backup and its passphrase, the data cannot be recovered by anyone.",
        run: function () {
          try { localStorage.removeItem(VKEY); localStorage.removeItem(LEGACY_KEY); } catch (e) { }
          S = null; vaultKey = null; vaultMeta = null; saveChain = Promise.resolve(); clearTimeout(idleTimer); pendingMerge = null; gateNote = ""; render(); toast("Workspace erased");
        } }); break;
      case "change-pass": openModal('<h2>Change passphrase</h2><form id="change-pass-form" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="cp0">Current passphrase</label><input type="password" id="cp0" autocomplete="current-password"></div><div class="field"><label class="f" for="cp1">New passphrase</label><input type="password" id="cp1" autocomplete="new-password" data-gate="strength2"><div id="cp-strength"></div></div><div class="field"><label class="f" for="cp2">Repeat new passphrase</label><input type="password" id="cp2" autocomplete="new-password"></div><p class="hint">Old encrypted backups still open with the old passphrase. Download a fresh backup afterwards.</p><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Change passphrase</button></div></form>'); break;
      case "rotate-keys": confirmBox("Reset join links? Links already sent to creators stop working, and so do codes they have not yet sent back.", "Reset", function () {
        V.generateJoinKeys().then(function (k) { S.keys = k; logEvent("keys", "Creator join links reset"); S.meta.keysResetAt = new Date().toISOString(); return save(); }).then(function () { render(); toast("Join links reset. Copy the new link from Creators."); });
      }); break;
      case "export-vault": V.seal(JSON.stringify(S), vaultKey, vaultMeta).then(function (env) { download("cityxo-desk-backup-" + today() + ".ddvault", env, "application/json"); logEvent("backup", "Encrypted backup downloaded"); S.meta.lastBackupAt = new Date().toISOString(); save(); toast("Encrypted backup downloaded"); }); break;
      case "import-vault": $("#file-vault").click(); break;
      case "merge-vault": $("#file-merge").click(); break;
      case "merge-all-theirs": $$("select[data-ckey]").forEach(function (s) { s.value = "theirs"; }); break;
      case "merge-all-mine": $$("select[data-ckey]").forEach(function (s) { s.value = "mine"; }); break;
      case "load-sample": {
        var s = window.DD_SAMPLE(); S.creators = S.creators.concat(s.creators); S.brands = S.brands.concat(s.brands); S.campaigns = S.campaigns.concat(s.campaigns);
        logEvent("sample", "Sample data loaded"); save(); render(); toast("Sample data loaded"); break;
      }
      case "remove-sample": confirmBox("Remove all sample brands, creators and campaigns? Your own data is kept.", "Remove", function () {
        var drop = function (x) { return !x.sample; }; S.brands = S.brands.filter(drop); S.creators = S.creators.filter(drop); S.campaigns = S.campaigns.filter(drop);
        S.campaigns = S.campaigns.filter(function (c) { return byId(S.brands, c.brandId); }); logEvent("sample", "Sample data removed"); save(); render(); toast("Sample data removed");
      }); break;
      case "reset": dangerFlow({ title: "Delete all data", word: "DELETE", finalLabel: "Delete all data", canBackup: true,
        summary: "This permanently deletes <b>" + S.brands.length + " brands</b>, <b>" + S.creators.length + " creators</b> and <b>" + S.campaigns.length + " campaigns</b> from this browser. Your passphrase and settings are kept.",
        run: function () { var keep = S.keys, st = S.settings, au = S.audit, mt = S.meta, nb = S.brands.length, nc = S.creators.length; S = blank(); S.keys = keep; S.settings = st; S.audit = au; S.meta = mt; logEvent("delete", "Deleted all data (" + nb + " brands, " + nc + " creators)"); ui.creators = crInit(); save(); render(); toast("All data deleted"); } }); break;
      case "brand-new": openModal(brandForm()); break;
      case "brand-edit": if (b) openModal(brandForm(b)); break;
      case "brand-del": if (b) confirmBox('Delete "' + b.name + '"? Its campaigns stay but lose the brand link.', "Delete", function () { S.brands = S.brands.filter(function (x) { return x.id !== b.id; }); logEvent("delete", "Deleted brand " + b.name); save(); render(); toast("Brand deleted"); }, true); break;
      case "outreach": if (b) outreachModal(b); break;
      case "followup": if (b) followUpModal(b); break;
      case "log": if (b) logModal(b); break;
      case "campaign-from": location.hash = "#/campaign/new?b=" + encodeURIComponent(id); break;
      case "niche-toggle": {
        var nin = t.closest("form") ? t.closest("form").querySelector('input[name="niche"]') : null; if (!nin) break;
        var nn = t.getAttribute("data-n"), cur = D.splitList(nin.value), ix2 = cur.indexOf(nn);
        if (ix2 >= 0) cur.splice(ix2, 1); else cur.push(nn);
        nin.value = cur.join(", "); t.classList.toggle("on", ix2 < 0); t.setAttribute("aria-pressed", String(ix2 < 0)); break;
      }
      case "cal-prev": ui.cal.m--; if (ui.cal.m < 0) { ui.cal.m = 11; ui.cal.y--; } render(); break;
      case "cal-next": ui.cal.m++; if (ui.cal.m > 11) { ui.cal.m = 0; ui.cal.y++; } render(); break;
      case "cal-today": { var tn = today(); ui.cal.y = parseInt(tn.slice(0, 4), 10); ui.cal.m = parseInt(tn.slice(5, 7), 10) - 1; render(); break; }
      case "cal-view": ui.cal.view = t.getAttribute("data-v") === "agenda" ? "agenda" : "month"; render(); break;
      case "cal-add": openModal(eventForm(null, t.getAttribute("data-date") || ""), true); break;
      case "cal-day": {
        var dd = t.getAttribute("data-date"), dits = D.itemsOn(Object.keys(ui.cal.cache).map(function (k) { return ui.cal.cache[k]; }), dd);
        openModal("<h2>" + esc(fmtDay(dd)) + "</h2>" + (dits.length ? dits.map(function (i) { return '<div class="cal-row">' + calChip(i) + (i.sub ? '<span class="small muted">' + esc(i.sub) + "</span>" : "") + "</div>"; }).join("") : '<p class="muted">Nothing on this day.</p>') + '<div class="foot"><button class="btn" data-act="close">Close</button><button class="btn primary" data-act="cal-add" data-date="' + dd + '">Add event on this day</button></div>'); break;
      }
      case "cal-open": { var ck = t.getAttribute("data-key"), cit = ui.cal.cache[ck], evid = ck.indexOf("event:") === 0 ? ck.slice(6) : "", evx = evid ? byId(S.events || [], evid) : null; if (evx) openModal(eventForm(evx), true); else if (cit) calItemModal(cit); break; }
      case "ev-del": confirmBox("Delete this event?", "Delete", function () { S.events = (S.events || []).filter(function (x) { return x.id !== id; }); save(); render(); toast("Event deleted"); }, true); break;
      case "cal-ics": {
        var tt = today(), its = D.calendarItems(calData(), D.addDays(tt, -30), D.addDays(tt, 365), calOpts()).filter(function (i) { return !i.cancelled; });
        if (!its.length) { toast("Nothing to export in this range", true); break; }
        download("cityxo-desk-calendar.ics", D.toICS(its), "text/calendar"); toast("Exported " + its.length + " items. Open the file to add them to Google, Apple or Outlook calendar."); break;
      }
      case "campaign-new": location.hash = "#/campaign/new"; break;
      case "proposal-new": location.hash = "#/proposal/new"; break;
      case "proposal-del": confirmBox("Delete this proposal?", "Delete", function () { S.proposals = S.proposals.filter(function (x) { return x.id !== id; }); save(); location.hash = "#/proposals"; toast("Proposal deleted"); }); break;
      case "pp-print": printSection("#pp-preview"); break;
      case "pp-download": {
        var pd = readProposal(), css = "";
        try { Array.prototype.forEach.call(document.styleSheets, function (ss) { try { Array.prototype.forEach.call(ss.cssRules, function (r) { if (!/^@media \(prefers-color-scheme/.test(r.cssText)) css += r.cssText + "\n"; }); } catch (e) { /* skip */ } }); } catch (e2) { /* skip */ }
        var doc = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(pd.title || "Proposal") + "</title><style>" + css + "\nbody{background:#fff;color:#14201b;max-width:900px;margin:0 auto;padding:32px 20px}</style></head><body>" + proposalHtml(pd) + "</body></html>";
        download((D.slugify(pd.title) || "proposal") + ".html", doc, "text/html"); toast("Proposal file downloaded"); break;
      }
      case "pp-to-campaign": {
        var pc = readProposal(), pb = byId(S.brands, pc.brandId);
        if (!pb || !pc.title) { toast("Choose the brand and give the proposal a title first.", true); break; }
        if (!pc.shortlistIds.length) { toast("Pick creators for the shortlist first.", true); break; }
        if (!pc.scenarios.length) { toast("Add a budget scenario first.", true); break; }
        confirmBox("Create a campaign from this proposal? It adds " + pc.shortlistIds.length + " creators with fees, dates and usage rights filled in, and marks the proposal as won.", "Create campaign", function () {
          var cmp = D.proposalToCampaign(pc, pb, S.creators, S.agency); pc.status = "won"; pc.campaignId = cmp.id;
          if (!pc.chosenScenario && pc.scenarios[0]) pc.chosenScenario = pc.scenarios[0].id;
          var ipc = S.proposals.map(function (x) { return x.id; }).indexOf(pc.id), copy = JSON.parse(JSON.stringify(pc)); if (ipc < 0) S.proposals.push(copy); else S.proposals[ipc] = copy;
          S.campaigns.push(cmp); logEvent("proposal", "Campaign created from proposal: " + pc.title);
          if (pb.stage !== "won") moveStage(pb, "won"); else save();
          location.hash = "#/campaign/" + cmp.id; toast("Campaign created. Check the fees and dates.");
        }); break;
      }
      case "pp-sc-add": { readProposal(); if (proposalCurrent.scenarios.length < 3) { proposalCurrent.scenarios.push(scenarioDraft(["Lean", "Standard", "Amplified"][proposalCurrent.scenarios.length] || "Scenario")); $("#pp-sc").innerHTML = ppScenarioHtml(); renderProposalPreview(); } else toast("Three scenarios is the most a brand can compare.", true); break; }
      case "pp-sc-del": { readProposal(); proposalCurrent.scenarios = proposalCurrent.scenarios.filter(function (x) { return x.id !== id; }); $("#pp-sc").innerHTML = ppScenarioHtml(); renderProposalPreview(); break; }
      case "campaign-del": confirmBox("Delete this campaign?", "Delete", function () { S.campaigns = S.campaigns.filter(function (c) { return c.id !== id; }); (S.events || []).forEach(function (ev) { if (ev.campaignId === id) ev.campaignId = ""; }); save(); location.hash = "#/campaigns"; toast("Campaign deleted"); }, true); break;
      case "cp-brief": { var cpb = readCampaign(), crb = byId(S.creators, id); if (crb) copyText(D.campaignBrief({ campaign: cpb, brand: byId(S.brands, cpb.brandId), creator: crb, deal: cpb.deals[id] || {}, agency: S.agency }), "Brief copied for " + crb.name); break; }
      case "cp-copy": copyText($("#cp-text").textContent, "Case study copied"); break;
      case "print": window.print(); break;
      case "pitch-copy": if (lastPitch) copyText(lastPitch.text, "Pitch copied"); break;
      case "pitch-sent": { var pb = byId(S.brands, ui.pitch.brandId); if (pb) { if (pb.stage === "lead") { markPitched(pb, "Pitch with creator plan sent."); toast("Marked as pitched. Follow-up in 3 days."); } else toast("This brand is already past the Lead stage."); } break; }
      case "creator-new": creatorModal(); break;
      case "cr-quality": ui.creators.quality = t.getAttribute("data-q") || ""; ui.creators.page = 1; renderCreatorList(); break;
      case "cr-page": ui.creators.page = parseInt(t.getAttribute("data-p"), 10) || 1; renderCreatorList(); window.scrollTo(0, 0); break;
      case "dedupe": dedupeModal(); break;
      case "merge": { var keep = byId(S.creators, t.getAttribute("data-keep")), drop = byId(S.creators, id); if (keep && drop) { var merged = D.mergeCreators(keep, drop); Object.assign(keep, merged); S.creators = S.creators.filter(function (x) { return x.id !== drop.id; }); S.campaigns.forEach(function (cp) { cp.creatorIds = cp.creatorIds.map(function (x) { return x === drop.id ? keep.id : x; }).filter(function (x, i, arr) { return arr.indexOf(x) === i; }); }); delete ui.creators.sel[drop.id]; save(); closeModal(); render(); toast("Merged. Check the creator's profile."); } break; }
      case "creator-log": { var cc = byId(S.creators, id), note = String(($("#cl-note") || {}).value || "").trim(); if (!cc) break; if (!note) { toast("Write a short note first.", true); break; } cc.log = (cc.log || []).concat([{ date: today(), type: "note", note: note }]); cc.lastContact = today(); save(); render(); break; }
      case "bk-clear": ui.creators.sel = {}; renderCreatorList(); break;
      case "bk-addtag": case "bk-rmtag": {
        var tg = D.lc(String(($("#bk-tag") || {}).value || "").replace(/^#/, "").trim()); if (!tg) { toast("Type a tag name first.", true); break; }
        var sc = selectedCreators(); sc.forEach(function (c) { var cur = D.splitList(c.tags); c.tags = act === "bk-addtag" ? (cur.indexOf(tg) < 0 ? cur.concat([tg]) : cur) : cur.filter(function (x) { return x !== tg; }); });
        save(); render(); toast((act === "bk-addtag" ? "Tagged " : "Removed tag from ") + sc.length + " creators"); break;
      }
      case "bk-contact": { var sc2 = selectedCreators(); sc2.forEach(function (c) { c.lastContact = today(); }); save(); render(); toast("Marked " + sc2.length + " as contacted today"); break; }
      case "bk-export": { var sc3 = selectedCreators(); download("creators-selected.csv", creatorsCSV(sc3), "text/csv"); toast("Exported " + sc3.length + " creators (not encrypted)"); break; }
      case "bk-del": { var sc4 = selectedCreators(); if (!sc4.length) break; dangerFlow({ title: "Delete " + sc4.length + " creators", word: "DELETE", finalLabel: "Delete " + sc4.length + " creators", canBackup: true, summary: "This permanently deletes <b>" + sc4.length + " selected creators</b> and removes them from any campaigns.", run: function () { var ids = {}; sc4.forEach(function (c) { ids[c.id] = true; }); S.creators = S.creators.filter(function (c) { return !ids[c.id]; }); logEvent("delete", "Deleted " + sc4.length + " creators"); S.campaigns.forEach(function (cp) { cp.creatorIds = cp.creatorIds.filter(function (x) { return !ids[x]; }); }); ui.creators.sel = {}; save(); render(); toast("Deleted " + sc4.length + " creators"); } }); break; }
      case "creator-del": { var c = byId(S.creators, id); if (c) confirmBox('Delete "' + c.name + '"?', "Delete", function () { S.creators = S.creators.filter(function (x) { return x.id !== id; }); logEvent("delete", "Deleted creator " + c.name); S.campaigns.forEach(function (cp) { cp.creatorIds = cp.creatorIds.filter(function (x) { return x !== id; }); }); save(); location.hash = "#/creators"; toast("Creator deleted"); }, true); break; }
      case "kit-qr": {
        var qc = byId(S.creators, id); if (!qc || !campaignCurrent || !window.QR) break;
        var qk = D.trackingKit(campaignCurrent, qc, (campaignCurrent.deals || {})[id]); if (!qk.link) break;
        var qsvg; try { qsvg = window.QR.svg(qk.link, { label: "QR code for " + qc.name }); } catch (qe) { toast("This link is too long for a QR code", true); break; }
        qrCurrent = { svg: qsvg, link: qk.link, name: qc.name, file: D.slugify((campaignCurrent.title || "campaign") + "-" + (qc.handle || qc.name)) };
        openModal('<h2>QR code for ' + esc(qc.name) + '</h2><div class="qr-box">' + qsvg + '</div><p class="small muted" style="word-break:break-all">' + esc(qk.link) + '</p><p class="small muted">Scanning opens this tracked link, so the visit is counted for ' + esc(qc.name) + '. Use it on posters, table tents and in-venue stands. Test it with a phone before you print.</p><div class="row"><button type="button" class="btn primary" data-act="qr-png">Download PNG</button><button type="button" class="btn" data-act="qr-svg">Download SVG</button><button type="button" class="btn" data-act="close">Close</button></div>');
        break;
      }
      case "qr-svg": if (qrCurrent) download("qr-" + qrCurrent.file + ".svg", qrCurrent.svg, "image/svg+xml"); break;
      case "qr-png": if (qrCurrent) {
        var qimg = new Image(), qurl = URL.createObjectURL(new Blob([qrCurrent.svg], { type: "image/svg+xml" })), qn = qrCurrent.file;
        qimg.onload = function () {
          var cv = document.createElement("canvas"); cv.width = cv.height = 1024; var cx = cv.getContext("2d"); cx.imageSmoothingEnabled = false; cx.drawImage(qimg, 0, 0, 1024, 1024); URL.revokeObjectURL(qurl);
          cv.toBlob(function (bl) { var a = document.createElement("a"); a.href = URL.createObjectURL(bl); a.download = "qr-" + qn + ".png"; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); });
        };
        qimg.src = qurl;
      } break;
      case "kit-copy": { var kc = byId(S.creators, id); if (kc) copyText(kitText(kc), "Media kit text copied"); break; }
      case "copy-join": copyText($("#join-link").value, "Join link copied"); break;
      case "copy-join-out": copyText($("#join-out").value, "Code copied"); break;
      case "import-code": importCode(); break;
      case "import-creators": $("#file-creators").click(); break;
      case "import-cityxo": $("#file-cityxo").click(); break;
      case "import-brands": $("#file-brands").click(); break;
      case "bulk-logos": $("#file-logos").click(); break;
      case "export-creators": download("creators.csv", creatorsCSV(S.creators), "text/csv"); logEvent("export", "Creators CSV (" + S.creators.length + " rows, not encrypted)"); save(); break;
      case "export-brands": logEvent("export", "Brands CSV (" + S.brands.length + " rows, not encrypted)"); save(); download("brands.csv", D.toCSV(D.brandsToRows(S.brands), D.BRAND_COLS), "text/csv"); break;
    }
  });

  document.addEventListener("keydown", function (e) {
    var t = e.target; if (!S || e.key !== "Enter" || !t || t.id !== "gsearch") return;
    e.preventDefault(); var v = String(t.value || "").trim(), q = D.lc(v); if (!q) return;
    var hitC = S.creators.some(function (c) { return (D.lc(c.name) + " " + D.lc(c.handle) + " " + D.lc(c.city)).indexOf(q) >= 0; });
    var hitB = S.brands.some(function (b) { return (D.lc(b.name) + " " + D.lc(b.city) + " " + D.lc(b.category)).indexOf(q) >= 0; });
    if (!hitC && !hitB) { toast("Nothing found for \u201c" + v + "\u201d", true); return; }
    var target = hitC ? "#/creators" : "#/radar";
    if (hitC) { ui.creators = crInit(); ui.creators.q = v; } else { ui.radar.q = v; }
    if (location.hash === target) render(); else location.hash = target;
  });
  document.addEventListener("change", function (e) {
    var t = e.target, ch = t.getAttribute && t.getAttribute("data-change");
    if (!S) return;
    if (t.id === "bf-cat") { var nt = $("#bf-cat-note"); if (nt) nt.textContent = D.CATEGORY_NOTES[t.value] || ""; return; }
    if (ch === "cal-kind") { var kk = t.getAttribute("data-kind"), ix = ui.cal.kinds.indexOf(kk); if (t.checked && ix < 0) ui.cal.kinds.push(kk); if (!t.checked && ix >= 0) ui.cal.kinds.splice(ix, 1); render(); return; }
    if (ch === "cal-camp") { ui.cal.campaignId = t.value; render(); return; }
    if (ch === "ad-f") { ui.admin.type = t.value; ui.admin.n = 50; var ar = $("#ad-rows"); if (ar) ar.innerHTML = adminRows(); return; }
    if (ch === "img-pick") {
      var file = t.files && t.files[0], kind = t.getAttribute("data-kind"); if (!file) return;
      resizeImage(file, kind).then(function (u) { var o = { id: "p", name: "" }; o[kind === "logo" ? "logo" : "photo"] = u; $("#img-val").value = u; $("#img-prev").innerHTML = avatar(o, kind, "xl"); toast("Image ready. Save to keep it."); }).catch(function (er) { toast(er.message, true); });
      t.value = ""; return;
    }
    if (ch === "autolock") { S.settings.autoLockMin = D.num(t.value, 15); logEvent("settings", "Auto-lock set to " + t.value + " minutes"); save(); armIdle(); toast("Auto-lock set to " + t.value + " minutes"); return; }
    if (t.id === "radar-cat") { ui.radar.cat = t.value; renderRadarList(); return; }
    if (t.id === "radar-pri") { ui.radar.pri = t.value; renderRadarList(); return; }
    if (ch === "cr-f") { ui.creators[t.getAttribute("data-k")] = t.value; ui.creators.page = 1; renderCreatorList(); return; }
    if (ch === "cr-sel") { ui.creators.sel[t.getAttribute("data-id")] = t.checked; renderCreatorList(); return; }
    if (ch === "cr-selall") { crFiltered().forEach(function (c) { ui.creators.sel[c.id] = t.checked; }); renderCreatorList(); return; }
    if (ch === "inline") { var ic = byId(S.creators, t.getAttribute("data-id")), fld = t.getAttribute("data-field"); if (ic) { ic[fld] = Math.max(0, D.num(t.value, 0)); if (fld === "rateReel") ic.rateStatic = Math.round(ic.rateReel * 0.6); save(); t.classList.add("saved"); var pc = t.closest("tr") && t.closest("tr").querySelector(".progress i"); if (pc) pc.style.width = D.completeness(ic) + "%"; } return; }
    if (ch === "bk-status" || ch === "bk-vet" || ch === "bk-av") {
      if (!t.value) return; var sc = selectedCreators();
      sc.forEach(function (c) { if (ch === "bk-status") c.status = t.value; else if (ch === "bk-vet") c.vet = t.value === "clear" ? "" : t.value; else c.availability = t.value === "clear" ? "" : t.value; });
      save(); render(); toast("Updated " + sc.length + " creators"); return;
    }
    if (ch === "pitch-filter") { var pf = ui.pitch.f, k = t.getAttribute("data-k"); pf[k] = t.type === "checkbox" ? t.checked : t.value; ui.pitch.picks = null; render(); return; }
    if (ch === "stage") { var b = byId(S.brands, t.getAttribute("data-id")); if (b) moveStage(b, t.value); return; }
    if (ch === "pitch-brand") { ui.pitch.brandId = t.value; ui.pitch.picks = null; ui.pitch.band = ""; render(); return; }
    if (ch === "pitch-band") { ui.pitch.band = t.value; ui.pitch.picks = null; render(); return; }
    if (ch === "check") { var c = byId(S.creators, t.getAttribute("data-id")); if (c) { c.checklist[t.getAttribute("data-key")] = t.checked; save(); render(); } return; }
    if (t.id === "file-logos") {
      var lf = Array.prototype.slice.call(t.files || []); t.value = ""; if (!lf.length) return;
      var okN = 0, miss = [];
      lf.reduce(function (pr, f) {
        return pr.then(function () {
          var b = D.matchLogoFile(f.name, S.brands); if (!b) { miss.push(f.name); return; }
          return resizeImage(f, "logo").then(function (u) { b.logo = u; okN++; }).catch(function () { miss.push(f.name); });
        });
      }, Promise.resolve()).then(function () {
        if (okN) { logEvent("import", "Brand logos added in bulk: " + okN); save(); render(); }
        toast(okN + " logo" + (okN === 1 ? "" : "s") + " added" + (miss.length ? ". No single brand matched: " + miss.slice(0, 4).join(", ") + (miss.length > 4 ? " and " + (miss.length - 4) + " more" : "") : ""), !okN);
      });
      return;
    }
    if (t.id === "file-creators" || t.id === "file-cityxo" || t.id === "file-brands" || t.id === "file-vault" || t.id === "file-merge") { importFile(t); return; }
  });
  document.addEventListener("input", function (e) {
    if (e.target && e.target.name === "niche" && e.target.closest && e.target.closest("form")) { var have = D.splitList(e.target.value); e.target.closest("form").querySelectorAll(".niche-btn").forEach(function (bt) { var on = have.indexOf(bt.getAttribute("data-n")) >= 0; bt.classList.toggle("on", on); bt.setAttribute("aria-pressed", String(on)); }); }
    var t = e.target;
    if (t.getAttribute && t.getAttribute("data-gate") === "strength") { $("#gc-strength").innerHTML = strengthHtml(t.value); return; }
    if (t.getAttribute && t.getAttribute("data-gate") === "strength2") { $("#cp-strength").innerHTML = strengthHtml(t.value); return; }
    if (!S) return;
    if (t.id === "radar-q") { ui.radar.q = t.value; renderRadarList(); }
    if (t.id === "ad-q") { ui.admin.q = t.value; ui.admin.n = 50; var ar2 = $("#ad-rows"); if (ar2) ar2.innerHTML = adminRows(); }
    else if (t.id === "cr-q") { ui.creators.q = t.value; renderCreatorList(); }
    else if (t.getAttribute && t.getAttribute("data-pitch")) { readPitchInputs(); updatePitchPreview(); }
    else if (t.getAttribute && t.getAttribute("data-pp")) { renderProposalPreview(); if (t.name === "city" || t.name === "brandId") { var shEl = $("#pp-short"); if (shEl) { readProposal(); shEl.innerHTML = ppShortHtml(); } } }
    else if (t.getAttribute && t.getAttribute("data-cp")) { var isCr = /^cr_/.test(t.name || "") || /:stage$/.test(t.name || "") || t.name === "type"; renderCampaignPreview(); if (isCr) { renderDeals(); renderCampaignPreview(); } if (isCr || t.name === "openingDate" || /:visit(Status|Date)$/.test(t.name || "")) renderTypePanel(); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; e.preventDefault();
    if (f.id && f.id.indexOf("gate-") === 0) { handleGateSubmit(f); return; }
    if (f.id === "join-form") { handleJoinSubmit(f); return; }
    if (!S) return;
    if (f.id === "change-pass-form") { handleChangePass(f); return; }
    if (f.id === "ev-form") { saveEvent(f); return; }
    if (f.id === "sf-form") {
      var fd = new FormData(f), n = 0;
      S.creators.forEach(function (c) {
        var touched = false;
        ["followers", "avgViews", "avgEngagements", "rateReel"].forEach(function (k) { var v = D.num(fd.get("sf:" + c.id + ":" + k)); if (v > 0 && v !== c[k]) { c[k] = v; touched = true; } });
        if (touched) { n++; c.notes = String(c.notes || "").replace(/\s*Followers, views and rates not provided yet\./, ""); }
      });
      save(); logEvent("edit", "Filled stats for " + n + " creators"); toast("Saved stats for " + n + " creators"); render(); return;
    }
    if (f.id === "restore-form") { handleRestore(f); return; }
    if (f.id === "merge-open-form") { handleMergeOpen(f); return; }
    if (f.id === "merge-apply-form") { handleMergeApply(f); return; }
    if (f.id === "brand-form") submitBrand(f);
    else if (f.id === "log-form") {
      var b = byId(S.brands, f.getAttribute("data-id")), data = new FormData(f); if (!b) return;
      var note = String(data.get("note") || "").trim(), nx = data.get("next") || "";
      if (note) b.history.push(D.stageHistoryEntry("note", note, today())); b.lastTouch = today(); b.nextFollowUp = b.stage === "won" || b.stage === "lost" ? "" : nx; save(); closeModal(); render(); toast("Saved");
    } else if (f.id === "creator-new-form") {
      var o = readCreator(f), errs = D.validateCreator(o); if (errs.length) return showErrs(errs);
      if (S.creators.some(function (x) { return D.lc(x.handle) === D.lc(o.handle); })) return showErrs(["@" + o.handle + " is already in your roster."]);
      S.creators.push(Object.assign({ id: D.uid("cr"), status: "onboarded", checklist: {}, createdAt: today(), notes: "", tags: [], pastBrands: [], vet: "", availability: "", lastContact: "", log: [] }, o, { notes: "", status: "onboarded" })); save(); closeModal(); render(); toast("Creator added");
    } else if (f.id === "creator-edit-form") {
      var c = byId(S.creators, f.getAttribute("data-id")), o2 = readCreator(f), e2 = D.validateCreator(o2, { allowNoStats: true }); if (!c) return; if (e2.length) return showErrs(e2);
      if (S.creators.some(function (x) { return x.id !== c.id && D.lc(x.handle) === D.lc(o2.handle); })) return showErrs(["@" + o2.handle + " is already in your roster."]);
      Object.assign(c, o2); save(); render(); toast("Saved");
    } else if (f.id === "agency-form") {
      var d = new FormData(f); S.agency = { name: String(d.get("name") || "").trim(), owner: String(d.get("owner") || "").trim(), city: String(d.get("city") || "").trim(), email: String(d.get("email") || "").trim(), feePct: Math.max(0, Math.min(100, D.num(d.get("feePct"), 15))) };
      ui.pitch.fee = null; save(); render(); toast("Saved");
    } else if (f.id === "pp-form") {
      var pp = readProposal(), errsP = [];
      if (!pp.brandId) errsP.push("Choose the brand."); if (!pp.title) errsP.push("Give the proposal a title.");
      if (errsP.length) return showErrs(errsP);
      var ip = S.proposals.map(function (x) { return x.id; }).indexOf(pp.id), cp2 = JSON.parse(JSON.stringify(pp)); if (ip < 0) S.proposals.push(cp2); else S.proposals[ip] = cp2;
      logEvent("proposal", "Proposal saved: " + pp.title); save(); toast("Proposal saved"); location.hash = "#/proposal/" + pp.id; render();
    } else if (f.id === "cp-form") {
      var cp = readCampaign(), errs3 = [];
      if (!cp.brandId) errs3.push("Choose the brand."); if (!cp.title) errs3.push("Campaign title is required.");
      if (cp.start && cp.end && cp.end < cp.start) errs3.push("End date is before the start date.");
      if (errs3.length) return showErrs(errs3);
      var ix = S.campaigns.map(function (x) { return x.id; }).indexOf(cp.id); if (ix < 0) S.campaigns.push(JSON.parse(JSON.stringify(cp))); else S.campaigns[ix] = JSON.parse(JSON.stringify(cp)); save(); toast("Campaign saved"); location.hash = "#/campaign/" + cp.id; render();
    }
  });

  async function handleJoinSubmit(f) {
    var jc = readCreator(f), je = D.validateCreator(jc), fd = new FormData(f);
    if (fd.get("consent") !== "on") je.push("Please tick the consent box so the agency can share your profile.");
    if (je.length) return showErrs(je);
    var btn = $("button[type=submit]", f);
    try {
      setBusy(btn, true); jc.consent = true;
      $("#join-out").value = await V.encryptJoin(D.encodeJoin(jc), route().query.get("k"));
      $("#join-result").hidden = false; $("#join-result").scrollIntoView({ behavior: "smooth", block: "center" }); showErrs([]);
    } catch (err) { showErrs([err.message || "Could not encrypt your details."]); }
    finally { setBusy(btn, false); }
  }
  async function importCode() {
    try {
      var plain = await V.decryptJoin($("#join-code").value, S.keys.priv), nc = D.decodeJoin(plain);
      if (S.creators.some(function (x) { return D.lc(x.handle) === D.lc(nc.handle); })) return toast("@" + nc.handle + " is already in your roster.", true);
      S.creators.push(nc); logEvent("import", "Creator added from join code: " + nc.name); save(); render(); toast(nc.name + " added as Invited. Finish their checklist to onboard.");
    } catch (err) { toast(err.message, true); }
  }
  async function handleChangePass(f) {
    var cur = $("#cp0").value, n1 = $("#cp1").value, n2 = $("#cp2").value, chk = V.passphraseCheck(n1), errs = [];
    if (!chk.ok) errs = errs.concat(chk.problems); if (n1 !== n2) errs.push("The new passphrases do not match.");
    if (errs.length) return showErrs(errs);
    var btn = $("button[type=submit]", f);
    try { setBusy(btn, true); await V.open(readVault(), cur); }
    catch (err) { setBusy(btn, false); recordFail(); return showErrs(["Current passphrase is wrong."]); }
    try { var v = await V.createVault(n1); vaultKey = v.key; vaultMeta = v.meta; logEvent("passphrase", "Passphrase changed"); S.meta.passChangedAt = new Date().toISOString(); await save(); closeModal(); toast("Passphrase changed. Download a fresh encrypted backup."); }
    catch (err) { showErrs([err.message]); } finally { setBusy(btn, false); }
  }
  function fmtConflict(c, v) { return typeof v === "number" ? (c.field.indexOf("rate") >= 0 ? D.fmtINR(v) : D.fmtCompact(v)) : String(v == null || v === "" ? "(empty)" : v); }
  async function handleMergeOpen(f) {
    var btn = $("button[type=submit]", f);
    try {
      setBusy(btn, true);
      var r = await V.open(pendingMergeText, $("#mg-pass").value);
      pendingMerge = normalize(JSON.parse(r.plaintext));
      var res = D.mergeWorkspaces(S, pendingMerge), st = res.stats;
      openModal('<h2>Review the merge</h2><p>This backup has ' + pendingMerge.creators.length + " creators, " + pendingMerge.brands.length + " brands and " + pendingMerge.campaigns.length + " campaigns. Merging will:</p><ul><li><b>" + st.addedCreators + "</b> new creators added, <b>" + st.addedBrands + "</b> new brands, <b>" + st.addedCampaigns + "</b> new campaigns, <b>" + (st.addedProposals || 0) + "</b> new proposals</li><li><b>" + st.combined + "</b> existing records enriched (blanks filled, tags, notes and logs combined)</li><li><b>" + res.conflicts.length + "</b> conflicts where you both entered different values</li></ul>" +
        '<p class="hint">Deletions are not merged: a creator one of you deleted comes back if the other copy still has them.</p><form id="merge-apply-form" novalidate><div id="form-errs"></div>' +
        (res.conflicts.length ? '<div class="row" style="margin-bottom:8px"><button type="button" class="btn sm" data-act="merge-all-mine">Keep mine for all</button><button type="button" class="btn sm" data-act="merge-all-theirs">Use theirs for all</button></div><div class="tablewrap" style="max-height:320px;overflow:auto"><table><thead><tr><th>Record</th><th>Field</th><th>Mine</th><th>Theirs</th><th>Keep</th></tr></thead><tbody>' + res.conflicts.map(function (c) {
          return "<tr><td>" + esc(c.label) + "</td><td>" + esc(c.field) + "</td><td>" + esc(fmtConflict(c, c.mine)) + "</td><td>" + esc(fmtConflict(c, c.theirs)) + '</td><td><select data-ckey="' + esc(c.key) + '" aria-label="Keep for ' + esc(c.label + " " + c.field) + '"><option value="mine">Mine</option><option value="theirs">Theirs</option></select></td></tr>';
        }).join("") + "</tbody></table></div>" : '<p class="small">No conflicts. Everything combines cleanly.</p>') +
        '<label class="check" style="margin:12px 0"><input type="checkbox" id="mg-backup" checked> Download an encrypted backup of my current data first</label><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Apply merge</button></div></form>');
    } catch (err) { showErrs([err.message]); } finally { setBusy(btn, false); }
  }
  async function handleMergeApply(f) {
    var btn = $("button[type=submit]", f);
    try {
      setBusy(btn, true);
      var choices = {}; $$("select[data-ckey]").forEach(function (s) { if (s.value === "theirs") choices[s.getAttribute("data-ckey")] = "theirs"; });
      if ($("#mg-backup") && $("#mg-backup").checked) { var env = await V.seal(JSON.stringify(S), vaultKey, vaultMeta); download("cityxo-desk-before-merge-" + today() + ".ddvault", env, "application/json"); }
      var res = D.mergeWorkspaces(S, pendingMerge, choices);
      S = normalize(res.merged); S.keys = S.keys || (await V.generateJoinKeys());
      pendingMerge = null; pendingMergeText = ""; ui.creators = crInit();
      logEvent("merge", "Merged a backup: " + res.stats.addedCreators + " creators, " + res.stats.addedBrands + " brands, " + (res.stats.addedProposals || 0) + " proposals added, " + res.stats.combined + " combined"); await save(); closeModal(); render(); toast("Merged. " + res.stats.addedCreators + " creators and " + res.stats.addedBrands + " brands added.");
    } catch (err) { showErrs([err.message]); } finally { setBusy(btn, false); }
  }
  async function handleRestore(f) {
    var btn = $("button[type=submit]", f);
    try {
      setBusy(btn, true);
      var r = await V.open(pendingRestore, $("#rs-pass").value), data = normalize(JSON.parse(r.plaintext));
      closeModal();
      confirmBox("Replace everything in this browser with the backup (" + data.brands.length + " brands, " + data.creators.length + " creators)?", "Restore", async function () {
        var keepAu = S.audit, keepMt = S.meta; S = data; if (!S.keys) S.keys = await V.generateJoinKeys(); S.audit = keepAu; S.meta = Object.assign({}, data.meta, keepMt); logEvent("restore", "Backup restored over this workspace"); await save(); render(); toast("Backup restored");
      }, true);
    } catch (err) { showErrs([err.message]); } finally { setBusy(btn, false); }
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#modal-root .modal")) closeModal(); });

  function importFile(input) {
    var file = input.files && input.files[0]; if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast("File is over 5 MB. Split it and try again.", true); input.value = ""; return; }
    var rd = new FileReader();
    rd.onload = function () {
      try {
        if (input.id === "file-merge") {
          V.parseEnvelope(rd.result); pendingMergeText = rd.result;
          openModal('<h2>Merge a backup into this workspace</h2><p class="small muted">Enter the passphrase of the backup you are merging in. It can differ from yours. Nothing changes until you review and confirm.</p><form id="merge-open-form" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="mg-pass">Passphrase of that backup</label><input type="password" id="mg-pass" autocomplete="current-password"></div><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Open and compare</button></div></form>');
        } else if (input.id === "file-vault") {
          V.parseEnvelope(rd.result); pendingRestore = rd.result;
          openModal('<h2>Restore encrypted backup</h2><form id="restore-form" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="rs-pass">Passphrase of this backup</label><input type="password" id="rs-pass" autocomplete="current-password"></div><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Open backup</button></div></form>');
        } else if (input.id === "file-cityxo") {
          var cx = D.parseCityXO(rd.result);
          if (!cx.ok) throw new Error("This does not look like a CITY XO export. Save the Excel sheet as CSV and try again.");
          var fresh = cx.creators.filter(function (c) { return !S.creators.some(function (x) { return D.lc(x.handle) === D.lc(c.handle); }); });
          fresh.forEach(function (c) { S.creators.push(c); });
          logEvent("import", "CITY XO export: " + fresh.length + " creators added"); save(); render();
          toast("Added " + fresh.length + " new creators. " + (cx.creators.length - fresh.length) + " already in the roster, " + cx.tests + " test rows skipped, " + cx.minors + " minors flagged.");
        } else if (input.id === "file-creators") {
          var rows = D.parseCSV(rd.result), added = 0, skipped = [];
          rows.forEach(function (r, i) {
            var c = D.creatorFromRow(r), errs = D.validateCreator(c);
            if (errs.length) { skipped.push("row " + (i + 2) + ": " + errs[0]); return; }
            if (S.creators.some(function (x) { return D.lc(x.handle) === D.lc(c.handle); })) { skipped.push("row " + (i + 2) + ": @" + c.handle + " already exists"); return; }
            S.creators.push(c); added++;
          });
          logEvent("import", "Creators CSV: " + added + " added"); save(); render(); toast("Imported " + added + " creators" + (skipped.length ? ", skipped " + skipped.length + " (" + skipped[0] + ")" : ""), !added && skipped.length > 0);
        } else {
          var rows2 = D.parseCSV(rd.result), added2 = 0, skip2 = 0, upd2 = 0, newC = 0;
          rows2.forEach(function (r) {
            var b = D.brandFromRow(r); if (D.validateBrand(b).length) { skip2++; return; }
            var ex = S.brands.filter(function (x) { return D.sameBrand(x, b); })[0];
            if (ex) { newC += D.mergeBrandRow(ex, b); upd2++; return; }
            S.brands.push(b); added2++;
          });
          logEvent("import", "Brands CSV: " + added2 + " added, " + upd2 + " updated"); save(); render(); toast("Imported " + added2 + " new brands, updated " + upd2 + " existing (" + newC + " new contacts)" + (skip2 ? ", skipped " + skip2 : ""), !added2 && !upd2 && skip2 > 0);
        }
      } catch (err) { toast(err.message || "Could not read that file.", true); }
      input.value = "";
    };
    rd.onerror = function () { toast("Could not read that file.", true); };
    rd.readAsText(file);
  }

  window.__dealdesk = { get state() { return S; }, render: render, joinKey: function () { return S && S.keys ? V.pubToParam(S.keys.pub) : ""; } };
  render();
})();
