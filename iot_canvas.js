(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var doc = null;
  var dockMode = 'brush';    // layout | typo | brush | sticker | chat
  var subBarVisible = true;  // 再点一次底栏同标签即可收起二级条
  var brushTool = 'pen';     // pen | highlighter | shape | eraser
  var studioShape = 'heart';
  var activePop = '';
  var selectedStickerId = '', selectedTextBoxId = '', selectedInlineId = '';
  var undoStack = [], redoStack = [], chatLog = [];
  var isDirty = false;
  var viewZoom = 1, viewPanX = 0, viewPanY = 0;

  var WASHI_PRESETS = [
    { id: 'sakura_dot', name: '樱粉波点封条', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="42"><rect width="240" height="42" fill="' + c + '"/><g fill="#fff" opacity="0.55"><circle cx="20" cy="13" r="3.2"/><circle cx="52" cy="29" r="3.2"/><circle cx="84" cy="13" r="3.2"/><circle cx="116" cy="29" r="3.2"/><circle cx="148" cy="13" r="3.2"/><circle cx="180" cy="29" r="3.2"/><circle cx="212" cy="13" r="3.2"/></g></svg>'; } },
    { id: 'post_stamp', name: '复古火漆邮戳', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="42"><rect width="240" height="42" fill="#e9decb"/><rect x="5" y="5" width="230" height="32" fill="none" stroke="' + c + '" stroke-width="1.2"/><text x="120" y="25" text-anchor="middle" fill="' + c + '" font-family="Georgia,serif" font-size="11" font-weight="bold" letter-spacing="3">INK OF TIME · ARCHIVE</text></svg>'; } },
    { id: 'plaid_grid', name: '莫兰迪格纹贴', svg: function (c) { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="42"><rect width="240" height="42" fill="' + c + '"/><path d="M0 10h240M0 21h240M0 32h240M24 0v42M48 0v42M72 0v42M96 0v42M120 0v42M144 0v42M168 0v42M192 0v42M216 0v42" stroke="#fff" stroke-width="1.2" opacity="0.38"/></svg>'; } },
    { id: 'gold_star',  name: '曜黑烫金星芒', svg: function () { return '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="42"><rect width="240" height="42" fill="#201c22"/><path d="M10 21h220" stroke="#e5c38e" stroke-width="0.9" stroke-dasharray="4 6"/><text x="120" y="25" text-anchor="middle" fill="#e5c38e" font-size="12" letter-spacing="8">✦ ✧ ✦ ✧ ✦</text></svg>'; } }
  ];

  function makeDefaultDoc(initData) {
    var base = {
      id: 'st_' + Date.now(),
      title: '无题手札',
      subtitle: IOT.getCharName() + ' · 拾光岁帖',
      sealText: '拾光珍藏',
      epigraph: '',
      template: 'suities_poster',
      ratio: 'auto',
      paletteId: 'warm_book',
      customPalette: null,
      bodyFont: 'chuxia',
      titleFont: 'zhimang',
      fontSize: 15.5,
      bgTex: 'none', bgUrl: '', bgBlend: 'multiply', bgOp: 82,
      heroUrl: '', heroMode: 'feather', heroHeight: 230, heroScale: 100, heroPosX: 50, heroPos: 20, heroFeather: 55,
      bodyText: '题记：风雪夜归人，灯火温旧梦。\n在此处落笔写下你想珍藏的片段，或插入「嵌段插图」自动推开上下文字不挡字。\n切至「画笔批注」可用气喷枪晕染底色、停顿一笔拉直，或开启图层透明像素锁。',
      inlineImages: [], // { id, url, afterPara, widthPct, frame, caption }
      spanRules: [],
      textBoxes: [],
      activeLayerId: 'ly_over',
      layers: [
        { id: 'ly_under', name: '字下水彩铺底', kind: 'paint', visible: true, locked: false, alphaLock: false, opacity: 1, blend: 'multiply', strokes: [], stickers: [] },
        { id: 'ly_prose', name: '排版正文与插图', kind: 'prose', visible: true, locked: false, opacity: 1 },
        { id: 'ly_over',  name: '字上钢笔贴纸', kind: 'paint', visible: true, locked: false, alphaLock: false, opacity: 1, blend: 'normal', strokes: [], stickers: [] }
      ],
      updatedAt: Date.now()
    };
    return initData ? Object.assign(base, JSON.parse(JSON.stringify(initData))) : base;
  }

  function pushHistory() {
    if (!doc) return;
    isDirty = true;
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
    if (!ly) { ly = doc.layers.find(function (l) { return l.kind === 'paint'; }); if (ly) doc.activeLayerId = ly.id; }
    return ly;
  }

  function applyViewZoomTransform() {
    var wrap = document.getElementById('iot-st-zoom-stage'), btn = document.getElementById('iot-st-zoom-btn');
    if (wrap) {
      wrap.style.transformOrigin = 'center top';
      wrap.style.transform = (viewZoom === 1 && viewPanX === 0 && viewPanY === 0) ? 'none' : ('translate3d(' + viewPanX.toFixed(1) + 'px,' + viewPanY.toFixed(1) + 'px,0) scale(' + viewZoom.toFixed(3) + ')');
    }
    if (btn) btn.textContent = Math.round(viewZoom * 100) + '%';
  }
  function resetViewZoom() { viewZoom = 1; viewPanX = 0; viewPanY = 0; applyViewZoomTransform(); }

  /* 1. 智能提取题记/时间/地点元数据 + 局部混排 */
  function extractProseMetaAndLines(rawText) {
    var lines = String(rawText || '').split(/\r?\n/);
    var meta = { time: '', loc: '', seq: '', epigraph: doc.epigraph || '' }, bodyLines = [];
    lines.forEach(function (ln, idx) {
      var t = ln.trim();
      if (idx < 7) {
        var mTime = t.match(/^(?:时间|日期|时辰)[：:]\s*(.+)$/); if (mTime) { meta.time = mTime[1].trim(); return; }
        var mLoc = t.match(/^(?:地点|位置|场景)[：:]\s*(.+)$/); if (mLoc) { meta.loc = mLoc[1].trim(); return; }
        var mWea = t.match(/^(?:天气|气候)[：:]\s*(.+)$/); if (mWea) { meta.loc = (meta.loc ? meta.loc + ' · ' : '') + mWea[1].trim(); return; }
        var mSeq = t.match(/^(?:序号|章节|幕)[：:]\s*(.+)$/); if (mSeq) { meta.seq = mSeq[1].trim(); return; }
        var mTtl = t.match(/^(?:标题|篇名)[：:]\s*(.+)$/); if (mTtl) { if (!doc.title || doc.title === '无题手札') doc.title = mTtl[1].trim(); return; }
        var mEpi = t.match(/^(?:题记|引语|引言|导语)[：:]\s*(.+)$/); if (mEpi) { meta.epigraph = mEpi[1].trim(); return; }
      }
      bodyLines.push(ln);
    });
    return { meta: meta, bodyLines: bodyLines.length ? bodyLines : [''] };
  }

  function applyCustomSpanRulesToHtml(htmlStr, spanRules, pal) {
    if (!htmlStr || !Array.isArray(spanRules) || !spanRules.length) return htmlStr;
    var allFonts = IOT.data.getAllFonts(), out = htmlStr;
    spanRules.forEach(function (rule) {
      var targetTxt = IOT.esc(String((rule && rule.text) || '').trim()); if (!targetTxt) return;
      var fObj = (rule.font && rule.font !== 'same') ? allFonts.find(function (x) { return x.id === rule.font; }) : null;
      if (fObj) IOT.data.ensureCloudFontLoaded(fObj.id);
      var ffCss = fObj ? ('font-family:' + String(fObj.stack).replace(/"/g, "'") + ' !important;') : '';
      var fsCss = rule.pxSize ? ('font-size:' + Number(rule.pxSize) + 'px !important;line-height:1.35 !important;') : '';
      var colVal = rule.color === 'accent' ? pal.accent : (rule.color === 'sub' ? pal.sub : (rule.color === 'ink' ? pal.text : (rule.color && rule.color.indexOf('#') === 0 ? rule.color : '')));
      var colCss = colVal ? ('color:' + colVal + ' !important;-webkit-text-fill-color:' + colVal + ' !important;') : '';
      var bgCss = rule.mark ? ('background:' + pal.mark + ';padding:0 3px;border-radius:3px;') : '';
      var openTag = '<span class="iot-custom-span" style="' + ffCss + fsCss + colCss + bgCss + 'display:inline;">';
      var segs = out.split(/(<[^>]+>)/g);
      for (var i = 0; i < segs.length; i += 2) if (segs[i] && segs[i].indexOf(targetTxt) >= 0) segs[i] = segs[i].split(targetTxt).join(openTag + targetTxt + '</span>');
      out = segs.join('');
    });
    return out;
  }

  function formatBalancedTitleHtml(rawTitle, pal) {
    var chars = Array.from(String(rawTitle || '无题手札').trim());
    var base = chars.length >= 5 ? (IOT.esc(chars.slice(0, -2).join('')) + '<span style="white-space:nowrap;display:inline;">' + IOT.esc(chars.slice(-2).join('')) + '</span>') : IOT.esc(chars.join(''));
    return applyCustomSpanRulesToHtml(base, doc.spanRules, pal);
  }

  function splitVerticalTitleColumns(rawTitle) {
    var stripped = String(rawTitle || '手札').replace(/[《》「」『』]/g, '').trim();
    var parts = stripped.split(/[·—\-：:\s]+/).filter(Boolean);
    if (parts.length >= 2 && stripped.length >= 7) return [Array.from(parts[0]).slice(0, 8), Array.from(parts.slice(1).join('·')).slice(0, 9)];
    var chars = Array.from(stripped).slice(0, 16);
    return chars.length <= 7 ? [chars] : [chars.slice(0, Math.ceil(chars.length / 2)), chars.slice(Math.ceil(chars.length / 2))];
  }

  function buildSmoothFeatherMaskCss(featherPct) {
    var f = Math.max(0, Math.min(95, Number(featherPct === undefined ? 55 : featherPct)));
    if (f <= 1) return '';
    var s = Math.max(0, 100 - f), sp = 100 - s;
    var g = 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ' + s.toFixed(1) + '%, rgba(0,0,0,0.52) ' + (s + sp * 0.5).toFixed(1) + '%, rgba(0,0,0,0) 100%)';
    return '-webkit-mask-image:' + g + ' !important;mask-image:' + g + ' !important;';
  }

  /* 2. 超清 PNG 导图引擎 */
  function traceRoundedRect(c2d, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    c2d.beginPath(); if (!rad) { c2d.rect(x, y, w, h); return; }
    c2d.moveTo(x + rad, y); c2d.arcTo(x + w, y, x + w, y + h, rad); c2d.arcTo(x + w, y + h, x, y + h, rad);
    c2d.arcTo(x, y + h, x, y, rad); c2d.arcTo(x, y, x + w, y, rad); c2d.closePath();
  }

  async function exportElementAsPng(sourceEl, outerBg, fontIds) {
    if (!sourceEl) throw new Error('no stage');
    var savedZ = viewZoom, savedPX = viewPanX, savedPY = viewPanY;
    if (savedZ !== 1 || savedPX !== 0 || savedPY !== 0) resetViewZoom();
    await IOT.data.activateAllStageFontGlyphs(sourceEl, fontIds || []);
    var rootRect = sourceEl.getBoundingClientRect(), pad = 12;
    var w = Math.max(280, Math.ceil(rootRect.width || 520)), fullH = Math.max(120, Math.ceil(rootRect.height || 580));
    var totalW = w + pad * 2, totalH = fullH + pad * 2;
    var scale = Math.max(1.8, Math.min(2.8, Number((14800 / Math.max(totalW, totalH)).toFixed(2))));

    var imgMemo = {};
    async function getImg(u) {
      if (!u) return null;
      if (imgMemo[u] !== undefined) return imgMemo[u];
      try { imgMemo[u] = await IOT.data.loadImageForCanvas(u); } catch (_) { imgMemo[u] = null; }
      return imgMemo[u];
    }

    var cv = document.createElement('canvas'); cv.width = Math.round(totalW * scale); cv.height = Math.round(totalH * scale);
    var c2d = cv.getContext('2d'); c2d.scale(scale, scale); c2d.imageSmoothingEnabled = true; c2d.imageSmoothingQuality = 'high';
    c2d.fillStyle = outerBg || '#151211'; c2d.fillRect(0, 0, totalW, totalH);

    async function paintDomSubtree(subRoot, winRef, offsetLeft, offsetTop) {
      var nodes = [subRoot].concat(Array.from(subRoot.querySelectorAll('*')));
      for (var idx = 0; idx < nodes.length; idx++) {
        var el = nodes[idx];
        if (el.classList && (el.classList.contains('iot-hero-box') || el.classList.contains('iot-tf-ui'))) continue;
        if (el.closest && el.closest('.iot-tf-ui')) continue;
        if (el.closest && el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
        var cs = winRef.getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
        var r = el.getBoundingClientRect(); if (r.width < 0.5 || r.height < 0.5) continue;
        var bx = r.left + offsetLeft, by = r.top + offsetTop, bw = r.width, bh = r.height;
        var bRad = parseFloat(cs.borderTopLeftRadius) || 0, tag = el.tagName.toLowerCase();

        if (tag === 'iframe') {
          try {
            var iDoc = el.contentDocument, iWin = el.contentWindow;
            if (iDoc && iDoc.body && iWin) { c2d.save(); traceRoundedRect(c2d, bx, by, bw, bh, bRad); c2d.clip(); await paintDomSubtree(iDoc.body, iWin, bx, by); c2d.restore(); }
          } catch (_) {}
          continue;
        }
        if (tag === 'canvas') {
          c2d.save(); c2d.globalAlpha = parseFloat(cs.opacity) || 1;
          if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') c2d.globalCompositeOperation = cs.mixBlendMode;
          c2d.drawImage(el, bx, by, bw, bh); c2d.restore(); continue;
        }
        if (el.hasAttribute('data-paper-hex')) {
          c2d.save(); traceRoundedRect(c2d, bx, by, bw, bh, bRad); c2d.clip();
          c2d.fillStyle = el.getAttribute('data-paper-hex') || '#f3efe6'; c2d.fillRect(bx, by, bw, bh);
          var tex = el.getAttribute('data-bg-tex') || 'none', lineCol = el.getAttribute('data-tex-col') || 'rgba(120,100,90,0.14)';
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
              c2d.save(); var bm = el.getAttribute('data-bg-blend') || 'multiply'; if (bm !== 'normal') c2d.globalCompositeOperation = bm;
              c2d.globalAlpha = (parseFloat(el.getAttribute('data-bg-op')) || 82) / 100;
              var ir0 = bgIm.naturalWidth / (bgIm.naturalHeight || 1), br0 = bw / bh, dw0 = ir0 > br0 ? bh * ir0 : bw, dh0 = ir0 > br0 ? bh : bw / ir0;
              c2d.drawImage(bgIm, bx - (dw0 - bw) / 2, by - (dh0 - bh) / 2, dw0, dh0); c2d.restore();
            }
          }
          c2d.restore();
        } else if (el.classList && el.classList.contains('iot-hero-clip') && el.hasAttribute('data-hero-url')) {
          var hIm = await getImg(el.getAttribute('data-hero-url'));
          if (hIm) {
            var off = document.createElement('canvas'); off.width = Math.max(2, Math.round(bw * scale)); off.height = Math.max(2, Math.round(bh * scale));
            var octx = off.getContext('2d'); octx.scale(scale, scale);
            var hSc = (parseFloat(el.getAttribute('data-hero-scale')) || 100) / 100, posX = (parseFloat(el.getAttribute('data-hero-posx')) || 50) / 100, posY = (parseFloat(el.getAttribute('data-hero-pos')) || 20) / 100;
            var ir = (hIm.naturalWidth || 1) / (hIm.naturalHeight || 1), br = bw / bh, dw = (ir > br ? bh * ir : bw) * hSc, dh = (ir > br ? bh : bw / ir) * hSc;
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
            c2d.save(); c2d.globalAlpha = parseFloat(cs.opacity) || 1;
            var mMode = el.getAttribute('data-blend') || cs.mixBlendMode || 'normal';
            if (mMode && mMode !== 'normal' && mMode !== 'vintage') c2d.globalCompositeOperation = mMode;
            if (mMode === 'vintage') c2d.filter = 'sepia(0.35) contrast(0.92) saturate(0.75)';
            var rotDeg = parseFloat(el.getAttribute('data-rot-deg')) || 0, ow = el.offsetWidth || bw, oh = el.offsetHeight || bh;
            c2d.translate(bx + bw / 2, by + bh / 2); if (rotDeg) c2d.rotate((rotDeg * Math.PI) / 180);
            if (el.getAttribute('data-frame') === 'circle') { c2d.beginPath(); c2d.arc(0, 0, Math.min(ow, oh) / 2, 0, Math.PI * 2); c2d.clip(); }
            c2d.drawImage(im, -ow / 2, -oh / 2, ow, oh); c2d.restore();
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

      var docRef = subRoot.ownerDocument || document, walker = docRef.createTreeWalker(subRoot, NodeFilter.SHOW_TEXT, null), rng = docRef.createRange(), tNode;
      while ((tNode = walker.nextNode())) {
        var raw = tNode.nodeValue || ''; if (!raw.trim()) continue;
        var pEl = tNode.parentElement; if (!pEl || pEl.closest('svg, style, script, .iot-tf-ui')) continue;
        var tcs = winRef.getComputedStyle(pEl);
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
          c2d.fillText(tm[0], tr.left + offsetLeft, tr.bottom + offsetTop - tr.height * 0.18);
        }
        c2d.restore();
      }
    }

    await paintDomSubtree(sourceEl, window, -rootRect.left + pad, -rootRect.top + pad);
    if (savedZ !== 1 || savedPX !== 0 || savedPY !== 0) { viewZoom = savedZ; viewPanX = savedPX; viewPanY = savedPY; applyViewZoomTransform(); }
    return cv.toDataURL('image/png');
  }

  /* 3. 高定平面骨骼渲染（图一同款「听雪岁帖·朱砂印」+ 嵌段插图自动推开文字绝不挡字！） */
  function renderPaperStage() {
    var vp = document.getElementById('iot-st-viewport');
    if (!vp || !doc) return;
    var pal = getActivePalette();
    var bf = IOT.data.getFontById(doc.bodyFont), tf = IOT.data.getFontById(doc.titleFont);
    IOT.data.ensureCloudFontLoaded(doc.bodyFont); IOT.data.ensureCloudFontLoaded(doc.titleFont);

    var ratioObj = IOT.data.CANVAS_RATIOS.find(function (r) { return r.id === doc.ratio; }) || IOT.data.CANVAS_RATIOS[0];
    vp.style.background = pal.bg;
    var effTex = (doc.template === 'cornell_grid' && doc.bgTex === 'none') ? 'grid' : doc.bgTex;
    var texCss = effTex === 'grid' ? ('background-image:linear-gradient(' + pal.border + ' 1px,transparent 1px),linear-gradient(90deg,' + pal.border + ' 1px,transparent 1px);background-size:26px 26px;') :
                 effTex === 'lined' ? ('background-image:repeating-linear-gradient(transparent,transparent 25px,' + pal.border + ' 25px,' + pal.border + ' 26px);') :
                 effTex === 'dot' ? ('background-image:radial-gradient(' + pal.border + ' 1.2px,transparent 1.2px);background-size:20px 20px;') : '';

    var zoomWrap = document.createElement('div'); zoomWrap.id = 'iot-st-zoom-stage'; zoomWrap.style.cssText = 'width:100%;will-change:transform;';
    var paper = document.createElement('div'); paper.id = 'iot-st-paper'; paper.className = 'iot-stage-wrap';
    paper.setAttribute('data-paper-hex', pal.paper); paper.setAttribute('data-bg-tex', effTex); paper.setAttribute('data-tex-col', pal.border);
    if (doc.bgUrl) { paper.setAttribute('data-bg-url', doc.bgUrl); paper.setAttribute('data-bg-blend', doc.bgBlend || 'multiply'); paper.setAttribute('data-bg-op', String(doc.bgOp || 82)); }
    var hRule = ratioObj.fixedH > 0 ? ('min-height:' + ratioObj.fixedH + 'px;') : ('min-height:' + ratioObj.minH + 'px;');
    paper.style.cssText = 'position:relative;width:100%;max-width:540px;' + hRule + 'margin:0 auto;border-radius:8px;overflow:hidden;box-shadow:0 10px 32px rgba(0,0,0,0.38);display:flex;flex-direction:column;background-color:' + pal.paper + ';color:' + pal.text + ';--iot-ff:' + bf.stack + ';--iot-title-ff:' + tf.stack + ';' + texCss;

    if (doc.bgUrl) {
      var bgDiv = document.createElement('div'); bgDiv.className = 'iot-bg-overlay-div';
      bgDiv.style.cssText = 'position:absolute;inset:0;background:url("' + IOT.esc(doc.bgUrl) + '") center/cover no-repeat;mix-blend-mode:' + (doc.bgBlend || 'multiply') + ';opacity:' + ((doc.bgOp || 82) / 100) + ';pointer-events:none;z-index:0;';
      paper.appendChild(bgDiv);
    }

    if (doc.heroUrl) {
      var isFeather = doc.heroMode !== 'frame', hPx = IOT.clamp(Number(doc.heroHeight) || 230, 90, 540);
      var fMask = isFeather ? buildSmoothFeatherMaskCss(doc.heroFeather) : '', px = doc.heroPosX === undefined ? 50 : doc.heroPosX;
      var heroZone = document.createElement('div'); heroZone.className = 'iot-hero-box';
      heroZone.style.cssText = 'position:relative;z-index:5;flex-shrink:0;' + (isFeather ? ('width:100%;height:' + hPx + 'px;') : ('margin:16px 20px 4px;height:' + hPx + 'px;border-radius:6px;overflow:hidden;border:1px solid ' + pal.border + ';'));
      heroZone.innerHTML = '<div class="iot-hero-clip" data-hero-url="' + IOT.esc(doc.heroUrl) + '" data-hero-scale="' + doc.heroScale + '" data-hero-posx="' + px + '" data-hero-pos="' + doc.heroPos + '" data-hero-feather="' + (isFeather ? doc.heroFeather : 0) + '" style="width:100%;height:100%;background:url(\'' + IOT.esc(doc.heroUrl) + '\') ' + px + '% ' + doc.heroPos + '%/' + doc.heroScale + '% auto no-repeat;' + fMask + '"></div>';
      paper.appendChild(heroZone);
    }

    var mainStage = document.createElement('div'); mainStage.id = 'iot-st-main-stage';
    mainStage.style.cssText = 'position:relative;flex:1;min-height:480px;width:100%;';

    doc.layers.forEach(function (ly, lIdx) {
      if (!ly.visible) return;
      var z = (lIdx + 1) * 10;

      if (ly.kind === 'prose') {
        var pWrap = document.createElement('div'); pWrap.className = 'iot-prose-zone';
        pWrap.style.cssText = 'position:relative;min-height:480px;z-index:' + z + ';opacity:' + (ly.opacity || 1) + ';pointer-events:' + (dockMode === 'typo' || dockMode === 'sticker' ? 'auto' : 'none') + ';';

        if (doc.template !== 'pure_blank') {
          var dateStr = (new Date(doc.updatedAt || Date.now())).toISOString().slice(0, 10).replace(/-/g, '/');
          var parsed = extractProseMetaAndLines(doc.bodyText);
          var leftMeta = parsed.meta.loc || doc.subtitle;
          var rightMeta = parsed.meta.time || dateStr;
          var sealLabel = IOT.esc(doc.sealText || (IOT.getCharName().slice(0, 2) + '岁帖'));

          /* 构建段落 + 嵌入段落间的插图（自动推开上下文字，绝不挡字！） */
          var inlineList = Array.isArray(doc.inlineImages) ? doc.inlineImages : [];
          var buildInlineCard = function (imObj) {
            var isSel = selectedInlineId === imObj.id;
            var fCss = imObj.frame === 'polaroid' ? 'padding:8px 8px 22px;background:#fff;color:#333;box-shadow:0 4px 16px rgba(0,0,0,0.18);' : ('padding:5px;border:1px solid ' + pal.border + ';background:' + pal.paper + ';');
            return '<div contenteditable="false" class="iot-inline-fig" data-inlid="' + IOT.esc(imObj.id) + '" style="width:' + (imObj.widthPct || 82) + '%;margin:14px auto;border-radius:4px;' + fCss + (isSel ? ('outline:2px dashed ' + pal.accent + ';') : '') + 'position:relative;cursor:pointer;">' +
              '<img src="' + IOT.esc(imObj.url) + '" style="width:100%;display:block;border-radius:2px;"/>' +
              (imObj.caption ? ('<div style="text-align:center;font-size:11.5px;margin-top:6px;opacity:0.78;">' + IOT.esc(imObj.caption) + '</div>') : '') +
              (isSel ? (
                '<div class="iot-tf-ui" style="position:absolute;right:6px;top:6px;display:flex;gap:4px;background:rgba(20,18,20,0.88);padding:3px 7px;border-radius:6px;">' +
                  '<button type="button" data-inl-act="up" style="border:0;background:none;color:#fff;font-size:11px;cursor:pointer;">上移段</button>' +
                  '<button type="button" data-inl-act="dn" style="border:0;background:none;color:#fff;font-size:11px;cursor:pointer;">下移段</button>' +
                  '<button type="button" data-inl-act="float" style="border:0;background:none;color:#78c2c4;font-size:11px;cursor:pointer;">转自由悬浮</button>' +
                  '<button type="button" data-inl-act="del" style="border:0;background:none;color:#f87171;font-size:11px;cursor:pointer;">删除</button></div>'
              ) : '') + '</div>';
          };

          var parasHtml = '';
          inlineList.filter(function (im) { return (im.afterPara || 0) <= 0; }).forEach(function (im) { parasHtml += buildInlineCard(im); });
          parsed.bodyLines.forEach(function (ln, idx) {
            if (/^(\*{3,}|-{3,}|◇)$/.test(ln.trim())) {
              parasHtml += '<div contenteditable="false" style="text-align:center;color:' + pal.accent + ';margin:14px 0;font-size:12px;letter-spacing:8px;">── ◇ ──</div>';
            } else {
              var clean = applyCustomSpanRulesToHtml(IOT.esc(ln), doc.spanRules, pal);
              var dropCap = (idx === 0 && doc.template === 'suities_poster' && clean.length > 8 && clean.indexOf('<') < 0)
                ? ('<span class="iot-drop-cap" style="float:left;font-size:2.3em;line-height:0.95;padding:2px 8px 0 0;color:' + pal.accent + ';font-weight:600;">' + clean.charAt(0) + '</span>' + clean.slice(1))
                : clean;
              parasHtml += '<p style="margin:0 0 0.9em 0;text-align:justify;">' + (dropCap || '&nbsp;') + '</p>';
            }
            inlineList.filter(function (im) { return Number(im.afterPara) === idx + 1; }).forEach(function (im) { parasHtml += buildInlineCard(im); });
          });

          var epigraphHtml = parsed.meta.epigraph
            ? ('<blockquote style="margin:0 0 18px 0;padding:6px 12px;border-left:2.5px solid ' + pal.accent + ';background:' + pal.mark + ';color:' + pal.sub + ';font-size:' + Math.max(12.5, doc.fontSize - 1.5) + 'px;line-height:1.65;">' + IOT.esc(parsed.meta.epigraph) + '</blockquote>')
            : '';

          var innerLayout = '';
          if (doc.template === 'suities_poster') {
            /* 图一同款：听雪岁帖 · 双线古眉 + 居中书法大标 + 朱砂方印 + 题记引语 */
            innerLayout =
              '<div style="padding:22px 26px 38px;">' +
                '<div class="iot-chrome-lock" style="display:flex;justify-content:space-between;color:' + pal.sub + ';border-top:2px solid ' + pal.border + ';border-bottom:1px solid ' + pal.border + ';padding:6px 2px;margin-bottom:18px;letter-spacing:1px;">' +
                  '<span>' + IOT.esc(leftMeta) + '</span><span>' + IOT.esc(rightMeta) + '</span></div>' +
                '<div style="text-align:center;margin-bottom:18px;">' +
                  (parsed.meta.seq ? '<div style="font-size:11.5px;letter-spacing:4px;color:' + pal.sub + ';margin-bottom:4px;">' + IOT.esc(parsed.meta.seq) + '</div>' : '') +
                  '<div class="iot-prose-title" style="font-size:26px;line-height:1.35;color:' + pal.text + ';font-weight:' + tf.titleWeight + ';margin-bottom:10px;">' + formatBalancedTitleHtml(doc.title, pal) + '</div>' +
                  '<span class="iot-cinnabar-seal">' + sealLabel + '</span></div>' +
                epigraphHtml +
                '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.9;">' + parasHtml + '</div>' +
                '<div style="text-align:center;color:' + pal.sub + ';margin-top:22px;font-size:11px;letter-spacing:6px;">─── ◇ ───</div></div>';
          } else if (doc.template === 'vertical_poetic') {
            var cols = splitVerticalTitleColumns(doc.title);
            innerLayout =
              '<div style="padding:24px 26px 38px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;padding-bottom:14px;border-bottom:1px dashed ' + pal.border + ';">' +
                  '<div style="display:flex;flex-direction:column;gap:8px;"><div class="iot-chrome-lock" style="color:' + pal.sub + ';">' + IOT.esc(leftMeta) + '<br/>' + IOT.esc(rightMeta) + '</div><span class="iot-cinnabar-seal" style="align-self:flex-start;">' + sealLabel + '</span></div>' +
                  '<div style="display:flex;flex-direction:row-reverse;gap:9px;padding-left:12px;border-left:1px solid ' + pal.border + ';">' +
                    cols.map(function (col, ci) { return '<div style="display:flex;flex-direction:column;gap:2px;margin-top:' + (ci * 16) + 'px;color:' + pal.accent + ';font-size:23px;font-weight:' + tf.titleWeight + ';">' + col.map(function (ch) { return '<span class="iot-vtitle-ch">' + IOT.esc(ch) + '</span>'; }).join('') + '</div>'; }).join('') +
                  '</div></div>' + epigraphHtml +
                '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.9;">' + parasHtml + '</div></div>';
          } else if (doc.template === 'carved_floral') {
            innerLayout =
              '<div style="padding:18px;">' +
                '<div style="border:3.5px double ' + pal.accent + ';padding:20px 18px 28px;position:relative;">' +
                  '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid ' + pal.border + ';padding-bottom:8px;margin-bottom:16px;">' +
                    '<span class="iot-prose-title" style="font-size:22px;color:' + pal.accent + ';font-weight:' + tf.titleWeight + ';">' + formatBalancedTitleHtml(doc.title, pal) + '</span>' +
                    '<span class="iot-cinnabar-seal">' + sealLabel + '</span></div>' + epigraphHtml +
                  '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.9;">' + parasHtml + '</div>' +
                  '<div class="iot-chrome-lock" style="margin-top:18px;text-align:right;color:' + pal.sub + ';">' + IOT.esc(leftMeta + ' · ' + rightMeta) + '</div></div></div>';
          } else if (doc.template === 'dark_masthead') {
            innerLayout =
              '<div style="background:' + pal.text + ';color:' + pal.paper + ';padding:16px 24px;display:flex;justify-content:space-between;align-items:flex-end;">' +
                '<div><div class="iot-chrome-lock" style="opacity:0.75;letter-spacing:2px;margin-bottom:4px;">ISSUE · ' + IOT.esc(rightMeta) + '</div><div class="iot-prose-title" style="font-size:24px;color:' + pal.paper + ';font-weight:' + tf.titleWeight + ';">' + formatBalancedTitleHtml(doc.title, pal) + '</div></div>' +
                '<div class="iot-chrome-lock" style="opacity:0.8;">' + IOT.esc(leftMeta) + '</div></div>' +
              '<div style="padding:20px 24px 36px;">' + epigraphHtml +
                '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.88;">' + parasHtml + '</div></div>';
          } else if (doc.template === 'cornell_grid') {
            innerLayout =
              '<div style="padding:18px 20px 32px;">' +
                '<div style="border:1.5px solid ' + pal.border + ';border-radius:6px;overflow:hidden;">' +
                  '<div style="padding:12px 16px;border-bottom:1.5px solid ' + pal.border + ';background:' + pal.mark + ';display:flex;justify-content:space-between;align-items:center;">' +
                    '<span class="iot-prose-title" style="font-size:20px;color:' + pal.accent + ';font-weight:' + tf.titleWeight + ';">' + formatBalancedTitleHtml(doc.title, pal) + '</span>' +
                    '<span class="iot-chrome-lock" style="color:' + pal.sub + ';">' + IOT.esc(rightMeta) + '</span></div>' +
                  '<div style="display:grid;grid-template-columns:104px 1fr;">' +
                    '<div style="padding:14px 10px;border-right:1.5px solid ' + pal.border + ';font-size:12px;color:' + pal.sub + ';line-height:1.6;"><b>线索 / 纪要</b><br/><br/>' + IOT.esc(leftMeta) + (parsed.meta.epigraph ? ('<br/><br/>' + IOT.esc(parsed.meta.epigraph)) : '') + '</div>' +
                    '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="padding:14px 16px;outline:none;font-size:' + doc.fontSize + 'px;line-height:1.85;">' + parasHtml + '</div></div></div></div>';
          } else {
            /* modern_margin */
            innerLayout =
              '<div style="padding:24px 24px 36px 22px;display:grid;grid-template-columns:76px 1fr;gap:14px;">' +
                '<div style="border-right:1.5px solid ' + pal.accent + ';padding-right:10px;display:flex;flex-direction:column;gap:10px;"><div class="iot-chrome-lock" style="color:' + pal.sub + ';">' + IOT.esc(rightMeta) + '<br/><br/>' + IOT.esc(leftMeta) + '</div><span class="iot-cinnabar-seal" style="align-self:flex-start;">' + sealLabel + '</span></div>' +
                '<div><div class="iot-prose-title" style="font-size:22px;color:' + pal.accent + ';font-weight:' + tf.titleWeight + ';margin-bottom:12px;">' + formatBalancedTitleHtml(doc.title, pal) + '</div>' + epigraphHtml +
                  '<div id="iot-st-body-ed" contenteditable="' + (dockMode === 'typo' && !ly.locked ? 'true' : 'false') + '" style="outline:none;font-size:' + doc.fontSize + 'px;line-height:1.88;">' + parasHtml + '</div></div></div>';
          }
          pWrap.innerHTML = innerLayout;
        }

        doc.textBoxes.forEach(function (tb) {
          IOT.data.ensureCloudFontLoaded(tb.fontId);
          var tbf = IOT.data.getFontById(tb.fontId), isSel = selectedTextBoxId === tb.id && dockMode === 'typo';
          var box = document.createElement('div'); box.className = 'iot-free-tb';
          box.style.cssText = 'position:absolute;left:' + tb.x + '%;top:' + tb.y + '%;max-width:82%;padding:5px 9px;border-radius:5px;font-family:' + tbf.stack + ' !important;font-size:' + (tb.size || 16) + 'px;color:' + (tb.color || pal.accent) + ';transform:rotate(' + (tb.rot || 0) + 'deg);cursor:move;touch-action:none;user-select:none;will-change:transform;pointer-events:auto;' +
            (tb.bg ? ('background:' + pal.mark + ';') : '') + (isSel ? ('border:1.5px dashed ' + pal.accent + ';') : 'border:1px solid transparent;');
          box.innerHTML = '<span>' + IOT.esc(tb.text) + '</span>' +
            (isSel ? ('<div class="iot-tf-ui" style="position:absolute;left:0;top:-30px;display:flex;gap:5px;background:#18181b;padding:3px 7px;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.5);"><button type="button" data-tb-act="edit" style="border:0;background:transparent;color:#fff;font-size:11px;cursor:pointer;">编辑</button><button type="button" data-tb-act="del" style="border:0;background:transparent;color:#f87171;font-size:11px;cursor:pointer;">删除</button></div>') : '');
          bindSmoothTextBox(box, tb, mainStage);
          pWrap.appendChild(box);
        });

        /* 嵌段插图交互绑定 */
        Array.prototype.forEach.call(pWrap.querySelectorAll('.iot-inline-fig'), function (fig) {
          fig.addEventListener('click', function (ev) {
            ev.stopPropagation();
            var id = fig.getAttribute('data-inlid');
            var imObj = (doc.inlineImages || []).find(function (x) { return x.id === id; });
            if (!imObj) return;
            var actB = ev.target.closest('[data-inl-act]');
            if (!actB) { selectedInlineId = selectedInlineId === id ? '' : id; renderPaperStage(); return; }
            var act = actB.getAttribute('data-inl-act');
            pushHistory();
            if (act === 'up') imObj.afterPara = Math.max(0, (imObj.afterPara || 1) - 1);
            else if (act === 'dn') imObj.afterPara = (imObj.afterPara || 0) + 1;
            else if (act === 'del') { doc.inlineImages = doc.inlineImages.filter(function (x) { return x.id !== id; }); selectedInlineId = ''; }
            else if (act === 'float') {
              doc.inlineImages = doc.inlineImages.filter(function (x) { return x.id !== id; });
              selectedInlineId = ''; addStickerToActiveLayer(imObj.url, imObj.frame || 'polaroid', false); return;
            }
            renderPaperStage();
          });
        });

        mainStage.appendChild(pWrap);
        var bodyEd = pWrap.querySelector('#iot-st-body-ed');
        if (bodyEd) {
          bodyEd.addEventListener('blur', function () {
            var cloneEd = bodyEd.cloneNode(true);
            Array.prototype.forEach.call(cloneEd.querySelectorAll('.iot-inline-fig'), function (n) { n.remove(); });
            var newTxt = (cloneEd.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
            if (newTxt && newTxt !== doc.bodyText) { pushHistory(); doc.bodyText = newTxt; }
          });
        }
      } else {
        var lBox = document.createElement('div');
        lBox.style.cssText = 'position:absolute;inset:0;z-index:' + z + ';opacity:' + (ly.opacity === undefined ? 1 : ly.opacity) + ';pointer-events:none;';
        var cv = document.createElement('canvas'); cv.className = 'iot-st-layer-cv'; cv.setAttribute('data-lid', ly.id);
        cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:' + (ly.blend || 'normal') + ';touch-action:none;pointer-events:' + (dockMode === 'brush' && doc.activeLayerId === ly.id && !ly.locked ? 'auto' : 'none') + ';';
        lBox.appendChild(cv);

        (ly.stickers || []).forEach(function (sk) {
          var sWrap = document.createElement('div');
          var isSel = dockMode === 'sticker' && selectedStickerId === sk.id && !ly.locked;
          var frameStyle = sk.frame === 'polaroid' ? 'padding:6px 6px 20px;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,0.28);' : (sk.frame === 'frame' ? ('padding:4px;background:' + pal.paper + ';border:1px solid ' + pal.border + ';') : '');
          var imgMask = sk.frame === 'feather' ? buildSmoothFeatherMaskCss(42) : (sk.frame === 'circle' ? 'border-radius:50%;aspect-ratio:1/1;object-fit:cover;' : (sk.isWashi ? 'clip-path:polygon(0% 8%,2% 26%,0% 48%,2% 70%,0% 90%,2% 100%,98% 100%,100% 85%,98% 62%,100% 40%,98% 18%,100% 0%,2% 0%);box-shadow:0 2px 5px rgba(0,0,0,0.2);' : ''));
          var blendCss = (sk.blend && sk.blend !== 'normal' && sk.blend !== 'vintage') ? ('mix-blend-mode:' + sk.blend + ';') : (sk.blend === 'vintage' ? 'filter:sepia(0.35) contrast(0.92) saturate(0.75);' : '');

          sWrap.style.cssText = 'position:absolute;left:' + sk.x + '%;top:' + sk.y + '%;width:' + sk.w + '%;transform:translate3d(-50%,-50%,0) rotate(' + (sk.rot || 0) + 'deg);' + frameStyle +
            'pointer-events:' + (dockMode === 'sticker' && !ly.locked ? 'auto' : 'none') + ';cursor:move;touch-action:none;user-select:none;will-change:transform;' + (isSel ? ('outline:1.5px dashed ' + pal.accent + ';') : '');
          sWrap.innerHTML = '<img src="' + IOT.esc(sk.url) + '" data-rot-deg="' + (sk.rot || 0) + '" data-blend="' + (sk.blend || 'normal') + '" data-frame="' + (sk.frame || 'none') + '" style="width:100%;display:block;pointer-events:none;opacity:' + (sk.opacity || 1) + ';' + imgMask + blendCss + '"/>' +
            (isSel ? (
              '<div class="iot-tf-ui" style="position:absolute;left:50%;bottom:calc(100% + 26px);transform:translateX(-50%);display:flex;gap:5px;background:#18181b;padding:3px 8px;border-radius:7px;box-shadow:0 4px 14px rgba(0,0,0,0.6);white-space:nowrap;">' +
                (!sk.isWashi && doc.template !== 'pure_blank' ? '<button type="button" data-sk-act="inline" style="border:0;background:transparent;color:#78c2c4;font-size:11px;cursor:pointer;">嵌入段落防挡字</button>' : '') +
                '<button type="button" data-sk-act="dup" style="border:0;background:transparent;color:#e4e4e7;font-size:11px;cursor:pointer;">复制</button>' +
                '<button type="button" data-sk-act="del" style="border:0;background:transparent;color:#f87171;font-size:11px;cursor:pointer;">删除</button></div>' +
              '<div class="iot-tf-ui" data-tf="rot" style="position:absolute;left:50%;top:-22px;transform:translateX(-50%);width:18px;height:18px;border-radius:50%;background:var(--iot-accent);border:2px solid #fff;cursor:grab;"></div>' +
              '<div class="iot-tf-ui" data-tf="scale" style="position:absolute;right:-9px;bottom:-9px;width:18px;height:18px;border-radius:4px;background:var(--iot-accent);border:2px solid #fff;cursor:nwse-resize;"></div>'
            ) : '');
          bindSmoothSticker(sWrap, sk, mainStage, ly);
          lBox.appendChild(sWrap);
        });
        mainStage.appendChild(lBox);
      }
    });

    paper.appendChild(mainStage); zoomWrap.appendChild(paper);
    vp.innerHTML = ''; vp.appendChild(zoomWrap);
    applyViewZoomTransform();

    requestAnimationFrame(function () {
      doc.layers.forEach(function (ly) {
        if (ly.kind !== 'paint' || !ly.visible) return;
        var cv = mainStage.querySelector('canvas[data-lid="' + ly.id + '"]'); if (!cv) return;
        IOT.brush.syncCanvasDimensions(cv, mainStage);
        var ctx = cv.getContext('2d');
        (ly.strokes || []).forEach(function (st, sIdx) { IOT.brush.renderStroke(ctx, cv.width, cv.height, st, ly.alphaLock && sIdx > 0); });
        IOT.brush.bindPaintSurface(cv, {
          isEnabled: function () { return dockMode === 'brush' && doc.activeLayerId === ly.id && !ly.locked; },
          getTool: function () { return brushTool; },
          getShapeMode: function () { return studioShape; },
          getColor: function () { return IOT.brush.getPenColor(); },
          onBeforeStart: function () {
            if (IOT.brush.syncCanvasDimensions(cv, mainStage)) {
              var c0 = cv.getContext('2d');
              (ly.strokes || []).forEach(function (s, sIdx) { IOT.brush.renderStroke(c0, cv.width, cv.height, s, ly.alphaLock && sIdx > 0); });
            }
            return true;
          },
          onCommitStroke: function (st) {
            pushHistory(); ly.strokes.push(st);
            var c2 = cv.getContext('2d'); c2.clearRect(0, 0, cv.width, cv.height);
            ly.strokes.forEach(function (s, sIdx) { IOT.brush.renderStroke(c2, cv.width, cv.height, s, ly.alphaLock && sIdx > 0); });
          }
        });
      });
    });
  }

  /* 4. 贴图/字框丝滑拖拽（支持一键转为「嵌段插图」） */
  function bindSmoothSticker(el, sk, stageEl, layer) {
    el.addEventListener('click', function (e) {
      var actBtn = e.target.closest('[data-sk-act]'); if (!actBtn) return;
      e.stopPropagation(); var act = actBtn.getAttribute('data-sk-act'); pushHistory();
      if (act === 'del') { layer.stickers = layer.stickers.filter(function (x) { return x.id !== sk.id; }); selectedStickerId = ''; }
      else if (act === 'dup') { var cp = JSON.parse(JSON.stringify(sk)); cp.id = 'sk_' + Date.now(); cp.x = Math.min(90, sk.x + 6); cp.y = Math.min(90, sk.y + 6); layer.stickers.push(cp); selectedStickerId = cp.id; }
      else if (act === 'inline') {
        layer.stickers = layer.stickers.filter(function (x) { return x.id !== sk.id; }); selectedStickerId = '';
        if (!Array.isArray(doc.inlineImages)) doc.inlineImages = [];
        var nid = 'inl_' + Date.now();
        doc.inlineImages.push({ id: nid, url: sk.url, afterPara: 1, widthPct: 82, frame: sk.frame === 'polaroid' ? 'polaroid' : 'frame', caption: '' });
        selectedInlineId = nid; IOT.toast('已嵌入正文段落间（自动推开上下文字，轻点图片可上下移段）');
      }
      renderPaperStage(); renderDockSubBar();
    });

    el.addEventListener('pointerdown', function (e) {
      if (dockMode !== 'sticker' || layer.locked || e.target.closest('[data-sk-act]')) return;
      e.preventDefault(); e.stopPropagation();
      if (selectedStickerId !== sk.id) { selectedStickerId = sk.id; renderPaperStage(); renderDockSubBar(); return; }
      var handle = e.target.closest('[data-tf]'), mode = handle ? handle.getAttribute('data-tf') : 'move';
      var pr = stageEl.getBoundingClientRect(), cx = pr.left + (sk.x / 100) * pr.width, cy = pr.top + (sk.y / 100) * pr.height;
      var sx = e.clientX, sy = e.clientY, dx = 0, dy = 0, origW = sk.w, moved = false;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      function onMove(ev) {
        if (ev.pointerId !== e.pointerId) return; moved = true;
        if (mode === 'move') { dx = (ev.clientX - sx) / viewZoom; dy = (ev.clientY - sy) / viewZoom; el.style.transform = 'translate3d(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px), 0) rotate(' + (sk.rot || 0) + 'deg)'; }
        else if (mode === 'scale') { sk.w = IOT.clamp(Number((origW * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / Math.max(12, Math.hypot(sx - cx, sy - cy)))).toFixed(1)), 8, 140); el.style.width = sk.w + '%'; }
        else if (mode === 'rot') { sk.rot = Math.round(((Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI + 90 + 540) % 360) - 180); el.style.transform = 'translate3d(-50%,-50%,0) rotate(' + sk.rot + 'deg)'; var im = el.querySelector('img'); if (im) im.setAttribute('data-rot-deg', String(sk.rot)); }
      }
      function onUp(ev) {
        if (ev.pointerId !== e.pointerId) return;
        el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp);
        if (!moved) return; pushHistory();
        if (mode === 'move') { sk.x = Number((sk.x + ((dx * viewZoom) / Math.max(1, pr.width)) * 100).toFixed(2)); sk.y = Number((sk.y + ((dy * viewZoom) / Math.max(1, pr.height)) * 100).toFixed(2)); el.style.left = sk.x + '%'; el.style.top = sk.y + '%'; el.style.transform = 'translate3d(-50%,-50%,0) rotate(' + (sk.rot || 0) + 'deg)'; }
      }
      el.addEventListener('pointermove', onMove); el.addEventListener('pointerup', onUp);
    });
  }

  function bindSmoothTextBox(el, tb, stageEl) {
    el.addEventListener('click', function (e) {
      var ab = e.target.closest('[data-tb-act]'); if (!ab) return; e.stopPropagation();
      if (ab.getAttribute('data-tb-act') === 'del') { pushHistory(); doc.textBoxes = doc.textBoxes.filter(function (x) { return x.id !== tb.id; }); selectedTextBoxId = ''; renderPaperStage(); renderDockSubBar(); }
      else openTextBoxEditPopover(tb);
    });
    el.addEventListener('pointerdown', function (e) {
      if (dockMode !== 'typo' || e.target.closest('[data-tb-act]')) return;
      e.preventDefault(); e.stopPropagation();
      if (selectedTextBoxId !== tb.id) { selectedTextBoxId = tb.id; renderPaperStage(); renderDockSubBar(); return; }
      var pr = stageEl.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, dx = 0, dy = 0, moved = false;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) { dx = (ev.clientX - sx) / viewZoom; dy = (ev.clientY - sy) / viewZoom; if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true; if (moved) el.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) rotate(' + (tb.rot || 0) + 'deg)'; }
      function up() {
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up);
        if (moved) { pushHistory(); tb.x = IOT.clamp(Number((tb.x + ((dx * viewZoom) / Math.max(1, pr.width)) * 100).toFixed(2)), 1, 90); tb.y = IOT.clamp(Number((tb.y + ((dy * viewZoom) / Math.max(1, pr.height)) * 100).toFixed(2)), 1, 94); el.style.left = tb.x + '%'; el.style.top = tb.y + '%'; el.style.transform = 'rotate(' + (tb.rot || 0) + 'deg)'; }
        else openTextBoxEditPopover(tb);
      }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
  }

  /* 5. 子浮层面板 */
  function openFloatPop(titleHtml, bodyHtml) {
    var box = document.getElementById('iot-st-float-pop'); if (!box) return null;
    box.style.bottom = (subBarVisible ? '92px' : '56px'); box.style.display = 'flex';
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">' + titleHtml + '</span><button type="button" class="iot-ic-btn" id="iot-fp-x">' + IOT.svg('close', 14) + '</button></div>' + bodyHtml;
    box.querySelector('#iot-fp-x').onclick = function () { box.style.display = 'none'; activePop = ''; };
    return box;
  }

  function openHeroAdjustPopover() {
    var box = openFloatPop('顶图高度与印章眉标精调',
      '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="iot-btn is-primary" id="iot-ha-up">' + IOT.svg('upload', 13) + '<span>上传顶图</span></button><button type="button" class="iot-btn" id="iot-ha-av">用角色头像</button>' + (doc.heroUrl ? '<button type="button" class="iot-btn is-danger" id="iot-ha-rm">移除顶图</button>' : '') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;"><input type="text" class="iot-input" id="iot-ha-sub" value="' + IOT.esc(doc.subtitle || '') + '" placeholder="左眉标 (如: 长安·初雪)"/><input type="text" class="iot-input" id="iot-ha-seal" value="' + IOT.esc(doc.sealText || '') + '" placeholder="朱砂印文 (如: 拾光岁帖)"/></div>' +
      '<div style="display:flex;gap:6px;"><button type="button" class="iot-btn' + (doc.heroMode !== 'frame' ? ' is-primary' : '') + '" id="iot-ha-m1" style="flex:1;">边缘羽化融底</button><button type="button" class="iot-btn' + (doc.heroMode === 'frame' ? ' is-primary' : '') + '" id="iot-ha-m2" style="flex:1;">明信片画幅框</button></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:58px;">展示高度</span><input type="range" class="iot-slim-range" id="iot-ha-hh" style="flex:1;" min="90" max="540" value="' + (doc.heroHeight || 230) + '"/><span id="iot-ha-hhv" style="width:38px;">' + (doc.heroHeight || 230) + '</span></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:58px;">画面缩放</span><input type="range" class="iot-slim-range" id="iot-ha-sc" style="flex:1;" min="80" max="250" value="' + (doc.heroScale || 100) + '"/></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:58px;">上下取景</span><input type="range" class="iot-slim-range" id="iot-ha-py" style="flex:1;" min="0" max="100" value="' + (doc.heroPos || 20) + '"/></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span style="width:58px;">羽化范围</span><input type="range" class="iot-slim-range" id="iot-ha-ft" style="flex:1;" min="0" max="92" value="' + (doc.heroFeather === undefined ? 55 : doc.heroFeather) + '"/></div>'
    );
    if (!box) return;
    box.querySelector('#iot-ha-up').onclick = function () { document.getElementById('iot-st-hero-file').click(); };
    box.querySelector('#iot-ha-av').onclick = function () { var av = IOT.data.getActiveAvatarUrl(); if (!av) { IOT.toast('未检测到角色头像'); return; } doc.heroUrl = av; renderPaperStage(); openHeroAdjustPopover(); };
    var rm = box.querySelector('#iot-ha-rm'); if (rm) rm.onclick = function () { doc.heroUrl = ''; renderPaperStage(); box.style.display = 'none'; renderDockSubBar(); };
    box.querySelector('#iot-ha-sub').oninput = function (e) { doc.subtitle = e.target.value; renderPaperStage(); };
    box.querySelector('#iot-ha-seal').oninput = function (e) { doc.sealText = e.target.value; renderPaperStage(); };
    box.querySelector('#iot-ha-m1').onclick = function () { doc.heroMode = 'feather'; renderPaperStage(); openHeroAdjustPopover(); };
    box.querySelector('#iot-ha-m2').onclick = function () { doc.heroMode = 'frame'; renderPaperStage(); openHeroAdjustPopover(); };
    box.querySelector('#iot-ha-hh').oninput = function (e) { doc.heroHeight = Number(e.target.value); box.querySelector('#iot-ha-hhv').textContent = doc.heroHeight; renderPaperStage(); };
    box.querySelector('#iot-ha-sc').oninput = function (e) { doc.heroScale = Number(e.target.value); renderPaperStage(); };
    box.querySelector('#iot-ha-py').oninput = function (e) { doc.heroPos = Number(e.target.value); renderPaperStage(); };
    box.querySelector('#iot-ha-ft').oninput = function (e) { doc.heroFeather = Number(e.target.value); renderPaperStage(); };
  }

  function openBgImagePopover() {
    var box = openFloatPop('自定义纸张底图与正片叠底融纸',
      '<div style="display:flex;gap:6px;align-items:center;"><button type="button" class="iot-btn is-primary" id="iot-bg-up">' + IOT.svg('upload', 13) + '<span>选背景纸图</span></button>' + (doc.bgUrl ? '<button type="button" class="iot-btn is-danger" id="iot-bg-rm">清除底图</button>' : '') + '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>底图浓度</span><input type="range" class="iot-slim-range" id="iot-bg-op" style="flex:1;" min="10" max="100" value="' + (doc.bgOp || 82) + '"/></div>' +
      '<div style="display:flex;gap:5px;">' + [['multiply', '正片叠底融纸'], ['normal', '原图覆盖'], ['screen', '滤色暗纹']].map(function (m) { return '<button type="button" class="iot-btn' + ((doc.bgBlend || 'multiply') === m[0] ? ' is-primary' : '') + '" data-bgm="' + m[0] + '" style="flex:1;">' + m[1] + '</button>'; }).join('') + '</div>'
    );
    if (!box) return;
    box.querySelector('#iot-bg-up').onclick = function () { document.getElementById('iot-st-bg-file').click(); };
    var rm = box.querySelector('#iot-bg-rm'); if (rm) rm.onclick = function () { doc.bgUrl = ''; renderPaperStage(); box.style.display = 'none'; renderDockSubBar(); };
    box.querySelector('#iot-bg-op').oninput = function (e) { doc.bgOp = Number(e.target.value); renderPaperStage(); };
    box.onclick = function (e) { var mb = e.target.closest('[data-bgm]'); if (mb) { doc.bgBlend = mb.getAttribute('data-bgm'); renderPaperStage(); openBgImagePopover(); } };
  }

  function openSpanMixPopover(selectedText) {
    pushHistory();
    var initTxt = selectedText || (doc.spanRules.length ? doc.spanRules[doc.spanRules.length - 1].text : '');
    var liveIdx = doc.spanRules.findIndex(function (r) { return r.text === initTxt && initTxt !== ''; });
    var liveRule = liveIdx >= 0 ? doc.spanRules[liveIdx] : { text: initTxt, font: doc.titleFont, pxSize: Math.round(doc.fontSize * 1.2), color: 'accent', mark: false };
    if (liveIdx < 0 && initTxt) { doc.spanRules.push(liveRule); liveIdx = doc.spanRules.length - 1; renderPaperStage(); }
    function syncLive() { if (!liveRule.text.trim()) return; if (liveIdx < 0) { doc.spanRules.push(liveRule); liveIdx = doc.spanRules.length - 1; } renderPaperStage(); }

    var box = openFloatPop('局部文字混排（实时预览）',
      '<input type="text" class="iot-input" id="iot-sp-txt" value="' + IOT.esc(liveRule.text) + '" placeholder="输入或划选要单独变字体的词句..."/>' +
      '<div style="display:flex;gap:6px;align-items:center;"><span style="font-size:11.5px;">独立字体</span><div id="iot-sp-fdd" style="flex:1;"></div></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>字号(px)</span><input type="range" class="iot-slim-range" id="iot-sp-szr" style="flex:1;" min="11" max="42" value="' + (liveRule.pxSize || 19) + '"/><input type="number" class="iot-input" id="iot-sp-szn" style="width:58px;height:26px;" min="10" max="64" value="' + (liveRule.pxSize || 19) + '"/></div>' +
      '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' +
        [['accent', '强调色'], ['ink', '正文色'], ['sub', '浅注色']].map(function (c) { return '<button type="button" class="iot-btn' + (liveRule.color === c[0] ? ' is-primary' : '') + '" data-spc="' + c[0] + '" style="height:25px;">' + c[1] + '</button>'; }).join('') +
        '<button type="button" class="iot-btn" id="iot-sp-wheel" data-open-cwheel="1" style="height:25px;">' + IOT.svg('palette', 12) + '<span>色环</span></button>' +
        '<label style="font-size:11.5px;display:flex;align-items:center;gap:4px;margin-left:auto;"><input type="checkbox" id="iot-sp-mk" ' + (liveRule.mark ? 'checked' : '') + '/>荧光底</label></div>' +
      (doc.spanRules.length ? ('<div style="display:flex;flex-wrap:wrap;gap:5px;padding-top:4px;border-top:1px solid var(--iot-border);">' + doc.spanRules.map(function (r, idx) { return '<span class="iot-btn" data-rm-sp="' + idx + '" style="height:22px;font-size:11px;">' + IOT.esc(r.text.slice(0, 8)) + ' ✕</span>'; }).join('') + '</div>') : '')
    );
    if (!box) return;
    box.querySelector('#iot-sp-txt').oninput = function (e) { liveRule.text = e.target.value.trim(); syncLive(); };
    box.querySelector('#iot-sp-fdd').appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }), liveRule.font, function (v) { liveRule.font = v; IOT.data.ensureCloudFontLoaded(v); syncLive(); }, '字体'));
    var rInp = box.querySelector('#iot-sp-szr'), nInp = box.querySelector('#iot-sp-szn');
    rInp.oninput = function () { liveRule.pxSize = Number(rInp.value); nInp.value = liveRule.pxSize; syncLive(); };
    nInp.oninput = function () { liveRule.pxSize = IOT.clamp(Number(nInp.value) || 16, 10, 72); rInp.value = Math.min(42, liveRule.pxSize); syncLive(); };
    box.querySelector('#iot-sp-mk').onchange = function (e) { liveRule.mark = !!e.target.checked; syncLive(); };
    box.querySelector('#iot-sp-wheel').onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(box.querySelector('#iot-sp-wheel'), getActivePalette().accent, function (hx) { liveRule.color = hx; syncLive(); }); };
    box.onclick = function (e) {
      var cb = e.target.closest('[data-spc]'); if (cb) { liveRule.color = cb.getAttribute('data-spc'); Array.prototype.forEach.call(box.querySelectorAll('[data-spc]'), function (b) { b.classList.toggle('is-primary', b === cb); }); syncLive(); return; }
      var rm = e.target.closest('[data-rm-sp]'); if (rm) { doc.spanRules.splice(Number(rm.getAttribute('data-rm-sp')), 1); renderPaperStage(); openSpanMixPopover(''); }
    };
  }

  function openTextBoxEditPopover(tb) {
    var box = openFloatPop('自由文本框（任意拖拽排版）',
      '<textarea class="iot-input" id="iot-tbe-ta" style="height:66px;padding:7px;line-height:1.5;">' + IOT.esc(tb.text) + '</textarea>' +
      '<div style="display:flex;gap:6px;align-items:center;"><div id="iot-tbe-fdd" style="flex:1;"></div><button type="button" class="iot-btn" id="iot-tbe-col" data-open-cwheel="1"><span id="iot-tbe-dot" style="width:12px;height:12px;border-radius:50%;background:' + (tb.color || getActivePalette().accent) + ';"></span><span>字色</span></button><label style="font-size:11.5px;display:flex;align-items:center;gap:4px;"><input type="checkbox" id="iot-tbe-bg" ' + (tb.bg ? 'checked' : '') + '/>底卡</label></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>字号</span><input type="range" class="iot-slim-range" id="iot-tbe-sz" style="flex:1;" min="12" max="44" value="' + (tb.size || 17) + '"/><span>旋转</span><input type="range" class="iot-slim-range" id="iot-tbe-rot" style="width:68px;" min="-35" max="35" value="' + (tb.rot || 0) + '"/></div>'
    );
    if (!box) return;
    var applyNow = function () { tb.text = box.querySelector('#iot-tbe-ta').value || '文本'; tb.size = Number(box.querySelector('#iot-tbe-sz').value); tb.rot = Number(box.querySelector('#iot-tbe-rot').value); tb.bg = !!box.querySelector('#iot-tbe-bg').checked; renderPaperStage(); };
    box.querySelector('#iot-tbe-ta').oninput = applyNow; box.querySelector('#iot-tbe-sz').oninput = applyNow; box.querySelector('#iot-tbe-rot').oninput = applyNow; box.querySelector('#iot-tbe-bg').onchange = applyNow;
    box.querySelector('#iot-tbe-fdd').appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }), tb.fontId, function (v) { tb.fontId = v; IOT.data.ensureCloudFontLoaded(v); renderPaperStage(); }, '字体'));
    box.querySelector('#iot-tbe-col').onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(box.querySelector('#iot-tbe-col'), tb.color || getActivePalette().accent, function (hx) { tb.color = hx; box.querySelector('#iot-tbe-dot').style.background = hx; renderPaperStage(); }); };
  }

  /* 6. 双层底坞第 2 层（支持收起隐藏 + 独立吸色器 + 嵌段插图防挡字） */
  function renderDockSubBar() {
    var sub = document.getElementById('iot-st-dock-sub');
    if (!sub || !doc) return;
    sub.style.display = subBarVisible ? 'flex' : 'none';
    if (!subBarVisible) return;
    sub.innerHTML = '';
    var ribbon = document.createElement('div'); ribbon.className = 'iot-wps-ribbon'; sub.appendChild(ribbon);

    if (dockMode === 'layout') {
      ribbon.appendChild(IOT.data.createSearchDropdown(IOT.data.STUDIO_TEMPLATES.map(function (t) { return { value: t.id, label: t.name, short: t.name.split('·')[0].trim() }; }), doc.template, function (v) { pushHistory(); doc.template = v; renderPaperStage(); }, '版式'));
      ribbon.appendChild(IOT.data.createSearchDropdown(IOT.data.CANVAS_RATIOS.map(function (r) { return { value: r.id, label: r.label, short: '画幅:' + (r.id === 'auto' ? '长卷' : r.id) }; }), doc.ratio || 'auto', function (v) { doc.ratio = v; renderPaperStage(); }, '画幅'));
      ribbon.appendChild(IOT.data.createSearchDropdown(IOT.data.PAPER_PALETTES.map(function (p) { return { value: p.id, label: p.name, short: p.short, swatch: p.paper }; }), doc.paletteId, function (v) { pushHistory(); doc.paletteId = v; renderPaperStage(); }, '色卡'));

      var cwBtn = document.createElement('button'); cwBtn.type = 'button'; cwBtn.className = 'iot-wps-slot'; cwBtn.setAttribute('data-open-cwheel', '1');
      cwBtn.innerHTML = IOT.svg('palette', 13) + '<span>三色环</span>';
      cwBtn.onclick = function (e) {
        e.stopPropagation(); var pal = getActivePalette();
        IOT.brush.openColorWheel(cwBtn, pal.paper, function (hx, chKey) {
          doc.paletteId = 'custom_live'; doc.customPalette = IOT.data.buildSmartPaletteFromPaperHex(pal.paper, doc.customPalette || pal, chKey || 'paper', hx); renderPaperStage();
        }, [{ key: 'paper', label: '纸底色', hex: pal.paper }, { key: 'text', label: '正文色', hex: pal.text }, { key: 'accent', label: '强调色', hex: pal.accent }]);
      };
      ribbon.appendChild(cwBtn);

      ribbon.appendChild(IOT.data.createSearchDropdown([{ value: 'none', label: '净面素笺', short: '素笺' }, { value: 'grid', label: '手账方格', short: '方格' }, { value: 'dot', label: '灵感点阵', short: '点阵' }, { value: 'lined', label: '横线信笺', short: '横线' }], doc.bgTex, function (v) { doc.bgTex = v; renderPaperStage(); }, '纸纹'));
      var bgBtn = document.createElement('button'); bgBtn.type = 'button'; bgBtn.className = 'iot-wps-slot'; bgBtn.innerHTML = IOT.svg('image', 13) + '<span>底图▾</span>'; bgBtn.onclick = openBgImagePopover; ribbon.appendChild(bgBtn);
      var heroBtn = document.createElement('button'); heroBtn.type = 'button'; heroBtn.className = 'iot-wps-slot'; heroBtn.innerHTML = IOT.svg('image', 13) + '<span>顶图/印章▾</span>'; heroBtn.onclick = openHeroAdjustPopover; ribbon.appendChild(heroBtn);

    } else if (dockMode === 'typo') {
      if (doc.template !== 'pure_blank') {
        ribbon.appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '正文:' + f.short, fontStack: f.stack }; }), doc.bodyFont, function (v) { doc.bodyFont = v; IOT.data.ensureCloudFontLoaded(v); renderPaperStage(); }, '正文'));
        ribbon.appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '标题:' + f.short, fontStack: f.stack }; }), doc.titleFont, function (v) { doc.titleFont = v; IOT.data.ensureCloudFontLoaded(v); renderPaperStage(); }, '标题'));
        var szM = document.createElement('button'); szM.type = 'button'; szM.className = 'iot-wps-slot'; szM.textContent = 'A-'; szM.onclick = function () { doc.fontSize = Math.max(12, doc.fontSize - 0.5); renderPaperStage(); };
        var szP = document.createElement('button'); szP.type = 'button'; szP.className = 'iot-wps-slot'; szP.textContent = 'A+'; szP.onclick = function () { doc.fontSize = Math.min(26, doc.fontSize + 0.5); renderPaperStage(); };
        ribbon.appendChild(szM); ribbon.appendChild(szP);
        var spanBtn = document.createElement('button'); spanBtn.type = 'button'; spanBtn.className = 'iot-wps-slot'; spanBtn.innerHTML = IOT.svg('highlighter', 13) + '<span>混排▾</span>';
        spanBtn.onclick = function () { openSpanMixPopover(window.getSelection ? window.getSelection().toString().trim() : ''); };
        ribbon.appendChild(spanBtn);
      }
      var addTb = document.createElement('button'); addTb.type = 'button'; addTb.className = 'iot-wps-slot is-active'; addTb.innerHTML = IOT.svg('plus', 13) + '<span>自由字框</span>';
      addTb.onclick = function () {
        pushHistory(); var id = 'tb_' + Date.now();
        doc.textBoxes.push({ id: id, x: 20, y: 24, text: '轻点改字，按住拖位置', fontId: 'xieyi', size: 18, color: getActivePalette().accent, rot: 0, bg: false });
        selectedTextBoxId = id; renderPaperStage(); openTextBoxEditPopover(doc.textBoxes[doc.textBoxes.length - 1]);
      };
      ribbon.appendChild(addTb);

    } else if (dockMode === 'brush') {
      var curB = IOT.brush.getActiveBrush(), curLy = getActivePaintLayer();
      var bBtn = document.createElement('button'); bBtn.type = 'button'; bBtn.className = 'iot-wps-slot' + (brushTool === 'pen' ? ' is-active' : ''); bBtn.setAttribute('data-open-brushbox', '1');
      bBtn.innerHTML = IOT.svg('pen', 13) + '<span>' + IOT.esc(curB.name) + ' ' + curB.size + '▾</span>';
      bBtn.onclick = function (e) { e.stopPropagation(); if (brushTool !== 'pen') { brushTool = 'pen'; renderDockSubBar(); return; } IOT.brush.openBrushBox(bBtn, function () { renderDockSubBar(); }); };
      ribbon.appendChild(bBtn);

      var hiBtn = document.createElement('button'); hiBtn.type = 'button'; hiBtn.className = 'iot-wps-slot' + (brushTool === 'highlighter' ? ' is-active' : '');
      hiBtn.innerHTML = IOT.svg('highlighter', 13) + '<span>荧光</span>'; hiBtn.onclick = function () { brushTool = 'highlighter'; renderDockSubBar(); };
      ribbon.appendChild(hiBtn);

      var shapeLabels = { heart: '爱心', star: '星芒', line: '直线', wave: '波浪', rect: '方框', ellipse: '圆圈' };
      var shBtn = document.createElement('button'); shBtn.type = 'button'; shBtn.className = 'iot-wps-slot' + (brushTool === 'shape' ? ' is-active' : '');
      shBtn.innerHTML = IOT.svg('heart', 13) + '<span>' + (shapeLabels[studioShape] || '爱心') + '▾</span>';
      shBtn.onclick = function () {
        if (brushTool !== 'shape') { brushTool = 'shape'; renderDockSubBar(); return; }
        var box = openFloatPop('几何与爱心/星芒尺', '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">' + Object.keys(shapeLabels).map(function (k) { return '<button type="button" class="iot-btn' + (studioShape === k ? ' is-primary' : '') + '" data-stsh="' + k + '">' + shapeLabels[k] + '</button>'; }).join('') + '</div><div style="display:flex;align-items:center;gap:8px;font-size:11.5px;"><span>线粗</span><input type="range" class="iot-slim-range" id="iot-stsh-sz" style="flex:1;" min="1.5" max="16" step="0.5" value="' + IOT.brush.shapeCfg.size + '"/></div>');
        if (!box) return;
        box.querySelector('#iot-stsh-sz').oninput = function (e) { IOT.brush.shapeCfg.size = Number(e.target.value); };
        box.onclick = function (ev) { var b = ev.target.closest('[data-stsh]'); if (b) { studioShape = b.getAttribute('data-stsh'); brushTool = 'shape'; box.style.display = 'none'; renderDockSubBar(); } };
      };
      ribbon.appendChild(shBtn);

      var erBtn = document.createElement('button'); erBtn.type = 'button'; erBtn.className = 'iot-wps-slot' + (brushTool === 'eraser' ? ' is-active' : '');
      erBtn.innerHTML = IOT.svg('eraser', 13) + '<span>' + (IOT.brush.eraserCfg.soft ? '柔擦' : '实擦') + '</span>';
      erBtn.onclick = function () { if (brushTool !== 'eraser') brushTool = 'eraser'; else IOT.brush.eraserCfg.soft = !IOT.brush.eraserCfg.soft; renderDockSubBar(); };
      ribbon.appendChild(erBtn);

      /* ★ 补齐独立画面吸色器按钮 */
      var pickBtn = document.createElement('button'); pickBtn.type = 'button'; pickBtn.className = 'iot-wps-slot';
      pickBtn.innerHTML = IOT.svg('eyedropper', 13) + '<span>吸色</span>';
      pickBtn.onclick = function () { IOT.brush.pickColorFromScreen(function () { renderDockSubBar(); }); };
      ribbon.appendChild(pickBtn);

      var cBtn = document.createElement('button'); cBtn.type = 'button'; cBtn.className = 'iot-wps-slot'; cBtn.setAttribute('data-open-cwheel', '1');
      cBtn.innerHTML = '<span style="width:13px;height:13px;border-radius:3px;background:' + IOT.brush.getPenColor() + ';border:1px solid #fff;"></span><span>墨色</span>';
      cBtn.onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(cBtn, IOT.brush.getPenColor(), function () { renderDockSubBar(); }); };
      ribbon.appendChild(cBtn);

      var lySwitch = document.createElement('button'); lySwitch.type = 'button'; lySwitch.className = 'iot-wps-slot';
      lySwitch.innerHTML = IOT.svg('layers', 13) + '<span>' + IOT.esc(curLy ? curLy.name.slice(0, 4) : '图层') + '</span>';
      lySwitch.onclick = toggleLayersDrawer;
      ribbon.appendChild(lySwitch);

    } else if (dockMode === 'sticker') {
      if (doc.template !== 'pure_blank') {
        var inlBtn = document.createElement('button'); inlBtn.type = 'button'; inlBtn.className = 'iot-wps-slot is-active';
        inlBtn.innerHTML = IOT.svg('layout', 13) + '<span>+嵌段插图(不挡字)</span>';
        inlBtn.onclick = function () { document.getElementById('iot-st-inl-file').click(); };
        ribbon.appendChild(inlBtn);
      }
      var addImg = document.createElement('button'); addImg.type = 'button'; addImg.className = 'iot-wps-slot';
      addImg.innerHTML = IOT.svg('upload', 13) + '<span>+悬浮贴图</span>'; addImg.onclick = function () { document.getElementById('iot-st-sk-file').click(); };
      ribbon.appendChild(addImg);

      var avBtn = document.createElement('button'); avBtn.type = 'button'; avBtn.className = 'iot-wps-slot';
      avBtn.innerHTML = IOT.svg('image', 13) + '<span>角色拍立得</span>';
      avBtn.onclick = function () {
        var av = IOT.data.getActiveAvatarUrl(); if (!av) { IOT.toast('未检测到角色头像'); return; }
        if (doc.template !== 'pure_blank') {
          pushHistory(); if (!Array.isArray(doc.inlineImages)) doc.inlineImages = [];
          doc.inlineImages.push({ id: 'inl_' + Date.now(), url: av, afterPara: 1, widthPct: 76, frame: 'polaroid', caption: IOT.getCharName() });
          renderPaperStage(); IOT.toast('已作为拍立得插图嵌入段落间（自动推开文字）');
        } else addStickerToActiveLayer(av, 'polaroid', false);
      };
      ribbon.appendChild(avBtn);

      var curSk = findSelectedSticker();
      if (curSk && !curSk.sk.isWashi) {
        var cutBtn = document.createElement('button'); cutBtn.type = 'button'; cutBtn.className = 'iot-wps-slot'; cutBtn.innerHTML = IOT.svg('scissors', 13) + '<span>抠底</span>';
        cutBtn.onclick = async function () { var o = curSk.sk.origUrl || curSk.sk.url; curSk.sk.origUrl = o; curSk.sk.url = await IOT.data.cutoutStickerBgAndBorder(o, true, false); renderPaperStage(); };
        var outBtn = document.createElement('button'); outBtn.type = 'button'; outBtn.className = 'iot-wps-slot'; outBtn.innerHTML = IOT.svg('sparkle', 13) + '<span>+白边</span>';
        outBtn.onclick = async function () { var o = curSk.sk.origUrl || curSk.sk.url; curSk.sk.origUrl = o; curSk.sk.url = await IOT.data.cutoutStickerBgAndBorder(o, true, true); renderPaperStage(); };
        ribbon.appendChild(cutBtn); ribbon.appendChild(outBtn);
      }

      var tapeBtn = document.createElement('button'); tapeBtn.type = 'button'; tapeBtn.className = 'iot-wps-slot'; tapeBtn.innerHTML = IOT.svg('tape', 13) + '<span>封条▾</span>';
      tapeBtn.onclick = function () {
        var col = getActivePalette().accent;
        var box = openFloatPop('手撕装饰封条', '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' + WASHI_PRESETS.map(function (w) { var u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(w.svg(col)); return '<button type="button" data-wpreset="' + w.id + '" style="padding:8px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);cursor:pointer;text-align:center;"><img src="' + u + '" style="width:100%;height:24px;object-fit:cover;margin-bottom:4px;"/><div style="font-size:11.5px;color:var(--iot-text);">' + w.name + '</div></button>'; }).join('') + '</div>');
        if (!box) return;
        box.onclick = function (ev) { var wb = ev.target.closest('[data-wpreset]'); if (wb) { var fd = WASHI_PRESETS.find(function (x) { return x.id === wb.getAttribute('data-wpreset'); }); box.style.display = 'none'; addStickerToActiveLayer('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fd.svg(col)), 'none', true); } };
      };
      ribbon.appendChild(tapeBtn);

      if (curSk) {
        ribbon.appendChild(IOT.data.createSearchDropdown([{ value: 'normal', label: '正常覆盖', short: '正常' }, { value: 'multiply', label: '正片叠底 (去白底)', short: '去白底' }, { value: 'screen', label: '滤色发光 (去黑底)', short: '去黑底' }, { value: 'soft-light', label: '柔光融纸', short: '柔光' }, { value: 'vintage', label: '复古胶片', short: '褪色' }], curSk.sk.blend || 'normal', function (v) { curSk.sk.blend = v; renderPaperStage(); }, '混合'));
        ribbon.appendChild(IOT.data.createSearchDropdown([{ value: 'none', label: '无框直角', short: '直角' }, { value: 'feather', label: '边缘羽化融底', short: '融底' }, { value: 'frame', label: '明信片细边', short: '画幅' }, { value: 'polaroid', label: '拍立得白边', short: '拍立得' }, { value: 'circle', label: '圆形裁切', short: '圆形' }], curSk.sk.frame || 'none', function (v) { curSk.sk.frame = v; renderPaperStage(); }, '框型'));
      }

    } else if (dockMode === 'chat') {
      var openLogBtn = document.createElement('button'); openLogBtn.type = 'button'; openLogBtn.className = 'iot-wps-slot is-active';
      openLogBtn.innerHTML = IOT.svg('chat', 13) + '<span>信笺 (' + chatLog.length + ')</span>'; openLogBtn.onclick = openCompanionChatDrawer;
      ribbon.appendChild(openLogBtn);
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'iot-input'; inp.style.flex = '1'; inp.style.minWidth = '115px'; inp.style.height = '28px'; inp.placeholder = '和TA聊手账（0后台消耗）...';
      var sendBtn = document.createElement('button'); sendBtn.type = 'button'; sendBtn.className = 'iot-btn is-primary'; sendBtn.innerHTML = IOT.svg('send', 13) + '<span>发</span>';
      var shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'iot-btn'; shareBtn.innerHTML = IOT.svg('sparkle', 13) + '<span>递看</span>';
      sendBtn.onclick = function () { askCompanionOnStudio(inp.value.trim(), false); inp.value = ''; };
      shareBtn.onclick = function () { askCompanionOnStudio('请看看我刚做好的这页手账，写一句能贴在页边的回批。', true); };
      ribbon.appendChild(inp); ribbon.appendChild(sendBtn); ribbon.appendChild(shareBtn);
    }
  }

  function findSelectedSticker() {
    for (var i = 0; i < doc.layers.length; i++) {
      var ly = doc.layers[i]; if (ly.kind !== 'paint' || !ly.stickers) continue;
      var found = ly.stickers.find(function (s) { return s.id === selectedStickerId; });
      if (found) return { ly: ly, sk: found };
    }
    return null;
  }

  function addStickerToActiveLayer(url, frameType, isWashi) {
    var ly = getActivePaintLayer(); if (!ly) return;
    pushHistory(); var id = 'sk_' + Date.now();
    ly.stickers.push({ id: id, url: url, origUrl: url, x: 50, y: 42, w: isWashi ? 44 : 46, rot: isWashi ? -12 : 0, blend: 'normal', frame: frameType || 'none', isWashi: !!isWashi, opacity: 1 });
    selectedStickerId = id; dockMode = 'sticker'; subBarVisible = true;
    syncDockMainHighlight(); renderPaperStage(); renderDockSubBar();
  }

  /* 7. 伴读信笺、带 Alpha 锁与混合模式的图层栈、退出草稿保存询问 */
  function openCompanionChatDrawer() {
    var charName = IOT.getCharName();
    var html = !chatLog.length ? '<div style="padding:10px;border-radius:8px;background:var(--iot-card);font-size:12px;color:var(--iot-text-sub);line-height:1.6;">点击发送或「递看」后，' + IOT.esc(charName) + ' 的回信会出现在此，可一键贴成手账批注。</div>' :
      chatLog.map(function (m, idx) { return '<div style="padding:9px 11px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;"><div style="font-size:11.5px;font-weight:700;color:var(--iot-accent);">' + IOT.esc(m.who) + '</div><div style="font-size:12.5px;line-height:1.6;">' + IOT.esc(m.text) + '</div><button type="button" class="iot-btn" data-pin-reply="' + idx + '" style="align-self:flex-end;height:23px;font-size:11px;">+ 贴入手账页</button></div>'; }).join('');
    var box = openFloatPop(IOT.esc(charName) + ' 的伴读信笺匣', '<div style="display:flex;flex-direction:column;gap:7px;max-height:42vh;overflow-y:auto;">' + html + '</div>');
    if (!box) return;
    box.onclick = function (e) {
      var pb = e.target.closest('[data-pin-reply]'); if (!pb) return;
      var msg = chatLog[Number(pb.getAttribute('data-pin-reply'))]; if (!msg) return;
      pushHistory(); doc.textBoxes.push({ id: 'tb_' + Date.now(), x: 14, y: 72, text: '「' + msg.text + '」 — ' + msg.who, fontId: 'xieyi', size: 15, color: getActivePalette().accent, rot: -2, bg: true });
      box.style.display = 'none'; renderPaperStage(); IOT.toast('已贴入手账页！');
    };
  }

  async function askCompanionOnStudio(promptTxt, attachSnap) {
    if (!promptTxt) { openCompanionChatDrawer(); return; }
    var charName = IOT.getCharName(), roleCtx = await IOT.data.buildRoleContextBlock();
    var sys = '你是 ' + charName + '。正陪伴用户制作手账页《' + doc.title + '》。请以你的人设性格写下1~2句自然有温度的手账回评（70字以内），绝不催睡。\n' + roleCtx;
    var snap = '';
    if (attachSnap) { IOT.toast('正在打包手账全图递给 ' + charName + '...'); try { snap = await exportElementAsPng(document.getElementById('iot-st-paper'), getActivePalette().bg, [doc.bodyFont, doc.titleFont]); } catch (_) {} }
    else IOT.toast(charName + ' 正在提笔回信...');
    var reply = await IOT.data.askLLM(sys, '【手账内容】：\n' + (doc.bodyText || '').slice(0, 900) + '\n\n【用户说】：' + promptTxt, snap);
    if (!reply) return;
    chatLog.unshift({ who: charName, text: IOT.data.cleanTextByStripTags(reply) });
    renderDockSubBar(); openCompanionChatDrawer();
  }

  function toggleLayersDrawer() {
    var box = document.getElementById('iot-st-float-pop'); if (!box) return;
    if (activePop === 'layers' && box.style.display === 'flex') { box.style.display = 'none'; activePop = ''; return; }
    activePop = 'layers';
    function paintList() {
      openFloatPop('画世界三明治图层栈 (' + doc.layers.length + '/8)',
        '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--iot-text-sub);"><span>开启「锁透明(Alpha)」后只在已画字迹内部上渐变色</span><button type="button" class="iot-btn is-primary" id="iot-ly-add" style="height:24px;">+ 新画层</button></div>' +
        '<div style="display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;">' +
          doc.layers.slice().reverse().map(function (ly) {
            var rIdx = doc.layers.indexOf(ly), opPct = Math.round((ly.opacity === undefined ? 1 : ly.opacity) * 100);
            var isAct = (ly.kind === 'paint' && ly.id === doc.activeLayerId && dockMode !== 'typo') || (ly.kind === 'prose' && dockMode === 'typo');
            return '<div style="padding:6px 8px;border-radius:8px;background:' + (isAct ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (isAct ? 'var(--iot-accent)' : 'var(--iot-border)') + ';display:flex;flex-direction:column;gap:4px;">' +
              '<div style="display:flex;align-items:center;gap:4px;">' +
                '<button type="button" class="iot-ic-btn" data-lvis="' + rIdx + '" style="width:24px;height:24px;">' + IOT.svg(ly.visible ? 'eye' : 'eyeOff', 13) + '</button>' +
                '<div data-lpick="' + rIdx + '" style="flex:1;min-width:0;cursor:pointer;font-size:12px;font-weight:' + (isAct ? '700' : '500') + ';">' + IOT.esc(ly.name) + (isAct ? ' · 当前' : '') + '</div>' +
                (ly.kind === 'paint' ? '<button type="button" class="iot-btn' + (ly.alphaLock ? ' is-primary' : '') + '" data-lalpha="' + rIdx + '" style="height:21px;padding:0 5px;font-size:10px;" title="锁定透明像素">Alpha锁</button>' : '') +
                '<button type="button" class="iot-ic-btn" data-llock="' + rIdx + '" style="width:22px;height:22px;opacity:' + (ly.locked ? '1' : '0.32') + ';">' + IOT.svg('lock', 12) + '</button>' +
                '<button type="button" class="iot-ic-btn" data-lup="' + rIdx + '" style="width:20px;height:22px;font-size:12px;">↑</button>' +
                '<button type="button" class="iot-ic-btn" data-ldn="' + rIdx + '" style="width:20px;height:22px;font-size:12px;">↓</button>' +
                (ly.kind === 'paint' && doc.layers.length > 2 ? '<button type="button" class="iot-ic-btn" data-ldel="' + rIdx + '" style="width:22px;height:22px;color:#e27878;">' + IOT.svg('trash', 12) + '</button>' : '') + '</div>' +
              '<div style="display:flex;align-items:center;gap:8px;padding-left:28px;font-size:10.5px;color:var(--iot-text-sub);">' +
                '<span>不透明度</span><input type="range" class="iot-slim-range" data-lop="' + rIdx + '" style="flex:1;" min="10" max="100" value="' + opPct + '"/><span data-lopv="' + rIdx + '" style="width:32px;text-align:right;">' + opPct + '%</span></div></div>';
          }).join('') + '</div>'
      );
      box.querySelector('#iot-ly-add').onclick = function () {
        if (doc.layers.length >= 8) { IOT.toast('最多 8 个图层'); return; }
        var nl = { id: 'ly_' + Date.now(), name: '手绘贴图层 ' + doc.layers.length, kind: 'paint', visible: true, locked: false, alphaLock: false, opacity: 1, blend: 'normal', strokes: [], stickers: [] };
        doc.layers.push(nl); doc.activeLayerId = nl.id; if (dockMode === 'typo') { dockMode = 'brush'; syncDockMainHighlight(); }
        renderPaperStage(); renderDockSubBar(); paintList();
      };
      box.onclick = function (e) {
        if (e.target.closest('#iot-fp-x')) { box.style.display = 'none'; activePop = ''; return; }
        var pk = e.target.closest('[data-lpick]');
        if (pk) { var pl = doc.layers[Number(pk.getAttribute('data-lpick'))]; if (pl.kind === 'prose') dockMode = 'typo'; else { doc.activeLayerId = pl.id; if (dockMode !== 'brush' && dockMode !== 'sticker') dockMode = 'brush'; } syncDockMainHighlight(); renderPaperStage(); renderDockSubBar(); paintList(); return; }
        var al = e.target.closest('[data-lalpha]'); if (al) { var aly = doc.layers[Number(al.getAttribute('data-lalpha'))]; aly.alphaLock = !aly.alphaLock; renderPaperStage(); paintList(); return; }
        var vs = e.target.closest('[data-lvis]'); if (vs) { var vl = doc.layers[Number(vs.getAttribute('data-lvis'))]; vl.visible = !vl.visible; renderPaperStage(); paintList(); return; }
        var lk = e.target.closest('[data-llock]'); if (lk) { var ll = doc.layers[Number(lk.getAttribute('data-llock'))]; ll.locked = !ll.locked; renderPaperStage(); paintList(); return; }
        var up = e.target.closest('[data-lup]'); if (up) { var i = Number(up.getAttribute('data-lup')); if (i < doc.layers.length - 1) { var t = doc.layers[i]; doc.layers[i] = doc.layers[i + 1]; doc.layers[i + 1] = t; renderPaperStage(); paintList(); } return; }
        var dn = e.target.closest('[data-ldn]'); if (dn) { var j = Number(dn.getAttribute('data-ldn')); if (j > 0) { var t2 = doc.layers[j]; doc.layers[j] = doc.layers[j - 1]; doc.layers[j - 1] = t2; renderPaperStage(); paintList(); } return; }
        var dl = e.target.closest('[data-ldel]'); if (dl) { doc.layers.splice(Number(dl.getAttribute('data-ldel')), 1); getActivePaintLayer(); renderPaperStage(); renderDockSubBar(); paintList(); }
      };
      Array.prototype.forEach.call(box.querySelectorAll('[data-lop]'), function (rng) {
        rng.oninput = function () { var idx = Number(rng.getAttribute('data-lop')); doc.layers[idx].opacity = Number(rng.value) / 100; var lbl = box.querySelector('[data-lopv="' + idx + '"]'); if (lbl) lbl.textContent = rng.value + '%'; renderPaperStage(); };
      });
    }
    paintList();
  }

  async function saveCurrentStudioDraft() {
    if (!doc) return;
    doc.updatedAt = Date.now();
    var list = IOT.data.getStudios(), idx = list.findIndex(function (x) { return x.id === doc.id; });
    if (idx >= 0) list[idx] = JSON.parse(JSON.stringify(doc)); else list.unshift(JSON.parse(JSON.stringify(doc)));
    await IOT.data.saveStudiosAsync(list);
    isDirty = false;
    if (IOT.vault && IOT.vault.refresh) IOT.vault.refresh();
    IOT.toast('手账《' + doc.title + '》已存入草稿箱');
  }

  function confirmExitStudio(ov) {
    if (!isDirty) { ov.classList.remove('is-open'); IOT.setFocusShield('studio', false); return; }
    var m = document.getElementById('iot-st-exit-confirm');
    if (!m) {
      m = document.createElement('div'); m.id = 'iot-st-exit-confirm';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.78);display:none;align-items:center;justify-content:center;padding:14px;pointer-events:auto;z-index:2147483092;';
      document.getElementById('iot-root').appendChild(m);
    }
    m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:340px;background:var(--iot-panel);border:1.5px solid var(--iot-border-strong);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;box-shadow:var(--iot-shadow);">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);">退出前是否保存为草稿？</div>' +
        '<div style="font-size:12.5px;color:var(--iot-text-sub);line-height:1.6;">当前手账《' + IOT.esc(doc ? doc.title : '') + '》有未保存的改动，存入草稿箱后下次可随时继续编辑。</div>' +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button type="button" class="iot-btn" id="iot-ex-cancel">继续编辑</button>' +
          '<button type="button" class="iot-btn is-danger" id="iot-ex-discard">不保存退出</button>' +
          '<button type="button" class="iot-btn is-primary" id="iot-ex-save">保存并退出</button></div></div>';
    m.querySelector('#iot-ex-cancel').onclick = function () { m.style.display = 'none'; };
    m.querySelector('#iot-ex-discard').onclick = function () { m.style.display = 'none'; isDirty = false; ov.classList.remove('is-open'); IOT.setFocusShield('studio', false); };
    m.querySelector('#iot-ex-save').onclick = async function () { await saveCurrentStudioDraft(); m.style.display = 'none'; ov.classList.remove('is-open'); IOT.setFocusShield('studio', false); };
  }

  function showExportPreviewModal(pngUrl, titleStr) {
    var m = document.getElementById('iot-st-export-modal');
    if (!m) {
      m = document.createElement('div'); m.id = 'iot-st-export-modal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.84);display:none;align-items:center;justify-content:center;padding:12px;pointer-events:auto;z-index:2147483090;';
      document.getElementById('iot-root').appendChild(m);
    }
    m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:520px;max-height:90vh;background:var(--iot-bg);border:1.5px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
        '<div class="iot-topbar-38"><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">超清长图已生成（长按图片存相册）</span><div style="display:flex;gap:6px;align-items:center;"><button type="button" class="iot-btn is-primary" id="iot-em-dl" style="height:26px;">' + IOT.svg('download', 13) + '<span>下载PNG</span></button><button type="button" class="iot-ic-btn" id="iot-em-x">' + IOT.svg('close', 15) + '</button></div></div>' +
        '<div style="flex:1;overflow-y:auto;padding:14px;text-align:center;-webkit-overflow-scrolling:touch;"><img src="' + pngUrl + '" alt="export" style="max-width:100%;height:auto;border-radius:8px;border:1px solid var(--iot-border);"/></div></div>';
    m.querySelector('#iot-em-x').onclick = function () { m.style.display = 'none'; m.innerHTML = ''; };
    m.querySelector('#iot-em-dl').onclick = function () { var a = document.createElement('a'); a.href = pngUrl; a.download = String(titleStr || 'InkOfTime').replace(/[\\/:*?"<>|]/g, '_') + '.png'; a.click(); };
  }

  function openLauncher() {
    mountStudioShell();
    var m = document.getElementById('iot-st-launcher-modal');
    if (!m) {
      m = document.createElement('div'); m.id = 'iot-st-launcher-modal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);display:none;align-items:center;justify-content:center;padding:12px;pointer-events:auto;z-index:2147483085;';
      document.getElementById('iot-root').appendChild(m);
    }
    var drafts = IOT.data.getStudios(), selRatio = '3:4';
    m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:460px;max-height:88vh;background:var(--iot-bg);border:1.5px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--iot-shadow);overflow-y:auto;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:14px;font-weight:700;color:var(--iot-accent);">开启手账创作台</span><button type="button" class="iot-ic-btn" id="iot-ln-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<div style="display:flex;align-items:center;gap:6px;font-size:12px;"><span style="color:var(--iot-text-sub);">纸张画幅：</span>' + IOT.data.CANVAS_RATIOS.map(function (r) { return '<button type="button" class="iot-btn' + (r.id === selRatio ? ' is-primary' : '') + '" data-lrat="' + r.id + '" style="height:24px;font-size:11px;padding:0 7px;">' + (r.id === 'auto' ? '长卷' : r.id) + '</button>'; }).join('') + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<div class="iot-game-card" id="iot-ln-blank" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('pen', 24) + '</div><div style="font-size:13.5px;font-weight:700;">新建空白画布</div><div style="font-size:11px;color:var(--iot-text-sub);">纯手绘涂鸦 · 自由贴纸</div></div>' +
          '<div class="iot-game-card" id="iot-ln-tpl" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('layout', 24) + '</div><div style="font-size:13.5px;font-weight:700;">新建岁帖装帧</div><div style="font-size:11px;color:var(--iot-text-sub);">朱砂印特刊 · 古籍花笺</div></div>' +
          '<div class="iot-game-card" id="iot-ln-img" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('image', 24) + '</div><div style="font-size:13.5px;font-weight:700;">导入图片新建</div><div style="font-size:11px;color:var(--iot-text-sub);">选美图做底直接拼贴</div></div>' +
          '<div class="iot-game-card" id="iot-ln-hub" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('folder', 24) + '</div><div style="font-size:13.5px;font-weight:700;">手账草稿箱 (' + drafts.length + ')</div><div style="font-size:11px;color:var(--iot-text-sub);">打开已保存的手账页</div></div></div>' +
        (doc ? '<button type="button" class="iot-btn" id="iot-ln-resume" style="width:100%;">继续刚才未关闭的草稿：《' + IOT.esc(doc.title) + '》</button>' : '') +
        '<input type="file" id="iot-ln-img-inp" accept="image/*" style="display:none;"/></div>';

    m.querySelector('#iot-ln-x').onclick = function () { m.style.display = 'none'; };
    m.onclick = function (e) { var rb = e.target.closest('[data-lrat]'); if (rb) { selRatio = rb.getAttribute('data-lrat'); Array.prototype.forEach.call(m.querySelectorAll('[data-lrat]'), function (b) { b.classList.toggle('is-primary', b === rb); }); } };
    m.querySelector('#iot-ln-blank').onclick = function () { m.style.display = 'none'; openStudio({ id: 'st_' + Date.now(), title: '空白手绘页', template: 'pure_blank', ratio: selRatio, bgTex: 'dot', bodyText: '' }); };
    m.querySelector('#iot-ln-tpl').onclick = function () { m.style.display = 'none'; openStudio({ id: 'st_' + Date.now(), title: '掌上辨清白', template: 'suities_poster', ratio: selRatio }); };
    m.querySelector('#iot-ln-img').onclick = function () { m.querySelector('#iot-ln-img-inp').click(); };
    m.querySelector('#iot-ln-img-inp').onchange = async function (e) { var f = e.target.files && e.target.files[0]; if (!f) return; var u = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92); m.style.display = 'none'; openStudio({ id: 'st_' + Date.now(), title: '画报拼贴', template: 'pure_blank', ratio: selRatio, bgUrl: u, bgBlend: 'normal', bgOp: 100, bodyText: '' }); };
    m.querySelector('#iot-ln-hub').onclick = function () { m.style.display = 'none'; if (IOT.vault) IOT.vault.openHub('studios'); };
    var resBtn = m.querySelector('#iot-ln-resume'); if (resBtn) resBtn.onclick = function () { m.style.display = 'none'; openStudio(); };
  }

  /* 8. 外壳挂载（修复标题框内边距截半 + 点击同一底栏图标收起二级条） */
  function syncDockMainHighlight() {
    Array.prototype.forEach.call(document.querySelectorAll('#iot-st-dock-main [data-dm]'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-dm') === dockMode && subBarVisible);
    });
  }

  function mountStudioShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-studio-overlay')) return;
    var ov = document.createElement('div'); ov.id = 'iot-studio-overlay'; ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div class="iot-topbar-38">' +
        '<div style="display:flex;align-items:center;gap:4px;min-width:0;flex:1;">' +
          '<button type="button" class="iot-ic-btn" data-top="close" title="返回">' + IOT.svg('back', 17) + '</button>' +
          /* ★ 放宽标题框并缩小左右内边距至 6px，彻底杜绝“无题手札”最后一个字被截半！ */
          '<input type="text" class="iot-input" id="iot-st-title-inp" style="height:27px;padding:0 6px;flex:1;min-width:86px;max-width:176px;font-size:12.5px;font-weight:600;" placeholder="手账标题"/>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:2px;flex-shrink:0;">' +
          '<button type="button" class="iot-btn" id="iot-st-zoom-btn" data-top="zoom" style="height:26px;padding:0 5px;font-size:11px;">100%</button>' +
          '<button type="button" class="iot-ic-btn" data-top="undo" style="width:27px;height:27px;" title="撤销">' + IOT.svg('undo', 14) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-top="redo" style="width:27px;height:27px;" title="重做">' + IOT.svg('redo', 14) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-top="layers" style="width:27px;height:27px;" title="图层">' + IOT.svg('layers', 14) + '</button>' +
          '<button type="button" class="iot-btn" data-top="save" style="height:26px;padding:0 7px;">存馆</button>' +
          '<button type="button" class="iot-btn is-primary" data-top="export" style="height:26px;padding:0 7px;">导图</button>' +
        '</div></div>' +
      '<div id="iot-st-viewport" style="flex:1;overflow:auto;padding:14px 10px;position:relative;-webkit-overflow-scrolling:touch;"></div>' +
      '<div id="iot-st-float-pop" class="iot-wps-popover" style="display:none;"></div>' +
      '<div class="iot-dock-wrap">' +
        '<div class="iot-dock-sub" id="iot-st-dock-sub"></div>' +
        '<div class="iot-dock-main" id="iot-st-dock-main">' +
          '<button type="button" class="iot-dock-item" data-dm="layout">' + IOT.svg('layout', 16) + '<span>纸张版式</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="typo">' + IOT.svg('type', 16) + '<span>打字混排</span></button>' +
          '<button type="button" class="iot-dock-item is-on" data-dm="brush">' + IOT.svg('pen', 16) + '<span>画笔批注</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="sticker">' + IOT.svg('image', 16) + '<span>插图贴纸</span></button>' +
          '<button type="button" class="iot-dock-item" data-dm="chat">' + IOT.svg('chat', 16) + '<span>伴读轻聊</span></button></div></div>' +
      '<input type="file" id="iot-st-sk-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-st-inl-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-st-hero-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-st-bg-file" accept="image/*" style="display:none;"/>';

    root.appendChild(ov);

    var vp = ov.querySelector('#iot-st-viewport');
    var pinchDist0 = 0, pinchZoom0 = 1, pinchMidX0 = 0, pinchMidY0 = 0, panX0 = 0, panY0 = 0;
    vp.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 2) {
        pinchDist0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        pinchZoom0 = viewZoom; pinchMidX0 = (e.touches[0].clientX + e.touches[1].clientX) / 2; pinchMidY0 = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        panX0 = viewPanX; panY0 = viewPanY;
      }
    }, { passive: true });
    vp.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length === 2 && pinchDist0 > 10) {
        if (e.cancelable) e.preventDefault();
        var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        viewZoom = IOT.clamp(pinchZoom0 * (d / pinchDist0), 0.55, 3.2);
        viewPanX = panX0 + ((e.touches[0].clientX + e.touches[1].clientX) / 2 - pinchMidX0);
        viewPanY = panY0 + ((e.touches[0].clientY + e.touches[1].clientY) / 2 - pinchMidY0);
        if (Math.abs(viewZoom - 1) < 0.05) { viewZoom = 1; viewPanX = 0; viewPanY = 0; }
        applyViewZoomTransform();
      }
    }, { passive: false });

    ov.querySelector('#iot-st-title-inp').addEventListener('input', function (e) {
      if (doc) { isDirty = true; doc.title = e.target.value; renderPaperStage(); }
    });

    vp.addEventListener('click', function (e) {
      if (e.target.id === 'iot-st-viewport' || e.target.id === 'iot-st-paper' || e.target.id === 'iot-st-main-stage') {
        var hadSel = !!(selectedStickerId || selectedTextBoxId || selectedInlineId);
        selectedStickerId = ''; selectedTextBoxId = ''; selectedInlineId = '';
        var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
        IOT.data.closePortalMenu();
        if (hadSel) { renderPaperStage(); renderDockSubBar(); }
      }
    });

    /* ★ 再点一次当前底栏主图标即收起二级属性条，扩大纯净画布视野 */
    ov.querySelector('#iot-st-dock-main').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dm]'); if (!btn) return;
      var target = btn.getAttribute('data-dm');
      var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
      IOT.data.closePortalMenu();
      if (dockMode === target) {
        subBarVisible = !subBarVisible;
      } else {
        dockMode = target; subBarVisible = true;
      }
      syncDockMainHighlight(); renderPaperStage(); renderDockSubBar();
    });

    ov.querySelector('.iot-topbar-38').addEventListener('click', async function (e) {
      var b = e.target.closest('[data-top]'); if (!b || !doc) return;
      var act = b.getAttribute('data-top');
      if (act === 'close') confirmExitStudio(ov);
      else if (act === 'zoom') { if (viewZoom !== 1) resetViewZoom(); else { viewZoom = 1.65; applyViewZoomTransform(); IOT.toast('已放大 165%（双指可任意缩放）'); } }
      else if (act === 'undo' && undoStack.length) { redoStack.push(JSON.stringify(doc)); doc = JSON.parse(undoStack.pop()); renderPaperStage(); renderDockSubBar(); }
      else if (act === 'redo' && redoStack.length) { undoStack.push(JSON.stringify(doc)); doc = JSON.parse(redoStack.pop()); renderPaperStage(); renderDockSubBar(); }
      else if (act === 'layers') toggleLayersDrawer();
      else if (act === 'save') await saveCurrentStudioDraft();
      else if (act === 'export') {
        selectedStickerId = ''; selectedTextBoxId = ''; selectedInlineId = '';
        var fp = document.getElementById('iot-st-float-pop'); if (fp) fp.style.display = 'none';
        renderPaperStage(); IOT.toast('正在合成超清全字 PNG 长图...');
        setTimeout(async function () {
          try {
            var fontsUsed = [doc.bodyFont, doc.titleFont, 'oldsong'].concat(doc.textBoxes.map(function (t) { return t.fontId; })).concat(doc.spanRules.map(function (r) { return r.font; }));
            showExportPreviewModal(await exportElementAsPng(document.getElementById('iot-st-paper'), getActivePalette().bg, fontsUsed), doc.title);
          } catch (_) { IOT.toast('导图失败，请重试'); }
        }, 80);
      }
    });

    ov.querySelector('#iot-st-sk-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      addStickerToActiveLayer(await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92), 'none', false);
    });
    ov.querySelector('#iot-st-inl-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !doc) return;
      pushHistory(); var url = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92);
      if (!Array.isArray(doc.inlineImages)) doc.inlineImages = [];
      var nid = 'inl_' + Date.now();
      doc.inlineImages.push({ id: nid, url: url, afterPara: 1, widthPct: 82, frame: 'polaroid', caption: '' });
      selectedInlineId = nid; renderPaperStage(); IOT.toast('插图已嵌入第 1 段后（轻点图片可上下移段）');
    });
    ov.querySelector('#iot-st-hero-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !doc) return;
      pushHistory(); doc.heroUrl = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.92);
      renderPaperStage(); renderDockSubBar(); openHeroAdjustPopover();
    });
    ov.querySelector('#iot-st-bg-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f || !doc) return;
      pushHistory(); doc.bgUrl = await IOT.data.compressVisualFileToDataUrl(f, 1400, 0.90);
      renderPaperStage(); renderDockSubBar(); openBgImagePopover();
    });
  }

  function openStudio(seedOrId) {
    mountStudioShell();
    IOT.setFocusShield('studio', true);
    resetViewZoom(); isDirty = false; subBarVisible = true;
    undoStack = []; redoStack = []; selectedStickerId = ''; selectedTextBoxId = ''; selectedInlineId = '';
    if (typeof seedOrId === 'string') {
      var found = IOT.data.getStudios().find(function (s) { return s.id === seedOrId; });
      doc = makeDefaultDoc(found || null);
    } else if (seedOrId && typeof seedOrId === 'object') doc = makeDefaultDoc(seedOrId);
    else if (!doc) doc = makeDefaultDoc(null);
    var inp = document.getElementById('iot-st-title-inp'); if (inp) inp.value = doc.title;
    document.getElementById('iot-studio-overlay').classList.add('is-open');
    syncDockMainHighlight(); renderPaperStage(); renderDockSubBar();
  }

  IOT.canvas = { init: mountStudioShell, openLauncher: openLauncher, openStudio: openStudio, exportElementAsPng: exportElementAsPng, showExportPreviewModal: showExportPreviewModal };

})();
