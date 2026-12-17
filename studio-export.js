(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var PAPERS = [
    { id: 'grid',   name: '手账方格', cls: 'iot-paper-grid' },
    { id: 'dot',    name: '灵感点阵', cls: 'iot-paper-dot' },
    { id: 'lined',  name: '古典横线', cls: 'iot-paper-lined' },
    { id: 'plain',  name: '素笺净白', cls: '' }
  ];

  /* 3 套小红书风杂志感预设排版模板（一键生成结构化自由文本框） */
  var TEMPLATES = {
    academic: [
      { type: 'text', x: 0.06, y: 0.04, fontSize: 20, bold: true, color: '#c89693', text: 'READING NOTES · 阅读札记' },
      { type: 'text', x: 0.06, y: 0.10, fontSize: 12, bold: false, color: '#a3938f', text: 'DATE: 2026 / ___ / ___    SOURCE: 《______________》' },
      { type: 'text', x: 0.06, y: 0.17, fontSize: 14, bold: true, color: '#e6dad6', bg: 'rgba(200,150,147,0.16)', text: '「 核心摘录 / 触动原句 」\n在这里输入最戳你的那句话...' },
      { type: 'text', x: 0.06, y: 0.36, fontSize: 14, bold: false, color: '#e6dad6', text: '• 脉络拆解与批注：\n1. \n2. \n3. ' },
      { type: 'text', x: 0.06, y: 0.72, fontSize: 13, bold: false, color: '#c89693', bg: 'rgba(0,0,0,0.18)', text: '✦ 灵光一闪 / 延伸思考：\n' }
    ],
    planner: [
      { type: 'text', x: 0.06, y: 0.04, fontSize: 22, bold: true, color: '#c89693', text: 'Daily Planner · 今日手账' },
      { type: 'text', x: 0.65, y: 0.05, fontSize: 12, bold: false, color: '#a3938f', text: 'MOOD: ☆ ☆ ☆ ☆ ☆' },
      { type: 'text', x: 0.06, y: 0.15, fontSize: 14, bold: true, color: '#e6dad6', bg: 'rgba(200,150,147,0.15)', text: 'TOP 3 今日必做\n□ 1. \n□ 2. \n□ 3. ' },
      { type: 'text', x: 0.52, y: 0.15, fontSize: 13, bold: false, color: '#e6dad6', text: 'TIME SCHEDULE\n09:00  __________\n14:00  __________\n20:00  __________' },
      { type: 'text', x: 0.06, y: 0.50, fontSize: 14, bold: false, color: '#e6dad6', text: '今日随记 & 小确幸：\n写下今天发生的趣事，或用上方画笔在旁边涂鸦贴贴纸~' }
    ],
    cornell: [
      { type: 'text', x: 0.05, y: 0.04, fontSize: 19, bold: true, color: '#c89693', text: 'CORNELL NOTE · 康奈尔学习页' },
      { type: 'text', x: 0.05, y: 0.14, fontSize: 13, bold: true, color: '#c89693', bg: 'rgba(200,150,147,0.14)', text: '【线索/考点栏】\n• 关键词A\n• 关键词B\n（可用遮罩胶带盖住自测）' },
      { type: 'text', x: 0.38, y: 0.14, fontSize: 14, bold: false, color: '#e6dad6', text: '【主笔记区】\n在此整理详细推导、概念解释或剧情时间线...\n\n1. \n2. ' },
      { type: 'text', x: 0.05, y: 0.74, fontSize: 13, bold: false, color: '#e6dad6', bg: 'rgba(0,0,0,0.2)', text: '【底部总结 Summary】一句话概括本页核心收获：' }
    ]
  };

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
     真正的「酒馆楼层实景截图引擎」（SVG foreignObject + 计算样式内联克隆）
     保留酒馆当前卡片美化、气泡字体、荧光笔、柳叶笔迹与遮罩，绝不裸露未渲染标签！
     支持切换「含头像与楼层顶栏」或「仅正文手账区」
     ========================================================= */
  function inlineComputedStyles(srcNode, cloneNode) {
    if (!srcNode || !cloneNode || srcNode.nodeType !== 1) return;
    var cs = window.getComputedStyle(srcNode);
    var props = [
      'display', 'position', 'box-sizing', 'width', 'min-height', 'margin', 'padding',
      'color', 'background-color', 'background-image', 'background-size', 'background-position',
      'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius',
      'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
      'text-align', 'text-decoration', 'white-space', 'word-break', 'overflow-wrap',
      'flex-direction', 'align-items', 'justify-content', 'gap', 'opacity', 'box-shadow'
    ];
    var cssText = '';
    for (var i = 0; i < props.length; i++) {
      var p = props[i];
      var val = cs.getPropertyValue(p);
      if (val) cssText += p + ':' + val + ';';
    }
    cloneNode.style.cssText += ';' + cssText;

    /* 将原 Canvas 像素转为高清静态 <img>，保证 foreignObject 内 100% 显示笔迹 */
    if (srcNode.tagName === 'CANVAS') {
      try {
        var img = document.createElement('img');
        img.src = srcNode.toDataURL('image/png');
        img.style.cssText = cloneNode.style.cssText + ';width:' + srcNode.clientWidth + 'px;height:' + srcNode.clientHeight + 'px;';
        if (cloneNode.parentNode) cloneNode.parentNode.replaceChild(img, cloneNode);
        return;
      } catch (e) {}
    }

    var srcChildren = srcNode.children;
    var clnChildren = cloneNode.children;
    var limit = Math.min(srcChildren.length, clnChildren.length, 320);
    for (var c = 0; c < limit; c++) {
      inlineComputedStyles(srcChildren[c], clnChildren[c]);
    }
  }

  async function imgToDataUrlSafe(imgEl) {
    if (!imgEl || !imgEl.src || imgEl.src.indexOf('data:') === 0) return;
    try {
      var res = await fetch(imgEl.src);
      var blob = await res.blob();
      var dUrl = await new Promise(function (resolve) {
        var r = new FileReader();
        r.onload = function () { resolve(String(r.result)); };
        r.onerror = function () { resolve(''); };
        r.readAsDataURL(blob);
      });
      if (dUrl) imgEl.src = dUrl;
    } catch (e) {
      imgEl.removeAttribute('src');
    }
  }

  async function captureDomElementToPng(targetEl, bgColor) {
    var rect = targetEl.getBoundingClientRect();
    var w = Math.max(260, Math.round(rect.width));
    var h = Math.min(5600, Math.max(100, Math.round(rect.height)));

    var cloned = targetEl.cloneNode(true);
    inlineComputedStyles(targetEl, cloned);
    cloned.style.margin = '0';
    cloned.style.width = w + 'px';
    cloned.style.maxHeight = 'none';

    /* 移除酒馆楼层右上角编辑小齿轮按钮，保持截图干净 */
    Array.prototype.forEach.call(cloned.querySelectorAll('.mes_buttons, .extraMesButtons, script'), function (el) {
      el.remove();
    });

    var imgs = cloned.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      await imgToDataUrlSafe(imgs[i]);
    }

    cloned.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    var xhtml = new XMLSerializer().serializeToString(cloned);

    var svgStr =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
        '<foreignObject width="100%" height="100%">' + xhtml + '</foreignObject>' +
      '</svg>';

    var svgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);

    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () {
        try {
          var scale = Math.min(2, Math.max(1.2, 4200 / Math.max(w, h)));
          var out = document.createElement('canvas');
          out.width = Math.round(w * scale);
          out.height = Math.round(h * scale);
          var ctx = out.getContext('2d');
          ctx.fillStyle = bgColor || '#1c1817';
          ctx.fillRect(0, 0, out.width, out.height);
          ctx.scale(scale, scale);
          ctx.drawImage(image, 0, 0);
          resolve(out.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      };
      image.onerror = reject;
      image.src = svgUrl;
    });
  }

  /* 导出酒馆真实楼层截图（带现场「含头像顶栏 / 仅正文区」实时切换键！） */
  async function exportLiveDomFloor(mes, overrideFullMes) {
    if (!mes) return;
    var useFull = typeof overrideFullMes === 'boolean' ? overrideFullMes : !!IOT.settings.captureFullMes;
    var target = useFull ? mes : (mes.querySelector('.mes_text') || mes);
    var chatBg = window.getComputedStyle(mes).backgroundColor;
    if (!chatBg || chatBg === 'rgba(0, 0, 0, 0)' || chatBg === 'transparent') {
      chatBg = '#1c1817';
    }

    IOT.toast('正在生成楼层实景手账图...');
    try {
      var dataUrl = await captureDomElementToPng(target, chatBg);
      var mid = mes.getAttribute('mesid') || '0';
      showImageExportModal(dataUrl, IOT.getCharName() + '_#' + mid + '楼手账', function (nextFull) {
        IOT.settings.captureFullMes = nextFull;
        IOT.saveSettings();
        exportLiveDomFloor(mes, nextFull);
      }, useFull);
    } catch (e) {
      console.warn('[InkOfTime] live capture fallback:', e);
      var mid2 = mes.getAttribute('mesid') || '0';
      var textEl = mes.querySelector('.mes_text');
      var fData = IOT.brush ? IOT.brush.getFloorData(mid2) : { strokes: [], masks: [] };
      exportFallbackCanvas({
        title: IOT.getCharName() + ' · #' + mid2 + '楼手账',
        text: textEl ? textEl.innerText : '',
        strokes: fData.strokes,
        masks: fData.masks
      });
    }
  }

  /* =========================================================
     1. 1:1 锁宽等比定格作品阅览室
     关键修复：① 顶栏按钮不打架不重叠；② 锁死收藏瞬间的原楼层宽度 origWidth 并等比缩放，
     彻底解决圆圈变椭圆、荧光笔与文字跑偏错位！③ 从 IndexedDB 读取完整 HTML，小剧场可点开！
     ========================================================= */
  async function openViewer(clipId) {
    var vault = IOT.loadVault();
    var item = vault.find(function (c) { return c.id === clipId; });
    if (!item) return;

    if (item.type === 'free-note' && Array.isArray(item.items)) {
      openStudio(item.id);
      return;
    }

    var fullHtml = (await IOT.db.get('html_' + item.id)) || item.htmlSnapshot || '';
    var sub = ensureSubModal();
    var displayTitle = item.title || ((item.charName || '手札') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-viewer-box">' +
        '<div class="iot-ws-header">' +
          '<input type="text" class="iot-input" id="iot-view-title" style="font-weight:700;flex:1;min-width:80px;padding:6px 10px;" value="' + escapeHtml(displayTitle) + '" placeholder="输入作品名称..."/>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-title-btn">改名</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-view-exp-btn">' + IOT.svg('image', 13) + '<span>存图</span></button>' +
            '<button type="button" class="iot-icon-circle" id="iot-view-fs-btn" title="全屏">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-icon-circle" id="iot-view-close" title="关闭">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        '<div class="iot-ws-body" id="iot-viewer-scroll" style="padding:14px;overflow-x:hidden;">' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);margin-bottom:10px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;">' +
            '<span>角色：' + escapeHtml(item.charName || '手札') + (item.mesId ? ' · #' + escapeHtml(item.mesId) + '楼实景定格' : '') + '</span>' +
            '<span>可点开底部折叠小剧场 · 点击遮罩可透字自测</span>' +
          '</div>' +

          '<div id="iot-scale-outer" style="width:100%;overflow:hidden;">' +
            '<div id="iot-frozen-frame" style="position:relative;transform-origin:top left;background:var(--iot-card);border:1px solid var(--iot-border-strong);border-radius:14px;padding:16px;">' +
              (item.speaker ? (
                '<div id="iot-frozen-head" style="display:flex;align-items:center;gap:10px;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--iot-border);">' +
                  (item.avatar ? '<img src="' + escapeHtml(item.avatar) + '" style="width:36px;height:36px;border-radius:50%;object-fit:cover;"/>' : '') +
                  '<div><div style="font-weight:700;font-size:14px;color:var(--iot-accent);">' + escapeHtml(item.speaker) + '</div>' +
                  '<div style="font-size:11px;color:var(--iot-text-sub);">#' + escapeHtml(item.mesId || '0') + ' 楼定格归档</div></div>' +
                '</div>'
              ) : '') +
              '<div id="iot-frozen-body" style="position:relative;">' +
                '<div id="iot-frozen-content" class="mes_text" style="position:relative;z-index:2;line-height:1.75;word-break:break-word;"></div>' +
                '<canvas id="iot-frozen-canvas" class="iot-canvas" style="z-index:5;"></canvas>' +
                '<div id="iot-frozen-masks" class="iot-mask-layer" style="z-index:6;"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    var contentEl = document.getElementById('iot-frozen-content');
    if (fullHtml) {
      contentEl.innerHTML = fullHtml;
    } else {
      contentEl.style.whiteSpace = 'pre-wrap';
      contentEl.textContent = item.text || '';
    }

    function layoutAndPaintFrozen() {
      var outer = document.getElementById('iot-scale-outer');
      var frame = document.getElementById('iot-frozen-frame');
      var fBody = document.getElementById('iot-frozen-body');
      var c = document.getElementById('iot-frozen-canvas');
      var mLayer = document.getElementById('iot-frozen-masks');
      if (!outer || !frame || !fBody || !c || !mLayer) return;

      /* 锁死原楼层宽度排版，再等比缩放到当前弹窗宽度，确保每一笔涂鸦严丝合缝对准原字！ */
      var baseW = (item.origWidth && item.origWidth > 180) ? (item.origWidth + 34) : outer.clientWidth;
      var availW = outer.clientWidth;
      var scale = availW / Math.max(1, baseW);

      frame.style.width = baseW + 'px';
      frame.style.transform = 'scale(' + scale.toFixed(4) + ')';

      var bodyW = Math.max(20, contentEl.clientWidth);
      var bodyH = Math.max(20, contentEl.clientHeight);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (bodyH * dpr > 3840) dpr = 3840 / bodyH;

      c.width = Math.round(bodyW * dpr);
      c.height = Math.round(bodyH * dpr);
      c.style.width = bodyW + 'px';
      c.style.height = bodyH + 'px';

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
          strip.className = (IOT.brush ? IOT.brush.maskClassFor(m.style) : 'iot-mask-strip') + (m.revealed ? ' iot-revealed' : '');
          strip.style.left = (m.x * 100).toFixed(2) + '%';
          strip.style.top = (m.y * 100).toFixed(2) + '%';
          strip.style.width = (m.w * 100).toFixed(2) + '%';
          strip.style.height = (m.h * 100).toFixed(2) + '%';
          if (m.color && m.style === 'solid') strip.style.backgroundColor = m.color;
          strip.addEventListener('click', function () {
            strip.classList.toggle('iot-revealed');
          });
          mLayer.appendChild(strip);
        });
      }

      outer.style.height = Math.ceil(frame.offsetHeight * scale + 8) + 'px';
    }

    setTimeout(layoutAndPaintFrozen, 60);
    contentEl.addEventListener('toggle', function () {
      setTimeout(layoutAndPaintFrozen, 40);
    }, true);

    document.getElementById('iot-save-title-btn').addEventListener('click', function () {
      var newTitle = document.getElementById('iot-view-title').value.trim();
      if (!newTitle) { IOT.toast('名称不能为空'); return; }
      var list = IOT.loadVault();
      var target = list.find(function (x) { return x.id === clipId; });
      if (target) {
        target.title = newTitle;
        IOT.saveVault(list);
        if (IOT.vault) IOT.vault.refresh();
        IOT.toast('已保存名称：《' + newTitle + '》');
      }
    });

    document.getElementById('iot-view-exp-btn').addEventListener('click', async function () {
      var frame = document.getElementById('iot-frozen-frame');
      var head = document.getElementById('iot-frozen-head');
      var oldTr = frame.style.transform;
      frame.style.transform = 'none';
      if (head) head.style.display = IOT.settings.captureFullMes ? 'flex' : 'none';
      try {
        var png = await captureDomElementToPng(frame, getComputedStyle(frame).backgroundColor || '#2e2725');
        frame.style.transform = oldTr;
        if (head) head.style.display = 'flex';
        showImageExportModal(png, document.getElementById('iot-view-title').value || '时光定格');
      } catch (err) {
        frame.style.transform = oldTr;
        if (head) head.style.display = 'flex';
        exportFallbackCanvas(item);
      }
    });

    document.getElementById('iot-view-fs-btn').addEventListener('click', function () {
      document.getElementById('iot-viewer-box').classList.toggle('iot-fs');
      setTimeout(layoutAndPaintFrozen, 80);
    });

    document.getElementById('iot-view-close').addEventListener('click', closeSubModal);
  }

  /* =========================================================
     2. 自由排版手账 & 学习笔记画布台
     支持：任意添加/拖拽文本框、字号颜色底色切换、3套杂志感笔记模板、
     导入手机相册免抠贴纸 & 自定义背景大图、叠加柳叶笔/荧光笔/四式遮罩
     ========================================================= */
  async function openStudio(editClipId) {
    var vault = IOT.loadVault();
    var existing = editClipId ? vault.find(function (c) { return c.id === editClipId; }) : null;
    var savedBg = existing ? (await IOT.db.get('bg_' + existing.id) || '') : '';

    var initItems = [];
    if (existing && Array.isArray(existing.items) && existing.items.length) {
      initItems = JSON.parse(JSON.stringify(existing.items));
    } else if (existing && existing.text) {
      initItems = [{ id: 'it_1', type: 'text', x: 0.06, y: 0.06, fontSize: 15, bold: false, color: '#e6dad6', text: existing.text }];
    } else {
      initItems = JSON.parse(JSON.stringify(TEMPLATES.academic)).map(function (t, i) {
        return Object.assign({ id: 'it_init_' + i }, t);
      });
    }

    var state = {
      id: existing ? existing.id : ('note_' + Date.now()),
      title: existing ? (existing.title || '') : '',
      paper: existing ? (existing.paper || 'grid') : 'grid',
      bgData: savedBg,
      items: initItems,
      activeItemId: null,
      strokes: existing && Array.isArray(existing.strokes) ? JSON.parse(JSON.stringify(existing.strokes)) : [],
      masks: existing && Array.isArray(existing.masks) ? JSON.parse(JSON.stringify(existing.masks)) : [],
      mode: 'layout', // layout(排版拖文本框/贴纸) | pen | highlighter | tape | eraser
      color: (IOT.brush && IOT.brush.getPenColor()) || '#c89693',
      fontSize: 15,
      undo: []
    };

    var sub = ensureSubModal();
    var swatchColors = ['#c89693', '#ff859d', '#db5e3e', '#ffd166', '#7bdff2', '#a84656', '#f5eef0', '#2e2523'];

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-studio-box">' +
        '<div class="iot-ws-header">' +
          '<input type="text" class="iot-input" id="iot-st-title" style="font-weight:700;flex:1;min-width:90px;padding:6px 10px;" placeholder="给这页手账或笔记取个标题..." value="' + escapeHtml(state.title) + '"/>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-st-save">保存入馆</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-st-exp">导图</button>' +
            '<button type="button" class="iot-icon-circle" id="iot-st-fs">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-icon-circle" id="iot-st-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        /* 工具坞第一排：排版与绘画模式切换 + 颜色高亮光圈 */
        '<div style="padding:7px 12px;background:var(--iot-panel);border-bottom:1px solid var(--iot-border);display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
          '<button type="button" class="iot-pill-btn iot-primary" data-st-tool="layout">' + IOT.svg('cursor', 13) + '<span>排版/改字</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="pen">' + IOT.svg('pen', 13) + '<span>柳叶笔</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="highlighter">' + IOT.svg('highlighter', 13) + '<span>荧光笔</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="tape">' + IOT.svg('tape', 13) + '<span>实心遮罩</span></button>' +
          '<button type="button" class="iot-pill-btn" data-st-tool="eraser">' + IOT.svg('eraser', 13) + '<span>橡皮</span></button>' +
          '<button type="button" class="iot-pill-btn" id="iot-st-undo" title="撤回笔画">' + IOT.svg('undo', 13) + '</button>' +
          '<div style="display:flex;align-items:center;gap:6px;margin-left:4px;" id="iot-st-colors">' +
            swatchColors.map(function (c) {
              var on = c.toLowerCase() === state.color.toLowerCase() ? ' iot-col-active' : '';
              return '<button type="button" class="iot-col-swatch' + on + '" data-st-col="' + c + '" style="background:' + c + ';"></button>';
            }).join('') +
          '</div>' +
        '</div>' +

        /* 工具坞第二排：加自由文本框、加贴纸、导背景图、一键套杂志版式、换底纸 */
        '<div style="padding:6px 12px;background:var(--iot-panel);border-bottom:1px solid var(--iot-border);display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
          '<button type="button" class="iot-pill-btn" id="iot-add-textbox">' + IOT.svg('type', 13) + '<span>+文本框</span></button>' +
          '<button type="button" class="iot-pill-btn" id="iot-add-sticker">' + IOT.svg('sticker', 13) + '<span>+导入贴纸</span></button>' +
          '<button type="button" class="iot-pill-btn" id="iot-add-bg">' + IOT.svg('image', 13) + '<span>背景图</span></button>' +
          '<select id="iot-st-tpl" class="iot-input" style="padding:4px 7px;font-size:11.5px;">' +
            '<option value="">套用版式模板...</option>' +
            '<option value="academic">版式：复古学术读书札记</option>' +
            '<option value="planner">版式：极简 Daily Planner</option>' +
            '<option value="cornell">版式：康奈尔考点笔记</option>' +
            '<option value="blank">清空为纯白自由画布</option>' +
          '</select>' +
          '<select id="iot-st-paper" class="iot-input" style="padding:4px 7px;font-size:11.5px;">' +
            PAPERS.map(function (p) {
              return '<option value="' + p.id + '"' + (p.id === state.paper ? ' selected' : '') + '>底纹：' + p.name + '</option>';
            }).join('') +
          '</select>' +
          '<input type="file" id="iot-file-sticker" accept="image/*" style="display:none;"/>' +
          '<input type="file" id="iot-file-bg" accept="image/*" style="display:none;"/>' +
        '</div>' +

        '<div class="iot-ws-body" style="padding:12px;">' +
          '<div id="iot-st-stage" class="iot-paper-stage ' + (PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[0]).cls + '">' +
            '<div id="iot-st-items-layer" style="position:absolute;inset:0;z-index:4;"></div>' +
            '<canvas id="iot-st-canvas" class="iot-canvas" style="z-index:6;"></canvas>' +
            '<div id="iot-st-masks" class="iot-mask-layer" style="z-index:7;"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    var stage = document.getElementById('iot-st-stage');
    var itemsLayer = document.getElementById('iot-st-items-layer');
    var canvas = document.getElementById('iot-st-canvas');
    var maskLayer = document.getElementById('iot-st-masks');

    function applyBgStyle() {
      if (state.bgData) {
        stage.style.backgroundImage = 'url("' + state.bgData.replace(/"/g, '') + '")';
        stage.style.backgroundSize = 'cover';
      } else {
        stage.style.backgroundImage = '';
        stage.style.backgroundSize = '';
      }
    }
    applyBgStyle();

    function renderFreeItems() {
      itemsLayer.innerHTML = '';
      state.items.forEach(function (it) {
        var box = document.createElement('div');
        box.className = 'iot-free-item' + (state.activeItemId === it.id && state.mode === 'layout' ? ' iot-item-active' : '');
        box.style.left = (it.x * 100).toFixed(2) + '%';
        box.style.top = (it.y * 100).toFixed(2) + '%';

        var handle = document.createElement('div');
        handle.className = 'iot-free-handle';
        handle.innerHTML = '<span>✥ 拖动</span>' +
          (it.type === 'text' ? '<span data-it-big="1" style="cursor:pointer;">A+</span><span data-it-sm="1" style="cursor:pointer;">A-</span>' :
            '<span data-it-big="1" style="cursor:pointer;">放大</span><span data-it-sm="1" style="cursor:pointer;">缩小</span>') +
          '<span data-it-del="1" style="cursor:pointer;">✕</span>';
        box.appendChild(handle);

        if (it.type === 'sticker') {
          box.classList.add('iot-free-sticker');
          var wPx = it.wPx || 96;
          box.style.width = wPx + 'px';
          box.style.height = wPx + 'px';
          var img = document.createElement('img');
          img.src = it.src;
          box.appendChild(img);
        } else {
          var txt = document.createElement('div');
          txt.className = 'iot-free-text';
          txt.contentEditable = state.mode === 'layout' ? 'true' : 'false';
          txt.style.fontSize = (it.fontSize || 15) + 'px';
          txt.style.fontWeight = it.bold ? '700' : '400';
          txt.style.color = it.color || 'var(--iot-text)';
          if (it.bg) txt.style.background = it.bg;
          txt.textContent = it.text || '';
          txt.addEventListener('input', function () {
            it.text = txt.innerText;
          });
          txt.addEventListener('focus', function () {
            state.activeItemId = it.id;
            Array.prototype.forEach.call(itemsLayer.querySelectorAll('.iot-free-item'), function (el) {
              el.classList.toggle('iot-item-active', el === box);
            });
          });
          box.appendChild(txt);
        }

        /* 选中与拖拽定位（贴纸整块可拖，文本框按住顶部手柄或边框拖动） */
        box.addEventListener('pointerdown', function (ev) {
          if (state.mode !== 'layout') return;
          if (ev.target.getAttribute('data-it-del')) {
            ev.stopPropagation();
            state.items = state.items.filter(function (x) { return x.id !== it.id; });
            renderFreeItems();
            return;
          }
          if (ev.target.getAttribute('data-it-big')) {
            ev.stopPropagation();
            if (it.type === 'sticker') it.wPx = Math.min(280, (it.wPx || 96) + 20);
            else it.fontSize = Math.min(34, (it.fontSize || 15) + 2);
            renderFreeItems();
            return;
          }
          if (ev.target.getAttribute('data-it-sm')) {
            ev.stopPropagation();
            if (it.type === 'sticker') it.wPx = Math.max(40, (it.wPx || 96) - 20);
            else it.fontSize = Math.max(11, (it.fontSize || 15) - 2);
            renderFreeItems();
            return;
          }

          state.activeItemId = it.id;
          Array.prototype.forEach.call(itemsLayer.querySelectorAll('.iot-free-item'), function (el) {
            el.classList.toggle('iot-item-active', el === box);
          });

          var isHandle = !!ev.target.closest('.iot-free-handle') || it.type === 'sticker';
          if (!isHandle) return;

          ev.preventDefault();
          ev.stopPropagation();
          var sRect = stage.getBoundingClientRect();
          var startX = ev.clientX, startY = ev.clientY;
          var origX = it.x, origY = it.y;
          var pid = ev.pointerId;
          try { box.setPointerCapture(pid); } catch (err) {}

          function onMove(me) {
            if (me.pointerId !== pid) return;
            it.x = IOT.clamp(origX + (me.clientX - startX) / sRect.width, 0, 0.88);
            it.y = IOT.clamp(origY + (me.clientY - startY) / sRect.height, 0, 0.92);
            box.style.left = (it.x * 100).toFixed(2) + '%';
            box.style.top = (it.y * 100).toFixed(2) + '%';
          }
          function onUp(ue) {
            if (ue.pointerId !== pid) return;
            box.removeEventListener('pointermove', onMove);
            box.removeEventListener('pointerup', onUp);
          }
          box.addEventListener('pointermove', onMove);
          box.addEventListener('pointerup', onUp);
        });

        itemsLayer.appendChild(box);
      });
    }

    function repaintStudioCanvas() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(20, stage.clientWidth);
      var h = Math.max(20, stage.clientHeight);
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
        strip.className = (IOT.brush ? IOT.brush.maskClassFor(m.style || 'mosaic') : 'iot-mask-strip') + (m.revealed ? ' iot-revealed' : '');
        strip.style.left = (m.x * 100).toFixed(2) + '%';
        strip.style.top = (m.y * 100).toFixed(2) + '%';
        strip.style.width = (m.w * 100).toFixed(2) + '%';
        strip.style.height = (m.h * 100).toFixed(2) + '%';
        strip.addEventListener('click', function () {
          if (state.mode === 'layout') {
            m.revealed = !m.revealed;
            strip.classList.toggle('iot-revealed', m.revealed);
          } else if (state.mode === 'eraser') {
            state.masks = state.masks.filter(function (x) { return x.id !== m.id; });
            repaintStudioCanvas();
          }
        });
        maskLayer.appendChild(strip);
      });
    }

    renderFreeItems();
    setTimeout(repaintStudioCanvas, 50);

    stage.addEventListener('pointerdown', function (e) {
      if (e.target === stage || e.target === itemsLayer) {
        state.activeItemId = null;
        Array.prototype.forEach.call(itemsLayer.querySelectorAll('.iot-free-item'), function (el) {
          el.classList.remove('iot-item-active');
        });
      }
    });

    /* 画布绘画监听（同样支持柳叶出锋与离屏零漏墨） */
    var stGesture = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (state.mode === 'layout') return;
      e.preventDefault();
      var rect = canvas.getBoundingClientRect();
      var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);

      state.undo.push({
        strokes: JSON.parse(JSON.stringify(state.strokes)),
        masks: JSON.parse(JSON.stringify(state.masks))
      });
      if (state.undo.length > 15) state.undo.shift();

      var rawPx = state.mode === 'highlighter' ? 18 : (state.mode === 'eraser' ? 18 : 4);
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
          brushStyle: 'leaf',
          color: state.color,
          normSize: Number((rawPx / Math.max(200, stage.clientWidth)).toFixed(5)),
          opacity: state.mode === 'highlighter' ? 0.34 : 1,
          points: [{ x: nx, y: ny, w: 0.85 }]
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
      if (state.mode === 'tape') return;

      var cx = nx * canvas.width, cy = ny * canvas.height;
      var sx = stGesture.lastX + (cx - stGesture.lastX) * 0.58;
      var sy = stGesture.lastY + (cy - stGesture.lastY) * 0.58;
      var dist = Math.hypot(sx - stGesture.lastX, sy - stGesture.lastY);
      if (dist < 0.7) return;
      var now = performance.now();
      var spd = dist / Math.max(4, now - stGesture.lastT);
      var w = stGesture.lastW * 0.62 + IOT.clamp(1.2 - spd * 0.26, 0.4, 1.2) * 0.38;
      stGesture.lastX = sx; stGesture.lastY = sy; stGesture.lastT = now; stGesture.lastW = w;
      stGesture.stroke.points.push({
        x: Number((sx / canvas.width).toFixed(4)),
        y: Number((sy / canvas.height).toFixed(4)),
        w: Number(w.toFixed(3))
      });
      repaintStudioCanvas();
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
        state.masks.push({ id: 'sm_' + Date.now(), style: 'mosaic', x: x1, y: y1, w: w, h: h, revealed: false });
      } else {
        state.strokes.push(g.stroke);
      }
      repaintStudioCanvas();
    });

    sub.addEventListener('click', function (e) {
      var tBtn = e.target.closest('[data-st-tool]');
      if (tBtn) {
        state.mode = tBtn.getAttribute('data-st-tool');
        Array.prototype.forEach.call(sub.querySelectorAll('[data-st-tool]'), function (b) {
          b.classList.toggle('iot-primary', b === tBtn);
        });
        canvas.classList.toggle('iot-active', state.mode !== 'layout');
        renderFreeItems();
        return;
      }

      var cBtn = e.target.closest('[data-st-col]');
      if (cBtn) {
        state.color = cBtn.getAttribute('data-st-col');
        Array.prototype.forEach.call(sub.querySelectorAll('[data-st-col]'), function (b) {
          b.classList.toggle('iot-col-active', b === cBtn);
        });
        /* 若当前在排版模式且选中了一个文本框，同步修改该文本框字色！ */
        if (state.mode === 'layout' && state.activeItemId) {
          var targetIt = state.items.find(function (x) { return x.id === state.activeItemId; });
          if (targetIt && targetIt.type === 'text') {
            targetIt.color = state.color;
            renderFreeItems();
          }
        }
      }
    });

    document.getElementById('iot-add-textbox').addEventListener('click', function () {
      state.mode = 'layout';
      var id = 'it_' + Date.now();
      state.items.push({
        id: id,
        type: 'text',
        x: 0.12 + (state.items.length % 4) * 0.04,
        y: 0.16 + (state.items.length % 5) * 0.06,
        fontSize: 15,
        bold: false,
        color: state.color,
        text: '点击编辑文字（按住上方手柄可任意拖动位置）'
      });
      state.activeItemId = id;
      canvas.classList.remove('iot-active');
      renderFreeItems();
    });

    var fileSticker = document.getElementById('iot-file-sticker');
    document.getElementById('iot-add-sticker').addEventListener('click', function () {
      fileSticker.click();
    });
    fileSticker.addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var id = 'stk_' + Date.now();
        state.mode = 'layout';
        state.items.push({ id: id, type: 'sticker', x: 0.35, y: 0.3, wPx: 110, src: String(rd.result) });
        state.activeItemId = id;
        canvas.classList.remove('iot-active');
        renderFreeItems();
      };
      rd.readAsDataURL(f);
    });

    var fileBg = document.getElementById('iot-file-bg');
    document.getElementById('iot-add-bg').addEventListener('click', function () {
      fileBg.click();
    });
    fileBg.addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        state.bgData = String(rd.result);
        applyBgStyle();
        IOT.toast('自定义手账底图已铺设');
      };
      rd.readAsDataURL(f);
    });

    document.getElementById('iot-st-tpl').addEventListener('change', function (e) {
      var key = e.target.value;
      if (!key) return;
      if (key === 'blank') {
        state.items = [];
        state.bgData = '';
        applyBgStyle();
      } else if (TEMPLATES[key]) {
        state.items = JSON.parse(JSON.stringify(TEMPLATES[key])).map(function (t, idx) {
          return Object.assign({ id: 'tpl_' + Date.now() + '_' + idx }, t);
        });
      }
      e.target.value = '';
      renderFreeItems();
    });

    document.getElementById('iot-st-paper').addEventListener('change', function (e) {
      state.paper = e.target.value;
      state.bgData = '';
      applyBgStyle();
      var pObj = PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[0];
      stage.className = 'iot-paper-stage ' + pObj.cls;
    });

    document.getElementById('iot-st-undo').addEventListener('click', function () {
      if (!state.undo.length) { IOT.toast('没有可撤回的笔画'); return; }
      var prev = state.undo.pop();
      state.strokes = prev.strokes;
      state.masks = prev.masks;
      repaintStudioCanvas();
    });

    async function saveStudioNote() {
      var pObj = PAPERS.find(function (p) { return p.id === state.paper; }) || PAPERS[0];
      var ttl = document.getElementById('iot-st-title').value.trim() || ('自由手账 · ' + pObj.name);
      var summaryText = state.items
        .filter(function (x) { return x.type === 'text' && x.text; })
        .map(function (x) { return x.text; })
        .join('\n');

      if (state.bgData) await IOT.db.set('bg_' + state.id, state.bgData);
      else await IOT.db.del('bg_' + state.id);

      var obj = {
        id: state.id,
        title: ttl,
        type: 'free-note',
        charName: IOT.getCharName(),
        speaker: IOT.AUTHOR,
        chatId: IOT.getChatId() || '',
        mesId: '',
        paper: pObj.id,
        paperName: pObj.name,
        text: summaryText.slice(0, 3000),
        items: state.items,
        strokes: state.strokes,
        masks: state.masks,
        starred: existing ? !!existing.starred : false,
        tags: existing && existing.tags ? existing.tags : [pObj.name],
        createdAt: existing ? existing.createdAt : Date.now()
      };

      var list = IOT.loadVault();
      var idx = list.findIndex(function (x) { return x.id === obj.id; });
      if (idx >= 0) list[idx] = obj;
      else list.unshift(obj);
      IOT.saveVault(list);
      if (IOT.vault) IOT.vault.refresh();
      return obj;
    }

    document.getElementById('iot-st-save').addEventListener('click', async function () {
      var obj = await saveStudioNote();
      IOT.toast('《' + obj.title + '》已存入藏笺夹！');
      closeSubModal();
    });

    document.getElementById('iot-st-exp').addEventListener('click', async function () {
      state.activeItemId = null;
      renderFreeItems();
      try {
        var png = await captureDomElementToPng(stage, getComputedStyle(stage).backgroundColor || '#2e2725');
        showImageExportModal(png, document.getElementById('iot-st-title').value || '自由手账');
      } catch (err) {
        var obj = await saveStudioNote();
        exportFallbackCanvas(obj);
      }
    });

    document.getElementById('iot-st-fs').addEventListener('click', function () {
      document.getElementById('iot-studio-box').classList.toggle('iot-fs');
      setTimeout(repaintStudioCanvas, 70);
    });

    document.getElementById('iot-st-close').addEventListener('click', closeSubModal);
  }

  /* 兜底纯 Canvas 导出 + 实景导出预览弹窗（支持实时切换「含头像顶栏 / 仅正文区」） */
  function exportFallbackCanvas(item) {
    var out = document.createElement('canvas');
    out.width = 750;
    out.height = 1000;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#1c1817';
    ctx.fillRect(0, 0, 750, 1000);
    ctx.fillStyle = '#c89693';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(item.title || '时光之墨手账', 44, 64);
    ctx.fillStyle = '#e6dad6';
    ctx.font = '21px sans-serif';
    var lines = String(item.text || '').split(/\r?\n/);
    for (var i = 0; i < Math.min(lines.length, 24); i++) {
      ctx.fillText(lines[i].slice(0, 30), 44, 120 + i * 34);
    }
    showImageExportModal(out.toDataURL('image/png'), item.title || 'InkOfTime');
  }

  function showImageExportModal(dataUrl, title, onToggleScope, currentFullScope) {
    var sub = ensureSubModal();
    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:580px;height:auto;max-height:91vh;">' +
        '<div class="iot-ws-header">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">手账实景图已生成（长按图片存相册）</span>' +
          '<div class="iot-ws-actions">' +
            (typeof onToggleScope === 'function' ? (
              '<button type="button" class="iot-pill-btn" id="iot-toggle-scope-btn">' +
                (currentFullScope ? '切为：仅正文区' : '切为：含头像顶栏') +
              '</button>'
            ) : '') +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-dl-img-btn">' + IOT.svg('download', 13) + '<span>下载</span></button>' +
            '<button type="button" class="iot-icon-circle" id="iot-exp-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="text-align:center;padding:14px;">' +
          '<img src="' + dataUrl + '" alt="手账实景长图" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
        '</div>' +
      '</div>';
    sub.classList.add('iot-open');

    var scopeBtn = document.getElementById('iot-toggle-scope-btn');
    if (scopeBtn && typeof onToggleScope === 'function') {
      scopeBtn.addEventListener('click', function () {
        onToggleScope(!currentFullScope);
      });
    }

    document.getElementById('iot-dl-img-btn').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = String(title).replace(/[\\/:*?"<>|]/g, '_') + '.png';
      a.click();
      IOT.toast('已触发 PNG 下载');
    });
    document.getElementById('iot-exp-close').addEventListener('click', closeSubModal);
  }

  IOT.studio = {
    init: function () {},
    openViewer: openViewer,
    openStudio: openStudio,
    exportLiveDomFloor: exportLiveDomFloor,
    exportCardImage: exportFallbackCanvas
  };

})();
