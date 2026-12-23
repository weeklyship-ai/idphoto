(() => {
  'use strict';
  const C = window.IDPhoto, D = window.IDDraw;
  const $ = (id) => document.getElementById(id);
  const KEY = 'idphoto:settings', THEME = 'idphoto:theme';
  const MAX_SIDE = 4096, MAX_FILE = 60 * 1024 * 1024;
  const load = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 無痕或已滿：設定不保存，不影響使用 */ } };
  const readSettings = () => { try { return C.cleanSettings(JSON.parse(load(KEY) || 'null')); } catch { return C.cleanSettings(null); } };

  const set = readSettings();
  // 照片只放在記憶體，不寫進任何儲存空間。
  let img = null, marks = null, deg = 0, touched = false, zoomed = false, tune = 0, view = null, seq = 0;

  const save = () => store(KEY, JSON.stringify(set));
  const specOf = (id) => (id === 'custom' ? C.customSpec(set.cw, set.ch) : C.SPECS.find((s) => s.id === id));
  const specs = () => [specOf(set.spec)].concat(set.second ? [specOf(set.second)] : []);
  const paper = () => C.PAPERS.find((p) => p.id === set.paper);
  const rectOf = (s) => C.cropRect(marks, s, set.adj[s.id]);
  const layoutNow = () => C.layout(paper(), specs(), { scale: set.scale, ruler: set.ruler });
  const mm = (n) => n.toFixed(1);

  let toastT;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
  }
  function error(msg) { $('err').textContent = msg || ''; $('err').hidden = !msg; }

  /* ---- 載入照片 ---- */
  function decode(url) {
    return new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i); i.onerror = () => no(new Error('decode'));
      i.src = url;
    });
  }
  async function openFile(f) {
    if (!f) return;
    const my = ++seq;
    error('');
    const heic = /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name || '');
    if (!heic && (!/^image\//.test(f.type) || /svg/.test(f.type))) return error('這個檔案不是照片，請選 JPG 或 PNG。');
    if (f.size > MAX_FILE) return error('檔案超過 60 MB，請先縮小再試。');
    const url = URL.createObjectURL(f);
    try {
      const i = await decode(url);
      if (my === seq) setImage(i, null);
    } catch {
      if (my === seq) error(heic ? '這個瀏覽器打不開 HEIC 照片。請在 iPhone 用 Safari 開這個網頁，或先把照片轉成 JPG。' : '這張照片打不開，檔案可能壞了，請換一張 JPG 或 PNG。');
    } finally { URL.revokeObjectURL(url); }
  }
  function setImage(i, m) {
    const W = i.naturalWidth || i.width, H = i.naturalHeight || i.height;
    if (!W || !H || Math.min(W, H) < 60) return error('這張照片太小了，請換一張。');
    const k = Math.min(1, MAX_SIDE / Math.max(W, H));
    const c = D.canvas(W * k, H * k), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
    img = c; deg = 0; $('deg').value = 0; zoomed = false; touched = !!m;
    marks = m || guess(c.width, c.height);
    $('main').dataset.has = '1';
    error('');
    render();
    animateSheet();
    save();
  }
  // 沒有臉部辨識，只給一個合理的起點；比例接近 35:45 的多半已經是證件照。
  function guess(W, H) {
    const idLike = Math.abs(W / H - 35 / 45) < 0.012;
    return idLike ? { crown: H * 0.1, chin: H * 0.855, cx: W / 2 } : { crown: H * 0.18, chin: Math.min(H * 0.62, H * 0.18 + W * 0.7), cx: W / 2 };
  }
  $('pick').onclick = $('change').onclick = () => $('file').click();
  $('file').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
  $('sample').onclick = async () => {
    const my = ++seq;
    try {
      const i = await decode('/idphoto/sample.svg');
      if (my === seq) setImage(i, { crown: 280, chin: 1080, cx: 600 });
    } catch { error('範例載入失敗，請檢查網路後再試一次。'); }
  };
  addEventListener('paste', (e) => {
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => /^image\//.test(x.type));
    if (f) { e.preventDefault(); openFile(f); }
  });
  let dragN = 0;
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragN++; document.body.classList.add('dropping'); } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragN <= 0) { dragN = 0; document.body.classList.remove('dropping'); } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragN = 0; document.body.classList.remove('dropping');
    openFile(e.dataTransfer.files[0]);
  });

  /* ---- 標線 ---- */
  function viewport(bw, bh) {
    let x = 0, y = 0, w = img.width, h = img.height;
    if (zoomed) {
      const hh = marks.chin - marks.crown;
      h = Math.min(img.height, hh * 1.7); w = Math.min(img.width, Math.max(h * (bw / bh), hh));
      x = marks.cx - w / 2; y = marks.crown - hh * 0.35;
    }
    const s = Math.min(bw / w, bh / h);
    return { s, x: x - (bw / s - w) / 2, y: y - (bh / s - h) / 2 };
  }
  function drawEditor() {
    const box = $('editor'), cv = $('edit');
    const bw = box.clientWidth, bh = box.clientHeight, r = Math.min(2, devicePixelRatio || 1);
    if (!bw) return;
    if (cv.width !== Math.round(bw * r) || cv.height !== Math.round(bh * r)) { cv.width = Math.round(bw * r); cv.height = Math.round(bh * r); }
    if (!view || !dragging) view = viewport(bw, bh);
    const x = cv.getContext('2d'), v = view;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
    x.setTransform(r * v.s, 0, 0, r * v.s, -v.x * v.s * r, -v.y * v.s * r);
    x.save(); x.translate(img.width / 2, img.height / 2); x.rotate((deg * Math.PI) / 180);
    x.imageSmoothingQuality = 'high'; x.drawImage(img, -img.width / 2, -img.height / 2); x.restore();
    const c = rectOf(specs()[tune]);
    x.setTransform(r, 0, 0, r, 0, 0);
    if (c) {
      const cx = (c.x - v.x) * v.s, cy = (c.y - v.y) * v.s, cw = c.w * v.s, ch = c.h * v.s;
      x.fillStyle = 'rgba(35,30,51,.55)';
      x.beginPath(); x.rect(0, 0, bw, bh); x.rect(cx, cy, cw, ch); x.fill('evenodd');
      x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(cx, cy, cw, ch);
    }
    const place = (el, prop, val, size, max) => {
      const p = (val - (prop === 'left' ? v.x : v.y)) * v.s;
      el.style[prop] = Math.min(size, Math.max(0, p)) + 'px';
      const pct = Math.round((val / max) * 1000) / 10;
      el.setAttribute('aria-valuenow', pct); el.setAttribute('aria-valuetext', pct + '%');
    };
    place($('mkCrown'), 'top', marks.crown, bh, img.height);
    place($('mkChin'), 'top', marks.chin, bh, img.height);
    place($('mkCx'), 'left', marks.cx, bw, img.width);
  }
  let dragging = null;
  function move(which, val) {
    const min = Math.max(20, img.height * 0.02);
    if (which === 'crown') marks.crown = Math.min(marks.chin - min, Math.max(0, val));
    if (which === 'chin') marks.chin = Math.max(marks.crown + min, Math.min(img.height, val));
    if (which === 'cx') marks.cx = Math.min(img.width, Math.max(0, val));
    touched = true;
    schedule();
  }
  for (const [id, which] of [['mkCrown', 'crown'], ['mkChin', 'chin'], ['mkCx', 'cx']]) {
    const el = $(id), axis = which === 'cx' ? 'clientX' : 'clientY';
    el.addEventListener('pointerdown', (e) => {
      if (!img || e.button > 0) return;
      e.preventDefault(); el.focus({ preventScroll: true });
      el.setPointerCapture(e.pointerId);
      dragging = { which, id: e.pointerId, p0: e[axis], v0: marks[which] };
    });
    el.addEventListener('pointermove', (e) => {
      if (!dragging || dragging.id !== e.pointerId || dragging.which !== which) return;
      move(which, dragging.v0 + (e[axis] - dragging.p0) / view.s);
    });
    const end = (e) => { if (dragging && dragging.id === e.pointerId) { dragging = null; schedule(); } };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('keydown', (e) => {
      const dir = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (!dir || !img) return;
      e.preventDefault();
      move(which, marks[which] + dir * Math.max(1, img.height / 1000) * (e.shiftKey ? 10 : 1));
    });
  }
  $('zoom').onclick = () => { zoomed = !zoomed; schedule(); };
  $('rot').onclick = () => {
    const c = D.canvas(img.height, img.width), x = c.getContext('2d');
    x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(img, 0, 0);
    img = c; deg = 0; $('deg').value = 0; zoomed = false; touched = false; marks = guess(c.width, c.height);
    schedule();
  };
  $('deg').oninput = (e) => { deg = Number(e.target.value) || 0; schedule(); };

  /* ---- 尺寸 ---- */
  function buildSpecs() {
    for (const s of C.SPECS) {
      const l = document.createElement('label'); l.className = 'spec';
      const i = document.createElement('input'); i.type = 'radio'; i.name = 'spec'; i.value = s.id;
      const ic = document.createElement('i'); ic.style.width = s.w * 0.62 + 'px'; ic.style.height = s.h * 0.62 + 'px';
      const b = document.createElement('b'); b.textContent = s.name;
      const d = document.createElement('span'); d.className = 'dim'; d.dataset.dim = s.id;
      const u = document.createElement('span'); u.className = 'use'; u.textContent = s.use;
      const tx = document.createElement('span'); tx.className = 'tx'; tx.append(b, d, u);
      l.append(i, ic, tx); $('specs').append(l);
      i.onchange = () => { set.spec = s.id; if (set.second === s.id) set.second = ''; tune = 0; changed(); };
    }
    for (const p of C.PAPERS) $('paper').append(new Option(p.name, p.id));
  }
  function changed() { save(); render(); animateSheet(); }
  $('second').onchange = (e) => { set.second = e.target.value; tune = 0; changed(); };
  $('paper').onchange = (e) => { set.paper = e.target.value; changed(); };
  $('cut').onchange = (e) => { set.cut = e.target.value; save(); schedule(); };
  $('ruler').onchange = (e) => { set.ruler = e.target.checked; changed(); };
  for (const id of ['cw', 'ch']) {
    $(id).oninput = (e) => {
      const n = e.target.valueAsNumber;
      if (!(n >= C.LIMITS.side[0] && n <= C.LIMITS.side[1])) return;
      set[id] = C.round1(n); delete set.adj.custom; save(); schedule();
    };
    $(id).onblur = (e) => { e.target.value = set[id]; };
  }
  for (const id of ['head', 'top']) {
    $(id).oninput = (e) => {
      const s = specs()[tune];
      const f = C.fit(s, set.adj[s.id]);
      f[id] = Number(e.target.value);
      set.adj[s.id] = f; save(); schedule();
    };
  }
  $('reset').onclick = () => { delete set.adj[specs()[tune].id]; save(); schedule(); };

  function renderForm() {
    const list = specs();
    for (const i of document.querySelectorAll('input[name=spec]')) i.checked = i.value === set.spec;
    for (const d of document.querySelectorAll('[data-dim]')) { const s = specOf(d.dataset.dim); d.textContent = `${s.w}×${s.h} mm`; }
    const sec = $('second');
    sec.replaceChildren(new Option('不加，只印一種', ''), ...C.SPECS.filter((s) => s.id !== set.spec).map((s) => new Option(s.name, s.id)));
    sec.value = set.second;
    $('customRow').hidden = set.spec !== 'custom' && set.second !== 'custom';
    for (const id of ['cw', 'ch']) if (document.activeElement !== $(id)) $(id).value = set[id];
    $('paper').value = set.paper; $('cut').value = set.cut; $('ruler').checked = set.ruler;
    const tabs = $('tuneTabs');
    tabs.hidden = list.length < 2;
    if (tabs.dataset.k !== list.map((s) => s.id).join()) {
      tabs.dataset.k = list.map((s) => s.id).join();
      tabs.replaceChildren(...list.map((s, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = '微調 ' + s.name;
        b.onclick = () => { tune = i; schedule(); };
        return b;
      }));
    }
    [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', i === tune));
    const s = list[tune], f = C.fit(s, set.adj[s.id]), hr = C.headRange(s), tr = C.topRange(s, f.head);
    const sl = (id, r, v) => { const e = $(id); e.min = r[0]; e.max = r[1]; e.value = v; $(id + 'Out').textContent = mm(v) + ' mm'; };
    sl('head', hr, f.head); sl('top', tr, f.top);
    $('reset').hidden = !set.adj[s.id];
    $('degOut').textContent = deg.toFixed(1).replace('.0', '') + '°';
    $('zoom').setAttribute('aria-pressed', zoomed); $('zoom').textContent = zoomed ? '看整張' : '放大頭部';
    const on = Math.abs(set.scale - 1) > 0.0005;
    $('calNow').textContent = on ? `目前補正 ${(set.scale * 100).toFixed(1)}%，檔案會先${set.scale > 1 ? '放大' : '縮小'}，印出來剛好。` : '';
    $('calReset').hidden = !on;
    $('dlOne').textContent = list.length > 1 ? `只下載單張（${s.name}）` : '只下載單張';
  }

  /* ---- 檢查 ---- */
  function renderChecks() {
    const items = [];
    const add = (ok, t) => items.push([ok, t]);
    if (!touched) add('warn', '還沒調整標線，請先把黃線對準頭頂和下巴');
    const list = specs();
    for (const s of list) {
      const r = rectOf(s), pre = list.length > 1 ? s.name + '：' : '';
      if (!r) continue;
      if (touched) add('ok', s.rule ? `${pre}頭長 ${mm(r.head)} mm，在規定的 ${s.rule[0]}–${s.rule[1]} mm 內` : `${pre}頭長 ${mm(r.head)} mm（常見比例，請依收件單位要求調整）`);
      const over = C.overflow(r, img.width, img.height, deg);
      if (over) add('warn', `${pre}照片邊緣不夠，約 ${mm((over / r.dpi) * 25.4)} mm 會變成白邊。請換一張四周留多一點的照片，或調整頭部長度`);
      if (r.dpi < 300) add('warn', `${pre}解析度約 ${Math.round(r.dpi)} dpi，印出來${r.dpi < 200 ? '會模糊，請換原始檔' : '可能不夠清楚，建議 300 以上'}`);
      else add('ok', `${pre}解析度 ${Math.round(r.dpi)} dpi，夠清楚`);
    }
    $('checks').replaceChildren(...items.map(([k, t]) => { const l = document.createElement('li'); l.className = k; l.textContent = t; return l; }));
  }

  /* ---- 相紙 ---- */
  function tilesAt(ppm) {
    return specs().map((s) => {
      const c = D.canvas(s.w * ppm, s.h * ppm), r = rectOf(s);
      if (r) D.drawCrop(c.getContext('2d'), img, r, deg, 0, 0, c.width, c.height);
      return c;
    });
  }
  let anim = 0, shown;
  function drawSheet() {
    const lay = layoutNow(), cv = $('sheet'), p = paper();
    const list = specs();
    const ok = !!lay;
    for (const id of ['dl', 'share', 'print']) $(id).disabled = !ok;
    $('count').textContent = ok ? list.map((s, i) => `${s.name} ${lay.counts[i]} 張`).join('＋') : '';
    // 校正尺佔掉的空間若剛好少排一列，就告訴使用者。
    const free = ok && set.ruler ? C.layout(p, list, { scale: set.scale, ruler: false }) : null;
    const extra = free ? free.cells.length - lay.cells.length : 0;
    $('rulerHint').hidden = !(extra > 0);
    $('rulerHint').textContent = extra > 0 ? `不印校正尺可以多排 ${extra} 張` : '';
    $('matEmpty').hidden = !!img && ok;
    $('matEmpty').textContent = ok ? '放上照片，這裡就會排滿' : `${p.name}放不下這個組合，請換大一點的紙或少一種尺寸`;
    cv.classList.toggle('dim', !ok);
    const W = ok ? lay.w : p.w, H = ok ? lay.h : p.h;
    const ppm = Math.min(1100, Math.max(700, cv.parentElement.clientWidth * Math.min(2, devicePixelRatio || 1))) / Math.max(W, H);
    cv.width = Math.round(W * ppm); cv.height = Math.round(H * ppm);
    cv.classList.toggle('tall', H > W);
    const x = cv.getContext('2d');
    if (!ok) { x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); return; }
    D.drawSheet(x, lay, img ? tilesAt(ppm) : [], ppm, { cut: img ? set.cut : 'line', shown });
  }
  // 照片一張張放上相紙：只在換照片、換尺寸、換紙時播放。
  function animateSheet() {
    cancelAnimationFrame(anim); shown = undefined;
    const lay = layoutNow();
    if (!img || !lay || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { schedule(); return; }
    const t0 = performance.now(), n = lay.cells.length, step = Math.min(60, 700 / n);
    const tick = (t) => {
      const k = Math.floor((t - t0) / step);
      shown = k >= n ? undefined : Math.max(0, k);
      drawSheet();
      if (shown !== undefined) anim = requestAnimationFrame(tick);
    };
    anim = requestAnimationFrame(tick);
  }

  let raf = 0;
  function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }
  function render() {
    renderForm();
    if (img) { drawEditor(); renderChecks(); }
    drawSheet();
  }
  addEventListener('resize', schedule);

  /* ---- 輸出 ---- */
  async function jpeg(canvas, dpi) {
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.95));
    canvas.width = canvas.height = 1; // 釋放記憶體（iOS 有總量上限）
    if (!blob) throw new Error('encode');
    return new Blob([C.setJpegDpi(new Uint8Array(await blob.arrayBuffer()), dpi)], { type: 'image/jpeg' });
  }
  async function sheetFile() {
    const lay = layoutNow(), p = paper(), ppm = p.dpi / 25.4;
    const cv = D.canvas(lay.w * ppm, lay.h * ppm);
    D.drawSheet(cv.getContext('2d'), lay, tilesAt(ppm * lay.scale), ppm, { cut: set.cut });
    const name = `證件照_${specs().map((s, i) => `${s.name.replace(/\s/g, '')}x${lay.counts[i]}`).join('_')}_${p.id}.jpg`;
    return { file: new File([await jpeg(cv, p.dpi)], name, { type: 'image/jpeg' }), lay };
  }
  function download(file) {
    const a = document.createElement('a'), url = URL.createObjectURL(file);
    a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  let busy = false;
  const guard = (btn, fn) => {
    $(btn).onclick = async () => {
      if (!img || busy) return;
      busy = true; $(btn).setAttribute('aria-busy', 'true');
      try { await fn(); } catch (e) { if (!e || e.name !== 'AbortError') toast('產生檔案失敗，請換小一點的紙張或重新整理再試'); }
      busy = false; $(btn).removeAttribute('aria-busy');
    };
  };
  guard('dl', async () => { download((await sheetFile()).file); toast('已下載。印的時候選「原尺寸」，不要選符合頁面'); });
  guard('dlOne', async () => {
    const s = specs()[tune], r = rectOf(s);
    const dpi = Math.round(Math.min(600, Math.max(300, r.dpi)));
    const cv = D.canvas((s.w * dpi) / 25.4, (s.h * dpi) / 25.4), w = cv.width, h = cv.height;
    D.drawCrop(cv.getContext('2d'), img, r, deg, 0, 0, w, h);
    download(new File([await jpeg(cv, dpi)], `證件照_${s.name.replace(/\s/g, '')}_${w}x${h}.jpg`, { type: 'image/jpeg' }));
    toast(`已下載單張 ${w}×${h} 像素`);
  });
  guard('share', async () => { const { file } = await sheetFile(); await navigator.share({ files: [file] }); });
  try { if (navigator.canShare && matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] })) $('share').hidden = false; } catch { /* 不支援就不顯示 */ }

  let pageStyle = null, printUrl = '';
  guard('print', async () => {
    const { file, lay } = await sheetFile();
    if (printUrl) URL.revokeObjectURL(printUrl);
    printUrl = URL.createObjectURL(file);
    const i = await decode(printUrl);
    i.alt = ''; i.style.width = lay.w + 'mm'; i.style.height = lay.h + 'mm';
    $('printArea').replaceChildren(i);
    if (!pageStyle) { pageStyle = document.createElement('style'); document.head.append(pageStyle); }
    pageStyle.textContent = `@page{size:${lay.w}mm ${lay.h}mm;margin:0}`;
    window.print();
  });

  /* ---- 校正 ---- */
  $('calForm').onsubmit = (e) => {
    e.preventDefault();
    const s = C.calibrate($('cal').valueAsNumber, set.scale);
    if (s === null) { toast('請填 40 到 60 之間的數字，單位是 mm'); $('cal').focus(); return; }
    set.scale = s; $('cal').value = ''; set.ruler = true;
    changed();
    toast(s === 1 ? '大小正確，不需要補正' : '已補正，請重新下載再印一張');
  };
  $('calReset').onclick = () => { set.scale = 1; changed(); };

  /* ---- 主題、安裝 ---- */
  $('theme').onclick = () => {
    const el = document.documentElement;
    const dark = el.dataset.theme ? el.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    el.dataset.theme = dark ? 'light' : 'dark'; store(THEME, el.dataset.theme);
  };
  let inst = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); inst = e; $('install').hidden = false; });
  $('install').onclick = async () => { if (!inst) return; inst.prompt(); try { await inst.userChoice; } catch { /* ignore */ } inst = null; $('install').hidden = true; };
  addEventListener('appinstalled', () => { $('install').hidden = true; toast('已安裝，沒有網路也能開啟'); });

  buildSpecs();
  render();
})();
