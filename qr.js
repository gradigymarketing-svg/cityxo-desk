/* CityXO Desk QR encoder: byte mode, error correction level M, versions 1-40. No network, no dependencies. */
(function (root) {
  "use strict";
  var ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  var BLK = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function dataWords(v) { return Math.floor(rawModules(v) / 8) - ECC[v] * BLK[v]; }
  function utf8(s) {
    var out = [], i, c;
    s = unescape(encodeURIComponent(String(s)));
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); out.push(c); }
    return out;
  }
  // Reed-Solomon over GF(256), polynomial 0x11D
  function gfMul(x, y) { var z = 0, i; for (i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rsDivisor(deg) {
    var res = [], i, j, root = 1; for (i = 0; i < deg - 1; i++) res.push(0); res.push(1);
    for (i = 0; i < deg; i++) { for (j = 0; j < deg; j++) { res[j] = gfMul(res[j], root); if (j + 1 < deg) res[j] ^= res[j + 1]; } root = gfMul(root, 2); }
    return res;
  }
  function rsRemainder(data, div) {
    var res = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ res.shift(); res.push(0); div.forEach(function (c, i) { res[i] ^= gfMul(c, f); }); });
    return res;
  }
  function alignPositions(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, size = v * 4 + 17, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, res = [6], pos;
    for (pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }
  function bit(x, i) { return ((x >>> i) & 1) !== 0; }

  function encode(text) {
    var bytes = utf8(text), v, cap;
    for (v = 1; v <= 40; v++) { cap = dataWords(v) * 8; if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap) break; }
    if (v > 40) throw new Error("Too long for a QR code");
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    var capBits = dataWords(v) * 8;
    put(0, Math.min(4, capBits - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var w = 0; for (var k = 0; k < 8; k++) w = (w << 1) | bits[i + k]; data.push(w); }

    // split into blocks, add error correction, interleave
    var nb = BLK[v], el = ECC[v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), blocks = [], div = rsDivisor(el), p = 0, j;
    for (i = 0; i < nb; i++) {
      var dat = data.slice(p, p + shortLen - el + (i < nShort ? 0 : 1)); p += dat.length;
      var ecc = rsRemainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) for (j = 0; j < blocks.length; j++) if (i !== shortLen - el || j >= nShort) all.push(blocks[j][i]);

    var size = v * 4 + 17, mod = [], fn = [], r, c;
    for (r = 0; r < size; r++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setFn(x, y, d) { mod[y][x] = d; fn[y][x] = true; }
    for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) setFn(x, y, d !== 2 && d !== 4);
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var ap = alignPositions(v), na = ap.length;
    for (i = 0; i < na; i++) for (j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      for (var dy2 = -2; dy2 <= 2; dy2++) for (var dx2 = -2; dx2 <= 2; dx2++) setFn(ap[i] + dx2, ap[j] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
    }
    function drawFormat(mask) {
      var d = (0 << 3) | mask, rem = d, q;   // level M = 0
      for (q = 0; q < 10; q++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var b = ((d << 10) | rem) ^ 0x5412;
      for (q = 0; q <= 5; q++) setFn(8, q, bit(b, q));
      setFn(8, 7, bit(b, 6)); setFn(8, 8, bit(b, 7)); setFn(7, 8, bit(b, 8));
      for (q = 9; q < 15; q++) setFn(14 - q, 8, bit(b, q));
      for (q = 0; q < 8; q++) setFn(size - 1 - q, 8, bit(b, q));
      for (q = 8; q < 15; q++) setFn(8, size - 15 + q, bit(b, q));
      setFn(8, size - 8, true);
    }
    drawFormat(0);
    if (v >= 7) {
      var rem = v, q; for (q = 0; q < 12; q++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = (v << 12) | rem;
      for (q = 0; q < 18; q++) { var col = bit(vb, q), a = size - 11 + q % 3, bb = Math.floor(q / 3); setFn(a, bb, col); setFn(bb, a, col); }
    }
    // zigzag data placement
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && idx < all.length * 8) { mod[y][x] = bit(all[idx >>> 3], 7 - (idx & 7)); idx++; }
      }
    }
    function applyMask(m) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var inv;
        switch (m) {
          case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = x * y % 2 + x * y % 3 === 0; break;
          case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
        if (!fn[y][x] && inv) mod[y][x] = !mod[y][x];
      }
    }
    function penalty() {
      var s = 0, y, x, run, k, dark = 0;
      function line(get) {
        var run2 = 1, i2, hist = [];
        for (i2 = 1; i2 < size; i2++) { if (get(i2) === get(i2 - 1)) { run2++; if (run2 === 5) s += 3; else if (run2 > 5) s++; } else run2 = 1; }
        var str = ""; for (i2 = 0; i2 < size; i2++) str += get(i2) ? "1" : "0";
        var re = /(?=(10111010000|00001011101))/g, mm; while ((mm = re.exec(str))) { s += 40; re.lastIndex = mm.index + 1; }
      }
      for (y = 0; y < size; y++) line(function (i2) { return mod[y][i2]; });
      for (x = 0; x < size; x++) line(function (i2) { return mod[i2][x]; });
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var c0 = mod[y][x]; if (c0 === mod[y][x + 1] && c0 === mod[y + 1][x] && c0 === mod[y + 1][x + 1]) s += 3; }
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (mod[y][x]) dark++;
      var total = size * size; k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1; s += k * 10;
      return s;
    }
    var best = 0, bestP = Infinity, m;
    for (m = 0; m < 8; m++) { applyMask(m); drawFormat(m); var pe = penalty(); if (pe < bestP) { bestP = pe; best = m; } applyMask(m); }
    applyMask(best); drawFormat(best);
    return { size: size, version: v, mask: best, get: function (x, y) { return mod[y][x]; } };
  }

  function svg(text, opts) {
    opts = opts || {}; var q = encode(text), b = opts.border == null ? 4 : opts.border, n = q.size + b * 2, d = [], x, y;
    for (y = 0; y < q.size; y++) for (x = 0; x < q.size; x++) if (q.get(x, y)) d.push("M" + (x + b) + "," + (y + b) + "h1v1h-1z");
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + " " + n + '" shape-rendering="crispEdges" role="img" aria-label="' + (opts.label || "QR code") + '"><rect width="100%" height="100%" fill="#fff"/><path d="' + d.join("") + '" fill="#000"/></svg>';
  }
  var api = { encode: encode, svg: svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QR = api;
})(typeof window !== "undefined" ? window : this);
