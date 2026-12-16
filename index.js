(function () {
  'use strict';

  var PLUGIN_ID = 'ink-of-time';
  var LEGACY_ID = 'st-graffiti';
  var VERSION = '1.0.0';
  var AUTHOR = 'stringkilo777';
  var FAB_SIZE = 46;
  var FAB_HIDE = 18;
  var SNAP_ZONE = 42;

  var THEMES = [
    { id: 'dark-sakura', name: '夜 · 暗樱墨染' },
    { id: 'dark-gold',   name: '夜 · 暗金夜曲' },
    { id: 'dark-jade',   name: '夜 · 青黛红月' },
    { id: 'light-cloud', name: '日 · 桃粉云白' },
    { id: 'light-paper', name: '日 · 宣纸桃墨' },
    { id: 'st-native',   name: '随 · 酒馆原生' }
  ];

  var DEFAULT_SETTINGS = {
    theme: 'dark-sakura',
    showFab: true,
    fabSnap: true,
    fabLeft: null,
    fabTop: null,
    customFabUrl: '',
    autoStraighten: true
  };

  /* 全套纯内联线性 SVG 图标库（严禁使用 Emoji） */
  var SVG_PATHS = {
    nib: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/>',
    cursor: '<path d="M4 4l7.07 17 2.51-7.39L21 11.07z"/>',
    pen: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    tape: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v10M17 7v10" stroke-dasharray="2 2"/>',
    eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
    toolbox: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    eyedropper: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>',
    shapes: '<rect x="3" y="3" width="8" height="8" rx="1"/><circle cx="17" cy="17" r="4"/><path d="M14 4l6 6"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><path d="M12 7v6M9 10h6"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    sparkle: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>'
  };

  /* 自动探测当前插件所在文件夹路径（兼容任意仓库名、TT与PC端） */
  var detectedBasePath = (function () {
    try {
      if (document.currentScript && document.currentScript.src) {
        return document.currentScript.src.replace(/\/index\.js(\?.*)?$/, '');
      }
      var stack = (new Error()).stack || '';
      var m = stack.match(/(https?:\/\/[^\s)]+|\/scripts\/extensions\/[^\s)]+)\/index\.js/);
      if (m && m[1]) return m[1];
      var links = document.querySelectorAll('link[href*="style.css"], script[src*="index.js"]');
      for (var i = links.length - 1; i >= 0; i--) {
        var url = links[i].src || links[i].href || '';
        if (url.indexOf('ink-of-time') >= 0 || url.indexOf('st-graffiti') >= 0) {
          return url.replace(/\/(index\.js|style\.css)(\?.*)?$/, '');
        }
      }
    } catch (e) {}
    return 'scripts/extensions/third-party/ink-of-time';
  })();

  function getCtx() {
    try {
      if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
        return SillyTavern.getContext();
      }
    } catch (e) {}
    return null;
  }

  function svg(name, size) {
    var s = size || 18;
    var body = SVG_PATHS[name] || SVG_PATHS.nib;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      body + '</svg>';
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /* 全局设置双重持久化（优先 localStorage，同步 extension_settings） */
  var settings = Object.assign({}, DEFAULT_SETTINGS);

  function loadSettings() {
    var ctx = getCtx();
    var extSet = (ctx && ctx.extensionSettings) || window.extension_settings || {};
    var fromExt = extSet[PLUGIN_ID] || {};
    var fromLocal = {};
    try {
      var raw = localStorage.getItem('iot_settings_v1');
      if (raw) fromLocal = JSON.parse(raw) || {};
    } catch (e) {}
    settings = Object.assign({}, DEFAULT_SETTINGS, fromExt, fromLocal);
  }

  function saveSettings() {
    try {
      localStorage.setItem('iot_settings_v1', JSON.stringify(settings));
    } catch (e) {}
    try {
      var ctx = getCtx();
      var extSet = (ctx && ctx.extensionSettings) || window.extension_settings;
      if (extSet) {
        extSet[PLUGIN_ID] = Object.assign({}, settings);
        if (ctx && typeof ctx.saveSettingsDebounced === 'function') ctx.saveSettingsDebounced();
        else if (typeof window.saveSettingsDebounced === 'function') window.saveSettingsDebounced();
      }
    } catch (e) {}
  }

  /* 全局藏笺夹持久化（内置骤减自动备份保护） */
  function loadVault() {
    try {
      var raw = localStorage.getItem('iot_vault_v1');
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  }

  function saveVault(items) {
    if (!Array.isArray(items)) return false;
    try {
      var oldRaw = localStorage.getItem('iot_vault_v1');
      if (oldRaw) {
        var oldArr = JSON.parse(oldRaw);
        if (Array.isArray(oldArr) && oldArr.length >= 4 && items.length < oldArr.length * 0.5) {
          localStorage.setItem('iot_vault_backup_auto', oldRaw);
        }
      }
      localStorage.setItem('iot_vault_v1', JSON.stringify(items));
      return true;
    } catch (e) {
      console.warn('[InkOfTime] saveVault error:', e);
      return false;
    }
  }

  function getChatId() {
    try {
      var ctx = getCtx();
      if (!ctx) return null;
      if (ctx.chatId !== undefined && ctx.chatId !== null && ctx.chatId !== '') return String(ctx.chatId);
      if (typeof ctx.getCurrentChatId === 'function') {
        var cid = ctx.getCurrentChatId();
        if (cid) return String(cid);
      }
      if (ctx.characterId !== undefined) return 'char_' + String(ctx.characterId);
    } catch (e) {}
    return null;
  }

  function getCharName() {
    try {
      var ctx = getCtx();
      if (ctx && ctx.name2) return String(ctx.name2);
      if (ctx && ctx.characters && ctx.characterId !== undefined && ctx.characters[ctx.characterId]) {
        return ctx.characters[ctx.characterId].name || '未知角色';
      }
    } catch (e) {}
    return '当前会话';
  }

  /* Toast 提示 */
  var toastTimer = null;
  function toast(msg, duration) {
    var el = document.getElementById('iot-toast');
    if (!el) return;
    clearTimeout(toastTimer);
    el.textContent = msg;
    el.classList.add('iot-show');
    toastTimer = setTimeout(function () {
      el.classList.remove('iot-show');
    }, duration || 2400);
  }

  /* 主题切换 */
  function applyTheme(themeId) {
    var exists = THEMES.some(function (t) { return t.id === themeId; });
    var target = exists ? themeId : 'dark-sakura';
    settings.theme = target;
    var root = document.getElementById('iot-root');
    if (root) root.setAttribute('data-iot-theme', target);
    document.documentElement.setAttribute('data-iot-theme', target);
    saveSettings();
    var label = document.getElementById('iot-theme-label');
    if (label) {
      var found = THEMES.find(function (t) { return t.id === target; });
      label.textContent = found ? found.name : target;
    }
  }

  function cycleTheme() {
    var idx = THEMES.findIndex(function (t) { return t.id === settings.theme; });
    var next = THEMES[(idx + 1) % THEMES.length];
    applyTheme(next.id);
    toast('主题已切换：' + next.name);
  }

  /* 挂载根容器与悬浮球 + 三星风快捷浮窗 */
  function getDefaultFabPos() {
    return {
      left: Math.max(10, window.innerWidth - FAB_SIZE + (settings.fabSnap ? FAB_HIDE : -14)),
      top: Math.max(60, window.innerHeight - 150)
    };
  }

  function renderFabIcon() {
    var fab = document.getElementById('iot-fab');
    if (!fab) return;
    var url = (settings.customFabUrl || '').trim();
    if (url) {
      fab.innerHTML = '<img src="' + url.replace(/"/g, '&quot;') + '" alt="fab"/>';
    } else {
      fab.innerHTML = svg('nib', 20);
    }
  }

  function resetFabPos() {
    var pos = getDefaultFabPos();
    settings.fabLeft = pos.left;
    settings.fabTop = pos.top;
    settings.showFab = true;
    saveSettings();
    var fab = document.getElementById('iot-fab');
    if (fab) {
      fab.style.left = pos.left + 'px';
      fab.style.top = pos.top + 'px';
      fab.style.display = 'flex';
      fab.classList.toggle('iot-snapped', !!settings.fabSnap);
    }
    toast('悬浮球已归位');
  }

  function toggleQuickMenu(forceOpen) {
    var menu = document.getElementById('iot-quick-menu');
    var fab = document.getElementById('iot-fab');
    if (!menu || !fab) return;
    var shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !menu.classList.contains('iot-open');
    if (!shouldOpen) {
      menu.classList.remove('iot-open');
      return;
    }
    menu.classList.add('iot-open');
    var rect = fab.getBoundingClientRect();
    var mw = menu.offsetWidth || 146;
    var mh = menu.offsetHeight || 132;
    var left = rect.left > window.innerWidth / 2 ? rect.left - mw - 10 : rect.right + 10;
    left = clamp(left, 8, Math.max(8, window.innerWidth - mw - 8));
    var top = clamp(rect.top + rect.height / 2 - mh / 2, 12, Math.max(12, window.innerHeight - mh - 12));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
  }

  function mountRootAndFab() {
    if (document.getElementById('iot-root')) return;
    var root = document.createElement('div');
    root.id = 'iot-root';
    root.setAttribute('data-iot-theme', settings.theme || 'dark-sakura');

    root.innerHTML =
      '<div id="iot-toast"></div>' +
      '<div id="iot-fab" title="时光之墨"></div>' +
      '<div id="iot-quick-menu">' +
        '<button type="button" class="iot-q-btn" data-iot-q="draw">' + svg('pen', 16) + '<span>楼层涂鸦</span></button>' +
        '<button type="button" class="iot-q-btn" data-iot-q="pick">' + svg('bookmark', 16) + '<span>点选藏楼</span></button>' +
        '<button type="button" class="iot-q-btn" data-iot-q="vault">' + svg('book', 16) + '<span>时光主馆</span></button>' +
      '</div>';

    document.body.appendChild(root);
    renderFabIcon();

    var fab = document.getElementById('iot-fab');
    var def = getDefaultFabPos();
    var initL = (typeof settings.fabLeft === 'number' && settings.fabLeft > -FAB_SIZE && settings.fabLeft < window.innerWidth)
      ? settings.fabLeft : def.left;
    var initT = (typeof settings.fabTop === 'number' && settings.fabTop >= 0 && settings.fabTop < window.innerHeight - 20)
      ? settings.fabTop : def.top;

    fab.style.left = initL + 'px';
    fab.style.top = initT + 'px';
    fab.style.display = settings.showFab ? 'flex' : 'none';
    if (settings.fabSnap && (initL <= 0 || initL >= window.innerWidth - FAB_SIZE)) {
      fab.classList.add('iot-snapped');
    }

    var pid = null, sx = 0, sy = 0, sl = 0, st = 0, dragged = false;
    fab.addEventListener('pointerdown', function (e) {
      if (pid !== null) return;
      pid = e.pointerId;
      sx = e.clientX; sy = e.clientY;
      sl = parseFloat(fab.style.left) || 0;
      st = parseFloat(fab.style.top) || 0;
      dragged = false;
      fab.classList.remove('iot-snapped');
      try { fab.setPointerCapture(pid); } catch (err) {}
    });

    fab.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        dragged = true;
        toggleQuickMenu(false);
      }
      if (!dragged) return;
      var nl = clamp(sl + dx, -FAB_HIDE, window.innerWidth - FAB_SIZE + FAB_HIDE);
      var nt = clamp(st + dy, 8, Math.max(8, window.innerHeight - FAB_SIZE - 8));
      fab.style.left = nl + 'px';
      fab.style.top = nt + 'px';
    });

    function endFabDrag(e) {
      if (e.pointerId !== pid) return;
      pid = null;
      if (!dragged) return;
      var curL = parseFloat(fab.style.left) || 0;
      var curT = parseFloat(fab.style.top) || 0;
      if (settings.fabSnap) {
        if (curL < SNAP_ZONE) {
          curL = -FAB_HIDE;
          fab.classList.add('iot-snapped');
        } else if (curL > window.innerWidth - FAB_SIZE - SNAP_ZONE) {
          curL = window.innerWidth - FAB_SIZE + FAB_HIDE;
          fab.classList.add('iot-snapped');
        }
      }
      fab.style.left = curL + 'px';
      settings.fabLeft = curL;
      settings.fabTop = curT;
      saveSettings();
    }

    fab.addEventListener('pointerup', endFabDrag);
    fab.addEventListener('pointercancel', function () { pid = null; });

    fab.addEventListener('click', function (e) {
      e.stopPropagation();
      if (dragged) return;
      toggleQuickMenu();
    });

    document.addEventListener('click', function (e) {
      var qBtn = e.target.closest('[data-iot-q]');
      if (qBtn) {
        e.stopPropagation();
        toggleQuickMenu(false);
        var act = qBtn.getAttribute('data-iot-q');
        if (act === 'draw' && window.IOT.brush) window.IOT.brush.enterDraw();
        else if (act === 'pick' && window.IOT.brush) window.IOT.brush.startFloorPickMode();
        else if (act === 'vault' && window.IOT.vault) window.IOT.vault.open('clips');
        return;
      }
      if (!e.target.closest('#iot-quick-menu') && !e.target.closest('#iot-fab')) {
        toggleQuickMenu(false);
      }
    });
  }

  /* 入口 2：挂载酒馆左下角魔法棒菜单 */
  function mountWandMenu() {
    var menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('iot-wand-item')) return;
    var item = document.createElement('div');
    item.id = 'iot-wand-item';
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML =
      '<div class="extensionsMenuExtensionButton" style="display:flex;align-items:center;">' + svg('nib', 16) + '</div>' +
      '<span>时光之墨</span>';
    item.addEventListener('click', function () {
      toggleQuickMenu(false);
      if (window.IOT.vault) window.IOT.vault.open('clips');
    });
    menu.appendChild(item);
  }

  /* 入口 3：内联挂载酒馆拓展设置页（零外部 HTML 路径依赖） */
  function mountExtensionSettings() {
    if (document.getElementById('iot-ext-drawer')) return;
    var host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;

    var wrap = document.createElement('div');
    wrap.id = 'iot-ext-drawer';
    wrap.className = 'inline-drawer';
    wrap.innerHTML =
      '<div class="inline-drawer-toggle inline-drawer-header">' +
        '<b>时光之墨 · Ink of Time</b>' +
        '<div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>' +
      '</div>' +
      '<div class="inline-drawer-content" style="padding:8px 0;display:flex;flex-direction:column;gap:8px;">' +
        '<div id="iot-ext-open-ws" class="menu_button" style="text-align:center;padding:8px;">打开「时光之墨」主馆面板</div>' +
        '<label class="checkbox_label" style="display:flex;align-items:center;gap:8px;">' +
          '<input type="checkbox" id="iot-ext-show-fab" ' + (settings.showFab ? 'checked' : '') + '/>' +
          '<span>显示屏幕悬浮球</span>' +
        '</label>' +
        '<div id="iot-ext-reset-fab" class="menu_button" style="text-align:center;padding:8px;">重置悬浮球默认位置</div>' +
      '</div>';

    host.appendChild(wrap);

    wrap.querySelector('#iot-ext-open-ws').addEventListener('click', function () {
      if (window.IOT.vault) window.IOT.vault.open('clips');
    });
    wrap.querySelector('#iot-ext-show-fab').addEventListener('change', function (e) {
      settings.showFab = !!e.target.checked;
      saveSettings();
      var fab = document.getElementById('iot-fab');
      if (fab) fab.style.display = settings.showFab ? 'flex' : 'none';
    });
    wrap.querySelector('#iot-ext-reset-fab').addEventListener('click', resetFabPos);
  }

  /* 动态按序加载拆分模块 */
  function loadScript(fileName) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = detectedBasePath + '/' + fileName + '?v=' + VERSION;
      s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function (e) { reject(e); };
      document.head.appendChild(s);
    });
  }

  /* 暴露内部模块通信总线 */
  window.IOT = {
    PLUGIN_ID: PLUGIN_ID,
    LEGACY_ID: LEGACY_ID,
    VERSION: VERSION,
    AUTHOR: AUTHOR,
    MAX_FLOORS: 10,
    THEMES: THEMES,
    get settings() { return settings; },
    getCtx: getCtx,
    getChatId: getChatId,
    getCharName: getCharName,
    svg: svg,
    clamp: clamp,
    toast: toast,
    saveSettings: saveSettings,
    loadVault: loadVault,
    saveVault: saveVault,
    applyTheme: applyTheme,
    cycleTheme: cycleTheme,
    resetFabPos: resetFabPos,
    renderFabIcon: renderFabIcon,
    brush: null,
    vault: null
  };

  /* 严格执行交底初始化铁律：APP_READY + 轮询兜底 + 幂等 + try/catch */
  var initDone = false;
  var pollTimer = null;
  var t0 = Date.now();

  async function fire() {
    if (initDone || !document.body) return;
    initDone = true;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }

    try {
      loadSettings();
      mountRootAndFab();
      applyTheme(settings.theme);
      mountWandMenu();
      mountExtensionSettings();

      await loadScript('brush-engine.js');
      await loadScript('vault-panel.js');

      if (window.IOT.brush && typeof window.IOT.brush.init === 'function') {
        window.IOT.brush.init();
      }
      if (window.IOT.vault && typeof window.IOT.vault.init === 'function') {
        window.IOT.vault.init();
      }

      /* 延迟二次补挂菜单，兼容部分慢加载主题壳 */
      setTimeout(function () {
        mountWandMenu();
        mountExtensionSettings();
      }, 1500);

      console.log('[InkOfTime] v' + VERSION + ' initialized cleanly.');
    } catch (err) {
      console.warn('[InkOfTime] init error:', err);
    }
  }

  try {
    var ctx = getCtx();
    var evSrc = (ctx && ctx.eventSource) || window.eventSource;
    var evTypes = (ctx && ctx.event_types) || window.event_types;
    if (evSrc && evTypes && evTypes.APP_READY) {
      evSrc.on(evTypes.APP_READY, fire);
    }
  } catch (e) {}

  pollTimer = setInterval(function () {
    var ready = !!(window.SillyTavern || window.extension_settings) && !!document.getElementById('chat');
    if (ready || Date.now() - t0 > 3800) {
      fire();
    }
  }, 250);

})();
