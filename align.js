// مطابقة ما سُمع مع نص المصحف: تطبيع الكتابة العثمانية ثم محاذاة كلمة بكلمة.
(function (root) {
  const DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
  function norm(w) {
    return String(w).replace(DIAC, "")
      .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "")
      .replace(/[^ء-ي]/g, "");
  }
  function tokens(text) { return String(text).split(/\s+/).map(norm).filter(Boolean); }
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j), cur = new Array(n + 1);
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      [prev, cur] = [cur, prev];
    }
    return prev[n];
  }
  function sim(a, b) { if (a === b) return 1; return 1 - lev(a, b) / Math.max(a.length, b.length); }
  const OK = 0.8;
  function cost(a, b) { const s = sim(a, b); return s >= OK ? 0 : s >= 0.5 ? 0.7 : 1.1; }

  const PREFIXES = [tokens("أعوذ بالله من الشيطان الرجيم"), tokens("بسم الله الرحمن الرحيم")];
  // يحذف الاستعاذة والبسملة من بداية ما سُمع إذا لم تكن البسملة هي الكلمات المنتظرة.
  function stripOpeners(H, expectedNext) {
    let changed = true;
    while (changed && H.length) {
      changed = false;
      for (const P of PREFIXES) {
        if (P === PREFIXES[1] && expectedNext === "بسم") continue;
        let k = 0;
        while (k < P.length && k < H.length && sim(H[k], P[k]) >= 0.7) k++;
        if (k >= Math.min(P.length, 3) && (k === P.length || k === H.length)) { H = H.slice(k); changed = true; }
      }
    }
    return H;
  }

  // E: الكلمات المنتظرة مطبّعة (كل الصفحة)، p: موضع الكلمة التالية، H: ما سُمع مطبّعًا.
  // يعيد قائمة عمليات على مواضع E >= p بالترتيب: {t:"m"|"s"|"d", j, h}
  function align(E, p, H) {
    const w0 = Math.max(0, p - 12), w1 = Math.min(E.length, p + H.length + 6);
    const S = E.slice(w0, w1), m = S.length, n = H.length, P = p - w0;
    const INS = 0.9, DEL = 0.8;
    const D = [], B = [];
    for (let i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(Infinity)); B.push(new Array(m + 1).fill(-1)); }
    for (let j = 0; j <= m; j++) { if (j <= P) { D[0][j] = 0; B[0][j] = 0; } else { D[0][j] = D[0][j - 1] + DEL; B[0][j] = 2; } }
    for (let i = 1; i <= n; i++) for (let j = 0; j <= m; j++) {
      let best = D[i - 1][j] + INS, bc = 1;
      if (j >= 1) {
        const dl = D[i][j - 1] + (j - 1 < P ? 0 : DEL); if (dl < best) { best = dl; bc = 2; }
        const sb = D[i - 1][j - 1] + cost(H[i - 1], S[j - 1]); if (sb < best) { best = sb; bc = 3; }
        if (i >= 2 && cost(H[i - 2] + H[i - 1], S[j - 1]) === 0) { const mg = D[i - 2][j - 1]; if (mg < best) { best = mg; bc = 4; } }
        if (j >= 2 && cost(H[i - 1], S[j - 2] + S[j - 1]) === 0) { const sp = D[i - 1][j - 2]; if (sp < best) { best = sp; bc = 5; } }
      }
      D[i][j] = best; B[i][j] = bc;
    }
    let bj = 0;
    for (let j = 0; j <= m; j++) if (D[n][j] < D[n][bj] - 1e-9 || (Math.abs(D[n][j] - D[n][bj]) < 1e-9 && j > bj)) bj = j;
    const ops = []; let i = n, j = bj, trailing = [], sawAligned = false;
    while (i > 0 || j > 0) {
      const c = B[i][j];
      if (c === 0 || c === -1) break;
      if (c === 1) { if (!sawAligned) trailing.unshift(H[i - 1]); i--; continue; }
      sawAligned = true;
      if (c === 2) { ops.push({ t: "d", j: j - 1 }); j--; }
      else if (c === 3) { ops.push({ t: sim(H[i - 1], S[j - 1]) >= OK ? "m" : "s", j: j - 1, h: H[i - 1] }); i--; j--; }
      else if (c === 4) { const h = H[i - 2] + " " + H[i - 1]; ops.push({ t: sim(H[i - 2] + H[i - 1], S[j - 1]) >= OK ? "m" : "s", j: j - 1, h }); i -= 2; j--; }
      else if (c === 5) { const t = sim(H[i - 1], S[j - 2] + S[j - 1]) >= OK ? "m" : "s"; ops.push({ t, j: j - 1, h: H[i - 1] }, { t, j: j - 2, h: H[i - 1] }); i--; j -= 2; }
    }
    ops.reverse();
    const out = ops.filter(o => o.j >= P).map(o => ({ ...o, j: o.j + w0 }));
    const matches = out.filter(o => o.t === "m").length;
    const lastJ = out.length ? out[out.length - 1].j : p - 1;
    // كلمات زائدة في آخر المقطع بعد آخر كلمة متطابقة = محاولة خاطئة للكلمة التالية
    if (trailing.length && trailing.length <= 3 && lastJ + 1 < E.length && lastJ + 1 >= p) {
      out.push({ t: "s", j: lastJ + 1, h: trailing.join(" ") });
    }
    if (!matches && H.length > 4) return { ops: [], noise: true };
    return { ops: out, noise: false };
  }

  const api = { norm, tokens, sim, align, stripOpeners };
  if (typeof module !== "undefined") module.exports = api; else root.HIFZ = api;
})(typeof self !== "undefined" ? self : this);
