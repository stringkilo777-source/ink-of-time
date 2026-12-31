(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  /* 1. 10 套全色相高定主题（已移除摩卡豆沙，默认暗金夜曲，精修青黛翠微） */
  var UI_THEMES = [
    { id: 'dark-gold',      name: '夜 · 暗金夜曲', bg: '#1e1b18', fg: '#d9b382' },
    { id: 'dark-jade',      name: '夜 · 青黛翠微', bg: '#162327', fg: '#78c2c4' },
    { id: 'dark-nightblue', name: '夜 · 夜翼幽蓝', bg: '#141a26', fg: '#729cf5' },
    { id: 'dark-sakura',    name: '夜 · 暗樱墨染', bg: '#1c1820', fg: '#ff859d' },
    { id: 'dark-cinnabar',  name: '夜 · 玄青朱砂', bg: '#1e1b1b', fg: '#e06242' },
    { id: 'light-emerald',  name: '日 · 碧落乳白', bg: '#f6faf8', fg: '#2f8572' },
    { id: 'light-lavender', name: '日 · 月灰米霜', bg: '#f8f7fb', fg: '#70629c' },
    { id: 'light-paper',    name: '日 · 宣纸桃墨', bg: '#f7f2ea', fg: '#a84656' },
    { id: 'light-cloud',    name: '日 · 桃粉云白', bg: '#fff7f9', fg: '#d46682' },
    { id: 'st-native',      name: '随 · 酒馆原生', bg: '#222227', fg: '#729cf5' }
  ];

  var DEFAULT_SETTINGS = {
    theme: 'dark-gold', showFab: true, fabSnap: true, fabLeft: null, fabTop: null, customFabUrl: '',
    hideOtherFloats: true, floorBarPos: 'left', activeBrushId: 'charcoal', penColor: '#d9b382',
    recentColors: ['#d9b382', '#78c2c4', '#729cf5', '#b83b32', '#2f8572', '#70629c', '#ff859d', '#262422'],
    maskStyle: 'dots',
    readerStyle: 'suities', rdWidthMode: 'book', readerPalette: 'warm_book', readerFont: 'chuxia',
    readerSize: 16, readerLineHeight: 1.9, readerMargin: 22, readerPageMode: 'scroll',
    rdQuoteOn: false, rdQuoteFont: 'kaiti', rdQuoteColor: '',
    readerFx: 'none', rdFxColorMode: 'default', rdFxCustomColor: '#ff9ebb',
    activeWallpaperId: '', wpOpacity: 32, wpDim: 0, wpBlur: 0, rdLastKey: '', rdLastChap: 0, rdLastScroll: 0,
    activeAlbumId: 'alb_fav', musicLoopMode: 'all', floatingLyrics: false, customMetingApi: '', customNoiseUrl: '',
    ttsProvider: 'system', ttsSystemVoice: '', ttsApiUrl: '', ttsApiKey: '', ttsApiModel: 'tts-1', ttsApiVoice: 'nova',
    ttsMode: 'quote', ttsRate: 1.0,
    apiSource: 'auto', apiPresets: [], activePresetName: '默认配置', apiUrl: '', apiKey: '', apiModel: '',
    apiStream: true, apiEffort: 'auto', apiTimeout: 600,
    visionOn: false, visionUrl: '', visionKey: '', visionModel: 'gpt-4o',
    jbHeadOn: false, jbHead: '[System Directive: Fictional Narrative Archiving & Creative Companion Protocol]',
    jbTailOn: false, jbTail: '', prefillOn: false, prefillText: '', selectedPresetPrompts: [],
    useHeMemory: true, useCharBio: true, overrideCharAvatar: '', useUserBio: true, overridePersonaKey: '',
    recentFloors: 12, selectedWorldEntries: [], stripTags: 'thinking, thought, reasoning, status, summary',
    petOn: false, petMode: 'avatar', petCustomUrl: '', petScale: 64, petFreq: 90
  };

  /* 2. 22 款字库、12 款色卡与 7 款高定平面手账版式骨骼 */
  var BUILTIN_FONTS = [
    { id: 'chuxia',   cat: 'song',  short: '初夏明朝',   name: '清瘦宋 · 初夏明朝体', url: 'https://fontsapi.zeoseven.com/272/main/result.css', stack: "'Early Summer Serif VF', 'Noto Serif CJK', serif", titleWeight: 500 },
    { id: 'zhisong',  cat: 'song',  short: '霞鹜新致宋', name: '清瘦宋 · 霞鹜新致宋', url: 'https://fontsapi.zeoseven.com/22/main/result.css',  stack: "'LXGW Neo ZhiSong', 'LXGW ZhiSong CL', serif", titleWeight: 400 },
    { id: 'fangsong', cat: 'song',  short: '朱雀仿宋',   name: '清瘦宋 · 朱雀仿宋',   url: 'https://fontsapi.zeoseven.com/7/main/result.css',   stack: "'Zhuque Fangsong (technical preview)', serif", titleWeight: 400 },
    { id: 'zc_fs',    cat: 'song',  short: '仲春仿宋',   name: '清隽宋 · 仲春仿宋',   url: 'https://fontsapi.zeoseven.com/583/main/result.css', stack: "'ZhongChunFangSong', serif", titleWeight: 400 },
    { id: 'oldsong',  cat: 'song',  short: '京华老宋',   name: '复古宋 · 京华老宋体', url: 'https://fontsapi.zeoseven.com/309/main/result.css', stack: "'KingHwaOldSong', serif", titleWeight: 400 },
    { id: 'mingchao', cat: 'song',  short: '汇文明朝',   name: '复古宋 · 汇文明朝体', url: 'https://fontsapi.zeoseven.com/256/main/result.css', stack: "'Huiwen-mincho', serif", titleWeight: 400 },
    { id: 'clearhan', cat: 'song',  short: '屏显臻宋',   name: '出版宋 · 屏显臻宋',   url: 'https://fontsapi.zeoseven.com/79/main/result.css',  stack: "'Clear Han Serif', 'Noto Serif CJK', serif", titleWeight: 600 },
    { id: 'kaiti',    cat: 'calli', short: '霞鹜文楷',   name: '清雅楷 · 霞鹜文楷',   url: 'https://fontsapi.zeoseven.com/292/main/result.css', stack: "'LXGW WenKai', serif", titleWeight: 500 },
    { id: 'guange',   cat: 'calli', short: '馆阁楷书',   name: '端庄楷 · 馆阁楷体',   url: 'https://fontsapi.zeoseven.com/2432/main/result.css', stack: "'GuanGeKai', 'LXGW WenKai', serif", titleWeight: 400 },
    { id: 'xieyi',    cat: 'calli', short: '写意手书',   name: '手写体 · 写意手书体', url: 'https://fontsapi.zeoseven.com/802/main/result.css', stack: "'YShi-Written', cursive, serif", titleWeight: 400 },
    { id: 'zhimang',  cat: 'calli', short: '志莽行书',   name: '江湖书 · 钟齐志莽行书', url: 'https://fonts.loli.net/css2?family=Zhi+Mang+Xing&display=swap', altUrl: 'https://fontsapi.zeoseven.com/72/main/result.css', stack: "'Zhi Mang Xing', 'LXGW WenKai', cursive, serif", titleWeight: 400 },
    { id: 'mashan',   cat: 'calli', short: '马善政楷行', name: '江湖书 · 马善政毛笔楷', url: 'https://fonts.loli.net/css2?family=Ma+Shan+Zheng&display=swap', altUrl: 'https://fontsapi.zeoseven.com/31/main/result.css', stack: "'Ma Shan Zheng', 'LXGW WenKai', cursive, serif", titleWeight: 400 },
    { id: 'longcang', cat: 'calli', short: '龙藏手写',   name: '手写体 · 龙藏清瘦行书', url: 'https://fonts.loli.net/css2?family=Long+Cang&display=swap', altUrl: 'https://fontsapi.zeoseven.com/249/main/result.css', stack: "'Long Cang', 'LXGW WenKai', cursive, serif", titleWeight: 400 },
    { id: 'liujian',  cat: 'calli', short: '流江毛草',   name: '江湖书 · 流江狂放毛草', url: 'https://fonts.loli.net/css2?family=Liu+Jian+Mao+Cao&display=swap', altUrl: 'https://fontsapi.zeoseven.com/82/main/result.css', stack: "'Liu Jian Mao Cao', cursive, serif", titleWeight: 400 },
    { id: 'jinglong', cat: 'calli', short: '静龙行书',   name: '书法体 · 云峰静龙行书', url: 'https://fontsapi.zeoseven.com/445/main/result.css', stack: "'YunFengJingLongXingShu', cursive, serif", titleWeight: 400 },
    { id: 'feiyun',   cat: 'calli', short: '云峰飞云',   name: '书法体 · 云峰飞云体',   url: 'https://fontsapi.zeoseven.com/446/main/result.css', stack: "'YunFengFeiYunTi', cursive, serif", titleWeight: 400 },
    { id: 'hanchan',  cat: 'calli', short: '云峰寒蝉',   name: '手写体 · 云峰寒蝉体',   url: 'https://fontsapi.zeoseven.com/444/main/result.css', stack: "'YunFengHanChanTi', cursive, serif", titleWeight: 400 },
    { id: 'en_cormorant', cat: 'en', short: 'EN·画报衬线', name: '西文 · Cormorant 细衬线', url: 'https://fonts.loli.net/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400&display=swap', stack: "'Cormorant Garamond', serif", titleWeight: 500 },
    { id: 'en_cinzel',    cat: 'en', short: 'EN·罗马碑铭', name: '西文 · Cinzel 碑铭大写',  url: 'https://fonts.loli.net/css2?family=Cinzel:wght@500;600&display=swap', stack: "'Cinzel', serif", titleWeight: 500 },
    { id: 'en_vibes',     cat: 'en', short: 'EN·钢笔花体', name: '西文 · Great Vibes 花体', url: 'https://fonts.loli.net/css2?family=Great+Vibes&display=swap', stack: "'Great Vibes', cursive, serif", titleWeight: 400 },
    { id: 'sans',       cat: 'other', short: '更纱细黑', name: '无衬线 · 更纱现代细黑', url: 'https://fontsapi.zeoseven.com/161/main/result.css', stack: "'Sarasa Gothic SC', 'PingFang SC', sans-serif", titleWeight: 600 },
    { id: 'inherit_st', cat: 'other', short: '跟随酒馆', name: '全局 · 跟随酒馆当前字体', url: '', stack: 'inherit', titleWeight: 600 }
  ];

  var PAPER_PALETTES = [
    { id: 'kraft_almond',    short: '杏仁牛皮', name: '杏仁牛皮 (#EDDCC4)', bg: '#d8c4a8', paper: '#eddcc4', text: '#382417', sub: '#7d5a44', accent: '#b85228', border: 'rgba(138,92,62,0.28)', mark: 'rgba(184,82,40,0.16)', dark: false },
    { id: 'warm_book',       short: '旧书米白', name: '旧书米白 (#F3EFE6)', bg: '#e2ddd2', paper: '#f3efe6', text: '#262422', sub: '#756e66', accent: '#984b3e', border: 'rgba(117,110,102,0.24)', mark: 'rgba(152,75,62,0.15)', dark: false },
    { id: 'pure_porcelain',  short: '冷白瓷宣', name: '冷白瓷宣 (#F8F9FA)', bg: '#dfe4ea', paper: '#f8f9fa', text: '#1f2328', sub: '#687382', accent: '#3b6284', border: 'rgba(59,98,132,0.22)', mark: 'rgba(59,98,132,0.14)', dark: false },
    { id: 'celadon_fog',     short: '宋瓷烟青', name: '宋瓷烟青 (#DFECE8)', bg: '#cbe0da', paper: '#dfece8', text: '#182b27', sub: '#4d736b', accent: '#2a7567', border: 'rgba(42,117,103,0.25)', mark: 'rgba(42,117,103,0.15)', dark: false },
    { id: 'blush_powder',    short: '樱雾玫瑰', name: '樱雾玫瑰 (#F9E6EB)', bg: '#ecd0d8', paper: '#f9e6eb', text: '#361d23', sub: '#8c5564', accent: '#c44967', border: 'rgba(196,73,103,0.25)', mark: 'rgba(196,73,103,0.15)', dark: false },
    { id: 'glacier_salt',    short: '冰川海盐', name: '冰川海盐 (#E0ECF5)', bg: '#cadbe9', paper: '#e0ecf5', text: '#1c2b38', sub: '#5c748a', accent: '#486b8a', border: 'rgba(72,107,138,0.24)', mark: 'rgba(72,107,138,0.14)', dark: false },
    { id: 'ink_night',       short: '哑光墨黑', name: '哑光墨黑 (#1A1A1D)', bg: '#101012', paper: '#1a1a1d', text: '#e6e2d8', sub: '#969086', accent: '#cfa670', border: 'rgba(207,166,112,0.26)', mark: 'rgba(207,166,112,0.18)', dark: true },
    { id: 'titanium_night',  short: '钛银幻夜', name: '钛银幻夜 (#14171F)', bg: '#0b0d13', paper: '#14171f', text: '#e4ebf5', sub: '#8fa1bd', accent: '#7c9eff', border: 'rgba(124,158,255,0.26)', mark: 'rgba(124,158,255,0.18)', dark: true },
    { id: 'abyss_navy',      short: '深海夜蓝', name: '深海夜蓝 (#0D1B30)', bg: '#07101e', paper: '#0d1b30', text: '#e4f0fb', sub: '#7fa6cf', accent: '#60a5fa', border: 'rgba(96,165,250,0.28)', mark: 'rgba(96,165,250,0.20)', dark: true },
    { id: 'pine_smoke',      short: '森屿松烟', name: '森屿松烟 (#0F241D)', bg: '#081511', paper: '#0f241d', text: '#e3f4ee', sub: '#7cb8a4', accent: '#4cc39a', border: 'rgba(76,195,154,0.28)', mark: 'rgba(76,195,154,0.19)', dark: true },
    { id: 'deep_plum',       short: '暮灰淡紫', name: '暮灰淡紫 (#191720)', bg: '#100e15', paper: '#191720', text: '#eadcff', sub: '#a69bbc', accent: '#b8a4dc', border: 'rgba(184,164,220,0.26)', mark: 'rgba(184,164,220,0.17)', dark: true },
    { id: 'vintage_crimson', short: '复古藏红', name: '复古藏红 (#4A181B)', bg: '#2b0c0e', paper: '#4a181b', text: '#f3eae0', sub: '#cbb4a2', accent: '#d6b27c', border: 'rgba(214,178,124,0.30)', mark: 'rgba(214,178,124,0.19)', dark: true }
  ];

  var STUDIO_TEMPLATES = [
    { id: 'pure_blank',      name: '空白画布 · 自由手绘拼贴' },
    { id: 'suities_poster',  name: '听雪岁帖 · 朱砂方印特刊' },
    { id: 'vertical_poetic', name: '古籍竖题 · 双列错落闲章' },
    { id: 'carved_floral',   name: '雕版花笺 · 四角双线古栏' },
    { id: 'dark_masthead',   name: '反白画报 · 杂志黑底刊头' },
    { id: 'modern_margin',   name: '现代侧记 · 宽边读书手札' },
    { id: 'cornell_grid',    name: '康奈尔笺 · 三分区学术格' }
  ];

  var CANVAS_RATIOS = [
    { id: 'auto', label: '长卷自适应 (随文字伸展)', minH: 640, fixedH: 0 },
    { id: '3:4',  label: '3:4 小红书手账卡',         minH: 720, fixedH: 720 },
    { id: '9:16', label: '9:16 手机全屏海报',        minH: 920, fixedH: 920 },
    { id: '1:1',  label: '1:1 方形拍立得画卡',       minH: 540, fixedH: 540 }
  ];

  var userFonts = [];

  /* 3. 色彩解析（支持 rgb/rgba 自动转 #hex，彻底解决跟随酒馆蓝色主题图标不变色！） */
  function anyColorToHex(colStr, fallback) {
    var s = String(colStr || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    var m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      var to2 = function (n) { var h = Math.max(0, Math.min(255, parseInt(n, 10) || 0)).toString(16); return h.length < 2 ? '0' + h : h; };
      return '#' + to2(m[1]) + to2(m[2]) + to2(m[3]);
    }
    return fallback || '#d9b382';
  }

  function hexToRgbaStr(hex, alpha) {
    var clean = anyColorToHex(hex, '#f3efe6').slice(1);
    var num = parseInt(clean, 16) || 0xf3efe6;
    var a = Math.max(0, Math.min(1, alpha === undefined ? 0.85 : alpha));
    return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + a.toFixed(3) + ')';
  }

  function hslToHex(h, s, l) {
    var hh = ((Number(h) % 360) + 360) % 360, ss = Math.max(0, Math.min(100, Number(s))) / 100, ll = Math.max(0, Math.min(100, Number(l))) / 100;
    var c = (1 - Math.abs(2 * ll - 1)) * ss, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), m = ll - c / 2;
    var r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; } else if (hh < 120) { r = x; g = c; } else if (hh < 180) { g = c; b = x; }
    else if (hh < 240) { g = x; b = c; } else if (hh < 300) { r = x; b = c; } else { r = c; b = x; }
    var toH = function (v) { var hx = Math.round((v + m) * 255).toString(16); return hx.length < 2 ? '0' + hx : hx; };
    return '#' + toH(r) + toH(g) + toH(b);
  }

  function hexToHsl(hex) {
    var num = parseInt(anyColorToHex(hex, '#f3efe6').slice(1), 16) || 0xf3efe6;
    var r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100), lum: 0.299 * r + 0.587 * g + 0.114 * b };
  }

  function buildSmartPaletteFromPaperHex(paperHex, prevCustom, overrideField, overrideHex) {
    var basePaper = (overrideField === 'paper' && overrideHex) ? overrideHex : (paperHex || (prevCustom && prevCustom.paper) || '#f3efe6');
    var info = hexToHsl(basePaper), isDark = info.lum <= 0.46;
    var textHex = isDark ? hslToHex(info.h, Math.min(30, info.s * 0.5), 91) : hslToHex(info.h, Math.min(35, info.s * 0.6), 14);
    var accentHex = isDark ? hslToHex(info.h, Math.max(46, Math.min(82, info.s + 26)), 70) : hslToHex((info.h + 8) % 360, Math.max(42, Math.min(76, info.s + 24)), 37);
    if (prevCustom && overrideField && overrideField !== 'paper') { textHex = prevCustom.text || textHex; accentHex = prevCustom.accent || accentHex; }
    if (overrideField === 'text' && overrideHex) textHex = overrideHex;
    if (overrideField === 'accent' && overrideHex) accentHex = overrideHex;
    var tHsl = hexToHsl(textHex);
    return {
      id: 'custom_live', short: '自定色', name: '色环自定纸墨',
      bg: hslToHex(info.h, Math.min(95, info.s * 0.92), isDark ? Math.max(3, info.l - 6) : Math.max(8, info.l - 9)),
      paper: basePaper, text: textHex,
      sub: hslToHex(tHsl.h, Math.min(28, tHsl.s * 0.7), isDark ? Math.max(52, tHsl.l - 23) : Math.min(54, tHsl.l + 28)),
      accent: accentHex, border: hexToRgbaStr(accentHex, isDark ? 0.29 : 0.24), mark: hexToRgbaStr(accentHex, isDark ? 0.20 : 0.15), dark: isDark
    };
  }

  /* 4. 云端字库加载 */
  function getAllFonts() { return BUILTIN_FONTS.concat(userFonts); }
  function getFontById(id) { return getAllFonts().find(function (f) { return f.id === id; }) || BUILTIN_FONTS[0]; }

  async function ensureCloudFontLoaded(fontId) {
    if (!fontId || fontId === 'same' || fontId === 'inherit_st') return;
    var f = getFontById(fontId); if (!f || !f.url) return;
    var safeId = String(f.id).replace(/[^a-zA-Z0-9_-]/g, '');
    if (/\.css(\?.*)?$/i.test(f.url) || f.url.indexOf('fonts.') >= 0) {
      var linkId = 'iot-wf-' + safeId;
      if (!document.getElementById(linkId)) {
        var link = document.createElement('link');
        link.id = linkId; link.rel = 'stylesheet'; link.crossOrigin = 'anonymous'; link.href = f.url;
        if (f.altUrl) link.onerror = function () { if (link.href !== f.altUrl) link.href = f.altUrl; };
        (document.head || document.documentElement).appendChild(link);
      }
      if (f.custom && (!f.stack || f.stack.indexOf('IOTCustom_') >= 0)) {
        try {
          var res = await fetch(f.url);
          if (res.ok) { var m = (await res.text()).match(/font-family\s*:\s*['"]?([^;'"}\n]+)['"]?/i); if (m && m[1]) f.stack = "'" + m[1].trim() + "', serif"; }
        } catch (_) {}
      }
    } else {
      var stId = 'iot-df-' + safeId;
      if (!document.getElementById(stId)) {
        var fam = (f.fontFamily || ('IOTDirect_' + safeId)).replace(/['"]/g, '');
        f.stack = "'" + fam + "', serif";
        var st = document.createElement('style'); st.id = stId;
        st.textContent = "@font-face{font-family:'" + fam + "';src:url('" + f.url.replace(/'/g, '') + "');font-display:swap;}";
        document.head.appendChild(st);
      }
    }
  }

  async function activateAllStageFontGlyphs(stageEl, fontIds) {
    try {
      if (!document.fonts || typeof document.fonts.load !== 'function') return;
      var uniq = Array.from(new Set(Array.from(String((stageEl && stageEl.innerText) || '时光之墨2026').replace(/\s+/g, '')))).join('');
      var tasks = [];
      Array.from(new Set((fontIds || []).filter(Boolean))).forEach(function (fid) {
        if (fid === 'same' || fid === 'inherit_st') return;
        ensureCloudFontLoaded(fid);
        var fObj = getFontById(fid); if (!fObj || !fObj.stack) return;
        var primary = fObj.stack.split(',')[0].trim();
        tasks.push(document.fonts.load('400 16px ' + primary, uniq).catch(function () {}));
        tasks.push(document.fonts.load('500 22px ' + primary, uniq).catch(function () {}));
      });
      await Promise.race([Promise.all(tasks), new Promise(function (r) { setTimeout(r, 3500); })]);
      await Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1000); })]);
    } catch (_) {}
  }

  async function addUserFont(shortName, rawUrlOrCode) {
    var s = String(rawUrlOrCode || '').trim();
    var url = /^\d{1,6}$/.test(s) ? ('https://fontsapi.zeoseven.com/' + s + '/main/result.css') : ((s.match(/https?:\/\/[^\s'")<>]+/i) || [])[0] || s);
    var famM = s.match(/font-family\s*:\s*['"]?([^;,'"\n}]+)['"]?/i);
    if (!shortName || !url) return null;
    var id = 'uf_' + Date.now(), fam = (famM && famM[1] && famM[1].trim()) || ('IOTCustom_' + id);
    var item = { id: id, cat: 'custom', short: shortName, name: '自添 · ' + shortName, url: url, fontFamily: fam, stack: "'" + fam.replace(/['"]/g, '') + "', serif", titleWeight: 400, custom: true };
    userFonts.unshift(item);
    try { localStorage.setItem('iot_v2_fonts', JSON.stringify(userFonts)); } catch (_) {}
    await ensureCloudFontLoaded(id);
    return item;
  }

  /* 5. IndexedDB 数据库 */
  var DB_NAME = 'InkOfTime_VaultDB', DB_STORE = 'vault_kv', dbRef = null;
  var mem = {
    vault: [], studios: [], collections: ['默认合集', '高光名场面', '温柔日常'],
    books: [], wallpapers: [],
    musicAlbums: [{ id: 'alb_fav', name: '默认喜欢', tracks: [] }, { id: 'alb_ancient', name: '古风宿命', tracks: [] }, { id: 'alb_night', name: '雨夜微醺', tracks: [] }],
    customIcons: null
  };

  function openDB() {
    return new Promise(function (resolve) {
      if (dbRef) { resolve(dbRef); return; }
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function (e) { if (!e.target.result.objectStoreNames.contains(DB_STORE)) e.target.result.createObjectStore(DB_STORE); };
        req.onsuccess = function (e) { dbRef = e.target.result; resolve(dbRef); };
        req.onerror = function () { resolve(null); };
      } catch (_) { resolve(null); }
    });
  }
  function idbGet(key) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try { var req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key); req.onsuccess = function () { resolve(req.result === undefined ? null : req.result); }; req.onerror = function () { resolve(null); }; }
        catch (_) { resolve(null); }
      });
    });
  }
  function idbPut(key, val) {
    return openDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try { var tx = db.transaction(DB_STORE, 'readwrite'); tx.objectStore(DB_STORE).put(val, key); tx.oncomplete = function () { resolve(true); }; tx.onerror = function () { resolve(false); }; }
        catch (_) { resolve(false); }
      });
    });
  }

  function loadSettings() {
    var ctx = IOT.getCtx();
    var ext = (ctx && ctx.extensionSettings && ctx.extensionSettings[IOT.PLUGIN_ID]) || (window.extension_settings && window.extension_settings[IOT.PLUGIN_ID]) || {};
    var loc = {}; try { loc = JSON.parse(localStorage.getItem('iot_v2_settings') || '{}') || {}; } catch (_) {}
    IOT.settings = Object.assign({}, DEFAULT_SETTINGS, ext, loc);
    if (IOT.settings.theme === 'dark-mocha') IOT.settings.theme = 'dark-gold';
    if (!IOT.settings.apiTimeout || IOT.settings.apiTimeout < 180) IOT.settings.apiTimeout = 600;
  }

  function saveSettings() {
    try { localStorage.setItem('iot_v2_settings', JSON.stringify(IOT.settings)); } catch (_) {}
    try {
      var ctx = IOT.getCtx(), extRoot = (ctx && ctx.extensionSettings) || window.extension_settings;
      if (extRoot) {
        extRoot[IOT.PLUGIN_ID] = Object.assign({}, IOT.settings);
        if (ctx && typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
        else if (typeof window.saveSettingsDebounced === 'function') window.saveSettingsDebounced();
      }
    } catch (_) {}
  }

  function applyTheme(themeId) {
    var tid = themeId === 'dark-mocha' ? 'dark-gold' : themeId;
    var t = UI_THEMES.find(function (x) { return x.id === tid; }) || UI_THEMES[0];
    IOT.settings.theme = t.id;
    var root = document.getElementById('iot-root');
    if (root) root.setAttribute('data-iot-theme', t.id);
    document.documentElement.setAttribute('data-iot-theme', t.id);
    saveSettings();
  }

  /* 6. 酒馆预设/角色/面具/世界书与心语回响桥接 */
  var BRACKET_META_RE = new RegExp('\\[(?:' + ['Title', 'Seq', 'Time', 'Loc', 'Card', 'Quote', 'Bg', 'Music', 'Status'].join('\vert{}') + ')\\Vert{}[^\\]]*\\]', 'gi');

  function cleanTextByStripTags(rawStr, extraTagsStr) {
    var s = String(rawStr || '');
    var tagList = String((extraTagsStr !== undefined ? extraTagsStr : (IOT.settings && IOT.settings.stripTags)) || '')
      .split(/[,，\s]+/).map(function (t) { return t.trim().replace(/^<|>$/g, ''); }).filter(Boolean);
    tagList.forEach(function (tg) {
      var safe = tg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp('<' + safe + '(?:\\s[^>]*)?>[\\s\\S]*?<\\/' + safe + '>', 'gi'), '');
    });
    s = s.replace(BRACKET_META_RE, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    return s.trim();
  }

  function getStHeaders() {
    try {
      var ctx = IOT.getCtx();
      if (ctx && typeof ctx.getRequestHeaders === 'function') return ctx.getRequestHeaders();
      if (typeof window.getRequestHeaders === 'function') return window.getRequestHeaders();
    } catch (_) {}
    return { 'Content-Type': 'application/json' };
  }

  function getStPresetPromptItems() {
    var out = [];
    try {
      var oai = window.oai_settings || (IOT.getCtx() && IOT.getCtx().chatCompletionSettings) || {};
      var prompts = Array.isArray(oai.prompts) ? oai.prompts : Object.values(oai.prompts || {});
      prompts.forEach(function (p, idx) {
        if (!p || !p.content || p.marker) return;
        out.push({ id: String(p.identifier || ('pr_' + idx)), name: String(p.name || p.identifier || ('条目 #' + (idx + 1))), role: p.role || 'system', enabled: p.enabled !== false, content: String(p.content) });
      });
    } catch (_) {}
    return out;
  }

  function getStPersonasList() {
    var list = [];
    try {
      var pu = window.power_user || (IOT.getCtx() && IOT.getCtx().powerUserSettings) || {};
      var personas = pu.personas || {}, descs = pu.persona_descriptions || {};
      Object.keys(personas).forEach(function (k) {
        list.push({ key: k, name: String(personas[k] || k), description: String((descs[k] && descs[k].description) || '') });
      });
      if (!list.length && pu.persona_description) list.push({ key: '__current__', name: (IOT.getCtx() && IOT.getCtx().name1) || '当前面具', description: String(pu.persona_description) });
    } catch (_) {}
    return list;
  }

  async function fetchStCharactersList() {
    var ctx = IOT.getCtx();
    if (ctx && Array.isArray(ctx.characters) && ctx.characters.length) {
      return ctx.characters.map(function (c, i) { return { idx: i, name: c.name, avatar: c.avatar, bio: [c.description, c.personality, c.scenario].filter(Boolean).join('\n') }; });
    }
    try {
      var res = await fetch('/api/characters/all', { method: 'POST', headers: getStHeaders(), body: '{}' });
      if (res.ok) { var arr = await res.json(); if (Array.isArray(arr)) return arr.map(function (c, i) { return { idx: i, name: c.name, avatar: c.avatar, bio: [c.description, c.personality, c.scenario].filter(Boolean).join('\n') }; }); }
    } catch (_) {}
    return [];
  }

  async function fetchStCharacterChats(avatarFileName) {
    if (!avatarFileName) return [];
    try {
      var res = await fetch('/api/characters/chats', { method: 'POST', headers: getStHeaders(), body: JSON.stringify({ avatar_url: avatarFileName }) });
      if (res.ok) {
        var data = await res.json(), list = Array.isArray(data) ? data : Object.values(data || {});
        return list.map(function (it) { var fn = typeof it === 'string' ? it : (it.file_name || it.file_id || ''); return { fileName: String(fn).replace(/\.jsonl$/i, '') }; }).filter(function (x) { return !!x.fileName; });
      }
    } catch (_) {}
    return [];
  }

  async function fetchStBranchMessages(charName, avatarFileName, chatFileName) {
    try {
      var res = await fetch('/api/chats/get', { method: 'POST', headers: getStHeaders(), body: JSON.stringify({ ch_name: charName, file_name: String(chatFileName).replace(/\.jsonl$/i, ''), avatar_url: avatarFileName }) });
      if (res.ok) { var arr = await res.json(); if (Array.isArray(arr)) return arr.filter(function (m) { return m && (m.mes !== undefined || m.content !== undefined); }); }
    } catch (_) {}
    return [];
  }

  async function fetchAllWorldBookEntries() {
    var entries = [], ctx = IOT.getCtx();
    try {
      var charObj = ctx && ctx.characters && ctx.characterId !== undefined ? ctx.characters[ctx.characterId] : null;
      var cBook = charObj && charObj.data && charObj.data.character_book;
      if (cBook && cBook.entries) {
        (Array.isArray(cBook.entries) ? cBook.entries : Object.values(cBook.entries)).forEach(function (e, idx) {
          if (e && e.content) entries.push({ uid: 'cb_' + (e.id !== undefined ? e.id : idx), book: '角色自带书', title: e.comment || (Array.isArray(e.keys) ? e.keys.join(',') : '条目#' + idx), content: String(e.content) });
        });
      }
      var worldNames = window.world_names || (ctx && ctx.worldNames) || [];
      var targetBook = (charObj && charObj.data && charObj.data.extensions && charObj.data.extensions.world) || worldNames[0] || '';
      if (targetBook) {
        var res = await fetch('/api/worldinfo/get', { method: 'POST', headers: getStHeaders(), body: JSON.stringify({ name: targetBook }) });
        if (res.ok) {
          var wData = await res.json();
          Object.values((wData && wData.entries) || {}).forEach(function (e, idx) {
            if (e && e.content) entries.push({ uid: 'wb_' + targetBook + '_' + (e.uid !== undefined ? e.uid : idx), book: targetBook, title: e.comment || (Array.isArray(e.key) ? e.key.join(',') : '世界条目#' + idx), content: String(e.content) });
          });
        }
      }
    } catch (_) {}
    return entries;
  }

  function readHeartEchoMemoryBridge() {
    var HE = window.HeartEchoCore;
    if (!HE || typeof HE.getWorkingData !== 'function') return { available: false, memoryText: '', charBio: '', userBio: '', avatarUrl: '' };
    try {
      var d = HE.getWorkingData();
      return {
        available: true,
        memoryText: HE.buildFormattedPromptBlock ? HE.buildFormattedPromptBlock(d, false, false) : '',
        charBio: HE.getActiveCharacterBaseBio ? HE.getActiveCharacterBaseBio() : '',
        userBio: HE.getActiveUserPersonaBio ? HE.getActiveUserPersonaBio() : '',
        avatarUrl: HE.getActiveCharacterAvatarUrl ? HE.getActiveCharacterAvatarUrl() : ''
      };
    } catch (_) { return { available: false, memoryText: '', charBio: '', userBio: '', avatarUrl: '' }; }
  }

  function getActiveAvatarUrl() {
    var st = IOT.settings || {};
    if (st.overrideCharAvatar) return '/characters/' + encodeURIComponent(st.overrideCharAvatar);
    var he = readHeartEchoMemoryBridge(); if (he.avatarUrl) return he.avatarUrl;
    try { var img = document.querySelector('#chat .mes[is_user="false"] .avatar img'); if (img && img.src) return img.src; } catch (_) {}
    return '';
  }

  async function buildRoleContextBlock() {
    var st = IOT.settings || {}, ctx = IOT.getCtx(), he = readHeartEchoMemoryBridge(), parts = [];
    if (st.useCharBio !== false) {
      var cBio = '';
      if (st.overrideCharAvatar) {
        var picked = (await fetchStCharactersList()).find(function (c) { return c.avatar === st.overrideCharAvatar; });
        if (picked) cBio = '角色名：' + picked.name + '\n' + picked.bio;
      }
      if (!cBio) cBio = he.charBio;
      if (!cBio && ctx && ctx.characters && ctx.characterId !== undefined && ctx.characters[ctx.characterId]) {
        var ch = ctx.characters[ctx.characterId]; cBio = [ch.description, ch.personality, ch.scenario].filter(Boolean).join('\n');
      }
      if (cBio) parts.push('【角色人设】：\n' + cBio.slice(0, 1600));
    }
    if (st.useUserBio !== false) {
      var uBio = '';
      if (st.overridePersonaKey) {
        var pf = getStPersonasList().find(function (p) { return p.key === st.overridePersonaKey; });
        if (pf) uBio = pf.name + '：' + pf.description;
      }
      if (!uBio) uBio = he.userBio || (window.power_user && window.power_user.persona_description) || '';
      if (uBio) parts.push('【用户(User)面具】：\n' + uBio.slice(0, 700));
    }
    if (st.useHeMemory !== false && he.available && he.memoryText) parts.push('【心语回响·已总结记忆】：\n' + he.memoryText.slice(0, 2000));
    if (Array.isArray(st.selectedWorldEntries) && st.selectedWorldEntries.length) {
      parts.push('【世界书设定补充】：\n' + st.selectedWorldEntries.map(function (w) { return '· ' + w.title + '：' + String(w.content || '').slice(0, 550); }).join('\n'));
    }
    if (Array.isArray(st.selectedPresetPrompts) && st.selectedPresetPrompts.length) {
      parts.push('【附加预设文风指令】：\n' + st.selectedPresetPrompts.map(function (p) { return p.content.slice(0, 500); }).join('\n'));
    }
    var nFloors = Math.max(0, Math.min(300, Number(st.recentFloors) || 0));
    if (nFloors > 0 && ctx && Array.isArray(ctx.chat) && ctx.chat.length) {
      var slice = ctx.chat.slice(-nFloors).map(function (m) { return (m.name || (m.is_user ? 'User' : IOT.getCharName())) + '：' + cleanTextByStripTags(m.mes || m.content || '').slice(0, 420); }).join('\n');
      if (slice) parts.push('【最近 ' + nFloors + ' 楼正文】：\n' + slice);
    }
    return parts.join('\n\n');
  }

  /* 7. 全自适应三通道 AdaptiveLLM 引擎 */
  var activeLlmController = null;
  function stripReasoning(raw) {
    return String(raw || '').replace(/<(?:think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/(?:think|thinking|thought|reasoning)>/gi, '')
      .replace(/^```(?:html|markdown|md|json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  }
  function readHeartEchoApiConfig() {
    try {
      var gs = JSON.parse(localStorage.getItem('he_global_settings_v1') || 'null');
      if (gs && gs.baseUrl && gs.apiKey) return { baseUrl: gs.baseUrl, apiKey: gs.apiKey, model: gs.model || '', stream: gs.streamMode !== false, effort: gs.reasoningEffort || 'auto', timeoutSec: gs.timeoutSec || 600 };
    } catch (_) {}
    return null;
  }
  function buildCandidateEndpoints(baseUrl, suffixPath) {
    var clean = String(baseUrl || '').trim().replace(/\/+$/, ''); if (!clean) return [];
    if (/\/chat\/completions$/i.test(clean) && suffixPath.indexOf('completions') >= 0) return [clean];
    if (/\/v\d+$/i.test(clean)) return [clean + suffixPath];
    return [clean + '/v1' + suffixPath, clean + suffixPath];
  }
  async function fetchModelList(baseUrl, apiKey) {
    var urls = buildCandidateEndpoints(baseUrl, '/models');
    for (var i = 0; i < urls.length; i++) {
      try {
        var res = await fetch(urls[i], { headers: { 'Authorization': 'Bearer ' + String(apiKey || '').trim() } });
        var ct = (res.headers && res.headers.get && (res.headers.get('content-type') || '').toLowerCase()) || '';
        if (!res.ok || ct.indexOf('text/html') >= 0) continue;
        var data = await res.json(), list = Array.isArray(data && data.data) ? data.data.map(function (m) { return m.id; }).filter(Boolean) : [];
        if (list.length) return list;
      } catch (_) {}
    }
    return [];
  }
  async function callViaTavernQuiet(systemPrompt, userPrompt) {
    var ctx = IOT.getCtx() || {}, quietFn = ctx.generateQuietPrompt || window.generateQuietPrompt;
    if (typeof quietFn !== 'function') throw new Error('当前酒馆环境不支持免配置静默生成');
    return stripReasoning(await quietFn((systemPrompt ? ('【系统指令】\n' + systemPrompt + '\n\n') : '') + userPrompt, false, false));
  }
  async function askLLM(systemPrompt, userContent, imageDataUrl, onStreamProgress) {
    var st = IOT.settings || {}, useVision = !!imageDataUrl && st.visionOn && !!(st.visionUrl && st.visionKey);
    var effCfg = {
      source: useVision ? 'custom' : (st.apiSource || 'auto'),
      baseUrl: useVision ? st.visionUrl : st.apiUrl, apiKey: useVision ? st.visionKey : st.apiKey,
      model: (useVision ? st.visionModel : st.apiModel) || 'gpt-4o-mini',
      stream: st.apiStream !== false, effort: st.apiEffort || 'auto', timeoutSec: Math.max(30, Number(st.apiTimeout) || 600)
    };
    try {
      if (!imageDataUrl) {
        if (effCfg.source === 'heart_echo' || (effCfg.source === 'auto' && (!effCfg.baseUrl || !effCfg.apiKey))) {
          var heApi = readHeartEchoApiConfig();
          if (heApi) effCfg = Object.assign(effCfg, heApi); else if (effCfg.source === 'auto') return await callViaTavernQuiet(systemPrompt, userContent);
        }
        if (effCfg.source === 'tavern') return await callViaTavernQuiet(systemPrompt, userContent);
      } else if (!effCfg.baseUrl || !effCfg.apiKey) {
        var heV = readHeartEchoApiConfig(); if (heV) effCfg = Object.assign(effCfg, heV);
      }
      var endpoints = buildCandidateEndpoints(effCfg.baseUrl, '/chat/completions');
      if (!endpoints.length || !effCfg.apiKey) { IOT.toast('请先在总馆「设置」配置 API'); return null; }
      var messages = [];
      if (st.jbHeadOn && st.jbHead) messages.push({ role: 'system', content: st.jbHead });
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push(imageDataUrl ? { role: 'user', content: [{ type: 'text', text: userContent }, { type: 'image_url', image_url: { url: imageDataUrl } }] } : { role: 'user', content: userContent });
      if (st.jbTailOn && st.jbTail) messages.push({ role: 'system', content: st.jbTail });
      if (st.prefillOn && st.prefillText) messages.push({ role: 'assistant', content: st.prefillText });

      activeLlmController = new AbortController();
      var timer = setTimeout(function () { try { if (activeLlmController) activeLlmController.abort(); } catch (_) {} }, effCfg.timeoutSec * 1000);
      var tryOnce = async function (url, useStream, slim) {
        var bodyObj = { model: effCfg.model || 'gpt-4o-mini', messages: messages, stream: !!useStream };
        if (!slim && effCfg.effort && effCfg.effort !== 'auto') bodyObj.reasoning_effort = effCfg.effort;
        var res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + String(effCfg.apiKey).trim() }, body: JSON.stringify(bodyObj), signal: activeLlmController.signal });
        var ct = (res.headers && res.headers.get && (res.headers.get('content-type') || '').toLowerCase()) || '';
        if (ct.indexOf('text/html') >= 0) throw new Error('接口返回了 HTML 网页');
        if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
        var pfx = (st.prefillOn && st.prefillText) ? st.prefillText : '';
        if (!useStream || !res.body) { var j = await res.json(); return stripReasoning(pfx + ((j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '')); }
        var reader = res.body.getReader(), dec = new TextDecoder('utf-8'), buf = '', full = pfx;
        while (true) {
          var ck = await reader.read(); if (ck.done) break;
          buf += dec.decode(ck.value, { stream: true }); var lines = buf.split('\n'); buf = lines.pop() || '';
          for (var li = 0; li < lines.length; li++) {
            var ln = lines[li].trim(); if (ln.indexOf('data:') !== 0) continue;
            var pl = ln.slice(5).trim(); if (!pl || pl === '[DONE]') continue;
            try { var pr = JSON.parse(pl), dl = (pr.choices && pr.choices[0] && ((pr.choices[0].delta && pr.choices[0].delta.content) || pr.choices[0].text)) || ''; if (dl) { full += dl; if (onStreamProgress) onStreamProgress(full.length, full); } } catch (_) {}
          }
        }
        if (!full.trim()) throw new Error('EMPTY_STREAM');
        return stripReasoning(full);
      };
      try {
        var lastErr = null;
        for (var u = 0; u < endpoints.length; u++) {
          try { return await tryOnce(endpoints[u], effCfg.stream, false); } catch (e1) {
            lastErr = e1; if (activeLlmController.signal.aborted) throw new Error('请求超时或取消');
            if (e1.status === 400) { try { return await tryOnce(endpoints[u], effCfg.stream, true); } catch (e2) { lastErr = e2; } }
            if (effCfg.stream) { try { return await tryOnce(endpoints[u], false, true); } catch (e3) { lastErr = e3; } }
          }
        }
        throw lastErr || new Error('API 未响应');
      } finally { clearTimeout(timer); activeLlmController = null; }
    } catch (err) { IOT.toast('AI 提示：' + String(err.message || err).slice(0, 36), 3000); return null; }
  }
  function abortLLM() { try { if (activeLlmController) activeLlmController.abort(); } catch (_) {} }

  /* 8. 多线路搜歌、时间轴歌词、自定义环境音与真人 TTS */
  var METING_ENDPOINTS = ['https://api.injahow.cn/meting/', 'https://meting.qjqq.cn/', 'https://api.i-meto.com/meting/api', 'https://meting-api.vercel.app/api'];
  async function queryMetingMultiNode(type, idOrKeyword) {
    var custom = (IOT.settings && IOT.settings.customMetingApi || '').trim();
    var nodes = custom ? [custom].concat(METING_ENDPOINTS) : METING_ENDPOINTS;
    for (var i = 0; i < nodes.length; i++) {
      var ctrl = new AbortController(), tm = setTimeout(function () { ctrl.abort(); }, 6500);
      try {
        var sep = nodes[i].indexOf('?') >= 0 ? '&' : '?';
        var res = await fetch(nodes[i] + sep + 'server=netease&type=' + type + '&id=' + encodeURIComponent(idOrKeyword), { signal: ctrl.signal });
        clearTimeout(tm); if (!res.ok) continue;
        if (type === 'lrc') { var lt = await res.text(); if (lt && lt.indexOf('[') >= 0) return lt; continue; }
        var list = await res.json();
        if (Array.isArray(list) && list.length) {
          return list.map(function (it, idx) {
            var sidM = String(it.url || '').match(/id=(\d+)/);
            return { id: 'ne_' + (it.id || (sidM && sidM[1]) || (Date.now() + '_' + idx)), songId: String(it.id || (sidM && sidM[1]) || ''), title: it.name || it.title || '未知曲目', artist: it.artist || it.author || '未知歌手', url: it.url || '', pic: it.pic || it.cover || '', lrcUrl: it.lrc || '' };
          }).filter(function (x) { return !!x.url; });
        }
      } catch (_) { clearTimeout(tm); }
    }
    return type === 'lrc' ? '' : [];
  }

  function parseLrcLines(lrcStr) {
    var out = [];
    String(lrcStr || '').split(/\r?\n/).forEach(function (ln) {
      var re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, m, times = [];
      while ((m = re.exec(ln)) !== null) times.push(Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / (m[3].length === 3 ? 1000 : 100) : 0));
      var text = ln.replace(/\[[^\]]+\]/g, '').trim();
      if (text && times.length) times.forEach(function (t) { out.push({ time: t, text: text }); });
    });
    return out.sort(function (a, b) { return a.time - b.time; });
  }

  async function fetchTrackLrc(track) {
    if (!track) return [];
    if (track.lrcText) return parseLrcLines(track.lrcText);
    if (track.lrcUrl) { try { var r = await fetch(track.lrcUrl); if (r.ok) { var t = await r.text(); if (t && t.indexOf('[') >= 0) return parseLrcLines(t); } } catch (_) {} }
    if (track.songId) { var raw = await queryMetingMultiNode('lrc', track.songId); if (raw) return parseLrcLines(raw); }
    return [];
  }

  var noiseAudioEl = null, activeNoiseOn = false;
  function toggleCustomAmbientAudio() {
    if (noiseAudioEl) { try { noiseAudioEl.pause(); } catch (_) {} noiseAudioEl = null; }
    if (activeNoiseOn) { activeNoiseOn = false; return false; }
    var u = IOT.settings && IOT.settings.customNoiseUrl;
    if (!u) { IOT.toast('请先在总馆「设置 -> TTS与音频」填入你喜欢的环境音 MP3 链接'); return false; }
    noiseAudioEl = new Audio(u); noiseAudioEl.loop = true; noiseAudioEl.volume = 0.36;
    noiseAudioEl.play().catch(function () {}); activeNoiseOn = true; return true;
  }

  function getSystemVoices() { try { return (window.speechSynthesis && window.speechSynthesis.getVoices()) || []; } catch (_) { return []; } }
  async function fetchOpenAiTtsBlobUrl(text) {
    var st = IOT.settings || {}, base = String(st.ttsApiUrl || st.apiUrl || '').trim().replace(/\/+$/, ''), key = String(st.ttsApiKey || st.apiKey || '').trim();
    if (!base || !key) throw new Error('未填真人 TTS 地址与 Key');
    var url = /\/audio\/speech$/i.test(base) ? base : (/\/v1$/i.test(base) ? (base + '/audio/speech') : (base + '/v1/audio/speech'));
    var res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key }, body: JSON.stringify({ model: st.ttsApiModel || 'tts-1', voice: st.ttsApiVoice || 'nova', input: String(text || '').slice(0, 2400), speed: Number(st.ttsRate) || 1.0 }) });
    if (!res.ok) throw new Error('TTS HTTP ' + res.status);
    return URL.createObjectURL(await res.blob());
  }

  /* 9. ★ 终极验证版：双轴分解原生 CSS @keyframes 硬件合成粒子引擎（电脑端零主线程重绘零卡顿，圆润樱花绝不变牙签！） */
  var SmoothAmbientFx = (function () {
    var spriteCache = new Map(), activeStage = null, cssReady = false;
    function ensureCss() {
      if (cssReady && document.getElementById('iot-native-gpu-fx-style')) return;
      cssReady = true;
      var st = document.getElementById('iot-native-gpu-fx-style');
      if (!st) { st = document.createElement('style'); st.id = 'iot-native-gpu-fx-style'; (document.head || document.documentElement).appendChild(st); }
      st.textContent =
        '.iot-fx-gpu-stage{position:absolute !important;inset:0 !important;width:100% !important;height:100% !important;overflow:hidden !important;pointer-events:none !important;z-index:7 !important;contain:strict !important;transform:translateZ(0) !important;}' +
        '@keyframes iot-gpu-fall{0%{transform:translate3d(0px,-52px,0);opacity:0;}7%{opacity:var(--iot-op,0.85);}93%{opacity:var(--iot-op,0.85);}100%{transform:translate3d(var(--iot-dx,40px),var(--iot-dy,820px),0);opacity:0;}}' +
        '@keyframes iot-gpu-rise{0%{transform:translate3d(0px,var(--iot-dy,820px),0);opacity:0;}12%{opacity:var(--iot-op,0.78);}88%{opacity:var(--iot-op,0.78);}100%{transform:translate3d(var(--iot-dx,30px),-36px,0);opacity:0;}}' +
        '@keyframes iot-gpu-sway-petal{0%{transform:translate3d(var(--iot-sw-neg,-22px),0,0) rotate(var(--iot-r1,-32deg)) scale(0.56,0.90);}100%{transform:translate3d(var(--iot-sw,22px),0,0) rotate(var(--iot-r2,36deg)) scale(1,1);}}' +
        '@keyframes iot-gpu-sway-snow{0%{transform:translate3d(var(--iot-sw-neg,-20px),0,0) rotate(-25deg) scale(1,0.84);}100%{transform:translate3d(var(--iot-sw,20px),0,0) rotate(25deg) scale(0.94,0.88);}}' +
        '@keyframes iot-gpu-breathe-dust{0%{transform:translate3d(var(--iot-sw-neg,-14px),0,0) scale(0.72);opacity:0.22;}100%{transform:translate3d(var(--iot-sw,14px),0,0) scale(1.12);opacity:1;}}';
    }
    function makePng(sz, fn) { var c = document.createElement('canvas'); c.width = sz; c.height = sz; var g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; fn(g, sz); return c.toDataURL('image/png'); }
    function getBakedUrls(mode, accentHex, isDark) {
      var key = mode + '_' + accentHex + '_' + (isDark ? '1' : '0');
      if (spriteCache.has(key)) return spriteCache.get(key);
      var urls = [];
      if (mode === 'petals') {
        urls = [{ b: 0, n: 0.72, w: 0.82, bl: 0 }, { b: 0.16, n: 0.66, w: 0.74, bl: 0 }, { b: -0.14, n: 0.76, w: 0.88, bl: 0 }, { b: 0.08, n: 0.70, w: 0.85, bl: 2.8 }].map(function (v) {
          return makePng(68, function (g, s) {
            var r = 21, bx = r * v.b; g.translate(s / 2, s / 2);
            if (v.bl > 0) { try { g.filter = 'blur(' + v.bl + 'px)'; } catch (_) {} }
            g.beginPath(); g.moveTo(bx * 0.3, r);
            g.bezierCurveTo(-r * v.w + bx, r * 0.44, -r * (v.w + 0.10) + bx, -r * 0.56, -r * 0.24 + bx, -r);
            g.quadraticCurveTo(bx, -r * v.n, r * 0.24 + bx, -r);
            g.bezierCurveTo(r * (v.w + 0.10) + bx, -r * 0.56, r * v.w + bx, r * 0.44, bx * 0.3, r); g.closePath();
            var gr = g.createRadialGradient(bx * 0.3, r * 0.62, r * 0.06, bx * 0.2, -r * 0.1, r * 1.55);
            gr.addColorStop(0, hexToRgbaStr(accentHex, isDark ? 0.90 : 0.78));
            gr.addColorStop(0.5, isDark ? 'rgba(255,224,234,0.60)' : hexToRgbaStr(accentHex, 0.38));
            gr.addColorStop(1, 'rgba(255,246,249,0.13)'); g.fillStyle = gr; g.fill();
            if (!v.bl) {
              g.strokeStyle = isDark ? 'rgba(255,245,248,0.28)' : 'rgba(255,255,255,0.55)'; g.lineWidth = 0.75; g.stroke();
              g.beginPath(); g.moveTo(bx * 0.3, r * 0.76); g.quadraticCurveTo(-r * 0.14 + bx, 0, -r * 0.18 + bx, -r * 0.54);
              g.moveTo(bx * 0.3, r * 0.76); g.quadraticCurveTo(r * 0.14 + bx, 0, r * 0.18 + bx, -r * 0.54);
              g.strokeStyle = isDark ? 'rgba(255,240,245,0.18)' : 'rgba(255,255,255,0.40)'; g.lineWidth = 0.6; g.stroke();
            }
          });
        });
      } else if (mode === 'bigsnow') {
        var far = makePng(32, function (g, s) { var gr = g.createRadialGradient(16, 16, 0.5, 16, 16, 11); gr.addColorStop(0, hexToRgbaStr(accentHex, 0.95)); gr.addColorStop(1, hexToRgbaStr(accentHex, 0)); g.fillStyle = gr; g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill(); });
        var mid = makePng(68, function (g, s) {
          g.translate(s / 2, s / 2);
          [[0, 0, 16], [-5, -3.2, 11.5], [5.5, -2.2, 11], [1, 5, 11.5]].forEach(function (a, idx) {
            var gr = g.createRadialGradient(a[0] - 1.5, a[1] - 1.5, 1, a[0], a[1], a[2]);
            gr.addColorStop(0, hexToRgbaStr(accentHex, idx === 0 ? 0.98 : 0.78)); gr.addColorStop(0.55, hexToRgbaStr(accentHex, 0.52)); gr.addColorStop(1, hexToRgbaStr(accentHex, 0));
            g.fillStyle = gr; g.beginPath(); g.arc(a[0], a[1], a[2], 0, Math.PI * 2); g.fill();
          });
        });
        var near = makePng(72, function (g, s) { var gr = g.createRadialGradient(36, 36, 2, 36, 36, 30); gr.addColorStop(0, hexToRgbaStr(accentHex, isDark ? 0.52 : 0.72)); gr.addColorStop(1, hexToRgbaStr(accentHex, 0)); g.fillStyle = gr; g.beginPath(); g.arc(36, 36, 30, 0, Math.PI * 2); g.fill(); });
        urls = [far, mid, near];
      } else if (mode === 'rain') {
        urls = [makePng(64, function (g) { var gr = g.createLinearGradient(36, 4, 24, 58); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.75, hexToRgbaStr(accentHex, 0.44)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = gr; g.lineWidth = 1.65; g.lineCap = 'round'; g.beginPath(); g.moveTo(36, 4); g.lineTo(24, 58); g.stroke(); })];
      } else {
        urls = [makePng(44, function (g, s) { var gr = g.createRadialGradient(22, 22, 0.5, 22, 22, 18); gr.addColorStop(0, 'rgba(255,252,240,0.96)'); gr.addColorStop(0.42, hexToRgbaStr(accentHex, 0.36)); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(22, 22, 18, 0, Math.PI * 2); g.fill(); })];
      }
      if (spriteCache.size > 24) spriteCache.clear();
      spriteCache.set(key, urls); return urls;
    }
    function stop() { if (activeStage) { activeStage.innerHTML = ''; activeStage.style.display = 'none'; } }
    function start(hostEl, rawId, accentHex, isDark) {
      ensureCss(); stop();
      var effectId = rawId === 'sakura' ? 'petals' : (rawId === 'snow' ? 'bigsnow' : rawId);
      if (!hostEl || !effectId || effectId === 'none' || effectId === 'off') return;
      var container = (hostEl.tagName && hostEl.tagName.toLowerCase() === 'canvas') ? (hostEl.style.display = 'none', hostEl.parentElement) : hostEl;
      if (!container) return;
      var stage = container.querySelector('.iot-fx-gpu-stage');
      if (!stage) { stage = document.createElement('div'); stage.className = 'iot-fx-gpu-stage'; container.appendChild(stage); }
      stage.innerHTML = ''; stage.style.display = 'block'; activeStage = stage;
      var h = Math.max(460, container.clientHeight || Math.round((window.innerHeight || 780) * 0.92));
      var urls = getBakedUrls(effectId, accentHex || '#f49db2', !!isDark);
      var total = ({ petals: 18, bigsnow: 24, rain: 30, dust: 20 })[effectId] || 18;
      var frag = document.createDocumentFragment();
      for (var i = 0; i < total; i++) {
        var layer = i < 3 ? 2 : (i < 10 ? 0 : 1), dSc = layer === 2 ? 1.75 : (layer === 0 ? 0.60 : 1.0);
        var outer = document.createElement('div'), inner = document.createElement('div');
        if (effectId === 'rain') {
          var isFar = i < 13, szR = Math.round(isFar ? (26 + Math.random() * 10) : (42 + Math.random() * 18));
          outer.style.cssText = 'position:absolute !important;top:0 !important;left:' + (Math.random() * 108 - 2).toFixed(1) + '% !important;width:' + szR + 'px !important;height:' + szR + 'px !important;background:url("' + urls[0] + '") center/contain no-repeat !important;--iot-dx:-135px;--iot-dy:' + (h + 65) + 'px;--iot-op:' + (isFar ? 0.48 : 0.85) + ';animation:iot-gpu-fall ' + (isFar ? (1.05 + Math.random() * 0.35) : (0.68 + Math.random() * 0.22)).toFixed(2) + 's linear ' + (-Math.random() * 1.4).toFixed(2) + 's infinite !important;will-change:transform,opacity !important;';
          frag.appendChild(outer); continue;
        }
        if (effectId === 'dust') {
          var szD = Math.round((layer === 2 ? 26 : (layer === 0 ? 9 : 15)) * (0.85 + Math.random() * 0.4)), swD = Math.round(10 + Math.random() * 16);
          outer.style.cssText = 'position:absolute !important;top:0 !important;left:' + (4 + Math.random() * 90).toFixed(1) + '% !important;width:' + szD + 'px !important;height:' + szD + 'px !important;--iot-dx:' + Math.round((Math.random() - 0.5) * 70) + 'px;--iot-dy:' + (h + 25) + 'px;--iot-op:' + (layer === 2 ? 0.36 : (layer === 0 ? 0.50 : 0.85)) + ';animation:iot-gpu-rise ' + (9.5 + Math.random() * 5).toFixed(2) + 's linear ' + (-Math.random() * 14).toFixed(2) + 's infinite !important;will-change:transform,opacity !important;';
          inner.style.cssText = 'width:100% !important;height:100% !important;background:url("' + urls[0] + '") center/contain no-repeat !important;--iot-sw:' + swD + 'px;--iot-sw-neg:' + (-swD) + 'px;animation:iot-gpu-breathe-dust ' + (2.4 + Math.random() * 1.8).toFixed(2) + 's ease-in-out ' + (-Math.random() * 3).toFixed(2) + 's infinite alternate !important;will-change:transform,opacity !important;';
          outer.appendChild(inner); frag.appendChild(outer); continue;
        }
        var isP = effectId === 'petals', sz = isP ? Math.round((19 + Math.random() * 10) * dSc) : Math.round(layer === 2 ? (34 + Math.random() * 14) : (layer === 0 ? (10 + Math.random() * 6) : (20 + Math.random() * 11)));
        var spUrl = isP ? (urls[layer === 2 ? 3 : (i % 3)] || urls[0]) : (urls[layer] || urls[1]);
        var spSc = layer === 2 ? 0.76 : (layer === 0 ? 1.38 : 1.0), sw = Math.round((16 + Math.random() * 20) * (layer === 0 ? 0.65 : 1.0));
        outer.style.cssText = 'position:absolute !important;top:0 !important;left:' + (Math.random() * 98 - 2).toFixed(1) + '% !important;width:' + sz + 'px !important;height:' + sz + 'px !important;--iot-dx:' + Math.round(isP ? (35 + Math.random() * 80) : ((Math.random() - 0.5) * 75)) + 'px;--iot-dy:' + (h + 60) + 'px;--iot-op:' + (isP ? (layer === 2 ? 0.44 : (layer === 0 ? 0.56 : 0.90)) : (layer === 2 ? 0.65 : (layer === 0 ? 0.70 : 0.95))) + ';animation:iot-gpu-fall ' + ((isP ? (7.8 + Math.random() * 3.4) : (9.0 + Math.random() * 4.0)) * spSc).toFixed(2) + 's linear ' + (-Math.random() * 13).toFixed(2) + 's infinite !important;will-change:transform,opacity !important;';
        inner.style.cssText = 'width:100% !important;height:100% !important;background:url("' + spUrl + '") center/contain no-repeat !important;--iot-sw:' + sw + 'px;--iot-sw-neg:' + (-sw) + 'px;--iot-r1:' + Math.round(-25 - Math.random() * 35) + 'deg;--iot-r2:' + Math.round(25 + Math.random() * 40) + 'deg;animation:' + (isP ? 'iot-gpu-sway-petal' : 'iot-gpu-sway-snow') + ' ' + (2.3 + Math.random() * 1.6).toFixed(2) + 's ease-in-out ' + (-Math.random() * 4).toFixed(2) + 's infinite alternate !important;will-change:transform !important;';
        outer.appendChild(inner); frag.appendChild(outer);
      }
      stage.appendChild(frag);
    }
    return { start: start, stop: stop };
  })();

  /* 10. 图片压缩、贴纸抠底描边、原画十色精准染色器与 Portal 下拉 */
  function loadImageForCanvas(urlStr) {
    return new Promise(async function (resolve, reject) {
      if (!urlStr) { reject(new Error('empty')); return; }
      var finalSrc = urlStr;
      if (urlStr.indexOf('data:') !== 0) {
        try { var res = await fetch(urlStr); if (res.ok) { var blob = await res.blob(); finalSrc = await new Promise(function (r2, j2) { var fr = new FileReader(); fr.onload = function () { r2(String(fr.result)); }; fr.onerror = j2; fr.readAsDataURL(blob); }); } } catch (_) {}
      }
      var im = new Image(); im.onload = function () { resolve(im); }; im.onerror = reject; im.src = finalSrc;
    });
  }

  function compressVisualFileToDataUrl(file, maxW, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('no file')); return; }
      var mw = maxW || 1600, q = quality || 0.94, reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        var img = new Image(); img.onerror = reject;
        img.onload = function () {
          var w = img.naturalWidth || img.width || 600, h = img.naturalHeight || img.height || 600;
          if (w > mw) { h = Math.max(32, Math.round(h * (mw / w))); w = mw; }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          var c2d = cv.getContext('2d'); c2d.imageSmoothingEnabled = true; c2d.imageSmoothingQuality = 'high';
          c2d.drawImage(img, 0, 0, w, h);
          resolve(/image\/png/i.test(file.type) ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', q));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  async function cutoutStickerBgAndBorder(srcUrl, doRemoveBg, addWhiteOutline) {
    var img = await loadImageForCanvas(srcUrl);
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, sc = iw > 560 ? (560 / iw) : 1;
    var w = Math.max(24, Math.round(iw * sc)), h = Math.max(24, Math.round(ih * sc)), pad = addWhiteOutline ? 14 : 2;
    var tw = w + pad * 2, th = h + pad * 2, cutCv = document.createElement('canvas'); cutCv.width = tw; cutCv.height = th;
    var ctx = cutCv.getContext('2d'); ctx.drawImage(img, pad, pad, w, h);
    if (doRemoveBg) {
      var idata = ctx.getImageData(0, 0, tw, th), px = idata.data, cIdx = (pad * tw + pad) * 4;
      var bgR = px[cIdx], bgG = px[cIdx + 1], bgB = px[cIdx + 2], visited = new Uint8Array(tw * th), queue = [];
      for (var x = 0; x < tw; x++) queue.push(x, (th - 1) * tw + x, pad * tw + x, (th - 1 - pad) * tw + x);
      for (var y = 0; y < th; y++) queue.push(y * tw, y * tw + tw - 1, y * tw + pad, y * tw + tw - 1 - pad);
      while (queue.length) {
        var idx = queue.pop(); if (idx < 0 || idx >= tw * th || visited[idx]) continue;
        visited[idx] = 1; var p = idx * 4;
        if (px[p + 3] === 0 || (Math.abs(px[p] - bgR) + Math.abs(px[p + 1] - bgG) + Math.abs(px[p + 2] - bgB) <= 58)) {
          px[p + 3] = 0; var cx = idx % tw, cy = Math.floor(idx / tw);
          if (cx > 0) queue.push(idx - 1); if (cx < tw - 1) queue.push(idx + 1);
          if (cy > 0) queue.push(idx - tw); if (cy < th - 1) queue.push(idx + tw);
        }
      }
      ctx.putImageData(idata, 0, 0);
    }
    if (!addWhiteOutline) return cutCv.toDataURL('image/png');
    var sil = document.createElement('canvas'); sil.width = tw; sil.height = th;
    var sCtx = sil.getContext('2d'); sCtx.drawImage(cutCv, 0, 0); sCtx.globalCompositeOperation = 'source-in'; sCtx.fillStyle = '#ffffff'; sCtx.fillRect(0, 0, tw, th);
    var outCv = document.createElement('canvas'); outCv.width = tw; outCv.height = th; var oCtx = outCv.getContext('2d');
    oCtx.save(); oCtx.shadowColor = 'rgba(0,0,0,0.28)'; oCtx.shadowBlur = 6; oCtx.shadowOffsetY = 2;
    for (var a = 0; a < 16; a++) { var ang = (a / 16) * Math.PI * 2; oCtx.drawImage(sil, Math.cos(ang) * 5.5, Math.sin(ang) * 5.5); }
    oCtx.restore(); oCtx.drawImage(cutCv, 0, 0);
    return outCv.toDataURL('image/png');
  }

  var recolorMemo = {};
  async function recolorPixelIconDataUrl(pngUrl, targetColorStr) {
    if (!pngUrl) return '';
    var normHex = anyColorToHex(targetColorStr, '#d9b382');
    var key = pngUrl.slice(-48) + '::' + normHex;
    if (recolorMemo[key]) return recolorMemo[key];
    var img = await loadImageForCanvas(pngUrl), cv = document.createElement('canvas');
    cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
    var ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    var imgData = ctx.getImageData(0, 0, cv.width, cv.height), d = imgData.data;
    var targetHsl = hexToHsl(normHex), w = cv.width, h = cv.height;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4; if (d[idx + 3] < 12) continue;
        if (x < 4 || x >= w - 4 || y < 3 || y >= h - 3) { d[idx + 3] = 0; continue; }
        var r = d[idx] / 255, g = d[idx + 1] / 255, b = d[idx + 2] / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min, l = (max + min) / 2;
        var sat = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
        if (sat < 0.12 || l < 0.08 || l > 0.94) continue;
        var blendedSat = Math.min(95, Math.round(sat * 100 * 0.22 + targetHsl.s * 0.78));
        var num = parseInt(hslToHex(targetHsl.h, blendedSat, Math.round(l * 100)).slice(1), 16);
        d[idx] = (num >> 16) & 255; d[idx + 1] = (num >> 8) & 255; d[idx + 2] = num & 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    var out = cv.toDataURL('image/png'); recolorMemo[key] = out; return out;
  }

  async function sliceSixGridSpriteSheetToIconsJs(file) {
    var dataUrl = await compressVisualFileToDataUrl(file, 1280, 0.98), img = await loadImageForCanvas(dataUrl);
    var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    var boxes = [
      { id: 'pictionary', x: 0.105, y: 0.132, w: 0.315, h: 0.142 }, { id: 'cojournal', x: 0.580, y: 0.132, w: 0.320, h: 0.142 },
      { id: 'secret', x: 0.110, y: 0.384, w: 0.310, h: 0.142 },     { id: 'bubble', x: 0.580, y: 0.384, w: 0.320, h: 0.142 },
      { id: 'moment', x: 0.105, y: 0.628, w: 0.315, h: 0.145 },     { id: 'fortune', x: 0.578, y: 0.622, w: 0.325, h: 0.150 }
    ];
    var resultAssets = {};
    boxes.forEach(function (bx) {
      var sx = Math.round(bx.x * W), sy = Math.round(bx.y * H), sw = Math.round(bx.w * W), sh = Math.round(bx.h * H);
      var tw = 200, th = Math.round(200 * (sh / Math.max(1, sw))), cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
      var ctx = cv.getContext('2d'); ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
      var idata = ctx.getImageData(0, 0, tw, th), px = idata.data, bgR = px[12], bgG = px[13], bgB = px[14];
      var visited = new Uint8Array(tw * th), queue = [];
      for (var x = 0; x < tw; x++) queue.push(x, (th - 1) * tw + x);
      for (var y = 0; y < th; y++) queue.push(y * tw, y * tw + tw - 1);
      while (queue.length) {
        var idx = queue.pop(); if (idx < 0 || idx >= tw * th || visited[idx]) continue;
        visited[idx] = 1; var p = idx * 4;
        if (Math.abs(px[p] - bgR) + Math.abs(px[p + 1] - bgG) + Math.abs(px[p + 2] - bgB) <= 52) {
          px[p + 3] = 0; var cx = idx % tw, cy = Math.floor(idx / tw);
          if (cx > 0) queue.push(idx - 1); if (cx < tw - 1) queue.push(idx + 1);
          if (cy > 0) queue.push(idx - tw); if (cy < th - 1) queue.push(idx + tw);
        }
      }
      ctx.putImageData(idata, 0, 0); resultAssets[bx.id] = cv.toDataURL('image/png');
    });
    mem.customIcons = resultAssets; IOT.iconAssets = resultAssets; recolorMemo = {};
    await idbPut('custom_icons_v2', resultAssets);
    var blob = new Blob(['window.IOT_ICON_ASSETS = ' + JSON.stringify(resultAssets, null, 2) + ';\n'], { type: 'application/javascript' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'iot_icons.js'; a.click();
    return resultAssets;
  }

  var activeDdOwner = null;
  function closePortalMenu() { var pm = document.getElementById('iot-portal-dd-menu'); if (pm) pm.classList.remove('is-open'); activeDdOwner = null; }
  function createSearchDropdown(options, currentVal, onSelect, placeholder) {
    var wrap = document.createElement('div'); wrap.className = 'iot-custom-dd';
    var curOpt = options.find(function (o) { return String(o.value) === String(currentVal); }) || options[0] || { label: placeholder || '选择', value: '' };
    wrap.innerHTML = '<button type="button" class="iot-custom-dd-btn"><span class="iot-dd-label" style="overflow:hidden;text-overflow:ellipsis;">' + IOT.esc(curOpt.short || curOpt.label) + '</span>' + IOT.svg('down', 12) + '</button>';
    var btn = wrap.querySelector('.iot-custom-dd-btn');
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var pm = document.getElementById('iot-portal-dd-menu');
      if (!pm) { pm = document.createElement('div'); pm.id = 'iot-portal-dd-menu'; document.getElementById('iot-root').appendChild(pm); }
      if (pm.classList.contains('is-open') && activeDdOwner === btn) { closePortalMenu(); return; }
      activeDdOwner = btn;
      pm.innerHTML = (options.length > 6 ? '<input type="text" class="iot-input iot-pdd-q" style="height:28px;width:100%;margin-bottom:4px;flex-shrink:0;" placeholder="搜索选项..."/>' : '') + '<div class="iot-pdd-list" style="display:flex;flex-direction:column;gap:2px;overflow-y:auto;"></div>';
      var listBox = pm.querySelector('.iot-pdd-list'), qInp = pm.querySelector('.iot-pdd-q');
      function paintOpts(kw) {
        var q = String(kw || '').toLowerCase();
        listBox.innerHTML = options.filter(function (o) { return !q || String(o.label).toLowerCase().indexOf(q) >= 0; }).map(function (o) {
          var on = String(o.value) === String(currentVal) ? ' is-on' : '';
          var ff = o.fontStack ? (' style="font-family:' + o.fontStack.replace(/"/g, "'") + ';"') : '';
          return '<button type="button" class="iot-custom-dd-opt' + on + '" data-pval="' + IOT.esc(o.value) + '"' + ff + '><span>' + IOT.esc(o.label) + '</span>' +
            (o.swatch ? '<span style="width:13px;height:13px;border-radius:50%;background:' + IOT.esc(o.swatch) + ';border:1px solid rgba(255,255,255,0.45);flex-shrink:0;"></span>' : '') + '</button>';
        }).join('');
      }
      paintOpts(''); pm.classList.add('is-open');
      var br = btn.getBoundingClientRect(), mw = Math.max(216, br.width); pm.style.width = mw + 'px';
      var mh = Math.min(260, pm.offsetHeight || 220), openUp = (window.innerHeight - br.bottom < mh + 16) && (br.top > mh);
      pm.style.left = IOT.clamp(br.left, 8, Math.max(8, window.innerWidth - mw - 8)) + 'px';
      pm.style.top = (openUp ? Math.max(8, br.top - mh - 6) : Math.min(window.innerHeight - mh - 8, br.bottom + 5)) + 'px';
      if (qInp) { qInp.onclick = function (ev) { ev.stopPropagation(); }; qInp.oninput = function () { paintOpts(qInp.value); }; }
      listBox.onclick = function (ev) {
        ev.stopPropagation(); var ob = ev.target.closest('[data-pval]'); if (!ob) return;
        currentVal = ob.getAttribute('data-pval');
        var found = options.find(function (o) { return String(o.value) === String(currentVal); });
        wrap.querySelector('.iot-dd-label').textContent = found ? (found.short || found.label) : currentVal;
        closePortalMenu(); if (onSelect) onSelect(currentVal, found);
      };
    });
    return wrap;
  }

  document.addEventListener('click', function (e) { if (!e.target.closest('#iot-portal-dd-menu') && !e.target.closest('.iot-custom-dd-btn')) closePortalMenu(); });

  async function init() {
    loadSettings();
    try { var uf = JSON.parse(localStorage.getItem('iot_v2_fonts') || '[]'); if (Array.isArray(uf)) userFonts = uf; } catch (_) {}
    mem.vault = (await idbGet('items_v1')) || [];
    mem.studios = (await idbGet('studios_v2')) || [];
    mem.collections = (await idbGet('collections_v2')) || mem.collections;
    mem.books = (await idbGet('books_v2')) || [];
    mem.wallpapers = (await idbGet('wallpapers_v2')) || [];
    var savedAlbums = await idbGet('music_albums_v2');
    if (Array.isArray(savedAlbums) && savedAlbums.length) mem.musicAlbums = savedAlbums;
    mem.customIcons = await idbGet('custom_icons_v2');
    if (!IOT.iconAssets && mem.customIcons) IOT.iconAssets = mem.customIcons;
    ['chuxia', 'mingchao', 'oldsong', 'kaiti', 'xieyi', 'zhimang'].forEach(ensureCloudFontLoaded);
  }

  IOT.data = {
    init: init, UI_THEMES: UI_THEMES, BUILTIN_FONTS: BUILTIN_FONTS, PAPER_PALETTES: PAPER_PALETTES,
    STUDIO_TEMPLATES: STUDIO_TEMPLATES, CANVAS_RATIOS: CANVAS_RATIOS,
    applyTheme: applyTheme, saveSettings: saveSettings, getAllFonts: getAllFonts, getFontById: getFontById,
    ensureCloudFontLoaded: ensureCloudFontLoaded, activateAllStageFontGlyphs: activateAllStageFontGlyphs, addUserFont: addUserFont,
    anyColorToHex: anyColorToHex, hexToRgbaStr: hexToRgbaStr, hslToHex: hslToHex, hexToHsl: hexToHsl, buildSmartPaletteFromPaperHex: buildSmartPaletteFromPaperHex,
    cleanTextByStripTags: cleanTextByStripTags, fetchStCharactersList: fetchStCharactersList, fetchStCharacterChats: fetchStCharacterChats,
    fetchStBranchMessages: fetchStBranchMessages, getStPersonasList: getStPersonasList, getStPresetPromptItems: getStPresetPromptItems,
    fetchAllWorldBookEntries: fetchAllWorldBookEntries, readHeartEchoMemoryBridge: readHeartEchoMemoryBridge, readHeartEchoApiConfig: readHeartEchoApiConfig,
    buildRoleContextBlock: buildRoleContextBlock, getActiveAvatarUrl: getActiveAvatarUrl, fetchModelList: fetchModelList, askLLM: askLLM, abortLLM: abortLLM,
    searchMusicOnline: function (kw) { return queryMetingMultiNode('search', kw); },
    parseMusicLinkOrPlaylist: async function (raw) {
      var s = String(raw || '').trim();
      if (/\.(mp3|flac|wav|ogg|m4a)(\?.*)?$/i.test(s)) return [{ id: 'url_' + Date.now(), title: decodeURIComponent(s.split('/').pop().split('?')[0]), artist: '直链音频', url: s, pic: '' }];
      var plM = s.match(/playlist(?:\?id=|\/)(\d+)/i) || (/^\d{6,15}$/.test(s) ? [s, s] : null);
      if (plM && plM[1]) return await queryMetingMultiNode('playlist', plM[1]);
      var sgM = s.match(/song(?:\?id=|\/)(\d+)/i);
      if (sgM && sgM[1]) return await queryMetingMultiNode('song', sgM[1]);
      return await queryMetingMultiNode('search', s);
    },
    fetchTrackLrc: fetchTrackLrc, parseLrcLines: parseLrcLines,
    toggleCustomAmbientAudio: toggleCustomAmbientAudio, isAmbientPlaying: function () { return activeNoiseOn; },
    SmoothAmbientFx: SmoothAmbientFx, getSystemVoices: getSystemVoices, fetchOpenAiTtsBlobUrl: fetchOpenAiTtsBlobUrl,
    loadImageForCanvas: loadImageForCanvas, compressVisualFileToDataUrl: compressVisualFileToDataUrl,
    cutoutStickerBgAndBorder: cutoutStickerBgAndBorder, recolorPixelIconDataUrl: recolorPixelIconDataUrl, sliceSixGridSpriteSheetToIconsJs: sliceSixGridSpriteSheetToIconsJs,
    createSearchDropdown: createSearchDropdown, closePortalMenu: closePortalMenu,
    getVault: function () { return mem.vault.slice(); }, saveVaultAsync: async function (a) { mem.vault = a.slice(); return await idbPut('items_v1', mem.vault); },
    getStudios: function () { return mem.studios.slice(); }, saveStudiosAsync: async function (a) { mem.studios = a.slice(); return await idbPut('studios_v2', mem.studios); },
    getCollections: function () { return mem.collections.slice(); }, saveCollectionsAsync: async function (a) { mem.collections = a.slice(); return await idbPut('collections_v2', mem.collections); },
    getBooks: function () { return mem.books.slice(); }, saveBooksAsync: async function (a) { mem.books = a.slice(); return await idbPut('books_v2', mem.books); },
    getWallpapers: function () { return mem.wallpapers.slice(); }, saveWallpapersAsync: async function (a) { mem.wallpapers = a.slice(); return await idbPut('wallpapers_v2', mem.wallpapers); },
    getMusicAlbums: function () { return JSON.parse(JSON.stringify(mem.musicAlbums)); }, saveMusicAlbumsAsync: async function (a) { mem.musicAlbums = JSON.parse(JSON.stringify(a)); return await idbPut('music_albums_v2', mem.musicAlbums); }
  };

})();
