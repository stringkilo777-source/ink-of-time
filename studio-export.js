(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var PAPERS = [
    { id: 'plain',   name: '素笺净白', cls: '' },
    { id: 'grid',    name: '手账方格', cls: 'iot-paper-grid' },
    { id: 'dot',     name: '灵感点阵', cls: 'iot-paper-dot' },
    { id: 'lined',   name: '古典信笺', cls: 'iot-paper-lined' },
    { id: 'cornell', name: '康奈尔笔记', cls: 'iot-paper-cornell' },
    { id: 'starry',  name: '暗樱星框', cls: 'iot-paper-starry' }
  ];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ensureSubModal() {
    var root = document.getElementById('iot-root');
    var sub = document.getElementById('iot-submodal');
    if (sub) return sub;
    sub = document.createElement('div');
    sub.id = 'iot-submodal';
    sub.className = 'iot-submodal';
    root.appendChild(sub);
    return sub;
  }

  function closeSubModal() {
    var sub = document.getElementById('iot-submodal');
    if (sub) {
      sub.classList.remove('iot-open');
      sub.innerHTML = '';
    }
  }

  /* =========================================================
     1. 全屏定格作品阅览室（1:1 还原原楼层排版、尾部小剧场、真迹涂鸦与胶带 + 自由取名）
     ========================================================= */
  function openViewer(clipId) {
    var vault = IOT.loadVault();
    var item = vault.find(function (c) { return c.id === clipId; });
    if (!item) return;

    var sub = ensureSubModal();
    var paperObj = PAPERS.find(function (p) { return p.id === item.paper; }) || PAPERS[0];
    var displayTitle = item.title || ((item.charName || '手札') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-viewer-box">' +
        '<div class="iot-ws-header">' +
          '<div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;">' +
            '<input type="text" class="iot-input" id="iot-view-title" style="font-weight:700;flex:1;min-width:100px;padding:6px 10px;" value="' + escapeHtml(displayTitle) + '" placeholder="给这件定格作品取个名字..."/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-title-btn">保存作品名</button>' +
          '</div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-view-exp-btn" title="生成高清长图">' + IOT.svg('image', 14) + '<span>导长图</span></button>' +
            '<button type="button" class="iot-pill-btn" id="iot-view-fs-btn" title="全屏阅览">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-view-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        '<div class="iot-ws-body" style="padding:16px;">' +
          '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:10px;display:flex;justify-content:space-between;">' +
            '<span>角色：' + escapeHtml(item.charName || '自由手札') + (item.mesId ? ' · 原 #' + escapeHtml(item.mesId) + ' 楼定格' : '') + '</span>' +
            '<span>（如有和纸遮罩胶带，轻点可透出底字自测）</span>' +
          '</div>' +
          '<div id="iot-frozen-stage" class="iot-paper-stage ' + paperObj.cls + '">' +
            '<div id="iot-frozen-content" style="position:relative;z-index:2;white-space:pre-wrap;word-break:break-word;"></div>' +
            '<canvas id="iot-frozen-canvas" class="iot-canvas" style="z-index:5;"></canvas>' +
            '<div id="iot-frozen-masks" class="iot-mask-layer" style="z-index:6;"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    var contentEl = document.getElementById('iot-frozen-content');
    if (item.htmlSnapshot && item.type !== 'free-note') {
      contentEl.style.whiteSpace = 'normal';
      contentEl.innerHTML = item.htmlSnapshot;
    } else {
      contentEl.textContent = item.text || '';
    }

    function paintFrozenOverlay() {
      var stage = document.getElementById('iot-frozen-stage');
      var c = document.getElementById('iot-frozen-canvas');
      var mLayer = document.getElementById('iot-frozen-masks');
      if (!stage || !c || !mLayer) return;

      /* 若为纯手绘无字作品，按原定格宽高比撑开画框 */
      if (!item.text && !item.htmlSnapshot && item.aspectRatio) {
        stage.style.minHeight = Math.round(stage.clientWidth * item.aspectRatio) + 'px';
      }

      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var sw = Math.max(20, stage.clientWidth);
      var sh = Math.max(20, stage.clientHeight);
      if (sh * dpr > 3840) dpr = 3840 / sh;

      c.width = Math.round(sw * dpr);
      c.height = Math.round(sh * dpr);
      var ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);

      if (IOT.brush && Array.isArray(item.strokes)) {
        item.strokes.forEach(function (st) {
          IOT.brush.renderStrokeOnCtx(ctx, c.width, c.height, st);
        });
      }

      mLayer.innerHTML = '';
      if (Array.isArray(item.masks)) {
        item.masks.forEach(function (m) {
          var strip = document.createElement('div');
          strip.className = 'iot-mask-strip' + (m.revealed ? ' iot-revealed' : '');
          strip.style.left = (m.x * 100).toFixed(2) + '%';
          strip.style.top = (m.y * 100).toFixed(2) + '%';
          strip.style.width = (m.w * 100).toFixed(2) + '%';
          strip.style.height = (m.h * 100).toFixed(2) + '%';
          strip.addEventListener('click', function () {
            strip.classList.toggle('iot-revealed');
          });
          mLayer.appendChild(strip);
        });
      }
    }

    setTimeout(paintFrozenOverlay, 50);
    /* 当展开定格页里的 <details> 小剧场时自动刷新画布高度 */
    contentEl.addEventListener('toggle', function () {
      setTimeout(paintFrozenOverlay, 40);
    }, true);

    document.getElementById('iot-save-title-btn').addEventListener('click', function () {
      var newTitle = document.getElementById('iot-view-title').value.trim();
      if (!newTitle) { IOT.toast('作品名不能为空'); return; }
      var list = IOT.loadVault();
      var target = list.find(function (x) { return x.id === clipId; });
      if (target) {
        target.title = newTitle;
        IOT.saveVault(list);
        if (IOT.vault) IOT.vault.refresh();
        IOT.toast('作品已命名为：《' + newTitle + '》');
      }
    });

    document.getElementById('iot-view-exp-btn').addEventListener('click', function () {
      var curTitle = document.getElementById('iot-view-title').value.trim() || displayTitle;
      exportCardImage(Object.assign({}, item, { title: curTitle }));
    });

    document.getElementById('iot-view-fs-btn').addEventListener('click', function () {
      document.getElementById('iot-viewer-box').classList.toggle('iot-fs');
      setTimeout(paintFrozenOverlay, 60);
    });

    document.getElementById('iot-view-close').addEventListener('click', closeSubModal);
  }

  /* =========================================================
     2. 独立空白手账 & 笔记纸工坊（6 款底纹 + 打字/手绘双模式合一）
     ========================================================= */
  function openStudio(editClipId) {
    var vault = IOT.loadVault();
    var existing = editClipId ? vault.find(function (c) { return c.id === editClipId; }) : null;

    var state = {
      id: existing ? existing.id : ('note_' + Date.now()),
      title: existing ? (existing.title || '无题手札') : '',
      paper: existing ? (existing.paper || 'grid') : 'grid',
      text: existing ? (existing.text || '') : '',
      strokes: existing && Array.isArray(existing.strokes) ? JSON.parse(JSON.stringify(existing.strokes)) : [],
      masks: existing && Array.isArray(existing.masks) ? JSON.parse(JSON.stringify(existing.masks)) : [],
      mode: 'write', // write | pen | highlighter | tape | eraser
      color: (IOT.brush && IOT.brush.getPenColor()) || '#c89693',
      size: 3.5,
      undo: []
    };

    var sub = ensureSubModal();
    var swatchColors = ['#c89693', '#ff859d', '#db5e3e', '#ffd166', '#7bdff2', '#a84656', '#f5eef0', '#2e2523'];

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-studio-box">' +
        '<div class="iot-ws-header" style="flex-wrap:wrap;gap:8px;">' +
          '<input type="text" class="iot-input" id="iot-st-title" style="font-weight:700;flex:1;min-width:140px;padding:6px 10px;" placeholder="输入这页手账或学习笔记的标题..." value="' + escapeHtml(state.title) + '"/>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-st-save">保存入馆</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-st-exp">导图</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-st-fs">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-st-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        '<div style="padding:8px 14px;background:var(--iot-panel);border-bottom:1px solid var(--iot-border);display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
          '<button type="button" class="iot-pill-btn iot-primary" data-st-tool="write">' + IOT.svg('edit', 13) + '<span>打字排版</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="pen">' + IOT.svg('pen', 13) + '<span>手写笔</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="highlighter">' + IOT.svg('highlighter', 13) + '<span>荧光笔</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="tape">' + IOT.svg('tape', 13) + '<span>遮罩胶带</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="eraser">' + IOT.svg('eraser', 13) + '<span>橡皮</span></button>' +
          '<button type="button" class="iot-pill-btn" id="iot-st-undo">' + IOT.svg('undo', 13) + '</button>' +
          '<div style="display:flex;align-items:center;gap:4px;margin-left:4px;" id="iot-st-colors">' +
            swatchColors.map(function (c) {
              return '<button type="button" data-st-col="' + c + '" style="width:18px;height:18px;border-radius:50%;border:1.5px solid rgba(255,255,255,0.6);background:' + c + ';cursor:pointer;padding:0;"></button>';
            }).join('') +
          '</div>' +
          '<select id="iot-st-paper" class="iot-input" style="padding:4px 8px;font-size:12px;margin-left:auto;">' +
            PAPERS.map(function (p) {
              return '<option value="' + p.id + '"' + (p.id === state.paper ? ' selected' : '') + '>纸张：' + p.name + '</option>';
            }).join('') +
          '</select>' +
        '</div>' +

        '<div class="iot-ws-body" style="padding:14px;">' +
          '<div id="iot-st-stage" class="iot-paper-stage ' + (PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[1]).cls + '">' +
            '<div id="iot-st-editor" contenteditable="true" style="position:relative;z-index:2;min-height:470px;outline:none;white-space:pre-wrap;word-break:break-word;" placeholder="在此输入笔记、摘抄或日记，随时切换到上方「手写笔 / 荧光笔 / 遮罩胶带」直接在纸面上涂鸦圈画..."></div>' +
            '<canvas id="iot-st-canvas" class="iot-canvas" style="z-index:5;"></canvas>' +
            '<div id="iot-st-masks" class="iot-mask-layer" style="z-index:6;"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    var stage = document.getElementById('iot-st-stage');
    var editor = document.getElementById('iot-st-editor');
    var canvas = document.getElementById('iot-st-canvas');
    var maskLayer = document.getElementById('iot-st-masks');
    editor.textContent = state.text;

    function repaintStudio() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(20, stage.clientWidth);
      var h = Math.max(20, stage.clientHeight);
      if (h * dpr > 3840) dpr = 3840 / h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (IOT.brush) {
        state.strokes.forEach(function (s) {
          IOT.brush.renderStrokeOnCtx(ctx, canvas.width, canvas.height, s);
        });
      }
      maskLayer.innerHTML = '';
      state.masks.forEach(function (m) {
        var strip = document.createElement('div');
        strip.className = 'iot-mask-strip' + (m.revealed ? ' iot-revealed' : '');
        strip.style.left = (m.x * 100).toFixed(2) + '%';
        strip.style.top = (m.y * 100).toFixed(2) + '%';
        strip.style.width = (m.w * 100).toFixed(2) + '%';
        strip.style.height = (m.h * 100).toFixed(2) + '%';
        strip.addEventListener('click', function () {
          if (state.mode === 'write') {
            m.revealed = !m.revealed;
            strip.classList.toggle('iot-revealed', m.revealed);
          } else if (state.mode === 'eraser') {
            state.masks = state.masks.filter(function (x) { return x.id !== m.id; });
            repaintStudio();
          }
        });
        maskLayer.appendChild(strip);
      });
    }

    setTimeout(repaintStudio, 50);
    editor.addEventListener('input', function () {
      repaintStudio();
    });

    /* 独立手账画布丝滑绘画监听 */
    var stGesture = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (state.mode === 'write') return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);

      state.undo.push({
        strokes: JSON.parse(JSON.stringify(state.strokes)),
        masks: JSON.parse(JSON.stringify(state.masks))
      });
      if (state.undo.length > 15) state.undo.shift();

      var rawPx = state.mode === 'highlighter' ? 18 : (state.mode === 'eraser' ? 18 : 3.5);
      stGesture = {
        pid: e.pointerId,
        startNX: nx,
        startNY: ny,
        lastX: nx * canvas.width,
        lastY: ny * canvas.height,
        lastT: performance.now(),
        lastW: 1,
        stroke: {
          tool: state.mode,
          color: state.color,
          normSize: Number((rawPx / Math.max(200, stage.clientWidth)).toFixed(5)),
          opacity: state.mode === 'highlighter' ? 0.34 : 1,
          points: [{ x: nx, y: ny, w: 1 }]
        }
      };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!stGesture || stGesture.pid !== e.pointerId) return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);
      if (state.mode === 'tape') {
        stGesture.endNX = nx;
        stGesture.endNY = ny;
        return;
      }
      var cx = nx * canvas.width, cy = ny * canvas.height;
      var sx = stGesture.lastX + (cx - stGesture.lastX) * 0.62;
      var sy = stGesture.lastY + (cy - stGesture.lastY) * 0.62;
      var dist = Math.hypot(sx - stGesture.lastX, sy - stGesture.lastY);
      if (dist < 0.8) return;
      var now = performance.now();
      var spd = dist / Math.max(4, now - stGesture.lastT);
      var w = stGesture.lastW * 0.65 + IOT.clamp(1.16 - spd * 0.22, 0.45, 1.16) * 0.35;
      stGesture.lastX = sx; stGesture.lastY = sy; stGesture.lastT = now; stGesture.lastW = w;
      stGesture.stroke.points.push({
        x: Number((sx / canvas.width).toFixed(4)),
        y: Number((sy / canvas.height).toFixed(4)),
        w: Number(w.toFixed(3))
      });
      repaintStudio();
      if (IOT.brush) {
        IOT.brush.renderStrokeOnCtx(canvas.getContext('2d'), canvas.width, canvas.height, stGesture.stroke);
      }
    });

    canvas.addEventListener('pointerup', function (e) {
      if (!stGesture || stGesture.pid !== e.pointerId) return;
      var g = stGesture;
      stGesture = null;
      if (state.mode === 'tape') {
        var rect = canvas.getBoundingClientRect();
        var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
        var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);
        var x1 = Math.min(g.startNX, nx), w = Math.max(0.06, Math.abs(nx - g.startNX));
        var y1 = Math.min(g.startNY, ny), h = Math.abs(ny - g.startNY);
        if (h < 0.03) { h = 24 / Math.max(100, stage.clientHeight); y1 = IOT.clamp(g.startNY - h / 2, 0, 1 - h); }
        state.masks.push({ id: 'sm_' + Date.now(), x: x1, y: y1, w: w, h: h, revealed: false });
      } else {
        state.strokes.push(g.stroke);
      }
      repaintStudio();
    });

    sub.addEventListener('click', function (e) {
      var tBtn = e.target.closest('[data-st-tool]');
      if (tBtn) {
        state.mode = tBtn.getAttribute('data-st-tool');
        Array.prototype.forEach.call(sub.querySelectorAll('[data-st-tool]'), function (b) {
          b.classList.toggle('iot-primary', b === tBtn);
        });
        canvas.classList.toggle('iot-active', state.mode !== 'write');
        editor.setAttribute('contenteditable', state.mode === 'write' ? 'true' : 'false');
        return;
      }
      var cBtn = e.target.closest('[data-st-col]');
      if (cBtn) {
        state.color = cBtn.getAttribute('data-st-col');
        IOT.toast('手账墨色已切换');
      }
    });

    document.getElementById('iot-st-paper').addEventListener('change', function (e) {
      state.paper = e.target.value;
      var pObj = PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[0];
      stage.className = 'iot-paper-stage ' + pObj.cls;
    });

    document.getElementById('iot-st-undo').addEventListener('click', function () {
      if (!state.undo.length) { IOT.toast('没有可撤回的笔画'); return; }
      var prev = state.undo.pop();
      state.strokes = prev.strokes;
      state.masks = prev.masks;
      repaintStudio();
    });

    function collectCurrentNoteObject() {
      var pObj = PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[0];
      var ttl = document.getElementById('iot-st-title').value.trim() || ('手账随笔 · ' + pObj.name);
      return {
        id: state.id,
        title: ttl,
        type: 'free-note',
        charName: IOT.getCharName(),
        speaker: IOT.AUTHOR,
        chatId: IOT.getChatId() || '',
        mesId: '',
        paper: pObj.id,
        paperName: pObj.name,
        text: (editor.innerText || '').trim(),
        aspectRatio: Number((stage.clientHeight / Math.max(1, stage.clientWidth)).toFixed(4)),
        strokes: state.strokes,
        masks: state.masks,
        tags: [pObj.name],
        createdAt: existing ? existing.createdAt : Date.now()
      };
    }

    document.getElementById('iot-st-save').addEventListener('click', function () {
      var obj = collectCurrentNoteObject();
      var list = IOT.loadVault();
      var idx = list.findIndex(function (x) { return x.id === obj.id; });
      if (idx >= 0) list[idx] = obj;
      else list.unshift(obj);
      IOT.saveVault(list);
      if (IOT.vault) IOT.vault.refresh();
      IOT.toast('《' + obj.title + '》已保存至藏笺夹！');
      closeSubModal();
    });

    document.getElementById('iot-st-exp').addEventListener('click', function () {
      exportCardImage(collectCurrentNoteObject());
    });

    document.getElementById('iot-st-fs').addEventListener('click', function () {
      document.getElementById('iot-studio-box').classList.toggle('iot-fs');
      setTimeout(repaintStudio, 60);
    });

    document.getElementById('iot-st-close').addEventListener('click', closeSubModal);
  }

  /* =========================================================
     3. 高清手账长图合成导出器（原生 Canvas 排版 + 长按存相册预览窗）
     ========================================================= */
  function wrapLines(ctx, text, maxWidth) {
    var paragraphs = String(text || '').split(/\r?\n/);
    var lines = [];
    paragraphs.forEach(function (para) {
      if (!para) { lines.push(''); return; }
      var cur = '';
      for (var i = 0; i < para.length; i++) {
        var ch = para[i];
        if (ctx.measureText(cur + ch).width > maxWidth && cur) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }

  function exportCardImage(item) {
    var themeObj = IOT.THEMES.find(function (t) { return t.id === IOT.settings.theme; }) || IOT.THEMES[0];
    var isLight = themeObj.id.indexOf('light') === 0;
    var bgCol = themeObj.bg || '#1c1817';
    var accentCol = themeObj.fg || '#c89693';
    var txtCol = isLight ? '#2f2523' : '#ece2df';
    var subCol = isLight ? '#82706c' : '#a3938f';

    var W = 750;
    var padX = 52;
    var contentW = W - padX * 2;
    var lineH = 38;

    var measureC = document.createElement('canvas');
    var mCtx = measureC.getContext('2d');
    mCtx.font = '23px "PingFang SC", "Microsoft YaHei", sans-serif';
    var bodyLines = wrapLines(mCtx, item.text || '', contentW);
    var bodyH = Math.max(260, bodyLines.length * lineH + 40);
    var headerH = 138;
    var footerH = 74;
    var H = Math.min(7600, headerH + bodyH + footerH);

    var out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    var ctx = out.getContext('2d');

    /* 纸张背景与精致边框 */
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, W, H);

    if (item.paper === 'grid') {
      ctx.strokeStyle = isLight ? 'rgba(168,70,86,0.1)' : 'rgba(200,150,147,0.09)';
      ctx.lineWidth = 1;
      for (var gx = padX; gx < W - padX; gx += 28) { ctx.beginPath(); ctx.moveTo(gx, headerH); ctx.lineTo(gx, H - footerH); ctx.stroke(); }
      for (var gy = headerH; gy < H - footerH; gy += 28) { ctx.beginPath(); ctx.moveTo(padX, gy); ctx.lineTo(W - padX, gy); ctx.stroke(); }
    } else if (item.paper === 'lined') {
      ctx.strokeStyle = isLight ? 'rgba(168,70,86,0.14)' : 'rgba(200,150,147,0.12)';
      for (var ly = headerH + lineH; ly < H - footerH; ly += lineH) {
        ctx.beginPath(); ctx.moveTo(padX, ly); ctx.lineTo(W - padX, ly); ctx.stroke();
      }
    }

    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.globalAlpha = 1;

    /* 标题与分隔线 */
    ctx.fillStyle = accentCol;
    ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText((item.title || '时光之墨 · 藏笺').slice(0, 24), padX, 72);

    ctx.fillStyle = subCol;
    ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText((item.charName || '手札') + (item.mesId ? ' · #' + item.mesId + '楼' : ''), padX, 106);

    ctx.strokeStyle = accentCol;
    ctx.globalAlpha = 0.28;
    ctx.beginPath(); ctx.moveTo(padX, 124); ctx.lineTo(W - padX, 124); ctx.stroke();
    ctx.globalAlpha = 1;

    /* 正文排版 */
    ctx.fillStyle = txtCol;
    ctx.font = '23px "PingFang SC", "Microsoft YaHei", sans-serif';
    for (var i = 0; i < bodyLines.length; i++) {
      var y = headerH + 28 + i * lineH;
      if (y > H - footerH - 10) break;
      ctx.fillText(bodyLines[i], padX, y);
    }

    /* 1:1 叠合真迹涂鸦层 */
    if (IOT.brush && Array.isArray(item.strokes) && item.strokes.length) {
      var inkLayer = document.createElement('canvas');
      inkLayer.width = contentW;
      inkLayer.height = bodyH;
      var iCtx = inkLayer.getContext('2d');
      item.strokes.forEach(function (st) {
        IOT.brush.renderStrokeOnCtx(iCtx, contentW, bodyH, st);
      });
      ctx.drawImage(inkLayer, padX, headerH);
    }

    /* 叠合未揭开的和纸记忆遮罩 */
    if (Array.isArray(item.masks)) {
      item.masks.forEach(function (m) {
        if (m.revealed) return;
        ctx.fillStyle = accentCol;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(padX + m.x * contentW, headerH + m.y * bodyH, m.w * contentW, m.h * bodyH);
        ctx.globalAlpha = 1;
      });
    }

    /* 页脚印记 */
    ctx.fillStyle = subCol;
    ctx.font = '17px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('Ink of Time · 时光之墨手账馆', padX, H - 36);

    var dataUrl = out.toDataURL('image/png');
    showImageExportModal(dataUrl, item.title || 'InkOfTime');
  }

  function showImageExportModal(dataUrl, title) {
    var sub = ensureSubModal();
    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:560px;height:auto;max-height:90vh;">' +
        '<div class="iot-ws-header">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);">超清手账切图已生成！（长按下方图片可存相册）</span>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-dl-img-btn">' + IOT.svg('download', 14) + '<span>下载PNG</span></button>' +
            '<button type="button" class="iot-pill-btn" id="iot-exp-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="text-align:center;padding:14px;">' +
          '<img src="' + dataUrl + '" alt="手账长图" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
        '</div>' +
      '</div>';
    sub.classList.add('iot-open');

    document.getElementById('iot-dl-img-btn').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = String(title).replace(/[\\/:*?"<>|]/g, '_') + '.png';
      a.click();
      IOT.toast('已触发图片下载');
    });
    document.getElementById('iot-exp-close').addEventListener('click', closeSubModal);
  }

  IOT.studio = {
    init: function () {},
    openViewer: openViewer,
    openStudio: openStudio,
    exportCardImage: exportCardImage
  };

})();
