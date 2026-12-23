const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core.js');
const S = (id) => C.SPECS.find((s) => s.id === id);
const P = (id) => C.PAPERS.find((p) => p.id === id);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('官方規格：護照／身分證 35×45、頭長 32–36；美簽 51×51、25–35', () => {
  assert.deepEqual([S('tw2').w, S('tw2').h, S('tw2').rule], [35, 45, [32, 36]]);
  assert.deepEqual([S('us').w, S('us').h, S('us').rule], [51, 51, [25, 35]]);
});
test('每個規格的預設值都放得進框、頭長在可調範圍內', () => {
  for (const s of C.SPECS) {
    const f = C.fit(s);
    assert.equal(f.head, s.head, s.id); assert.equal(f.top, s.top, s.id);
    assert.ok(f.head + f.top < s.h, s.id);
  }
});
test('頭長調整鎖在規定範圍內，亂值用預設', () => {
  assert.equal(C.fit(S('tw2'), { head: 50 }).head, 36);
  assert.equal(C.fit(S('tw2'), { head: 1 }).head, 32);
  assert.equal(C.fit(S('tw2'), { head: NaN, top: 'x' }).head, 34);
  const f = C.fit(S('tw2'), { head: 36, top: 40 });
  assert.ok(f.top + f.head <= 44);
});
test('cropRect：裁出來的頭長換算回 mm 正確', () => {
  const m = { crown: 200, chin: 540, cx: 500 };
  const r = C.cropRect(m, S('tw2'));
  near((m.chin - m.crown) / r.w * 35, 34);
  near(r.w / r.h, 35 / 45);
  near(r.x + r.w / 2, 500);
  near((200 - r.y) / r.h * 45, 4.5);
  near(r.dpi, 254);
});
test('cropRect：標線顛倒或重疊回傳 null', () => {
  assert.equal(C.cropRect({ crown: 5, chin: 5, cx: 1 }, S('tw2')), null);
  assert.equal(C.cropRect({ crown: 9, chin: 5, cx: 1 }, S('tw2')), null);
  assert.equal(C.cropRect({ crown: NaN, chin: 5, cx: 1 }, S('tw2')), null);
});
test('overflow：框內為 0、超出為正、旋轉後角落會露出', () => {
  assert.equal(C.overflow({ x: 0, y: 0, w: 100, h: 100 }, 100, 100, 0), 0);
  near(C.overflow({ x: -10, y: 0, w: 50, h: 50 }, 100, 100, 0), 10);
  assert.ok(C.overflow({ x: 0, y: 0, w: 100, h: 100 }, 100, 100, 5) > 0);
  assert.equal(C.overflow({ x: 40, y: 40, w: 20, h: 20 }, 100, 100, 15), 0);
});

test('4×6 張數：2 吋 8 張、1 吋 12 張', () => {
  assert.deepEqual(C.layout(P('4x6'), [S('tw2')]).counts, [8]);
  assert.deepEqual(C.layout(P('4x6'), [S('tw1')]).counts, [12]);
});
test('混排：兩種尺寸都有', () => {
  const l = C.layout(P('4x6'), [S('tw2'), S('tw1')]);
  assert.ok(l.counts[0] >= 3 && l.counts[1] >= 3, String(l.counts));
  assert.equal(l.cells.length, l.counts[0] + l.counts[1]);
});
test('所有組合：格子不重疊、不超出紙、尺寸正確、校正尺不壓到照片', () => {
  const specs = [...C.SPECS, C.customSpec(15, 15), C.customSpec(100, 100), C.customSpec(20.5, 63)];
  let n = 0;
  for (const paper of C.PAPERS) for (const a of specs) for (const b of [null, ...specs]) for (const scale of [0.9, 1, 1.03, 1.1]) for (const ruler of [true, false]) {
    const l = C.layout(paper, b ? [a, b] : [a], { scale, ruler });
    if (!l) continue;
    n++;
    near(Math.min(l.w, l.h), Math.min(paper.w, paper.h)); near(Math.max(l.w, l.h), Math.max(paper.w, paper.h));
    const cs = l.cells;
    for (const c of cs) {
      const s = c.i ? b : a;
      near(c.w, s.w * scale); near(c.h, s.h * scale);
      assert.ok(c.x >= 2.3 && c.y >= 2.3 && c.x + c.w <= l.w - 2.3 && c.y + c.h <= l.h - 2.3, `${paper.id} ${a.w}x${a.h} ${JSON.stringify(c)}`);
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const p = cs[i], q = cs[j];
      assert.ok(p.x + p.w <= q.x + 1e-6 || q.x + q.w <= p.x + 1e-6 || p.y + p.h <= q.y + 1e-6 || q.y + q.h <= p.y + 1e-6);
    }
    assert.equal(!!l.ruler, ruler);
    if (l.ruler) {
      near(l.ruler.len, 50 * scale);
      const r = l.ruler, box = r.dir === 'h' ? [r.x, r.y, r.len, 3 * scale] : [r.x, r.y, 3 * scale, r.len];
      assert.ok(box[0] >= 1 && box[1] >= 1 && box[0] + box[2] <= l.w - 1 && box[1] + box[3] <= l.h - 1);
      for (const c of cs) assert.ok(c.x + c.w <= box[0] || box[0] + box[2] <= c.x || c.y + c.h <= box[1] || box[1] + box[3] <= c.y);
    }
  }
  assert.ok(n > 500);
});
test('放不下回傳 null', () => {
  assert.equal(C.layout(P('4x6'), [C.customSpec(100, 100)]), null);
  assert.equal(C.layout(P('4x6'), [S('us'), C.customSpec(90, 100)]), null);
});

test('校正：量到 48.5 要放大、量到 51 要縮小、可連續補正', () => {
  near(C.calibrate(48.5, 1), 1.0309, 1e-4);
  assert.ok(C.calibrate(51, 1) < 1);
  assert.equal(C.calibrate(50, 1.0309), 1.0309);
  assert.equal(C.calibrate(50, 1), 1);
  for (const bad of [NaN, 0, 39, 61, Infinity, '50', null]) assert.equal(C.calibrate(bad, 1), null);
});

test('JPEG DPI：改寫既有 JFIF、沒有時插入、不改原陣列', () => {
  const j = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  const o = C.setJpegDpi(j, 600);
  assert.equal(o.length, j.length);
  assert.deepEqual([...o.slice(13, 18)], [1, 2, 88, 2, 88]);
  assert.equal(j[13], 0);
  const p = C.setJpegDpi(Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0, 2, 0xff, 0xd9]), 300);
  assert.equal(p.length, 26);
  assert.deepEqual([...p.slice(2, 4)], [0xff, 0xe0]);
  assert.deepEqual([...p.slice(13, 18)], [1, 1, 44, 1, 44]);
  assert.deepEqual([...p.slice(20, 22)], [0xff, 0xdb]);
  assert.throws(() => C.setJpegDpi(Uint8Array.from([1, 2, 3, 4, 5]), 300));
});

test('設定驗證：亂值、原型污染、陣列都安全', () => {
  const d = C.cleanSettings(null);
  assert.equal(d.spec, 'tw2'); assert.equal(d.scale, 1); assert.equal(d.second, '');
  assert.deepEqual(C.cleanSettings([1]), d);
  const x = C.cleanSettings(JSON.parse('{"spec":"zz","second":"tw2","scale":99,"cut":"<b>","paper":5,"cw":1e9,"adj":{"__proto__":{"head":1},"tw1":{"head":"a","top":3},"tw2":{"head":33}}}'));
  assert.equal(x.spec, 'tw2'); assert.equal(x.second, ''); assert.equal(x.scale, 1.25); assert.equal(x.cut, 'line'); assert.equal(x.cw, 100);
  assert.deepEqual(x.adj, { tw1: { top: 3 }, tw2: { head: 33 } });
  assert.deepEqual(C.cleanSettings(x), x);
});
test('自訂尺寸：夾在範圍內、頭放得進去', () => {
  for (const [w, h] of [[15, 100], [100, 15], [NaN, 5], [33, 48]]) {
    const s = C.customSpec(w, h), f = C.fit(s), [lo, hi] = C.headRange(s);
    assert.ok(s.w >= 15 && s.h <= 100 && lo < hi && f.head + f.top < s.h, `${w}x${h}`);
  }
});

test('rotateMarks：頭長不變、可逆，繞中心轉', () => {
  const m = { crown: 200, chin: 700, cx: 600 };
  const r = C.rotateMarks(m, 5, 1200, 1600);
  near(r.chin - r.crown, 500);
  near(r.cx, 600 + 350 * Math.sin(5 * Math.PI / 180), 1e-6);
  const b = C.rotateMarks(r, -5, 1200, 1600);
  near(b.crown, 200, 1e-6); near(b.cx, 600, 1e-6);
  const c = C.rotateMarks({ crown: 700, chin: 900, cx: 600 }, 9, 1200, 1600);
  near(c.cx, 600); near(c.crown, 700);
});
