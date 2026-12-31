(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  /* 1. 11 套全色相高定主题（含鎏金、翡翠青、星夜蓝、雾霾紫、朱砂，游戏图标随主题彻底换色） */
  var UI_THEMES = [
    { id: 'dark-mocha',     name: '夜 · 摩卡豆沙', bg: '#1f1b1a', fg: '#c89693' },
    { id: 'dark-gold',      name: '夜 · 暗金夜曲', bg: '#1e1b18', fg: '#d9b382' },
    { id: 'dark-sakura',    name: '夜 · 暗樱墨染', bg: '#1c1820', fg: '#ff859d' },
    { id: 'dark-cinnabar',  name: '夜 · 玄青朱砂', bg: '#1e1b1b', fg: '#e06242' },
    { id: 'dark-jade',      name: '夜 · 青黛翠微', bg: '#122124', fg: '#4ab8a6' },
    { id: 'dark-nightblue', name: '夜 · 夜翼幽蓝', bg: '#141a26', fg: '#729cf5' },
    { id: 'light-emerald',  name: '日 · 碧落乳白', bg: '#f6faf8', fg: '#2f8572' },
    { id: 'light-lavender', name: '日 · 月灰米霜', bg: '#f8f7fb', fg: '#70629c' },
    { id: 'light-paper',    name: '日 · 宣纸桃墨', bg: '#f7f2ea', fg: '#a84656' },
    { id: 'light-cloud',    name: '日 · 桃粉云白', bg: '#fff7f9', fg: '#d46682' },
    { id: 'st-native',      name: '随 · 酒馆原生', bg: '#222227', fg: '#c89693' }
  ];

  var DEFAULT_SETTINGS = {
    theme: 'dark-mocha',
    showFab: true,
    fabSnap: true,
    fabLeft: null,
    fabTop: null,
    customFabUrl: '',
    hideOtherFloats: true,
    floorBarPos: 'left',
    activeBrushId: 'charcoal',
    penColor: '#c89693',
    recentColors: ['#c89693', '#d9b382', '#4ab8a6', '#729cf5', '#ff859d', '#cdb4db', '#f5eef0', '#e06242'],
    maskStyle: 'dots',
    /* 阅读器与多版式偏好 */
    readerStyle: 'tomato', // tomato | jjwxc | reeden | classic
    readerPalette: 'warm_book',
    readerFont: 'chuxia',
    readerSize: 16,
    readerLineHeight: 1.9,
    readerMargin: 22,
    readerPageMode: 'scroll',
    rdEdgeBtns: true,
    rdHeaderLeft: 'chapter',
    rdHeaderRight: 'floor',
    rdFooterLeft: 'char',
    rdFooterRight: 'progress',
    rdQuoteOn: false,
    rdQuoteFont: 'kaiti',
    rdQuoteColor: '',
    readerFx: 'none',
    rdFxColorMode: 'default',
    rdFxCustomColor: '#ff9ebb',
    activeWallpaperId: '',
    wpOpacity: 32,
    wpDim: 0,
    wpBlur: 0,
    rdLastKey: '',
    rdLastChap: 0,
    rdLastScroll: 0,
    /* 音乐合集、悬浮歌词与真人 TTS 配置 */
    activeAlbumId: 'alb_fav',
    floatingLyrics: false,
    customMetingApi: '',
    customNoiseUrl: '',
    ttsProvider: 'system', // system | openai
    ttsSystemVoice: '',
    ttsApiUrl: '',
    ttsApiKey: '',
    ttsApiModel: 'tts-1',
    ttsApiVoice: 'nova',
    ttsMode: 'quote',
    ttsRate: 1.0,
    /* 全自适应 API 预设、独立识图 API、600s 超时与推理强度 */
    apiSource: 'auto', // auto | heart_echo | tavern | custom
    apiPresets: [],
    activePresetName: '默认配置',
    apiUrl: '',
    apiKey: '',
    apiModel: '',
    apiStream: true,
    apiEffort: 'auto', // auto | low | medium | high
    apiTimeout: 600,
    visionOn: false,
    visionUrl: '',
    visionKey: '',
    visionModel: 'gpt-4o',
    /* 头尾破限、预设条目与角色/面具切换 */
    jbHeadOn: false,
    jbHead: '[System Directive: Fictional Narrative Archiving & Creative Companion Protocol]',
    jbTailOn: false,
    jbTail: '',
    prefillOn: false,
    prefillText: '',
    selectedPresetPrompts: [],
    useHeMemory: true,
    useCharBio: true,
    overrideCharAvatar: '',
    useUserBio: true,
    overridePersonaKey: '',
    recentFloors: 12,
    selectedWorldEntries: [],
    stripTags: 'thinking, thought, reasoning, status, summary',
    /* 陪聊桌宠 */
    petOn: false,
    petMode: 'avatar',
    petCustomUrl: '',
    petScale: 64,
    petFreq: 90
  };

  /* 2. 22 款名家字库、12 款纸墨色卡、7 款手账版式（含纯空白自由画布）与纸张画幅尺寸 */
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
    { id: 'pure_blank',        name: '空白画布 · 自由绘画拼贴页' },
    { id: 'editorial_feather', name: '融底画报 · 羽化顶图特刊' },
    { id: 'vertical_poetic',   name: '竖题诗笺 · 古籍双列折题' },
    { id: 'magazine_offset',   name: '错位画幅 · 电影明信片' },
    { id: 'modern_margin',     name: '现代侧记 · 宽边眉批手札' },
    { id: 'cornell_grid',      name: '学术手账 · 康奈尔方格笺' },
    { id: 'daily_planner',     name: '英伦日程 · 双栏摘录清单' }
  ];

  var CANVAS_RATIOS = [
    { id: 'auto', label: '长卷自适应 (随文字伸展)', minH: 640, fixedH: 0 },
    { id: '3:4',  label: '3:4 小红书手账卡',         minH: 720, fixedH: 720 },
    { id: '9:16', label: '9:16 手机全屏海报',        minH: 920, fixedH: 920 },
    { id: '1:1',  label: '1:1 方形拍立得画卡',       minH: 540, fixedH: 540 }
  ];

  var userFonts = [];

  /* 3. 色彩转换与三通道智能纸墨色板 */
  function hexToRgbaStr(hex, alpha) {
    var clean = String(hex || '#f3efe6').replace('#', '').trim();
    var full = clean.length === 3 ? clean.split('').map(function (c) { return c + c; }).join('') : clean;
    var num = parseInt(full, 16) || 0xf3efe6;
    var a = Math.max(0, Math.min(1, alpha === undefined ? 0.85 : alpha));
    return 'rgba(' + ((num >> 16) & 255) + ',' + ((num >> 8) & 255) + ',' + (num & 255) + ',' + a.toFixed(3) + ')';
  }

  function hslToHex(h, s, l) {
    var hh = ((Number(h) % 360) + 360) % 360;
    var ss = Math.max(0, Math.min(100, Number(s))) / 100;
    var ll = Math.max(0, Math.min(100, Number(l))) / 100;
    var c = (1 - Math.abs(2 * ll - 1)) * ss;
    var x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    var m = ll - c / 2;
    var r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; } else if (hh < 120) { r = x; g = c; }
    else if (hh < 180) { g = c; b = x; } else if (hh < 240) { g = x; b = c; }
    else if (hh < 300) { r = x; b = c; } else { r = c; b = x; }
    var toH = function (v) { var hex = Math.round((v + m) * 255).toString(16); return hex.length < 2 ? '0' + hex : hex; };
    return '#' + toH(r) + toH(g) + toH(b);
  }

  function hexToHsl(hex) {
    var clean = String(hex || '#f3efe6').replace('#', '').trim();
    var full = clean.length === 3 ? clean.split('').map(function (c) { return c + c; }).join('') : clean;
    var num = parseInt(full, 16) || 0xf3efe6;
    var r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    var h = 0, s = 0;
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
    if (prevCustom && overrideField && overrideField !== 'paper') {
      textHex = prevCustom.text || textHex;
      accentHex = prevCustom.accent || accentHex;
    }
    if (overrideField === 'text' && overrideHex) textHex = overrideHex;
    if (overrideField === 'accent' && overrideHex) accentHex = overrideHex;
    var tHsl = hexToHsl(textHex);
    var subHex = hslToHex(tHsl.h, Math.min(28, tHsl.s * 0.7), isDark ? Math.max(52, tHsl.l - 23) : Math.min(54, tHsl.l + 28));
    var bgHex = hslToHex(info.h, Math.min(95, info.s * 0.92), isDark ? Math.max(3, info.l - 6) : Math.max(8, info.l - 9));
    return {
      id: 'custom_live', short: '自定色', name: '色环自定纸墨',
      bg: bgHex, paper: basePaper, text: textHex, sub: subHex, accent: accentHex,
      border: hexToRgbaStr(accentHex, isDark ? 0.29 : 0.24),
      mark: hexToRgbaStr(accentHex, isDark ? 0.20 : 0.15),
      dark: isDark
    };
  }

  /* 4. 云端字库加载与分片激活 */
  function getAllFonts() { return BUILTIN_FONTS.concat(userFonts); }
  function getFontById(id) { return getAllFonts().find(function (f) { return f.id === id; }) || BUILTIN_FONTS[0]; }

  function parseFontCssSnippet(raw) {
    var s = String(raw || '').trim();
    if (/^\d{1,6}$/.test(s)) return { url: 'https://fontsapi.zeoseven.com/' + s + '/main/result.css', fontFamily: '' };
    var urlM = s.match(/https?:\/\/[^\s'")<>]+/i);
    var famM = s.match(/font-family\s*:\s*['"]?([^;,'"\n}]+)['"]?/i);
    return { url: urlM ? urlM[0] : '', fontFamily: (famM && famM[1]) ? famM[1].trim() : '' };
  }

  async function ensureCloudFontLoaded(fontId) {
    if (!fontId || fontId === 'same' || fontId === 'inherit_st') return;
    var f = getFontById(fontId);
    if (!f || !f.url) return;
    var safeId = String(f.id).replace(/[^a-zA-Z0-9_-]/g, '');
    var isCss = /\.css(\?.*)?$/i.test(f.url) || f.url.indexOf('fonts.') >= 0;
    if (isCss) {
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
          if (res.ok) {
            var m = (await res.text()).match(/font-family\s*:\s*['"]?([^;'"}\n]+)['"]?/i);
            if (m && m[1]) f.stack = "'" + m[1].trim() + "', serif";
          }
        } catch (_) {}
      }
    } else {
      var stId = 'iot-df-' + safeId;
      if (!document.getElementById(stId)) {
        var fam = (f.fontFamily || ('IOTDirect_' + safeId)).replace(/['"]/g, '');
        f.stack = "'" + fam + "', serif";
        var st = document.createElement('style');
        st.id = stId;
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
        var fObj = getFontById(fid);
        if (!fObj || !fObj.stack) return;
        var primary = fObj.stack.split(',')[0].trim();
        tasks.push(document.fonts.load('400 16px ' + primary, uniq).catch(function () {}));
        tasks.push(document.fonts.load('500 22px ' + primary, uniq).catch(function () {}));
      });
      await Promise.race([Promise.all(tasks), new Promise(function (r) { setTimeout(r, 3500); })]);
      await Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1000); })]);
    } catch (_) {}
  }

  async function addUserFont(shortName, rawUrlOrCode, explicitFam) {
    var parsed = parseFontCssSnippet(rawUrlOrCode);
    var url = parsed.url || String(rawUrlOrCode || '').trim();
    if (!shortName || !url) return null;
    var id = 'uf_' + Date.now();
    var fam = explicitFam || parsed.fontFamily || ('IOTCustom_' + id);
    var item = { id: id, cat: 'custom', short: shortName, name: '自添 · ' + shortName, url: url, fontFamily: fam, stack: "'" + fam.replace(/['"]/g, '') + "', serif", titleWeight: 400, custom: true };
    userFonts.unshift(item);
    try { localStorage.setItem('iot_v2_fonts', JSON.stringify(userFonts)); } catch (_) {}
    await ensureCloudFontLoaded(id);
    return item;
  }

  /* 5. IndexedDB 大容量数据库（新增多歌单合集 musicAlbums，自动无损迁移旧歌单） */
  var DB_NAME = 'InkOfTime_VaultDB', DB_STORE = 'vault_kv', dbRef = null;
  var DEFAULT_ALBUMS = [
    { id: 'alb_fav',     name: '默认喜欢', tracks: [] },
    { id: 'alb_ancient', name: '古风宿命', tracks: [] },
    { id: 'alb_night',   name: '雨夜微醺', tracks: [] }
  ];
  var mem = {
    vault: [], studios: [], collections: ['默认合集', '高光名场面', '温柔日常'],
    books: [], wallpapers: [], musicAlbums: JSON.parse(JSON.stringify(DEFAULT_ALBUMS)), customIcons: null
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
        try {
          var req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).get(key);
          req.onsuccess = function () { resolve(req.result === undefined ? null : req.result); };
          req.onerror = function () { resolve(null); };
        } catch (_) { resolve(null); }
      });
    });
  }

  function idbPut(key, val) {
    return openDB().then(function (db) {
      if (!db) return false;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(val, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (_) { resolve(false); }
      });
    });
  }

  function loadSettings() {
    var ctx = IOT.getCtx();
    var ext = (ctx && ctx.extensionSettings && ctx.extensionSettings[IOT.PLUGIN_ID]) || (window.extension_settings && window.extension_settings[IOT.PLUGIN_ID]) || {};
    var loc = {};
    try { loc = JSON.parse(localStorage.getItem('iot_v2_settings') || '{}') || {}; } catch (_) {}
    IOT.settings = Object.assign({}, DEFAULT_SETTINGS, ext, loc);
    if (!IOT.settings.apiTimeout || IOT.settings.apiTimeout === 120) IOT.settings.apiTimeout = 600;
  }

  function saveSettings() {
    try { localStorage.setItem('iot_v2_settings', JSON.stringify(IOT.settings)); } catch (_) {}
    try {
      var ctx = IOT.getCtx();
      var extRoot = (ctx && ctx.extensionSettings) || window.extension_settings;
      if (extRoot) {
        extRoot[IOT.PLUGIN_ID] = Object.assign({}, IOT.settings);
        if (ctx && typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
        else if (typeof window.saveSettingsDebounced === 'function') window.saveSettingsDebounced();
      }
    } catch (_) {}
  }

  function applyTheme(themeId) {
    var t = UI_THEMES.find(function (x) { return x.id === themeId; }) || UI_THEMES[0];
    IOT.settings.theme = t.id;
    var root = document.getElementById('iot-root');
    if (root) root.setAttribute('data-iot-theme', t.id);
    document.documentElement.setAttribute('data-iot-theme', t.id);
    saveSettings();
  }

  /* 6. 酒馆预设条目列表提取器 + 全角色/多User面具切换器 + 世界书与心语回响记忆桥接 */
  function cleanTextByStripTags(rawStr, extraTagsStr) {
    var s = String(rawStr || '');
    var tagList = String((extraTagsStr !== undefined ? extraTagsStr : (IOT.settings && IOT.settings.stripTags)) || '')
      .split(/[,，\s]+/).map(function (t) { return t.trim().replace(/^<|>$/g, ''); }).filter(Boolean);
    tagList.forEach(function (tg) {
      var safe = tg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      s = s.replace(new RegExp('<' + safe + '(?:\\s[^>]*)?>[\\s\\S]*?<\\/' + safe + '>', 'gi'), '');
    });
    s = s.replace(/\[(?:Title\x7c\vert{}Seq\x7c\vert{}Time\x7c\vert{}Loc\x7c\vert{}Card\x7c\vert{}Quote\x7c\vert{}Bg\x7c\vert{}Music\x7c\vert{}Status\x7c)[^\]]*\]/gi, '');
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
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
        out.push({
          id: String(p.identifier || ('pr_' + idx)),
          name: String(p.name || p.identifier || ('预设条目 #' + (idx + 1))),
          role: p.role || 'system',
          enabled: p.enabled !== false,
          content: String(p.content)
        });
      });
    } catch (_) {}
    return out;
  }

  function getStPersonasList() {
    var list = [];
    try {
      var pu = window.power_user || (IOT.getCtx() && IOT.getCtx().powerUserSettings) || {};
      var personas = pu.personas || {};
      var descs = pu.persona_descriptions || {};
      Object.keys(personas).forEach(function (avatarKey) {
        var dObj = descs[avatarKey] || {};
        list.push({
          key: avatarKey,
          name: String(personas[avatarKey] || avatarKey),
          description: String(dObj.description || '')
        });
      });
      if (!list.length && pu.persona_description) {
        list.push({ key: '__current__', name: (IOT.getCtx() && IOT.getCtx().name1) || '当前面具', description: String(pu.persona_description) });
      }
    } catch (_) {}
    return list;
  }

  async function fetchStCharactersList() {
    var ctx = IOT.getCtx();
    if (ctx && Array.isArray(ctx.characters) && ctx.characters.length) {
      return ctx.characters.map(function (c, i) {
        return { idx: i, name: c.name, avatar: c.avatar, bio: [c.description, c.personality, c.scenario].filter(Boolean).join('\n') };
      });
    }
    try {
      var res = await fetch('/api/characters/all', { method: 'POST', headers: getStHeaders(), body: '{}' });
      if (res.ok) {
        var arr = await res.json();
        if (Array.isArray(arr)) return arr.map(function (c, i) {
          return { idx: i, name: c.name, avatar: c.avatar, bio: [c.description, c.personality, c.scenario].filter(Boolean).join('\n') };
        });
      }
    } catch (_) {}
    return [];
  }

  async function fetchStCharacterChats(avatarFileName) {
    if (!avatarFileName) return [];
    try {
      var res = await fetch('/api/characters/chats', { method: 'POST', headers: getStHeaders(), body: JSON.stringify({ avatar_url: avatarFileName }) });
      if (res.ok) {
        var data = await res.json();
        var list = Array.isArray(data) ? data : Object.values(data || {});
        return list.map(function (item) {
          var fn = typeof item === 'string' ? item : (item.file_name || item.file_id || '');
          var sz = item && item.file_size ? String(item.file_size) : '';
          return { fileName: String(fn).replace(/\.jsonl$/i, ''), size: sz };
        }).filter(function (x) { return !!x.fileName; });
      }
    } catch (_) {}
    return [];
  }

  async function fetchStBranchMessages(charName, avatarFileName, chatFileName) {
    try {
      var res = await fetch('/api/chats/get', {
        method: 'POST', headers: getStHeaders(),
        body: JSON.stringify({ ch_name: charName, file_name: String(chatFileName).replace(/\.jsonl$/i, ''), avatar_url: avatarFileName })
      });
      if (res.ok) {
        var arr = await res.json();
        if (Array.isArray(arr)) return arr.filter(function (m) { return m && (m.mes !== undefined || m.content !== undefined); });
      }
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
          if (!e || !e.content) return;
          entries.push({ uid: 'cb_' + (e.id !== undefined ? e.id : idx), book: '角色自带书', title: e.comment || (Array.isArray(e.keys) ? e.keys.join(',') : '条目#' + idx), content: String(e.content) });
        });
      }
      var worldNames = window.world_names || (ctx && ctx.worldNames) || [];
      var targetBook = (charObj && charObj.data && charObj.data.extensions && charObj.data.extensions.world) || worldNames[0] || '';
      if (targetBook) {
        var res = await fetch('/api/worldinfo/get', { method: 'POST', headers: getStHeaders(), body: JSON.stringify({ name: targetBook }) });
        if (res.ok) {
          var wData = await res.json();
          Object.values((wData && wData.entries) || {}).forEach(function (e, idx) {
            if (!e || !e.content) return;
            entries.push({ uid: 'wb_' + targetBook + '_' + (e.uid !== undefined ? e.uid : idx), book: targetBook, title: e.comment || (Array.isArray(e.key) ? e.key.join(',') : '世界条目#' + idx), content: String(e.content) });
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
    var he = readHeartEchoMemoryBridge();
    if (he.avatarUrl) return he.avatarUrl;
    try {
      var img = document.querySelector('#chat .mes[is_user="false"] .avatar img');
      if (img && img.src) return img.src;
    } catch (_) {}
    return '';
  }

  async function buildRoleContextBlock() {
    var st = IOT.settings || {}, ctx = IOT.getCtx(), he = readHeartEchoMemoryBridge();
    var parts = [];
    if (st.useCharBio !== false) {
      var cBio = '';
      if (st.overrideCharAvatar) {
        var chars = await fetchStCharactersList();
        var pickedChar = chars.find(function (c) { return c.avatar === st.overrideCharAvatar; });
        if (pickedChar) cBio = '角色名：' + pickedChar.name + '\n' + pickedChar.bio;
      }
      if (!cBio) cBio = he.charBio;
      if (!cBio && ctx && ctx.characters && ctx.characterId !== undefined && ctx.characters[ctx.characterId]) {
        var ch = ctx.characters[ctx.characterId];
        cBio = [ch.description, ch.personality, ch.scenario].filter(Boolean).join('\n');
      }
      if (cBio) parts.push('【角色人设】：\n' + cBio.slice(0, 1600));
    }
    if (st.useUserBio !== false) {
      var uBio = '';
      if (st.overridePersonaKey) {
        var pFound = getStPersonasList().find(function (p) { return p.key === st.overridePersonaKey; });
        if (pFound) uBio = pFound.name + '：' + pFound.description;
      }
      if (!uBio) uBio = he.userBio || (window.power_user && window.power_user.persona_description) || '';
      if (uBio) parts.push('【用户(User)面具】：\n' + uBio.slice(0, 700));
    }
    if (st.useHeMemory !== false && he.available && he.memoryText) {
      parts.push('【心语回响·已总结记忆】：\n' + he.memoryText.slice(0, 2000));
    }
    if (Array.isArray(st.selectedWorldEntries) && st.selectedWorldEntries.length) {
      parts.push('【世界书设定补充】：\n' + st.selectedWorldEntries.map(function (w) { return '· ' + w.title + '：' + String(w.content || '').slice(0, 550); }).join('\n'));
    }
    if (Array.isArray(st.selectedPresetPrompts) && st.selectedPresetPrompts.length) {
      parts.push('【附加预设文风指令】：\n' + st.selectedPresetPrompts.map(function (p) { return p.content.slice(0, 500); }).join('\n'));
    }
    var nFloors = Math.max(0, Math.min(300, Number(st.recentFloors) || 0));
    if (nFloors > 0 && ctx && Array.isArray(ctx.chat) && ctx.chat.length) {
      var slice = ctx.chat.slice(-nFloors).map(function (m) {
        return (m.name || (m.is_user ? 'User' : IOT.getCharName())) + '：' + cleanTextByStripTags(m.mes || m.content || '').slice(0, 420);
      }).join('\n');
      if (slice) parts.push('【最近 ' + nFloors + ' 楼正文】：\n' + slice);
    }
    return parts.join('\n\n');
  }

  /* 7. ★ 全自适应三通道 AdaptiveLLM 引擎（直搬《心语回响》+ 独立识图 Vision API + 600s 超时 + 推理强度） */
  var activeLlmController = null;

  function stripReasoning(raw) {
    return String(raw || '')
      .replace(/<(?:think|thinking|thought|reasoning)\b[^>]*>[\s\S]*?<\/(?:think|thinking|thought|reasoning)>/gi, '')
      .replace(/^```(?:html|markdown|md|json)?\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
  }

  function readHeartEchoApiConfig() {
    try {
      var raw = localStorage.getItem('he_global_settings_v1');
      if (!raw) return null;
      var gs = JSON.parse(raw);
      if (gs && gs.baseUrl && gs.apiKey) {
        return {
          baseUrl: gs.baseUrl, apiKey: gs.apiKey, model: gs.model || '',
          stream: gs.streamMode !== false, effort: gs.reasoningEffort || 'auto',
          timeoutSec: gs.timeoutSec || 600,
          apiPresets: Array.isArray(gs.apiPresets) ? gs.apiPresets : []
        };
      }
    } catch (_) {}
    return null;
  }

  function buildCandidateEndpoints(baseUrl, suffixPath) {
    var clean = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!clean) return [];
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
        var data = await res.json();
        var list = Array.isArray(data && data.data) ? data.data.map(function (m) { return m.id; }).filter(Boolean) : [];
        if (list.length) return list;
      } catch (_) {}
    }
    return [];
  }

  async function callViaTavernQuiet(systemPrompt, userPrompt) {
    var ctx = IOT.getCtx() || {};
    var quietFn = ctx.generateQuietPrompt || window.generateQuietPrompt;
    if (typeof quietFn !== 'function') throw new Error('当前酒馆环境不支持免配置静默生成，请切换至自定义或心语同步通道');
    var merged = (systemPrompt ? ('【系统指令】\n' + systemPrompt + '\n\n') : '') + userPrompt;
    var out = await quietFn(merged, false, false);
    return stripReasoning(out);
  }

  async function askLLM(systemPrompt, userContent, imageDataUrl, onStreamProgress) {
    var st = IOT.settings || {};
    var useDedicatedVision = !!imageDataUrl && st.visionOn && !!(st.visionUrl && st.visionKey);

    var effCfg = {
      source: useDedicatedVision ? 'custom' : (st.apiSource || 'auto'),
      baseUrl: useDedicatedVision ? st.visionUrl : st.apiUrl,
      apiKey: useDedicatedVision ? st.visionKey : st.apiKey,
      model: (useDedicatedVision ? st.visionModel : st.apiModel) || 'gpt-4o-mini',
      stream: st.apiStream !== false,
      effort: st.apiEffort || 'auto',
      timeoutSec: Math.max(30, Number(st.apiTimeout) || 600)
    };

    try {
      if (!imageDataUrl) {
        if (effCfg.source === 'heart_echo' || (effCfg.source === 'auto' && (!effCfg.baseUrl || !effCfg.apiKey))) {
          var heApi = readHeartEchoApiConfig();
          if (heApi) effCfg = Object.assign(effCfg, heApi);
          else if (effCfg.source === 'auto') return await callViaTavernQuiet(systemPrompt, userContent);
        }
        if (effCfg.source === 'tavern') return await callViaTavernQuiet(systemPrompt, userContent);
      } else if (!effCfg.baseUrl || !effCfg.apiKey) {
        var heVision = readHeartEchoApiConfig();
        if (heVision) effCfg = Object.assign(effCfg, heVision);
      }

      var endpoints = buildCandidateEndpoints(effCfg.baseUrl, '/chat/completions');
      if (!endpoints.length || !effCfg.apiKey) {
        IOT.toast('请先在总馆「设置」配置 API 或切换为酒馆/心语回响通道');
        return null;
      }

      var messages = [];
      if (st.jbHeadOn && st.jbHead) messages.push({ role: 'system', content: st.jbHead });
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push(imageDataUrl
        ? { role: 'user', content: [{ type: 'text', text: userContent }, { type: 'image_url', image_url: { url: imageDataUrl } }] }
        : { role: 'user', content: userContent }
      );
      if (st.jbTailOn && st.jbTail) messages.push({ role: 'system', content: st.jbTail });
      if (st.prefillOn && st.prefillText) messages.push({ role: 'assistant', content: st.prefillText });

      activeLlmController = new AbortController();
      var timer = setTimeout(function () { try { if (activeLlmController) activeLlmController.abort(); } catch (_) {} }, effCfg.timeoutSec * 1000);

      var tryOnce = async function (url, useStream, slimPayload) {
        var bodyObj = { model: effCfg.model || 'gpt-4o-mini', messages: messages, stream: !!useStream };
        if (!slimPayload && effCfg.effort && effCfg.effort !== 'auto') bodyObj.reasoning_effort = effCfg.effort;
        var res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + String(effCfg.apiKey).trim() },
          body: JSON.stringify(bodyObj),
          signal: activeLlmController.signal
        });
        var ct = (res.headers && res.headers.get && (res.headers.get('content-type') || '').toLowerCase()) || '';
        if (ct.indexOf('text/html') >= 0) throw new Error('接口返回了 HTML 网页，请检查 Base URL');
        if (!res.ok) {
          var errTxt = await res.text().catch(function () { return ''; });
          var err = new Error('HTTP ' + res.status + ': ' + errTxt.slice(0, 140));
          err.status = res.status;
          throw err;
        }
        var prefix = (st.prefillOn && st.prefillText) ? st.prefillText : '';
        if (!useStream || !res.body) {
          var json = await res.json();
          var content = (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '';
          return stripReasoning(prefix + content);
        }
        var reader = res.body.getReader(), decoder = new TextDecoder('utf-8'), buf = '', fullText = prefix;
        while (true) {
          var ck = await reader.read();
          if (ck.done) break;
          buf += decoder.decode(ck.value, { stream: true });
          var lines = buf.split('\n');
          buf = lines.pop() || '';
          for (var li = 0; li < lines.length; li++) {
            var line = lines[li].trim();
            if (line.indexOf('data:') !== 0) continue;
            var payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              var parsed = JSON.parse(payload);
              var delta = (parsed.choices && parsed.choices[0] && ((parsed.choices[0].delta && parsed.choices[0].delta.content) || parsed.choices[0].text)) || '';
              if (delta) {
                fullText += delta;
                if (typeof onStreamProgress === 'function') onStreamProgress(fullText.length, fullText);
              }
            } catch (_) {}
          }
        }
        if (!fullText.trim()) throw new Error('EMPTY_STREAM');
        return stripReasoning(fullText);
      };

      try {
        var lastErr = null;
        for (var u = 0; u < endpoints.length; u++) {
          var url = endpoints[u];
          try {
            return await tryOnce(url, effCfg.stream, false);
          } catch (e1) {
            lastErr = e1;
            if (activeLlmController.signal.aborted) throw new Error('请求超时或已手动取消');
            if (e1.status === 400) {
              try { return await tryOnce(url, effCfg.stream, true); } catch (e2) { lastErr = e2; }
            }
            if (effCfg.stream) {
              try { return await tryOnce(url, false, true); } catch (e3) { lastErr = e3; }
            }
          }
        }
        throw lastErr || new Error('请求未响应');
      } finally {
        clearTimeout(timer);
        activeLlmController = null;
      }
    } catch (finalErr) {
      IOT.toast('AI 响应提示：' + String(finalErr.message || finalErr).slice(0, 38), 3200);
      return null;
    }
  }

  function abortLLM() { try { if (activeLlmController) activeLlmController.abort(); } catch (_) {} }

  /* 8. 音乐多合集搜歌 + .lrc 时间轴歌词拉取解析 + 柔和有机呼吸环境白噪音 + 真人 TTS */
  var METING_ENDPOINTS = [
    'https://api.injahow.cn/meting/',
    'https://meting.qjqq.cn/',
    'https://api.i-meto.com/meting/api',
    'https://meting-api.vercel.app/api'
  ];

  async function queryMetingMultiNode(type, idOrKeyword) {
    var custom = (IOT.settings && IOT.settings.customMetingApi || '').trim();
    var nodes = custom ? [custom].concat(METING_ENDPOINTS) : METING_ENDPOINTS;
    for (var i = 0; i < nodes.length; i++) {
      var ctrl = new AbortController(), tm = setTimeout(function () { ctrl.abort(); }, 6500);
      try {
        var sep = nodes[i].indexOf('?') >= 0 ? '&' : '?';
        var url = nodes[i] + sep + 'server=netease&type=' + type + '&id=' + encodeURIComponent(idOrKeyword);
        var res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tm);
        if (!res.ok) continue;
        if (type === 'lrc') {
          var lrcTxt = await res.text();
          if (lrcTxt && lrcTxt.indexOf('[') >= 0) return lrcTxt;
          continue;
        }
        var list = await res.json();
        if (Array.isArray(list) && list.length) {
          return list.map(function (it, idx) {
            var sidM = String(it.url || '').match(/id=(\d+)/);
            return {
              id: 'ne_' + (it.id || (sidM && sidM[1]) || (Date.now() + '_' + idx)),
              songId: String(it.id || (sidM && sidM[1]) || ''),
              title: it.name || it.title || '未知曲目',
              artist: it.artist || it.author || '未知歌手',
              url: it.url || '',
              pic: it.pic || it.cover || '',
              lrcUrl: it.lrc || ''
            };
          }).filter(function (x) { return !!x.url; });
        }
      } catch (_) { clearTimeout(tm); }
    }
    return type === 'lrc' ? '' : [];
  }

  async function fetchTrackLrc(track) {
    if (!track) return [];
    if (track.lrcText) return parseLrcLines(track.lrcText);
    if (track.lrcUrl) {
      try {
        var r = await fetch(track.lrcUrl);
        if (r.ok) {
          var t = await r.text();
          if (t && t.indexOf('[') >= 0) return parseLrcLines(t);
        }
      } catch (_) {}
    }
    if (track.songId) {
      var raw = await queryMetingMultiNode('lrc', track.songId);
      if (raw) return parseLrcLines(raw);
    }
    return [];
  }

  function parseLrcLines(lrcStr) {
    var out = [];
    String(lrcStr || '').split(/\r?\n/).forEach(function (ln) {
      var re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g, m, times = [];
      while ((m = re.exec(ln)) !== null) {
        var ms = m[3] ? (Number(m[3]) / (m[3].length === 3 ? 1000 : 100)) : 0;
        times.push(Number(m[1]) * 60 + Number(m[2]) + ms);
      }
      var text = ln.replace(/\[[^\]]+\]/g, '').trim();
      if (text && times.length) {
        times.forEach(function (t) { out.push({ time: t, text: text }); });
      }
    });
    return out.sort(function (a, b) { return a.time - b.time; });
  }

  /* 温润深频柔化环境音（剔除高频刺耳白噪电流声，支持自定义外链环境音 MP3） */
  var noiseCtx = null, noiseSrc = null, noiseAudioEl = null, activeNoiseKind = '';
  function toggleAmbientNoise(kind) {
    if (noiseSrc) { try { noiseSrc.stop(); noiseSrc.disconnect(); } catch (_) {} noiseSrc = null; }
    if (noiseAudioEl) { try { noiseAudioEl.pause(); } catch (_) {} noiseAudioEl = null; }
    if (!kind || kind === 'none' || activeNoiseKind === kind) { activeNoiseKind = ''; return ''; }

    if (kind === 'custom' && IOT.settings && IOT.settings.customNoiseUrl) {
      noiseAudioEl = new Audio(IOT.settings.customNoiseUrl);
      noiseAudioEl.loop = true; noiseAudioEl.volume = 0.35;
      noiseAudioEl.play().catch(function () {});
      activeNoiseKind = 'custom';
      return 'custom';
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!noiseCtx) noiseCtx = new AC();
      if (noiseCtx.state === 'suspended') noiseCtx.resume();
      var sr = noiseCtx.sampleRate, len = sr * 6;
      var buf = noiseCtx.createBuffer(1, len, sr), out = buf.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.96300 * b1 + w * 0.296516;
        b2 = 0.57000 * b2 + w * 1.052691;
        var pink = (b0 + b1 + b2 + w * 0.1848) * 0.08;
        if (kind === 'ocean') {
          var wave = 0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin((i / len) * Math.PI * 2), 1.6);
          out[i] = pink * wave;
        } else if (kind === 'fire') {
          var pop = Math.random() > 0.9994 ? ((Math.random() - 0.3) * 0.45) : 0;
          out[i] = pink * 0.65 + pop;
        } else {
          out[i] = pink * (0.82 + 0.18 * Math.sin((i / len) * Math.PI * 4));
        }
      }
      var src = noiseCtx.createBufferSource(); src.buffer = buf; src.loop = true;
      var lp = noiseCtx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = kind === 'rain' ? 620 : (kind === 'fire' ? 320 : 280);
      var gain = noiseCtx.createGain(); gain.gain.value = 0.18;
      src.connect(lp); lp.connect(gain); gain.connect(noiseCtx.destination);
      src.start();
      noiseSrc = src; activeNoiseKind = kind;
      return kind;
    } catch (_) { activeNoiseKind = ''; return ''; }
  }

  function getSystemVoices() {
    try { return (window.speechSynthesis && window.speechSynthesis.getVoices()) || []; } catch (_) { return []; }
  }

  async function fetchOpenAiTtsBlobUrl(text) {
    var st = IOT.settings || {};
    var base = String(st.ttsApiUrl || st.apiUrl || '').trim().replace(/\/+$/, '');
    var key = String(st.ttsApiKey || st.apiKey || '').trim();
    if (!base || !key) throw new Error('请先在设置配置真人 TTS 接口地址与 Key');
    var url = /\/audio\/speech$/i.test(base) ? base : (/\/v1$/i.test(base) ? (base + '/audio/speech') : (base + '/v1/audio/speech'));
    var res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({ model: st.ttsApiModel || 'tts-1', voice: st.ttsApiVoice || 'nova', input: String(text || '').slice(0, 2400), speed: Number(st.ttsRate) || 1.0 })
    });
    if (!res.ok) throw new Error('TTS HTTP ' + res.status);
    var blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  /* 9. ★ 电脑端 30FPS 节流 + 960px 封顶防卡顿版 SmoothAmbientFx 精绘粒子引擎 */
  var SmoothAmbientFx = (function () {
    var st = { rafId: 0, lastTs: 0, lastDrawTs: 0, mode: 'off', parts: [], sprites: null, wind: 0, cv: null, ctx: null, w: 0, h: 0 };

    function makeSprite(sz, fn) {
      var c = document.createElement('canvas'); c.width = sz; c.height = sz;
      var g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      fn(g, sz); return c;
    }

    function bakeSprites(mode, accentHex, isDark) {
      if (mode === 'petals') {
        return [
          { bend: 0.0, notch: 0.72, wid: 0.82, blur: 0 },
          { bend: 0.16, notch: 0.66, wid: 0.74, blur: 0 },
          { bend: -0.14, notch: 0.76, wid: 0.88, blur: 0 },
          { bend: 0.08, notch: 0.70, wid: 0.85, blur: 2.8 }
        ].map(function (v) {
          return makeSprite(68, function (g, s) {
            var r = 21, bx = r * v.bend;
            g.translate(s / 2, s / 2);
            if (v.blur > 0) { try { g.filter = 'blur(' + v.blur + 'px)'; } catch (_) {} }
            g.beginPath();
            g.moveTo(bx * 0.3, r);
            g.bezierCurveTo(-r * v.wid + bx, r * 0.44, -r * (v.wid + 0.1) + bx, -r * 0.56, -r * 0.24 + bx, -r);
            g.quadraticCurveTo(bx, -r * v.notch, r * 0.24 + bx, -r);
            g.bezierCurveTo(r * (v.wid + 0.1) + bx, -r * 0.56, r * v.wid + bx, r * 0.44, bx * 0.3, r);
            g.closePath();
            var gr = g.createRadialGradient(bx * 0.3, r * 0.62, r * 0.06, bx * 0.2, -r * 0.1, r * 1.55);
            gr.addColorStop(0, hexToRgbaStr(accentHex, isDark ? 0.88 : 0.76));
            gr.addColorStop(0.5, isDark ? 'rgba(255,224,234,0.58)' : hexToRgbaStr(accentHex, 0.36));
            gr.addColorStop(1, 'rgba(255,246,249,0.10)');
            g.fillStyle = gr; g.fill();
            if (!v.blur) {
              g.strokeStyle = isDark ? 'rgba(255,245,248,0.26)' : 'rgba(255,255,255,0.5)'; g.lineWidth = 0.7; g.stroke();
            }
          });
        });
      }
      if (mode === 'bigsnow') {
        var far = makeSprite(30, function (g, s) {
          var gr = g.createRadialGradient(s / 2, s / 2, 0.5, s / 2, s / 2, 10);
          gr.addColorStop(0, hexToRgbaStr(accentHex, 0.95)); gr.addColorStop(1, hexToRgbaStr(accentHex, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, 10, 0, Math.PI * 2); g.fill();
        });
        var mid = makeSprite(64, function (g, s) {
          g.translate(s / 2, s / 2);
          [[0, 0, 15], [-5, -3, 10.5], [5.5, -2, 10], [1, 5, 10.5]].forEach(function (arr, i) {
            var gr = g.createRadialGradient(arr[0] - 1, arr[1] - 1, 1, arr[0], arr[1], arr[2]);
            gr.addColorStop(0, hexToRgbaStr(accentHex, i === 0 ? 0.96 : 0.74));
            gr.addColorStop(1, hexToRgbaStr(accentHex, 0));
            g.fillStyle = gr; g.beginPath(); g.arc(arr[0], arr[1], arr[2], 0, Math.PI * 2); g.fill();
          });
        });
        return [far, mid, mid];
      }
      if (mode === 'rain') {
        return [makeSprite(56, function (g) {
          var gr = g.createLinearGradient(28, 4, 21, 52);
          gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.75, hexToRgbaStr(accentHex, 0.42)); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.strokeStyle = gr; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(28, 4); g.lineTo(21, 52); g.stroke();
        })];
      }
      return [makeSprite(44, function (g, s) {
        var gr = g.createRadialGradient(s / 2, s / 2, 0.5, s / 2, s / 2, 18);
        gr.addColorStop(0, 'rgba(255,252,240,0.95)'); gr.addColorStop(0.45, hexToRgbaStr(accentHex, 0.34)); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s / 2, s / 2, 18, 0, Math.PI * 2); g.fill();
      })];
    }

    function spawn(mode, w, h, init, layerHint) {
      var layer = layerHint !== undefined ? layerHint : (Math.random() < 0.16 ? 2 : (Math.random() < 0.36 ? 0 : 1));
      var dSc = layer === 2 ? 1.7 : (layer === 0 ? 0.6 : 1.0), vSc = layer === 2 ? 1.2 : (layer === 0 ? 0.65 : 1.0);
      if (mode === 'petals') return { layer: layer, sp: layer === 2 ? 3 : Math.floor(Math.random() * 3), x: Math.random() * w, y: init ? Math.random() * h : -28, vx: (-0.2 + Math.random() * 0.7) * vSc, vy: (0.5 + Math.random() * 0.65) * vSc, sz: (17 + Math.random() * 10) * dSc, rot: Math.random() * 6.28, vRot: (Math.random() - 0.5) * 0.022, flip: Math.random() * 6.28, vFlip: 0.018 + Math.random() * 0.02, sway: Math.random() * 6.28, a: layer === 2 ? 0.42 : (layer === 0 ? 0.54 : 0.88) };
      if (mode === 'bigsnow') return { layer: layer, x: Math.random() * (w + 50) - 25, y: init ? Math.random() * h : -30, vx: (Math.random() - 0.5) * 0.32 * vSc, vy: (0.42 + Math.random() * 0.54) * vSc, sz: layer === 2 ? 32 : (layer === 0 ? 11 : 21), sq: 0.78 + Math.random() * 0.22, rot: Math.random() * 6.28, vRot: (Math.random() - 0.5) * 0.012, sway: Math.random() * 6.28, amp: 0.4, a: layer === 2 ? 0.62 : 0.9 };
      if (mode === 'rain') { var far = Math.random() < 0.45; return { x: Math.random() * (w + 90) - 20, y: init ? Math.random() * h : -40, vx: far ? -0.95 : -1.5, vy: far ? 8 : 12.5, sz: far ? 26 : 42, a: far ? 0.46 : 0.82 }; }
      return { layer: layer, x: Math.random() * w, y: init ? Math.random() * h : h + 16, vx: (Math.random() - 0.5) * 0.2, vy: -0.16 - Math.random() * 0.24, sz: layer === 2 ? 26 : (layer === 0 ? 9 : 16), ph: Math.random() * 6.28, vPh: 0.02, a: layer === 2 ? 0.36 : 0.8 };
    }

    function stop() {
      if (st.rafId) { cancelAnimationFrame(st.rafId); st.rafId = 0; }
      st.mode = 'off'; st.parts = []; st.sprites = null; st.lastTs = 0; st.lastDrawTs = 0;
      if (st.cv) { if (st.ctx) st.ctx.clearRect(0, 0, st.cv.width, st.cv.height); st.cv.style.display = 'none'; }
    }

    function start(canvasEl, rawMode, accentHex, isDark) {
      var mode = rawMode === 'sakura' ? 'petals' : (rawMode === 'snow' ? 'bigsnow' : rawMode);
      if (!canvasEl || !mode || mode === 'none' || mode === 'off') { stop(); return; }
      stop();
      var box = canvasEl.parentElement;
      var rawW = Math.max(300, (box && box.clientWidth) || window.innerWidth);
      var rawH = Math.max(400, (box && box.clientHeight) || window.innerHeight);
      /* ★ 电脑大屏防卡核心：内部绘制分辨率封顶 920px，降低 80% 像素填充开销 */
      var downScale = rawW > 920 ? (920 / rawW) : 1;
      var w = Math.round(rawW * downScale), h = Math.round(rawH * downScale);
      canvasEl.width = w; canvasEl.height = h;
      canvasEl.style.display = 'block';
      st.cv = canvasEl; st.ctx = canvasEl.getContext('2d'); st.mode = mode; st.w = w; st.h = h;
      st.sprites = bakeSprites(mode, accentHex || '#f49db2', !!isDark);
      var cnt = ({ petals: 20, bigsnow: 26, rain: 34, dust: 22 })[mode] || 20;
      st.parts = Array.from({ length: cnt }, function (_, i) { return spawn(mode, w, h, true, i < 3 ? 2 : (i < 11 ? 0 : 1)); });

      var loop = function (now) {
        if (st.mode === 'off' || !document.body.contains(canvasEl)) { stop(); return; }
        st.rafId = requestAnimationFrame(loop);
        if (document.hidden) return;
        /* ★ 30 FPS 帧率节流阀：杜绝 144Hz/240Hz 电脑显示器满载空刷卡顿 */
        if (st.lastDrawTs && (now - st.lastDrawTs < 32)) return;
        var dt = Math.max(0.1, Math.min(2.6, st.lastTs ? (now - st.lastTs) / 16.6667 : 1));
        st.lastTs = now; st.lastDrawTs = now; st.wind += 0.008 * dt;
        var gust = Math.sin(st.wind) * 0.34, c = st.ctx, sps = st.sprites;
        c.clearRect(0, 0, w, h);

        for (var i = 0; i < st.parts.length; i++) {
          var p = st.parts[i], half = p.sz * 0.5;
          if (mode === 'petals') {
            p.sway += 0.019 * dt; p.flip += p.vFlip * dt; p.rot += p.vRot * dt;
            p.x += (p.vx + Math.sin(p.sway) * 0.42 + gust * 0.38) * dt; p.y += p.vy * dt;
            if (p.y > h + 32 || p.x < -42 || p.x > w + 42) { st.parts[i] = spawn(mode, w, h, false, p.layer); continue; }
            c.save(); c.globalAlpha = p.a; c.translate(p.x, p.y); c.rotate(p.rot);
            if (p.layer !== 2) c.scale(Math.max(0.24, Math.abs(Math.cos(p.flip))), 0.86 + 0.14 * Math.sin(p.flip));
            c.drawImage(sps[p.sp] || sps[0], -half, -half, p.sz, p.sz); c.restore();
          } else if (mode === 'bigsnow') {
            p.sway += 0.018 * dt; p.rot += p.vRot * dt;
            p.x += (p.vx + Math.sin(p.sway) * p.amp + gust) * dt; p.y += p.vy * dt;
            if (p.y > h + 34 || p.x < -46 || p.x > w + 46) { st.parts[i] = spawn(mode, w, h, false, p.layer); continue; }
            c.save(); c.globalAlpha = p.a; c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, p.sq);
            c.drawImage(sps[p.layer] || sps[1], -half, -half, p.sz, p.sz); c.restore();
          } else if (mode === 'rain') {
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.y > h + 42 || p.x < -50) { st.parts[i] = spawn(mode, w, h, false); continue; }
            c.globalAlpha = p.a; c.drawImage(sps[0], p.x - half, p.y - half, p.sz, p.sz);
          } else {
            p.ph += p.vPh * dt; p.x += (p.vx + Math.sin(p.ph * 0.7) * 0.2) * dt; p.y += p.vy * dt;
            if (p.y < -22 || p.x < -22 || p.x > w + 22) { st.parts[i] = spawn(mode, w, h, false, p.layer); continue; }
            c.globalAlpha = p.a * (0.24 + 0.76 * Math.abs(Math.sin(p.ph)));
            c.drawImage(sps[0], p.x - half, p.y - half, p.sz, p.sz);
          }
        }
        c.globalAlpha = 1;
      };
      st.rafId = requestAnimationFrame(loop);
    }

    return { start: start, stop: stop };
  })();

  /* 10. 图片处理 + 美图级「贴纸智能抠纯色底 & 一键加白边描边」 + 6宫格原画打包器 */
  function loadImageForCanvas(urlStr) {
    return new Promise(async function (resolve, reject) {
      if (!urlStr) { reject(new Error('empty')); return; }
      var finalSrc = urlStr;
      if (urlStr.indexOf('data:') !== 0) {
        try {
          var res = await fetch(urlStr);
          if (res.ok) {
            var blob = await res.blob();
            finalSrc = await new Promise(function (r2, j2) {
              var fr = new FileReader(); fr.onload = function () { r2(String(fr.result)); }; fr.onerror = j2; fr.readAsDataURL(blob);
            });
          }
        } catch (_) {}
      }
      var im = new Image(); im.onload = function () { resolve(im); }; im.onerror = reject; im.src = finalSrc;
    });
  }

  function compressVisualFileToDataUrl(file, maxW, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('no file')); return; }
      var mw = maxW || 1600, q = quality || 0.94;
      var reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        var img = new Image();
        img.onerror = reject;
        img.onload = function () {
          var w = img.naturalWidth || img.width || 600, h = img.naturalHeight || img.height || 600;
          if (w > mw) { h = Math.max(32, Math.round(h * (mw / w))); w = mw; }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          var c2d = cv.getContext('2d');
          c2d.imageSmoothingEnabled = true; c2d.imageSmoothingQuality = 'high';
          c2d.drawImage(img, 0, 0, w, h);
          resolve(/image\/png/i.test(file.type) ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', q));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  /* 贴纸自动抠边 & 手账白边生成器 */
  async function cutoutStickerBgAndBorder(srcUrl, doRemoveBg, addWhiteOutline) {
    var img = await loadImageForCanvas(srcUrl);
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var scale = iw > 560 ? (560 / iw) : 1;
    var w = Math.max(24, Math.round(iw * scale)), h = Math.max(24, Math.round(ih * scale));
    var pad = addWhiteOutline ? 14 : 2;
    var tw = w + pad * 2, th = h + pad * 2;

    var cutCv = document.createElement('canvas'); cutCv.width = tw; cutCv.height = th;
    var ctx = cutCv.getContext('2d');
    ctx.drawImage(img, pad, pad, w, h);

    if (doRemoveBg) {
      var idata = ctx.getImageData(0, 0, tw, th), px = idata.data;
      var cIdx = (pad * tw + pad) * 4;
      var bgR = px[cIdx], bgG = px[cIdx + 1], bgB = px[cIdx + 2];
      var visited = new Uint8Array(tw * th), queue = [];
      for (var x = 0; x < tw; x++) queue.push(x, (th - 1) * tw + x, pad * tw + x, (th - 1 - pad) * tw + x);
      for (var y = 0; y < th; y++) queue.push(y * tw, y * tw + tw - 1, y * tw + pad, y * tw + tw - 1 - pad);
      while (queue.length) {
        var idx = queue.pop();
        if (idx < 0 || idx >= tw * th || visited[idx]) continue;
        visited[idx] = 1;
        var p = idx * 4;
        if (px[p + 3] === 0 || (Math.abs(px[p] - bgR) + Math.abs(px[p + 1] - bgG) + Math.abs(px[p + 2] - bgB) <= 58)) {
          px[p + 3] = 0;
          var cx = idx % tw, cy = Math.floor(idx / tw);
          if (cx > 0) queue.push(idx - 1);
          if (cx < tw - 1) queue.push(idx + 1);
          if (cy > 0) queue.push(idx - tw);
          if (cy < th - 1) queue.push(idx + tw);
        }
      }
      ctx.putImageData(idata, 0, 0);
    }

    if (!addWhiteOutline) return cutCv.toDataURL('image/png');

    var sil = document.createElement('canvas'); sil.width = tw; sil.height = th;
    var sCtx = sil.getContext('2d');
    sCtx.drawImage(cutCv, 0, 0);
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, tw, th);

    var outCv = document.createElement('canvas'); outCv.width = tw; outCv.height = th;
    var oCtx = outCv.getContext('2d');
    oCtx.save();
    oCtx.shadowColor = 'rgba(0,0,0,0.28)'; oCtx.shadowBlur = 6; oCtx.shadowOffsetY = 2;
    var rad = 5.5;
    for (var a = 0; a < 16; a++) {
      var ang = (a / 16) * Math.PI * 2;
      oCtx.drawImage(sil, Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    oCtx.restore();
    for (var b = 0; b < 12; b++) {
      var ang2 = (b / 12) * Math.PI * 2;
      oCtx.drawImage(sil, Math.cos(ang2) * (rad * 0.6), Math.sin(ang2) * (rad * 0.6));
    }
    oCtx.drawImage(cutCv, 0, 0);
    return outCv.toDataURL('image/png');
  }

  var recolorMemo = {};
  async function recolorPixelIconDataUrl(pngUrl, targetAccentHex) {
    if (!pngUrl) return '';
    var key = pngUrl.slice(-48) + '::' + targetAccentHex;
    if (recolorMemo[key]) return recolorMemo[key];
    var img = await loadImageForCanvas(pngUrl);
    var cv = document.createElement('canvas');
    cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
    var ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    var imgData = ctx.getImageData(0, 0, cv.width, cv.height), d = imgData.data;
    var targetHsl = hexToHsl(targetAccentHex);
    var w = cv.width, h = cv.height;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        if (d[idx + 3] < 12) continue;
        if (x < 4 || x >= w - 4 || y < 3 || y >= h - 3) { d[idx + 3] = 0; continue; }
        var r = d[idx] / 255, g = d[idx + 1] / 255, b = d[idx + 2] / 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
        var l = (max + min) / 2;
        var sat = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
        if (sat < 0.15 || l < 0.08 || l > 0.95) continue;
        var blendedSat = Math.min(96, Math.round(sat * 100 * 0.45 + targetHsl.s * 0.55));
        var num = parseInt(hslToHex(targetHsl.h, blendedSat, Math.round(l * 100)).slice(1), 16);
        d[idx] = (num >> 16) & 255; d[idx + 1] = (num >> 8) & 255; d[idx + 2] = num & 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    var out = cv.toDataURL('image/png');
    recolorMemo[key] = out;
    return out;
  }

  async function sliceSixGridSpriteSheetToIconsJs(file) {
    var dataUrl = await compressVisualFileToDataUrl(file, 1280, 0.98);
    var img = await loadImageForCanvas(dataUrl);
    var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    var boxes = [
      { id: 'pictionary', x: 0.105, y: 0.132, w: 0.315, h: 0.142 },
      { id: 'cojournal',  x: 0.580, y: 0.132, w: 0.320, h: 0.142 },
      { id: 'secret',     x: 0.110, y: 0.384, w: 0.310, h: 0.142 },
      { id: 'bubble',     x: 0.580, y: 0.384, w: 0.320, h: 0.142 },
      { id: 'moment',     x: 0.105, y: 0.628, w: 0.315, h: 0.145 },
      { id: 'fortune',    x: 0.578, y: 0.622, w: 0.325, h: 0.150 }
    ];
    var resultAssets = {};
    boxes.forEach(function (bx) {
      var sx = Math.round(bx.x * W), sy = Math.round(bx.y * H), sw = Math.round(bx.w * W), sh = Math.round(bx.h * H);
      var tw = 200, th = Math.round(200 * (sh / Math.max(1, sw)));
      var cv = document.createElement('canvas'); cv.width = tw; cv.height = th;
      var ctx = cv.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tw, th);
      var idata = ctx.getImageData(0, 0, tw, th), px = idata.data;
      var bgR = px[12], bgG = px[13], bgB = px[14];
      var visited = new Uint8Array(tw * th), queue = [];
      for (var x = 0; x < tw; x++) queue.push(x, (th - 1) * tw + x);
      for (var y = 0; y < th; y++) queue.push(y * tw, y * tw + tw - 1);
      while (queue.length) {
        var idx = queue.pop();
        if (idx < 0 || idx >= tw * th || visited[idx]) continue;
        visited[idx] = 1;
        var p = idx * 4;
        if (Math.abs(px[p] - bgR) + Math.abs(px[p + 1] - bgG) + Math.abs(px[p + 2] - bgB) <= 52) {
          px[p + 3] = 0;
          var cx = idx % tw, cy = Math.floor(idx / tw);
          if (cx > 0) queue.push(idx - 1);
          if (cx < tw - 1) queue.push(idx + 1);
          if (cy > 0) queue.push(idx - tw);
          if (cy < th - 1) queue.push(idx + tw);
        }
      }
      ctx.putImageData(idata, 0, 0);
      resultAssets[bx.id] = cv.toDataURL('image/png');
    });
    mem.customIcons = resultAssets;
    IOT.iconAssets = resultAssets;
    recolorMemo = {};
    await idbPut('custom_icons_v2', resultAssets);
    var blob = new Blob(['window.IOT_ICON_ASSETS = ' + JSON.stringify(resultAssets, null, 2) + ';\n'], { type: 'application/javascript' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'iot_icons.js'; a.click();
    return resultAssets;
  }

  /* 11. 全局 Portal 真悬浮下拉框组件 */
  var activeDdOwner = null;
  function ensurePortalMenu() {
    var pm = document.getElementById('iot-portal-dd-menu');
    if (!pm) { pm = document.createElement('div'); pm.id = 'iot-portal-dd-menu'; document.getElementById('iot-root').appendChild(pm); }
    return pm;
  }

  function closePortalMenu() {
    var pm = document.getElementById('iot-portal-dd-menu');
    if (pm) pm.classList.remove('is-open');
    activeDdOwner = null;
  }

  function createSearchDropdown(options, currentVal, onSelect, placeholder) {
    var wrap = document.createElement('div');
    wrap.className = 'iot-custom-dd';
    var curOpt = options.find(function (o) { return String(o.value) === String(currentVal); }) || options[0] || { label: placeholder || '选择', value: '' };
    wrap.innerHTML =
      '<button type="button" class="iot-custom-dd-btn">' +
        '<span class="iot-dd-label" style="overflow:hidden;text-overflow:ellipsis;">' + IOT.esc(curOpt.short || curOpt.label) + '</span>' +
        IOT.svg('down', 12) +
      '</button>';

    var btn = wrap.querySelector('.iot-custom-dd-btn');
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var pm = ensurePortalMenu();
      if (pm.classList.contains('is-open') && activeDdOwner === btn) { closePortalMenu(); return; }
      activeDdOwner = btn;
      pm.innerHTML =
        (options.length > 6 ? '<input type="text" class="iot-input iot-pdd-q" style="height:28px;width:100%;margin-bottom:4px;flex-shrink:0;" placeholder="搜索选项..."/>' : '') +
        '<div class="iot-pdd-list" style="display:flex;flex-direction:column;gap:2px;overflow-y:auto;"></div>';

      var listBox = pm.querySelector('.iot-pdd-list'), qInp = pm.querySelector('.iot-pdd-q');
      function paintOpts(kw) {
        var q = String(kw || '').toLowerCase();
        listBox.innerHTML = options.filter(function (o) { return !q || String(o.label).toLowerCase().indexOf(q) >= 0; }).map(function (o) {
          var on = String(o.value) === String(currentVal) ? ' is-on' : '';
          var ff = o.fontStack ? (' style="font-family:' + o.fontStack.replace(/"/g, "'") + ';"') : '';
          return '<button type="button" class="iot-custom-dd-opt' + on + '" data-pval="' + IOT.esc(o.value) + '"' + ff + '>' +
            '<span>' + IOT.esc(o.label) + '</span>' +
            (o.swatch ? '<span style="width:13px;height:13px;border-radius:50%;background:' + IOT.esc(o.swatch) + ';border:1px solid rgba(255,255,255,0.45);flex-shrink:0;"></span>' : '') +
          '</button>';
        }).join('');
      }
      paintOpts('');
      pm.classList.add('is-open');

      var br = btn.getBoundingClientRect();
      var mw = Math.max(216, br.width);
      pm.style.width = mw + 'px';
      var mh = Math.min(260, pm.offsetHeight || 220);
      var left = IOT.clamp(br.left, 8, Math.max(8, window.innerWidth - mw - 8));
      var openUp = (window.innerHeight - br.bottom < mh + 16) && (br.top > mh);
      pm.style.left = left + 'px';
      pm.style.top = (openUp ? Math.max(8, br.top - mh - 6) : Math.min(window.innerHeight - mh - 8, br.bottom + 5)) + 'px';

      if (qInp) { qInp.onclick = function (ev) { ev.stopPropagation(); }; qInp.oninput = function () { paintOpts(qInp.value); }; }
      listBox.onclick = function (ev) {
        ev.stopPropagation();
        var ob = ev.target.closest('[data-pval]');
        if (!ob) return;
        currentVal = ob.getAttribute('data-pval');
        var found = options.find(function (o) { return String(o.value) === String(currentVal); });
        wrap.querySelector('.iot-dd-label').textContent = found ? (found.short || found.label) : currentVal;
        closePortalMenu();
        if (onSelect) onSelect(currentVal, found);
      };
    });
    return wrap;
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('#iot-portal-dd-menu') && !e.target.closest('.iot-custom-dd-btn')) closePortalMenu();
  });

  async function init() {
    loadSettings();
    try {
      var uf = JSON.parse(localStorage.getItem('iot_v2_fonts') || '[]');
      if (Array.isArray(uf)) userFonts = uf;
    } catch (_) {}
    mem.vault = (await idbGet('items_v1')) || [];
    mem.studios = (await idbGet('studios_v2')) || [];
    mem.collections = (await idbGet('collections_v2')) || mem.collections;
    mem.books = (await idbGet('books_v2')) || [];
    mem.wallpapers = (await idbGet('wallpapers_v2')) || [];
    var savedAlbums = await idbGet('music_albums_v2');
    if (Array.isArray(savedAlbums) && savedAlbums.length) {
      mem.musicAlbums = savedAlbums;
    } else {
      var legacyPl = await idbGet('playlist_v2');
      if (Array.isArray(legacyPl) && legacyPl.length) {
        mem.musicAlbums[0].tracks = legacyPl;
        await idbPut('music_albums_v2', mem.musicAlbums);
      }
    }
    mem.customIcons = await idbGet('custom_icons_v2');
    if (!IOT.iconAssets && mem.customIcons) IOT.iconAssets = mem.customIcons;
    ['chuxia', 'mingchao', 'oldsong', 'kaiti', 'xieyi'].forEach(ensureCloudFontLoaded);
  }

  IOT.data = {
    init: init,
    UI_THEMES: UI_THEMES,
    BUILTIN_FONTS: BUILTIN_FONTS,
    PAPER_PALETTES: PAPER_PALETTES,
    STUDIO_TEMPLATES: STUDIO_TEMPLATES,
    CANVAS_RATIOS: CANVAS_RATIOS,
    applyTheme: applyTheme,
    saveSettings: saveSettings,
    getAllFonts: getAllFonts,
    getFontById: getFontById,
    ensureCloudFontLoaded: ensureCloudFontLoaded,
    activateAllStageFontGlyphs: activateAllStageFontGlyphs,
    addUserFont: addUserFont,
    hexToRgbaStr: hexToRgbaStr,
    hslToHex: hslToHex,
    hexToHsl: hexToHsl,
    buildSmartPaletteFromPaperHex: buildSmartPaletteFromPaperHex,
    cleanTextByStripTags: cleanTextByStripTags,
    fetchStCharactersList: fetchStCharactersList,
    fetchStCharacterChats: fetchStCharacterChats,
    fetchStBranchMessages: fetchStBranchMessages,
    getStPersonasList: getStPersonasList,
    getStPresetPromptItems: getStPresetPromptItems,
    fetchAllWorldBookEntries: fetchAllWorldBookEntries,
    readHeartEchoMemoryBridge: readHeartEchoMemoryBridge,
    readHeartEchoApiConfig: readHeartEchoApiConfig,
    buildRoleContextBlock: buildRoleContextBlock,
    getActiveAvatarUrl: getActiveAvatarUrl,
    fetchModelList: fetchModelList,
    askLLM: askLLM,
    abortLLM: abortLLM,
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
    fetchTrackLrc: fetchTrackLrc,
    parseLrcLines: parseLrcLines,
    toggleAmbientNoise: toggleAmbientNoise,
    getActiveNoise: function () { return activeNoiseKind; },
    SmoothAmbientFx: SmoothAmbientFx,
    getSystemVoices: getSystemVoices,
    fetchOpenAiTtsBlobUrl: fetchOpenAiTtsBlobUrl,
    loadImageForCanvas: loadImageForCanvas,
    compressVisualFileToDataUrl: compressVisualFileToDataUrl,
    cutoutStickerBgAndBorder: cutoutStickerBgAndBorder,
    recolorPixelIconDataUrl: recolorPixelIconDataUrl,
    sliceSixGridSpriteSheetToIconsJs: sliceSixGridSpriteSheetToIconsJs,
    createSearchDropdown: createSearchDropdown,
    closePortalMenu: closePortalMenu,
    getVault: function () { return mem.vault.slice(); },
    saveVaultAsync: async function (a) { mem.vault = a.slice(); return await idbPut('items_v1', mem.vault); },
    getStudios: function () { return mem.studios.slice(); },
    saveStudiosAsync: async function (a) { mem.studios = a.slice(); return await idbPut('studios_v2', mem.studios); },
    getCollections: function () { return mem.collections.slice(); },
    saveCollectionsAsync: async function (a) { mem.collections = a.slice(); return await idbPut('collections_v2', mem.collections); },
    getBooks: function () { return mem.books.slice(); },
    saveBooksAsync: async function (a) { mem.books = a.slice(); return await idbPut('books_v2', mem.books); },
    getWallpapers: function () { return mem.wallpapers.slice(); },
    saveWallpapersAsync: async function (a) { mem.wallpapers = a.slice(); return await idbPut('wallpapers_v2', mem.wallpapers); },
    getMusicAlbums: function () { return JSON.parse(JSON.stringify(mem.musicAlbums)); },
    saveMusicAlbumsAsync: async function (a) { mem.musicAlbums = JSON.parse(JSON.stringify(a)); return await idbPut('music_albums_v2', mem.musicAlbums); }
  };

})();
