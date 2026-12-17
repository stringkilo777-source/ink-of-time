(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  /* =========================================================
     1. 《画世界》级 6 大写字笔刷预设 & 程序化无缝纸墨肌理掩膜生成器
     ========================================================= */
  var BUILTIN_BRUSHES = [
    {
      id: 'charcoal',
      name: '碳笔 · 飞白',
      desc: '实心笔腹 + 高对比石膏细砂咬边，写出宣纸炭笔毛边尖锋',
      nib: 'taper',
      size: 5.2,
      opacity: 0.96,
      streamline: 0.44,
      taper: true,
      grain: 'plaster',
      grainScale: 0.35,
      grainDepth: 0.72,
      wetEdge: false
    },
    {
      id: 'fountain',
      name: '钢笔 · 秀丽',
      desc: '净边圆润无颗粒 + 灵动顿笔出锋，适合精致小字眉批',
      nib: 'taper',
      size: 3.6,
      opacity: 1.0,
      streamline: 0.48,
      taper: true,
      grain: 'none',
      grainScale: 0.4,
      grainDepth: 0,
      wetEdge: false
    },
    {
      id: 'watercolor',
      name: '水彩 · 墨韵',
      desc: '柔润宣纸洇墨 + 微深水渍晕边，像毛笔一样写出浓淡墨意',
      nib: 'taper',
      size: 7.5,
      opacity: 0.82,
      streamline: 0.50,
      taper: true,
      grain: 'inkwash',
      grainScale: 0.55,
      grainDepth: 0.46,
      wetEdge: true
    },
    {
      id: 'calligraphy',
      name: '扁尖 · 哥特',
      desc: '35° 斜裁扁平钢笔尖，天然横细竖粗，中英文皆有印刷格调',
      nib: 'flat',
      angle: 35,
      size: 6.5,
      opacity: 0.96,
      streamline: 0.46,
      taper: true,
      grain: 'plaster',
      grainScale: 0.3,
      grainDepth: 0.25,
      wetEdge: false
    },
    {
      id: 'bristle',
      name: '毛刷 · 枯笔',
      desc: '平行枯木丝纹飞白，快速撇捺自带毛笔分叉呼吸感',
      nib: 'taper',
      size: 8.5,
      opacity: 0.92,
      streamline: 0.42,
      taper: true,
      grain: 'bark',
      grainScale: 0.45,
      grainDepth: 0.78,
      wetEdge: false
    },
    {
      id: 'crayon',
      name: '蜡笔 · 粗陶',
      desc: '重度麻布砂砾留白肌理，手账涂鸦圈重点超有温度',
      nib: 'taper',
      size: 9.0,
      opacity: 0.90,
      streamline: 0.35,
      taper: false,
      grain: 'linen',
      grainScale: 0.45,
      grainDepth: 0.84,
      wetEdge: false
    }
  ];

  var GRAINS = [
    { id: 'none',    name: '净边无纹理' },
    { id: 'plaster', name: '石膏细砂（写字毛边首选）' },
    { id: 'inkwash', name: '宣纸水墨（柔润洇纸）' },
    { id: 'bark',    name: '枯木丝纹（毛笔飞白）' },
    { id: 'linen',   name: '粗纹麻布（手账蜡笔）' },
    { id: 'stardust',name: '碎金星砂（高光点缀）' }
  ];

  var customBrushes = [];
  var grainTileCache = {};

  function prng(seed) {
    var s = (seed >>> 0) || 12345;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* 生成 96x96 高对比无缝 Alpha 擦除掩膜瓦片（通过 destination-out 咬出真实纸纹毛边） */
  function getGrainTile(grainId) {
    if (!grainId || grainId === 'none') return null;
    if (grainTileCache[grainId]) return grainTileCache[grainId];

    var size = 96;
    var c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    var ctx = c.getContext('2d');
    var img = ctx.createImageData(size, size);
    var d = img.data;
    var rnd = prng(grainId.charCodeAt(0) * 9973 + grainId.length * 313);

    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var idx = (y * size + x) * 4;
        var holeAlpha = 0;

        if (grainId === 'plaster') {
          /* 高对比石膏砂砾：模拟缩放20% + 对比度100的锐利细砂 */
          var n = rnd();
          var wave = Math.sin(x * 0.42) * Math.cos(y * 0.42) * 0.22;
          holeAlpha = (n + wave > 0.56) ? Math.min(255, Math.round((n - 0.35) * 380)) : 0;
        } else if (grainId === 'inkwash') {
          /* 宣纸纤维云雾纹理 */
          var fiber = (Math.sin(x * 0.13 + y * 0.08) + Math.cos(y * 0.16 - x * 0.09)) * 0.25 + 0.5;
          var fine = rnd() * 0.35;
          holeAlpha = (fiber + fine > 0.58) ? Math.round((fiber + fine - 0.52) * 260) : 0;
        } else if (grainId === 'bark') {
          /* 枯笔毛刷平行丝状飞白 */
          var streak = Math.sin((x + y * 0.35) * 1.15) * 0.5 + 0.5;
          var jitter = rnd() * 0.45;
          holeAlpha = (streak * 0.7 + jitter > 0.62) ? 235 : 0;
        } else if (grainId === 'linen') {
          /* 亚麻十字编织纹理 */
          var wx = Math.abs(Math.sin(x * 0.65));
          var wy = Math.abs(Math.sin(y * 0.65));
          var weave = (wx * wy);
          holeAlpha = (weave < 0.35 || rnd() > 0.72) ? Math.round(180 + rnd() * 75) : 0;
        } else if (grainId === 'stardust') {
          /* 星砂镂空 */
          holeAlpha = rnd() > 0.64 ? Math.round(160 + rnd() * 95) : 0;
        }

        d[idx] = 0;
        d[idx + 1] = 0;
        d[idx + 2] = 0;
        d[idx + 3] = holeAlpha;
      }
    }
    ctx.putImageData(img, 0, 0);
    grainTileCache[grainId] = c;
    return c;
  }

  function loadCustomBrushes() {
    try {
      var raw = localStorage.getItem('iot_custom_brushes_v1');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) customBrushes = arr;
      }
    } catch (e) { customBrushes = []; }
  }

  function saveCustomBrushes() {
    try {
      localStorage.setItem('iot_custom_brushes_v1', JSON.stringify(customBrushes));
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
     2. 云端字库懒人解析舱（支持 @import / .css / .ttf / .woff2 / .otf 直链）
     ========================================================= */
  var BUILTIN_FONTS = [
    { id: 'inherit', name: '跟随酒馆默认', family: 'inherit' },
    { id: 'song',    name: '古典屏显宋体', family: '"Songti SC", "Noto Serif SC", STSong, Georgia, serif' },
    { id: 'kai',     name: '温润书卷楷体', family: '"Kaiti SC", Kaiti, STKaiti, "AR PL UKai CN", serif' },
    { id: 'mono',    name: '打字机手札体', family: '"Courier New", Consolas, monospace' }
  ];

  var userFonts = [];

  function loadUserFonts() {
    try {
      var raw = localStorage.getItem('iot_user_fonts_v1');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) userFonts = arr;
      }
    } catch (e) { userFonts = []; }
    injectAllUserFonts();
  }

  function saveUserFonts() {
    try {
      localStorage.setItem('iot_user_fonts_v1', JSON.stringify(userFonts));
    } catch (e) {}
    injectAllUserFonts();
  }

  function injectAllUserFonts() {
    var styleId = 'iot-cloud-fonts-style';
    var st = document.getElementById(styleId);
    if (!st) {
      st = document.createElement('style');
      st.id = styleId;
      document.head.appendChild(st);
    }
    var rules = [];
    var imports = [];
    userFonts.forEach(function (f) {
      if (!f || !f.url || !f.family) return;
      var u = f.url.trim();
      if (/\.css(\?.*)?$/i.test(u) || u.indexOf('fonts.googleapis.com') >= 0) {
        imports.push("@import url('" + u.replace(/'/g, '') + "');");
      } else {
        rules.push(
          "@font-face { font-family: '" + f.family.replace(/'/g, '') + "'; src: url('" + u.replace(/'/g, '') + "'); font-display: swap; }"
        );
      }
    });
    st.textContent = imports.concat(rules).join('\n');
  }

  function parseLazyFontInput(rawStr) {
    var s = String(rawStr || '').trim();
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

  function getAllFonts() {
    var mapped = userFonts.map(function (f) {
      return { id: f.id, name: f.name, family: "'" + f.family + "', sans-serif", custom: true };
    });
    return BUILTIN_FONTS.concat(mapped);
  }

  /* =========================================================
     3. 主馆「工具库」完整交互界面渲染（笔刷实时试写坊 + 云端字库舱）
     ========================================================= */
  var activeToolSubTab = 'brushes'; // brushes | fonts
  var labDraftBrush = null;

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function drawSampleWaveOnPad(canvas, brushCfg) {
    if (!canvas || !IOT.brush) return;
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var w = Math.max(200, canvas.clientWidth || 320);
    var h = Math.max(80, canvas.clientHeight || 92);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    var pts = [];
    for (var i = 0; i <= 32; i++) {
      var t = i / 32;
      var x = 0.1 + t * 0.8;
      var y = 0.52 + Math.sin(t * Math.PI * 2) * 0.18;
      var wf = Math.sin(t * Math.PI);
      pts.push({ x: x, y: y, w: 0.35 + wf * 0.95 });
    }

    var curTheme = IOT.THEMES.find(function (th) { return th.id === IOT.settings.theme; }) || IOT.THEMES[0];
    IOT.brush.renderStrokeOnCtx(ctx, canvas.width, canvas.height, {
      tool: 'pen',
      color: ( IOT.brush.getPenColor && IOT.brush.getPenColor() ) || curTheme.fg || '#c89693',
      size: (brushCfg.size || 5) * dpr * 1.35,
      opacity: brushCfg.opacity,
      nib: brushCfg.nib,
      angle: brushCfg.angle || 35,
      taper: brushCfg.taper !== false,
      grain: brushCfg.grain,
      grainScale: brushCfg.grainScale,
      grainDepth: brushCfg.grainDepth,
      wetEdge: brushCfg.wetEdge,
      points: pts
    });
  }

  function bindInteractivePad(canvas, getBrushFn) {
    if (!canvas || !IOT.brush) return;
    var drawingSample = false;
    var pts = [];
    var lastX = 0, lastY = 0, lastT = 0, lastW = 1;

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      drawingSample = true;
      var rect = canvas.getBoundingClientRect();
      var nx = IOT.clamp((e.clientX - rect.left) / rect.width, 0, 1);
      var ny = IOT.clamp((e.clientY - rect.top) / rect.height, 0, 1);
      lastX = nx * canvas.width;
      lastY = ny * canvas.height;
      lastT = performance.now();
      lastW = 0.95;
      pts = [{ x: nx, y: ny, w: 0.95 }];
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
      var rope = b.streamline || 0.42;
      var sx = lastX + (cx - lastX) * (1 - rope);
      var sy = lastY + (cy - lastY) * (1 - rope);
      var dist = Math.hypot(sx - lastX, sy - lastY);
      if (dist < 0.8) return;
      var now = performance.now();
      var spd = dist / Math.max(4, now - lastT);
      var w = lastW * 0.62 + IOT.clamp(1.24 - spd * 0.28, 0.34, 1.24) * 0.38;
      lastX = sx; lastY = sy; lastT = now; lastW = w;
      pts.push({ x: sx / canvas.width, y: sy / canvas.height, w: w });

      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var dpr = canvas.width / Math.max(1, rect.width);
      IOT.brush.renderStrokeOnCtx(ctx, canvas.width, canvas.height, {
        tool: 'pen',
        color: (IOT.brush.getPenColor && IOT.brush.getPenColor()) || '#f5eef0',
        size: (b.size || 5) * dpr,
        opacity: b.opacity,
        nib: b.nib,
        angle: b.angle || 35,
        taper: b.taper !== false,
        grain: b.grain,
        grainScale: b.grainScale,
        grainDepth: b.grainDepth,
        wetEdge: b.wetEdge,
        points: pts
      });
    });

    canvas.addEventListener('pointerup', function () { drawingSample = false; });
    canvas.addEventListener('pointercancel', function () { drawingSample = false; });
  }

  function renderToolsTabInto(body) {
    if (!labDraftBrush) {
      labDraftBrush = JSON.parse(JSON.stringify(getBrushById(IOT.settings.activeBrushId)));
    }

    var navHtml =
      '<div style="display:flex;gap:8px;margin-bottom:12px;">' +
        '<button type="button" class="iot-pill-btn' + (activeToolSubTab === 'brushes' ? ' iot-primary' : '') + '" id="iot-tt-brushes">' +
          IOT.svg('pen', 13) + '<span>质感笔刷试写坊</span>' +
        '</button>' +
        '<button type="button" class="iot-pill-btn' + (activeToolSubTab === 'fonts' ? ' iot-primary' : '') + '" id="iot-tt-fonts">' +
          IOT.svg('type', 13) + '<span>云端手写字库 (' + getAllFonts().length + ')</span>' +
        '</button>' +
      '</div>';

    if (activeToolSubTab === 'brushes') {
      var allB = getAllBrushes();
      body.innerHTML = navHtml +
        '<div class="iot-clip-card" style="margin-bottom:12px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;">' +
            '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">当前装备：' + escapeHtml(labDraftBrush.name) + '（直接在下方棋盘格写字试手感！）</span>' +
            '<button type="button" class="iot-pill-btn" id="iot-pad-reset" style="padding:3px 8px;font-size:11px;">重绘示例波浪</button>' +
          '</div>' +
          '<canvas id="iot-brush-lab-pad" class="iot-checker-pad"></canvas>' +

          '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(142px,1fr));gap:7px;margin-top:4px;">' +
            allB.map(function (b) {
              var on = b.id === IOT.settings.activeBrushId;
              return '<div class="iot-clip-card' + (on ? ' iot-selected' : '') + '" data-select-brush="' + escapeHtml(b.id) + '" style="padding:9px 10px;cursor:pointer;gap:4px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                  '<span style="font-size:12.5px;font-weight:700;color:' + (on ? 'var(--iot-accent)' : 'var(--iot-text)') + ';">' + escapeHtml(b.name) + '</span>' +
                  (b.custom ? '<span data-del-brush="' + escapeHtml(b.id) + '" style="font-size:11px;color:#e07a7a;padding:0 4px;">✕</span>' : '') +
                '</div>' +
                '<div style="font-size:10.5px;color:var(--iot-text-sub);line-height:1.4;">' + escapeHtml(b.desc || '自定义调校笔刷') + '</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">精细调校笔尖与纸墨肌理（调完可存为专属新笔刷）</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-top:4px;">' +
            '<div>' +
              '<div class="iot-field-label"><span>笔尖形态</span></div>' +
              '<select class="iot-select" id="iot-lab-nib" style="width:100%;">' +
                '<option value="taper"' + (labDraftBrush.nib !== 'flat' ? ' selected' : '') + '>圆尖 · 柳叶出锋（写行楷/连笔）</option>' +
                '<option value="flat"' + (labDraftBrush.nib === 'flat' ? ' selected' : '') + '>35°斜扁尖 · 哥特书法（横细竖粗）</option>' +
              '</select>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>纸墨纹理掩膜</span></div>' +
              '<select class="iot-select" id="iot-lab-grain" style="width:100%;">' +
                GRAINS.map(function (g) {
                  return '<option value="' + g.id + '"' + (labDraftBrush.grain === g.id ? ' selected' : '') + '>' + g.name + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>默认笔触字号</span><span id="iot-lv-sz">' + labDraftBrush.size + ' px</span></div>' +
              '<input type="range" class="iot-range" id="iot-lr-sz" min="1.5" max="26" step="0.5" value="' + labDraftBrush.size + '"/>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>肌理啃噬深度 (对比度)</span><span id="iot-lv-dp">' + Math.round((labDraftBrush.grainDepth || 0) * 100) + '%</span></div>' +
              '<input type="range" class="iot-range" id="iot-lr-dp" min="0" max="95" step="5" value="' + Math.round((labDraftBrush.grainDepth || 0) * 100) + '"/>' +
            '</div>' +
            '<div>' +
              '<div class="iot-field-label"><span>纹理颗粒缩放</span><span id="iot-lv-sc">' + Math.round((labDraftBrush.grainScale || 0.4) * 100) + '%</span></div>' +
              '<input type="range" class="iot-range" id="iot-lr-sc" min="15" max="120" step="5" value="' + Math.round((labDraftBrush.grainScale || 0.4) * 100) + '"/>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:14px;padding-top:14px;">' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
                '<input type="checkbox" id="iot-lc-taper" ' + (labDraftBrush.taper !== false ? 'checked' : '') + '/><span>起收笔出锋</span>' +
              '</label>' +
              '<label style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
                '<input type="checkbox" id="iot-lc-wet" ' + (labDraftBrush.wetEdge ? 'checked' : '') + '/><span>水彩墨晕边</span>' +
              '</label>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">' +
            '<input type="text" class="iot-input" id="iot-new-brush-name" style="flex:1;min-width:140px;" placeholder="给调好的新笔刷起个名字（如：簪花小楷笔）"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-custom-brush">+ 另存为我的专属笔刷</button>' +
          '</div>' +
        '</div>';

      var pad = document.getElementById('iot-brush-lab-pad');
      setTimeout(function () {
        drawSampleWaveOnPad(pad, labDraftBrush);
        bindInteractivePad(pad, function () { return labDraftBrush; });
      }, 30);

      var applyLive = function () {
        if (IOT.brush && IOT.brush.applyBrushConfig) IOT.brush.applyBrushConfig(labDraftBrush);
        drawSampleWaveOnPad(pad, labDraftBrush);
      };

      document.getElementById('iot-pad-reset').addEventListener('click', function () {
        drawSampleWaveOnPad(pad, labDraftBrush);
      });
      document.getElementById('iot-lab-nib').addEventListener('change', function (e) {
        labDraftBrush.nib = e.target.value; applyLive();
      });
      document.getElementById('iot-lab-grain').addEventListener('change', function (e) {
        labDraftBrush.grain = e.target.value;
        if (e.target.value !== 'none' && !labDraftBrush.grainDepth) {
          labDraftBrush.grainDepth = 0.65;
          document.getElementById('iot-lr-dp').value = 65;
          document.getElementById('iot-lv-dp').textContent = '65%';
        }
        applyLive();
      });
      document.getElementById('iot-lr-sz').addEventListener('input', function (e) {
        labDraftBrush.size = Number(e.target.value);
        document.getElementById('iot-lv-sz').textContent = labDraftBrush.size + ' px';
        applyLive();
      });
      document.getElementById('iot-lr-dp').addEventListener('input', function (e) {
        labDraftBrush.grainDepth = Number(e.target.value) / 100;
        document.getElementById('iot-lv-dp').textContent = e.target.value + '%';
        applyLive();
      });
      document.getElementById('iot-lr-sc').addEventListener('input', function (e) {
        labDraftBrush.grainScale = Number(e.target.value) / 100;
        document.getElementById('iot-lv-sc').textContent = e.target.value + '%';
        applyLive();
      });
      document.getElementById('iot-lc-taper').addEventListener('change', function (e) {
        labDraftBrush.taper = !!e.target.checked; applyLive();
      });
      document.getElementById('iot-lc-wet').addEventListener('change', function (e) {
        labDraftBrush.wetEdge = !!e.target.checked; applyLive();
      });

      document.getElementById('iot-save-custom-brush').addEventListener('click', function () {
        var nm = document.getElementById('iot-new-brush-name').value.trim();
        if (!nm) { IOT.toast('请先输入新笔刷名字'); return; }
        var nb = JSON.parse(JSON.stringify(labDraftBrush));
        nb.id = 'cb_' + Date.now();
        nb.name = nm;
        nb.desc = (nb.nib === 'flat' ? '斜扁尖' : '柳叶尖') + ' · ' + (GRAINS.find(function (g) { return g.id === nb.grain; }) || GRAINS[0]).name;
        nb.custom = true;
        customBrushes.push(nb);
        saveCustomBrushes();
        IOT.settings.activeBrushId = nb.id;
        IOT.saveSettings();
        labDraftBrush = JSON.parse(JSON.stringify(nb));
        if (IOT.brush && IOT.brush.applyBrushConfig) IOT.brush.applyBrushConfig(nb);
        renderToolsTabInto(body);
        IOT.toast('已保存并装备新笔刷：《' + nm + '》');
      });

    } else {
      /* 子标签 2：云端字库懒人解析舱 */
      var fonts = getAllFonts();
      body.innerHTML = navHtml +
        '<div class="iot-clip-card" style="margin-bottom:12px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">云端字库扩展（供楼层 T 自由打字批注使用）</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);line-height:1.5;">懒人一键解析：粘贴网页 CSS 引入代码（如 <code>@import url(\'https://.../result.css\'); font-family:\'...\';</code>），或直接粘贴 <code>.ttf / .woff2 / .otf</code> 字体直链：</div>' +
          '<textarea class="iot-textarea" id="iot-font-raw" style="min-height:68px;" placeholder="在此粘贴 @import 代码或 https://.../xxx.woff2 直链..."></textarea>' +
          '<div style="display:flex;justify-content:flex-end;">' +
            '<button type="button" class="iot-pill-btn" id="iot-font-parse-btn">' + IOT.svg('sparkle', 13) + '<span>自动提取填入下方</span></button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">' +
            '<input type="text" class="iot-input" id="iot-font-name" placeholder="显示简称（必填，如：瘦金体）"/>' +
            '<input type="text" class="iot-input" id="iot-font-fam" placeholder="fontFamily（直链可留空自动生成）"/>' +
          '</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<input type="text" class="iot-input" id="iot-font-url" style="flex:1;" placeholder="字体 .css 或 .ttf / .woff2 链接"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-font-add-btn">+ 保存启用</button>' +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-grid">' +
          fonts.map(function (f) {
            return '<div class="iot-clip-card" style="gap:6px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<span class="iot-badge">' + escapeHtml(f.name) + '</span>' +
                (f.custom ? '<button type="button" class="iot-pill-btn iot-danger" data-del-font="' + escapeHtml(f.id) + '" style="padding:2px 8px;font-size:11px;">移除</button>' : '<span style="font-size:11px;color:var(--iot-text-sub);">内置</span>') +
              '</div>' +
              '<div style="font-size:17px;padding:8px 4px;font-family:' + escapeHtml(f.family) + ';">时光之墨 · 落笔生花 Ink of Time</div>' +
            '</div>';
          }).join('') +
        '</div>';

      document.getElementById('iot-font-parse-btn').addEventListener('click', function () {
        var res = parseLazyFontInput(document.getElementById('iot-font-raw').value);
        if (res.url) document.getElementById('iot-font-url').value = res.url;
        if (res.family) {
          document.getElementById('iot-font-fam').value = res.family;
          if (!document.getElementById('iot-font-name').value) {
            document.getElementById('iot-font-name').value = res.family;
          }
        }
        IOT.toast(res.url ? '已自动提取字体链接！' : '未识别到有效 URL，请检查内容');
      });

      document.getElementById('iot-font-add-btn').addEventListener('click', function () {
        var name = document.getElementById('iot-font-name').value.trim();
        var url = document.getElementById('iot-font-url').value.trim();
        var fam = document.getElementById('iot-font-fam').value.trim() || ('IOTFont_' + Date.now());
        if (!name || !url) { IOT.toast('请填写显示简称与字体链接'); return; }
        userFonts.push({ id: 'uf_' + Date.now(), name: name, family: fam, url: url });
        saveUserFonts();
        renderToolsTabInto(body);
        IOT.toast('字库《' + name + '》已启用！可在左侧栏 T 工具选用');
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
        IOT.toast('已切换画笔：' + labDraftBrush.name);
        return;
      }
      var delF = e.target.closest('[data-del-font]');
      if (delF) {
        var fid = delF.getAttribute('data-del-font');
        userFonts = userFonts.filter(function (x) { return x.id !== fid; });
        saveUserFonts();
        renderToolsTabInto(body);
        IOT.toast('已移除该云端字体');
      }
    };
  }

  IOT.tools = {
    init: function () {
      loadCustomBrushes();
      loadUserFonts();
    },
    GRAINS: GRAINS,
    getGrainTile: getGrainTile,
    getAllBrushes: getAllBrushes,
    getBrushById: getBrushById,
    getAllFonts: getAllFonts,
    renderToolsTabInto: renderToolsTabInto
  };

})();
