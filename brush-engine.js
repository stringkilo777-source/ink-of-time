(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var MAX_UNDO = 15;
  var drawing = false;
  var pickFloorMode = false;
  var tool = 'pen'; // mouse | pen | highlighter | tape | eraser | shape
  var shapeType = 'line'; // line | wave | rect | ellipse

  var penColor = '#ff859d';
  var penSize = 3.5;
  var penOpacity = 1;
  var penStreamline = 0.42; // 画世界流线防抖牵引系数

  var hiSize = 18;
  var hiOpacity = 0.34;
  var eraserSize = 18;

  var hsv = { h: 348, s: 0.48, v: 1 };
  var recentColors = [];

  /* 聊天级楼层数据：{ [mesid]: { strokes: [], masks: [] } } */
  var floorStore = {};
  var undoStacks = {};
  var redoStacks = {};
  var activeMid = null;
  var clearConfirmMid = null;
  var clearConfirmTimer = null;

  /* 绘图手势与增量预览层（不隐藏底层原画布，彻底根治旧版灰屏/闪烁） */
  var gesture = null;
  var draftCanvas = null;
  var resizeObs = null;

  /* 取色器状态 */
  var pickerLayer = null;

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function ensureFloor(mid) {
    var key = String(mid);
    if (!floorStore[key]) floorStore[key] = { strokes: [], masks: [] };
    if (!Array.isArray(floorStore[key].strokes)) floorStore[key].strokes = [];
    if (!Array.isArray(floorStore[key].masks)) floorStore[key].masks = [];
    return floorStore[key];
  }

  function hasFloorContent(mid) {
    var f = floorStore[String(mid)];
    return !!(f && ((f.strokes && f.strokes.length) || (f.masks && f.masks.length)));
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

  /* ---------- 聊天级持久化（兼容旧版 st-graffiti 数据无缝继承） ---------- */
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
          masks: Array.isArray(item.masks) ? item.masks : []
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
      IOT.toast('楼层涂鸦已超上限 (' + count + '/' + IOT.MAX_FLOORS + ')，建议先收藏进主馆再清理旧楼层', 3600);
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

    /* 严格执行交底文档：多方法保存链依次全试一遍，不提前 break */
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
    try { if (typeof window.saveMetadataDebounced === 'function') { window.saveMetadataDebounced(); } } catch (e) {}

    if (!silent) {
      if (savedChat || savedLocal) {
        IOT.toast('墨迹已落盘 (' + count + '/' + IOT.MAX_FLOORS + ' 层)');
      } else {
        IOT.toast('暂存当前页成功，未检测到聊天ID');
      }
    }
    return true;
  }

  /* ---------- 《画世界》手感：流线防抖 + 二次贝塞尔丝滑笔锋 ---------- */
  function renderStrokeOnCtx(ctx, w, h, stroke) {
    if (!stroke || !Array.isArray(stroke.points) || !stroke.points.length) return;
    var pts = stroke.points.map(function (p) {
      return { x: p.x * w, y: p.y * h, w: typeof p.w === 'number' ? p.w : 1 };
    });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var isEraser = stroke.tool === 'eraser';
    var isHi = stroke.tool === 'highlighter' || stroke.brushType === 'highlighter';
    var baseSize = stroke.size || 3.5;
    var alpha = isEraser ? 1 : (typeof stroke.opacity === 'number' ? stroke.opacity : (isHi ? 0.34 : 1));

    ctx.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = isEraser ? '#000000' : (stroke.color || '#ff859d');
    ctx.fillStyle = ctx.strokeStyle;

    /* 荧光笔 / 橡皮 / 几何形状：单路径一次成型，绝不重复叠黑糊字 */
    if (isHi || isEraser || stroke.tool === 'shape') {
      ctx.lineWidth = baseSize;
      if ( isHi ) ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      } else if (stroke.tool === 'shape') {
        for (var s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
      } else {
        for (var i = 1; i < pts.length - 1; i++) {
          var mx = (pts[i].x + pts[i + 1].x) / 2;
          var my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    /* 勾线钢笔：分段可变笔锋 + 二次贝塞尔圆润过渡 */
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, Math.max(0.8, baseSize * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    var prevMidX = pts[0].x;
    var prevMidY = pts[0].y;
    for (var j = 1; j < pts.length; j++) {
      var midX = j < pts.length - 1 ? (pts[j].x + pts[j + 1].x) / 2 : pts[j].x;
      var midY = j < pts.length - 1 ? (pts[j].y + pts[j + 1].y) / 2 : pts[j].y;
      ctx.beginPath();
      ctx.lineWidth = Math.max(0.75, baseSize * pts[j].w);
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(pts[j].x, pts[j].y, midX, midY);
      ctx.stroke();
      prevMidX = midX;
      prevMidY = midY;
    }
    ctx.restore();
  }

  /* 标准几何形状生成（波浪线采用固定精致书本振幅，不随长度暴涨） */
  function buildShapePoints(mode, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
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
      var waveLen = 14;
      var amp = 3.2;
      var steps = Math.max(12, Math.ceil(len / 2.5));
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

  /* ---------- 楼层画布与记忆遮罩胶带 DOM 挂载 ---------- */
  function syncCanvasResolution(canvas, host) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cw = Math.max(10, host.clientWidth);
    var ch = Math.max(10, host.clientHeight);
    var targetW = Math.round(cw * dpr);
    var targetH = Math.round(ch * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      return true;
    }
    return false;
  }

  function redrawFloor(mid) {
    var mes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    if (!mes) return;
    var host = mes.querySelector('.mes_text');
    if (!host) return;
    var data = floorStore[String(mid)];

    if (!data || (!data.strokes.length && !data.masks.length)) {
      var oldC = host.querySelector('.iot-canvas');
      if (oldC) oldC.getContext('2d').clearRect(0, 0, oldC.width, oldC.height);
      var oldM = host.querySelector('.iot-mask-layer');
      if (oldM) oldM.innerHTML = '';
      return;
    }

    var bundle = ensureFloorDOM(mes);
    if (!bundle) return;

    var ctx = bundle.canvas.getContext('2d');
    ctx.clearRect(0, 0, bundle.canvas.width, bundle.canvas.height);
    for (var i = 0; i < data.strokes.length; i++) {
      renderStrokeOnCtx(ctx, bundle.canvas.width, bundle.canvas.height, data.strokes[i]);
    }

    bundle.maskLayer.innerHTML = '';
    data.masks.forEach(function (m) {
      var strip = document.createElement('div');
      strip.className = 'iot-mask-strip' + (m.revealed ? ' iot-revealed' : '');
      strip.setAttribute('data-mask-id', m.id);
      strip.style.left = (m.x * 100).toFixed(2) + '%';
      strip.style.top = (m.y * 100).toFixed(2) + '%';
      strip.style.width = (m.w * 100).toFixed(2) + '%';
      strip.style.height = (m.h * 100).toFixed(2) + '%';
      if (m.color) strip.style.background = m.color;
      bundle.maskLayer.appendChild(strip);
    });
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

    var active = drawing && tool !== 'mouse';
    canvas.classList.toggle('iot-active', active);
    return { canvas: canvas, maskLayer: maskLayer, mid: mid, host: host };
  }

  function updateAllCanvasPointerState() {
    var active = drawing && tool !== 'mouse';
    var list = document.querySelectorAll('#chat .iot-canvas');
    for (var i = 0; i < list.length; i++) {
      list[i].classList.toggle('iot-active', active);
    }
  }

  function removeDraftCanvas() {
    if (draftCanvas && draftCanvas.parentNode) {
      draftCanvas.parentNode.removeChild(draftCanvas);
    }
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
    canvas.addEventListener('pointerdown', function (e) {
      if (!drawing || tool === 'mouse' || pickerLayer) return;
      if (gesture) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      var mes = canvas.closest('.mes');
      if (!mes) return;
      var mid = mes.getAttribute('mesid');
      if (mid === null) return;

      /* 新楼层下笔前检查 10 层上限 */
      if (!hasFloorContent(mid) && countUsedFloors() >= IOT.MAX_FLOORS) {
        IOT.toast('已达 ' + IOT.MAX_FLOORS + ' 层上限！请先将旧楼层收进主馆并清空画布', 3400);
        return;
      }

      e.preventDefault();
      closeAllPopovers();
      activeMid = String(mid);

      var host = canvas.parentNode;
      if (syncCanvasResolution(canvas, host)) redrawFloor(mid);

      var pos = getCanvasPos(canvas, e);

      /* 橡皮擦支持点擦除遮罩胶带 */
      if (tool === 'eraser') {
        var fData = ensureFloor(mid);
        for (var m = fData.masks.length - 1; m >= 0; m--) {
          var mk = fData.masks[m];
          if (pos.nx >= mk.x && pos.nx <= mk.x + mk.w && pos.ny >= mk.y && pos.ny <= mk.y + mk.h) {
            pushUndo(mid);
            fData.masks.splice(m, 1);
            redrawFloor(mid);
            IOT.toast('已擦除一条遮罩胶带');
            return;
          }
        }
      }

      /* 建立顶层轻量预览画布（绝不把原画布透明度置0） */
      removeDraftCanvas();
      draftCanvas = document.createElement('canvas');
      draftCanvas.className = 'iot-canvas';
      draftCanvas.width = canvas.width;
      draftCanvas.height = canvas.height;
      draftCanvas.style.zIndex = '12';
      if (tool !== 'eraser') host.appendChild(draftCanvas);

      gesture = {
        pointerId: e.pointerId,
        canvas: canvas,
        mid: String(mid),
        tool: tool,
        startX: pos.x,
        startY: pos.y,
        startNX: pos.nx,
        startNY: pos.ny,
        lastSmoothX: pos.x,
        lastSmoothY: pos.y,
        lastTime: performance.now(),
        lastWidthFactor: 1.05,
        stroke: {
          tool: tool,
          shapeMode: shapeType,
          color: penColor,
          size: (tool === 'highlighter' ? hiSize : (tool === 'eraser' ? eraserSize : penSize)) * (canvas.width / Math.max(1, host.clientWidth)),
          opacity: tool === 'highlighter' ? hiOpacity : (tool === 'eraser' ? 1 : penOpacity),
          points: [{ x: pos.nx, y: pos.ny, w: 1.05 }]
        }
      };

      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!gesture || gesture.pointerId !== e.pointerId || gesture.canvas !== canvas) return;
      e.preventDefault();

      var pos = getCanvasPos(canvas, e);
      var dCtx = draftCanvas ? draftCanvas.getContext('2d') : null;

      /* 1. 记忆遮罩胶带拖拽预览 */
      if (gesture.tool === 'tape') {
        if (dCtx) {
          dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
          var rx = Math.min(gesture.startX, pos.x);
          var ry = Math.min(gesture.startY, pos.y);
          var rw = Math.max(12, Math.abs(pos.x - gesture.startX));
          var rh = Math.max(18, Math.abs(pos.y - gesture.startY) || 24 * (canvas.width / 320));
          dCtx.fillStyle = 'rgba(255, 133, 157, 0.72)';
          dCtx.fillRect(rx, ry - (Math.abs(pos.y - gesture.startY) < 8 ? rh / 2 : 0), rw, rh);
        }
        gesture.endNX = pos.nx;
        gesture.endNY = pos.ny;
        return;
      }

      /* 2. 几何形状预览 */
      if (gesture.tool === 'shape') {
        var sPts = buildShapePoints(shapeType, gesture.startX, gesture.startY, pos.x, pos.y);
        gesture.stroke.points = sPts.map(function (p) {
          return { x: p.x / canvas.width, y: p.y / canvas.height, w: 1 };
        });
        if (dCtx) {
          dCtx.clearRect(0, 0, draftCanvas.width, draftCanvas.height);
          renderStrokeOnCtx(dCtx, draftCanvas.width, draftCanvas.height, gesture.stroke);
        }
        return;
      }

      /* 3. 荧光笔自动直线吸附模式 */
      if (gesture.tool === 'highlighter' && IOT.settings.autoStraighten) {
        var lockY = Math.abs(pos.y - gesture.startY) < 18 ? gesture.startY : pos.y;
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

      /* 4. 《画世界》流线防抖牵引 + 速度感应收尖笔锋 */
      var rope = gesture.tool === 'pen' ? penStreamline : 0.18;
      var sx = gesture.lastSmoothX + (pos.x - gesture.lastSmoothX) * (1 - rope);
      var sy = gesture.lastSmoothY + (pos.y - gesture.lastSmoothY) * (1 - rope);
      var dist = Math.hypot(sx - gesture.lastSmoothX, sy - gesture.lastSmoothY);
      if (dist < 0.8) return;

      var now = performance.now();
      var dt = Math.max(4, now - gesture.lastTime);
      var speed = dist / dt; // px/ms
      var targetW = IOT.clamp(1.18 - speed * 0.24, 0.42, 1.18);
      if (e.pointerType === 'pen' && e.pressure > 0) {
        targetW = IOT.clamp(0.35 + e.pressure * 0.95, 0.35, 1.3);
      }
      var smoothW = gesture.lastWidthFactor * 0.65 + targetW * 0.35;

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
        /* 橡皮擦直接在主画布实时擦除，所见即所得 */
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
        var w = Math.max(0.06, x2 - x1);
        var h = y2 - y1;
        var hostH = Math.max(40, canvas.parentNode.clientHeight);
        if (h < 0.025) {
          var defH = Math.min(0.25, 24 / hostH);
          y1 = IOT.clamp(g.startNY - defH / 2, 0, 1 - defH);
          h = defH;
        }
        pushUndo(g.mid);
        floor.masks.push({
          id: 'm_' + Date.now() + '_' + Math.floor(Math.random() * 999),
          x: Number(x1.toFixed(4)),
          y: Number(y1.toFixed(4)),
          w: Number(Math.min(1 - x1, w).toFixed(4)),
          h: Number(Math.min(1 - y1, h).toFixed(4)),
          revealed: false
        });
        redrawFloor(g.mid);
        IOT.toast('已贴上记忆遮罩（鼠标模式或退出后点击可显隐）');
        return;
      }

      /* 钢笔收笔微出锋点缀 */
      if (g.tool === 'pen' && g.stroke.points.length >= 3) {
        var lastPt = g.stroke.points[g.stroke.points.length - 1];
        lastPt.w = Number(Math.max(0.32, lastPt.w * 0.65).toFixed(3));
      }

      pushUndo(g.mid);
      /* 坐标保留 4 位小数，大幅压缩 JSON 体积，防 TT 爆存储 */
      g.stroke.points = g.stroke.points.map(function (p) {
        return {
          x: Number(p.x.toFixed(4)),
          y: Number(p.y.toFixed(4)),
          w: p.w
        };
      });
      g.stroke.size = Number(g.stroke.size.toFixed(2));
      floor.strokes.push(g.stroke);
      redrawFloor(g.mid);
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', function () {
      var mid = gesture ? gesture.mid : null;
      gesture = null;
      removeDraftCanvas();
      if (mid !== null) redrawFloor(mid);
    });
  }

  /* ---------- 左侧工具栏、弹出面板与色环挂载 ---------- */
  function loadRecentColors() {
    try {
      var arr = JSON.parse(localStorage.getItem('iot_recent_colors') || '[]');
      if (Array.isArray(arr)) recentColors = arr.slice(0, 8);
    } catch (e) {}
    if (!recentColors.length) {
      recentColors = ['#ff859d', '#ffd166', '#7bdff2', '#b2f7ef', '#cdb4db', '#ffffff', '#ff4d6d', '#2b2d42'];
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

    var title = tool === 'highlighter' ? '水彩荧光笔设置' : (tool === 'eraser' ? '像素橡皮擦设置' : '《画世界》勾线钢笔');
    var curSize = tool === 'highlighter' ? hiSize : (tool === 'eraser' ? eraserSize : penSize);
    var curOp = Math.round((tool === 'highlighter' ? hiOpacity : penOpacity) * 100);

    var html = '<div class="iot-pop-title"><span>' + title + '</span></div>' +
      '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>笔触粗细</span><span id="iot-val-size">' + curSize + ' px</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-size" min="1" max="48" step="0.5" value="' + curSize + '"/>' +
      '</div>';

    if (tool !== 'eraser') {
      html += '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>墨水浓度</span><span id="iot-val-op">' + curOp + '%</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-op" min="10" max="100" step="2" value="' + curOp + '"/>' +
      '</div>';
    }

    if (tool === 'pen') {
      var ropePct = Math.round(penStreamline * 100);
      html += '<div class="iot-field-row">' +
        '<div class="iot-field-label"><span>流线防抖牵引</span><span id="iot-val-rope">' + ropePct + '%</span></div>' +
        '<input type="range" class="iot-range" id="iot-rng-rope" min="0" max="75" step="5" value="' + ropePct + '"/>' +
      '</div>';
    }

    if (tool === 'highlighter') {
      html += '<label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;margin-top:6px;">' +
        '<input type="checkbox" id="iot-chk-straight" ' + (IOT.settings.autoStraighten ? 'checked' : '') + '/>' +
        '<span>水平自动拉直（手抖救星）</span>' +
      '</label>';
    }

    pop.innerHTML = html;
    pop.classList.add('iot-open');

    var rngSize = pop.querySelector('#iot-rng-size');
    rngSize.addEventListener('input', function () {
      var v = Number(rngSize.value);
      pop.querySelector('#iot-val-size').textContent = v + ' px';
      if (tool === 'highlighter') hiSize = v;
      else if (tool === 'eraser') eraserSize = v;
      else penSize = v;
    });

    var rngOp = pop.querySelector('#iot-rng-op');
    if (rngOp) {
      rngOp.addEventListener('input', function () {
        var v = Number(rngOp.value);
        pop.querySelector('#iot-val-op').textContent = v + '%';
        if (tool === 'highlighter') hiOpacity = v / 100;
        else penOpacity = v / 100;
      });
    }

    var rngRope = pop.querySelector('#iot-rng-rope');
    if (rngRope) {
      rngRope.addEventListener('input', function () {
        var v = Number(rngRope.value);
        pop.querySelector('#iot-val-rope').textContent = v + '%';
        penStreamline = v / 100;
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

  /* 屏幕画布吸色器 */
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

    /* 安卓 WebView 原生吸管降级：点按涂鸦像素直接取色 */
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

  /* ---------- 收藏本层 / 点选藏楼 / 划句摘录 ---------- */
  function captureFloorClip(mes, sourceTag) {
    if (!mes) return;
    var mid = mes.getAttribute('mesid') || '0';
    var textEl = mes.querySelector('.mes_text');
    var rawText = textEl ? (textEl.innerText || '').trim() : '';
    if (!rawText && !hasFloorContent(mid)) {
      IOT.toast('该楼层没有可收藏的内容');
      return;
    }

    var senderEl = mes.querySelector('.name_text');
    var speaker = senderEl ? senderEl.textContent.trim() : IOT.getCharName();
    var canvas = textEl ? textEl.querySelector('.iot-canvas') : null;
    var thumbData = '';
    var fData = floorStore[String(mid)];

    if (canvas && hasFloorContent(mid)) {
      try { thumbData = canvas.toDataURL('image/png'); } catch (e) {}
    }

    var vault = IOT.loadVault();
    vault.unshift({
      id: 'clip_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      type: hasFloorContent(mid) ? 'annotated-floor' : (sourceTag || 'raw-floor'),
      charName: IOT.getCharName(),
      speaker: speaker,
      chatId: IOT.getChatId() || '',
      mesId: String(mid),
      text: rawText.slice(0, 4000),
      strokes: fData ? clone(fData.strokes) : [],
      masks: fData ? clone(fData.masks) : [],
      thumb: thumbData,
      tags: [hasFloorContent(mid) ? '手账批注' : '整层藏笺'],
      createdAt: Date.now()
    });
    IOT.saveVault(vault);
    IOT.toast('已收入「时光主馆 · 藏笺夹」 (#' + mid + '楼)');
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
    var hovered = document.querySelectorAll('#chat .mes.iot-pick-hover');
    for (var i = 0; i < hovered.length; i++) hovered[i].classList.remove('iot-pick-hover');
  }

  function mountBrushUI() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-toolbar')) return;

    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<div id="iot-toolbar">' +
        '<button type="button" class="iot-tool-btn" data-tool="mouse" title="鼠标翻页/点遮罩">' + IOT.svg('cursor', 18) + '</button>' +
        '<div class="iot-sep"></div>' +
        '<button type="button" class="iot-tool-btn iot-on" data-tool="pen" title="勾线钢笔(再点调参)">' + IOT.svg('pen', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="highlighter" title="水彩荧光笔(再点调参)">' + IOT.svg('highlighter', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="tape" title="记忆遮罩胶带">' + IOT.svg('tape', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="eraser" title="像素橡皮擦">' + IOT.svg('eraser', 18) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-tool="toolbox" title="工具盒(吸色/形状)">' + IOT.svg('toolbox', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="palette" title="色环调色盘"><span id="iot-color-dot" class="iot-color-dot" style="background:' + penColor + '"></span></button>' +
        '<div class="iot-sep"></div>' +
        '<button type="button" class="iot-tool-btn" data-act="undo" title="撤回">' + IOT.svg('undo', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="redo" title="重做">' + IOT.svg('redo', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="clip" title="收藏本层至主馆">' + IOT.svg('bookmark', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="clear" title="清空当前楼层">' + IOT.svg('trash', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="save" title="保存墨迹">' + IOT.svg('save', 17) + '</button>' +
        '<button type="button" class="iot-tool-btn" data-act="exit" title="退出绘画">' + IOT.svg('close', 18) + '</button>' +
      '</div>' +

      '<div id="iot-pop-brush" class="iot-popover"></div>' +

      '<div id="iot-pop-toolbox" class="iot-popover">' +
        '<div class="iot-pop-title"><span>辅助工具盒</span></div>' +
        '<button type="button" class="iot-pill-btn" id="iot-btn-eyedrop" style="width:100%;justify-content:center;margin-bottom:10px;">' +
          IOT.svg('eyedropper', 15) + '<span>画面吸色器</span>' +
        '</button>' +
        '<div class="iot-field-label"><span>几何形状画笔</span></div>' +
        '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;">' +
          '<button type="button" class="iot-pill-btn" data-shape="line">直线重点</button>' +
          '<button type="button" class="iot-pill-btn" data-shape="wave">书本波浪</button>' +
          '<button type="button" class="iot-pill-btn" data-shape="rect">方框批注</button>' +
          '<button type="button" class="iot-pill-btn" data-shape="ellipse">圆圈重点</button>' +
        '</div>' +
      '</div>' +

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

    /* 工具栏事件委托 */
    document.getElementById('iot-toolbar').addEventListener('click', function (e) {
      var tBtn = e.target.closest('[data-tool]');
      if (tBtn) {
        var nextTool = tBtn.getAttribute('data-tool');
        if (nextTool === 'toolbox') {
          var tb = document.getElementById('iot-pop-toolbox');
          var wasOpen = tb.classList.contains('iot-open');
          closeAllPopovers();
          if (!wasOpen) tb.classList.add('iot-open');
          return;
        }
        if (tool === nextTool && (nextTool === 'pen' || nextTool === 'highlighter' || nextTool === 'eraser')) {
          openBrushPopover();
          return;
        }
        tool = nextTool;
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
      } else if (act === 'clear') {
        clearCurrentFloorOnly();
      } else if (act === 'save') {
        saveChatGraffiti(false);
      } else if (act === 'exit') {
        saveChatGraffiti(true);
        exitDraw();
      }
    });

    document.getElementById('iot-btn-eyedrop').addEventListener('click', startEyedropper);

    document.getElementById('iot-pop-toolbox').addEventListener('click', function (e) {
      var sb = e.target.closest('[data-shape]');
      if (!sb) return;
      shapeType = sb.getAttribute('data-shape');
      tool = 'shape';
      closeAllPopovers();
      updateToolbarHighlight();
      updateAllCanvasPointerState();
      IOT.toast('形状模式：拖拽即可画出标准线条');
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
      IOT.toast('当前楼层没有可撤回的笔画');
      return;
    }
    if (!redoStacks[mid]) redoStacks[mid] = [];
    redoStacks[mid].push(clone(ensureFloor(mid)));
    floorStore[mid] = undoStacks[mid].pop();
    redrawFloor(mid);
  }

  function doRedo() {
    var mes = getActiveOrCenterMes();
    var mid = mes ? mes.getAttribute('mesid') : activeMid;
    if (mid === null || !redoStacks[mid] || !redoStacks[mid].length) {
      IOT.toast('没有可重做的笔画');
      return;
    }
    if (!undoStacks[mid]) undoStacks[mid] = [];
    undoStacks[mid].push(clone(ensureFloor(mid)));
    floorStore[mid] = redoStacks[mid].pop();
    redrawFloor(mid);
  }

  /* 防误触：严格只清空当前单层，绝不清全聊天 */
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
      IOT.toast('再点一次清空键，确认清空 #' + mid + ' 楼涂鸦');
      return;
    }
    clearConfirmMid = null;
    pushUndo(mid);
    floorStore[mid] = { strokes: [], masks: [] };
    redrawFloor(mid);
    IOT.toast('已清空 #' + mid + ' 楼涂鸦（可点撤回恢复）');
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
        ensureFloorDOM(messages[i]);
        redrawFloor(mid);
      } else if (drawing) {
        ensureFloorDOM(messages[i]);
      }
    }
  }

  /* 全局点击与划词摘录监听 */
  function bindGlobalInteractions() {
    /* 1. 记忆遮罩胶带点按显隐 & 点选藏楼模式 */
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
            saveChatGraffiti(true);
          }
        }
        return;
      }

      if (pickFloorMode) {
        var pickedMes = e.target.closest('#chat .mes');
        if (pickedMes) {
          e.preventDefault();
          e.stopPropagation();
          captureFloorClip(pickedMes, 'raw-floor');
          stopFloorPickMode();
        }
      }
    }, true);

    /* 2. 划选单句/段落自动浮现「摘录此句」胶囊 */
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

    document.addEventListener('click', function (e) {
      var qPill = e.target.closest('#iot-quote-pill');
      if (!qPill || !pendingQuote) return;
      e.stopPropagation();
      var vault = IOT.loadVault();
      vault.unshift({
        id: 'quote_' + Date.now(),
        type: 'quote',
        charName: IOT.getCharName(),
        speaker: pendingQuote.speaker.trim(),
        chatId: IOT.getChatId() || '',
        mesId: String(pendingQuote.mid),
        text: pendingQuote.text,
        strokes: [],
        masks: [],
        thumb: '',
        tags: ['单句摘录'],
        createdAt: Date.now()
      });
      IOT.saveVault(vault);
      qPill.style.display = 'none';
      if (window.getSelection) window.getSelection().removeAllRanges();
      IOT.toast('佳句已摘录至藏笺夹');
    });

    /* 3. 折叠栏展开或转屏自适应重绘，防涂鸦拉伸变形 */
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

    /* 4. 监听新楼层渲染与切换角色聊天 */
    var chatEl = document.getElementById('chat');
    if (chatEl) {
      var mo = new MutationObserver(function (muts) {
        muts.forEach(function (m) {
          for (var i = 0; i < m.addedNodes.length; i++) {
            var n = m.addedNodes[i];
            if (n.nodeType !== 1) continue;
            var list = (n.classList && n.classList.contains('mes')) ? [n] :
              (n.querySelectorAll ? n.querySelectorAll('.mes') : []);
            for (var j = 0; j < list.length; j++) {
              var mid = list[j].getAttribute('mesid');
              if (mid !== null && hasFloorContent(mid)) {
                ensureFloorDOM(list[j]);
                redrawFloor(mid);
              } else if (drawing) {
                ensureFloorDOM(list[j]);
              }
            }
          }
        });
      });
      mo.observe(chatEl, { childList: true, subtree: true });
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
          setTimeout(restoreVisibleFloors, 180);
        });
      }
    } catch (e) {}
  }

  IOT.brush = {
    init: function () {
      mountBrushUI();
      loadChatGraffiti();
      restoreVisibleFloors();
      bindGlobalInteractions();
    },
    enterDraw: enterDraw,
    exitDraw: exitDraw,
    startFloorPickMode: startFloorPickMode,
    getUsedFloors: function () {
      return Object.keys(floorStore).filter(hasFloorContent);
    },
    clearFloorByMid: clearFloorByMid
  };

})();
