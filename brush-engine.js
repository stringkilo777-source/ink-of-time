(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var MAX_UNDO = 15;
  var MAX_CANVAS_PX = 4096;
  var drawing = false;
  var pickFloorMode = false;
  var tool = 'pen'; // mouse | pen | highlighter | text | tape | eraser | shape
  var shapeType = 'line'; // line | wave | rect | ellipse

  var penColor = '#c89693';
  var activeBrush = {
    id: 'charcoal',
    name: '碳笔 · 飞白',
    stampKind: 'charcoal',
    angle: 35,
    size: 6.5,
    opacity: 0.96,
    streamline: 0.45,
    taper: true,
    grainDepth: 0.72,
    spacing: 0.14
  };

  var hiSize = 18;
  var hiOpacity = 0.34;
  var eraserSize = 18;

  var textCfg = {
    fontId: 'zeo_256',
    fontSize: 17,
    bold: false,
    bgChip: false,
    rotate: 0
  };

  var shapeCfg = {
    waveLen: 14,
    waveAmp: 3.4,
    dashed: false
  };

  var MASK_STYLES = [
    { id: 'washi',  name: '波点实心和纸' },
    { id: 'solid',  name: '纯色严密封条' },
    { id: 'mosaic', name: '像素马赛克码' },
    { id: 'stamp',  name: '秘密印章封条' }
  ];

  var hsv = { h: 4, s: 0.26, v: 0.78 };
  var recentColors = [];

  var floorStore = {};
  var undoStacks = {};
  var redoStacks = {};
  var activeMid = null;
  var clearConfirmMid = null;
  var clearConfirmTimer = null;
  var autoSaveTimer = null;

  var gesture = null;
  var draftCanvas = null;
  var offscreenStrokeCanvas = null;
  var stampTipCache = {};
  var resizeObs = null;
  var pickerLayer = null;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function applyBrushConfig(b) {
    if (!b) return;
    activeBrush = Object.assign({}, activeBrush, clone(b));
  }

  function ensureFloor(mid) {
    var key = String(mid);
    if (!floorStore[key]) floorStore[key] = { strokes: [], masks: [], texts: [] };
    if (!Array.isArray(floorStore[key].strokes)) floorStore[key].strokes = [];
    if (!Array.isArray(floorStore[key].masks)) floorStore[key].masks = [];
    if (!Array.isArray(floorStore[key].texts)) floorStore[key].texts = [];
    return floorStore[key];
  }

  function hasFloorContent(mid) {
    var f = floorStore[String(mid)];
    return !!(f && (
      (f.strokes && f.strokes.length) ||
      (f.masks && f.masks.length) ||
      (f.texts && f.texts.length)
    ));
  }

  function countUsedFloors() {
    return Object.keys(floorStore).filter(hasFloorContent).length;
  }

  function pushUndo(mid) {
    var key = String(mid);
    if (!undoStacks[key]) undoStacks[key] = [];
    undoStacks[key].push(clone(ensureFloor(key)));
    if (undoStacks[key].length > MAX_UNDO) undoStacks[key].shift();
    redoStacks[key] = [];
  }

  function scheduleAutoSave() {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(function () {
      saveChatGraffiti(true);
    }, 400);
  }

  /* ---------- 聊天级持久化 ---------- */
  function loadChatGraffiti() {
    floorStore = {};
    undoStacks = {};
    redoStacks = {};
    activeMid = null;

    var loaded = null;
    try {
      var ctx = IOT.getCtx();
      var ext = ctx && ctx.chatMetadata && ctx.chatMetadata.extensions;
      if (ext && ext[IOT.PLUGIN_ID]) loaded = clone(ext[IOT.PLUGIN_ID]);
      else if (ext && ext[IOT.LEGACY_ID]) loaded = clone(ext[IOT.LEGACY_ID]);
    } catch (e) {}

    if (!loaded) {
      try {
        var cid = IOT.getChatId();
        if (cid) {
          var raw = localStorage.getItem('iot_chat_' + cid) || localStorage.getItem('stg_' + cid);
          if (raw) loaded = JSON.parse(raw);
        }
      } catch (e) {}
    }

    if (loaded && typeof loaded === 'object') {
      Object.keys(loaded).forEach(function (mid) {
        var item = loaded[mid];
        if (!item) return;
        floorStore[String(mid)] = {
          strokes: Array.isArray(item.strokes) ? item.strokes : [],
          masks: Array.isArray(item.masks) ? item.masks : [],
          texts: Array.isArray(item.texts) ? item.texts : []
        };
      });
    }
  }

  async function saveChatGraffiti(silent) {
    var clean = {};
    Object.keys(floorStore).forEach(function (mid) {
      if (hasFloorContent(mid)) clean[mid] = clone(floorStore[mid]);
    });

    var count = Object.keys(clean).length;
    if (count > IOT.MAX_FLOORS) {
      if (!silent) IOT.toast('楼层涂鸦已超上限 (' + count + '/' + IOT.MAX_FLOORS + ')，请先收藏进主馆再释放旧层', 3500);
      return false;
    }

    var savedLocal = false;
    var savedChat = false;

    try {
      var cid = IOT.getChatId();
      if (cid) {
        localStorage.setItem('iot_chat_' + cid, JSON.stringify(clean));
        savedLocal = true;
      }
    } catch (e) {}

    try {
      var ctx = IOT.getCtx();
      if (ctx && ctx.chatMetadata) {
        if (!ctx.chatMetadata.extensions) ctx.chatMetadata.extensions = {};
        ctx.chatMetadata.extensions[IOT.PLUGIN_ID] = clone(clean);
      }
      if (ctx && typeof ctx.saveChat === 'function') { await ctx.saveChat(); savedChat = true; }
    } catch (e) {}
    try { if (typeof window.saveChatConditional === 'function') { await window.saveChatConditional(); savedChat = true; } } catch (e) {}
    try { if (typeof window.saveChat === 'function') { await window.saveChat(); savedChat = true; } } catch (e) {}
    try {
      var ctx2 = IOT.getCtx();
      if (ctx2 && typeof ctx2.saveMetadata === 'function') { await ctx2.saveMetadata(); savedChat = true; }
    } catch (e) {}
    try { if (typeof window.saveMetadataDebounced === 'function') window.saveMetadataDebounced(); } catch (e) {}

    if (!silent && (savedChat || savedLocal)) {
      IOT.toast('墨迹已保存 (' + count + '/' + IOT.MAX_FLOORS + ' 层)');
    }
    return true;
  }

  /* =========================================================
     真·《画世界》笔尖印章生成与连续扫掠引擎
     （每枚笔尖独立随机旋转或随切线顺势旋转，彻底根治破洞、硬框线、百叶窗与网格）
     ========================================================= */
  function makeRng(seed) {
    var s = (seed >>> 0) || 202604;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function resolveStampKind(stroke) {
    if (stroke.stampKind) return stroke.stampKind;
    if (stroke.nib === 'flat') return 'flat';
    if (stroke.wetEdge) return 'water';
    if (stroke.grain === 'bark') return 'bristle';
    if (stroke.grain === 'linen') return 'pastel';
    if (stroke.grain === 'plaster') return 'charcoal';
    return 'round';
  }

  /* 生成 64x64 彩色笔尖印章纹理（按种类+颜色+肌理深度缓存，极速复用） */
  function getBrushTipCanvas(kind, color, grainDepth) {
    var col = color || '#c89693';
    var qDepth = Math.round(IOT.clamp(typeof grainDepth === 'number' ? grainDepth : 0.65, 0, 1) * 10);
    var key = kind + '_' + col + '_' + qDepth;
    if (stampTipCache[key]) return stampTipCache[key];

    /* 控制缓存容量防膨胀 */
    var keys = Object.keys(stampTipCache);
    if (keys.length > 64) delete stampTipCache[keys[0]];

    var S = 64;
    var C = S / 2;
    var tip = document.createElement('canvas');
    tip.width = S;
    tip.height = S;
    var ctx = tip.getContext('2d');
    var rnd = makeRng(kind.charCodeAt(0) * 7919 + qDepth * 131);
    var depth = qDepth / 10;

    ctx.fillStyle = col;
    ctx.strokeStyle = col;

    if (kind === 'round') {
      /* 1. 秀丽圆头钢笔：柔滑抗锯齿边缘 */
      var gRound = ctx.createRadialGradient(C, C, S * 0.34, C, C, S * 0.47);
      gRound.addColorStop(0, col);
      gRound.addColorStop(0.82, col);
      gRound.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gRound;
      ctx.beginPath();
      ctx.arc(C, C, S * 0.47, 0, Math.PI * 2);
      ctx.fill();

    } else if (kind === 'flat') {
      /* 2. 斜裁扁平哥特笔尖：长宽比 1 : 0.24 的刀锋椭圆，拐急弯连续扫掠绝不破洞 */
      ctx.save();
      ctx.translate(C, C);
      ctx.beginPath();
      ctx.ellipse(0, 0, S * 0.46, S * 0.115, 0, 0, Math.PI * 2);
      ctx.fill();
      if (depth > 0.05) {
        ctx.globalCompositeOperation = 'destination-out';
        for (var fi = 0; fi < 28; fi++) {
          if (rnd() < depth * 0.6) {
            ctx.globalAlpha = rnd() * 0.55;
            ctx.fillRect((rnd() - 0.5) * S * 0.85, (rnd() - 0.5) * S * 0.2, 2.2, 1.8);
          }
        }
      }
      ctx.restore();

    } else if (kind === 'water') {
      /* 3. 水彩·墨韵：无任何硬黑线！柔和半透明水芯 + 外缘微浓水渍扩散环 */
      var gWater = ctx.createRadialGradient(C, C, S * 0.05, C, C, S * 0.48);
      gWater.addColorStop(0, col);
      gWater.addColorStop(0.68, col);
      gWater.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.globalAlpha = 0.28;
      ctx.fillStyle = gWater;
      ctx.beginPath();
      ctx.arc(C, C, S * 0.48, 0, Math.PI * 2);
      ctx.fill();

      /* 自然水渍边缘柔环（羽化过渡，绝非硬框线） */
      var gRim = ctx.createRadialGradient(C, C, S * 0.30, C, C, S * 0.48);
      gRim.addColorStop(0, 'rgba(0,0,0,0)');
      gRim.addColorStop(0.65, col);
      gRim.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.22 + depth * 0.22;
      ctx.fillStyle = gRim;
      ctx.beginPath();
      ctx.arc(C, C, S * 0.48, 0, Math.PI * 2);
      ctx.fill();

    } else if (kind === 'bristle') {
      /* 4. 毛刷·枯笔：多簇错落大小的圆毫横截面（随笔画切线方向旋转，天然拉出顺势飞白丝！） */
      var bristleCount = Math.max(8, Math.round(24 - depth * 11));
      for (var bi = 0; bi < bristleCount; bi++) {
        var ang = rnd() * Math.PI * 2;
        var dist = Math.pow(rnd(), 0.65) * S * 0.40;
        var bx = C + Math.cos(ang) * dist * 0.55; /* 沿切线方向略紧、法线方向展开成排毫 */
        var by = C + Math.sin(ang) * dist;
        var br = (1.6 + rnd() * 3.6) * (1 - (dist / (S * 0.5)) * 0.35);
        ctx.globalAlpha = 0.45 + rnd() * 0.55;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

    } else if (kind === 'pastel') {
      /* 5. 粉蜡·柔砂：高频有机粉彩簇点（每步随机 360° 旋转，彻底消灭十字纱窗格） */
      var dots = Math.round(115 - depth * 45);
      for (var pi = 0; pi < dots; pi++) {
        var pa = rnd() * Math.PI * 2;
        var pr = Math.pow(rnd(), 0.58) * S * 0.45;
        var px = C + Math.cos(pa) * pr;
        var py = C + Math.sin(pa) * pr;
        var falloff = 1 - pr / (S * 0.48);
        if (rnd() > depth * 0.62 * (1 - falloff * 0.5)) {
          ctx.globalAlpha = (0.32 + rnd() * 0.68) * (0.4 + falloff * 0.6);
          var pSize = 1.3 + rnd() * 2.8;
          ctx.beginPath();
          ctx.arc(px, py, pSize, 0, Math.PI * 2);
          ctx.fill();
        }
      }

    } else {
      /* 6. 碳笔·飞白（默认主力写字笔）：扎实浓墨笔芯 + 细碎石膏颗粒咬边（还原图三「落」字质感） */
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(C, C, S * 0.25 * (1.15 - depth * 0.3), 0, Math.PI * 2);
      ctx.fill();

      var grains = 135;
      for (var ci = 0; ci < grains; ci++) {
        var ca = rnd() * Math.PI * 2;
        var cr = (0.14 + Math.pow(rnd(), 0.7) * 0.33) * S;
        var cx = C + Math.cos(ca) * cr;
        var cy = C + Math.sin(ca) * cr;
        var edgeRatio = cr / (S * 0.47);
        if (rnd() > edgeRatio * depth * 0.78) {
          ctx.globalAlpha = (1 - edgeRatio * 0.65) * (0.45 + rnd() * 0.55);
          ctx.beginPath();
          ctx.arc(cx, cy, 1.2 + rnd() * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    stampTipCache[key] = tip;
    return tip;
  }

  function getOffscreenBuffer(w, h) {
    if (!offscreenStrokeCanvas) offscreenStrokeCanvas = document.createElement('canvas');
    if (offscreenStrokeCanvas.width !== w || offscreenStrokeCanvas.height !== h) {
      offscreenStrokeCanvas.width = w;
      offscreenStrokeCanvas.height = h;
    } else {
      offscreenStrokeCanvas.getContext('2d').clearRect(0, 0, w, h);
    }
    return offscreenStrokeCanvas;
  }

  function densifySmoothCurve(pts) {
    if (pts.length <= 2) return pts.slice();
    var out = [{ x: pts[0].x, y: pts[0].y, w: pts[0].w }];
    for (var i = 1; i < pts.length - 1; i++) {
      var p0 = i === 1 ? pts[0] : {
        x: (pts[i - 1].x + pts[i].x) / 2,
        y: (pts[i - 1].y + pts[i].y) / 2,
        w: (pts[i - 1].w + pts[i].w) / 2
      };
      var p1 = pts[i];
      var p2 = {
        x: (pts[i].x + pts[i + 1].x) / 2,
        y: (pts[i].y + pts[i + 1].y) / 2,
        w: (pts[i].w + pts[i + 1].w) / 2
      };
      var dist = Math.hypot(p2.x - p0.x, p2.y - p0.y);
      var segs = Math.max(2, Math.min(10, Math.ceil(dist / 3)));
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

  function paintStampStrokeToBuffer(bCtx, w, h, stroke, pts, baseSize) {
    var kind = resolveStampKind(stroke);
    var col = stroke.color || '#c89693';
    var depth = typeof stroke.grainDepth === 'number' ? stroke.grainDepth : 0.65;
    var tip = getBrushTipCanvas(kind, col, depth);
    var rnd = makeRng(stroke.seed || 2026);
    var useTaper = stroke.taper !== false && kind !== 'flat';
    var fixedRad = (-(stroke.angle !== undefined ? stroke.angle : 35) * Math.PI) / 180;

    if (pts.length === 1) {
      var d0 = Math.max(2, baseSize);
      bCtx.save();
      bCtx.translate(pts[0].x, pts[0].y);
      if (kind === 'flat') bCtx.rotate(fixedRad);
      bCtx.drawImage(tip, -d0 / 2, -d0 / 2, d0, d0);
      bCtx.restore();
      return;
    }

    var dense = densifySmoothCurve(pts);
    var totalLen = 0;
    var cum = [0];
    for (var i = 1; i < dense.length; i++) {
      totalLen += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
      cum.push(totalLen);
    }

    var headTaper = useTaper ? Math.min(baseSize * 2.4, totalLen * 0.24) : 0;
    var tailTaper = useTaper ? Math.min(baseSize * 4.5, totalLen * 0.40) : 0;
    var spRatio = IOT.clamp(stroke.spacing || (kind === 'flat' ? 0.08 : 0.13), 0.06, 0.38);
    var stepPx = Math.max(0.75, baseSize * spRatio);

    var leftover = 0;
    for (var k = 1; k < dense.length; k++) {
      var a = dense[k - 1], b = dense[k];
      var dx = b.x - a.x, dy = b.y - a.y;
      var segLen = Math.hypot(dx, dy);
      if (segLen < 0.001) continue;
      var tangentAngle = Math.atan2(dy, dx);

      var dist = leftover;
      while (dist <= segLen) {
        var frac = dist / segLen;
        var x = a.x + dx * frac;
        var y = a.y + dy * frac;
        var wf = a.w + (b.w - a.w) * frac;
        var arcPos = cum[k - 1] + dist;

        if (useTaper && totalLen > 4) {
          if (headTaper > 0 && arcPos < headTaper) {
            wf *= 0.22 + 0.78 * (arcPos / headTaper);
          }
          var rem = totalLen - arcPos;
          if (tailTaper > 0 && rem < tailTaper) {
            wf *= 0.08 + 0.92 * Math.pow(rem / tailTaper, 0.82);
          }
        }

        var diam = Math.max(1.1, baseSize * (kind === 'flat' ? (0.88 + wf * 0.22) : wf));
        var rot = 0;
        if (kind === 'flat') rot = fixedRad;
        else if (kind === 'bristle') rot = tangentAngle;
        else if (kind === 'charcoal' || kind === 'pastel' || kind === 'water') rot = rnd() * Math.PI * 2;

        bCtx.save();
        bCtx.translate(x, y);
        if (rot) bCtx.rotate(rot);
        if (kind === 'water') {
          bCtx.globalAlpha = 0.55 + rnd() * 0.25;
        } else if (kind === 'pastel' || kind === 'bristle') {
          bCtx.globalAlpha = 0.72 + rnd() * 0.28;
        }
        bCtx.drawImage(tip, -diam / 2, -diam / 2, diam, diam);
        bCtx.restore();

        dist += Math.max(0.65, diam * spRatio);
      }
      leftover = dist - segLen;
    }
  }

  function paintGeometricPath(targetCtx, stroke, pts, baseSize, isHi) {
    targetCtx.lineCap = isHi ? 'butt' : 'round';
    targetCtx.lineJoin = 'round';
    targetCtx.strokeStyle = stroke.color || '#c89693';
    targetCtx.lineWidth = baseSize;

    if (stroke.dashed) targetCtx.setLineDash([baseSize * 2.4, baseSize * 1.8]);
    else targetCtx.setLineDash([]);

    targetCtx.beginPath();
    targetCtx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 1) {
      targetCtx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
    } else if (stroke.tool === 'shape') {
      for (var s = 1; s < pts.length; s++) targetCtx.lineTo(pts[s].x, pts[s].y);
    } else {
      for (var i = 1; i < pts.length - 1; i++) {
        var mx = (pts[i].x + pts[i + 1].x) / 2;
        var my = (pts[i].y + pts[i + 1].y) / 2;
        targetCtx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      targetCtx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    }
    targetCtx.stroke();
  }

  function renderStrokeOnCtx(ctx, w, h, stroke) {
    if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) return;
    var pts = stroke.points.map(function (p) {
      return { x: p.x * w, y: p.y * h, w: typeof p.w === 'number' ? p.w : 1 };
    });

    var isEraser = stroke.tool === 'eraser';
    var isHi = stroke.tool === 'highlighter' || stroke.brushType === 'highlighter';
    var isShape = stroke.tool === 'shape';
    var baseSize = typeof stroke.normSize === 'number' ? Math.max(1, stroke.normSize * w) : (stroke.size || 5.5);
    var alpha = isEraser ? 1 : (typeof stroke.opacity === 'number' ? stroke.opacity : (isHi ? 0.34 : 1));

    ctx.save();
    if (isEraser) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      paintGeometricPath(ctx, Object.assign({}, stroke, { color: '#000000' }), pts, baseSize, false);
      ctx.restore();
      return;
    }

    var buf = getOffscreenBuffer(w, h);
    var bCtx = buf.getContext('2d');
    bCtx.save();
    bCtx.globalAlpha = 1;
    bCtx.globalCompositeOperation = 'source-over';
    if (isHi || isShape) {
      paintGeometricPath(bCtx, stroke, pts, baseSize, isHi);
    } else {
      paintStampStrokeToBuffer(bCtx, w, h, stroke, pts, baseSize);
    }
    bCtx.restore();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(buf, 0, 0);
    ctx.restore();
  }

  function buildShapePoints(mode, x1, y1, x2, y2, scaleRatio) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var ratio = scaleRatio || 1;
    if (mode === 'line') return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    if (mode === 'rect') {
      return [
        { x: x1, y: y1 }, { x: x2, y: y1 },
        { x: x2, y: y2 }, { x: x1, y: y2 }, { x: x1, y: y1 }
      ];
    }
    if (mode === 'ellipse') {
      var cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      var rx = Math.abs(dx) / 2, ry = Math.abs(dy) / 2;
      var arr = [];
      for (var a = 0; a <= 360; a += 6) {
        var rad = a * Math.PI / 180;
        arr.push({ x: cx + rx * Math.cos(rad), y: cy + ry * Math.sin(rad) });
      }
      return arr;
    }
    if (mode === 'wave') {
      if (len < 2) return [{ x: x1, y: y1 }];
      var waveLen = Math.max(6, shapeCfg.waveLen * ratio);
      var amp = Math.max(1.2, shapeCfg.waveAmp * ratio);
      var steps = Math.max(14, Math.ceil(len / (2.2 * ratio)));
      var nx = -dy / len, ny = dx / len;
      var wPts = [];
      for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var dist = t * len;
        var off = Math.sin((dist / waveLen) * Math.PI * 2) * amp;
        wPts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      return wPts;
    }
    return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  }

  /* =========================================================
     T 自由打字批注图层（带实时真字形预览框 + data-iot-font 单引号穿透全局！）
     ========================================================= */
  function getFontFamilyById(fontId) {
    if (IOT.tools && IOT.tools.getResolvedFamilyString) {
      return IOT.tools.getResolvedFamilyString(fontId);
    }
    return 'inherit';
  }

  function openTextItemEditor(mid, existingItem, defaultNX, defaultNY) {
    var root = document.getElementById('iot-root');
    var sub = document.getElementById('iot-submodal');
    if (!sub) {
      sub = document.createElement('div');
      sub.id = 'iot-submodal';
      sub.className = 'iot-submodal';
      root.appendChild(sub);
    }

    var fonts = (IOT.tools && IOT.tools.getAllFonts) ? IOT.tools.getAllFonts() : [{ id: 'inherit', name: '默认字体' }];
    var item = existingItem ? clone(existingItem) : {
      id: 'txt_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      x: Number(IOT.clamp(defaultNX || 0.12, 0.02, 0.85).toFixed(4)),
      y: Number(IOT.clamp(defaultNY || 0.12, 0.02, 0.92).toFixed(4)),
      text: '',
      color: penColor || '#c89693',
      fontId: textCfg.fontId || 'zeo_256',
      fontSize: textCfg.fontSize || 17,
      bold: false,
      bgChip: !!textCfg.bgChip,
      rotate: textCfg.rotate || 0
    };

    if (IOT.tools && IOT.tools.ensureFontLoaded) IOT.tools.ensureFontLoaded(item.fontId);
    var safeFontAttr = String(item.fontId || 'inherit').replace(/[^a-zA-Z0-9_-]/g, '');

    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:450px;height:auto;max-height:90vh;">' +
        '<div class="iot-ws-header">' +
          '<div class="iot-ws-brand">' + IOT.svg('type', 16) + '<span>自由文字批注签（内置20款名家字库）</span></div>' +
          '<div class="iot-ws-actions">' +
            (existingItem ? '<button type="button" class="iot-pill-btn iot-danger" id="iot-te-del">删除</button>' : '') +
            '<button type="button" class="iot-icon-btn" id="iot-te-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="display:flex;flex-direction:column;gap:10px;">' +
          '<textarea class="iot-textarea" id="iot-te-content" data-iot-font="' + safeFontAttr + '" style="min-height:82px;font-size:16px;font-weight:400;" placeholder="输入想批注在楼层上的字句（下方切换字体将实时预览真实字形）...">' +
            String(item.text || '').replace(/</g, '&lt;') +
          '</textarea>' +
          '<div id="iot-te-live-preview" data-iot-font="' + safeFontAttr + '" style="padding:8px 12px;border-radius:10px;background:var(--iot-input);border:1px dashed var(--iot-border-strong);font-size:18px;font-weight:400;color:' + item.color + ';">' +
            (item.text || '时光之墨 · 字体实时预览 Ink of Time') +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">' +
            '<div>' +
              '<div class="iot-field-label"><span>选择名家字体（自动加载云端字形）</span></div>' +
              '<select class="iot-select" id="iot-te-font" style="width:100%;">' +
                fonts.map(function (f) {
                  return '<option value="' + f.id + '"' + (item.fontId === f.id ? ' selected' : '') + '>' + f.name + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>墨色</span></div>' +
              '<input type="color" id="iot-te-color" value="' + item.color + '" style="width:100%;height:33px;border-radius:8px;border:1px solid var(--iot-border);background:var(--iot-input);cursor:pointer;"/>' +
            '</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            '<div>' +
              '<div class="iot-field-label"><span>字号大小</span><span id="iot-tev-sz">' + item.fontSize + ' px</span></div>' +
              '<input type="range" class="iot-range" id="iot-ter-sz" min="12" max="42" step="1" value="' + item.fontSize + '"/>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>微倾角度</span><span id="iot-tev-rot">' + (item.rotate || 0) + '°</span></div>' +
              '<input type="range" class="iot-range" id="iot-ter-rot" min="-25" max="25" step="1" value="' + (item.rotate || 0) + '"/>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:14px;align-items:center;">' +
            '<label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
              '<input type="checkbox" id="iot-te-bg" ' + (item.bgChip ? 'checked' : '') + '/><span>衬底便签卡片</span>' +
            '</label>' +
            '<label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
              '<input type="checkbox" id="iot-te-bold" ' + (item.bold ? 'checked' : '') + '/><span>加粗（明朝/老宋体建议不勾）</span>' +
            '</label>' +
          '</div>' +
          '<button type="button" class="iot-pill-btn iot-primary" id="iot-te-save" style="padding:9px;font-size:13px;">确认放置文字签</button>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    var ta = document.getElementById('iot-te-content');
    var prevBox = document.getElementById('iot-te-live-preview');
    var selFont = document.getElementById('iot-te-font');
    var colInp = document.getElementById('iot-te-color');

    ta.addEventListener('input', function () {
      prevBox.textContent = ta.value.trim() || '时光之墨 · 字体实时预览 Ink of Time';
    });

    selFont.addEventListener('change', async function () {
      var fid = selFont.value;
      var safe = String(fid).replace(/[^a-zA-Z0-9_-]/g, '');
      prevBox.textContent = '正在加载字库字形...';
      if (IOT.tools && IOT.tools.ensureFontLoaded) {
        await IOT.tools.ensureFontLoaded(fid);
      }
      ta.setAttribute('data-iot-font', safe);
      prevBox.setAttribute('data-iot-font', safe);
      prevBox.textContent = ta.value.trim() || '时光之墨 · 字体实时预览 Ink of Time';
    });

    colInp.addEventListener('input', function () {
      prevBox.style.color = colInp.value;
    });

    var closeTe = function () { sub.classList.remove('iot-open'); sub.innerHTML = ''; };
    document.getElementById('iot-te-close').addEventListener('click', closeTe);

    document.getElementById('iot-ter-sz').addEventListener('input', function (e) {
      document.getElementById('iot-tev-sz').textContent = e.target.value + ' px';
    });
    document.getElementById('iot-ter-rot').addEventListener('input', function (e) {
      document.getElementById('iot-tev-rot').textContent = e.target.value + '°';
    });

    var delBtn = document.getElementById('iot-te-del');
    if (delBtn) {
      delBtn.addEventListener('click', function () {
        pushUndo(mid);
        var fl = ensureFloor(mid);
        fl.texts = fl.texts.filter(function (x) { return x.id !== item.id; });
        redrawFloor(mid);
        scheduleAutoSave();
        closeTe();
        IOT.toast('已移除文字签');
      });
    }

    document.getElementById('iot-te-save').addEventListener('click', function () {
      var val = ta.value.trim();
      if (!val) { IOT.toast('请输入批注文字'); return; }
      item.text = val;
      item.fontId = selFont.value;
      item.color = colInp.value;
      item.fontSize = Number(document.getElementById('iot-ter-sz').value);
      item.rotate = Number(document.getElementById('iot-ter-rot').value);
      item.bold = !!document.getElementById('iot-te-bold').checked;
      item.bgChip = !!document.getElementById('iot-te-bg').checked;

      textCfg.fontId = item.fontId;
      textCfg.fontSize = item.fontSize;
      textCfg.bgChip = item.bgChip;

      pushUndo(mid);
      var fl = ensureFloor(mid);
      var idx = fl.texts.findIndex(function (x) { return x.id === item.id; });
      if (idx >= 0) fl.texts[idx] = item;
      else fl.texts.push(item);

      redrawFloor(mid);
      scheduleAutoSave();
      closeTe();
      IOT.toast('文字签已放置（按住可自由拖动）');
    });
  }

  function bindTextNoteDragAndEdit(el, mid, tItem, hostEl) {
    var pid = null, sx = 0, sy = 0, origX = 0, origY = 0, moved = false;

    el.addEventListener('pointerdown', function (e) {
      if (!drawing) return;
      e.preventDefault();
      e.stopPropagation();
      pid = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      origX = tItem.x;
      origY = tItem.y;
      moved = false;
      activeMid = String(mid);
      try { el.setPointerCapture(pid); } catch (err) {}
    });

    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      e.preventDefault();
      e.stopPropagation();
      var dx = e.clientX - sx;
      var dy = e.clientY - sy;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      var rect = hostEl.getBoundingClientRect();
      tItem.x = Number(IOT.clamp(origX + dx / Math.max(1, rect.width), 0, 0.94).toFixed(4));
      tItem.y = Number(IOT.clamp(origY + dy / Math.max(1, rect.height), 0, 0.96).toFixed(4));
      el.style.left = (tItem.x * 100).toFixed(2) + '%';
      el.style.top = (tItem.y * 100).toFixed(2) + '%';
    });

    el.addEventListener('pointerup', function (e) {
      if (e.pointerId !== pid) return;
      e.stopPropagation();
      pid = null;
      if (moved) {
        scheduleAutoSave();
      } else if (drawing) {
        openTextItemEditor(mid, tItem);
      }
    });

    ['touchstart', 'touchmove', 'touchend'].forEach(function (evName) {
      el.addEventListener(evName, function (ev) {
        if (drawing) ev.stopPropagation();
      }, { passive: false });
    });
  }

  /* =========================================================
     2.4x 超清视网膜无损 PNG 视觉快照合成引擎
     （自动清理跨域外链背景图防污染降级 + 展平同源 iframe + 解除 4096 高度枷锁）
     ========================================================= */
  function inlineComputedStylesClean(srcNode, dstNode) {
    if (!srcNode || !dstNode || srcNode.nodeType !== 1) return;
    try {
      var cs = window.getComputedStyle(srcNode);
      var props = [
        'display', 'position', 'top', 'left', 'right', 'bottom',
        'width', 'min-width', 'max-width', 'min-height',
        'margin', 'padding', 'border', 'border-radius', 'box-sizing',
        'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'font-style',
        'line-height', 'letter-spacing', 'text-align', 'text-decoration',
        'white-space', 'word-break', 'overflow-wrap',
        'flex', 'flex-direction', 'flex-wrap', 'align-items', 'justify-content', 'gap',
        'grid-template-columns', 'grid-gap', 'opacity', 'box-shadow'
      ];
      var cssText = '';
      for (var i = 0; i < props.length; i++) {
        var val = cs.getPropertyValue(props[i]);
        if (val) cssText += props[i] + ':' + val + ';';
      }
      /* 仅保留非外链的线性渐变或 data: 背景，剥离会导致 SVG 跨域污染失败的 http 外链图 */
      var bgImg = cs.getPropertyValue('background-image');
      if (bgImg && bgImg !== 'none') {
        if (bgImg.indexOf('url(') < 0 || bgImg.indexOf('data:') >= 0) {
          cssText += 'background-image:' + bgImg + ';';
        }
      }
      dstNode.style.cssText = cssText;
    } catch (e) {}

    var sKids = srcNode.children;
    var dKids = dstNode.children;
    var limit = Math.min(sKids.length, dKids.length, 360);
    for (var k = 0; k < limit; k++) {
      inlineComputedStylesClean(sKids[k], dKids[k]);
    }
  }

  function paintMasksAndTextsToExportCtx(ctx, x0, y0, w, h, fData, fallbackCol) {
    if (!fData) return;
    if (Array.isArray(fData.masks)) {
      fData.masks.forEach(function (m) {
        if (m.revealed) return;
        var mx = x0 + m.x * w;
        var my = y0 + m.y * h;
        var mw = m.w * w;
        var mh = m.h * h;
        var st = m.style || 'washi';
        var col = m.color || fallbackCol || '#c89693';

        ctx.save();
        if (st === 'mosaic') {
          var cell = 8;
          for (var py = 0; py < mh; py += cell) {
            for (var px = 0; px < mw; px += cell) {
              ctx.fillStyle = ((Math.floor(px / cell) + Math.floor(py / cell)) % 2 === 0) ? col : '#4a3a40';
              ctx.fillRect(mx + px, my + py, Math.min(cell, mw - px), Math.min(cell, mh - py));
            }
          }
        } else if (st === 'stamp') {
          ctx.fillStyle = '#25201e';
          ctx.fillRect(mx, my, mw, mh);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.strokeRect(mx + 1, my + 1, Math.max(2, mw - 2), Math.max(2, mh - 2));
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(mx, my, mw, mh);
          if (st === 'washi') {
            ctx.fillStyle = 'rgba(255,255,255,0.42)';
            for (var dy = 5; dy < mh - 3; dy += 9) {
              for (var dx = 6; dx < mw - 4; dx += 11) {
                ctx.beginPath();
                ctx.arc(mx + dx, my + dy, 1.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        }
        ctx.restore();
      });
    }

    if (Array.isArray(fData.texts)) {
      fData.texts.forEach(function (t) {
        var tx = x0 + t.x * w;
        var ty = y0 + t.y * h;
        var fs = t.fontSize || 17;
        ctx.save();
        ctx.translate(tx, ty);
        if (t.rotate) ctx.rotate((t.rotate * Math.PI) / 180);
        ctx.font = (t.bold ? '600 ' : '400 ') + fs + 'px ' + getFontFamilyById(t.fontId);
        var lines = String(t.text || '').split(/\r?\n/);
        if (t.bgChip) {
          var maxLw = 20;
          lines.forEach(function (ln) { maxLw = Math.max(maxLw, ctx.measureText(ln).width); });
          ctx.fillStyle = 'rgba(28, 24, 23, 0.88)';
          ctx.fillRect(0, 0, maxLw + 14, lines.length * (fs * 1.45) + 8);
        }
        ctx.fillStyle = t.color || fallbackCol;
        lines.forEach(function (ln, idx) {
          ctx.fillText(ln, 6, 4 + (idx + 0.85) * (fs * 1.45));
        });
        ctx.restore();
      });
    }
  }

  async function captureVisualFloorImage(mes, fData, scaleOpt, formatOpt) {
    var textEl = mes ? (mes.querySelector('.mes_text') || mes) : null;
    if (!textEl) return '';

    /* 预确保本层用到的云端字体已就绪 */
    if (fData && Array.isArray(fData.texts) && IOT.tools && IOT.tools.ensureFontLoaded) {
      for (var ti = 0; ti < fData.texts.length; ti++) {
        await IOT.tools.ensureFontLoaded(fData.texts[ti].fontId);
      }
    }

    return new Promise(function (resolve) {
      var rect = textEl.getBoundingClientRect();
      var w = Math.max(240, Math.round(rect.width || textEl.clientWidth || 360));
      var h = Math.max(80, Math.round(rect.height || textEl.clientHeight || 200));

      /* 解除 4096px 枷锁！以总像素面积 14,000,000 px² 与最大高 13500px 为安全线，保证长文也有 2.2x+ 锐利清晰度 */
      var dpr = scaleOpt || 2.4;
      if (h * dpr > 13500) dpr = 13500 / h;
      if ((w * dpr) * (h * dpr) > 14000000) {
        dpr = Math.sqrt(14000000 / (w * h));
      }
      dpr = Math.max(1.2, dpr);

      var cloneEl = textEl.cloneNode(true);
      Array.prototype.forEach.call(cloneEl.querySelectorAll('.iot-canvas, .iot-mask-layer, .iot-text-layer, script'), function (n) {
        n.remove();
      });

      /* 将同源 iframe 内部可见卡片展平为普通 div，避免 SVG foreignObject 无法绘制 iframe */
      var liveFrames = textEl.querySelectorAll('iframe');
      var cloneFrames = cloneEl.querySelectorAll('iframe');
      for (var fi = 0; fi < cloneFrames.length; fi++) {
        var placeholder = document.createElement('div');
        placeholder.style.cssText = 'padding:12px;border-radius:10px;background:rgba(0,0,0,0.28);border:1px solid rgba(200,150,147,0.3);color:#e8dcd8;font-size:13px;';
        try {
          var doc = liveFrames[fi] && liveFrames[fi].contentDocument;
          if (doc && doc.body) {
            placeholder.textContent = (doc.body.innerText || '').trim().slice(0, 600);
          }
        } catch (e) {}
        if (cloneFrames[fi].parentNode) cloneFrames[fi].parentNode.replaceChild(placeholder, cloneFrames[fi]);
      }

      inlineComputedStylesClean(textEl, cloneEl);

      Array.prototype.forEach.call(cloneEl.querySelectorAll('img'), function (img) {
        var src = img.getAttribute('src') || '';
        if (src && src.indexOf('data:') !== 0) {
          img.style.display = 'none';
          img.removeAttribute('src');
        }
      });

      var mesBg = '#1c1817';
      try {
        var mCs = window.getComputedStyle(mes);
        if (mCs.backgroundColor && mCs.backgroundColor !== 'rgba(0, 0, 0, 0)') mesBg = mCs.backgroundColor;
      } catch (e) {}

      cloneEl.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
      cloneEl.style.margin = '0';
      cloneEl.style.width = w + 'px';
      cloneEl.style.height = h + 'px';

      var pad = 18;
      var totalW = w + pad * 2;
      var totalH = h + pad * 2;

      var serialized = new XMLSerializer().serializeToString(cloneEl);
      var svgStr =
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + totalW + '" height="' + totalH + '">' +
          '<rect width="100%" height="100%" rx="12" fill="' + mesBg.replace(/"/g, '') + '"/>' +
          '<foreignObject x="' + pad + '" y="' + pad + '" width="' + w + '" height="' + h + '">' +
            serialized +
          '</foreignObject>' +
        '</svg>';

      var dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
      var img = new Image();

      function composeFinal(domImageReady) {
        var out = document.createElement('canvas');
        out.width = Math.round(totalW * dpr);
        out.height = Math.round(totalH * dpr);
        var ctx = out.getContext('2d');
        ctx.scale(dpr, dpr);

        ctx.fillStyle = mesBg;
        ctx.fillRect(0, 0, totalW, totalH);

        if (domImageReady) {
          try { ctx.drawImage(img, 0, 0, totalW, totalH); } catch (err) { domImageReady = false; }
        }

        /* 兜底文字排版：修复右侧边距，绝不削掉半个字，且清理重引号 */
        if (!domImageReady) {
          var visibleTxt = stripRawTagsFallback(cloneEl.innerText || '').replace(/““/g, '“').replace(/””/g, '”');
          ctx.fillStyle = '#e8dcd8';
          ctx.font = '400 15px "PingFang SC", "Microsoft YaHei", sans-serif';
          var maxSafeW = w - 24;
          var lines = visibleTxt.split(/\r?\n/);
          var curY = pad + 22;
          lines.forEach(function (ln) {
            if (!ln.trim()) { curY += 14; return; }
            var buf = '';
            for (var c = 0; c < ln.length; c++) {
              if (ctx.measureText(buf + ln[c]).width > maxSafeW && buf) {
                ctx.fillText(buf, pad + 10, curY);
                curY += 24;
                buf = ln[c];
              } else {
                buf += ln[c];
              }
            }
            if (buf) { ctx.fillText(buf, pad + 10, curY); curY += 24; }
          });
        }

        if (fData && Array.isArray(fData.strokes) && fData.strokes.length) {
          var inkC = document.createElement('canvas');
          inkC.width = Math.round(w * dpr);
          inkC.height = Math.round(h * dpr);
          var iCtx = inkC.getContext('2d');
          fData.strokes.forEach(function (st) {
            renderStrokeOnCtx(iCtx, inkC.width, inkC.height, st);
          });
          ctx.drawImage(inkC, pad, pad, w, h);
        }

        var curTheme = IOT.THEMES.find(function (t) { return t.id === IOT.settings.theme; }) || IOT.THEMES[0];
        paintMasksAndTextsToExportCtx(ctx, pad, pad, w, h, fData, curTheme.fg || '#c89693');

        try {
          /* 导出图片默认使用无损超清 image/png！列表内缩略快照可用高质 jpeg 省体积 */
          if (formatOpt === 'jpeg') resolve(out.toDataURL('image/jpeg', 0.92));
          else resolve(out.toDataURL('image/png'));
        } catch (secErr) {
          resolve('');
        }
      }

      img.onload = function () { composeFinal(true); };
      img.onerror = function () { composeFinal(false); };
      img.src = dataUri;
    });
  }

  /* ---------- 楼层三明治图层挂载 ---------- */
  function syncCanvasResolution(canvas, host) {
    var cw = Math.max(10, host.clientWidth);
    var ch = Math.max(10, host.clientHeight);
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    if (ch * dpr > MAX_CANVAS_PX) dpr = Math.max(0.6, MAX_CANVAS_PX / ch);
    var targetW = Math.max(10, Math.round(cw * dpr));
    var targetH = Math.max(10, Math.round(ch * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      return true;
    }
    return false;
  }

  function renderOverlayLayersInto(host, mid, data, interactiveText) {
    var maskLayer = host.querySelector('.iot-mask-layer');
    var textLayer = host.querySelector('.iot-text-layer');

    if (maskLayer) {
      maskLayer.innerHTML = '';
      (data.masks || []).forEach(function (m) {
        var strip = document.createElement('div');
        strip.className = 'iot-mask-strip' + (m.revealed ? ' iot-revealed' : '');
        strip.setAttribute('data-mask-id', m.id);
        strip.setAttribute('data-mstyle', m.style || IOT.settings.maskStyle || 'washi');
        if (m.color) strip.style.setProperty('--iot-custom-mask', m.color);
        strip.style.left = (m.x * 100).toFixed(2) + '%';
        strip.style.top = (m.y * 100).toFixed(2) + '%';
        strip.style.width = (m.w * 100).toFixed(2) + '%';
        strip.style.height = (m.h * 100).toFixed(2) + '%';
        maskLayer.appendChild(strip);
      });
    }

    if (textLayer) {
      textLayer.innerHTML = '';
      (data.texts || []).forEach(function (t) {
        if (t.fontId && t.fontId !== 'inherit' && IOT.tools && IOT.tools.ensureFontLoaded) {
          IOT.tools.ensureFontLoaded(t.fontId);
        }
        var el = document.createElement('div');
        el.className = 'iot-text-item';
        var safeFid = String(t.fontId || 'inherit').replace(/[^a-zA-Z0-9_-]/g, '');
        if (safeFid !== 'inherit') el.setAttribute('data-iot-font', safeFid);
        el.textContent = t.text || '';
        el.style.left = (t.x * 100).toFixed(2) + '%';
        el.style.top = (t.y * 100).toFixed(2) + '%';
        el.style.color = t.color || '#c89693';
        el.style.fontSize = (t.fontSize || 17) + 'px';
        el.style.fontWeight = t.bold ? '600' : '400';
        if (t.bgChip) {
          el.style.background = 'rgba(24, 20, 21, 0.88)';
          el.style.border = '1px solid ' + (t.color || 'var(--iot-border-strong)');
        }
        if (t.rotate) el.style.transform = 'rotate(' + t.rotate + 'deg)';
        if (interactiveText) bindTextNoteDragAndEdit(el, mid, t, host);
        textLayer.appendChild(el);
      });
    }
  }

  function redrawFloor(mid) {
    var mes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    if (!mes) return;
    var host = mes.querySelector('.mes_text');
    if (!host) return;
    var data = floorStore[String(mid)];

    if (!hasFloorContent(mid)) {
      var oldC = host.querySelector('.iot-canvas');
      if (oldC) oldC.getContext('2d').clearRect(0, 0, oldC.width, oldC.height);
      var oldM = host.querySelector('.iot-mask-layer');
      if (oldM) oldM.innerHTML = '';
      var oldT = host.querySelector('.iot-text-layer');
      if (oldT) oldT.innerHTML = '';
      return;
    }

    var bundle = ensureFloorDOM(mes);
    if (!bundle) return;

    var ctx = bundle.canvas.getContext('2d');
    ctx.clearRect(0, 0, bundle.canvas.width, bundle.canvas.height);
    for (var i = 0; i < data.strokes.length; i++) {
      renderStrokeOnCtx(ctx, bundle.canvas.width, bundle.canvas.height, data.strokes[i]);
    }
    renderOverlayLayersInto(host, mid, data, true);
  }

  function ensureFloorDOM(mes) {
    var host = mes.querySelector('.mes_text');
    if (!host) return null;
    var mid = mes.getAttribute('mesid');

    var canvas = host.querySelector('.iot-canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'iot-canvas';
      host.appendChild(canvas);
      syncCanvasResolution(canvas, host);
      bindCanvasEvents(canvas);
      if (resizeObs) resizeObs.observe(host);
    }

    var maskLayer = host.querySelector('.iot-mask-layer');
    if (!maskLayer) {
      maskLayer = document.createElement('div');
      maskLayer.className = 'iot-mask-layer';
      host.appendChild(maskLayer);
    }

    var textLayer = host.querySelector('.iot-text-layer');
    if (!textLayer) {
      textLayer = document.createElement('div');
      textLayer.className = 'iot-text-layer';
      host.appendChild(textLayer);
    }

    var active = drawing && tool !== 'mouse';
    canvas.classList.toggle('iot-active', active);
    return { canvas: canvas, maskLayer: maskLayer, textLayer: textLayer, mid: mid, host: host };
  }

  function updateAllCanvasPointerState() {
    var active = drawing && tool !== 'mouse';
    var list = document.querySelectorAll('#chat .iot-canvas');
    for (var i = 0; i < list.length; i++) {
      list[i].classList.toggle('iot-active', active);
    }
  }

  function removeDraftCanvas() {
    if (draftCanvas && draftCanvas.parentNode) draftCanvas.parentNode.removeChild(draftCanvas);
    draftCanvas = null;
  }

  function getCanvasPos(canvas, e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / Math.max(1, rect.width)),
      y: (e.clientY - rect.top) * (canvas.height / Math.max(1, rect.height)),
      nx: IOT.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      ny: IOT.clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1)
    };
  }

  function bindCanvasEvents(canvas) {
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (evName) {
      canvas.addEventListener(evName, function (ev) {
        if (!drawing || tool === 'mouse') return;
        ev.stopPropagation();
        if (ev.cancelable) ev.preventDefault();
      }, { passive: false });
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (!drawing || tool === 'mouse' || pickerLayer) return;
      if (gesture) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      var mes = canvas.closest('.mes');
      if (!mes) return;
      var mid = mes.getAttribute('mesid');
      if (mid === null) return;

      if (!hasFloorContent(mid) && countUsedFloors() >= IOT.MAX_FLOORS) {
        IOT.toast('已达 ' + IOT.MAX_FLOORS + ' 层上限！请先收进主馆并释放旧楼层', 3400);
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      closeAllPopovers();
      activeMid = String(mid);

      var host = canvas.parentNode;
      if (syncCanvasResolution(canvas, host)) redrawFloor(mid);
      var pos = getCanvasPos(canvas, e);

      if (tool === 'text') {
        openTextItemEditor(String(mid), null, pos.nx, pos.ny);
        return;
      }

      if (tool === 'eraser') {
        var fData = ensureFloor(mid);
        for (var m = fData.masks.length - 1; m >= 0; m--) {
          var mk = fData.masks[m];
          if (pos.nx >= mk.x && pos.nx <= mk.x + mk.w && pos.ny >= mk.y && pos.ny <= mk.y + mk.h) {
            pushUndo(mid);
            fData.masks.splice(m, 1);
            redrawFloor(mid);
            scheduleAutoSave();
            IOT.toast('已揭除该条记忆遮罩');
            return;
          }
        }
      }

      removeDraftCanvas();
      draftCanvas = document.createElement('canvas');
      draftCanvas.className = 'iot-canvas';
      draftCanvas.width = canvas.width;
      draftCanvas.height = canvas.height;
      draftCanvas.style.zIndex = '13';
      if (tool !== 'eraser') host.appendChild(draftCanvas);

      var scaleRatio = canvas.width / Math.max(1, host.clientWidth);
      var rawPx = tool === 'highlighter' ? hiSize : (tool === 'eraser' ? eraserSize : activeBrush.size);

      gesture = {
        pointerId: e.pointerId,
        canvas: canvas,
        mid: String(mid),
        tool: tool,
        scaleRatio: scaleRatio,
        startX: pos.x,
        startY: pos.y,
        startNX: pos.nx,
        startNY: pos.ny,
        lastSmoothX: pos.x,
        lastSmoothY: pos.y,
        lastTime: performance.now(),
        lastWidthFactor: 0.94,
        stroke: {
          tool: tool,
          shapeMode: shapeType,
          stampKind: tool === 'pen' ? (activeBrush.stampKind || 'charcoal') : 'round',
          angle: activeBrush.angle !== undefined ? activeBrush.angle : 35,
          taper: tool === 'pen' ? activeBrush.taper !== false : false,
          grainDepth: activeBrush.grainDepth !== undefined ? activeBrush.grainDepth : 0.7,
          spacing: activeBrush.spacing || 0.13,
          seed: Math.floor(Math.random() * 999999),
          dashed: tool === 'shape' ? !!shapeCfg.dashed : false,
          color: penColor,
          size: Number((rawPx * scaleRatio).toFixed(2)),
          normSize: Number((rawPx / Math.max(200, host.clientWidth)).toFixed(5)),
          opacity: tool === 'highlighter' ? hiOpacity : (tool === 'eraser' ? 1 : activeBrush.opacity),
          points: [{ x: pos.nx, y: pos.ny, w: 0.92 }]
        }
      };

      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!gesture || gesture.pointerId !== e.pointerId || gesture.canvas !== canvas) return;
      e.preventDefault();
      e.stopPropagation();

      var pos = getCanvasPos(canvas, e);
      var dCtx = draftCanvas ? draftCanvas.getContext('2d') : null;

      if (gesture.tool === 'tape') {
        if (dCtx) {
          dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
          var tapeH = Math.max(22 * gesture.scaleRatio, Math.abs(pos.y - gesture.startY));
          var rx = Math.min(gesture.startX, pos.x);
          var ry = Math.abs(pos.y - gesture.startY) < 14 * gesture.scaleRatio
            ? gesture.startY - tapeH / 2
            : Math.min(gesture.startY, pos.y);
          var rw = Math.max(14, Math.abs(pos.x - gesture.startX));
          dCtx.fillStyle = penColor || '#c89693';
          dCtx.fillRect(rx, ry, rw, tapeH);
        }
        return;
      }

      if (gesture.tool === 'shape') {
        var sPts = buildShapePoints(shapeType, gesture.startX, gesture.startY, pos.x, pos.y, gesture.scaleRatio);
        gesture.stroke.points = sPts.map(function (p) {
          return { x: p.x / canvas.width, y: p.y / canvas.height, w: 1 };
        });
        if (dCtx) {
          dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
          renderStrokeOnCtx(dCtx, draftCanvas.width, draftCanvas.height, gesture.stroke);
        }
        return;
      }

      if (gesture.tool === 'highlighter' && IOT.settings.autoStraighten) {
        var lockY = Math.abs(pos.y - gesture.startY) < 18 * gesture.scaleRatio ? gesture.startY : pos.y;
        gesture.stroke.points = [
          { x: gesture.startX / canvas.width, y: gesture.startY / canvas.height, w: 1 },
          { x: pos.x / canvas.width, y: lockY / canvas.height, w: 1 }
        ];
        if (dCtx) {
          dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
          renderStrokeOnCtx(dCtx, draftCanvas.width, draftCanvas.height, gesture.stroke);
        }
        return;
      }

      var rope = gesture.tool === 'pen' ? (activeBrush.streamline || 0.44) : 0.16;
      var sx = gesture.lastSmoothX + (pos.x - gesture.lastSmoothX) * (1 - rope);
      var sy = gesture.lastSmoothY + (pos.y - gesture.lastSmoothY) * (1 - rope);
      var dist = Math.hypot(sx - gesture.lastSmoothX, sy - gesture.lastSmoothY);
      if (dist < 0.75) return;

      var now = performance.now();
      var dt = Math.max(4, now - gesture.lastTime);
      var speed = dist / dt;
      var targetW = IOT.clamp(1.24 - speed * 0.28, 0.30, 1.24);
      if (e.pointerType === 'pen' && e.pressure > 0) {
        targetW = IOT.clamp(0.24 + e.pressure * 1.08, 0.24, 1.32);
      }
      var smoothW = gesture.lastWidthFactor * 0.62 + targetW * 0.38;

      gesture.lastSmoothX = sx;
      gesture.lastSmoothY = sy;
      gesture.lastTime = now;
      gesture.lastWidthFactor = smoothW;

      gesture.stroke.points.push({
        x: sx / canvas.width,
        y: sy / canvas.height,
        w: Number(smoothW.toFixed(3))
      });

      if (gesture.tool === 'eraser') {
        var mainCtx = canvas.getContext('2d');
        var pts = gesture.stroke.points;
        var p1 = pts[pts.length - 2], p2 = pts[pts.length - 1];
        mainCtx.save();
        mainCtx.globalCompositeOperation = 'destination-out';
        mainCtx.lineCap = 'round';
        mainCtx.lineWidth = gesture.stroke.size;
        mainCtx.beginPath();
        mainCtx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
        mainCtx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
        mainCtx.stroke();
        mainCtx.restore();
      } else if (dCtx) {
        dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
        renderStrokeOnCtx(dCtx, draftCanvas.width, draftCanvas.height, gesture.stroke);
      }
    });

    function finishStroke(e) {
      if (!gesture || gesture.pointerId !== e.pointerId) return;
      e.stopPropagation();
      var g = gesture;
      gesture = null;
      removeDraftCanvas();

      var floor = ensureFloor(g.mid);

      if (g.tool === 'tape') {
        var pos = getCanvasPos(canvas, e);
        var x1 = Math.min(g.startNX, pos.nx);
        var x2 = Math.max(g.startNX, pos.nx);
        var y1 = Math.min(g.startNY, pos.ny);
        var y2 = Math.max(g.startNY, pos.ny);
        var w = Math.max(0.05, x2 - x1);
        var h = y2 - y1;
        var hostH = Math.max(40, canvas.parentNode.clientHeight);
        if (h < 22 / hostH) {
          var defH = Math.min(0.25, 24 / hostH);
          y1 = IOT.clamp(g.startNY - defH / 2, 0, 1 - defH);
          h = defH;
        }
        pushUndo(g.mid);
        floor.masks.push({
          id: 'm_' + Date.now() + '_' + Math.floor(Math.random() * 999),
          style: IOT.settings.maskStyle || 'washi',
          color: penColor,
          x: Number(x1.toFixed(4)),
          y: Number(y1.toFixed(4)),
          w: Number(Math.min(1 - x1, w).toFixed(4)),
          h: Number(Math.min(1 - y1, h).toFixed(4)),
          revealed: false
        });
        redrawFloor(g.mid);
        scheduleAutoSave();
        return;
      }

      pushUndo(g.mid);
      g.stroke.points = g.stroke.points.map(function (p) {
        return { x: Number(p.x.toFixed(4)), y: Number(p.y.toFixed(4)), w: p.w };
      });
      floor.strokes.push(g.stroke);
      redrawFloor(g.mid);
      scheduleAutoSave();
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', function () {
      var mid = gesture ? gesture.mid : null;
      gesture = null;
      removeDraftCanvas();
      if (mid !== null) redrawFloor(mid);
    });
  }

  function autoMaskKeywordsOnFloor(keywordsStr) {
    var mes = getActiveOrCenterMes();
    if (!mes) { IOT.toast('未定位到当前楼层'); return; }
    var mid = mes.getAttribute('mesid');
    var host = mes.querySelector('.mes_text');
    if (mid === null || !host) return;

    var words = String(keywordsStr || '')
      .split(/[,，、\s]+/)
      .map(function (w) { return w.trim(); })
      .filter(function (w) { return w.length >= 1; });

    if (!words.length) {
      IOT.toast('请先输入要打码遮罩的词语');
      return;
    }

    var hostRect = host.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0) return;

    var added = 0;
    var newMasks = [];
    var curStyle = IOT.settings.maskStyle || 'washi';
    var walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, null, false);
    var node;

    while ((node = walker.nextNode())) {
      if (node.parentElement && node.parentElement.closest('.iot-text-layer')) continue;
      var val = node.nodeValue || '';
      if (!val.trim()) continue;
      words.forEach(function (kw) {
        var startIdx = 0;
        while (startIdx < val.length) {
          var foundIdx = val.indexOf(kw, startIdx);
          if (foundIdx < 0) break;
          try {
            var range = document.createRange();
            range.setStart(node, foundIdx);
            range.setEnd(node, foundIdx + kw.length);
            var rects = range.getClientRects();
            for (var r = 0; r < rects.length; r++) {
              var rc = rects[r];
              if (rc.width < 3 || rc.height < 3) continue;
              newMasks.push({
                id: 'm_' + Date.now() + '_' + added + '_' + r,
                style: curStyle,
                color: penColor,
                x: Number(IOT.clamp((rc.left - hostRect.left - 2) / hostRect.width, 0, 0.98).toFixed(4)),
                y: Number(IOT.clamp((rc.top - hostRect.top - 1) / hostRect.height, 0, 0.98).toFixed(4)),
                w: Number(IOT.clamp((rc.width + 6) / hostRect.width, 0.02, 1).toFixed(4)),
                h: Number(IOT.clamp((rc.height + 4) / hostRect.height, 0.015, 1).toFixed(4)),
                revealed: false
              });
              added++;
            }
          } catch (e) {}
          startIdx = foundIdx + kw.length;
        }
      });
    }

    if (!added) {
      IOT.toast('本楼层未找到匹配的词语');
      return;
    }
    pushUndo(mid);
    var floor = ensureFloor(mid);
    floor.masks = floor.masks.concat(newMasks.slice(0, 60));
    redrawFloor(mid);
    scheduleAutoSave();
    IOT.toast('已使用当前选色遮罩 ' + Math.min(added, 60) + ' 处词语！');
  }

  /* ---------- 调色盘与左侧笔刷快捷弹窗 ---------- */
  function loadRecentColors() {
    try {
      var arr = JSON.parse(localStorage.getItem('iot_recent_colors') || '[]');
      if (Array.isArray(arr)) recentColors = arr.slice(0, 8);
    } catch (e) {}
    if (!recentColors.length) {
      recentColors = ['#c89693', '#ff859d', '#cdb4db', '#ffd166', '#7bdff2', '#b2f7ef', '#f5eef0', '#db5e3e'];
    }
  }

  function addRecentColor(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    hex = hex.toLowerCase();
    var idx = recentColors.indexOf(hex);
    if (idx >= 0) recentColors.splice(idx, 1);
    recentColors.unshift(hex);
    recentColors = recentColors.slice(0, 8);
    try { localStorage.setItem('iot_recent_colors', JSON.stringify(recentColors)); } catch (e) {}
    renderRecentColors();
  }

  function setPenColor(hex, record) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    penColor = hex;
    var dot = document.getElementById('iot-color-dot');
    if (dot) dot.style.background = hex;
    if (record) addRecentColor(hex);
  }

  function hsvToHex(h, s, v) {
    var c = v * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = v - c;
    var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
              h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + rgb.map(function (n) {
      var byte = Math.round((n + m) * 255);
      return (byte < 16 ? '0' : '') + byte.toString(16);
    }).join('');
  }

  function closeAllPopovers() {
    ['iot-pop-brush', 'iot-pop-toolbox', 'iot-pop-palette'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('iot-open');
    });
  }

  function updateToolbarHighlight() {
    var btns = document.querySelectorAll('#iot-toolbar .iot-tool-btn');
    for (var i = 0; i < btns.length; i++) {
      var act = btns[i].getAttribute('data-tool');
      var on = (act === tool) || (act === 'toolbox' && tool === 'shape');
      btns[i].classList.toggle('iot-on', on);
    }
  }

  function openBrushPopover() {
    var pop = document.getElementById('iot-pop-brush');
    if (!pop) return;
    var isOpen = pop.classList.contains('iot-open');
    closeAllPopovers();
    if (isOpen) return;

    if (tool === 'tape') {
      var defKw = IOT.getCharName();
      var curMs = IOT.settings.maskStyle || 'washi';
      pop.innerHTML =
        '<div class="iot-pop-title"><span>100% 不透字遮罩（跟随调色盘选色）</span></div>' +
        '<div class="iot-field-label"><span>选择遮罩花色样式</span></div>' +
        '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:10px;">' +
          MASK_STYLES.map(function (ms) {
            var active = ms.id === curMs ? ' iot-primary' : '';
            return '<button type="button" class="iot-pill-btn' + active + '" data-pick-mstyle="' + ms.id + '">' + ms.name + '</button>';
          }).join('') +
        '</div>' +
        '<div class="iot-field-label"><span>按词一键打码（空格分隔）</span></div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-tape-kw" style="flex:1;min-width:0;padding:6px 9px;font-size:12px;" placeholder="输入要遮住的词" value="' + defKw.replace(/"/g, '&quot;') + '"/>' +
          '<button type="button" class="iot-pill-btn iot-primary" id="iot-tape-auto-btn">贴上</button>' +
        '</div>';
      pop.classList.add('iot-open');

      pop.onclick = function (ev) {
        var mBtn = ev.target.closest('[data-pick-mstyle]');
        if (!mBtn) return;
        IOT.settings.maskStyle = mBtn.getAttribute('data-pick-mstyle');
        IOT.saveSettings();
        Array.prototype.forEach.call(pop.querySelectorAll('[data-pick-mstyle]'), function (b) {
          b.classList.toggle('iot-primary', b === mBtn);
        });
        IOT.toast('遮罩样式已切换：' + mBtn.textContent);
      };

      pop.querySelector('#iot-tape-auto-btn').addEventListener('click', function () {
        autoMaskKeywordsOnFloor(pop.querySelector('#iot-tape-kw').value);
      });
      return;
    }

    if (tool === 'pen') {
      var allBrushes = (IOT.tools && IOT.tools.getAllBrushes) ? IOT.tools.getAllBrushes() : [activeBrush];
      var curOp = Math.round((activeBrush.opacity || 1) * 100);
      var curDepth = Math.round((activeBrush.grainDepth || 0) * 100);

      pop.innerHTML =
        '<div class="iot-pop-title">' +
          '<span>写字笔刷快切</span>' +
          '<button type="button" class="iot-pill-btn" id="iot-open-brush-lab" style="padding:2px 8px;font-size:11px;">去工坊看波形调参</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:5px;margin-bottom:10px;">' +
          allBrushes.map(function (b) {
            var on = b.id === activeBrush.id ? ' iot-primary' : '';
            return '<button type="button" class="iot-pill-btn' + on + '" data-quick-brush="' + b.id + '" style="font-size:11.5px;padding:6px 6px;">' + b.name + '</button>';
          }).join('') +
        '</div>' +
        '<div class="iot-field-row">' +
          '<div class="iot-field-label"><span>笔触粗细</span><span id="iot-val-size">' + activeBrush.size + ' px</span></div>' +
          '<input type="range" class="iot-range" id="iot-rng-size" min="1.5" max="32" step="0.5" value="' + activeBrush.size + '"/>' +
        '</div>' +
        '<div class="iot-field-row">' +
          '<div class="iot-field-label"><span>墨水浓度</span><span id="iot-val-op">' + curOp + '%</span></div>' +
          '<input type="range" class="iot-range" id="iot-rng-op" min="15" max="100" step="2" value="' + curOp + '"/>' +
        '</div>' +
        '<div class="iot-field-row">' +
          '<div class="iot-field-label"><span>飞白颗粒感</span><span id="iot-val-dp">' + curDepth + '%</span></div>' +
          '<input type="range" class="iot-range" id="iot-rng-dp" min="0" max="96" step="4" value="' + curDepth + '"/>' +
        '</div>';

      pop.classList.add('iot-open');

      pop.querySelector('#iot-open-brush-lab').addEventListener('click', function () {
        closeAllPopovers();
        if (IOT.vault) IOT.vault.open('tools');
      });

      pop.onclick = function (ev) {
        var qb = ev.target.closest('[data-quick-brush]');
        if (!qb || !IOT.tools) return;
        var chosen = IOT.tools.getBrushById(qb.getAttribute('data-quick-brush'));
        applyBrushConfig(chosen);
        IOT.settings.activeBrushId = chosen.id;
        IOT.saveSettings();
        closeAllPopovers();
        openBrushPopover();
        IOT.toast('已换笔：' + chosen.name);
      };

      pop.querySelector('#iot-rng-size').addEventListener('input', function (e) {
        activeBrush.size = Number(e.target.value);
        pop.querySelector('#iot-val-size').textContent = activeBrush.size + ' px';
      });
      pop.querySelector('#iot-rng-op').addEventListener('input', function (e) {
        activeBrush.opacity = Number(e.target.value) / 100;
        pop.querySelector('#iot-val-op').textContent = e.target.value + '%';
      });
      pop.querySelector('#iot-rng-dp').addEventListener('input', function (e) {
        activeBrush.grainDepth = Number(e.target.value) / 100;
        pop.querySelector('#iot-val-dp').textContent = e.target.value + '%';
      });
      return;
    }

    var title = tool === 'highlighter' ? '水彩荧光笔设置' : '像素橡皮擦设置';
    var curSize = tool === 'highlighter' ? hiSize : eraserSize;
    var hiOpPct = Math.round(hiOpacity * 100);

    var html = '<div class="iot-pop-title"><span>' + title + '</span></div>' +
      '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>笔触粗细</span><span id="iot-val-size">' + curSize + ' px</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-size" min="2" max="48" step="1" value="' + curSize + '"/>' +
      '</div>';

    if (tool === 'highlighter') {
      html += '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>荧光透明度</span><span id="iot-val-op">' + hiOpPct + '%</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-op" min="10" max="85" step="2" value="' + hiOpPct + '"/>' +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;">' +
        '<input type="checkbox" id="iot-chk-straight" ' + (IOT.settings.autoStraighten ? 'checked' : '') + '/>' +
        '<span>水平自动拉直</span>' +
      '</label>';
    }

    pop.innerHTML = html;
    pop.classList.add('iot-open');

    pop.querySelector('#iot-rng-size').addEventListener('input', function (e) {
      var v = Number(e.target.value);
      pop.querySelector('#iot-val-size').textContent = v + ' px';
      if (tool === 'highlighter') hiSize = v;
      else eraserSize = v;
    });
    var rOp = pop.querySelector('#iot-rng-op');
    if (rOp) {
      rOp.addEventListener('input', function (e) {
        hiOpacity = Number(e.target.value) / 100;
        pop.querySelector('#iot-val-op').textContent = e.target.value + '%';
      });
    }
    var chk = pop.querySelector('#iot-chk-straight');
    if (chk) {
      chk.addEventListener('change', function () {
        IOT.settings.autoStraighten = !!chk.checked;
        IOT.saveSettings();
      });
    }
  }

  function renderToolboxPopover() {
    var tb = document.getElementById('iot-pop-toolbox');
    if (!tb) return;
    var shapes = [
      ['line', '直线重点'],
      ['wave', '波浪书线'],
      ['rect', '方框批注'],
      ['ellipse', '圆圈重点']
    ];
    tb.innerHTML =
      '<div class="iot-pop-title"><span>辅助工具与形状尺</span></div>' +
      '<button type="button" class="iot-pill-btn" id="iot-btn-eyedrop" style="width:100%;margin-bottom:10px;">' +
        IOT.svg('eyedropper', 15) + '<span>吸取画面涂鸦墨色</span>' +
      '</button>' +
      '<div class="iot-field-label"><span>点选几何形状</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:10px;">' +
        shapes.map(function (s) {
          var on = (tool === 'shape' && shapeType === s[0]) ? ' iot-primary' : '';
          return '<button type="button" class="iot-pill-btn' + on + '" data-shape="' + s[0] + '">' + s[1] + '</button>';
        }).join('') +
      '</div>' +
      '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>线条粗细</span><span id="iot-sh-sz">' + activeBrush.size + ' px</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-sh-sz" min="1" max="24" step="0.5" value="' + activeBrush.size + '"/>' +
      '</div>' +
      '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>波浪疏密 (波长)</span><span id="iot-sh-wl">' + shapeCfg.waveLen + '</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-sh-wl" min="6" max="32" step="1" value="' + shapeCfg.waveLen + '"/>' +
      '</div>' +
      '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>波浪起伏高度</span><span id="iot-sh-wa">' + shapeCfg.waveAmp + '</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-sh-wa" min="1.5" max="12" step="0.5" value="' + shapeCfg.waveAmp + '"/>' +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;">' +
        '<input type="checkbox" id="iot-chk-dash" ' + (shapeCfg.dashed ? 'checked' : '') + '/>' +
        '<span>使用手账虚线描边</span>' +
      '</label>';

    tb.querySelector('#iot-btn-eyedrop').addEventListener('click', startEyedropper);
    tb.querySelector('#iot-rng-sh-sz').addEventListener('input', function (e) {
      activeBrush.size = Number(e.target.value);
      tb.querySelector('#iot-sh-sz').textContent = activeBrush.size + ' px';
    });
    tb.querySelector('#iot-rng-sh-wl').addEventListener('input', function (e) {
      shapeCfg.waveLen = Number(e.target.value);
      tb.querySelector('#iot-sh-wl').textContent = shapeCfg.waveLen;
    });
    tb.querySelector('#iot-rng-sh-wa').addEventListener('input', function (e) {
      shapeCfg.waveAmp = Number(e.target.value);
      tb.querySelector('#iot-sh-wa').textContent = shapeCfg.waveAmp;
    });
    tb.querySelector('#iot-chk-dash').addEventListener('change', function (e) {
      shapeCfg.dashed = !!e.target.checked;
    });
  }

  function renderRecentColors() {
    var box = document.getElementById('iot-recent-row');
    if (!box) return;
    box.innerHTML = recentColors.map(function (c) {
      return '<button type="button" data-pick-hex="' + c + '" style="width:22px;height:22px;border-radius:50%;' +
        'border:1.5px solid rgba(255,255,255,0.45);background:' + c + ';cursor:pointer;padding:0;"></button>';
    }).join('');
  }

  function initPaletteCanvas() {
    var ring = document.getElementById('iot-wheel-ring');
    var sq = document.getElementById('iot-wheel-sq');
    if (!ring || !sq) return;

    var rCtx = ring.getContext('2d');
    for (var a = 0; a < 360; a++) {
      var s = (a - 0.8) * Math.PI / 180, e = (a + 1.2) * Math.PI / 180;
      rCtx.beginPath();
      rCtx.arc(85, 85, 82, s, e);
      rCtx.arc(85, 85, 62, e, s, true);
      rCtx.closePath();
      rCtx.fillStyle = 'hsl(' + a + ',100%,50%)';
      rCtx.fill();
    }

    function drawSq() {
      var sCtx = sq.getContext('2d');
      sCtx.clearRect(0, 0, 92, 92);
      sCtx.fillStyle = 'hsl(' + hsv.h + ',100%,50%)';
      sCtx.fillRect(0, 0, 92, 92);
      var gW = sCtx.createLinearGradient(0, 0, 92, 0);
      gW.addColorStop(0, '#fff'); gW.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = gW; sCtx.fillRect(0, 0, 92, 92);
      var gB = sCtx.createLinearGradient(0, 0, 0, 92);
      gB.addColorStop(0, 'rgba(0,0,0,0)'); gB.addColorStop(1, '#000');
      sCtx.fillStyle = gB; sCtx.fillRect(0, 0, 92, 92);

      var rDot = document.getElementById('iot-ring-cur');
      var sDot = document.getElementById('iot-sq-cur');
      var rad = hsv.h * Math.PI / 180;
      if (rDot) {
        rDot.style.left = (85 + 72 * Math.cos(rad)) + 'px';
        rDot.style.top = (85 + 72 * Math.sin(rad)) + 'px';
      }
      if (sDot) {
        sDot.style.left = (39 + hsv.s * 92) + 'px';
        sDot.style.top = (39 + (1 - hsv.v) * 92) + 'px';
      }
    }
    drawSq();

    var dragMode = null;
    function handleWheel(ev, commit) {
      var rRect = ring.getBoundingClientRect();
      var x = ev.clientX - rRect.left - 85;
      var y = ev.clientY - rRect.top - 85;
      if (dragMode === 'ring') {
        hsv.h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
      } else if (dragMode === 'sq') {
        var sRect = sq.getBoundingClientRect();
        hsv.s = IOT.clamp((ev.clientX - sRect.left) / sRect.width, 0, 1);
        hsv.v = 1 - IOT.clamp((ev.clientY - sRect.top) / sRect.height, 0, 1);
      }
      drawSq();
      setPenColor(hsvToHex(hsv.h, hsv.s, hsv.v), commit);
    }

    ring.parentNode.addEventListener('pointerdown', function (e) {
      var rect = ring.getBoundingClientRect();
      var dx = e.clientX - rect.left - 85, dy = e.clientY - rect.top - 85;
      var dist = Math.hypot(dx, dy);
      if (dist >= 58 && dist <= 86) dragMode = 'ring';
      else if (Math.abs(dx) <= 48 && Math.abs(dy) <= 48) dragMode = 'sq';
      else return;
      e.preventDefault();
      try { ring.parentNode.setPointerCapture(e.pointerId); } catch (err) {}
      handleWheel(e, false);
    });
    ring.parentNode.addEventListener('pointermove', function (e) {
      if (!dragMode) return;
      e.preventDefault();
      handleWheel(e, false);
    });
    ring.parentNode.addEventListener('pointerup', function (e) {
      if (!dragMode) return;
      handleWheel(e, true);
      dragMode = null;
    });
  }

  function startEyedropper() {
    closeAllPopovers();
    if (typeof window.EyeDropper === 'function') {
      (new window.EyeDropper()).open().then(function (res) {
        if (res && res.sRGBHex) {
          setPenColor(res.sRGBHex, true);
          IOT.toast('已吸取颜色 ' + res.sRGBHex);
        }
      }).catch(function () {});
      return;
    }

    if (pickerLayer) return;
    pickerLayer = document.createElement('div');
    pickerLayer.style.cssText = 'position:fixed;inset:0;z-index:2000008;touch-action:none;cursor:crosshair;';
    document.body.appendChild(pickerLayer);
    IOT.toast('请点按画面上的涂鸦线条吸取颜色');

    pickerLayer.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      pickerLayer.style.pointerEvents = 'none';
      var el = document.elementFromPoint(e.clientX, e.clientY);
      if (pickerLayer && pickerLayer.parentNode) pickerLayer.parentNode.removeChild(pickerLayer);
      pickerLayer = null;

      var mes = el && el.closest ? el.closest('#chat .mes') : null;
      var c = mes ? mes.querySelector('.iot-canvas') : null;
      if (!c) { IOT.toast('该位置无涂鸦墨迹'); return; }
      var rect = c.getBoundingClientRect();
      var px = IOT.clamp(Math.floor((e.clientX - rect.left) * c.width / rect.width), 0, c.width - 1);
      var py = IOT.clamp(Math.floor((e.clientY - rect.top) * c.height / rect.height), 0, c.height - 1);
      var d = c.getContext('2d').getImageData(px, py, 1, 1).data;
      if (d[3] < 10) { IOT.toast('透明空白处，保留原色'); return; }
      var hex = '#' + [d[0], d[1], d[2]].map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
      setPenColor(hex, true);
      IOT.toast('已吸取墨色 ' + hex.toUpperCase());
    });
  }

  /* =========================================================
     收藏去重 + IndexedDB 异步落盘真校验（不写入成功绝不虚报）
     ========================================================= */
  function stripRawTagsFallback(raw) {
    return String(raw || '')
      .replace(/\[(?:Title|Seq|Time|Loc|Card|Quote|Bg|Music|Status)[^\]]*\]/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .trim();
  }

  function extractFullFloorPayload(mes, mid) {
    var ctx = IOT.getCtx();
    var rawMes = '';
    var isUser = false;
    if (ctx && Array.isArray(ctx.chat) && ctx.chat[Number(mid)]) {
      var chatItem = ctx.chat[Number(mid)];
      rawMes = String(chatItem.mes || chatItem.content || '');
      isUser = !!chatItem.is_user;
    }

    var textEl = mes ? mes.querySelector('.mes_text') : null;
    var cleanCloneHtml = '';
    var visiblePreviewText = '';
    var origWidth = 0;

    if (textEl) {
      origWidth = Math.round(textEl.getBoundingClientRect().width || textEl.clientWidth || 0);
      var cloned = textEl.cloneNode(true);
      Array.prototype.forEach.call(cloned.querySelectorAll('.iot-canvas, .iot-mask-layer, .iot-text-layer'), function (n) {
        n.remove();
      });

      var liveFrames = textEl.querySelectorAll('iframe');
      var cloneFrames = cloned.querySelectorAll('iframe');
      for (var f = 0; f < Math.min(liveFrames.length, cloneFrames.length); f++) {
        try {
          var doc = liveFrames[f].contentDocument;
          if (doc && doc.documentElement) {
            cloneFrames[f].setAttribute('srcdoc', doc.documentElement.outerHTML);
          }
        } catch (e) {}
      }

      cleanCloneHtml = cloned.innerHTML;

      var textClone = cloned.cloneNode(true);
      Array.prototype.forEach.call(textClone.querySelectorAll('style, script, [style*="display: none"], [style*="display:none"], [hidden]'), function (h) {
        h.remove();
      });
      Array.prototype.forEach.call(textClone.querySelectorAll('details'), function (d) {
        d.setAttribute('open', 'open');
      });
      visiblePreviewText = stripRawTagsFallback(textClone.innerText || textClone.textContent || '');
    }

    if (!visiblePreviewText && rawMes) {
      visiblePreviewText = stripRawTagsFallback(rawMes);
    }

    return {
      rawMes: rawMes,
      isUser: isUser,
      origWidth: origWidth,
      text: visiblePreviewText.slice(0, 18000),
      htmlSnapshot: cleanCloneHtml.slice(0, 120000)
    };
  }

  function isDuplicateRawFloor(vault, chatId, mid, rawMes, cleanText) {
    var sig = String(rawMes || cleanText || '').trim().slice(0, 260);
    return vault.some(function (it) {
      if (it.type !== 'raw-floor') return false;
      if (String(it.chatId || '') !== String(chatId || '')) return false;
      if (String(it.mesId || '') !== String(mid || '')) return false;
      var oldSig = String(it.rawMes || it.text || '').trim().slice(0, 260);
      return oldSig === sig;
    });
  }

  async function captureFloorClip(mes, sourceTag) {
    if (!mes) return;
    var mid = mes.getAttribute('mesid') || '0';
    var payload = extractFullFloorPayload(mes, mid);
    var hasInk = hasFloorContent(mid);

    if (!payload.text && !hasInk && !payload.htmlSnapshot) {
      IOT.toast('该楼层没有可收藏的内容');
      return;
    }

    var vault = IOT.loadVault();
    var cid = IOT.getChatId() || '';

    if (!hasInk && isDuplicateRawFloor(vault, cid, mid, payload.rawMes, payload.text)) {
      IOT.toast('#' + mid + ' 楼相同内容已在藏笺夹中，无需重复收藏');
      return;
    }

    var senderEl = mes.querySelector('.name_text');
    var speaker = senderEl ? senderEl.textContent.trim() : IOT.getCharName();
    var fData = floorStore[String(mid)];

    var snapDataUrl = '';
    if (hasInk) {
      IOT.toast('正在定格原楼层手账画面...');
      snapDataUrl = await captureVisualFloorImage(mes, fData, 1.5, 'jpeg');
    }

    var defaultTitle = speaker + ' · #' + mid + '楼' + (hasInk ? '手账定格' : '藏笺');

    vault.unshift({
      id: 'clip_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      title: defaultTitle,
      type: hasInk ? 'annotated-floor' : (sourceTag || 'raw-floor'),
      charName: IOT.getCharName(),
      speaker: speaker,
      isUser: payload.isUser,
      chatId: cid,
      mesId: String(mid),
      origWidth: payload.origWidth || 0,
      rawMes: payload.rawMes,
      text: payload.text,
      htmlSnapshot: payload.htmlSnapshot,
      snapshotImg: snapDataUrl,
      strokes: fData ? clone(fData.strokes) : [],
      masks: fData ? clone(fData.masks) : [],
      texts: fData ? clone(fData.texts) : [],
      tags: [hasInk ? '定格作品' : '整层藏笺'],
      createdAt: Date.now()
    });

    var ok = await IOT.saveVaultAsync(vault);
    if (ok) {
      if (IOT.vault && IOT.vault.refresh) IOT.vault.refresh();
      IOT.toast('已收入藏笺夹：《' + defaultTitle + '》');
    }
  }

  async function collectFloorsByNumbers(midArray) {
    var ctx = IOT.getCtx();
    if (!ctx || !Array.isArray(ctx.chat) || !ctx.chat.length) {
      IOT.toast('当前未打开有效聊天记录');
      return { added: 0, skipped: 0, ok: false };
    }
    var vault = IOT.loadVault();
    var cid = IOT.getChatId() || '';
    var added = 0;
    var skipped = 0;

    midArray.forEach(function (mid) {
      var idx = Number(mid);
      if (!Number.isFinite(idx) || idx < 0 || idx >= ctx.chat.length) return;
      var msg = ctx.chat[idx];
      if (!msg) return;

      var domMes = document.querySelector('#chat .mes[mesid="' + idx + '"]');
      var rawStr = String(msg.mes || msg.content || '');
      var formattedHtml = rawStr;
      if (!domMes && typeof window.messageFormatting === 'function') {
        try { formattedHtml = window.messageFormatting(rawStr, msg.name, false, !!msg.is_user, null, {}, false); } catch (e) {}
      }

      var payload = domMes ? extractFullFloorPayload(domMes, idx) : {
        rawMes: rawStr,
        isUser: !!msg.is_user,
        origWidth: 0,
        text: stripRawTagsFallback(rawStr),
        htmlSnapshot: formattedHtml
      };
      if (!payload.text && !payload.htmlSnapshot) return;

      var fData = floorStore[String(idx)];
      var hasInk = hasFloorContent(idx);

      if (!hasInk && isDuplicateRawFloor(vault, cid, idx, payload.rawMes, payload.text)) {
        skipped++;
        return;
      }

      var speaker = msg.name || (msg.is_user ? '我' : IOT.getCharName());
      vault.unshift({
        id: 'clip_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 999),
        title: speaker + ' · #' + idx + '楼' + (hasInk ? '手账定格' : '藏笺'),
        type: hasInk ? 'annotated-floor' : 'raw-floor',
        charName: IOT.getCharName(),
        speaker: speaker,
        isUser: payload.isUser,
        chatId: cid,
        mesId: String(idx),
        origWidth: payload.origWidth || 0,
        rawMes: payload.rawMes,
        text: payload.text.slice(0, 18000),
        htmlSnapshot: payload.htmlSnapshot,
        snapshotImg: '',
        strokes: fData ? clone(fData.strokes) : [],
        masks: fData ? clone(fData.masks) : [],
        texts: fData ? clone(fData.texts) : [],
        tags: ['选楼藏笺'],
        createdAt: Date.now()
      });
      added++;
    });

    if (added > 0) {
      var ok = await IOT.saveVaultAsync(vault);
      if (!ok) return { added: 0, skipped: skipped, ok: false };
    }
    return { added: added, skipped: skipped, ok: true };
  }

  async function exportLiveFloorImage(mes) {
    if (!mes) { IOT.toast('未定位到要导出的楼层'); return; }
    var mid = mes.getAttribute('mesid') || '0';
    var fData = floorStore[String(mid)] || { strokes: [], masks: [], texts: [] };
    IOT.toast('正在合成 2.4x 超清无损 PNG 切图...');
    var url = await captureVisualFloorImage(mes, fData, 2.4, 'png');
    if (url && IOT.vault) {
      IOT.vault.showImageExportModal(url, IOT.getCharName() + '_#' + mid + '楼手账');
    } else {
      IOT.toast('切图生成受限，请先收藏至主馆查看');
    }
  }

  function startFloorPickMode() {
    if (drawing) exitDraw();
    pickFloorMode = true;
    var banner = document.getElementById('iot-pick-banner');
    if (banner) banner.style.display = 'flex';
    IOT.toast('请轻点任意一条你想收藏的聊天消息');
  }

  function stopFloorPickMode() {
    pickFloorMode = false;
    var banner = document.getElementById('iot-pick-banner');
    if (banner) banner.style.display = 'none';
  }

  function mountBrushUI() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-toolbar')) return;

    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<div id="iot-toolbar">' +
        '<button type="button" class="iot-tool-btn" data-tool="mouse" title="鼠标翻页/点遮罩自测">' + IOT.svg('cursor', 18) + '</button>' +
        '<div class="iot-sep"></div>' +
        '<button type="button" class="iot-tool-btn iot-on" data-tool="pen" title="写字笔刷(再点切碳笔/水彩/哥特笔)">' + IOT.svg('pen', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="highlighter" title="水彩荧光笔(再点调参)">' + IOT.svg('highlighter', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="text" title="T自由打字批注(内置20款名家字体)">' + IOT.svg('type', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="tape" title="不透字遮罩胶带(再点选4款花色/自动打码)">' + IOT.svg('tape', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="eraser" title="像素橡皮擦">' + IOT.svg('eraser', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="toolbox" title="辅助工具盒(吸色/波浪形状)">' + IOT.svg('toolbox', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="palette" title="色环调色盘"><span id="iot-color-dot" class="iot-color-dot" style="background:' + penColor + '"></span></button>' +
        '<div class="iot-sep"></div>' +
        '<button type="button" class="iot-tool-btn" data-act="undo" title="撤回">' + IOT.svg('undo', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="redo" title="重做">' + IOT.svg('redo', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="clip" title="1:1定格收藏本层">' + IOT.svg('bookmark', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="export" title="导出超清PNG切图">' + IOT.svg('image', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="clear" title="清空本层画布">' + IOT.svg('trash', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="exit" title="退出绘画">' + IOT.svg('close', 18) + '</button>' +
      '</div>' +

      '<div id="iot-pop-brush" class="iot-popover"></div>' +
      '<div id="iot-pop-toolbox" class="iot-popover"></div>' +

      '<div id="iot-pop-palette" class="iot-popover">' +
        '<div class="iot-pop-title"><span>色环调色盘</span></div>' +
        '<div style="position:relative;width:170px;height:170px;margin:0 auto 10px;touch-action:none;">' +
          '<canvas id="iot-wheel-ring" width="170" height="170" style="position:absolute;left:0;top:0;"></canvas>' +
          '<canvas id="iot-wheel-sq" width="92" height="92" style="position:absolute;left:39px;top:39px;border-radius:4px;"></canvas>' +
          '<div id="iot-ring-cur" style="position:absolute;width:11px;height:11px;border:2px solid #fff;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;box-shadow:0 0 2px #000;"></div>' +
          '<div id="iot-sq-cur" style="position:absolute;width:11px;height:11px;border:2px solid #fff;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;box-shadow:0 0 2px #000;"></div>' +
        '</div>' +
        '<div class="iot-field-label"><span>最近记忆色</span></div>' +
        '<div id="iot-recent-row" style="display:flex;flex-wrap:wrap;gap:6px;"></div>' +
      '</div>' +

      '<div id="iot-quote-pill">' + IOT.svg('bookmark', 14) + '<span>摘录此句</span></div>' +
      '<div id="iot-pick-banner"><span>请轻点要收藏的聊天楼层</span><button type="button" class="iot-pill-btn" id="iot-cancel-pick">取消</button></div>';

    while (wrap.firstChild) root.appendChild(wrap.firstChild);

    loadRecentColors();
    renderRecentColors();
    initPaletteCanvas();

    document.getElementById('iot-toolbar').addEventListener('click', function (e) {
      var tBtn = e.target.closest('[data-tool]');
      if (tBtn) {
        var nextTool = tBtn.getAttribute('data-tool');
        if (nextTool === 'toolbox') {
          var tb = document.getElementById('iot-pop-toolbox');
          var wasOpen = tb.classList.contains('iot-open');
          closeAllPopovers();
          if (!wasOpen) {
            renderToolboxPopover();
            tb.classList.add('iot-open');
          }
          return;
        }
        if (tool === nextTool && (nextTool === 'pen' || nextTool === 'highlighter' || nextTool === 'eraser' || nextTool === 'tape')) {
          openBrushPopover();
          return;
        }
        tool = nextTool;
        if (tool === 'text') IOT.toast('打字模式：轻点消息任意位置即可放置名家字体批注');
        document.body.classList.toggle('iot-drawing-lock', drawing && tool !== 'mouse');
        closeAllPopovers();
        updateToolbarHighlight();
        updateAllCanvasPointerState();
        return;
      }

      var aBtn = e.target.closest('[data-act]');
      if (!aBtn) return;
      var act = aBtn.getAttribute('data-act');

      if (act === 'palette') {
        var pal = document.getElementById('iot-pop-palette');
        var open = pal.classList.contains('iot-open');
        closeAllPopovers();
        if (!open) pal.classList.add('iot-open');
      } else if (act === 'undo') {
        doUndo();
      } else if (act === 'redo') {
        doRedo();
      } else if (act === 'clip') {
        var targetMes = getActiveOrCenterMes();
        if (targetMes) captureFloorClip(targetMes, 'annotated-floor');
      } else if (act === 'export') {
        exportLiveFloorImage(getActiveOrCenterMes());
      } else if (act === 'clear') {
        clearCurrentFloorOnly();
      } else if (act === 'exit') {
        saveChatGraffiti(true);
        exitDraw();
      }
    });

    document.getElementById('iot-pop-toolbox').addEventListener('click', function (e) {
      var sb = e.target.closest('[data-shape]');
      if (!sb) return;
      shapeType = sb.getAttribute('data-shape');
      tool = 'shape';
      document.body.classList.add('iot-drawing-lock');
      renderToolboxPopover();
      updateToolbarHighlight();
      updateAllCanvasPointerState();
      IOT.toast('已切换形状，可在面板调节波浪与虚线');
    });

    document.getElementById('iot-pop-palette').addEventListener('click', function (e) {
      var hexBtn = e.target.closest('[data-pick-hex]');
      if (!hexBtn) return;
      setPenColor(hexBtn.getAttribute('data-pick-hex'), true);
    });

    document.getElementById('iot-cancel-pick').addEventListener('click', stopFloorPickMode);
  }

  function getActiveOrCenterMes() {
    if (activeMid !== null) {
      var found = document.querySelector('#chat .mes[mesid="' + activeMid + '"]');
      if (found) return found;
    }
    var midEl = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    if (midEl && midEl.closest) {
      var m = midEl.closest('#chat .mes');
      if (m) return m;
    }
    var all = document.querySelectorAll('#chat .mes');
    return all.length ? all[all.length - 1] : null;
  }

  function doUndo() {
    var mes = getActiveOrCenterMes();
    var mid = mes ? mes.getAttribute('mesid') : activeMid;
    if (mid === null || !undoStacks[mid] || !undoStacks[mid].length) {
      IOT.toast('当前楼层没有可撤回的操作');
      return;
    }
    if (!redoStacks[mid]) redoStacks[mid] = [];
    redoStacks[mid].push(clone(ensureFloor(mid)));
    floorStore[mid] = undoStacks[mid].pop();
    redrawFloor(mid);
    scheduleAutoSave();
  }

  function doRedo() {
    var mes = getActiveOrCenterMes();
    var mid = mes ? mes.getAttribute('mesid') : activeMid;
    if (mid === null || !redoStacks[mid] || !redoStacks[mid].length) {
      IOT.toast('没有可重做的操作');
      return;
    }
    if (!undoStacks[mid]) undoStacks[mid] = [];
    undoStacks[mid].push(clone(ensureFloor(mid)));
    floorStore[mid] = redoStacks[mid].pop();
    redrawFloor(mid);
    scheduleAutoSave();
  }

  function clearCurrentFloorOnly() {
    var mes = getActiveOrCenterMes();
    var mid = mes ? mes.getAttribute('mesid') : null;
    if (mid === null || !hasFloorContent(mid)) {
      IOT.toast('当前楼层本身就是干净的');
      return;
    }
    if (clearConfirmMid !== mid) {
      clearConfirmMid = mid;
      clearTimeout(clearConfirmTimer);
      clearConfirmTimer = setTimeout(function () { clearConfirmMid = null; }, 3000);
      IOT.toast('再点一次清空键，确认清空 #' + mid + ' 楼涂鸦与文字签');
      return;
    }
    clearConfirmMid = null;
    pushUndo(mid);
    floorStore[mid] = { strokes: [], masks: [], texts: [] };
    redrawFloor(mid);
    scheduleAutoSave();
    IOT.toast('已清空 #' + mid + ' 楼画布');
  }

  function clearFloorByMid(mid) {
    var key = String(mid);
    if (!floorStore[key]) return;
    pushUndo(key);
    delete floorStore[key];
    redrawFloor(key);
    saveChatGraffiti(true);
  }

  function enterDraw() {
    stopFloorPickMode();
    drawing = true;
    if (tool === 'mouse') tool = 'pen';
    document.body.classList.add('iot-drawing-lock');
    var fab = document.getElementById('iot-fab');
    if (fab) fab.style.display = 'none';
    var bar = document.getElementById('iot-toolbar');
    if (bar) bar.classList.add('iot-show');
    updateToolbarHighlight();

    var messages = document.querySelectorAll('#chat .mes');
    for (var i = 0; i < messages.length; i++) ensureFloorDOM(messages[i]);
  }

  function exitDraw() {
    drawing = false;
    document.body.classList.remove('iot-drawing-lock');
    closeAllPopovers();
    removeDraftCanvas();
    var bar = document.getElementById('iot-toolbar');
    if (bar) bar.classList.remove('iot-show');
    var fab = document.getElementById('iot-fab');
    if (fab && IOT.settings.showFab) fab.style.display = 'flex';
    updateAllCanvasPointerState();
  }

  function restoreVisibleFloors() {
    var messages = document.querySelectorAll('#chat .mes');
    for (var i = 0; i < messages.length; i++) {
      var mid = messages[i].getAttribute('mesid');
      if (mid !== null && hasFloorContent(mid)) {
        var host = messages[i].querySelector('.mes_text');
        var existingCanvas = host ? host.querySelector('.iot-canvas') : null;
        ensureFloorDOM(messages[i]);
        if (!existingCanvas) redrawFloor(mid);
      } else if (drawing) {
        ensureFloorDOM(messages[i]);
      }
    }
  }

  function bindGlobalInteractions() {
    var chatRoot = document.getElementById('chat');
    if (chatRoot) {
      ['touchstart', 'touchmove', 'touchend'].forEach(function (evName) {
        chatRoot.addEventListener(evName, function (ev) {
          if (drawing && tool !== 'mouse') ev.stopPropagation();
        }, { passive: true });
      });
    }

    document.addEventListener('click', function (e) {
      var strip = e.target.closest('.iot-mask-strip');
      if (strip && (!drawing || tool === 'mouse')) {
        e.stopPropagation();
        strip.classList.toggle('iot-revealed');
        var mes = strip.closest('.mes');
        var mid = mes ? mes.getAttribute('mesid') : null;
        var maskId = strip.getAttribute('data-mask-id');
        if (mid !== null && floorStore[mid]) {
          var found = floorStore[mid].masks.find(function (m) { return m.id === maskId; });
          if (found) {
            found.revealed = strip.classList.contains('iot-revealed');
            scheduleAutoSave();
          }
        }
        return;
      }

      if (pickFloorMode) {
        var pickedMes = e.target.closest('#chat .mes');
        if (pickedMes) {
          e.preventDefault();
          e.stopPropagation();
          stopFloorPickMode();
          captureFloorClip(pickedMes, 'raw-floor');
        }
      }
    }, true);

    var pendingQuote = null;
    document.addEventListener('selectionchange', function () {
      var pill = document.getElementById('iot-quote-pill');
      if (!pill) return;
      if (drawing && tool !== 'mouse') { pill.style.display = 'none'; return; }
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed) { pill.style.display = 'none'; return; }
      var txt = sel.toString().trim();
      if (txt.length < 2) { pill.style.display = 'none'; return; }
      var anchor = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
      var mes = anchor && anchor.closest ? anchor.closest('#chat .mes') : null;
      if (!mes) { pill.style.display = 'none'; return; }

      var range = sel.getRangeAt(0);
      var rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) return;

      pendingQuote = {
        text: txt,
        mid: mes.getAttribute('mesid') || '0',
        speaker: (mes.querySelector('.name_text') || {}).textContent || IOT.getCharName()
      };
      pill.style.left = IOT.clamp(rect.left + rect.width / 2 - 48, 10, window.innerWidth - 110) + 'px';
      pill.style.top = Math.max(12, rect.top - 38) + 'px';
      pill.style.display = 'flex';
    });

    document.addEventListener('click', async function (e) {
      var qPill = e.target.closest('#iot-quote-pill');
      if (!qPill || !pendingQuote) return;
      e.stopPropagation();
      var quoteSnap = pendingQuote;
      pendingQuote = null;
      qPill.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();

      var vault = IOT.loadVault();
      vault.unshift({
        id: 'quote_' + Date.now(),
        title: quoteSnap.speaker.trim() + ' · 金句摘录',
        type: 'quote',
        charName: IOT.getCharName(),
        speaker: quoteSnap.speaker.trim(),
        chatId: IOT.getChatId() || '',
        mesId: String(quoteSnap.mid),
        text: quoteSnap.text,
        strokes: [],
        masks: [],
        texts: [],
        tags: ['单句闪卡'],
        createdAt: Date.now()
      });
      var ok = await IOT.saveVaultAsync(vault);
      if (ok) IOT.toast('佳句已摘录至藏笺夹');
    });

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(function (entries) {
        entries.forEach(function (entry) {
          var host = entry.target;
          var c = host.querySelector('.iot-canvas');
          var mes = host.closest('.mes');
          if (!c || !mes || gesture) return;
          var mid = mes.getAttribute('mesid');
          if (syncCanvasResolution(c, host) && mid !== null && hasFloorContent(mid)) {
            redrawFloor(mid);
          }
        });
      });
    }

    if (chatRoot) {
      var healTimer = null;
      var mo = new MutationObserver(function () {
        clearTimeout(healTimer);
        healTimer = setTimeout(restoreVisibleFloors, 120);
      });
      mo.observe(chatRoot, { childList: true, subtree: true });
    }

    try {
      var ctx = IOT.getCtx();
      var evSrc = (ctx && ctx.eventSource) || window.eventSource;
      var evTypes = (ctx && ctx.event_types) || window.event_types;
      var chatEvt = evTypes && (evTypes.CHAT_CHANGED || evTypes.CHATLOADED);
      if (evSrc && chatEvt) {
        evSrc.on(chatEvt, function () {
          if (drawing) exitDraw();
          loadChatGraffiti();
          setTimeout(function () {
            var all = document.querySelectorAll('#chat .mes');
            for (var i = 0; i < all.length; i++) {
              var mid = all[i].getAttribute('mesid');
              if (mid !== null && hasFloorContent(mid)) redrawFloor(mid);
            }
          }, 200);
        });
      }
    } catch (e) {}
  }

  IOT.brush = {
    init: function () {
      if (IOT.tools && IOT.tools.getBrushById) {
        applyBrushConfig(IOT.tools.getBrushById(IOT.settings.activeBrushId));
      }
      mountBrushUI();
      loadChatGraffiti();
      var all = document.querySelectorAll('#chat .mes');
      for (var i = 0; i < all.length; i++) {
        var mid = all[i].getAttribute('mesid');
        if (mid !== null && hasFloorContent(mid)) redrawFloor(mid);
      }
      bindGlobalInteractions();
    },
    enterDraw: enterDraw,
    exitDraw: exitDraw,
    applyBrushConfig: applyBrushConfig,
    getPenColor: function () { return penColor; },
    getFontFamilyById: getFontFamilyById,
    startFloorPickMode: startFloorPickMode,
    collectFloorsByNumbers: collectFloorsByNumbers,
    captureVisualFloorImage: captureVisualFloorImage,
    renderStrokeOnCtx: renderStrokeOnCtx,
    renderOverlayLayersInto: renderOverlayLayersInto,
    stripRawTagsFallback: stripRawTagsFallback,
    getUsedFloors: function () {
      return Object.keys(floorStore).filter(hasFloorContent);
    },
    clearFloorByMid: clearFloorByMid
  };

})();
