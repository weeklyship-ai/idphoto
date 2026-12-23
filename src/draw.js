// 畫面與輸出共用的繪圖：預覽和下載的檔案走同一段程式，看到的就是印出來的。
(function (root) {
  'use strict';
  // 把照片 img（可有傾斜角 deg）中 rect 的範圍畫到 ctx 的 (dx,dy,dw,dh)。
  function drawCrop(ctx, img, rect, deg, dx, dy, dw, dh) {
    const W = img.width, H = img.height;
    ctx.save();
    ctx.beginPath(); ctx.rect(dx, dy, dw, dh); ctx.clip();
    ctx.fillStyle = '#fff'; ctx.fillRect(dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.translate(dx, dy);
    ctx.scale(dw / rect.w, dh / rect.h);
    ctx.translate(-rect.x + W / 2, -rect.y + H / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(img, -W / 2, -H / 2, W, H);
    ctx.restore();
  }

  // lay：core.layout 的結果；tiles：每種尺寸裁好的 canvas；ppm：每 mm 幾 px；shown：只畫前幾格（動畫用）。
  function drawSheet(ctx, lay, tiles, ppm, opt) {
    const o = opt || {};
    const px = (mm) => mm * ppm;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px(lay.w), px(lay.h));
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    lay.cells.forEach((c, i) => {
      if (o.shown !== undefined && i >= o.shown) return;
      if (tiles[c.i]) ctx.drawImage(tiles[c.i], px(c.x), px(c.y), px(c.w), px(c.h));
    });
    const lw = Math.max(1, px(0.12));
    if (o.cut === 'line') {
      // 線畫在照片外緣，剪在線上或線內都不會吃到照片。
      ctx.strokeStyle = '#8d8d95'; ctx.lineWidth = lw; ctx.setLineDash([]);
      for (const c of lay.cells) ctx.strokeRect(px(c.x) - lw / 2, px(c.y) - lw / 2, px(c.w) + lw, px(c.h) + lw);
    } else if (o.cut === 'corner') {
      ctx.fillStyle = '#55555e';
      const g = (Math.min(lay.gap, 2) * lay.scale) / 2 - 0.1, t = lw;
      for (const c of lay.cells) for (const [x, sx] of [[c.x, -1], [c.x + c.w, 1]]) for (const [y, sy] of [[c.y, -1], [c.y + c.h, 1]]) {
        ctx.fillRect(px(sx < 0 ? x - g : x), px(y) - (sy < 0 ? 0 : t), px(g), t);
        ctx.fillRect(px(x) - (sx < 0 ? 0 : t), px(sy < 0 ? y - g : y), t, px(g));
      }
    }
    if (lay.ruler) {
      const r = lay.ruler;
      ctx.save();
      ctx.translate(px(r.x), px(r.y));
      if (r.dir === 'v') { ctx.translate(px(3 * lay.scale), 0); ctx.rotate(Math.PI / 2); }
      ctx.fillStyle = '#33333b';
      const k = lay.scale, th = Math.max(1, px(0.15));
      ctx.fillRect(0, 0, px(r.len), th);
      for (let i = 0; i <= 50; i += 1) {
        const h = i % 10 === 0 ? 1.9 : i % 5 === 0 ? 1.3 : 0.7;
        // 兩端的刻度往內畫，外緣剛好是 50 mm。
        const x = i === 0 ? 0 : i === 50 ? px(r.len) - th : px(i * k) - th / 2;
        ctx.fillRect(x, 0, th, px(h * k));
      }
      ctx.font = `600 ${px(1.7 * k)}px system-ui, sans-serif`;
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
      ctx.fillText(Math.abs(k - 1) > 0.0005 ? `50 mm（已補正 ${(k * 100).toFixed(1)}%）` : '50 mm', px(25 * k), px(3.35 * k));
      ctx.restore();
    }
  }
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  root.IDDraw = { drawCrop, drawSheet, canvas };
})(self);
