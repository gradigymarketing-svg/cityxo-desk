const test = require("node:test");
const assert = require("node:assert/strict");
const V = require("../vault.js");
const FAST = 100000; // tests use few iterations for speed; the app uses V.ITER

test("default work factor is 600k", () => assert.equal(V.ITER, 600000));

test("seal/open round trip, no plaintext in envelope", async () => {
  const { key, meta } = await V.createVault("correct horse battery staple", FAST);
  const secret = JSON.stringify({ creators: [{ name: "Ananya Sharma", phone: "9876543210" }] });
  const env = await V.seal(secret, key, meta);
  assert.ok(!env.includes("Ananya") && !env.includes("9876543210"), "envelope must not contain plaintext");
  const o = await V.open(env, "correct horse battery staple");
  assert.equal(o.plaintext, secret);
});

test("same data encrypts differently each time (fresh IV)", async () => {
  const { key, meta } = await V.createVault("correct horse battery staple", FAST);
  const a = JSON.parse(await V.seal("x", key, meta)), b = JSON.parse(await V.seal("x", key, meta));
  assert.notEqual(a.iv, b.iv); assert.notEqual(a.ct, b.ct);
});

test("wrong passphrase and tampering are rejected", async () => {
  const { key, meta } = await V.createVault("correct horse battery staple", FAST);
  const env = await V.seal("hello", key, meta);
  await assert.rejects(V.open(env, "wrong passphrase here"), /Wrong passphrase/);
  const t = JSON.parse(env); const raw = Buffer.from(t.ct, "base64"); raw[0] ^= 1; t.ct = raw.toString("base64");
  await assert.rejects(V.open(JSON.stringify(t), "correct horse battery staple"), /Wrong passphrase, or the data was changed/);
  const t2 = JSON.parse(env); t2.iter = 1000000; // changing the work factor changes the key, so it must fail
  await assert.rejects(V.open(JSON.stringify(t2), "correct horse battery staple"));
});

test("envelope validation", async () => {
  assert.throws(() => V.parseEnvelope("nope"), /not a dealdesk/);
  assert.throws(() => V.parseEnvelope('{"app":"dealdesk","v":1,"kdf":"PBKDF2-SHA256","cipher":"AES-256-GCM","salt":"a","iv":"b","ct":"c","iter":5}'), /unsupported/);
  assert.throws(() => V.parseEnvelope('{"app":"x"}'), /not a dealdesk/);
});

test("passphrase checker", () => {
  assert.equal(V.passphraseCheck("short").ok, false);
  assert.equal(V.passphraseCheck("password1234").ok, false);
  assert.equal(V.passphraseCheck("dealdesk-team-2026").ok, false);
  assert.equal(V.passphraseCheck("aaaaaaaaaaaaaa").ok, false);
  assert.equal(V.passphraseCheck("1234567890123").ok, false);
  const g = V.generatePassphrase();
  assert.match(g, /^[a-z2-9]{4}(-[a-z2-9]{4}){4}$/);
  assert.equal(V.passphraseCheck(g).ok, true);
  assert.notEqual(g, V.generatePassphrase());
  assert.equal(V.passphraseCheck("Tr0ub4dor&3-purple-xylophone").ok, true);
});

test("unicode passphrases normalise and work", async () => {
  const { key, meta } = await V.createVault("pässwörd-लंबा-वाक्य-2026", FAST);
  const env = await V.seal("ok", key, meta);
  assert.equal((await V.open(env, "pässwörd-लंबा-वाक्य-2026")).plaintext, "ok");
});

test("join codes: only the agency private key can open them", async () => {
  const agency = await V.generateJoinKeys(), other = await V.generateJoinKeys();
  const param = V.pubToParam(agency.pub);
  const code = await V.encryptJoin("DD1.secret-creator-details", param);
  assert.ok(code.startsWith("DD2."));
  assert.ok(!Buffer.from(code.slice(4), "base64url").toString().includes("secret"));
  assert.equal(await V.decryptJoin(code, agency.priv), "DD1.secret-creator-details");
  await assert.rejects(V.decryptJoin(code, other.priv), /not made for your workspace/);
  const raw = Buffer.from(code.slice(4), "base64url"); raw[raw.length - 5] ^= 1;
  await assert.rejects(V.decryptJoin("DD2." + raw.toString("base64url"), agency.priv));
  await assert.rejects(V.decryptJoin("DD1.abc", agency.priv), /not an encrypted creator code/);
  await assert.rejects(V.decryptJoin("DD2.@@@", agency.priv), /damaged/);
  assert.throws(() => V.paramToPub("short.key"), /damaged/);
  const c2 = await V.encryptJoin("same", param); assert.notEqual(code, c2);
});
