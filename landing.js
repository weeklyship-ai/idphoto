// 首頁示範：用真正的排版引擎把插圖排上相紙。
(() => {
  'use strict';
  const C = window.IDPhoto, D = window.IDDraw, cv = document.getElementById('demo');
  if (!cv) return;
  const spec = (id) => C.SPECS.find((s) => s.id === id);
  const paper = C.PAPERS[0];
  const marks = { crown: 280, chin: 1080, cx: 600 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let img = null, raf = 0;
  function show(ids) {
    cancelAnimationFrame(raf);
    const list = ids.split(',').map(spec), lay = C.layout(paper, list, {});
    const ppm = 1100 / Math.max(lay.w, lay.h);
    cv.width = Math.round(lay.w * ppm); cv.height = Math.round(lay.h * ppm);
    cv.classList.toggle('tall', lay.h > lay.w);
    document.getElementById('demoCount').textContent = list.map((s, i) => `${s.name} ${lay.counts[i]} 張`).join('＋');
    const x = cv.getContext('2d');
    const tiles = list.map((s) => {
      const c = D.canvas(s.w * ppm, s.h * ppm);
      D.drawCrop(c.getContext('2d'), img, C.cropRect(marks, s), 0, 0, 0, c.width, c.height);
      return c;
    });
    const n = lay.cells.length, t0 = performance.now();
    const tick = (t) => {
      const k = still || document.hidden ? n : Math.max(0, Math.floor((t - t0) / 75));
      D.drawSheet(x, lay, tiles, ppm, { cut: 'line', shown: k });
      if (k < n) raf = requestAnimationFrame(tick);
    };
    tick(t0);
  }
  const btns = [...document.querySelectorAll('[data-demo]')];
  btns.forEach((b) => { b.onclick = () => { if (!img) return; btns.forEach((o) => o.setAttribute('aria-pressed', o === b)); show(b.dataset.demo); }; });
  const i = new Image();
  i.onload = () => { img = i; show('tw2'); };
  i.src = '/idphoto/sample.svg';
})();
