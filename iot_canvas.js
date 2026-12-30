(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var doc = null;
  var dockMode = 'brush'; // layout | typo | brush | sticker | chat
  var brushTool = 'pen';  // pen | eraser
  var activePop = '';
  var selectedStickerId = '';
  var selectedTextBoxId = '';
  var undoStack = [], redoStack = [];
  var chatLog = [];

  /* 4 款高颜值手撕锯齿和纸胶带预设 */
  var WASHI_PRESETS = [
    { id: 'sakura_dot', name: '樱粉波点', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44"><rect width="240" height="44" fill="' + c + '" opacity="0.86"/><g fill="#fff" opacity="0.45"><circle cx="20" cy="14" r="3"/><circle cx="52" cy="30" r="3"/><circle cx="84" cy="14" r="3"/><circle cx="116" cy="30" r="3"/><circle cx="148" cy="14" r="3"/><circle cx="180" cy="30" r="3"/><circle cx="212" cy="14" r="3"/></g></svg>'; } },
    { id: 'post_stamp', name: '复古邮戳', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44"><rect width="240" height="44" fill="#e8dccb" opacity="0.92"/><line x1="8" y1="8" x2="232" y2="8" stroke="' + c + '" stroke-width="1" opacity="0.6"/><line x1="8" y1="36" x2="232" y2="36" stroke="' + c + '" stroke-width="1" opacity="0.6"/><text x="120" y="26" text-anchor="middle" fill="' + c + '" font-family="Georgia,serif" font-size="11" letter-spacing="3">INK OF TIME · ARCHIVE</text></svg>'; } },
    { id: 'plaid_grid', name: '莫兰迪格纹', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44"><rect width="240" height="44" fill="' + c + '" opacity="0.78"/><path d="M0 11h240M0 22h240M0 33h240M24 0v44M48 0v44M72 0v44M96 0v44M120 0v44M144 0v44M168 0v44M192 0v44M216 0v44" stroke="#fff" stroke-width="1" opacity="0.32"/></svg>'; } },
    { id: 'gold_star',  name: '黑金星芒', svg: function () { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="44"><rect width="240" height="44" fill="#221e24" opacity="0.92"/><path d="M12 22h216" stroke="#e2c08d" stroke-width="0.8" stroke-dasharray="4 6" opacity="0.6"/><text x="120" y="26" text-anchor="middle" fill="#e2c08d" font-size="12" letter-spacing="8">✦ ✧ ✦ ✧ ✦</text></svg>'; } }
  ];

  function makeDefaultDoc(initData) {
    var base = {
      id: 'st_' + Date.now(),
      title: '无题手札',
      subtitle: IOT.getCharName() + ' · 拾光纪',
      template: 'editorial_feather',
      paletteId: 'warm_book',
      customPalette: null,
      bodyFont: 'chuxia',
      titleFont: 'zhimang',
      fontSize: 15.5,
      bgTex: 'none',
      bgUrl: '',
      bgBlend: 'multiply',
      bgOp: 82,
      heroUrl: '',
      heroMode: 'feather',
      heroScale: 100,
      heroPosX: 50,
      heroPos: 20,
      heroFeather: 58,
      bodyText: '在此处落笔写下你想珍藏的片段，或从藏笺馆一键转入手账台装帧。\n切至「打字混排」可划选词句单独改名家字体，或贴上自由移动的眉批便利贴。',
      spanRules: [],
      textBoxes: [],
      activeLayerId: 'ly_over',
      layers: [
        { id: 'ly_under', name: '字下水彩铺底', kind: 'paint', visible: true, locked: false, opacity: 1, blend: 'multiply', strokes: [], stickers: [] },
        { id: 'ly_prose', name: '装帧排版正文', kind: 'prose', visible: true, locked: false, opacity: 1 },
        { id: 'ly_over',  name: '字上钢笔贴纸', kind: 'paint', visible: true, locked: false, opacity: 1, blend: 'normal', strokes: [], stickers: [] }
      ],
      updatedAt: Date.now()
    };
    return initData ? Object.assign(base, JSON.parse(JSON.stringify(initData))) : base;
  }

  function pushHistory() {
    if (!doc) return;
    undoStack.push(JSON.stringify(doc));
    if (undoStack.length > 18) undoStack.shift();
    redoStack = [];
  }

  function getActivePalette() {
    if (doc.paletteId === 'custom_live' && doc.customPalette) return doc.customPalette;
    return IOT.data.PAPER_PALETTES.find(function (p) { return p.id === doc.paletteId; }) || IOT.data.PAPER_PALETTES[1];
  }

  function getActivePaintLayer() {
    var ly = doc.layers.find(function (l) { return l.id === doc.activeLayerId && l.kind === 'paint'; });
    if (!ly) {
      ly = doc.layers.find(function (l) { return l.kind === 'paint'; });
      if (ly) doc.activeLayerId = ly.id;
    }
    return ly;
  }

  /* 1. 局部混排、防孤字标题与羽化遮罩 */
  function applyCustomSpanRulesToHtml(htmlStr, spanRules, pal) {
    if (!htmlStr || !Array.isArray(spanRules) || !spanRules.length) return htmlStr;
    var allFonts = IOT.data.getAllFonts();
    var out = htmlStr;
    spanRules.forEach(function (rule) {
      var targetTxt = IOT.esc(String((rule && rule.text) || '').trim());
      if (!targetTxt) return;
      var fObj = (rule.font && rule.font !== 'same') ? allFonts.find(function (x) { return x.id === rule.font; }) : null;
      if (fObj) IOT.data.ensureCloudFontLoaded(fObj.id);
      var ffCss = fObj ? ('font-family:' + String(fObj.stack).replace(/"/g, "'") + ' !important;') : '';
      var sc = parseFloat(rule.scale);
      var fsCss = (!isNaN(sc) && sc !== 1) ? ('font-size:' + sc.toFixed(2) + 'em !important;line-height:1.3 !important;') : '';
      var colVal = rule.color === 'accent' ? pal.accent : (rule.color === 'sub' ? pal.sub : (rule.color === 'ink' ? pal.text : (rule.color && rule.color.indexOf('#') === 0 ? rule.color : '')));
      var colCss = colVal ? ('color:' + colVal + ' !important;-webkit-text-fill-color:' + colVal + ' !important;') : '';
      var bgCss = rule.mark ? ('background:' + pal.mark + ';padding:0 3px;border-radius:3px;') : '';
      var openTag = '<span class="iot-custom-span" style="' + ffCss + fsCss + colCss + bgCss + 'display:inline;">';
      var segs = out.split(/(<[^>]+>)/g);
      for (var i = 0; i < segs.length; i += 2) {
        if (segs[i] && segs[i].indexOf(targetTxt) >= 0) segs[i] = segs[i].split(targetTxt).join(openTag + targetTxt + '</span>');
      }
      out = segs.join('');
    });
    return out;
  }

  function formatBalancedTitleHtml(rawTitle, pal) {
    var chars = Array.from(String(rawTitle || '无题手札').trim());
    var base = chars.length >= 5
      ? (IOT.esc(chars.slice(0, -2).join('')) + '<span style="white-space:nowrap;display:inline;">' + IOT.esc(chars.slice(-2).join('')) + '</span>')
      : IOT.esc(chars.join(''));
    return applyCustomSpanRulesToHtml(base, doc.spanRules, pal);
  }

  function splitVerticalTitleColumns(rawTitle) {
    var stripped = String(rawTitle || '手札').replace(/[《》「」『』]/g, '').trim();
    var parts = stripped.split(/[·—\-：:\s]+/).filter(Boolean);
    if (parts.length >= 2 && stripped.length >= 7) return [Array.from(parts[0]).slice(0, 8), Array.from(parts.slice(1).join('·')).slice(0, 9)];
    var chars = Array.from(stripped).slice(0, 16);
    if (chars.length <= 7) return [chars];
    var mid = Math.ceil(chars.length / 2);
    return [chars.slice(0, mid), chars.slice(mid)];
  }

  function buildSmoothFeatherMaskCss(featherPct) {
    var f = Math.max(0, Math.min(95, Number(featherPct === undefined ? 55 : featherPct)));
    if (f <= 1) return '';
    var s = Math.max(0, 100 - f), sp = 100 - s;
    var g = 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ' + s.toFixed(1) + '%, rgba(0,0,0,0.52) ' + (s + sp * 0.5).toFixed(1) + '%, rgba(0,0,0,0) 100%)';
    return '-webkit-mask-image:' + g + ' !important;mask-image:' + g + ' !important;';
  }

  /* 2. 单张超清 Canvas 2D 导图引擎（过滤选中操作条，1:1 导出顶图 X/Y 偏移与全部云端字形） */
  function traceRoundedRect(c2d, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    c2d.beginPath();
    if (!rad) { c2d.rect(x, y, w, h); return; }
    c2d.moveTo(x + rad, y);
    c2d.arcTo(x + w, y, x + w, y + h, rad); c2d.arcTo(x + w, y + h, x, y + h, rad);
    c2d.arcTo(x, y + h, x, y, rad); c2d.arcTo(x, y, x + w, y, rad);
    c2d.closePath();
  }

  async function exportElementAsPng(sourceEl, outerBg, fontIds) {
    if (!sourceEl) throw new Error('no stage');
    await IOT.data.activateAllStageFontGlyphs(sourceEl, fontIds || []);
    var rootRect = sourceEl.getBoundingClientRect(), pad = 12;
    var w = Math.max(300, Math.ceil(rootRect.width || 520)), fullH = Math.max(160, Math.ceil(rootRect.height || 580));
    var totalW = w + pad * 2, totalH = fullH + pad * 2;
    var scale = Math.max(1.8, Math.min(2.8, Number((14800 / Math.max(totalW, totalH)).toFixed(2))));

    var imgMemo = {};
    async function getImg(u) {
      if (!u) return null;
      if (imgMemo[u] !== undefined) return imgMemo[u];
      try { imgMemo[u] = await IOT.data.loadImageForCanvas(u); } catch (_) { imgMemo[u] = null; }
      return imgMemo[u];
    }

    var cv = document.createElement('canvas');
    cv.width = Math.round(totalW * scale); cv.height = Math.round(totalH * scale);
    var c2d = cv.getContext('2d');
    c2d.scale(scale, scale); c2d.imageSmoothingEnabled = true; c2d.imageSmoothingQuality = 'high';
    c2d.fillStyle = outerBg || '#151211'; c2d.fillRect(0, 0, totalW, totalH);

    var nodes = [sourceEl].concat(Array.from(sourceEl.querySelectorAll('*')));
    for (var idx = 0; idx < nodes.length; idx++) {
      var el = nodes[idx];
      if (el.classList && (el.classList.contains('iot-hero-box') || el.classList.contains('iot-tf-ui'))) continue;
      if (el.closest && el.closest('.iot-tf-ui')) continue;
      if (el.closest && el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      var cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 0.5 || r.height < 0.5) continue;
      var bx = r.left - rootRect.left + pad, by = r.top - rootRect.top + pad, bw = r.width, bh = r.height;
      var bRad = parseFloat(cs.borderTopLeftRadius) || 0, tag = el.tagName.toLowerCase();

      if (tag === 'canvas') {
        c2d.save();
        c2d.globalAlpha = parseFloat(cs.opacity) || 1;
        if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') c2d.globalCompositeOperation = cs.mixBlendMode;
        c2d.drawImage(el, bx, by, bw, bh);
        c2d.restore();
        continue;
      }

      if (el.hasAttribute('data-paper-hex')) {
        c2d.save(); traceRoundedRect(c2d, bx, by, bw, bh, bRad); c2d.clip();
        c2d.fillStyle = el.getAttribute('data-paper-hex') || '#f3efe6';
        c2d.fillRect(bx, by, bw, bh);
        var tex = el.getAttribute('data-bg-tex') || 'none';
        var lineCol = el.getAttribute('data-tex-col') || 'rgba(120,100,90,0.14)';
        if (tex === 'grid' || tex === 'lined') {
          c2d.strokeStyle = lineCol; c2d.lineWidth = 0.8;
          for (var gy = by + 26; gy < by + bh; gy += 26) { c2d.beginPath(); c2d.moveTo(bx, gy); c2d.lineTo(bx + bw, gy); c2d.stroke(); }
          if (tex === 'grid') for (var gx = bx + 26; gx < bx + bw; gx += 26) { c2d.beginPath(); c2d.moveTo(gx, by); c2d.lineTo(gx, by + bh); c2d.stroke(); }
        } else if (tex === 'dot') {
          c2d.fillStyle = lineCol;
          for (var dy = by + 20; dy < by + bh; dy += 20) for (var dx = bx + 20; dx < bx + bw; dx += 20) { c2d.beginPath(); c2d.arc(dx, dy, 1.1, 0, Math.PI * 2); c2d.fill(); }
        }
        var bgUrl = el.getAttribute('data-bg-url');
        if (bgUrl) {
          var bgIm = await getImg(bgUrl);
          if (bgIm) {
            c2d.save();
            var bm = el.getAttribute('data-bg-blend') || 'multiply';
            if (bm !== 'normal') c2d.globalCompositeOperation = bm;
            c2d.globalAlpha = (parseFloat(el.getAttribute('data-bg-op')) || 82) / 100;
            var ir0 = bgIm.naturalWidth / (bgIm.naturalHeight || 1), br0 = bw / bh;
            var dw0 = ir0 > br0 ? bh * ir0 : bw, dh0 = ir0 > br0 ? bh : bw / ir0;
            c2d.drawImage(bgIm, bx - (dw0 - bw) / 2, by - (dh0 - bh) / 2, dw0, dh0);
            c2d.restore();
          }
        }
        c2d.restore();
      } else if (el.classList && el.classList.contains('iot-hero-clip') && el.hasAttribute('data-hero-url')) {
        var hIm = await getImg(el.getAttribute('data-hero-url'));
        if (hIm) {
          var off = document.createElement('canvas'); off.width = Math.max(2, Math.round(bw * scale)); off.height = Math.max(2, Math.round(bh * scale));
          var octx = off.getContext('2d'); octx.scale(scale, scale);
          var hSc = (parseFloat(el.getAttribute('data-hero-scale')) || 100) / 100;
          var posX = (parseFloat(el.getAttribute('data-hero-posx') || 50)) / 100;
          var posY = (parseFloat(el.getAttribute('data-hero-pos') || 20)) / 100;
          var ir = (hIm.naturalWidth || 1) / (hIm.naturalHeight || 1), br = bw / bh;
          var dw = (ir > br ? bh * ir : bw) * hSc, dh = (ir > br ? bh : bw / ir) * hSc;
          octx.drawImage(hIm, (bw - dw) * posX, (bh - dh) * posY, dw, dh);
          var fPct = parseFloat(el.getAttribute('data-hero-feather') || 0);
          if (fPct > 1) {
            octx.globalCompositeOperation = 'destination-in';
            var grad = octx.createLinearGradient(0, 0, 0, bh), s = Math.max(0, 1 - fPct / 100);
            grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(s, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
            octx.fillStyle = grad; octx.fillRect(0, 0, bw, bh);
          }
          c2d.drawImage(off, 0, 0, off.width, off.height, bx, by, bw, bh);
        }
        continue;
      } else if (tag === 'img') {
        var im = await getImg(el.currentSrc || el.src);
        if (im) {
          c2d.save();
          c2d.globalAlpha = parseFloat(cs.opacity) || 1;
          var mMode = el.getAttribute('data-blend') || cs.mixBlendMode || 'normal';
          if (mMode && mMode !== 'normal' && mMode !== 'vintage') c2d.globalCompositeOperation = mMode;
          if (mMode === 'vintage') c2d.filter = 'sepia(0.35) contrast(0.92) saturate(0.75)';
          var rotDeg = parseFloat(el.getAttribute('data-rot-deg')) || 0;
          var ow = el.offsetWidth || bw, oh = el.offsetHeight || bh;
          c2d.translate(bx + bw / 2, by + bh / 2);
          if (rotDeg) c2d.rotate((rotDeg * Math.PI) / 180);
          if (el.getAttribute('data-frame') === 'circle') { c2d.beginPath(); c2d.arc(0, 0, Math.min(ow, oh) / 2, 0, Math.PI * 2); c2d.clip(); }
          c2d.drawImage(im, -ow / 2, -oh / 2, ow, oh);
          c2d.restore();
        }
        continue;
      } else if (!el.classList || !el.classList.contains('iot-bg-overlay-div')) {
        var bgCol = cs.backgroundColor;
        if (bgCol && bgCol !== 'rgba(0, 0, 0, 0)' && bgCol !== 'transparent') {
          c2d.save(); c2d.globalAlpha = parseFloat(cs.opacity) || 1; c2d.fillStyle = bgCol;
          traceRoundedRect(c2d, bx, by, bw, bh, bRad); c2d.fill(); c2d.restore();
        }
      }

      var bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0, bl = parseFloat(cs.borderLeftWidth) || 0, brw = parseFloat(cs.borderRightWidth) || 0;
      if ((bt > 0 || bb > 0 || bl > 0 || brw > 0) && cs.borderTopStyle !== 'dashed') {
        c2d.save(); c2d.globalAlpha = parseFloat(cs.opacity) || 1;
        var sEdge = function (x1, y1, x2, y2, lw, cl) { if (lw <= 0) return; c2d.beginPath(); c2d.strokeStyle = cl; c2d.lineWidth = lw; c2d.moveTo(x1, y1); c2d.lineTo(x2, y2); c2d.stroke(); };
        sEdge(bx, by + bt / 2, bx + bw, by + bt / 2, bt, cs.borderTopColor);
        sEdge(bx, by + bh - bb / 2, bx + bw, by + bh - bb / 2, bb, cs.borderBottomColor);
        sEdge(bx + bl / 2, by, bx + bl / 2, by + bh, bl, cs.borderLeftColor);
        sEdge(bx + bw - brw / 2, by, bx + bw - brw / 2, by + bh, brw, cs.borderRightColor);
        c2d.restore();
      }
    }

    var walker = document.createTreeWalker(sourceEl, NodeFilter.SHOW_TEXT, null), rng = document.createRange(), tNode;
    while ((tNode = walker.nextNode())) {
      var raw = tNode.nodeValue || ''; if (!raw.trim()) continue;
      var pEl = tNode.parentElement; if (!pEl || pEl.closest('svg, style, script, .iot-tf-ui')) continue;
      var tcs = window.getComputedStyle(pEl);
      if (tcs.display === 'none' || tcs.visibility === 'hidden' || tcs.color === 'transparent') continue;
      c2d.save();
      c2d.font = (tcs.fontStyle || 'normal') + ' ' + (tcs.fontWeight || '400') + ' ' + tcs.fontSize + ' ' + tcs.fontFamily;
      c2d.fillStyle = tcs.color; c2d.textBaseline = 'alphabetic'; c2d.globalAlpha = parseFloat(tcs.opacity) || 1;
      var tokReg = /[a-zA-Z0-9_.'\-:/&]+|\s+|[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\s]/g, tm;
      while ((tm = tokReg.exec(raw)) !== null) {
        if (!tm[0].trim()) continue;
        rng.setStart(tNode, tm.index); rng.setEnd(tNode, tm.index + tm[0].length);
        var rcs = rng.getClientRects(); if (!rcs.length) continue;
        var tr = rcs[0]; if (tr.width < 0.2 || tr.height < 0.2) continue;
        c2d.fillText(tm[0], tr.left - rootRect.left + pad, tr.bottom - rootRect.top + pad - tr.height * 0.18);
      }
      c2d.restore();
    }
    return cv.toDataURL('image/png');
  }

  /* 3. 手账台纸面与三明治图层渲染 */
  function renderPaperStage() {
    var vp = document.getElementById('iot-st-viewport');
    if (!vp || !doc) return;
    var pal = getActivePalette();
    var bf = IOT.data.getFontById(doc.bodyFont), tf = IOT.data.getFontById(doc.titleFont);
    IOT.data.ensureCloudFontLoaded(doc.bodyFont);
    IOT.data.ensureCloudFontLoaded(doc.titleFont);

    vp.style.background = pal.bg;
    var texCss = '';
    if (doc.bgTex === 'grid') texCss = 'background-image:linear-gradient(' + pal.border + ' 1px,transparent 1px),linear-gradient(90deg,' + pal.border + ' 1px,transparent 1px);background-size:26px 26px;';
    else if (doc.bgTex === 'lined') texCss = 'background-image:repeating-linear-gradient(transparent,transparent 25px,' + pal.border + ' 25px,' + pal.border + ' 26px);';
    else if (doc.bgTex === 'dot') texCss = 'background-image:radial-gradient(' + pal.border + ' 1.2px,transparent 1.2px);background-size:20px 20px;';

    var paper = document.createElement('div');
    paper.id = 'iot-st-paper';
    paper.className = 'iot-stage-wrap';
    paper.setAttribute('data-paper-hex', pal.paper);
    paper.setAttribute('data-bg-tex', doc.bgTex);
    paper.setAttribute('data-tex-col', pal.border);
    if (doc.bgUrl) {
      paper.setAttribute('data-bg-url', doc.bgUrl);
      paper.setAttribute('data-bg-blend', doc.bgBlend || 'multiply');
      paper.setAttribute('data-bg-op', String(doc.bgOp || 82));
    }
    paper.style.cssText = 'position:relative;width:100%;max-width:540px;min-height:660px;margin:0 auto;border-radius:8px;overflow:hidden;box-shadow:0 10px 32px rgba(0,0,0,0.38);background-color:' + pal.paper + ';color:' + pal.text + ';--iot-ff:' + bf.stack + ';--iot-title-ff:' + tf.stack + ';' + texCss;

    if (doc.bgUrl) {
      var bgDiv = document.createElement('div');
      bgDiv.className = 'iot-bg-overlay-div';
      bgDiv.style.cssText = 'position:absolute;inset:0;background:url("' + IOT.esc(doc.bgUrl) + '") center/cover no-repeat;mix-blend-mode:' + (doc.bgBlend || 'multiply') + ';opacity:' + ((doc.bgOp || 82) / 100) + ';pointer-events:none;z-index:0;';
      paper.appendChild(bgDiv);
    }

    doc.layers.forEach(function (ly, lIdx) {
      if (!ly.visible) return;
      var z = (lIdx + 1) * 10;

      if (ly.kind === 'prose') {
        var pWrap = document.createElement('div');
        pWrap.className = 'iot-prose-zone';
        pWrap.style.cssText = 'position:relative;z-index:' + z + ';opacity:' + (ly.opacity || 1) + ';pointer-events:' + (dockMode === 'typo' ? 'auto' : 'none') + ';';

        var heroHtml = '';
        if (doc.heroUrl) {
          var isFeather = doc.heroMode !== 'frame';
          var fMask = isFeather ? buildSmoothFeatherMaskCss(doc.heroFeather) : '';
          var framePad = isFeather ? 'height:236px;' : 'margin:18px 20px 6px;height:198px;border-radius:6px;overflow:hidden;border:1px solid ' + pal.border + ';';
          var px = doc.heroPosX === undefined ? 50 : doc.heroPosX;
          heroHtml = '<div class="iot-hero-box" style="position:relative;width:100%;' + framePad + '">' +
            '<div class="iot-hero-clip" data-hero-url="' + IOT.esc(doc.heroUrl) + '" data-hero-scale="' + doc.heroScale + '" data-hero-posx="' + px + '" data-hero-pos="' + doc.heroPos + '" data-hero-feather="' + (isFeather ? doc.heroFeather : 0) + '" style="width:100%;height:100%;background:url(\'' + IOT.esc(doc.heroUrl) + '\') ' + px + '% ' + doc.heroPos + '%/' + doc.heroScale + '% auto no-repeat;' + fMask + '"></div>' +
          '</div>';
        }

        var dateStr = (new Date(doc.updatedAt || Date.now())).toISOString().slice(0, 10).replace(/-/g, '/');
        var parasHtml = String(doc.bodyText || '').split(/\r?\n/).map(function (ln) {
          var clean = applyCustomSpanRulesToHtml(IOT.esc(ln), doc.spanRules, pal);
          return '<p style="margin:0 0 0.85em 0;">' + (clean || '&nbsp;') + '</p>';
        }).join('');

        var tplPad = doc.template === 'modern_margin' ? '26px 24px 36px 76px' : (doc.template === 'cornell_grid' ? '24px 22px 36px 96px' : '22px 26px 38px');
        var sideRule = (doc.template === 'modern_margin' || doc.template === 'cornell_grid') ? ('border-left:1.5px solid ' + pal.border + ';padding-left:16px;') : '';

        var headerBlock = '';
        if (doc.template === 'vertical_poetic') {
          var cols = splitVerticalTitleColumns(doc.title);
          headerBlock = '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px;">' +
            '<div class="iot-chrome-lock" style="color:' + pal.sub + ';border-top:1px solid ' + pal.border + ';padding-top:6px;">' + IOT.esc(doc.subtitle) + '<br/>' + dateStr + '</div>' +
            '<div style="display:flex;flex-direction:row-reverse;gap:8px;">' +
              cols.map(function (col, ci) {
                return '<div style="display:flex;flex-direction:column;gap:2px;margin-top:' + (ci * 16) + 'px;color:' + pal.accent + ';font-size:22px;font-weight:' + tf.titleWeight + ';">' +
                  col.map(function (ch) { return '<span class="iot-vtitle-ch">' + IOT.esc(ch) + '</span>'; }).join('') +
                '</div>';
              }).join('') +
            '</div></div>';
        } else {
          headerBlock =
            '<div class="iot-chrome-lock" style="display:flex;justify-content:space-between;color:' + pal.sub + ';border-bottom:1px solid ' + pal.border + ';padding-bottom:6px;margin-bottom:14px;">' +
              '<span>//////// ' + IOT.esc(doc.subtitle) + '</span><span>' + dateStr + '</span>' +
            '</div>' +
            '<div class="iot-prose-title" style="font-size:23px;line-height:1.35;color:' + pal.accent + ';font-weight:' + tf.titleWeight + ';margin-bottom:14px;text-align:' + (doc.template === 'editorial_feather' ? 'center' : 'left') + ';">' +
              formatBalancedTitleHtml(doc.title, pal) +
            '</div>';
        }

        pWrap.innerHTML = heroHtml +
          '<div style="padding:' + tplPad + ';">' +
            headerBlock +
            '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.88;' + sideRule + '">' +
              parasHtml +
            '</div>' +
          '</div>';

        /* 眉批便利贴框（GPU 60帧拖拽 + 顶部直显编辑/删除小条） */
        doc.textBoxes.forEach(function (tb) {
          IOT.data.ensureCloudFontLoaded(tb.fontId);
          var tbf = IOT.data.getFontById(tb.fontId);
          var isSel = selectedTextBoxId === tb.id && dockMode === 'typo';
          var box = document.createElement('div');
          box.className = 'iot-free-tb';
          box.style.cssText = 'position:absolute;left:' + tb.x + '%;top:' + tb.y + '%;max-width:80%;padding:5px 9px;border-radius:5px;font-family:' + tbf.stack + ' !important;font-size:' + (tb.size || 16) + 'px;color:' + (tb.color || pal.accent) + ';transform:rotate(' + (tb.rot || 0) + 'deg);cursor:move;touch-action:none;user-select:none;will-change:transform;pointer-events:auto;' +
            (tb.bg ? ('background:' + pal.mark + ';') : '') +
            (isSel ? ('border:1.5px dashed ' + pal.accent + ';') : 'border:1px solid transparent;');
          box.innerHTML = '<span>' + IOT.esc(tb.text) + '</span>' +
            (isSel ? (
              '<div class="iot-tf-ui" style="position:absolute;left:0;top:-30px;display:flex;gap:3px;background:#18181b;padding:2px 5px;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.5);">' +
                '<button type="button" data-tb-act="edit" style="border:0;background:transparent;color:#fff;font-size:11px;cursor:pointer;">改字</button>' +
                '<button type="button" data-tb-act="del" style="border:0;background:transparent;color:#f87171;font-size:11px;cursor:pointer;">删除</button>' +
              '</div>'
            ) : '');
          bindSmoothTextBox(box, tb, paper);
          pWrap.appendChild(box);
        });

        paper.appendChild(pWrap);
        var bodyEd = pWrap.querySelector('#iot-st-body-ed');
        if (bodyEd) {
          bodyEd.addEventListener('blur', function () {
            var newTxt = (bodyEd.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
            if (newTxt !== doc.bodyText) { pushHistory(); doc.bodyText = newTxt; }
          });
        }
      } else {
        var lBox = document.createElement('div');
        lBox.style.cssText = 'position:absolute;inset:0;z-index:' + z + ';opacity:' + (ly.opacity === undefined ? 1 : ly.opacity) + ';pointer-events:none;';

        var cv = document.createElement('canvas');
        cv.className = 'iot-st-layer-cv';
        cv.setAttribute('data-lid', ly.id);
        cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:' + (ly.blend || 'normal') + ';touch-action:none;pointer-events:' + (dockMode === 'brush' && doc.activeLayerId === ly.id && !ly.locked ? 'auto' : 'none') + ';';
        lBox.appendChild(cv);

        (ly.stickers || []).forEach(function (sk) {
          var sWrap = document.createElement('div');
          var isSel = dockMode === 'sticker' && selectedStickerId === sk.id && !ly.locked;
          var frameStyle = sk.frame === 'polaroid' ? 'padding:6px 6px 20px;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,0.28);' :
                           sk.frame === 'frame' ? ('padding:4px;background:' + pal.paper + ';border:1px solid ' + pal.border + ';') : '';
          var imgMask = sk.frame === 'feather' ? buildSmoothFeatherMaskCss(42) :
                        sk.frame === 'circle' ? 'border-radius:50%;aspect-ratio:1/1;object-fit:cover;' :
                        sk.isWashi ? 'clip-path:polygon(0% 8%,2% 26%,0% 48%,2% 70%,0% 90%,2% 100%,98% 100%,100% 85%,98% 62%,100% 40%,98% 18%,100% 0%,2% 0%);' : '';
          var blendCss = (sk.blend && sk.blend !== 'normal' && sk.blend !== 'vintage') ? ('mix-blend-mode:' + sk.blend + ';') : (sk.blend === 'vintage' ? 'filter:sepia(0.35) contrast(0.92) saturate(0.75);' : '');

          sWrap.style.cssText = 'position:absolute;left:' + sk.x + '%;top:' + sk.y + '%;width:' + sk.w + '%;transform:translate3d(-50%,-50%,0) rotate(' + (sk.rot || 0) + 'deg);' + frameStyle +
            'pointer-events:' + (dockMode === 'sticker' && !ly.locked ? 'auto' : 'none') + ';cursor:move;touch-action:none;user-select:none;will-change:transform;' +
            (isSel ? ('outline:1.5px dashed ' + pal.accent + ';') : '');

          sWrap.innerHTML = '<img src="' + IOT.esc(sk.url) + '" data-rot-deg="' + (sk.rot || 0) + '" data-blend="' + (sk.blend || 'normal') + '" data-frame="' + (sk.frame || 'none') + '" style="width:100%;display:block;pointer-events:none;opacity:' + (sk.opacity || 1) + ';' + imgMask + blendCss + '"/>' +
            (isSel ? (
              '<div class="iot-tf-ui" style="position:absolute;left:50%;bottom:calc(100% + 26px);transform:translateX(-50%);display:flex;gap:4px;background:#18181b;padding:3px 7px;border-radius:7px;box-shadow:0 4px 14px rgba(0,0,0,0.6);white-space:nowrap;">' +
                '<button type="button" data-sk-act="dup" style="border:0;background:transparent;color:#e4e4e7;font-size:11px;cursor:pointer;">复制</button>' +
                '<button type="button" data-sk-act="top" style="border:0;background:transparent;color:#e4e4e7;font-size:11px;cursor:pointer;">置顶</button>' +
                '<button type="button" data-sk-act="del" style="border:0;background:transparent;color:#f87171;font-size:11px;cursor:pointer;">删除</button>' +
              '</div>' +
              '<div class="iot-tf-ui" data-tf="rot" style="position:absolute;left:50%;top:-22px;transform:translateX(-50%);width:18px;height:18px;border-radius:50%;background:var(--iot-accent);border:2px solid #fff;cursor:grab;"></div>' +
              '<div class="iot-tf-ui" data-tf="scale" style="position:absolute;right:-9px;bottom:-9px;width:18px;height:18px;border-radius:4px;background:var(--iot-accent);border:2px solid #fff;cursor:nwse-resize;"></div>'
            ) : '');

          bindSmoothSticker(sWrap, sk, paper, ly);
          lBox.appendChild(sWrap);
        });

        paper.appendChild(lBox);
      }
    });

    vp.innerHTML = '';
    vp.appendChild(paper);

    requestAnimationFrame(function () {
      doc.layers.forEach(function (ly) {
        if (ly.kind !== 'paint' || !ly.visible) return;
        var cv = paper.querySelector('canvas[data-lid="' + ly.id + '"]');
        if (!cv) return;
        IOT.brush.syncCanvasDimensions(cv, paper);
        var ctx = cv.getContext('2d');
        (ly.strokes || []).forEach(function (st) { IOT.brush.renderStroke(ctx, cv.width, cv.height, st); });
        IOT.brush.bindPaintSurface(cv, {
          isEnabled: function () { return dockMode === 'brush' && doc.activeLayerId === ly.id && !ly.locked; },
          getTool: function () { return brushTool; },
          getColor: function () { return IOT.brush.getPenColor(); },
          onBeforeStart: function () {
            if (IOT.brush.syncCanvasDimensions(cv, paper)) {
              var c0 = cv.getContext('2d');
              (ly.strokes || []).forEach(function (s) { IOT.brush.renderStroke(c0, cv.width, cv.height, s); });
            }
            return true;
          },
          onCommitStroke: function (st) {
            pushHistory();
            ly.strokes.push(st);
            var c2 = cv.getContext('2d');
            c2.clearRect(0, 0, cv.width, cv.height);
            ly.strokes.forEach(function (s) { IOT.brush.renderStroke(c2, cv.width, cv.height, s); });
          }
        });
      });
    });
  }

  /* 4. 显卡级 60 帧零重绘拖拽变换（彻底解决贴图、胶带与字签移动卡顿） */
  function bindSmoothSticker(el, sk, paperEl, layer) {
    el.addEventListener('click', function (e) {
      var actBtn = e.target.closest('[data-sk-act]');
      if (!actBtn) return;
      e.stopPropagation();
      var act = actBtn.getAttribute('data-sk-act');
      pushHistory();
      if (act === 'del') {
        layer.stickers = layer.stickers.filter(function (x) { return x.id !== sk.id; });
        selectedStickerId = '';
      } else if (act === 'dup') {
        var copy = JSON.parse(JSON.stringify(sk));
        copy.id = 'sk_' + Date.now(); copy.x = Math.min(90, sk.x + 6); copy.y = Math.min(90, sk.y + 6);
        layer.stickers.push(copy); selectedStickerId = copy.id;
      } else if (act === 'top') {
        layer.stickers = layer.stickers.filter(function (x) { return x.id !== sk.id; });
        layer.stickers.push(sk);
      }
      renderPaperStage(); renderDockSubBar();
    });

    el.addEventListener('pointerdown', function (e) {
      if (dockMode !== 'sticker' || layer.locked || e.target.closest('[data-sk-act]')) return;
      e.preventDefault(); e.stopPropagation();
      if (selectedStickerId !== sk.id) {
        selectedStickerId = sk.id;
        renderPaperStage(); renderDockSubBar();
        return;
      }
      var handle = e.target.closest('[data-tf]');
      var mode = handle ? handle.getAttribute('data-tf') : 'move';
      var pr = paperEl.getBoundingClientRect();
      var cx = pr.left + (sk.x / 100) * pr.width, cy = pr.top + (sk.y / 100) * pr.height;
      var sx = e.clientX, sy = e.clientY, dx = 0, dy = 0, origW = sk.w, moved = false;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}

      function onMove(ev) {
        if (ev.pointerId !== e.pointerId) return;
        moved = true;
        if (mode === 'move') {
          dx = ev.clientX - sx; dy = ev.clientY - sy;
          el.style.transform = 'translate3d(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px), 0) rotate(' + (sk.rot || 0) + 'deg)';
        } else if (mode === 'scale') {
          var dist = Math.hypot(ev.clientX - cx, ev.clientY - cy);
          var sDist = Math.max(12, Math.hypot(sx - cx, sy - cy));
          sk.w = IOT.clamp(Number((origW * (dist / sDist)).toFixed(1)), 8, 140);
          el.style.width = sk.w + '%';
        } else if (mode === 'rot') {
          var ang = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90;
          sk.rot = Math.round(((ang + 540) % 360) - 180);
          el.style.transform = 'translate3d(-50%,-50%,0) rotate(' + sk.rot + 'deg)';
          var im = el.querySelector('img'); if (im) im.setAttribute('data-rot-deg', String(sk.rot));
        }
      }
      function onUp(ev) {
        if (ev.pointerId !== e.pointerId) return;
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        if (!moved) return;
        pushHistory();
        if (mode === 'move') {
          sk.x = Number((sk.x + (dx / Math.max(1, pr.width)) * 100).toFixed(2));
          sk.y = Number((sk.y + (dy / Math.max(1, pr.height)) * 100).toFixed(2));
          el.style.left = sk.x + '%'; el.style.top = sk.y + '%';
          el.style.transform = 'translate3d(-50%,-50%,0) rotate(' + (sk.rot || 0) + 'deg)';
        }
      }
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    });
  }

  function bindSmoothTextBox(el, tb, paperEl) {
    el.addEventListener('click', function (e) {
      var ab = e.target.closest('[data-tb-act]');
      if (!ab) return;
      e.stopPropagation();
      if (ab.getAttribute('data-tb-act') === 'del') {
        pushHistory();
        doc.textBoxes = doc.textBoxes.filter(function (x) { return x.id !== tb.id; });
        selectedTextBoxId = ''; renderPaperStage(); renderDockSubBar();
      } else {
        openTextBoxEditPopover(tb);
      }
    });

    el.addEventListener('pointerdown', function (e) {
      if (dockMode !== 'typo' || e.target.closest('[data-tb-act]')) return;
      e.preventDefault(); e.stopPropagation();
      if (selectedTextBoxId !== tb.id) {
        selectedTextBoxId = tb.id; renderPaperStage(); renderDockSubBar(); return;
      }
      var pr = paperEl.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, dx = 0, dy = 0, moved = false;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) {
        dx = ev.clientX - sx; dy = ev.clientY - sy;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        if (moved) el.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) rotate(' + (tb.rot || 0) + 'deg)';
      }
      function up() {
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up);
        if (moved) {
          pushHistory();
          tb.x = IOT.clamp(Number((tb.x + (dx / Math.max(1, pr.width)) * 100).toFixed(2)), 1, 90);
          tb.y = IOT.clamp(Number((tb.y + (dy / Math.max(1, pr.height)) * 100).toFixed(2)), 1, 94);
          el.style.left = tb.x + '%'; el.style.top = tb.y + '%';
          el.style.transform = 'rotate(' + (tb.rot || 0) + 'deg)';
        } else {
          openTextBoxEditPopover(tb);
        }
      }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
  }

  /* 5. 子面板浮层：顶图精调 / 自定义背景纸图 / 局部混排选字体 / 便利贴编辑 / 和纸胶带库 */
  function openFloatPop(titleHtml, bodyHtml) {
    var box = document.getElementById('iot-st-float-pop');
    if (!box) return null;
    box.style.bottom = '92px';
    box.style.display = 'flex';
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">' + titleHtml + '</span>' +
        '<button type="button" class="iot-ic-btn" id="iot-fp-x">' + IOT.svg('close', 14) + '</button>' +
      '</div>' + bodyHtml;
    box.querySelector('#iot-fp-x').onclick = function () { box.style.display = 'none'; activePop = ''; };
    return box;
  }

  function openHeroAdjustPopover() {
    var box = openFloatPop('顶图装帧与位置精调',
      '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
        '<button type="button" class="iot-btn is-primary" id="iot-ha-up">' + IOT.svg('upload', 13) + '<span>上传顶图</span></button>' +
        '<button type="button" class="iot-btn" id="iot-ha-av">用角色头像</button>' +
        (doc.heroUrl ? '<button type="button" class="iot-btn is-danger" id="iot-ha-rm">移除顶图</button>' : '') +
      '</div>' +
      '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="iot-btn' + (doc.heroMode !== 'frame' ? ' is-primary' : '') + '" id="iot-ha-m1" style="flex:1;">边缘羽化融底</button>' +
        '<button type="button" class="iot-btn' + (doc.heroMode === 'frame' ? ' is-primary' : '') + '" id="iot-ha-m2" style="flex:1;">明信片画幅框</button>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:52px;">缩放</span><input type="range" class="iot-slim-range" id="iot-ha-sc" style="flex:1;" min="100" max="240" value="' + (doc.heroScale || 100) + '"/></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:52px;">左右 X</span><input type="range" class="iot-slim-range" id="iot-ha-px" style="flex:1;" min="0" max="100" value="' + (doc.heroPosX === undefined ? 50 : doc.heroPosX) + '"/></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:52px;">上下 Y</span><input type="range" class="iot-slim-range" id="iot-ha-py" style="flex:1;" min="0" max="100" value="' + (doc.heroPos || 20) + '"/></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:52px;">羽化度</span><input type="range" class="iot-slim-range" id="iot-ha-ft" style="flex:1;" min="0" max="90" value="' + (doc.heroFeather === undefined ? 58 : doc.heroFeather) + '"/></div>'
    );
    if (!box) return;
    box.querySelector('#iot-ha-up').onclick = function () { document.getElementById('iot-st-hero-file').click(); };
    box.querySelector('#iot-ha-av').onclick = function () {
      var av = IOT.data.getActiveAvatarUrl();
      if (!av) { IOT.toast('当前未检测到角色头像'); return; }
      doc.heroUrl = av; renderPaperStage(); openHeroAdjustPopover();
    };
    var rm = box.querySelector('#iot-ha-rm');
    if (rm) rm.onclick = function () { doc.heroUrl = ''; renderPaperStage(); box.style.display = 'none'; renderDockSubBar(); };
    box.querySelector('#iot-ha-m1').onclick = function () { doc.heroMode = 'feather'; renderPaperStage(); openHeroAdjustPopover(); };
    box.querySelector('#iot-ha-m2').onclick = function () { doc.heroMode = 'frame'; renderPaperStage(); openHeroAdjustPopover(); };
    box.querySelector('#iot-ha-sc').oninput = function (e) { doc.heroScale = Number(e.target.value); renderPaperStage(); };
    box.querySelector('#iot-ha-px').oninput = function (e) { doc.heroPosX = Number(e.target.value); renderPaperStage(); };
    box.querySelector('#iot-ha-py').oninput = function (e) { doc.heroPos = Number(e.target.value); renderPaperStage(); };
    box.querySelector('#iot-ha-ft').oninput = function (e) { doc.heroFeather = Number(e.target.value); renderPaperStage(); };
  }

  function openBgImagePopover() {
    var box = openFloatPop('自定义背景纸图与融纸混合',
      '<div style="display:flex;gap:6px;align-items:center;">' +
        '<button type="button" class="iot-btn is-primary" id="iot-bg-up">' + IOT.svg('upload', 13) + '<span>从相册选背景图</span></button>' +
        (doc.bgUrl ? '<button type="button" class="iot-btn is-danger" id="iot-bg-rm">清除底图</button>' : '') +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>底图浓度</span><input type="range" class="iot-slim-range" id="iot-bg-op" style="flex:1;" min="10" max="100" value="' + (doc.bgOp || 82) + '"/></div>' +
      '<div style="display:flex;gap:5px;">' +
        [['multiply', '正片叠底融纸'], ['normal', '原图覆盖'], ['screen', '滤色暗纹']].map(function (m) {
          return '<button type="button" class="iot-btn' + ((doc.bgBlend || 'multiply') === m[0] ? ' is-primary' : '') + '" data-bgm="' + m[0] + '" style="flex:1;">' + m[1] + '</button>';
        }).join('') +
      '</div>'
    );
    if (!box) return;
    box.querySelector('#iot-bg-up').onclick = function () { document.getElementById('iot-st-bg-file').click(); };
    var rm = box.querySelector('#iot-bg-rm');
    if (rm) rm.onclick = function () { doc.bgUrl = ''; renderPaperStage(); box.style.display = 'none'; renderDockSubBar(); };
    box.querySelector('#iot-bg-op').oninput = function (e) { doc.bgOp = Number(e.target.value); renderPaperStage(); };
    box.onclick = function (e) {
      var mb = e.target.closest('[data-bgm]');
      if (!mb) return;
      doc.bgBlend = mb.getAttribute('data-bgm'); renderPaperStage(); openBgImagePopover();
    };
  }

  function openSpanMixPopover(selectedText) {
    var ruleFont = doc.bodyFont, ruleScale = 1.15, ruleCol = 'accent', ruleMark = false;
    var box = openFloatPop('局部选中文字混排（单独改字体/字号/颜色）',
      '<input type="text" class="iot-input" id="iot-sp-txt" value="' + IOT.esc(selectedText || '') + '" placeholder="输入或划选要单独混排的词句..."/>' +
      '<div style="display:flex;gap:6px;align-items:center;"><span style="font-size:11.5px;">混排字体</span><div id="iot-sp-fdd" style="flex:1;"></div></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>局部字号</span><input type="range" class="iot-slim-range" id="iot-sp-sc" style="flex:1;" min="0.75" max="1.9" step="0.05" value="1.15"/><span id="iot-sp-scv">1.15x</span></div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' +
        [['accent', '强调色'], ['ink', '正文色'], ['sub', '浅注色'], ['pen', '当前画笔色']].map(function (c, i) {
          return '<button type="button" class="iot-btn' + (i === 0 ? ' is-primary' : '') + '" data-spc="' + c[0] + '" style="height:25px;">' + c[1] + '</button>';
        }).join('') +
        '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;margin-left:auto;"><input type="checkbox" id="iot-sp-mk"/>荧光底</label>' +
      '</div>' +
      '<button type="button" class="iot-btn is-primary" id="iot-sp-add">应用局部混排</button>' +
      (doc.spanRules.length ? (
        '<div style="display:flex;flex-wrap:wrap;gap:5px;padding-top:4px;border-top:1px solid var(--iot-border);">' +
          doc.spanRules.map(function (r, idx) {
            return '<span class="iot-btn" data-rm-sp="' + idx + '" style="height:22px;font-size:11px;">' + IOT.esc(r.text.slice(0, 8)) + ' ✕</span>';
          }).join('') +
        '</div>'
      ) : '')
    );
    if (!box) return;
    box.querySelector('#iot-sp-fdd').appendChild(IOT.data.createSearchDropdown(
      IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }),
      ruleFont, function (v) { ruleFont = v; IOT.data.ensureCloudFontLoaded(v); }, '字体'
    ));
    box.querySelector('#iot-sp-sc').oninput = function (e) { ruleScale = Number(e.target.value); box.querySelector('#iot-sp-scv').textContent = ruleScale.toFixed(2) + 'x'; };
    box.onclick = function (e) {
      var cb = e.target.closest('[data-spc]');
      if (cb) {
        var k = cb.getAttribute('data-spc');
        ruleCol = k === 'pen' ? IOT.brush.getPenColor() : k;
        Array.prototype.forEach.call(box.querySelectorAll('[data-spc]'), function (b) { b.classList.toggle('is-primary', b === cb); });
        return;
      }
      var rm = e.target.closest('[data-rm-sp]');
      if (rm) {
        pushHistory();
        doc.spanRules.splice(Number(rm.getAttribute('data-rm-sp')), 1);
        renderPaperStage(); openSpanMixPopover('');
      }
    };
    box.querySelector('#iot-sp-add').onclick = function () {
      var t = box.querySelector('#iot-sp-txt').value.trim();
      if (!t) { IOT.toast('请填入要混排的词句'); return; }
      pushHistory();
      doc.spanRules.push({ text: t, font: ruleFont, scale: ruleScale, color: ruleCol, mark: !!box.querySelector('#iot-sp-mk').checked });
      renderPaperStage(); box.style.display = 'none';
      IOT.toast('已对「' + t.slice(0, 10) + '」应用独立混排');
    };
  }

  function openTextBoxEditPopover(tb) {
    var box = openFloatPop('编辑眉批便利贴（可拖动放置在页边任意处）',
      '<textarea class="iot-input" id="iot-tbe-ta" style="height:66px;padding:7px;line-height:1.5;">' + IOT.esc(tb.text) + '</textarea>' +
      '<div style="display:flex;gap:6px;align-items:center;"><div id="iot-tbe-fdd" style="flex:1;"></div>' +
        '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="iot-tbe-bg" ' + (tb.bg ? 'checked' : '') + '/>便签底色</label></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>字号</span><input type="range" class="iot-slim-range" id="iot-tbe-sz" style="flex:1;" min="12" max="36" value="' + (tb.size || 17) + '"/><span>倾角</span><input type="range" class="iot-slim-range" id="iot-tbe-rot" style="width:68px;" min="-25" max="25" value="' + (tb.rot || 0) + '"/></div>' +
      '<button type="button" class="iot-btn is-primary" id="iot-tbe-ok">更新便利贴</button>'
    );
    if (!box) return;
    box.querySelector('#iot-tbe-fdd').appendChild(IOT.data.createSearchDropdown(
      IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }),
      tb.fontId, function (v) { tb.fontId = v; IOT.data.ensureCloudFontLoaded(v); }, '字体'
    ));
    box.querySelector('#iot-tbe-ok').onclick = function () {
      pushHistory();
      tb.text = box.querySelector('#iot-tbe-ta').value.trim() || tb.text;
      tb.size = Number(box.querySelector('#iot-tbe-sz').value);
      tb.rot = Number(box.querySelector('#iot-tbe-rot').value);
      tb.bg = !!box.querySelector('#iot-tbe-bg').checked;
      tb.color = IOT.brush.getPenColor();
      box.style.display = 'none'; renderPaperStage();
    };
  }

  /* 6. 双层底坞第 2 层（Portal 下拉全畅通） */
  function renderDockSubBar() {
    var sub = document.getElementById('iot-st-dock-sub');
    if (!sub || !doc) return;
    sub.innerHTML = '';
    var ribbon = document.createElement('div');
    ribbon.className = 'iot-wps-ribbon';
    sub.appendChild(ribbon);

    if (dockMode === 'layout') {
      ribbon.appendChild(IOT.data.createSearchDropdown(
        IOT.data.STUDIO_TEMPLATES.map(function (t) { return { value: t.id, label: t.name, short: '版式:' + t.name.split('·')[0].trim() }; }),
        doc.template, function (v) { pushHistory(); doc.template = v; renderPaperStage(); }, '版式'
      ));
      ribbon.appendChild(IOT.data.createSearchDropdown(
        IOT.data.PAPER_PALETTES.map(function (p) { return { value: p.id, label: p.name, short: '纸墨:' + p.short, swatch: p.paper }; }),
        doc.paletteId, function (v) { pushHistory(); doc.paletteId = v; renderPaperStage(); }, '纸墨'
      ));

      var cwBtn = document.createElement('button');
      cwBtn.type = 'button'; cwBtn.className = 'iot-wps-slot'; cwBtn.setAttribute('data-open-cwheel', '1');
      cwBtn.innerHTML = IOT.svg('palette', 13) + '<span>三色色环</span>';
      cwBtn.onclick = function (e) {
        e.stopPropagation();
        var pal = getActivePalette();
        IOT.brush.openColorWheel(cwBtn, pal.paper, function (hx, chKey) {
          doc.paletteId = 'custom_live';
          doc.customPalette = IOT.data.buildSmartPaletteFromPaperHex(pal.paper, doc.customPalette || pal, chKey || 'paper', hx);
          renderPaperStage();
        }, [
          { key: 'paper',  label: '纸底色', hex: pal.paper },
          { key: 'text',   label: '正文色', hex: pal.text },
          { key: 'accent', label: '强调色', hex: pal.accent }
        ]);
      };
      ribbon.appendChild(cwBtn);

      ribbon.appendChild(IOT.data.createSearchDropdown([
        { value: 'none', label: '净面素笺', short: '纸纹:素笺' },
        { value: 'grid', label: '手账方格', short: '纸纹:方格' },
        { value: 'dot',  label: '灵感点阵', short: '纸纹:点阵' },
        { value: 'lined',label: '横线信笺', short: '纸纹:信笺' }
      ], doc.bgTex, function (v) { doc.bgTex = v; renderPaperStage(); }, '纸纹'));

      var bgBtn = document.createElement('button');
      bgBtn.type = 'button'; bgBtn.className = 'iot-wps-slot';
      bgBtn.innerHTML = IOT.svg('image', 13) + '<span>' + (doc.bgUrl ? '底图已设▾' : '+自选底图') + '</span>';
      bgBtn.onclick = openBgImagePopover;
      ribbon.appendChild(bgBtn);

      var heroBtn = document.createElement('button');
      heroBtn.type = 'button'; heroBtn.className = 'iot-wps-slot';
      heroBtn.innerHTML = IOT.svg('image', 13) + '<span>' + (doc.heroUrl ? '顶图精调▾' : '+装帧顶图') + '</span>';
      heroBtn.onclick = openHeroAdjustPopover;
      ribbon.appendChild(heroBtn);

    } else if (dockMode === 'typo') {
      ribbon.appendChild(IOT.data.createSearchDropdown(
        IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '正文:' + f.short, fontStack: f.stack }; }),
        doc.bodyFont, function (v) { doc.bodyFont = v; IOT.data.ensureCloudFontLoaded(v); renderPaperStage(); }, '正文'
      ));
      ribbon.appendChild(IOT.data.createSearchDropdown(
        IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '标题:' + f.short, fontStack: f.stack }; }),
        doc.titleFont, function (v) { doc.titleFont = v; IOT.data.ensureCloudFontLoaded(v); renderPaperStage(); }, '标题'
      ));

      var szMinus = document.createElement('button'); szMinus.type = 'button'; szMinus.className = 'iot-wps-slot'; szMinus.textContent = '全字-';
      szMinus.onclick = function () { doc.fontSize = Math.max(12, doc.fontSize - 0.5); renderPaperStage(); };
      var szPlus = document.createElement('button'); szPlus.type = 'button'; szPlus.className = 'iot-wps-slot'; szPlus.textContent = '全字+';
      szPlus.onclick = function () { doc.fontSize = Math.min(24, doc.fontSize + 0.5); renderPaperStage(); };
      ribbon.appendChild(szMinus); ribbon.appendChild(szPlus);

      var spanBtn = document.createElement('button'); spanBtn.type = 'button'; spanBtn.className = 'iot-wps-slot';
      spanBtn.innerHTML = IOT.svg('highlighter', 13) + '<span>局部混排▾</span>';
      spanBtn.onclick = function () {
        var sel = window.getSelection ? window.getSelection().toString().trim() : '';
        openSpanMixPopover(sel);
      };
      ribbon.appendChild(spanBtn);

      var addTb = document.createElement('button'); addTb.type = 'button'; addTb.className = 'iot-wps-slot';
      addTb.innerHTML = IOT.svg('plus', 13) + '<span>眉批便利贴</span>';
      addTb.onclick = function () {
        pushHistory();
        var id = 'tb_' + Date.now();
        doc.textBoxes.push({ id: id, x: 18, y: 26, text: '轻点改字，按住拖位置', fontId: 'xieyi', size: 17, color: getActivePalette().accent, rot: -3, bg: true });
        selectedTextBoxId = id; renderPaperStage(); openTextBoxEditPopover(doc.textBoxes[doc.textBoxes.length - 1]);
      };
      ribbon.appendChild(addTb);

    } else if (dockMode === 'brush') {
      var curB = IOT.brush.getActiveBrush(), curLy = getActivePaintLayer();
      var bBtn = document.createElement('button');
      bBtn.type = 'button'; bBtn.className = 'iot-wps-slot' + (brushTool === 'pen' ? ' is-active' : '');
      bBtn.setAttribute('data-open-brushbox', '1');
      bBtn.innerHTML = IOT.svg('pen', 13) + '<span>' + IOT.esc(curB.name) + ' ' + curB.size + '▾</span>';
      bBtn.onclick = function (e) {
        e.stopPropagation();
        if (brushTool !== 'pen') { brushTool = 'pen'; renderDockSubBar(); return; }
        IOT.brush.openBrushBox(bBtn, function () { renderDockSubBar(); });
      };
      ribbon.appendChild(bBtn);

      var erBtn = document.createElement('button');
      erBtn.type = 'button'; erBtn.className = 'iot-wps-slot' + (brushTool === 'eraser' ? ' is-active' : '');
      erBtn.innerHTML = IOT.svg('eraser', 13) + '<span>橡皮</span>';
      erBtn.onclick = function () { brushTool = 'eraser'; renderDockSubBar(); };
      ribbon.appendChild(erBtn);

      var cBtn = document.createElement('button');
      cBtn.type = 'button'; cBtn.className = 'iot-wps-slot'; cBtn.setAttribute('data-open-cwheel', '1');
      cBtn.innerHTML = '<span style="width:13px;height:13px;border-radius:3px;background:' + IOT.brush.getPenColor() + ';border:1px solid #fff;"></span><span>墨色环</span>';
      cBtn.onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(cBtn, IOT.brush.getPenColor(), function () { renderDockSubBar(); }); };
      ribbon.appendChild(cBtn);

      var lySwitch = document.createElement('button');
      lySwitch.type = 'button'; lySwitch.className = 'iot-wps-slot';
      lySwitch.innerHTML = IOT.svg('layers', 13) + '<span>落笔:' + IOT.esc(curLy ? curLy.name : '') + '</span>';
      lySwitch.onclick = toggleLayersDrawer;
      ribbon.appendChild(lySwitch);

    } else if (dockMode === 'sticker') {
      var addImg = document.createElement('button'); addImg.type = 'button'; addImg.className = 'iot-wps-slot';
      addImg.innerHTML = IOT.svg('upload', 13) + '<span>相册贴图</span>';
      addImg.onclick = function () { document.getElementById('iot-st-sk-file').click(); };
      ribbon.appendChild(addImg);

      var avBtn = document.createElement('button'); avBtn.type = 'button'; avBtn.className = 'iot-wps-slot';
      avBtn.innerHTML = IOT.svg('image', 13) + '<span>角色拍立得</span>';
      avBtn.onclick = function () {
        var av = IOT.data.getActiveAvatarUrl();
        if (!av) { IOT.toast('当前未检测到角色头像'); return; }
        addStickerToActiveLayer(av, 'polaroid', false);
      };
      ribbon.appendChild(avBtn);

      var tapeBtn = document.createElement('button'); tapeBtn.type = 'button'; tapeBtn.className = 'iot-wps-slot';
      tapeBtn.innerHTML = IOT.svg('tape', 13) + '<span>4款和纸胶带▾</span>';
      tapeBtn.onclick = function () {
        var col = getActivePalette().accent;
        var box = openFloatPop('点选一款手撕和纸胶带贴入画布',
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            WASHI_PRESETS.map(function (w) {
              var u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(w.svg(col));
              return '<button type="button" data-wpreset="' + w.id + '" style="padding:8px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);cursor:pointer;text-align:center;">' +
                '<img src="' + u + '" style="width:100%;height:26px;object-fit:cover;border-radius:2px;margin-bottom:4px;"/>' +
                '<div style="font-size:11.5px;color:var(--iot-text);">' + w.name + '</div></button>';
            }).join('') +
          '</div>'
        );
        if (!box) return;
        box.onclick = function (ev) {
          var wb = ev.target.closest('[data-wpreset]');
          if (!wb) return;
          var found = WASHI_PRESETS.find(function (x) { return x.id === wb.getAttribute('data-wpreset'); });
          var u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(found.svg(col));
          box.style.display = 'none';
          addStickerToActiveLayer(u, 'none', true);
        };
      };
      ribbon.appendChild(tapeBtn);

      var curSk = findSelectedSticker();
      if (curSk) {
        ribbon.appendChild(IOT.data.createSearchDropdown([
          { value: 'normal',     label: '正常覆盖',           short: '混合:正常' },
          { value: 'multiply',   label: '正片叠底 (去白底)', short: '混合:去白底' },
          { value: 'screen',     label: '滤色发光 (去黑底)', short: '混合:去黑底' },
          { value: 'soft-light', label: '柔光融纸',           short: '混合:柔光' },
          { value: 'vintage',    label: '复古胶片褪色',       short: '混合:褪色' }
        ], curSk.sk.blend || 'normal', function (v) { curSk.sk.blend = v; renderPaperStage(); }, '混合'));

        ribbon.appendChild(IOT.data.createSearchDropdown([
          { value: 'none',     label: '无框直角',     short: '框:直角' },
          { value: 'feather',  label: '边缘柔和融底', short: '框:融底' },
          { value: 'frame',    label: '明信片细边',   short: '框:画幅' },
          { value: 'polaroid', label: '拍立得白边',   short: '框:拍立得' },
          { value: 'circle',   label: '圆形徽章裁切', short: '框:圆形' }
        ], curSk.sk.frame || 'none', function (v) { curSk.sk.frame = v; renderPaperStage(); }, '框型'));
      }

    } else if (dockMode === 'chat') {
      var hasApi = !!(IOT.settings && IOT.settings.apiUrl && IOT.settings.apiKey);
      var openLogBtn = document.createElement('button');
      openLogBtn.type = 'button'; openLogBtn.className = 'iot-wps-slot is-active';
      openLogBtn.innerHTML = IOT.svg('chat', 13) + '<span>信笺窗 (' + chatLog.length + ')</span>';
      openLogBtn.onclick = openCompanionChatDrawer;
      ribbon.appendChild(openLogBtn);

      var inp = document.createElement('input');
      inp.type = 'text'; inp.className = 'iot-input'; inp.style.flex = '1'; inp.style.minWidth = '130px'; inp.style.height = '28px';
      inp.placeholder = hasApi ? '和TA聊这页手账（点发送才调1次API）...' : '点左侧「信笺窗」查看效果或去设置配API';
      var sendBtn = document.createElement('button'); sendBtn.type = 'button'; sendBtn.className = 'iot-btn is-primary';
      sendBtn.innerHTML = IOT.svg('send', 13) + '<span>发送</span>';
      var shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'iot-btn';
      shareBtn.innerHTML = IOT.svg('sparkle', 13) + '<span>递看全图</span>';

      sendBtn.onclick = function () { askCompanionOnStudio(inp.value.trim(), false); inp.value = ''; };
      shareBtn.onclick = function () { askCompanionOnStudio('请看看我刚做好的这页手账，写一句能贴在页边的回批。', true); };
      ribbon.appendChild(inp); ribbon.appendChild(sendBtn); ribbon.appendChild(shareBtn);
    }
  }

  function findSelectedSticker() {
    for (var i = 0; i < doc.layers.length; i++) {
      var ly = doc.layers[i];
      if (ly.kind !== 'paint' || !ly.stickers) continue;
      var found = ly.stickers.find(function (s) { return s.id === selectedStickerId; });
      if (found) return { ly: ly, sk: found };
    }
    return null;
  }

  function addStickerToActiveLayer(url, frameType, isWashi) {
    var ly = getActivePaintLayer();
    if (!ly) return;
    pushHistory();
    var id = 'sk_' + Date.now();
    ly.stickers.push({ id: id, url: url, x: 50, y: 40, w: isWashi ? 52 : 44, rot: isWashi ? -3 : 0, blend: 'normal', frame: frameType || 'none', isWashi: !!isWashi, opacity: 1 });
    selectedStickerId = id;
    dockMode = 'sticker';
    syncDockMainHighlight();
    renderPaperStage();
    renderDockSubBar();
  }

  /* 7. 伴读轻聊可视化信笺窗 + 紧凑纵向图层栈 + 独立居中导图弹窗 */
  function openCompanionChatDrawer() {
    var charName = IOT.getCharName();
    var hasApi = !!(IOT.settings && IOT.settings.apiUrl && IOT.settings.apiKey);
    var demoHtml = !chatLog.length
      ? ('<div style="padding:10px;border-radius:8px;background:var(--iot-card);border:1px dashed var(--iot-border);font-size:12px;color:var(--iot-text-sub);line-height:1.6;">' +
          '<b>效果说明（平时 0 Token 消耗）：</b><br/>当你主动发消息或点「递看全图」时，' + IOT.esc(charName) + ' 会结合《心语回响》记忆或世界书，在这里弹出回信小卡片；点卡片下的 <b>[+贴成朱批]</b> 就能把 TA 的手写回话直接贴进你的手账纸上！' +
          (!hasApi ? '<div style="margin-top:6px;"><button type="button" class="iot-btn is-primary" id="iot-go-apiset">去总馆配置 API</button></div>' : '') +
        '</div>')
      : chatLog.map(function (m, idx) {
          return '<div style="padding:9px 11px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<div style="font-size:11.5px;font-weight:700;color:var(--iot-accent);">' + IOT.esc(m.who) + '</div>' +
            '<div style="font-size:12.5px;line-height:1.6;">' + IOT.esc(m.text) + '</div>' +
            (!m.isUser ? ('<button type="button" class="iot-btn" data-pin-reply="' + idx + '" style="align-self:flex-end;height:23px;font-size:11px;">+ 贴成手账朱批便利贴</button>') : '') +
          '</div>';
        }).join('');

    var box = openFloatPop(IOT.esc(charName) + ' 的伴读信笺匣', '<div style="display:flex;flex-direction:column;gap:7px;max-height:42vh;overflow-y:auto;">' + demoHtml + '</div>');
    if (!box) return;
    var goApi = box.querySelector('#iot-go-apiset');
    if (goApi) goApi.onclick = function () {
      box.style.display = 'none';
      document.getElementById('iot-studio-overlay').classList.remove('is-open');
      if (IOT.vault) IOT.vault.openHub('settings');
    };
    box.onclick = function (e) {
      var pb = e.target.closest('[data-pin-reply]');
      if (!pb) return;
      var msg = chatLog[Number(pb.getAttribute('data-pin-reply'))];
      if (!msg) return;
      pushHistory();
      doc.textBoxes.push({ id: 'tb_' + Date.now(), x: 14, y: 72, text: '「' + msg.text + '」 — ' + msg.who, fontId: 'xieyi', size: 15, color: getActivePalette().accent, rot: -2, bg: true });
      box.style.display = 'none';
      renderPaperStage();
      IOT.toast('已作为手写朱批贴入手账页！');
    };
  }

  async function askCompanionOnStudio(promptTxt, attachSnap) {
    if (!promptTxt) { openCompanionChatDrawer(); return; }
    var charName = IOT.getCharName();
    var roleCtx = await IOT.data.buildRoleContextBlock();
    var sys = '你是 ' + charName + '。正陪伴用户制作手账页《' + doc.title + '》。请完全保持你的人设性格，写下1~2句自然有温度的手账回评（70字以内），绝不催睡。\n' + roleCtx;
    var usr = '【手账正文】：\n' + (doc.bodyText || '').slice(0, 900) + '\n\n【用户对你说】：' + promptTxt;
    var snap = '';
    if (attachSnap) {
      IOT.toast('正在打包手账画面递给 ' + charName + '...');
      try { snap = await exportElementAsPng(document.getElementById('iot-st-paper'), getActivePalette().bg, [doc.bodyFont, doc.titleFont]); } catch (_) {}
    } else {
      IOT.toast(charName + ' 正在提笔回信...');
    }
    var reply = await IOT.data.askLLM(sys, usr, snap);
    if (!reply) return;
    chatLog.unshift({ who: charName, text: IOT.data.cleanTextByStripTags(reply), isUser: false });
    renderDockSubBar();
    openCompanionChatDrawer();
  }

  function toggleLayersDrawer() {
    var box = document.getElementById('iot-st-float-pop');
    if (!box) return;
    if (activePop === 'layers' && box.style.display === 'flex') { box.style.display = 'none'; activePop = ''; return; }
    activePop = 'layers';

    function paintList() {
      openFloatPop('三明治图层栈 (' + doc.layers.length + '/8 · 点名称直接切换落笔层)',
        '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--iot-text-sub);">' +
          '<span>越靠上的图层越盖在上面（字下层画水彩绝不糊字）</span>' +
          '<button type="button" class="iot-btn is-primary" id="iot-ly-add" style="height:24px;">+ 新画层</button>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:5px;max-height:220px;overflow-y:auto;">' +
          doc.layers.slice().reverse().map(function (ly) {
            var rIdx = doc.layers.indexOf(ly);
            var isAct = (ly.kind === 'paint' && ly.id === doc.activeLayerId && dockMode !== 'typo') || (ly.kind === 'prose' && dockMode === 'typo');
            return '<div style="display:flex;align-items:center;gap:5px;padding:5px 8px;border-radius:7px;background:' + (isAct ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (isAct ? 'var(--iot-accent)' : 'var(--iot-border)') + ';">' +
              '<button type="button" class="iot-ic-btn" data-lvis="' + rIdx + '" style="width:24px;height:24px;">' + IOT.svg(ly.visible ? 'eye' : 'eyeOff', 13) + '</button>' +
              '<div data-lpick="' + rIdx + '" style="flex:1;min-width:0;cursor:pointer;font-size:12px;font-weight:' + (isAct ? '700' : '400') + ';overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
                IOT.esc(ly.name) + (isAct ? ' · 当前' : '') +
              '</div>' +
              '<input type="range" class="iot-slim-range" data-lop="' + rIdx + '" style="width:48px;" min="10" max="100" value="' + Math.round((ly.opacity === undefined ? 1 : ly.opacity) * 100) + '"/>' +
              '<button type="button" class="iot-ic-btn" data-llock="' + rIdx + '" style="width:24px;height:24px;opacity:' + (ly.locked ? '1' : '0.32') + ';">' + IOT.svg('lock', 12) + '</button>' +
              '<button type="button" class="iot-ic-btn" data-lup="' + rIdx + '" style="width:22px;height:24px;font-size:12px;">↑</button>' +
              '<button type="button" class="iot-ic-btn" data-ldn="' + rIdx + '" style="width:22px;height:24px;font-size:12px;">↓</button>' +
              (ly.kind === 'paint' && doc.layers.length > 2 ? '<button type="button" class="iot-ic-btn" data-ldel="' + rIdx + '" style="width:24px;height:24px;color:#e27878;">' + IOT.svg('trash', 12) + '</button>' : '') +
            '</div>';
          }).join('') +
        '</div>'
      );

      box.querySelector('#iot-ly-add').onclick = function () {
        if (doc.layers.length >= 8) { IOT.toast('最多 8 个图层'); return; }
        var nl = { id: 'ly_' + Date.now(), name: '手绘贴图层 ' + doc.layers.length, kind: 'paint', visible: true, locked: false, opacity: 1, blend: 'normal', strokes: [], stickers: [] };
        doc.layers.push(nl); doc.activeLayerId = nl.id;
        if (dockMode === 'typo') { dockMode = 'brush'; syncDockMainHighlight(); }
        renderPaperStage(); renderDockSubBar(); paintList();
      };

      box.onclick = function (e) {
        if (e.target.closest('#iot-fp-x')) { box.style.display = 'none'; activePop = ''; return; }
        var pk = e.target.closest('[data-lpick]');
        if (pk) {
          var pl = doc.layers[Number(pk.getAttribute('data-lpick'))];
          if (pl.kind === 'prose') { dockMode = 'typo'; }
          else { doc.activeLayerId = pl.id; if (dockMode !== 'brush' && dockMode !== 'sticker') dockMode = 'brush'; }
          syncDockMainHighlight(); renderPaperStage(); renderDockSubBar(); paintList(); return;
        }
        var vs = e.target.closest('[data-lvis]');
        if (vs) { var vl = doc.layers[Number(vs.getAttribute('data-lvis'))]; vl.visible = !vl.visible; renderPaperStage(); paintList(); return; }
        var lk = e.target.closest('[data-llock]');
        if (lk) { var ll = doc.layers[Number(lk.getAttribute('data-llock'))]; ll.locked = !ll.locked; renderPaperStage(); paintList(); return; }
        var up = e.target.closest('[data-lup]');
        if (up) {
          var i = Number(up.getAttribute('data-lup'));
          if (i < doc.layers.length - 1) { var t = doc.layers[i]; doc.layers[i] = doc.layers[i + 1]; doc.layers[i + 1] = t; renderPaperStage(); paintList(); }
          return;
        }
        var dn = e.target.closest('[data-ldn]');
        if (dn) {
          var j = Number(dn.getAttribute('data-ldn'));
          if (j > 0) { var t2 = doc.layers[j]; doc.layers[j] = doc.layers[j - 1]; doc.layers[j - 1] = t2; renderPaperStage(); paintList(); }
          return;
        }
        var dl = e.target.closest('[data-ldel]');
        if (dl) { doc.layers.splice(Number(dl.getAttribute('data-ldel')), 1); getActivePaintLayer(); renderPaperStage(); renderDockSubBar(); paintList(); }
      };

      Array.prototype.forEach.call(box.querySelectorAll('[data-lop]'), function (rng) {
        rng.oninput = function () { doc.layers[Number(rng.getAttribute('data-lop'))].opacity = Number(rng.value) / 100; renderPaperStage(); };
      });
    }
    paintList();
  }

  /* 独立居中全屏导图预览模态框（彻底根治图六横排腰斩） */
  function showExportPreviewModal(pngUrl, titleStr) {
    var m = document.getElementById('iot-st-export-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'iot-st-export-modal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);display:none;align-items:center;justify-content:center;padding:12px;pointer-events:auto;z-index:2000088;';
      document.getElementById('iot-root').appendChild(m);
    }
    m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:520px;max-height:90vh;background:var(--iot-bg);border:1.5px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
        '<div class="iot-topbar-38">' +
          '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">超清长图已生成（长按图片存相册）</span>' +
          '<div style="display:flex;gap:6px;align-items:center;">' +
            '<button type="button" class="iot-btn is-primary" id="iot-em-dl" style="height:26px;">' + IOT.svg('download', 13) + '<span>下载PNG</span></button>' +
            '<button type="button" class="iot-ic-btn" id="iot-em-x">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="flex:1;overflow-y:auto;padding:14px;text-align:center;-webkit-overflow-scrolling:touch;">' +
          '<img src="' + pngUrl + '" alt="export" style="max-width:100%;height:auto;border-radius:8px;border:1px solid var(--iot-border);"/>' +
        '</div>' +
      '</div>';
    m.querySelector('#iot-em-x').onclick = function () { m.style.display = 'none'; m.innerHTML = ''; };
    m.querySelector('#iot-em-dl').onclick = function () {
      var a = document.createElement('a'); a.href = pngUrl; a.download = String(titleStr || 'InkOfTime').replace(/[\\/:*?"<>|]/g, '_') + '.png'; a.click();
    };
  }

  /* 8. 外壳挂载 */
  function syncDockMainHighlight() {
    Array.prototype.forEach.call(document.querySelectorAll('#iot-st-dock-main [data-dm]'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-dm') === dockMode);
    });
  }

  function mountStudioShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-studio-overlay')) return;
    var ov = document.createElement('div');
    ov.id = 'iot-studio-overlay';
    ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div class="iot-topbar-38">' +
        '<div style="display:flex;align-items:center;gap:4px;min-width:0;flex:1;">' +
          '<button type="button" class="iot-ic-btn" data-top="close" title="返回">' + IOT.svg('back', 17) + '</button>' +
          '<input type="text" class="iot-input" id="iot-st-title-inp" style="height:26px;flex:1;min-width:70px;max-width:180px;font-weight:600;" placeholder="手账标题..."/>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:3px;">' +
          '<button type="button" class="iot-ic-btn" data-top="undo" title="撤销">' + IOT.svg('undo', 15) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-top="redo" title="重做">' + IOT.svg('redo', 15) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-top="layers" title="三明治图层">' + IOT.svg('layers', 15) + '</button>' +
          '<button type="button" class="iot-btn" data-top="save" style="height:26px;padding:0 8px;">存馆</button>' +
          '<button type="button" class="iot-btn is-primary" data-top="export" style="height:26px;padding:0 8px;">' + IOT.svg('upRight', 13) + '<span>导图</span></button>' +
        '</div>' +
      '</div>' +
      '<div id="iot-st-viewport" style="flex:1;overflow-y:auto;padding:14px 10px;position:relative;-webkit-overflow-scrolling:touch;"></div>' +
      '<div id="iot-st-float-pop" class="iot-wps-popover" style="display:none;"></div>' +
      '<div class="iot-dock-wrap">' +
        '<div class="iot-dock-sub" id="iot-st-dock-sub"></div>' +
        '<div class="iot-dock-main" id="iot-st-dock-main">' +
          '<button type="button" class="iot-dock-item" data-dm="layout">' + IOT.svg('layout', 16) + '<span>纸张版式</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="typo">' + IOT.svg('type', 16) + '<span>打字混排</span></button>' +
          '<button type="button" class="iot-dock-item is-on" data-dm="brush">' + IOT.svg('pen', 16) + '<span>画笔批注</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="sticker">' + IOT.svg('image', 16) + '<span>贴图胶带</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="chat">' + IOT.svg('chat', 16) + '<span>伴读轻聊</span></button>' +
        '</div>' +
      '</div>' +
      '<input type="file" id="iot-st-sk-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-st-hero-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-st-bg-file" accept="image/*" style="display:none;"/>';

    root.appendChild(ov);

    ov.querySelector('#iot-st-title-inp').addEventListener('input', function (e) {
      if (doc) { doc.title = e.target.value; renderPaperStage(); }
    });

    ov.querySelector('#iot-st-viewport').addEventListener('click', function (e) {
      if (e.target.id === 'iot-st-viewport' || e.target.id === 'iot-st-paper') {
        var hadSel = !!(selectedStickerId || selectedTextBoxId);
        selectedStickerId = ''; selectedTextBoxId = '';
        var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
        if (hadSel) { renderPaperStage(); renderDockSubBar(); }
      }
    });

    ov.querySelector('#iot-st-dock-main').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dm]');
      if (!btn) return;
      dockMode = btn.getAttribute('data-dm');
      var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
      syncDockMainHighlight();
      renderPaperStage();
      renderDockSubBar();
    });

    ov.querySelector('.iot-topbar-38').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-top]');
      if (!b || !doc) return;
      var act = b.getAttribute('data-top');
      if (act === 'close') {
        ov.classList.remove('is-open');
      } else if (act === 'undo' && undoStack.length) {
        redoStack.push(JSON.stringify(doc)); doc = JSON.parse(undoStack.pop());
        renderPaperStage(); renderDockSubBar();
      } else if (act === 'redo' && redoStack.length) {
        undoStack.push(JSON.stringify(doc)); doc = JSON.parse(redoStack.pop());
        renderPaperStage(); renderDockSubBar();
      } else if (act === 'layers') {
        toggleLayersDrawer();
      } else if (act === 'save') {
        doc.updatedAt = Date.now();
        var list = IOT.data.getStudios();
        var idx = list.findIndex(function (x) { return x.id === doc.id; });
        if (idx >= 0) list[idx] = JSON.parse(JSON.stringify(doc)); else list.unshift(JSON.parse(JSON.stringify(doc)));
        await IOT.data.saveStudiosAsync(list);
        if (IOT.vault && IOT.vault.refresh) IOT.vault.refresh();
        IOT.toast('手账《' + doc.title + '》已存入总馆');
      } else if (act === 'export') {
        selectedStickerId = ''; selectedTextBoxId = '';
        var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
        renderPaperStage();
        IOT.toast('正在合成超清全字 PNG 长图...');
        setTimeout(async function () {
          try {
            var fontsUsed = [doc.bodyFont, doc.titleFont]
              .concat(doc.textBoxes.map(function (t) { return t.fontId; }))
              .concat(doc.spanRules.map(function (r) { return r.font; }));
            var url = await exportElementAsPng(document.getElementById('iot-st-paper'), getActivePalette().bg, fontsUsed);
            showExportPreviewModal(url, doc.title);
          } catch (_) { IOT.toast('导图失败，请重试'); }
        }, 80);
      }
    });

    ov.querySelector('#iot-st-sk-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      var url = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92);
      addStickerToActiveLayer(url, 'none', false);
    });

    ov.querySelector('#iot-st-hero-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f || !doc) return;
      doc.heroUrl = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92);
      renderPaperStage(); renderDockSubBar(); openHeroAdjustPopover();
    });

    ov.querySelector('#iot-st-bg-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f || !doc) return;
      doc.bgUrl = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.90);
      renderPaperStage(); renderDockSubBar(); openBgImagePopover();
    });
  }

  function openStudio(seedOrId) {
    mountStudioShell();
    undoStack = []; redoStack = []; selectedStickerId = ''; selectedTextBoxId = '';
    if (typeof seedOrId === 'string') {
      var found = IOT.data.getStudios().find(function (s) { return s.id === seedOrId; });
      doc = makeDefaultDoc(found || null);
    } else if (seedOrId && typeof seedOrId === 'object') {
      doc = makeDefaultDoc(seedOrId);
    } else if (!doc) {
      doc = makeDefaultDoc(null);
    }
    var inp = document.getElementById('iot-st-title-inp');
    if (inp) inp.value = doc.title;
    document.getElementById('iot-studio-overlay').classList.add('is-open');
    syncDockMainHighlight();
    renderPaperStage();
    renderDockSubBar();
  }

  IOT.canvas = {
    init: mountStudioShell,
    openStudio: openStudio,
    exportElementAsPng: exportElementAsPng,
    showExportPreviewModal: showExportPreviewModal
  };

})();
