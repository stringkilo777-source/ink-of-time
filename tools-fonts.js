(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  /* =========================================================
     1. 真·《画世界》增量笔尖印章预设（彻底解决哥特破洞/水彩黑边/枯笔百叶窗/蜡笔网格）
     stampKind:
       - 'round'   : 秀丽圆头尖锋钢笔
       - 'charcoal': 实心笔腹 + 随机旋转石膏砂砾边缘（图三「落」字质感）
       - 'flat'    : 35° 斜扁椭圆笔尖扫掠（拐急弯零破洞，天然横细竖粗）
       - 'water'   : 柔边径向羽化洇墨（无生硬外框线，自然毛笔水韵）
       - 'bristle' : 随运笔切线方向实时旋转的多股毛笔毫尖（顺势飞白分叉）
       - 'pastel'  : 每枚笔尖随机角度散射粉蜡颗粒（零规律纱窗格）
     ========================================================= */
  var BUILTIN_BRUSHES = [
    {
      id: 'charcoal',
      name: '碳笔 · 飞白',
      stampKind: 'charcoal',
      size: 6.5,
      opacity: 0.96,
      streamline: 0.45,
      taper: true,
      grainDepth: 0.72,
      spacing: 0.14,
      angle: 35
    },
    {
      id: 'fountain',
      name: '钢笔 · 秀丽',
      stampKind: 'round',
      size: 4.2,
      opacity: 1.0,
      streamline: 0.48,
      taper: true,
      grainDepth: 0,
      spacing: 0.11,
      angle: 0
    },
    {
      id: 'watercolor',
      name: '水彩 · 墨韵',
      stampKind: 'water',
      size: 9.5,
      opacity: 0.78,
      streamline: 0.52,
      taper: true,
      grainDepth: 0.45,
      spacing: 0.13,
      angle: 0
    },
    {
      id: 'calligraphy',
      name: '扁尖 · 哥特',
      stampKind: 'flat',
      size: 8.5,
      opacity: 0.98,
      streamline: 0.48,
      taper: false,
      grainDepth: 0.15,
      spacing: 0.08,
      angle: 35
    },
    {
      id: 'bristle',
      name: '毛刷 · 枯笔',
      stampKind: 'bristle',
      size: 10.0,
      opacity: 0.94,
      streamline: 0.44,
      taper: true,
      grainDepth: 0.76,
      spacing: 0.10,
      angle: 0
    },
    {
      id: 'crayon',
      name: '粉蜡 · 柔砂',
      stampKind: 'pastel',
      size: 10.5,
      opacity: 0.92,
      streamline: 0.36,
      taper: true,
      grainDepth: 0.82,
      spacing: 0.16,
      angle: 0
    }
  ];

  var STAMP_TYPES = [
    { id: 'charcoal', name: '炭砂毛边尖（写字飞白首选）' },
    { id: 'round',    name: '秀丽净边圆尖（日常小字勾线）' },
    { id: 'flat',     name: '斜裁扁平钢笔尖（横细竖粗哥特体）' },
    { id: 'water',    name: '柔润水墨毫尖（宣纸毛笔洇染）' },
    { id: 'bristle',  name: '多股顺势枯毫（随笔势分叉飞白）' },
    { id: 'pastel',   name: '散射粉蜡颗粒（柔和沙砾涂鸦）' }
  ];

  var customBrushes = [];

  function loadCustomBrushes() {
    try {
      var raw = localStorage.getItem('iot_custom_brushes_v2');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) customBrushes = arr;
      }
    } catch (e) { customBrushes = []; }
  }

  function saveCustomBrushes() {
    try {
      localStorage.setItem('iot_custom_brushes_v2', JSON.stringify(customBrushes));
    } catch (e) {}
  }

  function getAllBrushes() {
    return BUILTIN_BRUSHES.concat(customBrushes);
  }

  function getBrushById(id) {
    var all = getAllBrushes();
    return all.find(function (b) { return b.id === id; }) || BUILTIN_BRUSHES[0];
  }

  /* =========================================================
     2. 内置 20 款 Zeoseven 名家字库 + 自动抓取 result.css 提取真实 @font-face 注册名
     （避开三大字体雷区：①绝不手猜下划线；②独立 <style> 单引号 + !important 穿透全局；③锁 400 清瘦字重防安卓伪粗体糊边）
     ========================================================= */
  var BUILTIN_ZEO_FONTS = [
    { id: 'zeo_256',  code: '256',  name: '汇文明朝',       url: 'https://fontsapi.zeoseven.com/256/main/result.css',  mincho: true },
    { id: 'zeo_272',  code: '272',  name: '初夏明朝',       url: 'https://fontsapi.zeoseven.com/272/main/result.css',  mincho: true },
    { id: 'zeo_309',  code: '309',  name: '京华老宋',       url: 'https://fontsapi.zeoseven.com/309/main/result.css',  mincho: true },
    { id: 'zeo_22',   code: '22',   name: '霞鹜新致宋',     url: 'https://fontsapi.zeoseven.com/22/main/result.css',   mincho: true },
    { id: 'zeo_583',  code: '583',  name: '仲春仿宋',       url: 'https://fontsapi.zeoseven.com/583/main/result.css',  mincho: true },
    { id: 'zeo_292',  code: '292',  name: '霞鹜文楷',       url: 'https://fontsapi.zeoseven.com/292/main/result.css',  mincho: false },
    { id: 'zeo_2432', code: '2432', name: '馆阁楷',         url: 'https://fontsapi.zeoseven.com/2432/main/result.css', mincho: false },
    { id: 'zeo_2434', code: '2434', name: '馆阁楷C',        url: 'https://fontsapi.zeoseven.com/2434/main/result.css', mincho: false },
    { id: 'zeo_31',   code: '31',   name: '马善政毛笔楷书', url: 'https://fontsapi.zeoseven.com/31/main/result.css',   mincho: false },
    { id: 'zeo_802',  code: '802',  name: '写意手书',       url: 'https://fontsapi.zeoseven.com/802/main/result.css',  mincho: false },
    { id: 'zeo_249',  code: '249',  name: '龙藏手书',       url: 'https://fontsapi.zeoseven.com/249/main/result.css',  mincho: false },
    { id: 'zeo_72',   code: '72',   name: '志莽行书',       url: 'https://fontsapi.zeoseven.com/72/main/result.css',   mincho: false },
    { id: 'zeo_445',  code: '445',  name: '云峰静龙行书',   url: 'https://fontsapi.zeoseven.com/445/main/result.css',  mincho: false },
    { id: 'zeo_82',   code: '82',   name: '流江毛草',       url: 'https://fontsapi.zeoseven.com/82/main/result.css',   mincho: false },
    { id: 'zeo_446',  code: '446',  name: '云峰飞云体',     url: 'https://fontsapi.zeoseven.com/446/main/result.css',  mincho: false },
    { id: 'zeo_444',  code: '444',  name: '云峰寒蝉体',     url: 'https://fontsapi.zeoseven.com/444/main/result.css',  mincho: false },
    { id: 'zeo_970',  code: '970',  name: '玄宗体',         url: 'https://fontsapi.zeoseven.com/970/main/result.css',  mincho: false },
    { id: 'zeo_954',  code: '954',  name: '权衡度量体',     url: 'https://fontsapi.zeoseven.com/954/main/result.css',  mincho: false },
    { id: 'zeo_157',  code: '157',  name: '平方韶华体',     url: 'https://fontsapi.zeoseven.com/157/main/result.css',  mincho: false },
    { id: 'zeo_2102', code: '2102', name: '油茶馓子体',     url: 'https://fontsapi.zeoseven.com/2102/main/result.css', mincho: false }
  ];

  var userFonts = [];
  /* 记录从 result.css 动态探测到的真实官方注册 family 名：{ [fontId]: 'KingHwaOldSong' } */
  var resolvedFamilyMap = {};
  var loadingLinkMap = {};

  function loadUserFonts() {
    try {
      var raw = localStorage.getItem('iot_user_fonts_v2') || localStorage.getItem('iot_user_fonts_v1');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) userFonts = arr;
      }
    } catch (e) { userFonts = []; }

    try {
      var cachedMap = localStorage.getItem('iot_resolved_font_families_v1');
      if (cachedMap) resolvedFamilyMap = JSON.parse(cachedMap) || {};
    } catch (e) { resolvedFamilyMap = {}; }

    rebuildFontOverrideStyleTag();
    /* 首屏预热最常用的 5 款经典字库（fetchpriority=low 不阻塞酒馆启动） */
    ['zeo_256', 'zeo_292', 'zeo_309', 'zeo_802', 'zeo_72'].forEach(ensureFontLoaded);
  }

  function saveUserFonts() {
    try {
      localStorage.setItem('iot_user_fonts_v2', JSON.stringify(userFonts));
    } catch (e) {}
    rebuildFontOverrideStyleTag();
  }

  function saveResolvedMap() {
    try {
      localStorage.setItem('iot_resolved_font_families_v1', JSON.stringify(resolvedFamilyMap));
    } catch (e) {}
  }

  function getAllFonts() {
    var base = [{ id: 'inherit', name: '跟随酒馆默认', url: '', family: 'inherit', system: true }];
    return base.concat(BUILTIN_ZEO_FONTS).concat(userFonts);
  }

  function getFontObj(fontId) {
    var all = getAllFonts();
    return all.find(function (f) { return f.id === fontId; }) || all[0];
  }

  /* 穿透《毛球点心铺》等全局 * { font-family: ... !important } 压制的核心独立样式表（单引号零冲突！） */
  function rebuildFontOverrideStyleTag() {
    var sid = 'iot-font-penetration-style';
    var st = document.getElementById(sid);
    if (!st) {
      st = document.createElement('style');
      st.id = sid;
      document.head.appendChild(st);
    }

    var faces = [];
    var rules = [];

    getAllFonts().forEach(function (f) {
      if (!f || f.id === 'inherit') return;
      var safeId = String(f.id).replace(/[^a-zA-Z0-9_-]/g, '');
      var url = (f.url || '').trim();
      var isCssUrl = /\.css(\?.*)?$/i.test(url) || url.indexOf('fonts.googleapis.com') >= 0;

      var realFam = resolvedFamilyMap[f.id] || f.family || '';
      if (!isCssUrl && url) {
        realFam = realFam || ('IOTDirect_' + safeId);
        faces.push(
          "@font-face { font-family: '" + realFam.replace(/'/g, '') + "'; src: url('" + url.replace(/'/g, '') + "'); font-display: swap; }"
        );
      }

      if (realFam) {
        var cleanFam = realFam.replace(/['"]/g, '').trim();
        rules.push(
          "[data-iot-font='" + safeId + "'], [data-iot-font='" + safeId + "'] * { " +
            "font-family: '" + cleanFam + "', serif !important; " +
            "-webkit-font-smoothing: antialiased; " +
            "font-synthesis: none; " +
          "}"
        );
      }
    });

    st.textContent = faces.concat(rules).join('\n');
  }

  /* 按需挂载 <link> 并自动 fetch 解析 result.css 内部的真实 font-family 注册名 */
  async function ensureFontLoaded(fontId) {
    if (!fontId || fontId === 'inherit') return '';
    var f = getFontObj(fontId);
    if (!f || !f.url) return f ? (f.family || '') : '';

    var url = f.url.trim();
    var isCss = /\.css(\?.*)?$/i.test(url) || url.indexOf('fonts.googleapis.com') >= 0;

    if (isCss && !loadingLinkMap[url]) {
      loadingLinkMap[url] = true;
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.setAttribute('fetchpriority', 'low');
      document.head.appendChild(link);
    }

    if (isCss && !resolvedFamilyMap[f.id]) {
      try {
        var resp = await fetch(url);
        if (resp.ok) {
          var cssTxt = await resp.text();
          var m = cssTxt.match(/font-family\s*:\s*['"]?([^;'"}\n]+)['"]?/i);
          if (m && m[1]) {
            resolvedFamilyMap[f.id] = m[1].trim();
            saveResolvedMap();
            rebuildFontOverrideStyleTag();
          }
        }
      } catch (e) {}
    } else {
      rebuildFontOverrideStyleTag();
    }

    return resolvedFamilyMap[f.id] || f.family || 'inherit';
  }

  function getResolvedFamilyString(fontId) {
    if (!fontId || fontId === 'inherit') return 'inherit';
    ensureFontLoaded(fontId);
    var fam = resolvedFamilyMap[fontId];
    if (fam) return "'" + fam.replace(/['"]/g, '') + "', serif";
    var f = getFontObj(fontId);
    if (f && f.family) return "'" + f.family.replace(/['"]/g, '') + "', serif";
    return 'inherit';
  }

  function parseLazyFontInput(rawStr) {
    var s = String(rawStr || '').trim();
    /* 支持直接填纯数字 Zeoseven 字库号（如 175、156、273、21） */
    if (/^\d{1,6}$/.test(s)) {
      return {
        url: 'https://fontsapi.zeoseven.com/' + s + '/main/result.css',
        family: '',
        zeoCode: s
      };
    }
    var url = '';
    var family = '';
    var urlMatch = s.match(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/i) || s.match(/(https?:\/\/[^\s;'"]+)/i);
    if (urlMatch && urlMatch[1]) url = urlMatch[1].trim();
    var famMatch = s.match(/font-family\s*:\s*['"]?([^;'"}\n]+)['"]?/i);
    if (famMatch && famMatch[1]) {
      family = famMatch[1].split(',')[0].replace(/['"]/g, '').trim();
    }
    return { url: url, family: family };
  }

  /* =========================================================
     3. 《画世界》风格「工具库」界面（吸顶试写板 + 笔触波形卡片 + 三段胶囊参数 + 20款字库舱）
     ========================================================= */
  var activeToolSubTab = 'brushes'; // brushes | fonts
  var activeParamSeg = 'nib';       // nib | stroke | grain
  var lightPadBg = false;
  var labDraftBrush = null;

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildDemoWavePoints() {
    var pts = [];
    for (var i = 0; i <= 36; i++) {
      var t = i / 36;
      var x = 0.08 + t * 0.84;
      var y = 0.52 + Math.sin(t * Math.PI * 2) * 0.22;
      var wf = Math.sin(t * Math.PI);
      pts.push({ x: x, y: y, w: 0.22 + wf * 0.96 });
    }
    return pts;
  }

  function drawStrokePreviewWave(canvas, brushCfg, strokeColor) {
    if (!canvas || !IOT.brush || !IOT.brush.renderStrokeOnCtx) return;
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var w = Math.max(120, canvas.clientWidth || 200);
    var h = Math.max(32, canvas.clientHeight || 36);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    IOT.brush.renderStrokeOnCtx(ctx, canvas.width, canvas.height, {
      tool: 'pen',
      stampKind: brushCfg.stampKind || 'charcoal',
      color: strokeColor || '#f2e8e6',
      size: Math.min(canvas.height * 0.42, (brushCfg.size || 6) * dpr * 1.2),
      opacity: brushCfg.opacity,
      taper: brushCfg.taper !== false,
      angle: brushCfg.angle || 35,
      grainDepth: brushCfg.grainDepth,
      spacing: brushCfg.spacing,
      seed: 2026,
      points: buildDemoWavePoints()
    });
  }

  function bindInteractivePad(canvas, getBrushFn) {
    if (!canvas || !IOT.brush) return;
    var drawingSample = false;
    var pts = [];
    var lastX = 0, lastY = 0, lastT = 0, lastW = 1;
    var strokeSeed = 1024;

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      drawingSample = true;
      strokeSeed = Math.floor(Math.random() * 99999);
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
      if (canvas.width !== Math.round(rect.width * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }
      var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);
      lastX = nx * canvas.width;
      lastY = ny * canvas.height;
      lastT = performance.now();
      lastW = 0.92;
      pts = [{ x: nx, y: ny, w: 0.92 }];
      canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!drawingSample) return;
      e.preventDefault();
      var b = getBrushFn();
      var rect = canvas.getBoundingClientRect();
      var cx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1) * canvas.width;
      var cy = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1) * canvas.height;
      var rope = b.streamline || 0.44;
      var sx = lastX + (cx - lastX) * (1 - rope);
      var sy = lastY + (cy - lastY) * (1 - rope);
      var dist = Math.hypot(sx - lastX, sy - lastY);
      if (dist < 0.8) return;
      var now = performance.now();
      var spd = dist / Math.max(4, now - lastT);
      var w = lastW * 0.62 + IOT.clamp(1.25 - spd * 0.28, 0.30, 1.25) * 0.38;
      lastX = sx; lastY = sy; lastT = now; lastW = w;
      pts.push({ x: sx / canvas.width, y: sy / canvas.height, w: w });

      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var dpr = canvas.width / Math.max(1, rect.width);
      var sampleCol = lightPadBg ? '#261e1d' : ((IOT.brush.getPenColor && IOT.brush.getPenColor()) || '#f5eef0');

      IOT.brush.renderStrokeOnCtx(ctx, canvas.width, canvas.height, {
        tool: 'pen',
        stampKind: b.stampKind || 'charcoal',
        color: sampleCol,
        size: (b.size || 6) * dpr,
        opacity: b.opacity,
        taper: b.taper !== false,
        angle: b.angle || 35,
        grainDepth: b.grainDepth,
        spacing: b.spacing,
        seed: strokeSeed,
        points: pts
      });
    });

    canvas.addEventListener('pointerup', function () { drawingSample = false; });
    canvas.addEventListener('pointercancel', function () { drawingSample = false; });
  }

  function renderToolsTabInto(body) {
    var curActive = getBrushById(IOT.settings.activeBrushId);
    if (!labDraftBrush || labDraftBrush.id !== curActive.id) {
      labDraftBrush = JSON.parse(JSON.stringify(curActive));
    }

    var navHtml =
      '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
        '<button type="button" class="iot-pill-btn' + (activeToolSubTab === 'brushes' ? ' iot-primary' : '') + '" id="iot-tt-brushes">' +
          IOT.svg('pen', 13) + '<span>画世界笔刷工坊</span>' +
        '</button>' +
        '<button type="button" class="iot-pill-btn' + (activeToolSubTab === 'fonts' ? ' iot-primary' : '') + '" id="iot-tt-fonts">' +
          IOT.svg('type', 13) + '<span>20款名家字库舱 (' + (getAllFonts().length - 1) + ')</span>' +
        '</button>' +
      '</div>';

    if (activeToolSubTab === 'brushes') {
      var allB = getAllBrushes();

      var segContentHtml = '';
      if (activeParamSeg === 'nib') {
        segContentHtml =
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>笔尖引擎类型</span></div>' +
            '<select class="iot-select" id="iot-lab-kind" style="width:100%;">' +
              STAMP_TYPES.map(function (st) {
                return '<option value="' + st.id + '"' + (labDraftBrush.stampKind === st.id ? ' selected' : '') + '>' + st.name + '</option>';
              }).join('') +
            '</select>' +
          '</div>' +
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>默认笔尖尺寸</span><span id="iot-lv-sz">' + labDraftBrush.size + ' px</span></div>' +
            '<input type="range" class="iot-range" id="iot-lr-sz" min="1.5" max="28" step="0.5" value="' + labDraftBrush.size + '"/>' +
          '</div>' +
          (labDraftBrush.stampKind === 'flat' ? (
            '<div class="iot-field-row">' +
              '<div class="iot-field-label"><span>斜扁尖刀锋倾角</span><span id="iot-lv-ang">' + (labDraftBrush.angle || 35) + '°</span></div>' +
              '<input type="range" class="iot-range" id="iot-lr-ang" min="0" max="90" step="5" value="' + (labDraftBrush.angle || 35) + '"/>' +
            '</div>'
          ) : '') +
          '<label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-lc-taper" ' + (labDraftBrush.taper !== false ? 'checked' : '') + '/>' +
            '<span>启用首尾速度压感收尖（扁尖哥特建议关闭保留刀裁头）</span>' +
          '</label>';
      } else if (activeParamSeg === 'stroke') {
        var ropePct = Math.round((labDraftBrush.streamline || 0.44) * 100);
        var opPct = Math.round((labDraftBrush.opacity || 0.96) * 100);
        var spPct = Math.round((labDraftBrush.spacing || 0.12) * 100);
        segContentHtml =
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>流线防抖牵引（越高写字越稳）</span><span id="iot-lv-rope">' + ropePct + '%</span></div>' +
            '<input type="range" class="iot-range" id="iot-lr-rope" min="0" max="75" step="5" value="' + ropePct + '"/>' +
          '</div>' +
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>墨水不透明度（离屏整笔合成零漏墨）</span><span id="iot-lv-op">' + opPct + '%</span></div>' +
            '<input type="range" class="iot-range" id="iot-lr-op" min="15" max="100" step="2" value="' + opPct + '"/>' +
          '</div>' +
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>笔尖印章间距（越小越细腻）</span><span id="iot-lv-sp">' + spPct + '%</span></div>' +
            '<input type="range" class="iot-range" id="iot-lr-sp" min="6" max="35" step="1" value="' + spPct + '"/>' +
          '</div>';
      } else {
        var dpPct = Math.round((labDraftBrush.grainDepth || 0) * 100);
        segContentHtml =
          '<div class="iot-field-row">' +
            '<div class="iot-field-label"><span>纸墨颗粒/飞白深度（每枚笔尖随机旋转偏移）</span><span id="iot-lv-dp">' + dpPct + '%</span></div>' +
            '<input type="range" class="iot-range" id="iot-lr-dp" min="0" max="96" step="4" value="' + dpPct + '"/>' +
          '</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);line-height:1.55;">提示：炭砂、枯笔与粉蜡笔尖采用每步独立随机旋转或顺势切线旋转算法，横竖撇捺转折均自然带出飞白毛边，不会出现固定网格条纹。</div>';
      }

      body.innerHTML = navHtml +
        /* 吸顶固定实时试写台 */
        '<div class="iot-sticky-lab">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
            '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">试写台 · ' + escapeHtml(labDraftBrush.name) + '（直接在格上写字试笔）</span>' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-pill-btn" id="iot-pad-bg-toggle" style="padding:3px 8px;font-size:11px;">' + (lightPadBg ? '暗格底' : '宣纸底') + '</button>' +
              '<button type="button" class="iot-pill-btn" id="iot-pad-reset" style="padding:3px 8px;font-size:11px;">重置波形</button>' +
            '</div>' +
          '</div>' +
          '<canvas id="iot-brush-lab-pad" class="iot-checker-pad' + (lightPadBg ? ' iot-light-pad' : '') + '"></canvas>' +
        '</div>' +

        /* 仿画世界真实笔触波形卡片列表 */
        '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:14px;">' +
          allB.map(function (b) {
            var on = b.id === IOT.settings.activeBrushId;
            return '<div class="iot-brush-wave-card' + (on ? ' iot-selected' : '') + '" data-select-brush="' + escapeHtml(b.id) + '">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
                '<span style="font-weight:700;color:' + (on ? 'var(--iot-accent)' : 'var(--iot-text)') + ';">' + escapeHtml(b.name) + '</span>' +
                '<div style="display:flex;align-items:center;gap:5px;">' +
                  '<span style="font-size:11px;color:var(--iot-text-sub);">' + b.size + '</span>' +
                  (b.custom ? '<span data-del-brush="' + escapeHtml(b.id) + '" style="color:#e07a7a;padding:0 3px;">✕</span>' : '') +
                '</div>' +
              '</div>' +
              '<canvas class="iot-wave-canvas" data-wave-for="' + escapeHtml(b.id) + '"></canvas>' +
            '</div>';
          }).join('') +
        '</div>' +

        /* 三段胶囊参数精细调校舱 */
        '<div class="iot-clip-card">' +
          '<div class="iot-seg-tabs">' +
            '<button type="button" class="iot-seg-btn' + (activeParamSeg === 'nib' ? ' iot-active' : '') + '" data-pseg="nib">笔尖形态</button>' +
            '<button type="button" class="iot-seg-btn' + (activeParamSeg === 'stroke' ? ' iot-active' : '') + '" data-pseg="stroke">运笔防抖</button>' +
            '<button type="button" class="iot-seg-btn' + (activeParamSeg === 'grain' ? ' iot-active' : '') + '" data-pseg="grain">飞白肌理</button>' +
          '</div>' +
          segContentHtml +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--iot-border);">' +
            '<input type="text" class="iot-input" id="iot-new-brush-name" style="flex:1;min-width:135px;" placeholder="输入新笔刷名（如：簪花小楷）"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-custom-brush">+ 另存专属笔刷</button>' +
          '</div>' +
        '</div>';

      var pad = document.getElementById('iot-brush-lab-pad');
      var curTheme = IOT.THEMES.find(function (t) { return t.id === IOT.settings.theme; }) || IOT.THEMES[0];
      var isLightTheme = curTheme.id.indexOf('light') === 0;
      var waveCol = isLightTheme ? '#332625' : '#efe5e3';

      setTimeout(function () {
        drawStrokePreviewWave(pad, labDraftBrush, lightPadBg ? '#261e1d' : (curTheme.fg || '#c89693'));
        bindInteractivePad(pad, function () { return labDraftBrush; });
        var waveCanvases = body.querySelectorAll('[data-wave-for]');
        for (var i = 0; i < waveCanvases.length; i++) {
          var wc = waveCanvases[i];
          var bObj = getBrushById(wc.getAttribute('data-wave-for'));
          drawStrokePreviewWave(wc, bObj, bObj.id === IOT.settings.activeBrushId ? (curTheme.fg || '#c89693') : waveCol);
        }
      }, 30);

      var applyLive = function () {
        if (IOT.brush && IOT.brush.applyBrushConfig) IOT.brush.applyBrushConfig(labDraftBrush);
        drawStrokePreviewWave(pad, labDraftBrush, lightPadBg ? '#261e1d' : (curTheme.fg || '#c89693'));
        var curCardWave = body.querySelector('[data-wave-for="' + labDraftBrush.id + '"]');
        if (curCardWave) drawStrokePreviewWave(curCardWave, labDraftBrush, curTheme.fg || '#c89693');
      };

      document.getElementById('iot-pad-bg-toggle').addEventListener('click', function () {
        lightPadBg = !lightPadBg;
        renderToolsTabInto(body);
      });
      document.getElementById('iot-pad-reset').addEventListener('click', applyLive);

      var elKind = document.getElementById('iot-lab-kind');
      if (elKind) elKind.addEventListener('change', function (e) {
        labDraftBrush.stampKind = e.target.value;
        if (e.target.value === 'flat') labDraftBrush.taper = false;
        applyLive();
        renderToolsTabInto(body);
      });

      var elSz = document.getElementById('iot-lr-sz');
      if (elSz) elSz.addEventListener('input', function (e) {
        labDraftBrush.size = Number(e.target.value);
        document.getElementById('iot-lv-sz').textContent = labDraftBrush.size + ' px';
        applyLive();
      });

      var elAng = document.getElementById('iot-lr-ang');
      if (elAng) elAng.addEventListener('input', function (e) {
        labDraftBrush.angle = Number(e.target.value);
        document.getElementById('iot-lv-ang').textContent = labDraftBrush.angle + '°';
        applyLive();
      });

      var elTaper = document.getElementById('iot-lc-taper');
      if (elTaper) elTaper.addEventListener('change', function (e) {
        labDraftBrush.taper = !!e.target.checked;
        applyLive();
      });

      var elRope = document.getElementById('iot-lr-rope');
      if (elRope) elRope.addEventListener('input', function (e) {
        labDraftBrush.streamline = Number(e.target.value) / 100;
        document.getElementById('iot-lv-rope').textContent = e.target.value + '%';
        applyLive();
      });

      var elOp = document.getElementById('iot-lr-op');
      if (elOp) elOp.addEventListener('input', function (e) {
        labDraftBrush.opacity = Number(e.target.value) / 100;
        document.getElementById('iot-lv-op').textContent = e.target.value + '%';
        applyLive();
      });

      var elSp = document.getElementById('iot-lr-sp');
      if (elSp) elSp.addEventListener('input', function (e) {
        labDraftBrush.spacing = Number(e.target.value) / 100;
        document.getElementById('iot-lv-sp').textContent = e.target.value + '%';
        applyLive();
      });

      var elDp = document.getElementById('iot-lr-dp');
      if (elDp) elDp.addEventListener('input', function (e) {
        labDraftBrush.grainDepth = Number(e.target.value) / 100;
        document.getElementById('iot-lv-dp').textContent = e.target.value + '%';
        applyLive();
      });

      document.getElementById('iot-save-custom-brush').addEventListener('click', function () {
        var nm = document.getElementById('iot-new-brush-name').value.trim();
        if (!nm) { IOT.toast('请先输入新笔刷名字'); return; }
        var nb = JSON.parse(JSON.stringify(labDraftBrush));
        nb.id = 'cb_' + Date.now();
        nb.name = nm;
        nb.custom = true;
        customBrushes.push(nb);
        saveCustomBrushes();
        IOT.settings.activeBrushId = nb.id;
        IOT.saveSettings();
        labDraftBrush = JSON.parse(JSON.stringify(nb));
        if (IOT.brush && IOT.brush.applyBrushConfig) IOT.brush.applyBrushConfig(nb);
        renderToolsTabInto(body);
        IOT.toast('已保存专属笔刷：《' + nm + '》');
      });

    } else {
      /* 子标签 2：20款名家字库舱 + Zeoseven编号/毛球JSON一键导入 */
      var fonts = getAllFonts();
      /* 打开字库面板时后台预拉取全部字库真名以展示真实预览 */
      fonts.forEach(function (f) { if (f.id !== 'inherit') ensureFontLoaded(f.id); });

      body.innerHTML = navHtml +
        '<div class="iot-clip-card" style="margin-bottom:12px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">云端字库扩展（自动抓取 result.css 官方真名 · 零下划线错名）</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);line-height:1.55;">支持三种懒人方式：① 直接填 Zeoseven 纯数字编号（如 <code>175</code> 风雅宋、<code>156</code> 平方时光体、<code>273</code> 月星楷）；② 粘贴 <code>@import / .ttf / .woff2</code> 链接；③ 一键导入毛球点心铺等字体包 <code>.json</code>：</div>' +
          '<div style="display:flex;gap:6px;">' +
            '<input type="text" class="iot-input" id="iot-font-raw" style="flex:1;min-width:0;" placeholder="填数字编号（如 175）或粘贴 CSS / .woff2 链接..."/>' +
            '<button type="button" class="iot-pill-btn" id="iot-font-parse-btn">解析</button>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<input type="text" class="iot-input" id="iot-font-name" style="width:130px;" placeholder="显示简称（必填）"/>' +
            '<input type="text" class="iot-input" id="iot-font-url" style="flex:1;min-width:140px;" placeholder="result.css 或 .ttf / .woff2 链接"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-font-add-btn">+ 启用</button>' +
          '</div>' +
          '<div style="display:flex;gap:8px;padding-top:4px;">' +
            '<button type="button" class="iot-pill-btn" id="iot-font-json-btn">' + IOT.svg('upload', 13) + '<span>批量导入字体包 .json</span></button>' +
            '<input type="file" id="iot-font-json-file" accept=".json" style="display:none;"/>' +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-grid">' +
          fonts.filter(function (f) { return f.id !== 'inherit'; }).map(function (f) {
            var safeId = String(f.id).replace(/[^a-zA-Z0-9_-]/g, '');
            return '<div class="iot-clip-card" style="gap:6px;padding:11px 13px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<span class="iot-badge">' + escapeHtml(f.name) + '</span>' +
                (f.custom
                  ? '<button type="button" class="iot-pill-btn iot-danger" data-del-font="' + escapeHtml(f.id) + '" style="padding:2px 8px;font-size:11px;">移除</button>'
                  : '<span style="font-size:10.5px;color:var(--iot-text-sub);">内置名家</span>') +
              '</div>' +
              '<div data-iot-font="' + safeId + '" style="font-size:18px;font-weight:400;letter-spacing:0.5px;padding:6px 2px;color:var(--iot-text);">时光之墨 · 落笔生花</div>' +
            '</div>';
          }).join('') +
        '</div>';

      document.getElementById('iot-font-parse-btn').addEventListener('click', function () {
        var res = parseLazyFontInput(document.getElementById('iot-font-raw').value);
        if (res.url) document.getElementById('iot-font-url').value = res.url;
        if (res.zeoCode && !document.getElementById('iot-font-name').value) {
          document.getElementById('iot-font-name').value = '字库 #' + res.zeoCode;
        } else if (res.family && !document.getElementById('iot-font-name').value) {
          document.getElementById('iot-font-name').value = res.family;
        }
        IOT.toast(res.url ? '已解析字库地址！确认简称后点启用' : '未识别到有效编号或链接');
      });

      document.getElementById('iot-font-add-btn').addEventListener('click', async function () {
        var name = document.getElementById('iot-font-name').value.trim();
        var url = document.getElementById('iot-font-url').value.trim();
        if (!url) {
          var auto = parseLazyFontInput(document.getElementById('iot-font-raw').value);
          url = auto.url;
        }
        if (!name || !url) { IOT.toast('请填写显示简称与字库链接/编号'); return; }
        var nf = { id: 'uf_' + Date.now(), name: name, url: url, custom: true };
        userFonts.unshift(nf);
        saveUserFonts();
        await ensureFontLoaded(nf.id);
        renderToolsTabInto(body);
        IOT.toast('字库《' + name + '》已解析真名并启用！');
      });

      document.getElementById('iot-font-json-btn').addEventListener('click', function () {
        document.getElementById('iot-font-json-file').click();
      });

      document.getElementById('iot-font-json-file').addEventListener('change', function (ev) {
        var file = ev.target.files && ev.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var data = JSON.parse(String(reader.result || ''));
            var arr = Array.isArray(data) ? data : (Array.isArray(data.fonts) ? data.fonts : Object.values(data));
            var count = 0;
            arr.forEach(function (item, idx) {
              if (!item || typeof item !== 'object') return;
              var nm = item.name || item.title || item.label;
              var u = item.url || item.css || item.src || (item.id && /^\d+$/.test(String(item.id)) ? ('https://fontsapi.zeoseven.com/' + item.id + '/main/result.css') : '');
              if (nm && u) {
                userFonts.push({ id: 'uf_' + Date.now() + '_' + idx, name: String(nm), url: String(u), family: item.family || item.fontFamily || '', custom: true });
                count++;
              }
            });
            saveUserFonts();
            renderToolsTabInto(body);
            IOT.toast('成功批量导入 ' + count + ' 款字库！');
          } catch (e) {
            IOT.toast('字体包 JSON 解析失败');
          }
        };
        reader.readAsText(file);
      });
    }

    document.getElementById('iot-tt-brushes').addEventListener('click', function () {
      activeToolSubTab = 'brushes';
      renderToolsTabInto(body);
    });
    document.getElementById('iot-tt-fonts').addEventListener('click', function () {
      activeToolSubTab = 'fonts';
      renderToolsTabInto(body);
    });

    body.onclick = function (e) {
      var segBtn = e.target.closest('[data-pseg]');
      if (segBtn) {
        activeParamSeg = segBtn.getAttribute('data-pseg');
        renderToolsTabInto(body);
        return;
      }
      var delB = e.target.closest('[data-del-brush]');
      if (delB) {
        e.stopPropagation();
        var bid = delB.getAttribute('data-del-brush');
        customBrushes = customBrushes.filter(function (x) { return x.id !== bid; });
        saveCustomBrushes();
        if (IOT.settings.activeBrushId === bid) IOT.settings.activeBrushId = 'charcoal';
        labDraftBrush = JSON.parse(JSON.stringify(getBrushById(IOT.settings.activeBrushId)));
        renderToolsTabInto(body);
        return;
      }
      var selB = e.target.closest('[data-select-brush]');
      if (selB) {
        var id = selB.getAttribute('data-select-brush');
        IOT.settings.activeBrushId = id;
        IOT.saveSettings();
        labDraftBrush = JSON.parse(JSON.stringify(getBrushById(id)));
        if (IOT.brush && IOT.brush.applyBrushConfig) IOT.brush.applyBrushConfig(labDraftBrush);
        renderToolsTabInto(body);
        IOT.toast('已装备：' + labDraftBrush.name);
        return;
      }
      var delF = e.target.closest('[data-del-font]');
      if (delF) {
        var fid = delF.getAttribute('data-del-font');
        userFonts = userFonts.filter(function (x) { return x.id !== fid; });
        saveUserFonts();
        renderToolsTabInto(body);
        IOT.toast('已移除该字体');
      }
    };
  }

  IOT.tools = {
    init: function () {
      loadCustomBrushes();
      loadUserFonts();
    },
    getAllBrushes: getAllBrushes,
    getBrushById: getBrushById,
    getAllFonts: getAllFonts,
    getFontObj: getFontObj,
    ensureFontLoaded: ensureFontLoaded,
    getResolvedFamilyString: getResolvedFamilyString,
    renderToolsTabInto: renderToolsTabInto
  };

})();
