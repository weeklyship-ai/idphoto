// 證件照排版：純邏輯（瀏覽器與 Node 共用）。長度單位為 mm，除非變數名稱寫 px。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IDPhoto = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // head: 建議頭長（頭頂到下巴）；rule: 主管機關寫明的範圍；top: 頭頂到上緣。
  const SPECS = [
    { id: 'tw2', name: '2 吋', w: 35, h: 45, head: 34, rule: [32, 36], top: 4.5, use: '護照、身分證', src: '領事局、戶政司規定' },
    { id: 'tw1', name: '1 吋', w: 28, h: 35, head: 25, top: 3.5, use: '駕照、證書、報名表' },
    { id: 'half', name: '2 吋半身', w: 42, h: 47, head: 27, top: 5, use: '履歷、學生證' },
    { id: 'us', name: '美國簽證', w: 51, h: 51, head: 30, rule: [25, 35], top: 5, use: '2×2 英吋', src: '美國國務院規定' },
    { id: 'cn', name: '台胞證', w: 33, h: 48, head: 30, top: 4, use: '各代辦說法不一，請先確認' },
    { id: 'custom', name: '自訂', w: 30, h: 40, head: 28, top: 4, use: '自己輸入寬高' },
  ];
  const PAPERS = [
    { id: '4x6', name: '4×6 相紙', w: 152.4, h: 101.6, dpi: 600 },
    { id: '5x7', name: '5×7 相紙', w: 177.8, h: 127, dpi: 600 },
    { id: 'a4', name: 'A4', w: 297, h: 210, dpi: 300 },
  ];
  const LIMITS = { side: [15, 100], calib: [40, 60], gapMax: 3, margin: 2.4, strip: 5, ruler: 50 };

  const num = (v, lo, hi, dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
  const round1 = (n) => Math.round(n * 10) / 10;

  function customSpec(w, h) {
    const base = SPECS.find((s) => s.id === 'custom');
    w = round1(num(w, LIMITS.side[0], LIMITS.side[1], base.w));
    h = round1(num(h, LIMITS.side[0], LIMITS.side[1], base.h));
    const head = round1(Math.min(h * 0.72, w * 0.95));
    return Object.assign({}, base, { w, h, head, top: round1((h - head) * 0.4) });
  }
  // 頭長可調範圍：有規定就鎖在規定內，沒有規定就用版面比例。
  function headRange(spec) {
    if (spec.rule) return spec.rule.slice();
    return [round1(Math.min(spec.h * 0.4, spec.w * 0.6)), round1(Math.min(spec.h * 0.85, spec.w * 1.15))];
  }
  function topRange(spec, head) { return [1, Math.max(1, round1(spec.h - head - 1))]; }
  function fit(spec, adj) {
    const [lo, hi] = headRange(spec);
    const head = num(adj && adj.head, lo, hi, Math.min(hi, Math.max(lo, spec.head)));
    const [tl, th] = topRange(spec, head);
    const top = num(adj && adj.top, tl, th, Math.min(th, Math.max(tl, spec.top)));
    return { head, top };
  }

  // marks（px，照片轉正後的座標）：crown 頭頂 y、chin 下巴 y、cx 臉中線 x。
  function cropRect(marks, spec, adj) {
    const { head, top } = fit(spec, adj);
    const pxPerMm = (marks.chin - marks.crown) / head;
    if (!(pxPerMm > 0) || !Number.isFinite(pxPerMm)) return null;
    const w = spec.w * pxPerMm;
    const h = spec.h * pxPerMm;
    return { x: marks.cx - w / 2, y: marks.crown - top * pxPerMm, w, h, dpi: pxPerMm * 25.4, head, top };
  }
  // 照片繞中心多轉 d 度時，頭部中心跟著轉、頭長不變，標線才會留在臉上。
  function rotateMarks(m, d, W, H) {
    const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const half = (m.chin - m.crown) / 2, dx = m.cx - W / 2, dy = m.crown + half - H / 2;
    const x = dx * c - dy * s + W / 2, y = dx * s + dy * c + H / 2;
    return { crown: y - half, chin: y + half, cx: x };
  }
  // 裁切框是否超出原照片（考慮傾斜角 deg；照片繞中心旋轉）。回傳超出的 px，0 表示沒有。
  function overflow(rect, imgW, imgH, deg) {
    const a = (-(deg || 0) * Math.PI) / 180;
    const c = Math.cos(a), s = Math.sin(a);
    let worst = 0;
    for (const [px, py] of [[rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x, rect.y + rect.h], [rect.x + rect.w, rect.y + rect.h]]) {
      const dx = px - imgW / 2, dy = py - imgH / 2;
      const x = dx * c - dy * s + imgW / 2, y = dx * s + dy * c + imgH / 2;
      worst = Math.max(worst, -x, -y, x - imgW, y - imgH);
    }
    return worst > 0.5 ? worst : 0;
  }

  const nFit = (len, size, gap) => Math.max(0, Math.floor((len + gap + 1e-6) / (size + gap)));

  // 把一種（或兩種）尺寸排進紙張。scale 是列印補正倍率：內容放大，紙張不變。
  // 回傳的座標都是「檔案上的 mm」，已含補正。
  function layout(paper, specs, opt) {
    const o = opt || {};
    const k = num(o.scale, 0.8, 1.25, 1);
    const [A, B] = specs;
    let best = null;
    for (const flip of [false, true]) {
      const PW = (flip ? paper.h : paper.w) / k, PH = (flip ? paper.w : paper.h) / k;
      const m = LIMITS.margin / k;
      for (const strip of o.ruler === false ? ['none'] : ['bottom', 'right']) {
        const W = PW - 2 * m - (strip === 'right' ? LIMITS.strip : 0);
        const H = PH - 2 * m - (strip === 'bottom' ? LIMITS.strip : 0);
        if (strip === 'bottom' && W < LIMITS.ruler + 2) continue;
        if (strip === 'right' && H < LIMITS.ruler + 2) continue;
        for (const gap of [LIMITS.gapMax, 2, 1.5, 1]) {
          const ca = nFit(W, A.w, gap), cb = B ? nFit(W, B.w, gap) : 0;
          const maxA = nFit(H, A.h, gap);
          if (!ca || !maxA || (B && !cb)) continue;
          for (let ra = B ? 1 : maxA; ra <= maxA; ra++) {
            const rb = B ? nFit(H - ra * (A.h + gap), B.h, gap) : 0;
            if (B && !rb) continue;
            const na = ra * ca, nb = rb * cb;
            const score = [B ? Math.min(na, nb) : na, na + nb, gap, flip ? 0 : 1];
            if (best && !better(score, best.score)) continue;
            best = { score, flip, PW, PH, strip, gap, ca, cb, ra, rb, na, nb };
          }
        }
      }
    }
    if (!best) return null;
    const { PW, PH, strip, gap, ca, cb, ra, rb } = best;
    const wa = ca * A.w + (ca - 1) * gap, wb = B ? cb * B.w + (cb - 1) * gap : 0;
    const gw = Math.max(wa, wb);
    const gh = ra * A.h + (ra - 1) * gap + (B ? gap + rb * B.h + (rb - 1) * gap : 0);
    const x0 = (PW - gw - (strip === 'right' ? LIMITS.strip : 0)) / 2;
    const y0 = (PH - gh - (strip === 'bottom' ? LIMITS.strip : 0)) / 2;
    const cells = [];
    const put = (spec, i, cols, rows, y, wide) => {
      const off = x0 + (gw - wide) / 2;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ i, x: (off + c * (spec.w + gap)) * k, y: (y + r * (spec.h + gap)) * k, w: spec.w * k, h: spec.h * k });
    };
    put(A, 0, ca, ra, y0, wa);
    if (B) put(B, 1, cb, rb, y0 + ra * (A.h + gap), wb);
    let ruler = null;
    if (strip === 'bottom') ruler = { x: (PW - LIMITS.ruler) / 2 * k, y: (y0 + gh + 1.5) * k, len: LIMITS.ruler * k, dir: 'h' };
    if (strip === 'right') ruler = { x: (x0 + gw + 1.5) * k, y: (PH - LIMITS.ruler) / 2 * k, len: LIMITS.ruler * k, dir: 'v' };
    return { w: PW * k, h: PH * k, cells, ruler, gap, scale: k, counts: B ? [best.na, best.nb] : [best.na] };
  }
  function better(a, b) {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i];
    return false;
  }

  // 量到的 50 mm 校正尺長度 → 補正倍率。usedScale 是那張紙當時使用的倍率。
  function calibrate(measured, usedScale) {
    if (typeof measured !== 'number' || !Number.isFinite(measured) || measured < LIMITS.calib[0] || measured > LIMITS.calib[1]) return null;
    const s = (num(usedScale, 0.8, 1.25, 1) * LIMITS.ruler) / measured;
    return Math.min(1.25, Math.max(0.8, Math.round(s * 10000) / 10000));
  }

  // 在 JPEG 寫入 DPI（JFIF APP0），列印軟體才知道實際大小。輸入與輸出都是 Uint8Array。
  function setJpegDpi(bytes, dpi) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('not a JPEG');
    const d = Math.round(num(dpi, 1, 65535, 300));
    const hasJfif = bytes.length >= 20 && bytes[2] === 0xff && bytes[3] === 0xe0
      && bytes[6] === 0x4a && bytes[7] === 0x46 && bytes[8] === 0x49 && bytes[9] === 0x46 && bytes[10] === 0;
    if (hasJfif) {
      const out = bytes.slice();
      out[13] = 1; out[14] = d >> 8; out[15] = d & 255; out[16] = d >> 8; out[17] = d & 255;
      return out;
    }
    const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0];
    const out = new Uint8Array(bytes.length + app0.length);
    out.set(bytes.subarray(0, 2), 0);
    out.set(app0, 2);
    out.set(bytes.subarray(2), 2 + app0.length);
    return out;
  }

  // 本機設定（不含照片）讀回時一律驗證。
  function cleanSettings(raw) {
    const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const has = (list, id, d) => (list.some((x) => x.id === id) ? id : d);
    const spec = has(SPECS, r.spec, 'tw2');
    const second = r.second === '' || r.second === undefined || r.second === spec ? '' : has(SPECS, r.second, '');
    const adj = {};
    if (r.adj && typeof r.adj === 'object') {
      for (const s of SPECS) {
        const a = Object.prototype.hasOwnProperty.call(r.adj, s.id) ? r.adj[s.id] : null;
        if (!a || typeof a !== 'object') continue;
        const head = num(a.head, 5, 100, null), top = num(a.top, 0, 100, null);
        if (head !== null || top !== null) adj[s.id] = Object.assign({}, head !== null && { head }, top !== null && { top });
      }
    }
    return {
      spec, second, adj,
      paper: has(PAPERS, r.paper, '4x6'),
      cut: ['line', 'corner', 'none'].includes(r.cut) ? r.cut : 'line',
      ruler: r.ruler !== false,
      scale: num(r.scale, 0.8, 1.25, 1),
      printed: num(r.printed, 0.8, 1.25, 1),
      cw: num(r.cw, LIMITS.side[0], LIMITS.side[1], 30),
      ch: num(r.ch, LIMITS.side[0], LIMITS.side[1], 40),
    };
  }

  return { SPECS, PAPERS, LIMITS, customSpec, headRange, topRange, fit, cropRect, rotateMarks, overflow, layout, calibrate, setJpegDpi, cleanSettings, round1 };
});
