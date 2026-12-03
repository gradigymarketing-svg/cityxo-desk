/* CityXO Desk vault: client-side encryption using the browser's WebCrypto. No server, no keys leave the device.
 *
 *  - Data at rest: AES-256-GCM. Key derived from the workspace passphrase with PBKDF2-HMAC-SHA256 (600,000 iterations, random 16-byte salt).
 *  - Every save uses a fresh random 12-byte IV. GCM authenticates the data, so tampering or a wrong passphrase fails to open.
 *  - Creator join codes: the agency has an ECDH P-256 key pair stored inside the vault. A creator's browser encrypts their details to the
 *    agency's public key (ephemeral ECDH + HKDF + AES-GCM), so the code is unreadable on WhatsApp/email and only this workspace can open it.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DDV = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ITER = 600000;
  var te = new TextEncoder(), td = new TextDecoder();
  function subtle() {
    var c = (typeof globalThis !== "undefined" && globalThis.crypto) || (typeof self !== "undefined" && self.crypto);
    if (!c || !c.subtle) throw new Error("This browser cannot do encryption here. Open the app over https (the GitHub Pages link) in an up-to-date browser.");
    return c;
  }
  function rand(n) { var a = new Uint8Array(n); subtle().getRandomValues(a); return a; }

  /* ---------------------------------------------------------------- base64 */
  function b64(bytes) {
    var s = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(s);
  }
  function unb64(str) {
    var s = atob(str), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  function b64url(bytes) { return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64url(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return unb64(s); }

  /* ---------------------------------------------------------------- passphrase */
  var COMMON = ["password", "passphrase", "dealdesk", "cityxo", "cityxodesk", "letmein", "qwerty", "iloveyou", "welcome", "admin", "123456", "12345678", "111111", "abc123", "influencer", "marketing", "agency", "changeme", "india", "gradigy"];
  function passphraseCheck(p) {
    p = String(p || "");
    var problems = [], lower = p.toLowerCase();
    if (p.length < 12) problems.push("Use at least 12 characters.");
    COMMON.forEach(function (w) { if (lower.indexOf(w) >= 0) problems.push('Avoid common words like "' + w + '".'); });
    if (/^(.)\1+$/.test(p) || /^(?:0123|1234|2345|abcd|qwer)/i.test(p)) problems.push("Avoid repeated or sequential characters.");
    var pool = 0;
    if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^A-Za-z0-9]/.test(p)) pool += 32;
    var unique = {}; p.split("").forEach(function (ch) { unique[ch] = 1; });
    var effLen = Math.min(p.length, Object.keys(unique).length * 2.2);
    var bits = pool ? Math.floor(effLen * Math.log(pool) / Math.LN2) : 0;
    if (bits < 55 && p.length >= 12) problems.push("Too guessable. Add more random characters or use Generate.");
    var level = problems.length ? (bits < 40 ? "weak" : "fair") : bits >= 80 ? "strong" : "good";
    return { ok: problems.length === 0, bits: bits, level: level, problems: problems };
  }
  // 20 random characters from a 32-symbol alphabet without look-alikes (about 100 bits), grouped for readability.
  function generatePassphrase() {
    var alphabet = "abcdefghijkmnpqrstuvwxyz23456789", out = [], bytes = rand(40), i = 0;
    while (out.length < 20) { var b = bytes[i++]; if (b < 224) out.push(alphabet[b % 32]); if (i >= bytes.length) { bytes = rand(40); i = 0; } }
    return out.join("").match(/.{1,4}/g).join("-");
  }

  /* ---------------------------------------------------------------- vault envelope */
  async function deriveKey(passphrase, salt, iter) {
    var c = subtle();
    var base = await c.subtle.importKey("raw", te.encode(String(passphrase).normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
    return c.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  // Create a brand-new vault: returns { key, meta } where meta = { salt, iter } is needed to seal later.
  async function createVault(passphrase, iter) {
    iter = iter || ITER;
    var salt = rand(16);
    return { key: await deriveKey(passphrase, salt, iter), meta: { salt: salt, iter: iter } };
  }
  async function seal(plaintext, key, meta) {
    var iv = rand(12);
    var ct = new Uint8Array(await subtle().subtle.encrypt({ name: "AES-GCM", iv: iv }, key, te.encode(plaintext)));
    return JSON.stringify({ app: "dealdesk", v: 1, kdf: "PBKDF2-SHA256", iter: meta.iter, salt: b64(meta.salt), cipher: "AES-256-GCM", iv: b64(iv), ct: b64(ct) });
  }
  function parseEnvelope(text) {
    var env;
    try { env = JSON.parse(text); } catch (e) { throw new Error("This is not a CityXO Desk encrypted file."); }
    if (!env || env.app !== "dealdesk" || env.v !== 1 || env.kdf !== "PBKDF2-SHA256" || env.cipher !== "AES-256-GCM" || !env.salt || !env.iv || !env.ct) throw new Error("This is not a CityXO Desk encrypted file.");
    var iter = Number(env.iter);
    if (!isFinite(iter) || iter < 100000 || iter > 5000000) throw new Error("This file uses unsupported settings.");
    return env;
  }
  // Open an envelope with a passphrase. Returns { plaintext, key, meta }.
  async function open(envText, passphrase) {
    var env = parseEnvelope(envText);
    var salt = unb64(env.salt), iter = Number(env.iter);
    var key = await deriveKey(passphrase, salt, iter);
    var pt;
    try { pt = await subtle().subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct)); }
    catch (e) { throw new Error("Wrong passphrase, or the data was changed."); }
    return { plaintext: td.decode(pt), key: key, meta: { salt: salt, iter: iter } };
  }

  /* ---------------------------------------------------------------- join codes (hybrid public-key encryption) */
  async function generateJoinKeys() {
    var c = subtle();
    var kp = await c.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    var pub = await c.subtle.exportKey("jwk", kp.publicKey), priv = await c.subtle.exportKey("jwk", kp.privateKey);
    return { pub: pub, priv: priv };
  }
  function pubToParam(pub) { return pub.x + "." + pub.y; }
  function paramToPub(param) {
    var parts = String(param || "").split(".");
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]{43}$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) throw new Error("The link's encryption key is damaged. Ask for a fresh link.");
    return { kty: "EC", crv: "P-256", x: parts[0], y: parts[1], ext: true };
  }
  async function aesFromShared(sharedBits, salt) {
    var c = subtle();
    var hk = await c.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
    return c.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: salt, info: te.encode("dealdesk join v1") }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function encryptJoin(text, pubParam) {
    var c = subtle(), pubJwk = paramToPub(pubParam);
    var agencyPub = await c.subtle.importKey("jwk", pubJwk, { name: "ECDH", namedCurve: "P-256" }, false, []);
    var eph = await c.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    var bits = await c.subtle.deriveBits({ name: "ECDH", public: agencyPub }, eph.privateKey, 256);
    var salt = rand(16), iv = rand(12), key = await aesFromShared(bits, salt);
    var ct = new Uint8Array(await c.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, te.encode(text)));
    var ephPub = await c.subtle.exportKey("jwk", eph.publicKey);
    return "DD2." + b64url(te.encode(JSON.stringify({ x: ephPub.x, y: ephPub.y, s: b64url(salt), i: b64url(iv), c: b64url(ct) })));
  }
  async function decryptJoin(code, privJwk) {
    code = String(code || "").trim();
    if (code.indexOf("DD2.") !== 0) throw new Error("This is not an encrypted creator code (it should start with DD2.). Ask the creator to use your latest join link.");
    var c = subtle(), o;
    try { o = JSON.parse(td.decode(unb64url(code.slice(4)))); } catch (e) { throw new Error("The creator code is damaged. Ask the creator to copy it again."); }
    try {
      var ephPub = await c.subtle.importKey("jwk", paramToPub(o.x + "." + o.y), { name: "ECDH", namedCurve: "P-256" }, false, []);
      var priv = await c.subtle.importKey("jwk", privJwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
      var bits = await c.subtle.deriveBits({ name: "ECDH", public: ephPub }, priv, 256);
      var key = await aesFromShared(bits, unb64url(o.s));
      return td.decode(await c.subtle.decrypt({ name: "AES-GCM", iv: unb64url(o.i) }, key, unb64url(o.c)));
    } catch (e) {
      throw new Error("This code was not made for your workspace, or it was changed. Ask the creator to use your latest join link.");
    }
  }

  return {
    ITER: ITER, passphraseCheck: passphraseCheck, generatePassphrase: generatePassphrase,
    createVault: createVault, seal: seal, open: open, parseEnvelope: parseEnvelope,
    generateJoinKeys: generateJoinKeys, pubToParam: pubToParam, paramToPub: paramToPub, encryptJoin: encryptJoin, decryptJoin: decryptJoin
  };
});
