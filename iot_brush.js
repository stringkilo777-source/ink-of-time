(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var MAX_FLOORS = 10;
  var MAX_UNDO = 15;
  var MAX_CANVAS_H = 4096;

  /* 1. 6 款差异化跟手写字笔刷（调轻默认 streamline 至 0.14~0.20，兼顾顺滑与画爱心折角精准闭合） */
  var DEFAULT_BRUSHES = [
    { id: 'fountain',    name: '秀丽钢笔', kind: 'ribbon',   size: 3.8, flow: 1.00, opacity: 1.00, streamline: 0.16, grain: 0.00, taper: true,  angle: 0 },
    { id: 'charcoal',    name: '碳笔飞白', kind: 'charcoal', size: 6.5, flow: 0.86, opacity: 0.98, streamline: 0.16, grain: 0.78, taper: true,  angle: 0 },
    { id: 'water',       name: '水彩墨韵', kind: 'water',    size: 11.5,flow: 0.60, opacity: 0.76, streamline: 0.20, grain: 0.36, taper: true,  angle: 0 },
    { id: 'calligraphy', name: '扁尖哥特', kind: 'flat',     size: 8.5, flow: 0.96, opacity: 0.98, streamline: 0.18, grain: 0.16, taper: false, angle: 35 },
    { id: 'bristle',     name: '顺势枯毫', kind: 'bristle',  size: 9.8, flow: 0.85, opacity: 0.96, streamline: 0.15, grain: 0.76, taper: true,  angle: 0 },
    { id: 'pastel',      name: '粉蜡柔砂', kind: 'pastel',   size: 11.0,flow: 0.74, opacity: 0.94, streamline: 0.14, grain: 0.86, taper: false, angle: 0 }
  ];
  var BRUSHES = JSON.parse(JSON.stringify(DEFAULT_BRUSHES));

  var hiCfg = { size: 18, opacity: 0.34, straight: true };
  var eraserCfg = { size: 18 };
  var shapeCfg = { mode: 'line', size: 3.5, waveLen: 14, waveAmp: 3.5, dashed: false };
  var noteCfg = { fontId: 'xieyi', size: 17, rot: 0, bg: false };

  /* 2. 全局固定 256×256 素描纸凹凸高度图 */
  var PAPER_SZ = 256;
  var paperHeightMap = (function () {
    var grid = new Float32Array(64 * 64), s = 20260520;
    for (var i = 0; i < grid.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; grid[i] = s / 4294967296; }
    function bi(gx, gy, p) {
      var x0 = Math.floor(gx) % p, y0 = Math.floor(gy) % p;
      if (x0 < 0) x0 += p; if (y0 < 0) y0 += p;
      var x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
      var fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var a = grid[(y0 % 64) * 64 + (x0 % 64)], b = grid[(y0 % 64) * 64 + (x1 % 64)];
      var c = grid[(y1 % 64) * 64 + (x0 % 64)], d = grid[(y1 % 64) * 64 + (x1 % 64)];
      return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    }
    var map = new Float32Array(PAPER_SZ * PAPER_SZ);
    for (var y = 0; y < PAPER_SZ; y++) {
      for (var x = 0; x < PAPER_SZ; x++) {
        var v = bi(x / 5.2, y / 5.2, 48) * 0.36 + bi(x / 2.4 + 11.3, y / 2.4 + 7.1, 48) * 0.36 + bi(x / 1.2 + 23.7, y / 1.2 + 19.4, 64) * 0.28;
        map[y * PAPER_SZ + x] = IOT.clamp(v, 0, 1);
      }
    }
    return map;
  })();

  var tipMemo = {};
  function getTipCanvas(kind, color, angle) {
    var key = kind + '_' + color + '_' + (angle || 0);
    if (tipMemo[key]) return tipMemo[key];
    var c = document.createElement('canvas'); c.width = 56; c.height = 56;
    var ctx = c.getContext('2d');
    if (kind === 'flat') {
      ctx.save(); ctx.translate(28, 28); ctx.rotate((-(angle || 35) * Math.PI) / 180);
      ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 0, 25, 6.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      var hard = kind === 'water' ? 0.32 : (kind === 'pastel' ? 0.08 : 0.22);
      var g = ctx.createRadialGradient(28, 28, 26 * hard, 28, 28, 26);
      g.addColorStop(0, color); g.addColorStop(0.62, color); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(28, 28, 26, 0, Math.PI * 2); ctx.fill();
    }
    tipMemo[key] = c;
    return c;
  }

  /* ★ 离屏画布每次取用必重置 globalAlpha=1 与混合模式，彻底根治换笔字迹隐身闪烁 Bug！ */
  var offBuf = null;
  function getOffscreen(w, h) {
    if (!offBuf) offBuf = document.createElement('canvas');
    if (offBuf.width !== w || offBuf.height !== h) {
      offBuf.width = w; offBuf.height = h;
    }
    var bCtx = offBuf.getContext('2d');
    bCtx.setTransform(1, 0, 0, 1, 0, 0);
    bCtx.globalAlpha = 1;
    bCtx.globalCompositeOperation = 'source-over';
    bCtx.setLineDash([]);
    bCtx.clearRect(0, 0, w, h);
    return offBuf;
  }

  function parseHexRgb(hex) {
    var clean = String(hex || '#c89693').replace('#', '');
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    var n = parseInt(clean, 16) || 0xc89693;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function densifyCurve(pts) {
    if (pts.length <= 2) return pts.slice();
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = i === 1 ? pts[0] : { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2, w: (pts[i - 1].w + pts[i].w) / 2 };
      var p1 = pts[i];
      var p2 = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2, w: (pts[i].w + pts[i + 1].w) / 2 };
      var segs = Math.max(2, Math.min(10, Math.ceil(Math.hypot(p2.x - p0.x, p2.y - p0.y) / 2.4)));
      for (var s = 1; s <= segs; s++) {
        var t = s / segs, inv = 1 - t;
        out.push({ x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x, y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y, w: inv * p0.w + t * p2.w });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /* 几何形状生成器（新增标准饱满「爱心 heart」与「五角星 star」，手指一拉即成型！） */
  function buildShapePts(mode, x1, y1, x2, y2, wLen, wAmp) {
    var dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    var rx = Math.max(4, Math.abs(dx) / 2), ry = Math.max(4, Math.abs(dy) / 2);

    if (mode === 'rect') return [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }, { x: x1, y: y1 }];
    if (mode === 'ellipse') {
      var arr = [];
      for (var a = 0; a <= 360; a += 6) arr.push({ x: cx + rx * Math.cos(a * Math.PI / 180), y: cy + ry * Math.sin(a * Math.PI / 180) });
      return arr;
    }
    if (mode === 'heart') {
      var hPts = [];
      for (var h = 0; h <= 360; h += 5) {
        var t = (h * Math.PI) / 180;
        var hx = 16 * Math.pow(Math.sin(t), 3) / 16;
        var hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 15;
        hPts.push({ x: cx + hx * rx, y: cy + hy * ry });
      }
      return hPts;
    }
    if (mode === 'star') {
      var sPts = [];
      for (var k = 0; k <= 10; k++) {
        var ang = -Math.PI / 2 + (k * Math.PI) / 5;
        var rMul = (k % 2 === 0) ? 1 : 0.42;
        sPts.push({ x: cx + Math.cos(ang) * rx * rMul, y: cy + Math.sin(ang) * ry * rMul });
      }
      return sPts;
    }
    if (mode === 'wave' && len > 2) {
      var wl = Math.max(6, wLen || 14), amp = Math.max(1.2, wAmp || 3.5), steps = Math.max(14, Math.ceil(len / 2.2));
      var nx = -dy / len, ny = dx / len, wp = [];
      for (var i = 0; i <= steps; i++) {
        var f = i / steps, off = Math.sin(((f * len) / wl) * Math.PI * 2) * amp;
        wp.push({ x: x1 + dx * f + nx * off, y: y1 + dy * f + ny * off });
      }
      return wp;
    }
    return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  }

  /* 3. 核心笔画渲染引擎 */
  function renderStroke(ctx, w, h, stroke) {
    if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) return;
    var pts = stroke.points.map(function (p) { return { x: p.x * w, y: p.y * h, w: p.w || 1 }; });
    var isEraser = stroke.tool === 'eraser' || stroke.kind === 'eraser';
    var kind = isEraser ? 'eraser' : (stroke.tool === 'highlighter' ? 'marker' : (stroke.tool === 'shape' ? 'shape' : (stroke.kind || 'charcoal')));
    var baseSize = typeof stroke.normSize === 'number' ? Math.max(1.2, stroke.normSize * w) : (stroke.size || 5);
    var col = stroke.color || '#c89693';
    var opacity = isEraser ? 1 : (typeof stroke.opacity === 'number' ? stroke.opacity : 0.96);

    if (isEraser) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = baseSize;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (var e = 1; e < pts.length; e++) ctx.lineTo(pts[e].x, pts[e].y);
      if (pts.length === 1) ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      ctx.stroke(); ctx.restore();
      return;
    }

    var buf = getOffscreen(w, h), bCtx = buf.getContext('2d');
    if (kind === 'marker' || kind === 'shape') {
      var gPts = kind === 'shape' ? pts : densifyCurve(pts);
      bCtx.globalAlpha = 1;
      bCtx.lineCap = kind === 'marker' ? 'butt' : 'round';
      bCtx.lineJoin = 'round'; bCtx.strokeStyle = col; bCtx.lineWidth = baseSize;
      if (stroke.dashed) bCtx.setLineDash([baseSize * 2.3, baseSize * 1.7]); else bCtx.setLineDash([]);
      bCtx.beginPath(); bCtx.moveTo(gPts[0].x, gPts[0].y);
      for (var m = 1; m < gPts.length; m++) bCtx.lineTo(gPts[m].x, gPts[m].y);
      if (gPts.length === 1) bCtx.lineTo(gPts[0].x + 2, gPts[0].y);
      bCtx.stroke(); bCtx.setLineDash([]);
      ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = opacity; ctx.drawImage(buf, 0, 0); ctx.restore();
      return;
    }

    var dense = densifyCurve(pts);
    var totalLen = 0, cum = [0];
    for (var i = 1; i < dense.length; i++) { totalLen += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y); cum.push(totalLen); }
    var useTaper = stroke.taper !== false && kind !== 'flat';
    var headT = useTaper ? Math.min(baseSize * 2.2, totalLen * 0.20) : 0;
    var tailT = useTaper ? Math.min(baseSize * 4.0, totalLen * 0.34) : 0;

    if (kind === 'ribbon') {
      bCtx.globalAlpha = 1;
      bCtx.fillStyle = col;
      if (dense.length === 1) {
        bCtx.beginPath(); bCtx.arc(dense[0].x, dense[0].y, baseSize * 0.45, 0, Math.PI * 2); bCtx.fill();
      } else {
        var left = [], right = [];
        for (var k = 0; k < dense.length; k++) {
          var prv = dense[Math.max(0, k - 1)], nxt = dense[Math.min(dense.length - 1, k + 1)];
          var tx = nxt.x - prv.x, ty = nxt.y - prv.y, tl = Math.hypot(tx, ty) || 1;
          var nx = -ty / tl, ny = tx / tl, wf = dense[k].w;
          if (headT > 0 && cum[k] < headT) wf *= 0.22 + 0.78 * (cum[k] / headT);
          if (tailT > 0 && (totalLen - cum[k]) < tailT) wf *= 0.10 + 0.90 * Math.pow((totalLen - cum[k]) / tailT, 0.8);
          var rad = Math.max(0.32, (baseSize * wf) / 2);
          left.push({ x: dense[k].x + nx * rad, y: dense[k].y + ny * rad });
          right.push({ x: dense[k].x - nx * rad, y: dense[k].y - ny * rad });
        }
        bCtx.beginPath(); bCtx.moveTo(left[0].x, left[0].y);
        for (var l = 1; l < left.length; l++) bCtx.lineTo(left[l].x, left[l].y);
        bCtx.lineTo(dense[dense.length - 1].x, dense[dense.length - 1].y);
        for (var r = right.length - 1; r >= 0; r--) bCtx.lineTo(right[r].x, right[r].y);
        bCtx.closePath(); bCtx.fill();
      }
      ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = opacity; ctx.drawImage(buf, 0, 0); ctx.restore();
      return;
    }

    var minX = w, minY = h, maxX = 0, maxY = 0;
    var tip = getTipCanvas(kind, col, stroke.angle || 35);
    var flow = stroke.flow || 0.8;
    var stepRatio = kind === 'flat' ? 0.04 : 0.028;

    function stampAt(x, y, diam, alphaMul, tangent) {
      var half = diam / 2;
      if (x - half < minX) minX = x - half;
      if (y - half < minY) minY = y - half;
      if (x + half > maxX) maxX = x + half;
      if (y + half > maxY) maxY = y + half;

      if (kind === 'bristle') {
        var nx = -Math.sin(tangent), ny = Math.cos(tangent);
        var offs = [-0.44, -0.29, -0.14, 0.0, 0.16, 0.31, 0.45];
        var wts  = [0.11,  0.14,  0.17, 0.20, 0.16, 0.13, 0.10];
        for (var b = 0; b < 7; b++) {
          var hd = Math.max(0.7, diam * wts[b]);
          var ox = x + nx * diam * offs[b], oy = y + ny * diam * offs[b];
          bCtx.globalAlpha = IOT.clamp(flow * 0.24 * alphaMul * (b === 3 ? 1.2 : 0.82), 0.01, 1);
          bCtx.drawImage(tip, ox - hd, oy - hd, hd * 2, hd * 2);
        }
      } else {
        var perStep = kind === 'flat' ? (flow * 0.42) : (kind === 'water' ? (flow * 0.12) : (kind === 'pastel' ? (flow * 0.14) : (flow * 0.20)));
        bCtx.globalAlpha = IOT.clamp(perStep * alphaMul, 0.01, 1);
        bCtx.drawImage(tip, x - half, y - half, diam, diam);
      }
    }

    if (dense.length === 1) {
      stampAt(dense[0].x, dense[0].y, Math.max(2, baseSize), 2.5, 0);
    } else {
      var rem = 0;
      for (var s = 1; s < dense.length; s++) {
        var pA = dense[s - 1], pB = dense[s], dx = pB.x - pA.x, dy = pB.y - pA.y, segL = Math.hypot(dx, dy);
        if (segL < 0.001) continue;
        var ang = Math.atan2(dy, dx), d = rem;
        while (d <= segL) {
          var f = d / segL, px = pA.x + dx * f, py = pA.y + dy * f;
          var wf2 = kind === 'flat' ? (0.9 + (pA.w + (pB.w - pA.w) * f) * 0.15) : (pA.w + (pB.w - pA.w) * f);
          var arc = cum[s - 1] + d, breath = 1;
          if (headT > 0 && arc < headT) { var hr = arc / headT; wf2 *= 0.28 + 0.72 * hr; breath *= 0.38 + 0.62 * hr; }
          if (tailT > 0 && (totalLen - arc) < tailT) { var tr = (totalLen - arc) / tailT; wf2 *= 0.16 + 0.84 * tr; breath *= Math.pow(tr, 0.72); }
          var dm = Math.max(1.4, baseSize * wf2);
          stampAt(px, py, dm, breath, ang);
          d += Math.max(0.45, dm * stepRatio);
        }
        rem = d - segL;
      }
    }
    bCtx.globalAlpha = 1;

    var grainStrength = typeof stroke.grain === 'number' ? stroke.grain : 0.75;
    var bx = Math.max(0, Math.floor(minX - 3)), by = Math.max(0, Math.floor(minY - 3));
    var bw = Math.min(w - bx, Math.ceil(maxX - bx + 6)), bh = Math.min(h - by, Math.ceil(maxY - by + 6));
    if (bw > 1 && bh > 1 && (kind === 'water' || grainStrength > 0.03)) {
      var imgData = bCtx.getImageData(bx, by, bw, bh), dat = imgData.data, rgb = parseHexRgb(col);
      for (var yy = 0; yy < bh; yy++) {
        var gy = ((by + yy) & 255) * PAPER_SZ;
        for (var xx = 0; xx < bw; xx++) {
          var idx = (yy * bw + xx) * 4, a = dat[idx + 3] / 255;
          if (a < 0.012) { dat[idx + 3] = 0; continue; }
          var paperH = paperHeightMap[gy + ((bx + xx) & 255)];

          if (kind === 'water') {
            var wash = Math.min(0.66, a * 0.94) * (0.78 + paperH * 0.22);
            if (a >= 0.09 && a <= 0.42) {
              var rim = 1 - Math.abs(a - 0.25) / 0.18;
              dat[idx] = Math.max(0, Math.round(rgb[0] * (1 - rim * 0.26)));
              dat[idx + 1] = Math.max(0, Math.round(rgb[1] * (1 - rim * 0.26)));
              dat[idx + 2] = Math.max(0, Math.round(rgb[2] * (1 - rim * 0.26)));
              dat[idx + 3] = Math.round(IOT.clamp(wash + rim * 0.36, 0, 0.95) * 255);
            } else {
              dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
              dat[idx + 3] = Math.round(wash * 255);
            }
          } else if (kind === 'pastel') {
            var pOut = IOT.clamp((a * 1.15 - grainStrength * (1 - paperH) * 0.86) * 1.58, 0, 0.95);
            dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
            dat[idx + 3] = Math.round(pOut * 255);
          } else if (kind === 'bristle') {
            var bOut = IOT.clamp((a - grainStrength * (1 - paperH) * 0.64) * 1.88, 0, 1);
            dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
            dat[idx + 3] = Math.round(bOut * 255);
          } else {
            var core = Math.min(1, a * 1.35) * 0.58;
            var cOut = IOT.clamp((a - grainStrength * (1 - paperH) * (1 - core)) * 2.35, 0, 1);
            dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
            dat[idx + 3] = Math.round(cOut * 255);
          }
        }
      }
      bCtx.putImageData(imgData, bx, by);
    }

    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = opacity; ctx.drawImage(buf, 0, 0); ctx.restore();
  }

  /* 4. 5 维笔刷精调盒与 204px 三通道大号色环 */
  var activeBrushId = (IOT.settings && IOT.settings.activeBrushId) || 'charcoal';
  var penColor = (IOT.settings && IOT.settings.penColor) || '#c89693';

  function getActiveBrush() {
    return BRUSHES.find(function (b) { return b.id === activeBrushId; }) || BRUSHES[1];
  }

  function addRecentColor(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    hex = hex.toLowerCase();
    var arr = (IOT.settings && Array.isArray(IOT.settings.recentColors)) ? IOT.settings.recentColors : [];
    var idx = arr.indexOf(hex);
    if (idx >= 0) arr.splice(idx, 1);
    arr.unshift(hex);
    IOT.settings.recentColors = arr.slice(0, 8);
    IOT.data.saveSettings();
  }

  function drawWhiteWave(cv, brush) {
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var w = Math.round((cv.clientWidth || 244) * dpr), h = Math.round((cv.clientHeight || 34) * dpr);
    cv.width = w; cv.height = h;
    cv.getContext('2d').clearRect(0, 0, w, h);
    var pts = [];
    for (var i = 0; i <= 32; i++) { var t = i / 32; pts.push({ x: 0.07 + t * 0.86, y: 0.54 + Math.sin(t * Math.PI * 2) * 0.21, w: 0.22 + Math.sin(t * Math.PI) * 0.94 }); }
    renderStroke(cv.getContext('2d'), w, h, {
      kind: brush.kind, color: '#f4f4f6', angle: brush.angle || 35,
      size: Math.min(h * 0.46, brush.size * dpr * 1.15),
      flow: brush.flow, opacity: brush.opacity, grain: brush.grain, taper: brush.taper, points: pts
    });
  }

  function positionFloatingBox(box, anchorEl, wGuess, hGuess) {
    var r = anchorEl ? anchorEl.getBoundingClientRect() : { left: 54, right: 84, top: 180, bottom: 210 };
    var bw = box.offsetWidth || wGuess || 276, bh = box.offsetHeight || hGuess || 360;
    var left = (r.right + bw + 12 < window.innerWidth) ? (r.right + 8) : Math.max(8, r.left - bw - 8);
    var top = IOT.clamp(r.top - bh / 3, 46, Math.max(46, window.innerHeight - bh - 54));
    if (anchorEl && r.top > window.innerHeight * 0.70) {
      left = IOT.clamp(r.left + r.width / 2 - bw / 2, 8, Math.max(8, window.innerWidth - bw - 8));
      top = Math.max(46, r.top - bh - 10);
    }
    box.style.left = left + 'px';
    box.style.top = top + 'px';
  }

  function openBrushBox(anchorEl, onChange) {
    var box = document.getElementById('iot-pro-brush-box');
    if (!box) { box = document.createElement('div'); box.id = 'iot-pro-brush-box'; box.className = 'iot-pro-brush-box'; document.getElementById('iot-root').appendChild(box); }
    if (box.classList.contains('is-open')) { box.classList.remove('is-open'); return; }

    function paintBox() {
      var cur = getActiveBrush();
      box.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;">' +
          '<span style="font-size:12px;font-weight:700;color:#f4f4f5;">笔刷精调 · ' + IOT.esc(cur.name) + '</span>' +
          '<button type="button" class="iot-btn" id="iot-bb-reset" style="height:22px;font-size:11px;padding:0 7px;">复位默认</button>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:5px;padding:6px 8px;border-radius:8px;background:#222226;">' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#d4d4d8;"><span style="width:48px;">粗细</span><input type="range" class="iot-slim-range" id="iot-r-sz" style="flex:1;" min="1.5" max="32" step="0.5" value="' + cur.size + '"/><span id="iot-v-sz" style="width:36px;text-align:right;">' + cur.size + '</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#d4d4d8;"><span style="width:48px;">不透明</span><input type="range" class="iot-slim-range" id="iot-r-op" style="flex:1;" min="15" max="100" step="2" value="' + Math.round(cur.opacity * 100) + '"/><span id="iot-v-op" style="width:36px;text-align:right;">' + Math.round(cur.opacity * 100) + '%</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#d4d4d8;"><span style="width:48px;">出墨量</span><input type="range" class="iot-slim-range" id="iot-r-fl" style="flex:1;" min="15" max="100" step="2" value="' + Math.round(cur.flow * 100) + '"/><span id="iot-v-fl" style="width:36px;text-align:right;">' + Math.round(cur.flow * 100) + '%</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#d4d4d8;"><span style="width:48px;">纸纹度</span><input type="range" class="iot-slim-range" id="iot-r-gr" style="flex:1;" min="0" max="96" step="3" value="' + Math.round(cur.grain * 100) + '"/><span id="iot-v-gr" style="width:36px;text-align:right;">' + Math.round(cur.grain * 100) + '%</span></div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#d4d4d8;"><span style="width:48px;">防抖绳</span><input type="range" class="iot-slim-range" id="iot-r-st" style="flex:1;" min="0" max="65" step="2" value="' + Math.round(cur.streamline * 100) + '"/><span id="iot-v-st" style="width:36px;text-align:right;">' + Math.round(cur.streamline * 100) + '%</span></div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:5px;">' +
          BRUSHES.map(function (b) {
            return '<div class="iot-pro-brush-card' + (b.id === cur.id ? ' is-on' : '') + '" data-bid="' + b.id + '">' +
              '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#e4e4e7;margin-bottom:2px;"><span>' + IOT.esc(b.name) + '</span><span style="color:#a1a1aa;">' + b.size + '</span></div>' +
              '<canvas data-bwave="' + b.id + '" style="width:100%;height:32px;display:block;"></canvas>' +
            '</div>';
          }).join('') +
        '</div>';

      BRUSHES.forEach(function (b) { var cv = box.querySelector('[data-bwave="' + b.id + '"]'); if (cv) drawWhiteWave(cv, b); });

      var refreshCurWave = function () {
        var cv = box.querySelector('[data-bwave="' + cur.id + '"]');
        if (cv) drawWhiteWave(cv, cur);
        if (onChange) onChange(cur);
      };
      box.querySelector('#iot-r-sz').oninput = function (e) { cur.size = Number(e.target.value); box.querySelector('#iot-v-sz').textContent = cur.size; refreshCurWave(); };
      box.querySelector('#iot-r-op').oninput = function (e) { cur.opacity = Number(e.target.value) / 100; box.querySelector('#iot-v-op').textContent = e.target.value + '%'; refreshCurWave(); };
      box.querySelector('#iot-r-fl').oninput = function (e) { cur.flow = Number(e.target.value) / 100; box.querySelector('#iot-v-fl').textContent = e.target.value + '%'; refreshCurWave(); };
      box.querySelector('#iot-r-gr').oninput = function (e) { cur.grain = Number(e.target.value) / 100; box.querySelector('#iot-v-gr').textContent = e.target.value + '%'; refreshCurWave(); };
      box.querySelector('#iot-r-st').oninput = function (e) { cur.streamline = Number(e.target.value) / 100; box.querySelector('#iot-v-st').textContent = e.target.value + '%'; refreshCurWave(); };
      box.querySelector('#iot-bb-reset').onclick = function (e) {
        e.stopPropagation();
        var def = DEFAULT_BRUSHES.find(function (d) { return d.id === cur.id; });
        if (def) Object.assign(cur, JSON.parse(JSON.stringify(def)));
        paintBox(); if (onChange) onChange(cur);
      };
      box.onclick = function (e) {
        e.stopPropagation();
        var card = e.target.closest('[data-bid]');
        if (!card) return;
        activeBrushId = card.getAttribute('data-bid');
        if (IOT.settings) { IOT.settings.activeBrushId = activeBrushId; IOT.data.saveSettings(); }
        paintBox();
        if (onChange) onChange(getActiveBrush());
      };
    }

    box.classList.add('is-open');
    paintBox();
    positionFloatingBox(box, anchorEl, 282, 420);
  }

  function openColorWheel(anchorEl, initHex, onPick, channels) {
    var pop = document.getElementById('iot-color-wheel-pop');
    if (!pop) {
      pop = document.createElement('div'); pop.id = 'iot-color-wheel-pop'; pop.className = 'iot-pro-brush-box';
      pop.style.width = '252px';
      document.getElementById('iot-root').appendChild(pop);
    }
    if (pop.classList.contains('is-open')) { pop.classList.remove('is-open'); return; }

    var activeCh = (Array.isArray(channels) && channels.length) ? channels[0].key : '';
    var curHex = (Array.isArray(channels) && channels.length) ? channels[0].hex : (initHex || penColor);
    var parseToHsv = function (hx) {
      var c = parseHexRgb(hx), r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
      var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
      if (d > 0) {
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;
      }
      return { h: h, s: max === 0 ? 0 : d / max, v: max };
    };
    var hsv = parseToHsv(curHex);

    function hsvToHexStr(h, s, v) {
      var c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
      var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return '#' + rgb.map(function (n) { var b = Math.round((n + m) * 255).toString(16); return b.length < 2 ? '0' + b : b; }).join('');
    }

    var basicCols = ['#c89693', '#d9b382', '#4ab8a6', '#729cf5', '#ff859d', '#e06242', '#70629c', '#f5eef0', '#8c7a76', '#1f1b1a'];
    var recents = (IOT.settings && IOT.settings.recentColors) || basicCols.slice(0, 8);

    pop.innerHTML =
      (Array.isArray(channels) && channels.length ? (
        '<div style="display:grid;grid-template-columns:repeat(' + channels.length + ',1fr);gap:4px;background:#111113;padding:3px;border-radius:8px;">' +
          channels.map(function (ch) {
            return '<button type="button" class="iot-btn' + (ch.key === activeCh ? ' is-primary' : '') + '" data-chkey="' + ch.key + '" style="height:25px;font-size:11px;padding:0 4px;">' + IOT.esc(ch.label) + '</button>';
          }).join('') +
        '</div>'
      ) : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:0 4px;">' +
        '<span style="font-size:11px;color:#a1a1aa;">外环选色相 · 方块调明暗</span>' +
        '<span id="iot-cw-hex" style="font-size:11.5px;font-family:monospace;color:#fff;">' + curHex.toUpperCase() + '</span>' +
      '</div>' +
      '<div id="iot-cw-stage" style="position:relative;width:204px;height:204px;margin:2px auto;touch-action:none;">' +
        '<canvas id="iot-cw-ring" width="204" height="204" style="position:absolute;inset:0;"></canvas>' +
        '<canvas id="iot-cw-sq" width="108" height="108" style="position:absolute;left:48px;top:48px;border-radius:5px;"></canvas>' +
        '<div id="iot-cw-rcur" style="position:absolute;width:14px;height:14px;border:2.5px solid #fff;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 3px #000;pointer-events:none;"></div>' +
        '<div id="iot-cw-scur" style="position:absolute;width:14px;height:14px;border:2.5px solid #fff;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 3px #000;pointer-events:none;"></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
        recents.concat(basicCols).slice(0, 16).map(function (hx) {
          return '<button type="button" data-sw="' + hx + '" style="width:21px;height:21px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.45);background:' + hx + ';cursor:pointer;padding:0;"></button>';
        }).join('') +
      '</div>';

    pop.classList.add('is-open');
    positionFloatingBox(pop, anchorEl, 252, 340);

    var ring = pop.querySelector('#iot-cw-ring'), sq = pop.querySelector('#iot-cw-sq');
    var rCur = pop.querySelector('#iot-cw-rcur'), sCur = pop.querySelector('#iot-cw-scur');
    var rCtx = ring.getContext('2d');
    for (var a = 0; a < 360; a++) {
      rCtx.beginPath();
      rCtx.arc(102, 102, 99, (a - 0.8) * Math.PI / 180, (a + 1.2) * Math.PI / 180);
      rCtx.arc(102, 102, 74, (a + 1.2) * Math.PI / 180, (a - 0.8) * Math.PI / 180, true);
      rCtx.closePath(); rCtx.fillStyle = 'hsl(' + a + ',100%,50%)'; rCtx.fill();
    }

    function refreshCursorsAndSq() {
      var sCtx = sq.getContext('2d');
      sCtx.clearRect(0, 0, 108, 108);
      sCtx.fillStyle = 'hsl(' + hsv.h + ',100%,50%)'; sCtx.fillRect(0, 0, 108, 108);
      var gw = sCtx.createLinearGradient(0, 0, 108, 0); gw.addColorStop(0, '#fff'); gw.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = gw; sCtx.fillRect(0, 0, 108, 108);
      var gb = sCtx.createLinearGradient(0, 0, 0, 108); gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, '#000');
      sCtx.fillStyle = gb; sCtx.fillRect(0, 0, 108, 108);

      var rad = (hsv.h * Math.PI) / 180;
      rCur.style.left = (102 + 86.5 * Math.cos(rad)) + 'px';
      rCur.style.top = (102 + 86.5 * Math.sin(rad)) + 'px';
      sCur.style.left = (48 + hsv.s * 108) + 'px';
      sCur.style.top = (48 + (1 - hsv.v) * 108) + 'px';
    }
    refreshCursorsAndSq();

    function emitPicked(hx, commitRecent) {
      curHex = hx;
      pop.querySelector('#iot-cw-hex').textContent = hx.toUpperCase();
      if (!activeCh) {
        penColor = hx;
        if (IOT.settings) { IOT.settings.penColor = hx; IOT.data.saveSettings(); }
        var fbDot = document.getElementById('iot-fb-dot'); if (fbDot) fbDot.style.background = hx;
      } else if (Array.isArray(channels)) {
        var cObj = channels.find(function (x) { return x.key === activeCh; });
        if (cObj) cObj.hex = hx;
      }
      if (commitRecent) addRecentColor(hx);
      if (onPick) onPick(hx, activeCh);
    }

    var dragTarget = '', stg = pop.querySelector('#iot-cw-stage');
    function handlePtr(ev, commit) {
      var rr = ring.getBoundingClientRect();
      if (dragTarget === 'ring') {
        hsv.h = (Math.atan2(ev.clientY - rr.top - 102, ev.clientX - rr.left - 102) * 180 / Math.PI + 360) % 360;
      } else if (dragTarget === 'sq') {
        var sr = sq.getBoundingClientRect();
        hsv.s = IOT.clamp((ev.clientX - sr.left) / sr.width, 0, 1);
        hsv.v = 1 - IOT.clamp((ev.clientY - sr.top) / sr.height, 0, 1);
      }
      refreshCursorsAndSq();
      emitPicked(hsvToHexStr(hsv.h, hsv.s, hsv.v), commit);
    }
    stg.addEventListener('pointerdown', function (e) {
      var rr = ring.getBoundingClientRect();
      var d = Math.hypot(e.clientX - rr.left - 102, e.clientY - rr.top - 102);
      if (d >= 70 && d <= 103) dragTarget = 'ring';
      else if (Math.abs(e.clientX - rr.left - 102) <= 56 && Math.abs(e.clientY - rr.top - 102) <= 56) dragTarget = 'sq';
      else return;
      e.preventDefault(); e.stopPropagation();
      try { stg.setPointerCapture(e.pointerId); } catch (_) {}
      handlePtr(e, false);
    });
    stg.addEventListener('pointermove', function (e) { if (dragTarget) { e.preventDefault(); handlePtr(e, false); } });
    stg.addEventListener('pointerup', function (e) { if (dragTarget) { handlePtr(e, true); dragTarget = ''; } });

    pop.onclick = function (e) {
      e.stopPropagation();
      var chBtn = e.target.closest('[data-chkey]');
      if (chBtn && Array.isArray(channels)) {
        activeCh = chBtn.getAttribute('data-chkey');
        var chosen = channels.find(function (c) { return c.key === activeCh; });
        if (chosen && chosen.hex) { hsv = parseToHsv(chosen.hex); refreshCursorsAndSq(); pop.querySelector('#iot-cw-hex').textContent = chosen.hex.toUpperCase(); }
        Array.prototype.forEach.call(pop.querySelectorAll('[data-chkey]'), function (b) { b.classList.toggle('is-primary', b === chBtn); });
        return;
      }
      var sw = e.target.closest('[data-sw]');
      if (sw) { hsv = parseToHsv(sw.getAttribute('data-sw')); refreshCursorsAndSq(); emitPicked(sw.getAttribute('data-sw'), true); }
    };
  }

  /* 5. 通用画布表面绑定器（单指绘画 + 松手精准补齐收尾终点闭合爱心 + 放行双指给手账台缩放！） */
  function syncCanvasDimensions(cv, host) {
    var cw = Math.max(20, host.clientWidth || 320);
    var ch = Math.max(20, host.clientHeight || 160);
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    if (ch * dpr > MAX_CANVAS_H) dpr = MAX_CANVAS_H / ch;
    var tw = Math.max(20, Math.round(cw * dpr));
    var th = Math.max(20, Math.round(ch * dpr));
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; return true; }
    return false;
  }

  function bindPaintSurface(canvas, opts) {
    var gesture = null, draft = null;

    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (evName) {
      canvas.addEventListener(evName, function (ev) {
        if (opts.isEnabled && !opts.isEnabled()) return;
        /* 若手账台检测到双指缩放手势，主动取消单笔预览并把事件交还给缩放器 */
        if (ev.touches && ev.touches.length >= 2) {
          if (gesture) {
            gesture = null;
            if (draft && draft.parentNode) draft.parentNode.removeChild(draft);
            draft = null;
          }
          return;
        }
        ev.stopPropagation();
        if (ev.cancelable) ev.preventDefault();
      }, { passive: false });
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (opts.isEnabled && !opts.isEnabled()) return;
      if (!e.isPrimary || gesture || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var allow = opts.onBeforeStart ? opts.onBeforeStart(e) : true;
      if (allow === false) return;

      e.preventDefault(); e.stopPropagation();
      var rect = canvas.getBoundingClientRect();
      var unscaledW = canvas.offsetWidth || rect.width || 360;
      var toolMode = opts.getTool ? opts.getTool() : 'pen';
      var sMode = opts.getShapeMode ? opts.getShapeMode() : shapeCfg.mode;
      var b = getActiveBrush();
      var nx = IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

      if (toolMode === 'text' && opts.onTapText) { opts.onTapText(nx, ny); return; }

      draft = document.createElement('canvas');
      draft.width = canvas.width; draft.height = canvas.height;
      draft.style.cssText = 'position:absolute !important;inset:0 !important;width:100% !important;height:100% !important;pointer-events:none !important;touch-action:none !important;z-index:' + ((parseInt(canvas.style.zIndex, 10) || 10) + 1) + ';';
      if (toolMode !== 'eraser' && canvas.parentNode) canvas.parentNode.appendChild(draft);

      var rawSz = toolMode === 'eraser' ? eraserCfg.size : (toolMode === 'highlighter' ? hiCfg.size : (toolMode === 'shape' ? shapeCfg.size : b.size));
      var opVal = toolMode === 'highlighter' ? hiCfg.opacity : (toolMode === 'shape' ? 0.96 : b.opacity);

      gesture = {
        pid: e.pointerId, tool: toolMode, shapeMode: sMode, unscaledW: unscaledW,
        sx: nx * canvas.width, sy: ny * canvas.height, sNX: nx, sNY: ny,
        lx: nx * canvas.width, ly: ny * canvas.height, lt: performance.now(), lw: 0.94,
        rope: (toolMode === 'eraser' || toolMode === 'highlighter') ? 0.08 : b.streamline,
        stroke: {
          tool: toolMode,
          kind: toolMode === 'eraser' ? 'eraser' : (toolMode === 'highlighter' ? 'marker' : b.kind),
          angle: b.angle || 35,
          dashed: toolMode === 'shape' ? !!shapeCfg.dashed : false,
          color: opts.getColor ? opts.getColor() : penColor,
          normSize: Number((rawSz / Math.max(200, unscaledW)).toFixed(5)),
          flow: b.flow, opacity: opVal, grain: b.grain, taper: b.taper,
          points: [{ x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)), w: 0.94 }]
        }
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!gesture || gesture.pid !== e.pointerId) return;
      e.preventDefault(); e.stopPropagation();
      var rect = canvas.getBoundingClientRect();
      var nx = IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      var cx = nx * canvas.width, cy = ny * canvas.height;
      var dCtx = draft ? draft.getContext('2d') : null;

      if (gesture.tool === 'tape') {
        gesture.eNX = nx; gesture.eNY = ny;
        if (dCtx) {
          dCtx.clearRect(0, 0, draft.width, draft.height);
          var scaleR = canvas.width / Math.max(1, gesture.unscaledW);
          var th = Math.max(22 * scaleR, Math.abs(cy - gesture.sy));
          var rx = Math.min(gesture.sx, cx);
          var ry = Math.abs(cy - gesture.sy) < 12 * scaleR ? (gesture.sy - th / 2) : Math.min(gesture.sy, cy);
          dCtx.fillStyle = gesture.stroke.color || '#c89693';
          dCtx.fillRect(rx, ry, Math.max(12, Math.abs(cx - gesture.sx)), th);
        }
        return;
      }

      if (gesture.tool === 'shape') {
        var scaleS = canvas.width / Math.max(1, gesture.unscaledW);
        var sPts = buildShapePts(gesture.shapeMode, gesture.sx, gesture.sy, cx, cy, shapeCfg.waveLen * scaleS, shapeCfg.waveAmp * scaleS);
        gesture.stroke.points = sPts.map(function (p) { return { x: Number((p.x / canvas.width).toFixed(4)), y: Number((p.y / canvas.height).toFixed(4)), w: 1 }; });
        if (dCtx) { dCtx.clearRect(0, 0, draft.width, draft.height); renderStroke(dCtx, draft.width, draft.height, gesture.stroke); }
        return;
      }

      if (gesture.tool === 'highlighter' && hiCfg.straight) {
        var lockY = Math.abs(cy - gesture.sy) < 16 * (canvas.width / Math.max(1, gesture.unscaledW)) ? gesture.sy : cy;
        gesture.stroke.points = [
          { x: Number((gesture.sx / canvas.width).toFixed(4)), y: Number((gesture.sy / canvas.height).toFixed(4)), w: 1 },
          { x: Number((cx / canvas.width).toFixed(4)), y: Number((lockY / canvas.height).toFixed(4)), w: 1 }
        ];
        if (dCtx) { dCtx.clearRect(0, 0, draft.width, draft.height); renderStroke(dCtx, draft.width, draft.height, gesture.stroke); }
        return;
      }

      var sx = gesture.lx + (cx - gesture.lx) * (1 - gesture.rope);
      var sy = gesture.ly + (cy - gesture.ly) * (1 - gesture.rope);
      var dist = Math.hypot(sx - gesture.lx, sy - gesture.ly);
      if (dist < 0.65) return;

      var now = performance.now(), spd = dist / Math.max(4, now - gesture.lt);
      var tw = IOT.clamp(1.22 - spd * 0.26, 0.32, 1.22);
      if (e.pointerType === 'pen' && e.pressure > 0) tw = IOT.clamp(0.24 + e.pressure * 1.08, 0.24, 1.32);
      var sw = gesture.lw * 0.58 + tw * 0.42;
      gesture.lx = sx; gesture.ly = sy; gesture.lt = now; gesture.lw = sw;
      gesture.stroke.points.push({ x: Number((sx / canvas.width).toFixed(4)), y: Number((sy / canvas.height).toFixed(4)), w: Number(sw.toFixed(3)) });

      if (gesture.tool === 'eraser') {
        renderStroke(canvas.getContext('2d'), canvas.width, canvas.height, { tool: 'eraser', normSize: gesture.stroke.normSize, points: gesture.stroke.points.slice(-2) });
      } else if (dCtx) {
        dCtx.clearRect(0, 0, draft.width, draft.height);
        renderStroke(dCtx, draft.width, draft.height, gesture.stroke);
      }
    });

    function endStroke(e) {
      if (!gesture || gesture.pid !== e.pointerId) return;
      var g = gesture;
      gesture = null;
      if (draft && draft.parentNode) draft.parentNode.removeChild(draft);
      draft = null;
      var rect = canvas.getBoundingClientRect();
      var endNX = IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      var endNY = IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

      if (g.tool === 'tape' && opts.onCommitTape) {
        var eNX = g.eNX !== undefined ? g.eNX : endNX, eNY = g.eNY !== undefined ? g.eNY : endNY;
        var x1 = Math.min(g.sNX, eNX), w = Math.max(0.05, Math.abs(eNX - g.sNX));
        var y1 = Math.min(g.sNY, eNY), h = Math.abs(eNY - g.sNY);
        if (h < 22 / Math.max(60, rect.height)) { h = 24 / Math.max(60, rect.height); y1 = IOT.clamp(g.sNY - h / 2, 0, 1 - h); }
        opts.onCommitTape({ x: Number(x1.toFixed(4)), y: Number(y1.toFixed(4)), w: Number(Math.min(1 - x1, w).toFixed(4)), h: Number(Math.min(1 - y1, h).toFixed(4)) }, g.unscaledW);
        return;
      }

      /* ★ 松手瞬间精准追补真实手指终点坐标，解决画爱心顶部/底部尖角因防抖绳滞后合不上的问题！ */
      if (g.tool === 'pen' && g.stroke.points.length >= 2) {
        var lastP = g.stroke.points[g.stroke.points.length - 1];
        if (Math.hypot((endNX - lastP.x) * canvas.width, (endNY - lastP.y) * canvas.height) > 1.2) {
          g.stroke.points.push({ x: Number(endNX.toFixed(4)), y: Number(endNY.toFixed(4)), w: Number(Math.max(0.28, lastP.w * 0.72).toFixed(3)) });
        }
      }
      if (opts.onCommitStroke) opts.onCommitStroke(g.stroke, g.unscaledW);
    }
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', function () {
      gesture = null;
      if (draft && draft.parentNode) draft.parentNode.removeChild(draft);
      draft = null;
    });
  }

  /* 6. 楼层批注管理、跨楼层导出/收藏选择器 & 未渲染老楼层后台隐形沙盒合成器 */
  var floorMode = false, floorTool = 'pen';
  var floorStore = {}, undoMap = {}, redoMap = {}, lastMid = null, clearConfirmMid = null, saveTimer = null;

  function loadFloorMeta() {
    floorStore = {}; undoMap = {}; redoMap = {};
    try {
      var ctx = IOT.getCtx();
      var ext = ctx && ctx.chatMetadata && ctx.chatMetadata.extensions;
      var raw = (ext && ext[IOT.PLUGIN_ID]) || JSON.parse(localStorage.getItem('iot_v2_floor_' + IOT.getChatId()) || 'null');
      if (raw && typeof raw === 'object') floorStore = JSON.parse(JSON.stringify(raw));
    } catch (_) {}
  }

  function saveFloorMetaSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async function () {
      var clean = {};
      Object.keys(floorStore).forEach(function (k) { if (hasFloorData(k)) clean[k] = floorStore[k]; });
      try {
        var cid = IOT.getChatId();
        if (cid) localStorage.setItem('iot_v2_floor_' + cid, JSON.stringify(clean));
        var ctx = IOT.getCtx();
        if (ctx && ctx.chatMetadata) {
          if (!ctx.chatMetadata.extensions) ctx.chatMetadata.extensions = {};
          ctx.chatMetadata.extensions[IOT.PLUGIN_ID] = clean;
          if (typeof ctx.saveMetadataDebounced === 'function') ctx.saveMetadataDebounced();
          else if (typeof ctx.saveChat === 'function') await ctx.saveChat();
        }
      } catch (_) {}
    }, 420);
  }

  function ensureFloorData(mid) {
    var k = String(mid);
    if (!floorStore[k]) floorStore[k] = { baseWidth: 0, strokes: [], tapes: [], notes: [] };
    if (!Array.isArray(floorStore[k].strokes)) floorStore[k].strokes = [];
    if (!Array.isArray(floorStore[k].tapes)) floorStore[k].tapes = [];
    if (!Array.isArray(floorStore[k].notes)) floorStore[k].notes = [];
    return floorStore[k];
  }

  function hasFloorData(mid) {
    var f = floorStore[String(mid)];
    return !!(f && ((f.strokes && f.strokes.length) || (f.tapes && f.tapes.length) || (f.notes && f.notes.length)));
  }

  function getUsedFloors() { return Object.keys(floorStore).filter(hasFloorData).sort(function (a, b) { return Number(a) - Number(b); }); }

  function pushFloorUndo(mid) {
    var k = String(mid);
    if (!undoMap[k]) undoMap[k] = [];
    undoMap[k].push(JSON.parse(JSON.stringify(ensureFloorData(k))));
    if (undoMap[k].length > MAX_UNDO) undoMap[k].shift();
    redoMap[k] = [];
  }

  function openFloorNoteEditor(mid, existingNote, nx, ny) {
    var pop = document.getElementById('iot-floor-tool-pop');
    if (!pop) return;
    var nt = existingNote || { id: 'fn_' + Date.now(), x: Number((nx || 0.14).toFixed(4)), y: Number((ny || 0.16).toFixed(4)), text: '', fontId: noteCfg.fontId, size: noteCfg.size, color: penColor, rot: noteCfg.rot, bg: noteCfg.bg };
    IOT.data.ensureCloudFontLoaded(nt.fontId);
    pop.setAttribute('data-kind', 'note');
    pop.classList.add('is-open');
    pop.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12px;font-weight:700;color:var(--iot-accent);">楼层自由文字签（强制穿透字体）</span>' +
        '<div style="display:flex;gap:4px;">' + (existingNote ? '<button type="button" class="iot-btn is-danger" id="iot-fn-del" style="height:23px;">删除</button>' : '') +
        '<button type="button" class="iot-ic-btn" id="iot-fn-x">' + IOT.svg('close', 14) + '</button></div></div>' +
      '<textarea class="iot-input" id="iot-fn-ta" style="height:68px;padding:7px;line-height:1.5;"></textarea>' +
      '<div style="display:flex;gap:6px;align-items:center;"><div id="iot-fn-fdd" style="flex:1;"></div>' +
        '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="iot-fn-bg" ' + (nt.bg ? 'checked' : '') + '/>底卡</label></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11px;"><span>字号</span><input type="range" class="iot-slim-range" id="iot-fn-sz" style="flex:1;" min="12" max="38" value="' + nt.size + '"/><span>倾角</span><input type="range" class="iot-slim-range" id="iot-fn-rot" style="width:66px;" min="-25" max="25" value="' + (nt.rot || 0) + '"/></div>' +
      '<button type="button" class="iot-btn is-primary" id="iot-fn-ok">放置文字签</button>';

    var ta = pop.querySelector('#iot-fn-ta');
    ta.value = nt.text;
    ta.style.setProperty('font-family', IOT.data.getFontById(nt.fontId).stack, 'important');

    positionFloatingBox(pop, document.getElementById('iot-floor-bar'), 278, 260);
    pop.querySelector('#iot-fn-fdd').appendChild(IOT.data.createSearchDropdown(
      IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }),
      nt.fontId, function (v, fObj) {
        nt.fontId = v;
        IOT.data.ensureCloudFontLoaded(v);
        if (fObj) ta.style.setProperty('font-family', fObj.stack, 'important');
      }, '字库'
    ));
    pop.querySelector('#iot-fn-x').onclick = function () { pop.classList.remove('is-open'); };
    var delB = pop.querySelector('#iot-fn-del');
    if (delB) delB.onclick = function () {
      pushFloorUndo(mid);
      var fd = ensureFloorData(mid);
      fd.notes = fd.notes.filter(function (x) { return x.id !== nt.id; });
      pop.classList.remove('is-open'); redrawFloorDOM(mid); saveFloorMetaSoon();
    };
    pop.querySelector('#iot-fn-ok').onclick = function () {
      var txt = ta.value.trim();
      if (!txt) { IOT.toast('请输入批注文字'); return; }
      nt.text = txt; nt.size = Number(pop.querySelector('#iot-fn-sz').value); nt.rot = Number(pop.querySelector('#iot-fn-rot').value);
      nt.bg = !!pop.querySelector('#iot-fn-bg').checked; nt.color = penColor;
      noteCfg.fontId = nt.fontId; noteCfg.size = nt.size; noteCfg.bg = nt.bg;
      pushFloorUndo(mid);
      var fd = ensureFloorData(mid);
      if (!fd.baseWidth) { var h = document.querySelector('#chat .mes[mesid="' + mid + '"] .mes_text'); if (h) fd.baseWidth = Math.round(h.clientWidth || 360); }
      var idx = fd.notes.findIndex(function (x) { return x.id === nt.id; });
      if (idx >= 0) fd.notes[idx] = nt; else fd.notes.push(nt);
      pop.classList.remove('is-open'); redrawFloorDOM(mid); saveFloorMetaSoon();
    };
  }

  function bindSmoothGpuNoteDrag(el, mid, nt, host) {
    var pid = null, sx = 0, sy = 0, dx = 0, dy = 0, moved = false;
    el.addEventListener('pointerdown', function (e) {
      if (!floorMode) return;
      e.preventDefault(); e.stopPropagation();
      pid = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; dy = 0; moved = false; lastMid = String(mid);
      try { el.setPointerCapture(pid); } catch (_) {}
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      e.preventDefault(); e.stopPropagation();
      dx = e.clientX - sx; dy = e.clientY - sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (moved) el.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) rotate(' + (nt.rot || 0) + 'deg)';
    });
    el.addEventListener('pointerup', function (e) {
      if (e.pointerId !== pid) return;
      e.stopPropagation(); pid = null;
      if (moved) {
        var r = host.getBoundingClientRect();
        nt.x = IOT.clamp(Number((nt.x + dx / Math.max(1, r.width)).toFixed(4)), 0, 0.94);
        nt.y = IOT.clamp(Number((nt.y + dy / Math.max(1, r.height)).toFixed(4)), 0, 0.96);
        el.style.left = (nt.x * 100).toFixed(2) + '%'; el.style.top = (nt.y * 100).toFixed(2) + '%';
        el.style.transform = 'rotate(' + (nt.rot || 0) + 'deg)';
        saveFloorMetaSoon();
      } else if (floorMode) {
        openFloorNoteEditor(mid, nt);
      }
    });
  }

  /* 供原楼层与藏笺馆定格室共用的遮罩 + T文字签渲染器（确保 T 文字签与字体 100% 还原！） */
  function renderOverlayElementsInto(wl, nl, data, interactive, mid, host) {
    if (wl) {
      wl.innerHTML = '';
      (data.tapes || []).forEach(function (tp) {
        (tp.rects || [tp]).forEach(function (rc) {
          var el = document.createElement('div');
          el.className = 'iot-washi-tape' + (tp.peek ? ' is-peek' : '');
          el.setAttribute('data-tid', tp.id);
          el.setAttribute('data-wstyle', tp.style || 'dots');
          if (tp.color) el.style.setProperty('--iot-custom-washi', tp.color);
          el.style.left = (rc.x * 100).toFixed(2) + '%'; el.style.top = (rc.y * 100).toFixed(2) + '%';
          el.style.width = (rc.w * 100).toFixed(2) + '%'; el.style.height = (rc.h * 100).toFixed(2) + '%';
          if (!interactive) el.onclick = function () { el.classList.toggle('is-peek'); };
          wl.appendChild(el);
        });
      });
    }
    if (nl) {
      nl.innerHTML = '';
      (data.notes || []).forEach(function (nt) {
        IOT.data.ensureCloudFontLoaded(nt.fontId);
        var fObj = IOT.data.getFontById(nt.fontId);
        var d = document.createElement('div');
        d.className = 'iot-floor-note';
        d.textContent = nt.text;
        d.style.left = (nt.x * 100).toFixed(2) + '%'; d.style.top = (nt.y * 100).toFixed(2) + '%';
        /* ★ 双重 !important 变量锁死字体，彻底击穿任何全局字体插件压制！ */
        d.style.setProperty('--iot-note-ff', fObj.stack);
        d.style.setProperty('font-family', fObj.stack, 'important');
        d.style.fontSize = (nt.size || 16) + 'px';
        d.style.color = nt.color || '#c89693';
        d.style.transform = 'rotate(' + (nt.rot || 0) + 'deg)';
        if (nt.bg) { d.style.background = 'rgba(24,20,21,0.88)'; d.style.border = '1px solid ' + (nt.color || '#c89693'); }
        if (interactive && host) bindSmoothGpuNoteDrag(d, mid, nt, host);
        nl.appendChild(d);
      });
    }
  }

  function redrawFloorDOM(mid) {
    var mes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    var host = mes && mes.querySelector('.mes_text');
    if (!host) return;
    var cv = host.querySelector('.iot-floor-canvas');
    var wl = host.querySelector('.iot-washi-layer');
    var nl = host.querySelector('.iot-fnote-layer');
    if (!hasFloorData(mid)) {
      if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      if (wl) wl.innerHTML = '';
      if (nl) nl.innerHTML = '';
      return;
    }
    mountFloorLayers(mes);
    cv = host.querySelector('.iot-floor-canvas');
    wl = host.querySelector('.iot-washi-layer');
    nl = host.querySelector('.iot-fnote-layer');
    syncCanvasDimensions(cv, host);
    var data = floorStore[String(mid)];
    var c2d = cv.getContext('2d');
    c2d.clearRect(0, 0, cv.width, cv.height);
    (data.strokes || []).forEach(function (st) { renderStroke(c2d, cv.width, cv.height, st); });
    renderOverlayElementsInto(wl, nl, data, true, mid, host);
  }

  function mountFloorLayers(mes) {
    var host = mes && mes.querySelector('.mes_text');
    if (!host) return;
    var mid = mes.getAttribute('mesid');
    var cv = host.querySelector('.iot-floor-canvas');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'iot-floor-canvas';
      host.appendChild(cv);
      syncCanvasDimensions(cv, host);
      bindPaintSurface(cv, {
        isEnabled: function () { return floorMode && floorTool !== 'mouse'; },
        getTool: function () { return floorTool; },
        getShapeMode: function () { return shapeCfg.mode; },
        getColor: function () { return penColor; },
        onTapText: function (nx, ny) { lastMid = String(mid); openFloorNoteEditor(mid, null, nx, ny); },
        onBeforeStart: function (e) {
          if (!hasFloorData(mid) && getUsedFloors().length >= MAX_FLOORS) {
            IOT.toast('原楼层驻留已满 ' + MAX_FLOORS + ' 层，请先收藏入馆再释放旧层');
            return false;
          }
          if (syncCanvasDimensions(cv, host) && hasFloorData(mid)) redrawFloorDOM(mid);
          lastMid = String(mid);
          if (floorTool === 'eraser' && floorStore[mid] && floorStore[mid].tapes.length) {
            var r = cv.getBoundingClientRect();
            var nx = (e.clientX - r.left) / Math.max(1, r.width), ny = (e.clientY - r.top) / Math.max(1, r.height);
            for (var i = floorStore[mid].tapes.length - 1; i >= 0; i--) {
              var rects = floorStore[mid].tapes[i].rects || [floorStore[mid].tapes[i]];
              var hit = rects.some(function (rc) { return nx >= rc.x && nx <= rc.x + rc.w && ny >= rc.y && ny <= rc.y + rc.h; });
              if (hit) {
                pushFloorUndo(mid); floorStore[mid].tapes.splice(i, 1); redrawFloorDOM(mid); saveFloorMetaSoon();
                IOT.toast('已擦除一条遮罩胶带'); return false;
              }
            }
          }
          return true;
        },
        onCommitStroke: function (st, liveW) {
          pushFloorUndo(mid);
          var fd = ensureFloorData(mid);
          if (!fd.baseWidth) fd.baseWidth = Math.round(liveW || host.clientWidth || 360);
          fd.strokes.push(st);
          redrawFloorDOM(mid); saveFloorMetaSoon();
        },
        onCommitTape: function (rc, liveW) {
          pushFloorUndo(mid);
          var fd = ensureFloorData(mid);
          if (!fd.baseWidth) fd.baseWidth = Math.round(liveW || host.clientWidth || 360);
          fd.tapes.push({ id: 'wt_' + Date.now(), style: (IOT.settings && IOT.settings.maskStyle) || 'dots', color: penColor, peek: false, rects: [rc] });
          redrawFloorDOM(mid); saveFloorMetaSoon();
        }
      });
    }
    if (!host.querySelector('.iot-washi-layer')) { var wl = document.createElement('div'); wl.className = 'iot-washi-layer'; host.appendChild(wl); }
    if (!host.querySelector('.iot-fnote-layer')) { var nl = document.createElement('div'); nl.className = 'iot-fnote-layer'; host.appendChild(nl); }
    cv.classList.toggle('is-active', floorMode && floorTool !== 'mouse');
  }

  function getActiveOrCenterMid() {
    if (lastMid !== null && document.querySelector('#chat .mes[mesid="' + lastMid + '"]')) return lastMid;
    var el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    var m = el && el.closest && el.closest('#chat .mes');
    if (m) return m.getAttribute('mesid');
    var all = document.querySelectorAll('#chat .mes');
    return all.length ? all[all.length - 1].getAttribute('mesid') : null;
  }

  /* ★ 导出任一楼层切图（即使该楼层未渲染在 #chat DOM 中，或内含状态栏 iframe，均可 1:1 完整合成！） */
  async function exportFloorToPngByMid(mid) {
    if (!IOT.canvas || !IOT.canvas.exportElementAsPng) return;
    IOT.toast('正在合成 #' + mid + ' 楼超清切图（含状态栏样式）...');
    var fd = floorStore[String(mid)] || { baseWidth: 360, strokes: [], tapes: [], notes: [] };
    var notesFonts = (fd.notes || []).map(function (n) { return n.fontId; });
    var liveHost = document.querySelector('#chat .mes[mesid="' + mid + '"] .mes_text');

    if (liveHost) {
      var url = await IOT.canvas.exportElementAsPng(liveHost, '#181514', notesFonts);
      if (url && IOT.vault && IOT.vault.showImageModal) IOT.vault.showImageModal(url, IOT.getCharName() + '_#' + mid + '楼');
      return;
    }

    /* 未被酒馆渲染进网页的老楼层：从 ctx.chat 取出原文构建离屏沙盒并按原 baseWidth 1:1 叠合笔迹出图 */
    var ctx = IOT.getCtx();
    var msg = ctx && ctx.chat && ctx.chat[Number(mid)];
    if (!msg) { IOT.toast('未在聊天记录中找到 #' + mid + ' 楼'); return; }
    var bw = fd.baseWidth || 360;
    var sandbox = document.createElement('div');
    sandbox.style.cssText = 'position:fixed;left:-9999px;top:0;width:' + bw + 'px;padding:14px;background:#1c1817;color:#ebe1dd;line-height:1.8;font-size:15px;';
    var raw = String(msg.mes || msg.content || '');
    var htmlBox = document.createElement('div');
    if (typeof window.messageFormatting === 'function') {
      try { htmlBox.innerHTML = window.messageFormatting(raw, msg.name, false, !!msg.is_user, Number(mid)); }
      catch (_) { htmlBox.textContent = IOT.data.cleanTextByStripTags(raw); }
    } else {
      htmlBox.style.whiteSpace = 'pre-wrap';
      htmlBox.textContent = IOT.data.cleanTextByStripTags(raw);
    }
    var cv = document.createElement('canvas'); cv.className = 'iot-floor-canvas';
    var wl = document.createElement('div'); wl.className = 'iot-washi-layer';
    var nl = document.createElement('div'); nl.className = 'iot-fnote-layer';
    sandbox.appendChild(htmlBox); sandbox.appendChild(cv); sandbox.appendChild(wl); sandbox.appendChild(nl);
    document.body.appendChild(sandbox);

    await new Promise(function (r) { requestAnimationFrame(r); });
    syncCanvasDimensions(cv, sandbox);
    var c2d = cv.getContext('2d');
    (fd.strokes || []).forEach(function (st) { renderStroke(c2d, cv.width, cv.height, st); });
    renderOverlayElementsInto(wl, nl, fd, false, mid, sandbox);

    try {
      var pngUrl = await IOT.canvas.exportElementAsPng(sandbox, '#181514', notesFonts);
      if (pngUrl && IOT.vault && IOT.vault.showImageModal) IOT.vault.showImageModal(pngUrl, IOT.getCharName() + '_#' + mid + '楼');
    } finally {
      sandbox.remove();
    }
  }

  /* 当画了多层（如画了 1 楼又去画 4 楼）时，弹出楼层选择器让用户自由选操作哪一楼 */
  function promptPaintedFloorAction(actionType, anchorBtn) {
    var used = getUsedFloors();
    var centerMid = getActiveOrCenterMid();
    var candidates = used.slice();
    if (centerMid !== null && candidates.indexOf(String(centerMid)) < 0) candidates.push(String(centerMid));

    var execOn = function (targetMid) {
      if (actionType === 'collect' && IOT.vault) IOT.vault.openFloorCutter(targetMid, hasFloorData(targetMid));
      else if (actionType === 'export') exportFloorToPngByMid(targetMid);
    };

    if (candidates.length <= 1) {
      if (candidates[0] !== undefined) execOn(candidates[0]);
      return;
    }

    var pop = document.getElementById('iot-floor-tool-pop');
    if (!pop) return;
    pop.setAttribute('data-kind', 'pickfloor');
    pop.classList.add('is-open');
    pop.innerHTML =
      '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">选择要' + (actionType === 'collect' ? '定格收藏' : '导出切图') + '的楼层</div>' +
      '<div style="font-size:11px;color:var(--iot-text-sub);">包含未在当前屏幕渲染的已涂鸦历史楼层：</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
        candidates.map(function (m) {
          var painted = hasFloorData(m);
          var inDom = !!document.querySelector('#chat .mes[mesid="' + m + '"]');
          return '<button type="button" class="iot-btn' + (String(m) === String(lastMid) ? ' is-primary' : '') + '" data-pfm="' + IOT.esc(m) + '">' +
            '#' + IOT.esc(m) + '楼' + (painted ? ' · 已画' : '') + (!inDom ? ' (离线合成)' : '') +
          '</button>';
        }).join('') +
      '</div>';
    positionFloatingBox(pop, anchorBtn, 260, 170);
    pop.onclick = function (ev) {
      var b = ev.target.closest('[data-pfm]');
      if (!b) return;
      pop.classList.remove('is-open');
      execOn(b.getAttribute('data-pfm'));
    };
  }

  function openSubToolPopover(kind, anchorBtn) {
    var pop = document.getElementById('iot-floor-tool-pop');
    if (!pop) return;
    if (pop.classList.contains('is-open') && pop.getAttribute('data-kind') === kind) { pop.classList.remove('is-open'); return; }
    pop.setAttribute('data-kind', kind);
    pop.classList.add('is-open');

    if (kind === 'highlighter') {
      pop.innerHTML =
        '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">水彩荧光笔设置</div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>粗细</span><input type="range" class="iot-slim-range" id="iot-hi-sz" style="flex:1;" min="6" max="42" value="' + hiCfg.size + '"/><span id="iot-hi-szv">' + hiCfg.size + '</span></div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>浓度</span><input type="range" class="iot-slim-range" id="iot-hi-op" style="flex:1;" min="12" max="75" value="' + Math.round(hiCfg.opacity * 100) + '"/><span id="iot-hi-opv">' + Math.round(hiCfg.opacity * 100) + '%</span></div>' +
        '<label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="iot-hi-st" ' + (hiCfg.straight ? 'checked' : '') + '/>水平自动拉直</label>';
      pop.querySelector('#iot-hi-sz').oninput = function (e) { hiCfg.size = Number(e.target.value); pop.querySelector('#iot-hi-szv').textContent = hiCfg.size; };
      pop.querySelector('#iot-hi-op').oninput = function (e) { hiCfg.opacity = Number(e.target.value) / 100; pop.querySelector('#iot-hi-opv').textContent = e.target.value + '%'; };
      pop.querySelector('#iot-hi-st').onchange = function (e) { hiCfg.straight = !!e.target.checked; };
    } else if (kind === 'eraser') {
      pop.innerHTML = '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">橡皮擦大小</div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><input type="range" class="iot-slim-range" id="iot-er-sz" style="flex:1;" min="4" max="48" value="' + eraserCfg.size + '"/><span id="iot-er-v">' + eraserCfg.size + ' px</span></div>';
      pop.querySelector('#iot-er-sz').oninput = function (e) { eraserCfg.size = Number(e.target.value); pop.querySelector('#iot-er-v').textContent = eraserCfg.size + ' px'; };
    } else if (kind === 'tape') {
      var curMs = (IOT.settings && IOT.settings.maskStyle) || 'dots';
      var styles = [['dots', '波点和纸'], ['stripe', '斜纹和纸'], ['mosaic', '马赛克码'], ['stamp', '秘密框章']];
      pop.innerHTML =
        '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">记忆遮罩胶带（4款不透字样式）</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">' +
          styles.map(function (s) { return '<button type="button" class="iot-btn' + (curMs === s[0] ? ' is-primary' : '') + '" data-ms="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
        '</div>' +
        '<div style="display:flex;gap:5px;padding-top:4px;"><input type="text" class="iot-input" id="iot-tp-kw" style="flex:1;" placeholder="按词一键打码" value="' + IOT.esc(IOT.getCharName()) + '"/><button type="button" class="iot-btn is-primary" id="iot-tp-go">贴上</button></div>';
      pop.onclick = function (ev) {
        var mb = ev.target.closest('[data-ms]');
        if (mb) {
          IOT.settings.maskStyle = mb.getAttribute('data-ms'); IOT.data.saveSettings();
          Array.prototype.forEach.call(pop.querySelectorAll('[data-ms]'), function (b) { b.classList.toggle('is-primary', b === mb); });
        }
      };
      pop.querySelector('#iot-tp-go').onclick = function () {
        var mid = getActiveOrCenterMid(), host = mid && document.querySelector('#chat .mes[mesid="' + mid + '"] .mes_text');
        var words = pop.querySelector('#iot-tp-kw').value.split(/[,，\s]+/).filter(Boolean);
        if (!host || !words.length) return;
        var hr = host.getBoundingClientRect(), walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, null), n, count = 0;
        var fd = ensureFloorData(mid); pushFloorUndo(mid);
        if (!fd.baseWidth) fd.baseWidth = Math.round(hr.width);
        while ((n = walker.nextNode())) {
          if (n.parentElement && n.parentElement.closest('.iot-fnote-layer')) continue;
          var val = n.nodeValue || '';
          words.forEach(function (kw) {
            var pos = 0;
            while ((pos = val.indexOf(kw, pos)) >= 0) {
              var rg = document.createRange(); rg.setStart(n, pos); rg.setEnd(n, pos + kw.length);
              var rcs = rg.getClientRects();
              for (var r = 0; r < rcs.length && count < 50; r++) {
                if (rcs[r].width < 3) continue;
                fd.tapes.push({ id: 'wt_' + Date.now() + '_' + (count++), style: IOT.settings.maskStyle || 'dots', color: penColor, peek: false, rects: [{ x: IOT.clamp((rcs[r].left - hr.left - 1) / hr.width, 0, 0.98), y: IOT.clamp((rcs[r].top - hr.top) / hr.height, 0, 0.98), w: IOT.clamp((rcs[r].width + 3) / hr.width, 0.02, 1), h: IOT.clamp((rcs[r].height + 2) / hr.height, 0.012, 1) }] });
              }
              pos += kw.length;
            }
          });
        }
        redrawFloorDOM(mid); saveFloorMetaSoon(); IOT.toast('已自动贴上 ' + count + ' 处遮罩');
      };
    } else if (kind === 'toolbox') {
      var shapes = [['line', '直线'], ['wave', '波浪线'], ['rect', '方框'], ['ellipse', '圆圈'], ['heart', '标准爱心'], ['star', '五角星芒']];
      pop.innerHTML =
        '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">吸色器与几何爱心形状尺</div>' +
        '<button type="button" class="iot-btn" id="iot-tb-pick">' + IOT.svg('eyedropper', 13) + '<span>画面涂鸦吸色器</span></button>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;">' +
          shapes.map(function (s) { return '<button type="button" class="iot-btn' + (floorTool === 'shape' && shapeCfg.mode === s[0] ? ' is-primary' : '') + '" data-shm="' + s[0] + '" style="padding:0 6px;">' + s[1] + '</button>'; }).join('') +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11px;"><span>线粗</span><input type="range" class="iot-slim-range" id="iot-sh-sz" style="flex:1;" min="1.5" max="18" step="0.5" value="' + shapeCfg.size + '"/></div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:11px;"><span>波长</span><input type="range" class="iot-slim-range" id="iot-sh-wl" style="flex:1;" min="6" max="32" value="' + shapeCfg.waveLen + '"/><span>浪高</span><input type="range" class="iot-slim-range" id="iot-sh-wa" style="width:66px;" min="1.5" max="12" step="0.5" value="' + shapeCfg.waveAmp + '"/></div>' +
        '<label style="font-size:11.5px;display:flex;align-items:center;gap:6px;"><input type="checkbox" id="iot-sh-ds" ' + (shapeCfg.dashed ? 'checked' : '') + '/>虚线描边</label>';
      pop.querySelector('#iot-sh-sz').oninput = function (e) { shapeCfg.size = Number(e.target.value); };
      pop.querySelector('#iot-sh-wl').oninput = function (e) { shapeCfg.waveLen = Number(e.target.value); };
      pop.querySelector('#iot-sh-wa').oninput = function (e) { shapeCfg.waveAmp = Number(e.target.value); };
      pop.querySelector('#iot-sh-ds').onchange = function (e) { shapeCfg.dashed = !!e.target.checked; };
      pop.querySelector('#iot-tb-pick').onclick = function () {
        pop.classList.remove('is-open');
        if (typeof window.EyeDropper === 'function') {
          (new window.EyeDropper()).open().then(function (r) { if (r && r.sRGBHex) { penColor = r.sRGBHex; document.getElementById('iot-fb-dot').style.background = penColor; addRecentColor(penColor); } }).catch(function () {});
          return;
        }
        var mask = document.createElement('div'); mask.style.cssText = 'position:fixed;inset:0;z-index:2147483085;cursor:crosshair;';
        document.body.appendChild(mask); IOT.toast('请轻点涂鸦线条吸取墨色');
        mask.onpointerdown = function (ev) {
          mask.remove();
          var el = document.elementFromPoint(ev.clientX, ev.clientY), cv = el && el.closest && el.closest('#chat .mes') && el.closest('#chat .mes').querySelector('.iot-floor-canvas');
          if (!cv) return;
          var r = cv.getBoundingClientRect();
          var d = cv.getContext('2d').getImageData(Math.floor((ev.clientX - r.left) * cv.width / r.width), Math.floor((ev.clientY - r.top) * cv.height / r.height), 1, 1).data;
          if (d[3] > 12) {
            penColor = '#' + [d[0], d[1], d[2]].map(function (v) { var h = v.toString(16); return h.length < 2 ? '0' + h : h; }).join('');
            document.getElementById('iot-fb-dot').style.background = penColor; addRecentColor(penColor); IOT.toast('已吸取 ' + penColor);
          }
        };
      };
      pop.onclick = function (ev) {
        var sb = ev.target.closest('[data-shm]');
        if (!sb) return;
        shapeCfg.mode = sb.getAttribute('data-shm'); floorTool = 'shape';
        syncFloorToolbarUI(); pop.classList.remove('is-open');
      };
    }
    positionFloatingBox(pop, anchorBtn, 268, 250);
  }

  function syncFloorToolbarUI() {
    var bar = document.getElementById('iot-floor-bar');
    if (!bar) return;
    Array.prototype.forEach.call(bar.querySelectorAll('[data-ft]'), function (b) {
      var t = b.getAttribute('data-ft');
      b.classList.toggle('is-on', t === floorTool || (t === 'toolbox' && floorTool === 'shape'));
    });
    document.body.classList.toggle('iot-draw-lock', floorMode && floorTool !== 'mouse');
    Array.prototype.forEach.call(document.querySelectorAll('#chat .iot-floor-canvas'), function (c) {
      c.classList.toggle('is-active', floorMode && floorTool !== 'mouse');
    });
  }

  function applyFloorBarPos(pos) {
    var bar = document.getElementById('iot-floor-bar');
    if (bar) bar.setAttribute('data-pos', pos || (IOT.settings && IOT.settings.floorBarPos) || 'left');
  }

  function mountFloorBarAndSelectionBar() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-floor-bar')) return;

    var bar = document.createElement('div');
    bar.id = 'iot-floor-bar';
    bar.setAttribute('data-pos', (IOT.settings && IOT.settings.floorBarPos) || 'left');
    bar.innerHTML =
      '<button type="button" class="iot-ic-btn" data-ft="mouse" title="滚屏/点胶带">' + IOT.svg('cursor', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn is-on" data-ft="pen" id="iot-fb-pen" title="笔刷盒(再点精调)">' + IOT.svg('pen', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="highlighter" title="荧光笔(再点调参)">' + IOT.svg('highlighter', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="text" title="T自由打字签">' + IOT.svg('type', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="tape" title="遮罩胶带(再点选4款/自动打码)">' + IOT.svg('tape', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="eraser" title="橡皮擦(再点调大小)">' + IOT.svg('eraser', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="toolbox" title="吸色与几何爱心尺">' + IOT.svg('toolbox', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" id="iot-fb-color" title="大号色环"><span id="iot-fb-dot" style="width:16px;height:16px;border-radius:4px;background:' + penColor + ';border:1.5px solid #fff;"></span></button>' +
      '<button type="button" class="iot-ic-btn" data-fa="undo" title="撤回">' + IOT.svg('undo', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="redo" title="重做">' + IOT.svg('redo', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="collect" title="选楼定格收藏">' + IOT.svg('bookmark', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="export" title="选楼导出切图">' + IOT.svg('image', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="clear" title="清空当前楼层">' + IOT.svg('trash', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="exit" title="退出涂鸦模式">' + IOT.svg('close', 17) + '</button>';
    root.appendChild(bar);

    var toolPop = document.createElement('div');
    toolPop.id = 'iot-floor-tool-pop';
    toolPop.className = 'iot-pro-brush-box';
    toolPop.style.background = 'var(--iot-panel)';
    root.appendChild(toolPop);

    var selBar = document.createElement('div');
    selBar.id = 'iot-sel-float';
    selBar.style.cssText = 'position:fixed;display:none;align-items:center;gap:4px;padding:4px 6px;background:var(--iot-panel);border:1px solid var(--iot-border-strong);border-radius:8px;box-shadow:var(--iot-shadow);pointer-events:auto;z-index:2147483040;';
    selBar.innerHTML =
      '<button type="button" class="iot-btn" id="iot-sel-tape" style="height:24px;font-size:11.5px;">' + IOT.svg('tape', 13) + '<span>贴和纸遮罩</span></button>' +
      '<button type="button" class="iot-btn is-primary" id="iot-sel-clip" style="height:24px;font-size:11.5px;">' + IOT.svg('bookmark', 13) + '<span>摘录藏笺</span></button>';
    root.appendChild(selBar);

    bar.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-ft]');
      if (tb) {
        var next = tb.getAttribute('data-ft');
        if (next === 'toolbox') { openSubToolPopover('toolbox', tb); return; }
        if (next === 'pen' && floorTool === 'pen') { toolPop.classList.remove('is-open'); openBrushBox(tb); return; }
        if (floorTool === next && (next === 'highlighter' || next === 'eraser' || next === 'tape')) { openSubToolPopover(next, tb); return; }
        toolPop.classList.remove('is-open');
        var bb = document.getElementById('iot-pro-brush-box'); if (bb) bb.classList.remove('is-open');
        floorTool = next;
        if (next === 'text') IOT.toast('轻点楼层任意处即可放置自由文字签');
        syncFloorToolbarUI();
        return;
      }
      if (e.target.closest('#iot-fb-color')) {
        toolPop.classList.remove('is-open');
        openColorWheel(bar.querySelector('#iot-fb-color'), penColor);
        return;
      }
      var ab = e.target.closest('[data-fa]');
      if (!ab) return;
      var act = ab.getAttribute('data-fa'), mid = getActiveOrCenterMid();
      if (act === 'undo' && mid && undoMap[mid] && undoMap[mid].length) {
        if (!redoMap[mid]) redoMap[mid] = [];
        redoMap[mid].push(JSON.parse(JSON.stringify(ensureFloorData(mid))));
        floorStore[mid] = undoMap[mid].pop();
        redrawFloorDOM(mid); saveFloorMetaSoon();
      } else if (act === 'redo' && mid && redoMap[mid] && redoMap[mid].length) {
        if (!undoMap[mid]) undoMap[mid] = [];
        undoMap[mid].push(JSON.parse(JSON.stringify(ensureFloorData(mid))));
        floorStore[mid] = redoMap[mid].pop();
        redrawFloorDOM(mid); saveFloorMetaSoon();
      } else if (act === 'collect') {
        promptPaintedFloorAction('collect', ab);
      } else if (act === 'export') {
        promptPaintedFloorAction('export', ab);
      } else if (act === 'clear' && mid) {
        if (clearConfirmMid !== mid) { clearConfirmMid = mid; IOT.toast('再点一次清空键，确认清空 #' + mid + ' 楼批注'); setTimeout(function () { clearConfirmMid = null; }, 3000); return; }
        clearConfirmMid = null; pushFloorUndo(mid); clearFloor(mid); IOT.toast('已清空 #' + mid + ' 楼画布');
      } else if (act === 'exit') {
        exitFloorMode();
      }
    });

    var liveSelInfo = null;
    document.addEventListener('selectionchange', function () {
      if (floorMode && floorTool !== 'mouse') { selBar.style.display = 'none'; return; }
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || sel.toString().trim().length < 1) { selBar.style.display = 'none'; return; }
      var anc = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
      var mes = anc && anc.closest ? anc.closest('#chat .mes') : null;
      var host = mes && mes.querySelector('.mes_text');
      if (!host) { selBar.style.display = 'none'; return; }
      var rng = sel.getRangeAt(0), bRect = rng.getBoundingClientRect();
      if (!bRect.width && !bRect.height) return;
      liveSelInfo = { range: rng.cloneRange(), text: sel.toString().trim(), mes: mes, host: host, mid: mes.getAttribute('mesid') };
      selBar.style.left = IOT.clamp(bRect.left + bRect.width / 2 - 86, 8, window.innerWidth - 184) + 'px';
      selBar.style.top = Math.max(44, bRect.top - 36) + 'px';
      selBar.style.display = 'flex';
    });

    selBar.querySelector('#iot-sel-tape').addEventListener('click', function (e) {
      e.stopPropagation();
      if (!liveSelInfo) return;
      var hr = liveSelInfo.host.getBoundingClientRect(), clientRects = liveSelInfo.range.getClientRects(), lineRects = [];
      for (var i = 0; i < clientRects.length; i++) {
        var rc = clientRects[i];
        if (rc.width < 3 || rc.height < 4) continue;
        lineRects.push({ x: Number(IOT.clamp((rc.left - hr.left - 1) / hr.width, 0, 0.99).toFixed(4)), y: Number(IOT.clamp((rc.top - hr.top) / hr.height, 0, 0.99).toFixed(4)), w: Number(IOT.clamp((rc.width + 2) / hr.width, 0.01, 1).toFixed(4)), h: Number(IOT.clamp(rc.height / hr.height, 0.01, 1).toFixed(4)) });
      }
      if (lineRects.length) {
        pushFloorUndo(liveSelInfo.mid);
        var fd = ensureFloorData(liveSelInfo.mid);
        if (!fd.baseWidth) fd.baseWidth = Math.round(hr.width);
        fd.tapes.push({ id: 'wt_' + Date.now(), style: (IOT.settings && IOT.settings.maskStyle) || 'dots', color: penColor, peek: false, rects: lineRects });
        redrawFloorDOM(liveSelInfo.mid); saveFloorMetaSoon();
      }
      selBar.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();
    });

    selBar.querySelector('#iot-sel-clip').addEventListener('click', async function (e) {
      e.stopPropagation();
      if (!liveSelInfo) return;
      var items = IOT.data.getVault();
      var spk = (liveSelInfo.mes.querySelector('.name_text') || {}).textContent || IOT.getCharName();
      items.unshift({ id: 'qt_' + Date.now(), type: 'quote', title: spk.trim() + ' · 佳句摘录', charName: IOT.getCharName(), speaker: spk.trim(), chatId: IOT.getChatId() || '', mesId: String(liveSelInfo.mid || '0'), text: liveSelInfo.text, collection: '默认合集', tags: ['摘录'], createdAt: Date.now() });
      await IOT.data.saveVaultAsync(items);
      selBar.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();
      IOT.toast('佳句已收入藏笺馆');
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#iot-pro-brush-box') && !e.target.closest('#iot-fb-pen') && !e.target.closest('[data-open-brushbox]')) {
        var bb = document.getElementById('iot-pro-brush-box'); if (bb) bb.classList.remove('is-open');
      }
      if (!e.target.closest('#iot-color-wheel-pop') && !e.target.closest('#iot-fb-color') && !e.target.closest('[data-open-cwheel]')) {
        var cw = document.getElementById('iot-color-wheel-pop'); if (cw) cw.classList.remove('is-open');
      }
      if (!e.target.closest('#iot-floor-tool-pop') && !e.target.closest('#iot-floor-bar') && !e.target.closest('#iot-portal-dd-menu')) {
        toolPop.classList.remove('is-open');
      }
      var tpEl = e.target.closest('.iot-washi-tape');
      if (tpEl && (!floorMode || floorTool === 'mouse')) {
        e.stopPropagation();
        var tid = tpEl.getAttribute('data-tid'), mes = tpEl.closest('.mes'), mid = mes && mes.getAttribute('mesid');
        if (mid && floorStore[mid]) {
          var found = floorStore[mid].tapes.find(function (t) { return t.id === tid; });
          if (found) {
            found.peek = !found.peek;
            Array.prototype.forEach.call(mes.querySelectorAll('[data-tid="' + tid + '"]'), function (n) { n.classList.toggle('is-peek', found.peek); });
            saveFloorMetaSoon();
          }
        }
      }
    });
  }

  function enterFloorMode() {
    floorMode = true; if (floorTool === 'mouse') floorTool = 'pen';
    IOT.setFocusShield('floor', true);
    applyFloorBarPos();
    var fab = document.getElementById('iot-fab'); if (fab) fab.style.display = 'none';
    var bar = document.getElementById('iot-floor-bar'); if (bar) bar.style.display = 'flex';
    syncFloorToolbarUI();
    Array.prototype.forEach.call(document.querySelectorAll('#chat .mes'), mountFloorLayers);
  }

  function exitFloorMode() {
    floorMode = false;
    IOT.setFocusShield('floor', false);
    document.body.classList.remove('iot-draw-lock');
    var bar = document.getElementById('iot-floor-bar'); if (bar) bar.style.display = 'none';
    ['iot-pro-brush-box', 'iot-color-wheel-pop', 'iot-floor-tool-pop'].forEach(function (id) { var el = document.getElementById(id); if (el) el.classList.remove('is-open'); });
    IOT.renderFabVisual();
    Array.prototype.forEach.call(document.querySelectorAll('#chat .iot-floor-canvas'), function (c) { c.classList.remove('is-active'); });
  }

  function clearFloor(mid) {
    floorStore[String(mid)] = { baseWidth: 0, strokes: [], tapes: [], notes: [] };
    redrawFloorDOM(mid); saveFloorMetaSoon();
  }

  function init() {
    mountFloorBarAndSelectionBar();
    loadFloorMeta();
    getUsedFloors().forEach(redrawFloorDOM);
    var chatEl = document.getElementById('chat');
    if (chatEl) {
      ['touchstart', 'touchmove', 'touchend'].forEach(function (n) {
        chatEl.addEventListener(n, function (ev) { if (floorMode && floorTool !== 'mouse') ev.stopPropagation(); }, { passive: true });
      });
      var healIv = null;
      (new MutationObserver(function () {
        clearTimeout(healIv);
        healIv = setTimeout(function () {
          getUsedFloors().forEach(function (m) {
            var host = document.querySelector('#chat .mes[mesid="' + m + '"] .mes_text');
            if (host && !host.querySelector('.iot-floor-canvas')) redrawFloorDOM(m);
          });
          if (floorMode) Array.prototype.forEach.call(document.querySelectorAll('#chat .mes'), mountFloorLayers);
        }, 140);
      })).observe(chatEl, { childList: true, subtree: true });
    }
    try {
      var ctx = IOT.getCtx(), evSrc = (ctx && ctx.eventSource) || window.eventSource, evTypes = (ctx && ctx.event_types) || window.event_types;
      var evt = evTypes && (evTypes.CHAT_CHANGED || evTypes.CHATLOADED);
      if (evSrc && evt) evSrc.on(evt, function () { if (floorMode) exitFloorMode(); loadFloorMeta(); setTimeout(function () { getUsedFloors().forEach(redrawFloorDOM); }, 200); });
    } catch (_) {}
  }

  IOT.brush = {
    init: init,
    BRUSHES: BRUSHES,
    hiCfg: hiCfg,
    shapeCfg: shapeCfg,
    getActiveBrush: getActiveBrush,
    getPenColor: function () { return penColor; },
    setPenColor: function (hx) { penColor = hx; },
    syncCanvasDimensions: syncCanvasDimensions,
    renderStroke: renderStroke,
    renderOverlayElementsInto: renderOverlayElementsInto,
    bindPaintSurface: bindPaintSurface,
    openBrushBox: openBrushBox,
    openColorWheel: openColorWheel,
    enterFloorMode: enterFloorMode,
    exitFloorMode: exitFloorMode,
    applyFloorBarPos: applyFloorBarPos,
    exportFloorToPngByMid: exportFloorToPngByMid,
    getFloorData: function (mid) { return hasFloorData(mid) ? JSON.parse(JSON.stringify(floorStore[String(mid)])) : null; },
    getUsedFloors: getUsedFloors,
    clearFloor: clearFloor
  };

})();
