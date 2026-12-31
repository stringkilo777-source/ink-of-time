(function () {
  'use strict';

  var PLUGIN_ID = 'ink-of-time';
  var VERSION = '2.3.0';
  var AUTHOR = 'stringkilo777';
  var FAB_SIZE = 44;
  var FAB_HIDE = 16;
  var SNAP_ZONE = 14;

  function detectExtensionBaseDir() {
    try {
      if (document.currentScript && document.currentScript.src) {
        return document.currentScript.src.replace(/\/[^/?#]+(?:\?.*)?$/, '/');
      }
    } catch (_) {}
    try {
      var st = String((new Error()).stack || '');
      var m = st.match(/((?:https?:\/\/|file:\/\/|\/)[^\s()<>]+?)\/index\.js\b/i);
      if (m && m[1]) return m[1] + '/';
    } catch (_) {}
    var links = document.querySelectorAll('link[href*="style.css"], script[src*="index.js"]');
    for (var i = links.length - 1; i >= 0; i--) {
      var u = links[i].src || links[i].href || '';
      if (u.indexOf('ink-of-time') >= 0 || u.indexOf('st-graffiti') >= 0) {
        return u.replace(/\/[^/?#]+(?:\?.*)?$/, '/');
      }
    }
    return '/scripts/extensions/third-party/ink-of-time/';
  }

  var BASE_DIR = detectExtensionBaseDir();

  /* ★ 新增：无缓存 CSS 强制热更新加载器（彻底击穿安卓 TT WebView 对 style.css 的顽固旧缓存！） */
  async function loadCssNoCache(fileName) {
    var fullUrl = BASE_DIR + fileName + '?v=' + VERSION + '_' + Date.now();
    try {
      var res = await fetch(fullUrl, { cache: 'no-store' });
      if (res.ok) {
        var cssText = await res.text();
        var st = document.getElementById('iot-nocache-style');
        if (!st) {
          st = document.createElement('style');
          st.id = 'iot-nocache-style';
          (document.head || document.documentElement).appendChild(st);
        }
        st.textContent = cssText;
        return true;
      }
    } catch (_) {}
    return false;
  }

  async function loadModuleNoCache(fileName, optional) {
    var fullUrl = BASE_DIR + fileName + '?v=' + VERSION + '_' + Date.now();
    try {
      var res = await fetch(fullUrl, { cache: 'no-store' });
      if (res.ok) {
        var code = await res.text();
        var s = document.createElement('script');
        s.textContent = code + '\n//# sourceURL=' + BASE_DIR + fileName;
        (document.head || document.documentElement).appendChild(s);
        return true;
      }
      if (optional) return false;
    } catch (_) {
      if (optional) return false;
    }
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = fullUrl;
      s.async = false;
      s.onload = function () { resolve(true); };
      s.onerror = function (err) {
        if (optional) resolve(false);
        else reject(err);
      };
      (document.head || document.documentElement).appendChild(s);
    });
  }

  /* 全套纯线性 SVG 图标库（新增音乐播放/暂停/上下曲/循环模式纯图标，零中文挤占、零 Emoji） */
  var SVG_MAP = {
    nib: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.59 7.59"/><circle cx="11" cy="11" r="1.8"/>',
    cursor: '<path d="M4 4l6.8 16.5 2.5-7.2 7.2-2.5z"/>',
    pen: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
    airbrush: '<path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4z"/><circle cx="19" cy="15" r="1"/><circle cx="21" cy="18" r="1"/><circle cx="17" cy="19" r="1"/>',
    tape: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v10M17 7v10" stroke-dasharray="2 2"/>',
    eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
    type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
    toolbox: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    eyedropper: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/>',
    heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    reader: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><path d="M12 7v6M9 10h6"/>',
    folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    pip: '<rect x="2" y="4" width="20" height="16" rx="2"/><rect x="11" y="10" width="8" height="7" rx="1"/>',
    wide: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M7 12h10M7 12l2-2M7 12l2 2M17 12l-2-2M17 12l-2 2"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".6" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".6" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".6" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".6" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.65 1.5-1.5 0-.4-.15-.75-.4-1-.23-.26-.38-.6-.38-1 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    back: '<polyline points="15 18 9 12 15 6"/>',
    next: '<polyline points="9 18 15 12 9 6"/>',
    down: '<polyline points="6 9 12 15 18 9"/>',
    upRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
    expand: '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor"/>',
    pause: '<rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/>',
    skipPrev: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
    skipNext: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/>',
    repeatAll: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    repeatOne: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/><path d="M11 10h1v4"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    grip: '<circle cx="9" cy="7" r="1"/><circle cx="15" cy="7" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="17" r="1"/><circle cx="15" cy="17" r="1"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    sparkle: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    more: '<circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/><circle cx="5" cy="12" r="1.5"/>'
  };

  function svg(name, size) {
    var s = size || 16;
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
      (SVG_MAP[name] || SVG_MAP.nib) + '</svg>';
  }

  function esc(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function getCtx() {
    try {
      if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
        return SillyTavern.getContext();
      }
    } catch (_) {}
    return null;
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
    } catch (_) {}
    return null;
  }

  function getCharName() {
    try {
      var ctx = getCtx();
      if (ctx && ctx.name2) return String(ctx.name2);
      if (ctx && ctx.characters && ctx.characterId !== undefined && ctx.characters[ctx.characterId]) {
        return ctx.characters[ctx.characterId].name || '未命名角色';
      }
    } catch (_) {}
    return '自由手札';
  }

  var ST_CORE_IDS = {
    'iot-root': 1, 'top-bar': 1, 'top-settings-holder': 1, 'sheld': 1, 'chat': 1,
    'form_sheld': 1, 'left-nav-panel': 1, 'right-nav-panel': 1, 'movingDivs': 1,
    'bg1': 1, 'bg2': 1, 'bg_custom': 1, 'toast-container': 1, 'shadow_popup': 1,
    'dialogue_popup': 1, 'WorldInfo': 1, 'expression-wrapper': 1
  };
  var activeShieldLocks = {};

  function setFocusShield(modeKey, enabled) {
    if (enabled) activeShieldLocks[modeKey] = true;
    else delete activeShieldLocks[modeKey];
    var shouldHide = Object.keys(activeShieldLocks).length > 0 &&
      (!window.IOT.settings || window.IOT.settings.hideOtherFloats !== false);

    if (!shouldHide) {
      var shielded = document.querySelectorAll('[data-iot-shielded="1"]');
      for (var r = 0; r < shielded.length; r++) {
        shielded[r].style.visibility = shielded[r].getAttribute('data-iot-prev-vis') || '';
        shielded[r].style.pointerEvents = shielded[r].getAttribute('data-iot-prev-pe') || '';
        shielded[r].removeAttribute('data-iot-shielded');
      }
      return;
    }

    var kids = document.body ? document.body.children : [];
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (!el || el.nodeType !== 1) continue;
      var tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'link') continue;
      if (el.id && ST_CORE_IDS[el.id]) continue;
      if (el.getAttribute('data-iot-shielded') === '1') continue;
      try {
        var cs = window.getComputedStyle(el);
        var rect = el.getBoundingClientRect();
        if (cs.position === 'fixed' && cs.display !== 'none' && cs.visibility !== 'hidden' &&
            (rect.width < window.innerWidth * 0.65 || rect.height < window.innerHeight * 0.65)) {
          el.setAttribute('data-iot-shielded', '1');
          el.setAttribute('data-iot-prev-vis', el.style.visibility || '');
          el.setAttribute('data-iot-prev-pe', el.style.pointerEvents || '');
          el.style.setProperty('visibility', 'hidden', 'important');
          el.style.setProperty('pointer-events', 'none', 'important');
        }
      } catch (_) {}
    }
  }

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.getElementById('iot-toast');
    if (!el) return;
    clearTimeout(toastTimer);
    el.textContent = msg;
    el.classList.add('is-show');
    toastTimer = setTimeout(function () {
      el.classList.remove('is-show');
    }, ms || 2400);
  }

  function getDefaultFabPos() {
    var st = (window.IOT && window.IOT.settings) || { fabSnap: true };
    return {
      left: Math.max(10, window.innerWidth - FAB_SIZE + (st.fabSnap !== false ? FAB_HIDE : -12)),
      top: Math.max(64, window.innerHeight - 148)
    };
  }

  function renderFabVisual() {
    var fab = document.getElementById('iot-fab');
    if (!fab) return;
    var st = window.IOT.settings || {};
    var url = String(st.customFabUrl || '').trim();
    fab.innerHTML = url ? ('<img src="' + esc(url) + '" alt="fab"/>') : svg('nib', 19);
    fab.style.display = st.showFab !== false ? 'flex' : 'none';
  }

  function resetFabPos() {
    var pos = getDefaultFabPos();
    var st = window.IOT.settings;
    if (st) {
      st.fabLeft = pos.left; st.fabTop = pos.top; st.showFab = true;
      if (window.IOT.data) window.IOT.data.saveSettings();
    }
    var fab = document.getElementById('iot-fab');
    if (fab) {
      fab.style.left = pos.left + 'px'; fab.style.top = pos.top + 'px';
      fab.style.display = 'flex';
      fab.classList.toggle('is-snapped', !st || st.fabSnap !== false);
    }
    toast('悬浮球已归位');
  }

  function toggleQuickMenu(force) {
    var menu = document.getElementById('iot-quick-menu');
    var fab = document.getElementById('iot-fab');
    if (!menu || !fab) return;
    var open = typeof force === 'boolean' ? force : !menu.classList.contains('is-open');
    if (!open) { menu.classList.remove('is-open'); return; }
    menu.classList.add('is-open');
    var r = fab.getBoundingClientRect();
    var mw = menu.offsetWidth || 144, mh = menu.offsetHeight || 192;
    var left = r.left > window.innerWidth / 2 ? r.left - mw - 10 : r.right + 10;
    menu.style.left = clamp(left, 8, Math.max(8, window.innerWidth - mw - 8)) + 'px';
    menu.style.top = clamp(r.top + r.height / 2 - mh / 2, 12, Math.max(12, window.innerHeight - mh - 12)) + 'px';
  }

  function mountRootAndEntries() {
    if (!document.getElementById('iot-root')) {
      var root = document.createElement('div');
      root.id = 'iot-root';
      root.setAttribute('data-iot-theme', 'dark-gold');
      /* ★ 悬浮歌词容器加内联几何双保险锁 + 拖拽手柄 + 右侧常驻 × 一键关闭按钮，绝不塌缩成左侧竖条鬼影！ */
      root.innerHTML =
        '<div id="iot-toast"></div>' +
        '<div id="iot-floating-lyrics" style="display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:auto;min-width:220px;max-width:86vw;white-space:nowrap;overflow:hidden;">' +
          '<span id="iot-lrc-grip" title="按住拖动位置">' + svg('grip', 14) + '</span>' +
          '<div class="iot-lrc-lines">' +
            '<div id="iot-lrc-cur">♪ 时光之墨</div>' +
            '<div id="iot-lrc-nxt"></div>' +
          '</div>' +
          '<button type="button" id="iot-lrc-lock" title="锁定开启触摸穿透">' + svg('unlock', 12) + '</button>' +
          '<button type="button" id="iot-lrc-close" title="关闭悬浮歌词">' + svg('close', 13) + '</button>' +
        '</div>' +
        '<div id="iot-fab" title="时光之墨"></div>' +
        '<div id="iot-quick-menu">' +
          '<button type="button" class="iot-q-item" data-qact="floor">' + svg('pen', 15) + '<span>楼层涂鸦</span></button>' +
          '<button type="button" class="iot-q-item" data-qact="collect">' + svg('bookmark', 15) + '<span>收藏楼层</span></button>' +
          '<button type="button" class="iot-q-item" data-qact="reader">' + svg('reader', 15) + '<span>沉浸阅读</span></button>' +
          '<button type="button" class="iot-q-item" data-qact="studio">' + svg('layout', 15) + '<span>手账创作</span></button>' +
          '<button type="button" class="iot-q-item" data-qact="vault">' + svg('book', 15) + '<span>时光总馆</span></button>' +
        '</div>';
      document.body.appendChild(root);

      var lrcBox = document.getElementById('iot-floating-lyrics');
      var lrcLock = document.getElementById('iot-lrc-lock');
      var lrcClose = document.getElementById('iot-lrc-close');
      lrcLock.addEventListener('click', function (e) {
        e.stopPropagation();
        var locked = lrcBox.classList.toggle('is-locked');
        lrcLock.innerHTML = svg(locked ? 'lock' : 'unlock', 12);
        toast(locked ? '歌词已开启触摸穿透' : '歌词已解锁，可自由拖动');
      });
      lrcClose.addEventListener('click', function (e) {
        e.stopPropagation();
        lrcBox.classList.remove('is-show');
        lrcBox.style.setProperty('display', 'none', 'important');
        if (window.IOT.settings) {
          window.IOT.settings.floatingLyrics = false;
          if (window.IOT.data) window.IOT.data.saveSettings();
        }
      });

      var lPid = null, lSx = 0, lSy = 0, lSl = 0, lSt = 0;
      lrcBox.addEventListener('pointerdown', function (e) {
        if (lrcBox.classList.contains('is-locked') || e.target.closest('button')) return;
        lPid = e.pointerId; lSx = e.clientX; lSy = e.clientY;
        var br = lrcBox.getBoundingClientRect();
        lSl = br.left + br.width / 2; lSt = br.top;
        try { lrcBox.setPointerCapture(lPid); } catch (_) {}
      });
      lrcBox.addEventListener('pointermove', function (e) {
        if (e.pointerId !== lPid) return;
        var halfW = (lrcBox.offsetWidth || 220) / 2;
        var nx = clamp(lSl + e.clientX - lSx, halfW + 6, Math.max(halfW + 6, window.innerWidth - halfW - 6));
        var ny = clamp(lSt + e.clientY - lSy, 6, Math.max(6, window.innerHeight - 54));
        lrcBox.style.setProperty('left', nx + 'px', 'important');
        lrcBox.style.setProperty('top', ny + 'px', 'important');
      });
      lrcBox.addEventListener('pointerup', function () { lPid = null; });

      var fab = document.getElementById('iot-fab');
      var st = window.IOT.settings || {};
      var def = getDefaultFabPos();
      var initL = (typeof st.fabLeft === 'number' && st.fabLeft > -FAB_SIZE && st.fabLeft < window.innerWidth) ? st.fabLeft : def.left;
      var initT = (typeof st.fabTop === 'number' && st.fabTop >= 0 && st.fabTop < window.innerHeight - 20) ? st.fabTop : def.top;
      fab.style.left = initL + 'px'; fab.style.top = initT + 'px';
      if (st.fabSnap !== false && (initL <= 2 || initL >= window.innerWidth - FAB_SIZE - 2)) fab.classList.add('is-snapped');
      renderFabVisual();

      var pid = null, sx = 0, sy = 0, sl = 0, st0 = 0, dragged = false;
      fab.addEventListener('pointerdown', function (e) {
        if (pid !== null) return;
        pid = e.pointerId; sx = e.clientX; sy = e.clientY;
        sl = parseFloat(fab.style.left) || 0; st0 = parseFloat(fab.style.top) || 0;
        dragged = false; fab.classList.remove('is-snapped');
        try { fab.setPointerCapture(pid); } catch (_) {}
      });
      fab.addEventListener('pointermove', function (e) {
        if (e.pointerId !== pid) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 6 || Math.abs(dy) > 6) { dragged = true; toggleQuickMenu(false); }
        if (!dragged) return;
        fab.style.left = clamp(sl + dx, -FAB_HIDE, window.innerWidth - FAB_SIZE + FAB_HIDE) + 'px';
        fab.style.top = clamp(st0 + dy, 8, Math.max(8, window.innerHeight - FAB_SIZE - 8)) + 'px';
      });
      fab.addEventListener('pointerup', function (e) {
        if (e.pointerId !== pid) return;
        pid = null;
        if (!dragged) return;
        var curL = parseFloat(fab.style.left) || 0, curT = parseFloat(fab.style.top) || 0;
        var cfg = window.IOT.settings || {};
        if (cfg.fabSnap !== false) {
          if (curL <= SNAP_ZONE) { curL = -FAB_HIDE; fab.classList.add('is-snapped'); }
          else if (curL >= window.innerWidth - FAB_SIZE - SNAP_ZONE) { curL = window.innerWidth - FAB_SIZE + FAB_HIDE; fab.classList.add('is-snapped'); }
        }
        fab.style.left = curL + 'px';
        if (window.IOT.settings) {
          window.IOT.settings.fabLeft = curL; window.IOT.settings.fabTop = curT;
          if (window.IOT.data) window.IOT.data.saveSettings();
        }
      });
      fab.addEventListener('pointercancel', function () { pid = null; });
      fab.addEventListener('click', function (e) { e.stopPropagation(); if (!dragged) toggleQuickMenu(); });

      document.addEventListener('click', function (e) {
        var qb = e.target.closest('[data-qact]');
        if (qb) {
          e.stopPropagation(); toggleQuickMenu(false);
          var act = qb.getAttribute('data-qact');
          if (act === 'floor' && window.IOT.brush) window.IOT.brush.enterFloorMode();
          else if (act === 'collect' && window.IOT.vault) window.IOT.vault.openFloorCutter();
          else if (act === 'reader' && window.IOT.reader) window.IOT.reader.openReader();
          else if (act === 'studio' && window.IOT.canvas) {
            if (window.IOT.canvas.openLauncher) window.IOT.canvas.openLauncher();
            else window.IOT.canvas.openStudio();
          }
          else if (act === 'vault' && window.IOT.vault) window.IOT.vault.openHub('vault');
          return;
        }
        if (!e.target.closest('#iot-quick-menu') && !e.target.closest('#iot-fab')) toggleQuickMenu(false);
      });
    }

    var wand = document.getElementById('extensionsMenu');
    if (wand && !document.getElementById('iot-wand-entry')) {
      var item = document.createElement('div');
      item.id = 'iot-wand-entry';
      item.className = 'list-group-item flex-container flexGap5 interactable';
      item.tabIndex = 0;
      item.innerHTML = '<div class="extensionsMenuExtensionButton" style="display:flex;align-items:center;">' + svg('nib', 16) + '</div><span>时光之墨</span>';
      item.addEventListener('click', function () { toggleQuickMenu(false); if (window.IOT.vault) window.IOT.vault.openHub('vault'); });
      wand.appendChild(item);
    }

    var extHost = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (extHost && !document.getElementById('iot-ext-drawer')) {
      var dr = document.createElement('div');
      dr.id = 'iot-ext-drawer'; dr.className = 'inline-drawer';
      dr.innerHTML =
        '<div class="inline-drawer-toggle inline-drawer-header"><b>时光之墨 · Ink of Time v' + VERSION + '</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>' +
        '<div class="inline-drawer-content" style="padding:8px 0;display:flex;flex-direction:column;gap:6px;">' +
          '<div id="iot-ext-open-hub" class="menu_button" style="text-align:center;padding:7px;">打开「时光之墨」总馆面板</div>' +
          '<div id="iot-ext-open-cut" class="menu_button" style="text-align:center;padding:7px;">快捷选楼收藏</div>' +
          '<div id="iot-ext-open-rd" class="menu_button" style="text-align:center;padding:7px;">打开「沉浸阅读器」</div>' +
          '<div id="iot-ext-reset-fab" class="menu_button" style="text-align:center;padding:7px;">重置悬浮球位置</div>' +
        '</div>';
      extHost.appendChild(dr);
      dr.querySelector('#iot-ext-open-hub').addEventListener('click', function () { if (window.IOT.vault) window.IOT.vault.openHub('vault'); });
      dr.querySelector('#iot-ext-open-cut').addEventListener('click', function () { if (window.IOT.vault) window.IOT.vault.openFloorCutter(); });
      dr.querySelector('#iot-ext-open-rd').addEventListener('click', function () { if (window.IOT.reader) window.IOT.reader.openReader(); });
      dr.querySelector('#iot-ext-reset-fab').addEventListener('click', resetFabPos);
    }
  }

  window.IOT = {
    PLUGIN_ID: PLUGIN_ID, VERSION: VERSION, AUTHOR: AUTHOR, BASE_DIR: BASE_DIR,
    settings: null, iconAssets: window.IOT_ICON_ASSETS || null,
    getCtx: getCtx, getChatId: getChatId, getCharName: getCharName,
    svg: svg, esc: esc, clamp: clamp, toast: toast,
    setFocusShield: setFocusShield, resetFabPos: resetFabPos, renderFabVisual: renderFabVisual,
    data: null, brush: null, canvas: null, reader: null, vault: null, games: null
  };

  var booted = false, pollIv = null, t0 = Date.now();

  async function fire() {
    if (booted || !document.body) return;
    booted = true;
    if (pollIv) { clearInterval(pollIv); pollIv = null; }

    try {
      await loadCssNoCache('style.css');
      await loadModuleNoCache('iot_icons.js', true);
      if (window.IOT_ICON_ASSETS) window.IOT.iconAssets = window.IOT_ICON_ASSETS;

      await loadModuleNoCache('iot_data.js', false);
      if (window.IOT.data && window.IOT.data.init) await window.IOT.data.init();

      mountRootAndEntries();
      if (window.IOT.data && window.IOT.data.applyTheme) {
        window.IOT.data.applyTheme(window.IOT.settings.theme);
      }

      await loadModuleNoCache('iot_brush.js', false);
      await loadModuleNoCache('iot_canvas.js', false);
      await loadModuleNoCache('iot_reader.js', false);
      await loadModuleNoCache('iot_games.js', false);
      await loadModuleNoCache('iot_vault.js', false);

      if (window.IOT.brush && window.IOT.brush.init) window.IOT.brush.init();
      if (window.IOT.canvas && window.IOT.canvas.init) window.IOT.canvas.init();
      if (window.IOT.reader && window.IOT.reader.init) window.IOT.reader.init();
      if (window.IOT.games && window.IOT.games.init) window.IOT.games.init();
      if (window.IOT.vault && window.IOT.vault.init) window.IOT.vault.init();

      setTimeout(mountRootAndEntries, 1600);
      console.log('[InkOfTime] v' + VERSION + ' ready (CSS & JS no-cache).');
    } catch (err) {
      console.warn('[InkOfTime] bootstrap error:', err);
    }
  }

  try {
    var ctx = getCtx();
    var evSrc = (ctx && ctx.eventSource) || window.eventSource;
    var evTypes = (ctx && ctx.event_types) || window.event_types;
    if (evSrc && evTypes && evTypes.APP_READY) evSrc.on(evTypes.APP_READY, fire);
  } catch (_) {}

  pollIv = setInterval(function () {
    var ok = !!(window.SillyTavern || window.extension_settings) && !!document.getElementById('chat');
    if (ok || Date.now() - t0 > 3600) fire();
  }, 250);

})();
