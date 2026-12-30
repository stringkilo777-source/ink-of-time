(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var MAX_FLOORS = 10;
  var MAX_UNDO = 15;
  var MAX_CANVAS_H = 4096;

  /* 1. 精调 6 款高品质手账写字笔刷（直接进画布浮动笔盒，告别繁琐后台表单） */
  var BRUSHES = [
    { id: 'fountain',  name: '秀丽钢笔', kind: 'ribbon',   size: 4.0, flow: 1.00, opacity: 1.00, streamline: 0.48, grain: 0.00, taper: true },
    { id: 'charcoal',  name: '碳笔飞白', kind: 'charcoal', size: 6.8, flow: 0.84, opacity: 0.98, streamline: 0.44, grain: 0.82, taper: true },
    { id: 'water',     name: '水彩墨韵', kind: 'water',    size: 11.0, flow: 0.72, opacity: 0.78, streamline: 0.50, grain: 0.30, taper: true },
    { id: 'bristle',   name: '顺势枯毫', kind: 'bristle',  size: 9.5, flow: 0.86, opacity: 0.95, streamline: 0.42, grain: 0.76, taper: true },
    { id: 'pastel',    name: '粉蜡柔砂', kind: 'pastel',   size: 10.5, flow: 0.78, opacity: 0.94, streamline: 0.36, grain: 0.88, taper: false },
    { id: 'highlight', name: '护眼荧光', kind: 'marker',   size: 18.0, flow: 1.00, opacity: 0.34, streamline: 0.30, grain: 0.00, taper: false }
  ];

  /* 2. 预生成 256×256 无缝全局固定纸纹凹凸高度图（锁死画布坐标，不随笔尖乱转） */
  var PAPER_SZ = 256;
  var paperHeightMap = (function () {
    var grid = new Float32Array(64 * 64);
    var s = 20260520;
    for (var i = 0; i < grid.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      grid[i] = s / 4294967296;
    }
    function sampleBi(gx, gy, period) {
      var x0 = Math.floor(gx) % period, y0 = Math.floor(gy) % period;
      if (x0 < 0) x0 += period; if (y0 < 0) y0 += period;
      var x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
      var fx = gx - Math.floor(gx), fy = gy - Math.floor(gy);
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      var a = grid[(y0 % 64) * 64 + (x0 % 64)], b = grid[(y0 % 64) * 64 + (x1 % 64)];
      var c = grid[(y1 % 64) * 64 + (x0 % 64)], d = grid[(y1 % 64) * 64 + (x1 % 64)];
      return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
    }
    var map = new Float32Array(PAPER_SZ * PAPER_SZ);
    for (var y = 0; y < PAPER_SZ; y++) {
      for (var x = 0; x < PAPER_SZ; x++) {
        var coarse = sampleBi(x / 5.333, y / 5.333, 48);
        var medium = sampleBi(x / 2.666 + 11.3, y / 2.666 + 7.1, 48);
        var fine = sampleBi(x / 1.333 + 23.7, y / 1.333 + 19.4, 64);
        var fiber = Math.sin((x * 0.6 + y * 0.35) * 0.5) * 0.06;
        map[y * PAPER_SZ + x] = IOT.clamp(coarse * 0.38 + medium * 0.38 + fine * 0.24 + fiber, 0, 1);
      }
    }
    return map;
  })();

  var softTipCache = {};
  function getSoftRadialTip(color, hardness) {
    var key = color + '_' + hardness;
    if (softTipCache[key]) return softTipCache[key];
    var c = document.createElement('canvas');
    c.width = 48; c.height = 48;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(24, 24, 24 * hardness, 24, 24, 23);
    g.addColorStop(0, color);
    g.addColorStop(0.65, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(24, 24, 23, 0, Math.PI * 2); ctx.fill();
    softTipCache[key] = c;
    return c;
  }

  var offBuf = null;
  function getOffscreen(w, h) {
    if (!offBuf) offBuf = document.createElement('canvas');
    if (offBuf.width !== w || offBuf.height !== h) { offBuf.width = w; offBuf.height = h; }
    else offBuf.getContext('2d').clearRect(0, 0, w, h);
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
      var segs = Math.max(2, Math.min(10, Math.ceil(Math.hypot(p2.x - p0.x, p2.y - p0.y) / 2.6)));
      for (var s = 1; s <= segs; s++) {
        var t = s / segs, inv = 1 - t;
        out.push({
          x: inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
          y: inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
          w: inv * p0.w + t * p2.w
        });
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /* 3. 核心笔画渲染引擎（连续丝带钢笔 / 2.5%超密固定纸纹咬合 / 水彩1px毛细湿边） */
  function renderStroke(ctx, w, h, stroke) {
    if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) return;
    var pts = stroke.points.map(function (p) { return { x: p.x * w, y: p.y * h, w: p.w || 1 }; });
    var isEraser = stroke.tool === 'eraser' || stroke.kind === 'eraser';
    var kind = isEraser ? 'eraser' : (stroke.kind || 'charcoal');
    var baseSize = typeof stroke.normSize === 'number' ? Math.max(1.2, stroke.normSize * w) : (stroke.size || 5);
    var col = stroke.color || '#c89693';
    var opacity = isEraser ? 1 : (typeof stroke.opacity === 'number' ? stroke.opacity : 0.96);

    if (isEraser) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = baseSize;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (var e = 1; e < pts.length; e++) ctx.lineTo(pts[e].x, pts[e].y);
      if (pts.length === 1) ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      ctx.stroke();
      ctx.restore();
      return;
    }

    var buf = getOffscreen(w, h);
    var bCtx = buf.getContext('2d');
    var dense = densifyCurve(pts);

    /* A. 护眼荧光笔：平头直滑单路径，水平自动微拉直 */
    if (kind === 'marker') {
      bCtx.lineCap = 'butt'; bCtx.lineJoin = 'round';
      bCtx.strokeStyle = col; bCtx.lineWidth = baseSize;
      bCtx.beginPath(); bCtx.moveTo(dense[0].x, dense[0].y);
      for (var m = 1; m < dense.length; m++) bCtx.lineTo(dense[m].x, dense[m].y);
      if (dense.length === 1) bCtx.lineTo(dense[0].x + 2, dense[0].y);
      bCtx.stroke();
      ctx.save(); ctx.globalAlpha = opacity; ctx.drawImage(buf, 0, 0); ctx.restore();
      return;
    }

    var totalLen = 0, cum = [0];
    for (var i = 1; i < dense.length; i++) {
      totalLen += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
      cum.push(totalLen);
    }
    var useTaper = stroke.taper !== false;
    var headT = useTaper ? Math.min(baseSize * 2.4, totalLen * 0.24) : 0;
    var tailT = useTaper ? Math.min(baseSize * 4.6, totalLen * 0.40) : 0;

    /* B. 连续包络多边形丝带钢笔（Ribbon Mesh，零圆章锯齿，保留汉字顿角尖锋） */
    if (kind === 'ribbon') {
      bCtx.fillStyle = col;
      if (dense.length === 1) {
        bCtx.beginPath(); bCtx.arc(dense[0].x, dense[0].y, baseSize * 0.45, 0, Math.PI * 2); bCtx.fill();
      } else {
        var left = [], right = [];
        for (var k = 0; k < dense.length; k++) {
          var prv = dense[Math.max(0, k - 1)], nxt = dense[Math.min(dense.length - 1, k + 1)];
          var tx = nxt.x - prv.x, ty = nxt.y - prv.y, tl = Math.hypot(tx, ty) || 1;
          var nx = -ty / tl, ny = tx / tl, wf = dense[k].w;
          if (headT > 0 && cum[k] < headT) wf *= 0.2 + 0.8 * (cum[k] / headT);
          if (tailT > 0 && (totalLen - cum[k]) < tailT) wf *= 0.08 + 0.92 * Math.pow((totalLen - cum[k]) / tailT, 0.82);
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
      ctx.save(); ctx.globalAlpha = opacity; ctx.drawImage(buf, 0, 0); ctx.restore();
      return;
    }

    /* C. 2.5% 超密步进连续柔场累积 + 全局固定纸纹高度图裁切 / 水彩 1px 毛细湿边 */
    var minX = w, minY = h, maxX = 0, maxY = 0;
    var tip = getSoftRadialTip(col, kind === 'water' ? 0.35 : 0.12);
    var stepRatio = 0.026;
    var flow = stroke.flow || 0.8;

    function stampAt(x, y, diam, alphaMul, tangent) {
      var half = diam / 2;
      if (x - half < minX) minX = x - half;
      if (y - half < minY) minY = y - half;
      if (x + half > maxX) maxX = x + half;
      if (y + half > maxY) maxY = y + half;

      if (kind === 'bristle') {
        var nx = -Math.sin(tangent), ny = Math.cos(tangent);
        var offsets = [-0.36, -0.15, 0.06, 0.24, 0.40];
        var weights = [0.22, 0.34, 0.38, 0.28, 0.18];
        for (var b = 0; b < 5; b++) {
          var hd = diam * weights[b];
          var ox = x + nx * diam * offsets[b], oy = y + ny * diam * offsets[b];
          bCtx.globalAlpha = IOT.clamp(flow * 0.22 * alphaMul * (b === 2 ? 1.25 : 0.85), 0.01, 1);
          bCtx.drawImage(tip, ox - hd, oy - hd, hd * 2, hd * 2);
        }
      } else {
        bCtx.globalAlpha = IOT.clamp(flow * 0.18 * alphaMul, 0.01, 1);
        bCtx.drawImage(tip, x - half, y - half, diam, diam);
      }
    }

    if (dense.length === 1) {
      stampAt(dense[0].x, dense[0].y, Math.max(2, baseSize), 2.5, 0);
    } else {
      var rem = 0;
      for (var s = 1; s < dense.length; s++) {
        var pA = dense[s - 1], pB = dense[s];
        var dx = pB.x - pA.x, dy = pB.y - pA.y, segL = Math.hypot(dx, dy);
        if (segL < 0.001) continue;
        var ang = Math.atan2(dy, dx), d = rem;
        while (d <= segL) {
          var f = d / segL, px = pA.x + dx * f, py = pA.y + dy * f;
          var wf2 = pA.w + (pB.w - pA.w) * f, arc = cum[s - 1] + d;
          var breath = 1;
          if (headT > 0 && arc < headT) { var hr = arc / headT; wf2 *= 0.28 + 0.72 * hr; breath *= 0.35 + 0.65 * hr; }
          if (tailT > 0 && (totalLen - arc) < tailT) { var tr = (totalLen - arc) / tailT; wf2 *= 0.15 + 0.85 * tr; breath *= Math.pow(tr, 0.75); }
          var dm = Math.max(1.4, baseSize * wf2);
          stampAt(px, py, dm, breath, ang);
          d += Math.max(0.45, dm * stepRatio);
        }
        rem = d - segL;
      }
    }

    var bx = Math.max(0, Math.floor(minX - 3)), by = Math.max(0, Math.floor(minY - 3));
    var bw = Math.min(w - bx, Math.ceil(maxX - bx + 6)), bh = Math.min(h - by, Math.ceil(maxY - by + 6));
    if (bw > 1 && bh > 1) {
      var imgData = bCtx.getImageData(bx, by, bw, bh), dat = imgData.data;
      var rgb = parseHexRgb(col);
      var grainStrength = typeof stroke.grain === 'number' ? stroke.grain : (kind === 'pastel' ? 0.88 : 0.80);

      for (var yy = 0; yy < bh; yy++) {
        var gy = ((by + yy) & 255) * PAPER_SZ;
        for (var xx = 0; xx < bw; xx++) {
          var idx = (yy * bw + xx) * 4;
          var a = dat[idx + 3] / 255;
          if (a < 0.012) { dat[idx + 3] = 0; continue; }
          var paperH = paperHeightMap[gy + ((bx + xx) & 255)];

          if (kind === 'water') {
            /* 水彩整笔无痕匀染 + 最外轮廓 1px 同色微深毛细水痕边（彻底消灭蚯蚓体节） */
            var coreWash = Math.min(0.76, a * 1.15) * (0.86 + paperH * 0.14);
            var isWetRim = a >= 0.11 && a <= 0.44;
            if (isWetRim) {
              var rimBoost = 1 - Math.abs(a - 0.26) / 0.19;
              dat[idx] = Math.max(0, Math.round(rgb[0] * (1 - rimBoost * 0.22)));
              dat[idx + 1] = Math.max(0, Math.round(rgb[1] * (1 - rimBoost * 0.22)));
              dat[idx + 2] = Math.max(0, Math.round(rgb[2] * (1 - rimBoost * 0.22)));
              dat[idx + 3] = Math.round(IOT.clamp(coreWash + rimBoost * 0.34, 0, 0.96) * 255);
            } else {
              dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
              dat[idx + 3] = Math.round(coreWash * 255);
            }
          } else {
            /* 碳笔 / 粉蜡 / 枯笔：全局固定纸纹高度阈值对比裁切 */
            var coreProtect = kind === 'pastel' ? 0.28 : 0.56;
            var bite = grainStrength * (1 - paperH) * (1 - coreProtect * Math.min(1, a * 1.25));
            var outA = IOT.clamp((a - bite) * (kind === 'pastel' ? 2.1 : 2.6), 0, 1);
            dat[idx] = rgb[0]; dat[idx + 1] = rgb[1]; dat[idx + 2] = rgb[2];
            dat[idx + 3] = Math.round(outA * 255);
          }
        }
      }
      bCtx.putImageData(imgData, bx, by);
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(buf, 0, 0);
    ctx.restore();
  }

  /* 4. 《画世界Pro》同款纯黑净底白墨波形浮动笔盒 + 内嵌 Canvas HSL 色环（零原生弹窗控件） */
  var activeBrushId = (IOT.settings && IOT.settings.activeBrushId) || 'charcoal';
  var penColor = (IOT.settings && IOT.settings.penColor) || '#c89693';

  function getActiveBrush() {
    return BRUSHES.find(function (b) { return b.id === activeBrushId; }) || BRUSHES[1];
  }

  function drawWhiteWaveformPreview(cv, brush) {
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var w = Math.round((cv.clientWidth || 236) * dpr), h = Math.round((cv.clientHeight || 34) * dpr);
    cv.width = w; cv.height = h;
    var pts = [];
    for (var i = 0; i <= 32; i++) {
      var t = i / 32;
      pts.push({ x: 0.07 + t * 0.86, y: 0.54 + Math.sin(t * Math.PI * 2) * 0.20, w: 0.20 + Math.sin(t * Math.PI) * 0.95 });
    }
    renderStroke(cv.getContext('2d'), w, h, {
      kind: brush.kind, color: '#f4f4f6',
      size: Math.min(h * 0.44, brush.size * dpr * 1.15),
      flow: brush.flow, opacity: brush.kind === 'marker' ? 0.55 : 0.96,
      grain: brush.grain, taper: brush.taper, points: pts
    });
  }

  function openBrushBox(anchorEl, onChange) {
    var box = document.getElementById('iot-pro-brush-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'iot-pro-brush-box';
      box.className = 'iot-pro-brush-box';
      document.getElementById('iot-root').appendChild(box);
    }
    if (box.classList.contains('is-open')) { box.classList.remove('is-open'); return; }

    var cur = getActiveBrush();
    box.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:2px 4px;">' +
        '<span style="font-size:11.5px;font-weight:600;color:#e4e4e7;">笔刷库 · ' + IOT.esc(cur.name) + '</span>' +
        '<span id="iot-bb-sz-lbl" style="font-size:11px;color:var(--iot-accent);">' + cur.size + ' px</span>' +
      '</div>' +
      '<div style="padding:2px 4px 6px;display:flex;align-items:center;gap:8px;border-bottom:1px solid rgba(255,255,255,0.08);">' +
        '<span style="font-size:11px;color:#a1a1aa;">字号</span>' +
        '<input type="range" class="iot-slim-range" id="iot-bb-size" style="flex:1;" min="1.5" max="28" step="0.5" value="' + cur.size + '"/>' +
      '</div>' +
      BRUSHES.map(function (b) {
        return '<div class="iot-pro-brush-card' + (b.id === cur.id ? ' is-on' : '') + '" data-bid="' + b.id + '">' +
          '<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#d4d4d8;margin-bottom:2px;">' +
            '<span>' + IOT.esc(b.name) + '</span><span style="color:#71717a;">' + b.size + '</span>' +
          '</div>' +
          '<canvas data-bwave="' + b.id + '" style="width:100%;height:34px;display:block;"></canvas>' +
        '</div>';
      }).join('');

    box.classList.add('is-open');
    var r = anchorEl ? anchorEl.getBoundingClientRect() : { left: 56, top: 180, bottom: 210 };
    var left = IOT.clamp(r.right + 8 > window.innerWidth - 276 ? r.left : r.right + 8, 8, window.innerWidth - 276);
    var top = IOT.clamp(r.top - 60, 44, window.innerHeight - (box.offsetHeight || 340) - 54);
    box.style.left = left + 'px';
    box.style.top = top + 'px';

    BRUSHES.forEach(function (b) {
      var cv = box.querySelector('[data-bwave="' + b.id + '"]');
      if (cv) drawWhiteWaveformPreview(cv, b);
    });

    box.querySelector('#iot-bb-size').addEventListener('input', function (e) {
      cur.size = Number(e.target.value);
      box.querySelector('#iot-bb-sz-lbl').textContent = cur.size + ' px';
      var cv = box.querySelector('[data-bwave="' + cur.id + '"]');
      if (cv) drawWhiteWaveformPreview(cv, cur);
      if (onChange) onChange(cur);
    });

    box.onclick = function (e) {
      e.stopPropagation();
      var card = e.target.closest('[data-bid]');
      if (!card) return;
      activeBrushId = card.getAttribute('data-bid');
      if (IOT.settings) { IOT.settings.activeBrushId = activeBrushId; IOT.data.saveSettings(); }
      box.classList.remove('is-open');
      if (onChange) onChange(getActiveBrush());
    };
  }

  function openColorWheel(anchorEl, initHex, onPick) {
    var pop = document.getElementById('iot-color-wheel-pop');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'iot-color-wheel-pop';
      pop.className = 'iot-pro-brush-box';
      pop.style.width = '216px';
      document.getElementById('iot-root').appendChild(pop);
    }
    if (pop.classList.contains('is-open')) { pop.classList.remove('is-open'); return; }

    var presets = ['#c89693', '#ff859d', '#b85228', '#cfa670', '#4cc39a', '#60a5fa', '#b8a4dc', '#f5eef0', '#262422'];
    var hsl = IOT.data.hexToHsl(initHex || penColor);

    pop.innerHTML =
      '<div style="position:relative;width:164px;height:164px;margin:4px auto;touch-action:none;">' +
        '<canvas id="iot-cw-ring" width="164" height="164" style="position:absolute;inset:0;"></canvas>' +
        '<canvas id="iot-cw-sq" width="88" height="88" style="position:absolute;left:38px;top:38px;border-radius:4px;"></canvas>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:5px;justify-content:center;padding-top:4px;">' +
        presets.map(function (hx) {
          return '<button type="button" data-sw="' + hx + '" style="width:18px;height:18px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.5);background:' + hx + ';cursor:pointer;padding:0;"></button>';
        }).join('') +
      '</div>';

    pop.classList.add('is-open');
    var r = anchorEl ? anchorEl.getBoundingClientRect() : { left: 60, top: 200, right: 90 };
    pop.style.left = IOT.clamp(r.right + 8 > window.innerWidth - 224 ? r.left - 180 : r.right + 8, 8, window.innerWidth - 224) + 'px';
    pop.style.top = IOT.clamp(r.top - 80, 44, window.innerHeight - 250) + 'px';

    var ring = pop.querySelector('#iot-cw-ring'), sq = pop.querySelector('#iot-cw-sq');
    var rCtx = ring.getContext('2d');
    for (var a = 0; a < 360; a++) {
      rCtx.beginPath();
      rCtx.arc(82, 82, 79, (a - 0.8) * Math.PI / 180, (a + 1.2) * Math.PI / 180);
      rCtx.arc(82, 82, 60, (a + 1.2) * Math.PI / 180, (a - 0.8) * Math.PI / 180, true);
      rCtx.closePath(); rCtx.fillStyle = 'hsl(' + a + ',100%,50%)'; rCtx.fill();
    }
    function paintSq() {
      var sCtx = sq.getContext('2d');
      sCtx.fillStyle = 'hsl(' + hsl.h + ',100%,50%)'; sCtx.fillRect(0, 0, 88, 88);
      var gw = sCtx.createLinearGradient(0, 0, 88, 0); gw.addColorStop(0, '#fff'); gw.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = gw; sCtx.fillRect(0, 0, 88, 88);
      var gb = sCtx.createLinearGradient(0, 0, 0, 88); gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, '#000');
      sCtx.fillStyle = gb; sCtx.fillRect(0, 0, 88, 88);
    }
    paintSq();

    var mode = null;
    function updateFromEv(ev) {
      var rr = ring.getBoundingClientRect();
      if (mode === 'ring') {
        hsl.h = (Math.atan2(ev.clientY - rr.top - 82, ev.clientX - rr.left - 82) * 180 / Math.PI + 360) % 360;
        paintSq();
      } else if (mode === 'sq') {
        var sr = sq.getBoundingClientRect();
        var sx = IOT.clamp((ev.clientX - sr.left) / sr.width, 0, 1);
        var sy = IOT.clamp((ev.clientY - sr.top) / sr.height, 0, 1);
        hsl.s = Math.round(sx * 100);
        hsl.l = Math.round((1 - sy) * (100 - sx * 50));
      }
      var hex = IOT.data.hslToHex(hsl.h, hsl.s, hsl.l);
      penColor = hex;
      if (IOT.settings) { IOT.settings.penColor = hex; IOT.data.saveSettings(); }
      if (onPick) onPick(hex);
    }
    ring.parentNode.addEventListener('pointerdown', function (e) {
      var rr = ring.getBoundingClientRect();
      var d = Math.hypot(e.clientX - rr.left - 82, e.clientY - rr.top - 82);
      mode = (d >= 56 && d <= 83) ? 'ring' : 'sq';
      e.preventDefault(); e.stopPropagation();
      try { ring.parentNode.setPointerCapture(e.pointerId); } catch (_) {}
      updateFromEv(e);
    });
    ring.parentNode.addEventListener('pointermove', function (e) { if (mode) { e.preventDefault(); updateFromEv(e); } });
    ring.parentNode.addEventListener('pointerup', function () { mode = null; });

    pop.onclick = function (e) {
      e.stopPropagation();
      var sw = e.target.closest('[data-sw]');
      if (!sw) return;
      penColor = sw.getAttribute('data-sw');
      if (IOT.settings) { IOT.settings.penColor = penColor; IOT.data.saveSettings(); }
      if (onPick) onPick(penColor);
      pop.classList.remove('is-open');
    };
  }

  /* 5. 通用画布表面绑定器（同时驱动原楼层批注画布与第 4 轮手账创作台多图层画布！） */
  function bindPaintSurface(canvas, opts) {
    var gesture = null, draft = null;

    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (evName) {
      canvas.addEventListener(evName, function (ev) {
        if (opts.isEnabled && !opts.isEnabled()) return;
        ev.stopPropagation();
        if (ev.cancelable) ev.preventDefault();
      }, { passive: false });
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (opts.isEnabled && !opts.isEnabled()) return;
      if (gesture || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var allow = opts.onBeforeStart ? opts.onBeforeStart(e) : true;
      if (allow === false) return;

      e.preventDefault(); e.stopPropagation();
      var rect = canvas.getBoundingClientRect();
      var toolMode = opts.getTool ? opts.getTool() : 'pen';
      var b = getActiveBrush();
      var nx = IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

      draft = document.createElement('canvas');
      draft.className = canvas.className;
      draft.width = canvas.width; draft.height = canvas.height;
      draft.style.pointerEvents = 'none';
      draft.style.zIndex = String((parseInt(canvas.style.zIndex, 10) || 10) + 1);
      if (toolMode !== 'eraser' && canvas.parentNode) canvas.parentNode.appendChild(draft);

      var rawSz = toolMode === 'eraser' ? 18 : b.size;
      gesture = {
        pid: e.pointerId, tool: toolMode,
        lx: nx * canvas.width, ly: ny * canvas.height, lt: performance.now(), lw: 0.94,
        rope: toolMode === 'eraser' ? 0.15 : b.streamline,
        stroke: {
          tool: toolMode,
          kind: toolMode === 'eraser' ? 'eraser' : b.kind,
          color: opts.getColor ? opts.getColor() : penColor,
          normSize: Number((rawSz / Math.max(200, rect.width)).toFixed(5)),
          flow: b.flow, opacity: b.opacity, grain: b.grain, taper: b.taper,
          points: [{ x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)), w: 0.94 }]
        }
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!gesture || gesture.pid !== e.pointerId) return;
      e.preventDefault(); e.stopPropagation();
      var rect = canvas.getBoundingClientRect();
      var cx = IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1) * canvas.width;
      var cy = IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1) * canvas.height;

      if (gesture.stroke.kind === 'marker' && Math.abs(cy - gesture.ly) < 14) cy = gesture.ly;
      var sx = gesture.lx + (cx - gesture.lx) * (1 - gesture.rope);
      var sy = gesture.ly + (cy - gesture.ly) * (1 - gesture.rope);
      var dist = Math.hypot(sx - gesture.lx, sy - gesture.ly);
      if (dist < 0.7) return;

      var now = performance.now(), spd = dist / Math.max(4, now - gesture.lt);
      var tw = IOT.clamp(1.24 - spd * 0.28, 0.30, 1.24);
      if (e.pointerType === 'pen' && e.pressure > 0) tw = IOT.clamp(0.24 + e.pressure * 1.08, 0.24, 1.32);
      var sw = gesture.lw * 0.62 + tw * 0.38;
      gesture.lx = sx; gesture.ly = sy; gesture.lt = now; gesture.lw = sw;
      gesture.stroke.points.push({ x: Number((sx / canvas.width).toFixed(4)), y: Number((sy / canvas.height).toFixed(4)), w: Number(sw.toFixed(3)) });

      if (gesture.tool === 'eraser') {
        renderStroke(canvas.getContext('2d'), canvas.width, canvas.height, {
          tool: 'eraser', normSize: gesture.stroke.normSize,
          points: gesture.stroke.points.slice(-2)
        });
      } else if (draft) {
        var dCtx = draft.getContext('2d');
        dCtx.clearRect(0, 0, draft.width, draft.height);
        renderStroke(dCtx, draft.width, draft.height, gesture.stroke);
      }
    });

    function endStroke(e) {
      if (!gesture || gesture.pid !== e.pointerId) return;
      var finished = gesture.stroke;
      gesture = null;
      if (draft && draft.parentNode) draft.parentNode.removeChild(draft);
      draft = null;
      if (opts.onCommitStroke) opts.onCommitStroke(finished, canvas.getBoundingClientRect().width);
    }
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', function () {
      gesture = null;
      if (draft && draft.parentNode) draft.parentNode.removeChild(draft);
      draft = null;
    });
  }

  /* 6. 聊天原楼层轻量矢量批注与 Range.getClientRects() 划词逐行自动和纸遮罩 */
  var floorMode = false, floorTool = 'pen';
  var floorStore = {}, undoMap = {}, redoMap = {}, lastMid = null, saveTimer = null;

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
      Object.keys(floorStore).forEach(function (k) {
        var f = floorStore[k];
        if (f && ((f.strokes && f.strokes.length) || (f.tapes && f.tapes.length))) clean[k] = f;
      });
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
    }, 450);
  }

  function ensureFloorData(mid) {
    var k = String(mid);
    if (!floorStore[k]) floorStore[k] = { baseWidth: 0, strokes: [], tapes: [] };
    if (!Array.isArray(floorStore[k].strokes)) floorStore[k].strokes = [];
    if (!Array.isArray(floorStore[k].tapes)) floorStore[k].tapes = [];
    return floorStore[k];
  }

  function getUsedFloors() {
    return Object.keys(floorStore).filter(function (k) {
      var f = floorStore[k];
      return f && ((f.strokes && f.strokes.length) || (f.tapes && f.tapes.length));
    });
  }

  function redrawFloorDOM(mid) {
    var mes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    var host = mes && mes.querySelector('.mes_text');
    if (!host) return;
    var data = floorStore[String(mid)];
    var cv = host.querySelector('.iot-floor-canvas');
    var wl = host.querySelector('.iot-washi-layer');
    if (!data || (!data.strokes.length && !data.tapes.length)) {
      if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      if (wl) wl.innerHTML = '';
      return;
    }
    mountFloorLayers(mes);
    cv = host.querySelector('.iot-floor-canvas');
    wl = host.querySelector('.iot-washi-layer');
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var cw = Math.max(20, host.clientWidth), ch = Math.max(20, host.clientHeight);
    if (ch * dpr > MAX_CANVAS_H) dpr = MAX_CANVAS_H / ch;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    var c2d = cv.getContext('2d');
    c2d.clearRect(0, 0, cv.width, cv.height);
    data.strokes.forEach(function (st) { renderStroke(c2d, cv.width, cv.height, st); });

    wl.innerHTML = '';
    data.tapes.forEach(function (tp) {
      (tp.rects || [tp]).forEach(function (rc) {
        var el = document.createElement('div');
        el.className = 'iot-washi-tape' + (tp.peek ? ' is-peek' : '');
        el.setAttribute('data-tid', tp.id);
        if (tp.color) el.style.setProperty('--iot-custom-washi', IOT.data.hexToRgbaStr(tp.color, 0.90));
        el.style.left = (rc.x * 100).toFixed(2) + '%';
        el.style.top = (rc.y * 100).toFixed(2) + '%';
        el.style.width = (rc.w * 100).toFixed(2) + '%';
        el.style.height = (rc.h * 100).toFixed(2) + '%';
        wl.appendChild(el);
      });
    });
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
      bindPaintSurface(cv, {
        isEnabled: function () { return floorMode && floorTool !== 'mouse'; },
        getTool: function () { return floorTool; },
        getColor: function () { return penColor; },
        onBeforeStart: function () {
          if (!ensureFloorData(mid).strokes.length && getUsedFloors().indexOf(String(mid)) < 0 && getUsedFloors().length >= MAX_FLOORS) {
            IOT.toast('原楼层驻留已满 ' + MAX_FLOORS + ' 层，请先收藏入馆再清理旧层');
            return false;
          }
          var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
          var tw = Math.round(host.clientWidth * dpr), th = Math.min(MAX_CANVAS_H, Math.round(host.clientHeight * dpr));
          if (cv.width !== tw || cv.height !== th) redrawFloorDOM(mid);
          lastMid = String(mid);
          return true;
        },
        onCommitStroke: function (st, liveWidth) {
          var fd = ensureFloorData(mid);
          if (!undoMap[mid]) undoMap[mid] = [];
          undoMap[mid].push(JSON.parse(JSON.stringify(fd)));
          if (undoMap[mid].length > MAX_UNDO) undoMap[mid].shift();
          redoMap[mid] = [];
          if (!fd.baseWidth) fd.baseWidth = Math.round(liveWidth || host.clientWidth || 360);
          fd.strokes.push(st);
          redrawFloorDOM(mid);
          saveFloorMetaSoon();
        }
      });
    }
    if (!host.querySelector('.iot-washi-layer')) {
      var wl = document.createElement('div');
      wl.className = 'iot-washi-layer';
      host.appendChild(wl);
    }
    cv.classList.toggle('is-active', floorMode && floorTool !== 'mouse');
  }

  function mountFloorBarAndSelectionBar() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-floor-bar')) return;

    var bar = document.createElement('div');
    bar.id = 'iot-floor-bar';
    bar.style.cssText = 'position:fixed;left:8px;top:50%;transform:translateY(-50%);display:none;flex-direction:column;gap:4px;padding:6px;background:var(--iot-panel);border:1px solid var(--iot-border-strong);border-radius:10px;box-shadow:var(--iot-shadow);pointer-events:auto;';
    bar.innerHTML =
      '<button type="button" class="iot-ic-btn" data-ft="mouse" title="滚屏/点胶带">' + IOT.svg('cursor', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn is-on" data-ft="pen" id="iot-fb-pen" title="笔刷盒">' + IOT.svg('pen', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-ft="eraser" title="橡皮擦">' + IOT.svg('eraser', 16) + '</button>' +
      '<button type="button" class="iot-ic-btn" id="iot-fb-color" title="墨色环"><span id="iot-fb-dot" style="width:15px;height:15px;border-radius:4px;background:' + penColor + ';border:1.5px solid #fff;"></span></button>' +
      '<button type="button" class="iot-ic-btn" data-fa="undo" title="撤销">' + IOT.svg('undo', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="collect" title="定格收藏本层">' + IOT.svg('bookmark', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="clear" title="清空本层">' + IOT.svg('trash', 15) + '</button>' +
      '<button type="button" class="iot-ic-btn" data-fa="exit" title="退出批注">' + IOT.svg('close', 16) + '</button>';
    root.appendChild(bar);

    var selBar = document.createElement('div');
    selBar.id = 'iot-sel-float';
    selBar.style.cssText = 'position:fixed;display:none;align-items:center;gap:4px;padding:4px 6px;background:var(--iot-panel);border:1px solid var(--iot-border-strong);border-radius:8px;box-shadow:var(--iot-shadow);pointer-events:auto;z-index:2000040;';
    selBar.innerHTML =
      '<button type="button" class="iot-btn" id="iot-sel-tape" style="height:24px;font-size:11.5px;">' + IOT.svg('tape', 13) + '<span>贴和纸遮罩</span></button>' +
      '<button type="button" class="iot-btn is-primary" id="iot-sel-clip" style="height:24px;font-size:11.5px;">' + IOT.svg('bookmark', 13) + '<span>摘录藏笺</span></button>';
    root.appendChild(selBar);

    bar.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-ft]');
      if (tb) {
        var next = tb.getAttribute('data-ft');
        if (next === 'pen' && floorTool === 'pen') { openBrushBox(tb); return; }
        floorTool = next;
        Array.prototype.forEach.call(bar.querySelectorAll('[data-ft]'), function (b) { b.classList.toggle('is-on', b === tb); });
        document.body.classList.toggle('iot-draw-lock', floorMode && floorTool !== 'mouse');
        Array.prototype.forEach.call(document.querySelectorAll('#chat .iot-floor-canvas'), function (c) { c.classList.toggle('is-active', floorMode && floorTool !== 'mouse'); });
        return;
      }
      if (e.target.closest('#iot-fb-color')) {
        openColorWheel(bar.querySelector('#iot-fb-color'), penColor, function (hx) {
          bar.querySelector('#iot-fb-dot').style.background = hx;
        });
        return;
      }
      var ab = e.target.closest('[data-fa]');
      if (!ab) return;
      var act = ab.getAttribute('data-fa');
      var targetMid = lastMid;
      if (!targetMid) {
        var centerEl = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
        var cm = centerEl && centerEl.closest && centerEl.closest('#chat .mes');
        if (cm) targetMid = cm.getAttribute('mesid');
      }
      if (act === 'undo' && targetMid && undoMap[targetMid] && undoMap[targetMid].length) {
        floorStore[targetMid] = undoMap[targetMid].pop();
        redrawFloorDOM(targetMid); saveFloorMetaSoon();
      } else if (act === 'clear' && targetMid) {
        clearFloor(targetMid); IOT.toast('已清空 #' + targetMid + ' 楼批注');
      } else if (act === 'collect' && targetMid && IOT.vault && IOT.vault.openFloorCutter) {
        IOT.vault.openFloorCutter(targetMid);
      } else if (act === 'exit') {
        exitFloorMode();
      }
    });

    /* 划词精准逐行贴合和纸胶带（Range.getClientRects() + 字符偏移锚点） */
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
      var hr = liveSelInfo.host.getBoundingClientRect();
      var clientRects = liveSelInfo.range.getClientRects();
      var lineRects = [];
      for (var i = 0; i < clientRects.length; i++) {
        var rc = clientRects[i];
        if (rc.width < 3 || rc.height < 4) continue;
        lineRects.push({
          x: Number(IOT.clamp((rc.left - hr.left - 1) / hr.width, 0, 0.99).toFixed(4)),
          y: Number(IOT.clamp((rc.top - hr.top) / hr.height, 0, 0.99).toFixed(4)),
          w: Number(IOT.clamp((rc.width + 2) / hr.width, 0.01, 1).toFixed(4)),
          h: Number(IOT.clamp(rc.height / hr.height, 0.01, 1).toFixed(4))
        });
      }
      if (lineRects.length) {
        var fullTxt = liveSelInfo.host.innerText || '';
        var charStart = fullTxt.indexOf(liveSelInfo.text);
        var fd = ensureFloorData(liveSelInfo.mid);
        if (!fd.baseWidth) fd.baseWidth = Math.round(hr.width);
        fd.tapes.push({
          id: 'wt_' + Date.now(), color: penColor, peek: false,
          anchorText: liveSelInfo.text.slice(0, 60), charOffset: charStart,
          rects: lineRects
        });
        redrawFloorDOM(liveSelInfo.mid);
        saveFloorMetaSoon();
        IOT.toast('已贴合和纸记忆胶带（轻点胶带可透字自测）');
      }
      selBar.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();
    });

    selBar.querySelector('#iot-sel-clip').addEventListener('click', async function (e) {
      e.stopPropagation();
      if (!liveSelInfo) return;
      var items = IOT.data.getVault();
      var spk = (liveSelInfo.mes.querySelector('.name_text') || {}).textContent || IOT.getCharName();
      items.unshift({
        id: 'qt_' + Date.now(), type: 'quote',
        title: spk.trim() + ' · 佳句摘录', charName: IOT.getCharName(), speaker: spk.trim(),
        chatId: IOT.getChatId() || '', mesId: String(liveSelInfo.mid || '0'),
        text: liveSelInfo.text, collection: '默认合集', tags: ['摘录'], createdAt: Date.now()
      });
      await IOT.data.saveVaultAsync(items);
      selBar.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();
      IOT.toast('佳句已收入藏笺馆');
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#iot-pro-brush-box') && !e.target.closest('#iot-fb-pen') && !e.target.closest('[data-open-brushbox]')) {
        var bb = document.getElementById('iot-pro-brush-box');
        if (bb) bb.classList.remove('is-open');
      }
      if (!e.target.closest('#iot-color-wheel-pop') && !e.target.closest('#iot-fb-color') && !e.target.closest('[data-open-cwheel]')) {
        var cw = document.getElementById('iot-color-wheel-pop');
        if (cw) cw.classList.remove('is-open');
      }
      var tpEl = e.target.closest('.iot-washi-tape');
      if (tpEl && (!floorMode || floorTool === 'mouse')) {
        e.stopPropagation();
        var tid = tpEl.getAttribute('data-tid');
        var mes = tpEl.closest('.mes');
        var mid = mes && mes.getAttribute('mesid');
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
    floorMode = true; floorTool = 'pen';
    document.body.classList.add('iot-draw-lock');
    var fab = document.getElementById('iot-fab'); if (fab) fab.style.display = 'none';
    var bar = document.getElementById('iot-floor-bar'); if (bar) bar.style.display = 'flex';
    Array.prototype.forEach.call(document.querySelectorAll('#chat .mes'), mountFloorLayers);
  }

  function exitFloorMode() {
    floorMode = false;
    document.body.classList.remove('iot-draw-lock');
    var bar = document.getElementById('iot-floor-bar'); if (bar) bar.style.display = 'none';
    IOT.renderFabVisual();
    Array.prototype.forEach.call(document.querySelectorAll('#chat .iot-floor-canvas'), function (c) { c.classList.remove('is-active'); });
  }

  function clearFloor(mid) {
    delete floorStore[String(mid)];
    redrawFloorDOM(mid);
    saveFloorMetaSoon();
  }

  function init() {
    mountFloorBarAndSelectionBar();
    loadFloorMeta();
    getUsedFloors().forEach(redrawFloorDOM);

    var chatEl = document.getElementById('chat');
    if (chatEl) {
      var chatTouchGuard = function (ev) { if (floorMode && floorTool !== 'mouse') ev.stopPropagation(); };
      ['touchstart', 'touchmove', 'touchend'].forEach(function (n) { chatEl.addEventListener(n, chatTouchGuard, { passive: true }); });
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
      var ctx = IOT.getCtx();
      var evSrc = (ctx && ctx.eventSource) || window.eventSource;
      var evTypes = (ctx && ctx.event_types) || window.event_types;
      var evt = evTypes && (evTypes.CHAT_CHANGED || evTypes.CHATLOADED);
      if (evSrc && evt) evSrc.on(evt, function () { if (floorMode) exitFloorMode(); loadFloorMeta(); setTimeout(function () { getUsedFloors().forEach(redrawFloorDOM); }, 200); });
    } catch (_) {}
  }

  IOT.brush = {
    init: init,
    BRUSHES: BRUSHES,
    getActiveBrush: getActiveBrush,
    getPenColor: function () { return penColor; },
    setPenColor: function (hx) { penColor = hx; },
    renderStroke: renderStroke,
    bindPaintSurface: bindPaintSurface,
    openBrushBox: openBrushBox,
    openColorWheel: openColorWheel,
    enterFloorMode: enterFloorMode,
    exitFloorMode: exitFloorMode,
    getFloorData: function (mid) { return floorStore[String(mid)] ? JSON.parse(JSON.stringify(floorStore[String(mid)])) : null; },
    getUsedFloors: getUsedFloors,
    clearFloor: clearFloor
  };

})();
