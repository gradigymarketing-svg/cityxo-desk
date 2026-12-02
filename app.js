/* dealdesk app: all data stays in this browser, encrypted with your passphrase (see vault.js). No server, no tracking. */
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
  function titleCase(s) { return String(s || "").replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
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
  function blank() { return { v: 1, agency: { name: "", owner: "", email: "", city: "", feePct: 15 }, creators: [], brands: [], campaigns: [], keys: null, settings: { autoLockMin: 15 } }; }
  function normalize(o) {
    var b = blank();
    if (!o || typeof o !== "object") return b;
    b.agency = Object.assign(b.agency, o.agency || {});
    b.settings = Object.assign(b.settings, o.settings || {});
    b.keys = o.keys && o.keys.pub && o.keys.priv ? o.keys : null;
    b.creators = Array.isArray(o.creators) ? o.creators : [];
    b.brands = Array.isArray(o.brands) ? o.brands : [];
    b.campaigns = Array.isArray(o.campaigns) ? o.campaigns : [];
    b.brands.forEach(function (x) {
      x.signals = x.signals || {}; x.contact = x.contact || {}; x.history = x.history || []; x.stage = D.STAGES.indexOf(x.stage) >= 0 ? x.stage : "lead";
    });
    b.creators.forEach(function (x) { x.checklist = x.checklist || {}; x.niche = x.niche || []; x.languages = x.languages || []; });
    b.campaigns.forEach(function (x) { x.results = x.results || {}; x.creatorIds = x.creatorIds || []; });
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

  /* ---------------------------------------------------------------- routing */
  var NAV = [
    ["dashboard", "Dashboard", "◧"], ["radar", "Brand Radar", "◎"], ["pipeline", "Pipeline", "▤"], ["pitch", "Pitch Match", "✦"],
    ["creators", "Creators", "☺"], ["campaigns", "Case Studies", "▣"], ["data", "Data & Settings", "⚙"]
  ];
  var lastGenerated = "", pendingRestore = "";
  var ui = { radar: { q: "", cat: "", pri: "" }, creators: { q: "", status: "" }, pitch: { brandId: "", band: "", fee: null, goal: "", picks: {} } };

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
    var due = D.followUpsDue(S.brands, today()).length;
    side.innerHTML = '<div class="logo"><i>d</i>dealdesk</div><nav class="nav">' + NAV.map(function (n) {
      var on = r.name === n[0] || (n[0] === "creators" && r.name === "creator") || (n[0] === "campaigns" && r.name === "campaign");
      return '<a href="#/' + n[0] + '"' + (on ? ' class="on" aria-current="page"' : "") + '><span class="ico">' + n[2] + "</span>" + n[1] +
        (n[0] === "pipeline" && due ? '<span class="count" title="Follow-ups due">' + due + "</span>" : "") + "</a>";
    }).join("") + '</nav><div class="side-foot">' + (memoryOnly ? "Saving is blocked in this browser. Download an encrypted backup from Data." : "Encrypted on this device.") + '<button class="btn sm lock-btn" data-act="lock">Lock now</button></div>';
    var views = { dashboard: viewDashboard, radar: viewRadar, pipeline: viewPipeline, pitch: viewPitch, creators: viewCreators, creator: viewCreator, campaigns: viewCampaigns, campaign: viewCampaign, data: viewData };
    var fn = views[r.name] || viewDashboard;
    main.innerHTML = fn(r);
    var t = (NAV.filter(function (n) { return n[0] === r.name; })[0] || [0, "dealdesk"])[1];
    document.title = t + " - dealdesk";
    if (r.name === "radar") renderRadarList();
    if (r.name === "creators") renderCreatorList();
    if (r.name === "pitch") updatePitchPreview();
    if (r.name === "campaign") bindCampaign();
  }
  window.addEventListener("hashchange", function () { closeModal(); render(); window.scrollTo(0, 0); });

  /* ---------------------------------------------------------------- shared fragments */
  function priBadge(p) { return '<span class="badge b-' + p.label.toLowerCase() + '">' + p.label + "</span>"; }
  function sampleBadge(x) { return x.sample ? ' <span class="badge b-sample">Sample</span>' : ""; }
  function emptyData() { return !S.brands.length && !S.creators.length && !S.campaigns.length; }
  function loadSampleBtn() { return '<button class="btn primary" data-act="load-sample">Load sample data</button>'; }

  /* ---------------------------------------------------------------- dashboard */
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
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>' + esc(b.name) + '</b><div class="small due">Due ' + relDay(b.nextFollowUp) + "</div></div>" +
        '<div class="row no-print"><button class="btn sm primary" data-act="followup" data-id="' + esc(b.id) + '">Draft message</button></div></div>';
    }).join("") : '<p class="muted">Nothing due. Pitched brands get a follow-up date automatically.</p>') + "</div>";
    h += '<div class="card"><h2>Best leads right now</h2>' + (pri.length ? pri.slice(0, 5).map(function (x) {
      return '<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)"><div><b>' + esc(x.b.name) + "</b> " + priBadge(x.p) +
        '<div class="small muted">' + (x.p.signal.reasons.slice(0, 2).join(", ") || "No signals yet") + "</div></div>" +
        '<a class="btn sm no-print" href="#/radar">View</a></div>';
    }).join("") : '<p class="muted">No open leads. Add brands in Brand Radar.</p>') + "</div></div>";
    h += '<div class="grid g2" style="margin-top:16px"><div class="card"><h2>Pipeline</h2>' + funnel(st) + "</div>";
    h += '<div class="card"><h2>Creator onboarding</h2>' + (incomplete.length ? incomplete.slice(0, 5).map(function (c) {
      var p = D.checklistProgress(c);
      return '<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="row" style="justify-content:space-between"><a href="#/creator/' + esc(c.id) + '"><b>' + esc(c.name) + '</b></a><span class="small muted">' + p.done + "/" + p.total + '</span></div><div class="progress"><i style="width:' + p.pct + '%"></i></div></div>';
    }).join("") : '<p class="muted">Every creator has a complete checklist.</p>') + "</div></div>";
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
    var cats = Object.keys(D.CATEGORY_NICHES);
    return '<div class="page-head"><div><h1>Brand Radar</h1><p>Brands ranked by how likely they are to spend on creators now, and how well your roster fits them. You enter the signals you notice; nothing is scraped.</p></div>' +
      '<div class="row no-print"><button class="btn" data-act="import-brands">Import CSV</button><button class="btn primary" data-act="brand-new">Add brand</button></div></div>' +
      '<div class="toolbar no-print"><input type="search" id="radar-q" placeholder="Search brands" aria-label="Search brands" value="' + esc(ui.radar.q) + '">' +
      '<select id="radar-cat" aria-label="Category"><option value="">All categories</option>' + cats.map(function (c) { return '<option value="' + c + '"' + (ui.radar.cat === c ? " selected" : "") + ">" + titleCase(c) + "</option>"; }).join("") + "</select>" +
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
        '<div class="empty"><h3>No brands yet</h3><p>Add a brand you want to win, tick the signals you have noticed, and dealdesk ranks it against your creators.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + '<button class="btn" data-act="brand-new">Add a brand</button></div></div>';
      return;
    }
    el.innerHTML = items.map(function (x) {
      var b = x.b, p = x.p;
      var stale = p.signal.ageDays > 60 ? '<span class="badge b-warm" title="Signals were noted a while ago">Signals ' + p.signal.ageDays + " days old</span> " : "";
      return '<article class="lead"><div><div class="title"><b>' + esc(b.name) + "</b>" + sampleBadge(b) + ' <span class="chip plain">' + esc(titleCase(b.category)) + "</span>" + (b.city ? '<span class="muted small">' + esc(b.city) + "</span>" : "") +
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
    var cats = Object.keys(D.CATEGORY_NICHES);
    var bands = Object.keys(D.BUDGET_BANDS);
    return '<h2>' + (b.id ? "Edit brand" : "Add brand") + '</h2><form id="brand-form" data-id="' + esc(b.id || "") + '" novalidate><div id="form-errs"></div>' +
      '<div class="fgrid"><div class="field"><label class="f" for="bf-name">Brand name *</label><input type="text" id="bf-name" name="name" value="' + esc(b.name) + '" required></div>' +
      '<div class="field"><label class="f" for="bf-handle">Instagram handle</label><input type="text" id="bf-handle" name="handle" value="' + esc(b.handle) + '" placeholder="brandname"></div>' +
      '<div class="field"><label class="f" for="bf-cat">Category</label><select id="bf-cat" name="category">' + cats.map(function (c) { return '<option value="' + c + '"' + (b.category === c ? " selected" : "") + ">" + titleCase(c) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label class="f" for="bf-city">City</label><input type="text" id="bf-city" name="city" value="' + esc(b.city) + '"></div>' +
      '<div class="field"><label class="f" for="bf-band">Likely budget (per campaign, INR)</label><select id="bf-band" name="budgetBand">' + bands.map(function (c) { return '<option value="' + c + '"' + (b.budgetBand === c ? " selected" : "") + ">" + (c === "unknown" ? "Not sure" : c.replace("<", "Under ").replace("L", " lakh").replace("k", "k")) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field"><label class="f" for="bf-lang">Languages</label><input type="text" id="bf-lang" name="languages" value="' + esc((b.languages || []).join(", ")) + '" placeholder="hindi, english"></div>' +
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
      budgetBand: f.get("budgetBand"), languages: D.splitList(f.get("languages")), contact: { name: String(f.get("contactName") || "").trim(), email: String(f.get("contactEmail") || "").trim(), phone: b && b.contact ? b.contact.phone : "" },
      signalDate: f.get("signalDate") || today(), notes: f.get("notes") || "", signals: {}
    };
    D.SIGNALS.forEach(function (s) { obj.signals[s.key] = f.get("sig_" + s.key) === "on"; });
    var errs = D.validateBrand(obj); if (errs.length) return showErrs(errs);
    if (b) Object.assign(b, obj);
    else S.brands.push(Object.assign({ id: D.uid("br"), stage: "lead", lastTouch: "", nextFollowUp: "", history: [], createdAt: today() }, obj));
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
    $("#out-sent").onclick = function () { copyText(text, "Copied. Brand moved to Pitched with a follow-up in 4 days."); markPitched(b, "Outreach sent."); closeModal(); render(); };
  }
  function markPitched(b, note) {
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
        return '<div class="kcard"><b>' + esc(b.name) + sampleBadge(b) + '</b><div class="muted small">' + esc(titleCase(b.category)) + (b.city ? " · " + esc(b.city) : "") + "</div>" +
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
    var h = '<div class="page-head"><div><h1>Pitch Match</h1><p>Pick a brand and dealdesk ranks your creators for it, adds up the cost and expected views, and writes the pitch.</p></div></div>';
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
    var matches = D.matchCreators(brand, S.creators, { n: 8 });
    if (!ui.pitch.picks) { ui.pitch.picks = {}; matches.slice(0, 3).forEach(function (m) { ui.pitch.picks[m.creator.id] = { on: true, reels: 1, stories: 0 }; }); }
    if (!matches.length) return h + '<div class="empty"><h3>No creator fits ' + esc(cur.name) + ' yet</h3><p>Add creators with niches such as ' + esc((D.CATEGORY_NICHES[cur.category] || []).join(", ") || "the brand's category") + ".</p></div>";
    h += '<div class="split"><div class="card"><h2>Matched creators</h2>' + matches.map(function (m) {
      var c = m.creator, pk = ui.pitch.picks[c.id] || { on: false, reels: 1, stories: 0 };
      return '<div class="pickrow"><input type="checkbox" data-pitch="1" data-pick="' + esc(c.id) + '" aria-label="Include ' + esc(c.name) + '"' + (pk.on ? " checked" : "") + '><div><b>' + esc(c.name) + '</b> <span class="score-pill">' + m.score + '</span><div class="small muted">' + D.fmtCompact(c.followers) + " followers · " + D.fmtCompact(c.avgViews) + " avg views · " + D.fmtINR(c.rateReel) + "/Reel" + (c.status !== "onboarded" ? " · not onboarded" : "") + "</div></div>" +
        '<label class="mini small">Reels <input type="number" min="0" max="20" data-pitch="1" data-reels="' + esc(c.id) + '" value="' + pk.reels + '"></label><label class="mini small">Stories <input type="number" min="0" max="50" data-pitch="1" data-stories="' + esc(c.id) + '" value="' + pk.stories + '"></label>' +
        '<div class="why">' + esc(m.reasons.join(" · ") || "Low fit") + "</div></div>";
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
    el.innerHTML = '<div class="tiles"><div class="tile"><div class="n">' + D.fmtINR(p.total) + '</div><div class="l">Total</div></div><div class="tile"><div class="n">' + D.fmtCompact(p.totalViews) + '</div><div class="l">Expected views</div></div><div class="tile"><div class="n">' + (p.cpm == null ? "-" : D.fmtINR(p.cpm)) + '</div><div class="l">Per 1,000 views</div></div></div>' +
      '<pre class="copy" id="pitch-text"></pre><div class="row no-print" style="margin-top:12px"><button class="btn primary" data-act="pitch-copy">Copy pitch</button><button class="btn" data-act="print">Print / Save as PDF</button><button class="btn" data-act="pitch-sent">Mark brand as pitched</button></div>';
    $("#pitch-text").textContent = p.text;
  }

  /* ---------------------------------------------------------------- creators */
  function viewCreators() {
    var link = location.origin && location.origin !== "null" && S.keys ? location.origin + location.pathname + "#/join?k=" + V.pubToParam(S.keys.pub) + (S.agency.name ? "&a=" + encodeURIComponent(S.agency.name) : "") : "";
    return '<div class="page-head"><div><h1>Creators</h1><p>Your roster. Send the join link to a creator, they fill the form and send back a code, and you paste it here. No accounts, no server.</p></div>' +
      '<div class="row no-print"><button class="btn" data-act="import-cityxo">Import CITY XO export</button><button class="btn" data-act="import-creators">Import CSV</button><button class="btn" data-act="export-creators">Export CSV</button><button class="btn primary" data-act="creator-new">Add creator</button></div></div>' +
      '<div class="card no-print" style="margin-bottom:16px"><h2>Onboard a creator</h2><div class="split"><div><label class="f">1. Send this link</label>' + (link ? '<div class="row"><input type="text" readonly value="' + esc(link) + '" id="join-link" aria-label="Join link"><button class="btn" data-act="copy-join">Copy</button></div>' : '<p class="small muted">Open dealdesk from its web address (GitHub Pages) to get a shareable join link.</p>') +
      '<div class="hint">The creator fills a form on their phone and gets an encrypted code that only your workspace can open.</div></div><div><label class="f" for="join-code">2. Paste the code they send back</label><div class="row"><input type="text" id="join-code" placeholder="DD1...."><button class="btn primary" data-act="import-code">Add to roster</button></div></div></div></div>' +
      '<div class="toolbar no-print"><input type="search" id="cr-q" placeholder="Search creators" aria-label="Search creators" value="' + esc(ui.creators.q) + '"><select id="cr-status" aria-label="Status"><option value="">All statuses</option><option value="onboarded"' + (ui.creators.status === "onboarded" ? " selected" : "") + '>Onboarded</option><option value="invited"' + (ui.creators.status === "invited" ? " selected" : "") + '>Invited</option></select></div>' +
      '<div id="creator-list"></div><input type="file" id="file-creators" accept=".csv,text/csv" hidden><input type="file" id="file-cityxo" accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values" hidden>';
  }
  function renderCreatorList() {
    var el = $("#creator-list"); if (!el) return;
    var q = D.lc(ui.creators.q);
    var items = S.creators.filter(function (c) {
      if (ui.creators.status && c.status !== ui.creators.status) return false;
      return !q || (D.lc(c.name) + " " + D.lc(c.handle) + " " + D.splitList(c.niche).join(" ") + " " + D.lc(c.city)).indexOf(q) >= 0;
    });
    if (!items.length) { el.innerHTML = S.creators.length ? '<div class="empty"><h3>No creators match</h3></div>' : '<div class="empty"><h3>No creators yet</h3><p>Add a creator, import a CSV, or send them the join link.</p><div class="row" style="justify-content:center;margin-top:10px">' + loadSampleBtn() + '<button class="btn" data-act="creator-new">Add creator</button></div></div>'; return; }
    var onb = S.creators.filter(function (c) { return c.status === "onboarded"; });
    el.innerHTML = '<div class="tablewrap"><table><thead><tr><th>Creator</th><th>Niche · City</th><th>Followers</th><th>Avg views</th><th>Reel rate</th><th>Rate check</th><th>Checklist</th></tr></thead><tbody>' + items.map(function (c) {
      var rc = D.rateCheck(c, onb), pr = D.checklistProgress(c);
      var rb = rc.status === "high" ? '<span class="badge b-bad">High</span>' : rc.status === "low" ? '<span class="badge b-warm">Low</span>' : rc.status === "ok" ? '<span class="badge b-ok">In line</span>' : '<span class="badge b-muted">' + (rc.status === "few" ? "Need 3+ peers" : "Add data") + "</span>";
      return '<tr><td><a href="#/creator/' + esc(c.id) + '"><b>' + esc(c.name) + "</b></a>" + sampleBadge(c) + '<div class="small muted">' + handleLink(c.handle) + " " + (c.status === "onboarded" ? '<span class="badge b-ok">Onboarded</span>' : '<span class="badge b-warm">Invited</span>') + "</div></td>" +
        "<td>" + D.splitList(c.niche).map(function (n) { return '<span class="chip">' + esc(n) + "</span>"; }).join("") + '<div class="small muted">' + esc(c.city) + "</div></td><td>" + D.fmtCompact(c.followers) + "</td><td>" + D.fmtCompact(c.avgViews) + "</td><td>" + D.fmtINR(c.rateReel) + "</td><td>" + rb + '</td><td style="min-width:110px"><div class="small">' + pr.done + "/" + pr.total + '</div><div class="progress"><i style="width:' + pr.pct + '%"></i></div></td></tr>';
    }).join("") + "</tbody></table></div>";
  }
  function creatorFields(c) {
    c = c || {};
    function inp(id, name, label, val, type, extra) { return '<div class="field"><label class="f" for="' + id + '">' + label + '</label><input type="' + (type || "text") + '" id="' + id + '" name="' + name + '" value="' + esc(val == null ? "" : val) + '" ' + (extra || "") + "></div>"; }
    return '<div class="fgrid">' + inp("cf-name", "name", "Name *", c.name) + inp("cf-handle", "handle", "Instagram handle *", c.handle, "text", 'placeholder="username"') +
      inp("cf-niche", "niche", "Niche (comma separated)", (c.niche || []).join(", "), "text", 'placeholder="food, lifestyle"') + inp("cf-city", "city", "City", c.city) +
      inp("cf-lang", "languages", "Languages", (c.languages || []).join(", "), "text", 'placeholder="hindi, english"') + inp("cf-fol", "followers", "Followers *", c.followers || "", "number", 'min="0"') +
      inp("cf-views", "avgViews", "Average Reel views (last 10 Reels)", c.avgViews || "", "number", 'min="0"') + inp("cf-eng", "avgEngagements", "Average likes+comments+saves+shares per Reel", c.avgEngagements || "", "number", 'min="0"') +
      inp("cf-rr", "rateReel", "Rate per Reel (INR)", c.rateReel || "", "number", 'min="0"') + inp("cf-rs", "rateStory", "Rate per Story (INR)", c.rateStory || "", "number", 'min="0"') +
      inp("cf-email", "email", "Email", c.email, "email") + inp("cf-phone", "phone", "Phone / WhatsApp", c.phone) + "</div>";
  }
  function readCreator(form) {
    var f = new FormData(form);
    return {
      name: String(f.get("name") || "").trim(), handle: String(f.get("handle") || "").trim().replace(/^@/, ""), niche: D.splitList(f.get("niche")), city: String(f.get("city") || "").trim(),
      languages: D.splitList(f.get("languages")), followers: D.num(f.get("followers")), avgViews: D.num(f.get("avgViews")), avgEngagements: D.num(f.get("avgEngagements")),
      rateReel: D.num(f.get("rateReel")), rateStory: D.num(f.get("rateStory")), rateStatic: Math.round(D.num(f.get("rateReel")) * 0.6),
      email: String(f.get("email") || "").trim(), phone: String(f.get("phone") || "").trim(), notes: f.get("notes") !== null ? f.get("notes") : undefined, status: f.get("status") || undefined
    };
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
    var h = '<div class="page-head no-print"><div><h1>' + esc(c.name) + sampleBadge(c) + "</h1><p>" + handleLink(c.handle) + " · " + (c.status === "onboarded" ? "Onboarded" : "Invited, not yet onboarded") + '</p></div><div class="row"><a class="btn" href="#/creators">Back</a><button class="btn danger" data-act="creator-del" data-id="' + esc(c.id) + '">Delete</button></div></div>';
    h += '<div class="split"><div class="no-print"><form id="creator-edit-form" data-id="' + esc(c.id) + '" class="card" novalidate><h2>Details</h2><div id="form-errs"></div>' + creatorFields(c) +
      '<div class="field"><label class="f" for="cf-status">Status</label><select id="cf-status" name="status"><option value="invited"' + (c.status === "invited" ? " selected" : "") + '>Invited</option><option value="onboarded"' + (c.status === "onboarded" ? " selected" : "") + '>Onboarded</option></select></div>' +
      '<div class="field"><label class="f" for="cf-notes">Notes</label><textarea id="cf-notes" name="notes">' + esc(c.notes) + '</textarea></div><button class="btn primary" type="submit">Save changes</button></form>' +
      '<div class="card" style="margin-top:16px"><h2>Onboarding checklist</h2><div class="progress" style="margin-bottom:10px"><i style="width:' + pr.pct + '%"></i></div>' + D.CHECKLIST.map(function (i) {
        return '<label class="check" style="margin-bottom:8px"><input type="checkbox" data-change="check" data-id="' + esc(c.id) + '" data-key="' + i.key + '"' + (c.checklist[i.key] ? " checked" : "") + "> " + esc(i.label) + "</label>";
      }).join("") + '<p class="hint">This tracks what you have collected. Keep sensitive numbers in your own secure system, not here.</p></div>' +
      '<div class="card" style="margin-top:16px"><h2>Rate check</h2><div class="callout ' + (rc.status === "high" ? "bad" : rc.status === "low" ? "warn" : "") + '">' + esc(rc.message) + (rc.median ? " Your roster median is " + D.fmtINR(rc.median) + " per 1,000 views." : "") + '</div><p class="hint">Compares only against the other onboarded creators in your roster, not outside market data.</p></div></div>';
    h += '<div><div class="kit" id="kit"><div class="kit-top"><span>' + esc(S.agency.name || "Creator media kit") + '</span><span>Creator media kit</span></div><h1>' + esc(c.name) + '</h1><div class="muted">' + handleLink(c.handle) + (c.city ? " · " + esc(c.city) : "") + '</div><div style="margin-top:8px">' +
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
    return h + '<div class="tablewrap"><table><thead><tr><th>Campaign</th><th>Brand</th><th>Views</th><th>Engagement</th><th>Cost / 1K views</th><th></th></tr></thead><tbody>' + S.campaigns.map(function (cp) {
      var b = byId(S.brands, cp.brandId), m = D.campaignMetrics(cp);
      return '<tr><td><b>' + esc(cp.title) + "</b>" + sampleBadge(cp) + '</td><td>' + esc(b ? b.name : "-") + "</td><td>" + (m.views ? D.fmtCompact(m.views) : "-") + "</td><td>" + (m.er == null ? "-" : (m.er * 100).toFixed(1) + "%") + "</td><td>" + (m.cpm == null ? "-" : D.fmtINR(m.cpm)) + '</td><td><a class="btn sm" href="#/campaign/' + esc(cp.id) + '">Open</a></td></tr>';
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
      n("cp-budget", "budget", "Total spend (INR)", cp.budget) + "</div>" +
      '<div class="field"><label class="f">Creators</label><div class="checks">' + (S.creators.length ? S.creators.map(function (c) { return '<label class="check"><input type="checkbox" name="cr_' + esc(c.id) + '" data-cp="1"' + (cp.creatorIds.indexOf(c.id) >= 0 ? " checked" : "") + "> " + esc(c.name) + "</label>"; }).join("") : '<span class="muted small">Add creators first.</span>') + "</div></div>" +
      "<h3>Results</h3><div class=\"fgrid three\">" + n("r-reach", "reach", "Accounts reached", cp.results.reach) + n("r-views", "views", "Views", cp.results.views) + n("r-likes", "likes", "Likes", cp.results.likes) + n("r-comments", "comments", "Comments", cp.results.comments) + n("r-saves", "saves", "Saves", cp.results.saves) + n("r-shares", "shares", "Shares / sends", cp.results.shares) + n("r-clicks", "clicks", "Link clicks", cp.results.clicks) + n("r-sales", "sales", "Sales attributed (INR)", cp.results.sales) + "</div>" +
      '<div class="field"><label class="f" for="cp-quote">Brand quote (only if they said it and agreed to share it)</label><input type="text" id="cp-quote" name="quote" value="' + esc(cp.quote) + '" data-cp="1"></div><div class="field"><label class="f" for="cp-learn">What worked</label><textarea id="cp-learn" name="learnings" data-cp="1">' + esc(cp.learnings) + '</textarea></div><button class="btn primary" type="submit">Save campaign</button></form>' +
      '<div class="card"><h2>Case study</h2><div id="cp-preview"></div></div></div>';
    return h;
  }
  var campaignCurrent = null;
  function campaignDraft() {
    var q = route().query, b = q.get("b");
    return { id: D.uid("cp"), brandId: b && byId(S.brands, b) ? b : "", title: "", creatorIds: [], budget: "", start: "", end: "", results: {}, quote: "", learnings: "" };
  }
  function readCampaign() {
    var form = $("#cp-form"); if (!form) return campaignCurrent;
    var f = new FormData(form), cp = campaignCurrent;
    cp.brandId = f.get("brandId") || ""; cp.title = String(f.get("title") || "").trim(); cp.start = f.get("start") || ""; cp.end = f.get("end") || ""; cp.budget = D.num(f.get("budget"));
    cp.creatorIds = S.creators.filter(function (c) { return f.get("cr_" + c.id) === "on"; }).map(function (c) { return c.id; });
    ["reach", "views", "likes", "comments", "saves", "shares", "clicks", "sales"].forEach(function (k) { cp.results[k] = D.num(f.get(k)); });
    cp.quote = String(f.get("quote") || "").trim(); cp.learnings = String(f.get("learnings") || "").trim();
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
  }
  function bindCampaign() { renderCampaignPreview(); }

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
      main.innerHTML = '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><i>d</i>dealdesk</div><h1 style="margin-top:12px">Create your private workspace</h1><p class="muted">Everything you add is encrypted with this passphrase before it is saved, and it never leaves this browser. ' +
        (hasLegacy() ? "Your existing data will be encrypted and the readable copy deleted." : "") + '</p><form id="gate-create-form" class="card" novalidate><div id="form-errs"></div>' +
        '<div class="field"><label class="f" for="gc-pass">Team passphrase</label><input type="password" id="gc-pass" autocomplete="new-password" data-gate="strength"><div id="gc-strength"></div></div>' +
        '<div class="field"><label class="f" for="gc-pass2">Repeat passphrase</label><input type="password" id="gc-pass2" autocomplete="new-password"></div>' +
        '<div class="row" style="margin-bottom:12px"><button type="button" class="btn sm" data-act="gen-pass">Generate a strong passphrase</button></div><div id="gc-generated"></div>' +
        '<label class="check" style="margin-bottom:14px"><input type="checkbox" id="gc-ack"> I understand that if the passphrase is lost, the data cannot be recovered by anyone, including the developer.</label>' +
        '<button class="btn primary" type="submit">Create workspace</button></form>' + restore + "</div>";
    } else {
      main.innerHTML = '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><i>d</i>dealdesk</div><h1 style="margin-top:12px">Unlock workspace</h1><p class="muted">' + esc(gateNote || "Enter your team passphrase. Data is decrypted only in this browser tab.") +
        '</p><form id="gate-unlock-form" class="card" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="gu-pass">Passphrase</label><input type="password" id="gu-pass" autocomplete="current-password"></div><button class="btn primary" type="submit" id="gu-btn">Unlock</button></form>' +
        restore + '<p style="margin-top:16px"><button class="btn sm danger ghost" data-act="erase-vault">Erase this workspace from this browser</button></p></div>';
    }
    document.title = "Unlock - dealdesk";
    var f = $("#gc-pass") || $("#gu-pass"); if (f) f.focus();
  }
  function lockNow(note) {
    S = null; vaultKey = null; vaultMeta = null; saveChain = Promise.resolve(); clearTimeout(idleTimer);
    lastPitch = null; campaignCurrent = null;
    ui.radar = { q: "", cat: "", pri: "" }; ui.creators = { q: "", status: "" }; ui.pitch = { brandId: "", band: "", fee: null, goal: "", picks: {} };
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
    await save(); startAutoLock(); location.hash = "#/dashboard"; render();
  }
  async function createWorkspace(pass) {
    var v = await V.createVault(pass), legacy = null;
    try { var raw = localStorage.getItem(LEGACY_KEY); if (raw) legacy = JSON.parse(raw); } catch (e) { legacy = null; }
    vaultKey = v.key; vaultMeta = v.meta; S = legacy ? normalize(legacy) : blank();
    S.keys = await V.generateJoinKeys();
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
          failCount++; blockedUntil = Date.now() + Math.min(30, Math.pow(2, failCount - 1)) * 1000;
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

  /* ---------------------------------------------------------------- data & settings */
  function viewData() {
    var sample = S.brands.concat(S.creators, S.campaigns).filter(function (x) { return x.sample; }).length;
    return '<div class="page-head"><div><h1>Data &amp; Settings</h1><p>Everything lives in this browser. Export a backup regularly, and before clearing browser data.</p></div></div><div class="grid g2">' +
      '<form class="card" id="agency-form"><h2>Your agency</h2><div class="field"><label class="f" for="ag-name">Agency name</label><input type="text" id="ag-name" name="name" value="' + esc(S.agency.name) + '"></div><div class="fgrid"><div class="field"><label class="f" for="ag-owner">Your name</label><input type="text" id="ag-owner" name="owner" value="' + esc(S.agency.owner) + '"></div><div class="field"><label class="f" for="ag-city">Home city</label><input type="text" id="ag-city" name="city" value="' + esc(S.agency.city) + '"></div><div class="field"><label class="f" for="ag-email">Email</label><input type="email" id="ag-email" name="email" value="' + esc(S.agency.email) + '"></div><div class="field"><label class="f" for="ag-fee">Default agency fee (%)</label><input type="number" id="ag-fee" name="feePct" min="0" max="100" value="' + esc(S.agency.feePct) + '"></div></div><button class="btn primary" type="submit">Save</button></form>' +
            '<div class="card"><h2>Security</h2><p class="small muted">Stored only in this browser, encrypted with AES-256-GCM. The passphrase is never saved or sent anywhere.</p><div class="row"><button class="btn primary" data-act="lock">Lock now</button><button class="btn" data-act="change-pass">Change passphrase</button></div>' +
      '<div class="field" style="margin-top:12px"><label class="f" for="al">Auto-lock after inactivity</label><select id="al" data-change="autolock">' + [5, 15, 30, 60].map(function (m) { return '<option value="' + m + '"' + (D.num(S.settings.autoLockMin, 15) === m ? " selected" : "") + ">" + m + " minutes</option>"; }).join("") + '</select></div>' +
      '<div class="row"><button class="btn" data-act="rotate-keys">Reset join links</button></div><div class="hint">Makes old join links and unused creator codes stop working.</div></div>' +
      '<div class="card"><h2>Backup</h2><p class="small muted">Encrypted backups are safe to keep in Drive or send to a teammate. They open only with your passphrase. Share the passphrase separately, ideally through a password manager.</p><div class="row"><button class="btn primary" data-act="export-vault">Download encrypted backup</button><button class="btn" data-act="import-vault">Restore encrypted backup</button></div>' +
      '<h3 style="margin-top:14px">Plain-text exports</h3><p class="small muted">CSV files are NOT encrypted. Keep them safe and delete them after use.</p><div class="row"><button class="btn" data-act="export-creators">Export creators CSV</button><button class="btn" data-act="export-brands">Export brands CSV</button></div><input type="file" id="file-vault" accept=".ddvault,application/json" hidden></div>' +
'<div class="card"><h2>Sample data</h2><p class="muted small">Invented brands, creators and a campaign so you can try every screen. ' + sample + " sample items loaded.</p><div class=\"row\">" + loadSampleBtn() + '<button class="btn" data-act="remove-sample"' + (sample ? "" : " disabled") + ">Remove sample data</button></div></div>" +
      '<div class="card"><h2>Reset</h2><p class="muted small">Delete the data but keep your passphrase, or erase the whole workspace including the passphrase.</p><div class="row"><button class="btn danger" data-act="reset">Delete all data</button><button class="btn danger" data-act="erase-vault">Erase workspace</button></div></div></div>' +
      '<div class="card" style="margin-top:16px"><h2>How the scores work</h2><p class="small">Priority = 60% signal score + 40% creator fit. Signal weights: ' + D.SIGNALS.map(function (s) { return esc(s.label) + " (" + s.weight + ")"; }).join(", ") + '. Signals lose weight as they age (full for 30 days, then 75%, 50%, 30%). Creator fit rewards niche match, same city, shared language, engagement and a Reel rate that fits the budget. These are rules of thumb you can judge for yourself, not predictions.</p></div>';
  }

  /* ---------------------------------------------------------------- join (creator-facing) */
  function viewJoin(q) {
    var agency = q.get("a") || "", keyOk = true;
    try { V.paramToPub(q.get("k")); } catch (e) { keyOk = false; }
    if (!keyOk) return '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><i>d</i>dealdesk</div><h1 style="margin-top:12px">This link is incomplete</h1><p class="muted">It is missing the agency\'s encryption key, so your details cannot be protected. Please ask ' + (agency ? esc(agency) : "the agency") + " for a fresh join link.</p></div>";
    return '<div class="joinwrap"><div class="logo" style="color:var(--ink)"><i>d</i>dealdesk</div><h1 style="margin-top:12px">Join ' + (agency ? esc(agency) + "'s" : "the") + ' creator roster</h1><p class="muted">Fill this in. Nothing is uploaded: your details are encrypted on this device so only ' + (agency ? esc(agency) : "the agency") + " can read them. You get a code to send on WhatsApp or email.</p>" +
      '<form id="join-form" class="card" novalidate><div id="form-errs"></div>' + creatorFields({}) + '<div class="field"><label class="f" for="cf-notes">Anything else brands should know?</label><textarea id="cf-notes" name="notes"></textarea></div><label class="check" style="margin-bottom:14px"><input type="checkbox" name="consent"> I agree to share this profile with brands through the agency.</label><button class="btn primary" type="submit">Create my code</button></form>' +
      '<div id="join-result" class="card" style="margin-top:16px" hidden><h2>Your code</h2><p class="small muted">Copy this and send it to ' + (agency ? esc(agency) : "the agency") + '.</p><textarea id="join-out" readonly style="min-height:110px;font-family:monospace;font-size:12.5px"></textarea><div class="row" style="margin-top:10px"><button class="btn primary" data-act="copy-join-out">Copy code</button></div></div></div>';
  }
  function bindJoin() { /* handled by delegated submit */ }

  /* ---------------------------------------------------------------- events */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]"); if (!t) return;
    var act = t.getAttribute("data-act"), id = t.getAttribute("data-id");
    if (!S && ["gen-pass", "copy-gen", "erase-vault", "copy-join-out", "close", "modal-bg"].indexOf(act) < 0) return;
    if (act === "modal-bg") { if (e.target === t) closeModal(); return; }
    if (act === "to-pitch") { ui.pitch.brandId = id; ui.pitch.band = ""; ui.pitch.picks = null; return; }
    e.preventDefault && act !== "to-pitch" && e.preventDefault();
    var b = id ? byId(S.brands, id) : null;
    switch (act) {
      case "close": closeModal(); break;
      case "lock": lockNow("Locked."); break;
      case "gen-pass": {
        lastGenerated = V.generatePassphrase(); $("#gc-pass").value = lastGenerated; $("#gc-pass2").value = lastGenerated; $("#gc-strength").innerHTML = strengthHtml(lastGenerated);
        $("#gc-generated").innerHTML = '<div class="callout warn"><b>Save this passphrase now</b> in your team password manager. It is shown only here.<div style="font-family:monospace;font-size:16px;margin:8px 0" id="gen-text"></div><button type="button" class="btn sm" data-act="copy-gen">Copy</button></div>';
        $("#gen-text").textContent = lastGenerated; break;
      }
      case "copy-gen": if (lastGenerated) copyText(lastGenerated, "Passphrase copied. Paste it into your password manager."); break;
      case "erase-vault": confirmBox("Erase the encrypted workspace from this browser? Without an encrypted backup and its passphrase, the data is gone for good.", "Erase workspace", function () {
        try { localStorage.removeItem(VKEY); localStorage.removeItem(LEGACY_KEY); } catch (e) { }
        S = null; vaultKey = null; vaultMeta = null; gateNote = ""; render(); toast("Workspace erased");
      }, true); break;
      case "change-pass": openModal('<h2>Change passphrase</h2><form id="change-pass-form" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="cp0">Current passphrase</label><input type="password" id="cp0" autocomplete="current-password"></div><div class="field"><label class="f" for="cp1">New passphrase</label><input type="password" id="cp1" autocomplete="new-password" data-gate="strength2"><div id="cp-strength"></div></div><div class="field"><label class="f" for="cp2">Repeat new passphrase</label><input type="password" id="cp2" autocomplete="new-password"></div><p class="hint">Old encrypted backups still open with the old passphrase. Download a fresh backup afterwards.</p><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Change passphrase</button></div></form>'); break;
      case "rotate-keys": confirmBox("Reset join links? Links already sent to creators stop working, and so do codes they have not yet sent back.", "Reset", function () {
        V.generateJoinKeys().then(function (k) { S.keys = k; return save(); }).then(function () { render(); toast("Join links reset. Copy the new link from Creators."); });
      }); break;
      case "export-vault": V.seal(JSON.stringify(S), vaultKey, vaultMeta).then(function (env) { download("dealdesk-backup-" + today() + ".ddvault", env, "application/json"); toast("Encrypted backup downloaded"); }); break;
      case "import-vault": $("#file-vault").click(); break;
      case "load-sample": {
        var s = window.DD_SAMPLE(); S.creators = S.creators.concat(s.creators); S.brands = S.brands.concat(s.brands); S.campaigns = S.campaigns.concat(s.campaigns);
        save(); render(); toast("Sample data loaded"); break;
      }
      case "remove-sample": confirmBox("Remove all sample brands, creators and campaigns? Your own data is kept.", "Remove", function () {
        var drop = function (x) { return !x.sample; }; S.brands = S.brands.filter(drop); S.creators = S.creators.filter(drop); S.campaigns = S.campaigns.filter(drop);
        S.campaigns = S.campaigns.filter(function (c) { return byId(S.brands, c.brandId); }); save(); render(); toast("Sample data removed");
      }); break;
      case "reset": confirmBox("Delete ALL brands, creators and campaigns in this browser? This cannot be undone. Download a backup first if unsure.", "Delete everything", function () { var keep = S.keys, st = S.settings; S = blank(); S.keys = keep; S.settings = st; save(); render(); toast("All data deleted"); }, true); break;
      case "brand-new": openModal(brandForm()); break;
      case "brand-edit": if (b) openModal(brandForm(b)); break;
      case "brand-del": if (b) confirmBox('Delete "' + b.name + '"? Its campaigns stay but lose the brand link.', "Delete", function () { S.brands = S.brands.filter(function (x) { return x.id !== b.id; }); save(); render(); toast("Brand deleted"); }, true); break;
      case "outreach": if (b) outreachModal(b); break;
      case "followup": if (b) followUpModal(b); break;
      case "log": if (b) logModal(b); break;
      case "campaign-from": location.hash = "#/campaign/new?b=" + encodeURIComponent(id); break;
      case "campaign-new": location.hash = "#/campaign/new"; break;
      case "campaign-del": confirmBox("Delete this campaign?", "Delete", function () { S.campaigns = S.campaigns.filter(function (c) { return c.id !== id; }); save(); location.hash = "#/campaigns"; toast("Campaign deleted"); }, true); break;
      case "cp-copy": copyText($("#cp-text").textContent, "Case study copied"); break;
      case "print": window.print(); break;
      case "pitch-copy": if (lastPitch) copyText(lastPitch.text, "Pitch copied"); break;
      case "pitch-sent": { var pb = byId(S.brands, ui.pitch.brandId); if (pb) { if (pb.stage === "lead") { markPitched(pb, "Pitch with creator plan sent."); toast("Marked as pitched. Follow-up in 4 days."); } else toast("This brand is already past the Lead stage."); } break; }
      case "creator-new": creatorModal(); break;
      case "creator-del": { var c = byId(S.creators, id); if (c) confirmBox('Delete "' + c.name + '"?', "Delete", function () { S.creators = S.creators.filter(function (x) { return x.id !== id; }); S.campaigns.forEach(function (cp) { cp.creatorIds = cp.creatorIds.filter(function (x) { return x !== id; }); }); save(); location.hash = "#/creators"; toast("Creator deleted"); }, true); break; }
      case "kit-copy": { var kc = byId(S.creators, id); if (kc) copyText(kitText(kc), "Media kit text copied"); break; }
      case "copy-join": copyText($("#join-link").value, "Join link copied"); break;
      case "copy-join-out": copyText($("#join-out").value, "Code copied"); break;
      case "import-code": importCode(); break;
      case "import-creators": $("#file-creators").click(); break;
      case "import-cityxo": $("#file-cityxo").click(); break;
      case "import-brands": $("#file-brands").click(); break;
      case "export-creators": download("creators.csv", D.toCSV(S.creators.map(function (c) { return Object.assign({}, c, { niche: (c.niche || []).join(";"), languages: (c.languages || []).join(";") }); }), ["name", "handle", "niche", "city", "languages", "followers", "avgViews", "avgEngagements", "rateReel", "rateStory", "rateStatic", "email", "phone", "status"]), "text/csv"); break;
      case "export-brands": download("brands.csv", D.toCSV(S.brands.map(function (x) { return Object.assign({}, x, { contactName: x.contact.name, contactEmail: x.contact.email }); }), ["name", "handle", "category", "city", "budgetBand", "contactName", "contactEmail", "stage", "lastTouch", "nextFollowUp", "notes"]), "text/csv"); break;
    }
  });

  document.addEventListener("change", function (e) {
    var t = e.target, ch = t.getAttribute && t.getAttribute("data-change");
    if (!S) return;
    if (ch === "autolock") { S.settings.autoLockMin = D.num(t.value, 15); save(); armIdle(); toast("Auto-lock set to " + t.value + " minutes"); return; }
    if (t.id === "radar-cat") { ui.radar.cat = t.value; renderRadarList(); return; }
    if (t.id === "radar-pri") { ui.radar.pri = t.value; renderRadarList(); return; }
    if (t.id === "cr-status") { ui.creators.status = t.value; renderCreatorList(); return; }
    if (ch === "stage") { var b = byId(S.brands, t.getAttribute("data-id")); if (b) moveStage(b, t.value); return; }
    if (ch === "pitch-brand") { ui.pitch.brandId = t.value; ui.pitch.picks = null; ui.pitch.band = ""; render(); return; }
    if (ch === "pitch-band") { ui.pitch.band = t.value; ui.pitch.picks = null; render(); return; }
    if (ch === "check") { var c = byId(S.creators, t.getAttribute("data-id")); if (c) { c.checklist[t.getAttribute("data-key")] = t.checked; save(); render(); } return; }
    if (t.id === "file-creators" || t.id === "file-cityxo" || t.id === "file-brands" || t.id === "file-vault") { importFile(t); return; }
  });
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t.getAttribute && t.getAttribute("data-gate") === "strength") { $("#gc-strength").innerHTML = strengthHtml(t.value); return; }
    if (t.getAttribute && t.getAttribute("data-gate") === "strength2") { $("#cp-strength").innerHTML = strengthHtml(t.value); return; }
    if (!S) return;
    if (t.id === "radar-q") { ui.radar.q = t.value; renderRadarList(); }
    else if (t.id === "cr-q") { ui.creators.q = t.value; renderCreatorList(); }
    else if (t.getAttribute && t.getAttribute("data-pitch")) { readPitchInputs(); updatePitchPreview(); }
    else if (t.getAttribute && t.getAttribute("data-cp")) { renderCampaignPreview(); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target; e.preventDefault();
    if (f.id && f.id.indexOf("gate-") === 0) { handleGateSubmit(f); return; }
    if (f.id === "join-form") { handleJoinSubmit(f); return; }
    if (!S) return;
    if (f.id === "change-pass-form") { handleChangePass(f); return; }
    if (f.id === "restore-form") { handleRestore(f); return; }
    if (f.id === "brand-form") submitBrand(f);
    else if (f.id === "log-form") {
      var b = byId(S.brands, f.getAttribute("data-id")), data = new FormData(f); if (!b) return;
      var note = String(data.get("note") || "").trim(), nx = data.get("next") || "";
      if (note) b.history.push(D.stageHistoryEntry("note", note, today())); b.lastTouch = today(); b.nextFollowUp = b.stage === "won" || b.stage === "lost" ? "" : nx; save(); closeModal(); render(); toast("Saved");
    } else if (f.id === "creator-new-form") {
      var o = readCreator(f), errs = D.validateCreator(o); if (errs.length) return showErrs(errs);
      if (S.creators.some(function (x) { return D.lc(x.handle) === D.lc(o.handle); })) return showErrs(["@" + o.handle + " is already in your roster."]);
      S.creators.push(Object.assign({ id: D.uid("cr"), status: "onboarded", checklist: {}, createdAt: today(), notes: "" }, o, { notes: "", status: "onboarded" })); save(); closeModal(); render(); toast("Creator added");
    } else if (f.id === "creator-edit-form") {
      var c = byId(S.creators, f.getAttribute("data-id")), o2 = readCreator(f), e2 = D.validateCreator(o2); if (!c) return; if (e2.length) return showErrs(e2);
      if (S.creators.some(function (x) { return x.id !== c.id && D.lc(x.handle) === D.lc(o2.handle); })) return showErrs(["@" + o2.handle + " is already in your roster."]);
      Object.assign(c, o2); save(); render(); toast("Saved");
    } else if (f.id === "agency-form") {
      var d = new FormData(f); S.agency = { name: String(d.get("name") || "").trim(), owner: String(d.get("owner") || "").trim(), city: String(d.get("city") || "").trim(), email: String(d.get("email") || "").trim(), feePct: Math.max(0, Math.min(100, D.num(d.get("feePct"), 15))) };
      ui.pitch.fee = null; save(); render(); toast("Saved");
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
      S.creators.push(nc); save(); render(); toast(nc.name + " added as Invited. Finish their checklist to onboard.");
    } catch (err) { toast(err.message, true); }
  }
  async function handleChangePass(f) {
    var cur = $("#cp0").value, n1 = $("#cp1").value, n2 = $("#cp2").value, chk = V.passphraseCheck(n1), errs = [];
    if (!chk.ok) errs = errs.concat(chk.problems); if (n1 !== n2) errs.push("The new passphrases do not match.");
    if (errs.length) return showErrs(errs);
    var btn = $("button[type=submit]", f);
    try { setBusy(btn, true); await V.open(readVault(), cur); }
    catch (err) { setBusy(btn, false); return showErrs(["Current passphrase is wrong."]); }
    try { var v = await V.createVault(n1); vaultKey = v.key; vaultMeta = v.meta; await save(); closeModal(); toast("Passphrase changed. Download a fresh encrypted backup."); }
    catch (err) { showErrs([err.message]); } finally { setBusy(btn, false); }
  }
  async function handleRestore(f) {
    var btn = $("button[type=submit]", f);
    try {
      setBusy(btn, true);
      var r = await V.open(pendingRestore, $("#rs-pass").value), data = normalize(JSON.parse(r.plaintext));
      closeModal();
      confirmBox("Replace everything in this browser with the backup (" + data.brands.length + " brands, " + data.creators.length + " creators)?", "Restore", async function () {
        S = data; if (!S.keys) S.keys = await V.generateJoinKeys(); await save(); render(); toast("Backup restored");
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
        if (input.id === "file-vault") {
          V.parseEnvelope(rd.result); pendingRestore = rd.result;
          openModal('<h2>Restore encrypted backup</h2><form id="restore-form" novalidate><div id="form-errs"></div><div class="field"><label class="f" for="rs-pass">Passphrase of this backup</label><input type="password" id="rs-pass" autocomplete="current-password"></div><div class="foot"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Open backup</button></div></form>');
        } else if (input.id === "file-cityxo") {
          var cx = D.parseCityXO(rd.result);
          if (!cx.ok) throw new Error("This does not look like a CITY XO export. Save the Excel sheet as CSV and try again.");
          var fresh = cx.creators.filter(function (c) { return !S.creators.some(function (x) { return D.lc(x.handle) === D.lc(c.handle); }); });
          fresh.forEach(function (c) { S.creators.push(c); });
          save(); render();
          toast("Added " + fresh.length + " new creators. " + (cx.creators.length - fresh.length) + " already in the roster, " + cx.tests + " test rows skipped, " + cx.minors + " minors flagged.");
        } else if (input.id === "file-creators") {
          var rows = D.parseCSV(rd.result), added = 0, skipped = [];
          rows.forEach(function (r, i) {
            var c = D.creatorFromRow(r), errs = D.validateCreator(c);
            if (errs.length) { skipped.push("row " + (i + 2) + ": " + errs[0]); return; }
            if (S.creators.some(function (x) { return D.lc(x.handle) === D.lc(c.handle); })) { skipped.push("row " + (i + 2) + ": @" + c.handle + " already exists"); return; }
            S.creators.push(c); added++;
          });
          save(); render(); toast("Imported " + added + " creators" + (skipped.length ? ", skipped " + skipped.length + " (" + skipped[0] + ")" : ""), !added && skipped.length > 0);
        } else {
          var rows2 = D.parseCSV(rd.result), added2 = 0, skip2 = 0;
          rows2.forEach(function (r) { var b = D.brandFromRow(r); if (D.validateBrand(b).length) { skip2++; return; } S.brands.push(b); added2++; });
          save(); render(); toast("Imported " + added2 + " brands" + (skip2 ? ", skipped " + skip2 : ""), !added2 && skip2 > 0);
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
