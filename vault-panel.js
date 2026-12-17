(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var currentTab = 'clips';
  var filterType = 'all';
  var filterChar = 'all';
  var sortOrder = 'newest';
  var viewMode = 'cards';
  var searchQuery = '';

  var batchMode = false;
  var selectedIds = {};

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(ts) {
    var d = new Date(ts || Date.now());
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function typeLabel(type) {
    if (type === 'annotated-floor') return '手账定格作品';
    if (type === 'quote') return '单句闪卡';
    return '原楼层藏笺';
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
     安全美化 CSS 作用域镜像器（严格只映射 #chat 子代元素，绝不继承 #chat 自身锁高与锁滚动！）
     ========================================================= */
  function rewriteChatChildRulesOnly(cssBlock) {
    /* 仅匹配 #chat 后跟空格或 > 的子元素选择器（如 #chat .mes），跳过单独的 #chat { height:100vh; overflow:hidden } */
    return String(cssBlock || '').replace(/#chat(?=\s+[.#a-zA-Z\[*>])/g, '.iot-chat-mirror');
  }

  function syncChatScopedCssMirror() {
    var styleId = 'iot-chat-css-mirror';
    var mirror = document.getElementById(styleId);
    if (!mirror) {
      mirror = document.createElement('style');
      mirror.id = styleId;
      document.head.appendChild(mirror);
    }

    var collected = [];
    var styleTags = document.querySelectorAll('style');
    for (var i = 0; i < styleTags.length; i++) {
      var st = styleTags[i];
      if (st.id === styleId || st.id === 'iot-font-penetration-style') continue;
      var txt = st.textContent || '';
      if (txt.indexOf('#chat') >= 0) {
        collected.push(rewriteChatChildRulesOnly(txt));
      }
    }

    for (var s = 0; s < document.styleSheets.length; s++) {
      try {
        var rules = document.styleSheets[s].cssRules;
        if (!rules) continue;
        for (var r = 0; r < rules.length; r++) {
          var cssText = rules[r].cssText || '';
          if (cssText.indexOf('#chat ') >= 0 || cssText.indexOf('#chat>') >= 0) {
            collected.push(rewriteChatChildRulesOnly(cssText));
          }
        }
      } catch (e) {}
    }

    mirror.textContent = collected.join('\n');
  }

  /* =========================================================
     纯收藏楼层导回原聊天引擎（覆盖原楼不留滑动页 / 作为新消息发至文末）
     ========================================================= */
  async function persistAndRefreshMessage(ctx, mesIndex, newRawText) {
    var domMes = document.querySelector('#chat .mes[mesid="' + mesIndex + '"]');
    if (domMes) {
      var textBox = domMes.querySelector('.mes_text');
      if (textBox) {
        var msgObj = ctx.chat[mesIndex];
        if (typeof ctx.messageFormatting === 'function') {
          textBox.innerHTML = ctx.messageFormatting(newRawText, msgObj.name, !!msgObj.is_system, !!msgObj.is_user, mesIndex);
        } else if (typeof window.messageFormatting === 'function') {
          textBox.innerHTML = window.messageFormatting(newRawText, msgObj.name, !!msgObj.is_system, !!msgObj.is_user, mesIndex);
        } else {
          textBox.textContent = newRawText;
        }
      }
    }

    try {
      var evSrc = ctx.eventSource || window.eventSource;
      var evTypes = ctx.event_types || window.event_types;
      if (evSrc && evTypes) {
        if (evTypes.MESSAGE_UPDATED) evSrc.emit(evTypes.MESSAGE_UPDATED, mesIndex);
        if (evTypes.CHARACTER_MESSAGE_RENDERED && !ctx.chat[mesIndex].is_user) {
          evSrc.emit(evTypes.CHARACTER_MESSAGE_RENDERED, mesIndex);
        }
      }
    } catch (e) {}

    try { if (typeof ctx.saveChat === 'function') await ctx.saveChat(); } catch (e) {}
    try { if (typeof window.saveChatConditional === 'function') await window.saveChatConditional(); } catch (e) {}
    try { if (typeof window.saveChat === 'function') await window.saveChat(); } catch (e) {}
  }

  async function overwriteOriginalFloorCleanly(item, contentToWrite) {
    var ctx = IOT.getCtx();
    if (!ctx || !Array.isArray(ctx.chat)) {
      IOT.toast('当前未处于活跃聊天中');
      return false;
    }
    var targetIdx = Number(item.mesId);
    if (!Number.isFinite(targetIdx) || targetIdx < 0 || targetIdx >= ctx.chat.length) {
      IOT.toast('当前聊天不存在 #' + item.mesId + ' 楼');
      return false;
    }

    var msg = ctx.chat[targetIdx];
    msg.mes = contentToWrite;
    msg.swipes = [contentToWrite];
    msg.swipe_id = 0;
    if (msg.swipe_info) msg.swipe_info = [msg.swipe_info[0] || {}];

    await persistAndRefreshMessage(ctx, targetIdx, contentToWrite);
    IOT.toast('已干净覆盖回 #' + targetIdx + ' 楼（无多余滑动页）！');
    return true;
  }

  async function appendClipAsNewEndMessage(item, contentToWrite) {
    var ctx = IOT.getCtx();
    if (!ctx || !Array.isArray(ctx.chat)) {
      IOT.toast('当前未处于活跃聊天中');
      return false;
    }

    var newIdx = ctx.chat.length;
    var isUser = !!item.isUser;
    var speaker = item.speaker || (isUser ? (ctx.name1 || '我') : IOT.getCharName());
    var newMsg = {
      name: speaker,
      is_user: isUser,
      is_system: false,
      send_date: new Date().toISOString(),
      mes: contentToWrite,
      swipes: [contentToWrite],
      swipe_id: 0
    };

    ctx.chat.push(newMsg);
    if (typeof ctx.addOneMessage === 'function') {
      try { ctx.addOneMessage(newMsg); } catch (e) {}
    } else if (typeof window.addOneMessage === 'function') {
      try { window.addOneMessage(newMsg); } catch (e) {}
    }

    await persistAndRefreshMessage(ctx, newIdx, contentToWrite);
    IOT.toast('已作为全新 #' + newIdx + ' 楼发送至聊天末尾！');
    return true;
  }

  function syncFullscreenState() {
    var mask = document.getElementById('iot-modal-mask');
    var ws = document.getElementById('iot-workshop');
    var fsBtn = document.getElementById('iot-ws-fs-btn');
    if (!ws || !mask) return;
    var isFs = !!IOT.settings.fullscreen;
    ws.classList.toggle('iot-fullscreen', isFs);
    mask.classList.toggle('iot-fs-mask', isFs);
    if (fsBtn) fsBtn.innerHTML = IOT.svg(isFs ? 'shrink' : 'expand', 14);
  }

  function renderThemeMenu() {
    var menu = document.getElementById('iot-theme-menu');
    if (!menu) return;
    menu.innerHTML = IOT.THEMES.map(function (t) {
      var active = t.id === IOT.settings.theme ? ' iot-active' : '';
      return '<button type="button" class="iot-theme-opt' + active + '" data-pick-theme="' + t.id + '">' +
        '<span class="iot-swatch-pair"><i style="background:' + t.bg + '"></i><i style="background:' + t.fg + '"></i></span>' +
        '<span>' + escapeHtml(t.name) + '</span>' +
      '</button>';
    }).join('');
  }

  function mountWorkshopModal() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-modal-mask')) return;

    var curThemeObj = IOT.THEMES.find(function (t) { return t.id === IOT.settings.theme; }) || IOT.THEMES[0];

    var mask = document.createElement('div');
    mask.id = 'iot-modal-mask';
    mask.innerHTML =
      '<div id="iot-workshop">' +
        '<div class="iot-ws-header">' +
          '<div class="iot-ws-brand">' +
            IOT.svg('nib', 17) +
            '<span>时光之墨</span>' +
            '<span class="iot-ws-ver">v' + IOT.VERSION + '</span>' +
          '</div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-ws-theme-btn" title="切换主题色卡">' +
              '<span class="iot-swatch-pair" id="iot-header-swatch"><i style="background:' + curThemeObj.bg + '"></i><i style="background:' + curThemeObj.fg + '"></i></span>' +
              '<span id="iot-theme-label">' + escapeHtml(curThemeObj.short || curThemeObj.name) + '</span>' +
            '</button>' +
            '<button type="button" class="iot-icon-btn" id="iot-ws-fs-btn" title="全屏/窗口">' +
              IOT.svg('expand', 14) +
            '</button>' +
            '<button type="button" class="iot-icon-btn" id="iot-ws-close" title="关闭">' +
              IOT.svg('close', 15) +
            '</button>' +
          '</div>' +
        '</div>' +

        '<div id="iot-theme-menu"></div>' +
        '<div class="iot-ws-body" id="iot-ws-body"></div>' +

        '<div class="iot-ws-dock" id="iot-ws-dock">' +
          '<button type="button" class="iot-dock-tab iot-active" data-dock="clips">' + IOT.svg('book', 18) + '<span>藏笺夹</span></button>' +
          '<button type="button" class="iot-dock-tab" data-dock="tools">' + IOT.svg('folder', 18) + '<span>工具库</span></button>' +
          '<button type="button" class="iot-dock-tab iot-center-plus" data-dock="create">' + IOT.svg('plus', 20) + '<span>创作</span></button>' +
          '<button type="button" class="iot-dock-tab" data-dock="companion">' + IOT.svg('sparkle', 18) + '<span>玩伴</span></button>' +
          '<button type="button" class="iot-dock-tab" data-dock="settings">' + IOT.svg('settings', 18) + '<span>设置</span></button>' +
        '</div>' +
      '</div>';

    root.appendChild(mask);
    syncFullscreenState();

    mask.addEventListener('click', function (e) {
      if (e.target === mask) closeWorkshop();
    });

    document.getElementById('iot-ws-close').addEventListener('click', closeWorkshop);

    document.getElementById('iot-ws-fs-btn').addEventListener('click', function () {
      IOT.settings.fullscreen = !IOT.settings.fullscreen;
      IOT.saveSettings();
      syncFullscreenState();
    });

    document.getElementById('iot-ws-theme-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      var tm = document.getElementById('iot-theme-menu');
      renderThemeMenu();
      tm.classList.toggle('iot-open');
    });

    document.getElementById('iot-theme-menu').addEventListener('click', function (e) {
      var opt = e.target.closest('[data-pick-theme]');
      if (!opt) return;
      IOT.applyTheme(opt.getAttribute('data-pick-theme'));
      document.getElementById('iot-theme-menu').classList.remove('iot-open');
      IOT.toast('已应用色卡：' + opt.textContent.trim());
    });

    document.getElementById('iot-workshop').addEventListener('click', function (e) {
      if (!e.target.closest('#iot-theme-menu') && !e.target.closest('#iot-ws-theme-btn')) {
        var tm = document.getElementById('iot-theme-menu');
        if (tm) tm.classList.remove('iot-open');
      }
    });

    document.getElementById('iot-ws-dock').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dock]');
      if (!btn) return;
      switchTab(btn.getAttribute('data-dock'));
    });

    document.getElementById('iot-ws-body').addEventListener('click', handleBodyClick);
  }

  function switchTab(tabId) {
    currentTab = tabId;
    var tabs = document.querySelectorAll('#iot-ws-dock .iot-dock-tab');
    for (var i = 0; i < tabs.length; i++) {
      var id = tabs[i].getAttribute('data-dock');
      if (id === 'create') continue;
      tabs[i].classList.toggle('iot-active', id === tabId);
    }
    var body = document.getElementById('iot-ws-body');
    if (body) body.onclick = null;
    renderBody();
  }

  function parseFloorRangeInput(str, maxLen) {
    var res = [];
    var seen = {};
    String(str || '').split(/[,，\s]+/).forEach(function (part) {
      part = part.replace(/^#/, '').trim();
      if (!part) return;
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = Math.min(Number(m[1]), Number(m[2]));
        var b = Math.max(Number(m[1]), Number(m[2]));
        for (var k = a; k <= b && res.length < 60; k++) {
          if (k >= 0 && k < maxLen && !seen[k]) { seen[k] = true; res.push(k); }
        }
      } else if (/^\d+$/.test(part)) {
        var n = Number(part);
        if (n >= 0 && n < maxLen && !seen[n]) { seen[n] = true; res.push(n); }
      }
    });
    return res;
  }

  /* 快捷藏楼弹窗（严格 await IndexedDB 真实写入完成再弹提示！） */
  function openQuickCollectModal() {
    var sub = ensureSubModal();
    var ctx = IOT.getCtx();
    var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    var total = chat.length;
    var cid = IOT.getChatId() || '';
    var vault = IOT.loadVault();

    var collectedMap = {};
    vault.forEach(function (v) {
      if (v.type === 'raw-floor' && String(v.chatId || '') === cid) {
        collectedMap[String(v.mesId)] = true;
      }
    });

    var recentList = [];
    for (var i = total - 1; i >= Math.max(0, total - 15); i--) {
      var m = chat[i];
      if (!m) continue;
      var raw = IOT.brush ? IOT.brush.stripRawTagsFallback(m.mes || m.content || '') : String(m.mes || '');
      recentList.push({
        mid: i,
        already: !!collectedMap[String(i)],
        speaker: m.name || (m.is_user ? '我' : IOT.getCharName()),
        preview: raw.replace(/\s+/g, ' ').slice(0, 44) || '（富文本/美化卡楼层）'
      });
    }

    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:500px;height:auto;max-height:86vh;">' +
        '<div class="iot-ws-header">' +
          '<div class="iot-ws-brand">' + IOT.svg('bookmark', 16) + '<span>快捷藏楼（共 ' + total + ' 层）</span></div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-qc-screen-pick">去屏幕轻点选楼</button>' +
            '<button type="button" class="iot-icon-btn" id="iot-qc-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="display:flex;flex-direction:column;gap:10px;">' +
          '<div class="iot-clip-card" style="padding:11px;">' +
            '<div style="font-size:12px;font-weight:600;color:var(--iot-accent);">方式一：按楼层号或区间精准收录（IndexedDB 大容量直存）</div>' +
            '<div style="display:flex;gap:6px;margin-top:4px;">' +
              '<input type="text" class="iot-input" id="iot-qc-range" style="flex:1;min-width:0;" placeholder="输入如：12 或 50-55 或 726,728"/>' +
              '<button type="button" class="iot-pill-btn iot-primary" id="iot-qc-range-btn">收录</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);display:flex;justify-content:space-between;align-items:center;">' +
            '<span>方式二：勾选最近楼层</span>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-qc-chk-btn">收藏所勾选楼层</button>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:6px;max-height:42vh;overflow-y:auto;">' +
            (recentList.length ? recentList.map(function (r) {
              return '<label class="iot-clip-card" style="padding:9px 11px;flex-direction:row;align-items:center;gap:9px;cursor:pointer;opacity:' + (r.already ? '0.68' : '1') + ';">' +
                '<input type="checkbox" class="iot-qc-cb" value="' + r.mid + '" ' + (r.already ? 'disabled' : '') + '/>' +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);display:flex;justify-content:space-between;">' +
                    '<span>#' + r.mid + ' 楼 · ' + escapeHtml(r.speaker) + '</span>' +
                    (r.already ? '<span class="iot-badge">★ 已收藏</span>' : '') +
                  '</div>' +
                  '<div style="font-size:12px;color:var(--iot-text-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(r.preview) + '</div>' +
                '</div>' +
              '</label>';
            }).join('') : '<div style="font-size:12px;color:var(--iot-text-sub);text-align:center;padding:16px;">当前暂无聊天楼层</div>') +
          '</div>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    document.getElementById('iot-qc-close').addEventListener('click', closeSubModal);
    document.getElementById('iot-qc-screen-pick').addEventListener('click', function () {
      closeSubModal();
      closeWorkshop();
      if (IOT.brush) IOT.brush.startFloorPickMode();
    });

    function finishBatchResult(res) {
      if (!res || !res.ok) return;
      closeSubModal();
      if (document.getElementById('iot-modal-mask').classList.contains('iot-open')) renderBody();
      if (res.added === 0 && res.skipped > 0) {
        IOT.toast('所选 ' + res.skipped + ' 层均已收藏过，未重复添加');
      } else {
        IOT.toast('成功落盘收录 ' + res.added + ' 层' + (res.skipped ? '（跳过 ' + res.skipped + ' 层重复）' : ''));
      }
    }

    document.getElementById('iot-qc-range-btn').addEventListener('click', async function () {
      var val = document.getElementById('iot-qc-range').value;
      var nums = parseFloorRangeInput(val, total);
      if (!nums.length) { IOT.toast('请输入 0 ~ ' + Math.max(0, total - 1) + ' 之间的有效楼层号'); return; }
      var res = IOT.brush ? await IOT.brush.collectFloorsByNumbers(nums) : { added: 0, skipped: 0, ok: false };
      finishBatchResult(res);
    });

    document.getElementById('iot-qc-chk-btn').addEventListener('click', async function () {
      var cbs = sub.querySelectorAll('.iot-qc-cb:checked');
      var nums = [];
      for (var i = 0; i < cbs.length; i++) nums.push(Number(cbs[i].value));
      if (!nums.length) { IOT.toast('请先勾选未收藏的楼层'); return; }
      var res = IOT.brush ? await IOT.brush.collectFloorsByNumbers(nums) : { added: 0, skipped: 0, ok: false };
      finishBatchResult(res);
    });
  }

  /* =========================================================
     丝滑滚屏原貌阅览室（CSS zoom 锁宽不锁高 + 默认放行 iframe 滚屏手势）
     ========================================================= */
  function activateSandboxScripts(container) {
    if (!container) return;
    var scripts = container.querySelectorAll('script');
    for (var i = 0; i < scripts.length; i++) {
      try {
        var oldS = scripts[i];
        var newS = document.createElement('script');
        for (var a = 0; a < oldS.attributes.length; a++) {
          newS.setAttribute(oldS.attributes[a].name, oldS.attributes[a].value);
        }
        newS.textContent = oldS.textContent;
        oldS.parentNode.replaceChild(newS, oldS);
      } catch (e) {}
    }
  }

  function openViewer(clipId) {
    var vault = IOT.loadVault();
    var item = vault.find(function (c) { return c.id === clipId; });
    if (!item) return;

    syncChatScopedCssMirror();

    var sub = ensureSubModal();
    var displayTitle = item.title || ((item.charName || '藏笺') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));
    var hasSnap = !!item.snapshotImg;
    var activeMode = 'live';
    var iframeClickEnabled = false; /* 默认关闭 iframe 吞手势，保证整页丝滑上下滚动 */
    var overwriteConfirm = false;

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-viewer-box">' +
        '<div class="iot-ws-header">' +
          '<div style="display:flex;align-items:center;gap:6px;flex:1;min-width:0;">' +
            '<input type="text" class="iot-input" id="iot-view-title" style="font-weight:700;flex:1;min-width:80px;padding:6px 9px;" value="' + escapeHtml(displayTitle) + '" placeholder="输入作品名..."/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-title-btn">存名</button>' +
          '</div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-view-exp-btn">' + IOT.svg('image', 14) + '<span>超清PNG</span></button>' +
            '<button type="button" class="iot-icon-btn" id="iot-view-fs-btn">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-icon-btn" id="iot-view-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        '<div style="padding:8px 12px;background:var(--iot-panel);border-bottom:1px solid var(--iot-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-vm-live">原貌排版</button>' +
            (hasSnap ? '<button type="button" class="iot-pill-btn" id="iot-vm-snap">静态定格图</button>' : '') +
            '<button type="button" class="iot-pill-btn" id="iot-vm-edit">' + IOT.svg('edit', 13) + '<span>编辑/导回聊天</span></button>' +
          '</div>' +
          '<button type="button" class="iot-pill-btn" id="iot-toggle-if-touch" style="font-size:11px;padding:4px 9px;">滚屏优先 (点此操作内嵌卡)</button>' +
        '</div>' +

        '<div class="iot-ws-body" id="iot-viewer-stage" style="padding:12px;overflow-y:auto;-webkit-overflow-scrolling:touch;"></div>' +
      '</div>';

    sub.classList.add('iot-open');

    var btnIfTouch = document.getElementById('iot-toggle-if-touch');
    btnIfTouch.addEventListener('click', function () {
      iframeClickEnabled = !iframeClickEnabled;
      btnIfTouch.classList.toggle('iot-primary', iframeClickEnabled);
      btnIfTouch.textContent = iframeClickEnabled ? '内嵌卡可点按 (再点切回顺畅滚屏)' : '滚屏优先 (点此操作内嵌卡)';
      var mirrorEl = document.getElementById('iot-scale-inner');
      if (mirrorEl) mirrorEl.classList.toggle('iot-scroll-pass', !iframeClickEnabled);
    });

    function updateModeButtons() {
      ['live', 'snap', 'edit'].forEach(function (m) {
        var b = document.getElementById('iot-vm-' + m);
        if (b) b.classList.toggle('iot-primary', activeMode === m);
      });
      btnIfTouch.style.display = activeMode === 'live' ? 'inline-flex' : 'none';
    }

    function renderStageContent() {
      var stg = document.getElementById('iot-viewer-stage');
      if (!stg) return;
      updateModeButtons();

      if (activeMode === 'snap' && item.snapshotImg) {
        stg.innerHTML =
          '<div style="text-align:center;">' +
            '<img src="' + item.snapshotImg + '" alt="1:1定格作品" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
          '</div>';
        return;
      }

      if (activeMode === 'edit') {
        var editableSource = item.rawMes || item.text || '';
        stg.innerHTML =
          '<div style="display:flex;flex-direction:column;gap:10px;max-width:680px;margin:0 auto;">' +
            '<div class="iot-clip-card">' +
              '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">编辑藏笺原文 / 导回酒馆聊天（同楼重 roll 不留滑动页）</div>' +
              '<textarea class="iot-textarea" id="iot-edit-raw-ta" style="min-height:290px;font-size:13.5px;"></textarea>' +
              '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">' +
                '<button type="button" class="iot-pill-btn iot-primary" id="iot-btn-save-raw">保存文本修改</button>' +
                (item.mesId !== '' && item.mesId !== undefined
                  ? '<button type="button" class="iot-pill-btn" id="iot-btn-overwrite-floor">' + IOT.svg('layers', 13) + '<span>覆盖回原 #' + escapeHtml(item.mesId) + ' 楼 (不留滑动页)</span></button>'
                  : '') +
                '<button type="button" class="iot-pill-btn" id="iot-btn-append-end">' + IOT.svg('send', 13) + '<span>作为全新消息发送文末</span></button>' +
              '</div>' +
            '</div>' +
          '</div>';

        var ta = document.getElementById('iot-edit-raw-ta');
        ta.value = editableSource;

        document.getElementById('iot-btn-save-raw').addEventListener('click', async function () {
          var newRaw = ta.value;
          var list = IOT.loadVault();
          var target = list.find(function (x) { return x.id === clipId; });
          if (target) {
            target.rawMes = newRaw;
            target.text = IOT.brush ? IOT.brush.stripRawTagsFallback(newRaw) : newRaw;
            if (typeof window.messageFormatting === 'function') {
              try { target.htmlSnapshot = window.messageFormatting(newRaw, target.speaker, false, !!target.isUser, null, {}, false); } catch (e) {}
            } else {
              target.htmlSnapshot = '';
            }
            item = target;
            var ok = await IOT.saveVaultAsync(list);
            if (ok) {
              renderBody();
              IOT.toast('收藏内容已更新落盘！');
            }
          }
        });

        var owBtn = document.getElementById('iot-btn-overwrite-floor');
        if (owBtn) {
          owBtn.addEventListener('click', async function () {
            if (!overwriteConfirm) {
              overwriteConfirm = true;
              owBtn.classList.add('iot-danger');
              owBtn.querySelector('span').textContent = '再点一次确认覆盖 #' + item.mesId + ' 楼';
              setTimeout(function () {
                overwriteConfirm = false;
                if (owBtn.isConnected) {
                  owBtn.classList.remove('iot-danger');
                  owBtn.querySelector('span').textContent = '覆盖回原 #' + item.mesId + ' 楼 (不留滑动页)';
                }
              }, 3500);
              return;
            }
            overwriteConfirm = false;
            await overwriteOriginalFloorCleanly(item, ta.value);
          });
        }

        document.getElementById('iot-btn-append-end').addEventListener('click', async function () {
          await appendClipAsNewEndMessage(item, ta.value);
        });
        return;
      }

      /* 原貌交互沙盒：使用原生 CSS zoom 等比适配宽度，不锁死外框高度，上下滚屏零卡顿！ */
      var lockedW = (item.origWidth && item.origWidth >= 220) ? item.origWidth : 0;
      stg.innerHTML =
        '<div id="iot-scale-outer" style="width:100%;">' +
          '<div class="iot-chat-mirror' + (!iframeClickEnabled ? ' iot-scroll-pass' : '') + '" id="iot-scale-inner" style="' + (lockedW ? ('width:' + lockedW + 'px;margin:0 auto;') : 'width:100%;') + '">' +
            '<div class="mes" is_user="' + (item.isUser ? 'true' : 'false') + '" style="margin:0;padding:8px;border-radius:14px;height:auto !important;max-height:none !important;overflow:visible !important;">' +
              '<div class="mes_block" style="width:100%;margin:0;">' +
                '<div class="mes_text" id="iot-sandbox-mestext" style="position:relative;min-height:80px;margin:0;padding:0;height:auto !important;max-height:none !important;overflow:visible !important;"></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

      var box = document.getElementById('iot-sandbox-mestext');
      if (item.htmlSnapshot) {
        box.innerHTML = item.htmlSnapshot;
        activateSandboxScripts(box);
      } else {
        box.style.whiteSpace = 'pre-wrap';
        box.textContent = item.text || item.rawMes || '';
      }

      var hasOverlay = (Array.isArray(item.strokes) && item.strokes.length) ||
                       (Array.isArray(item.masks) && item.masks.length) ||
                       (Array.isArray(item.texts) && item.texts.length);

      var c = null;
      if (hasOverlay) {
        c = document.createElement('canvas');
        c.className = 'iot-canvas';
        var mLayer = document.createElement('div');
        mLayer.className = 'iot-mask-layer';
        var tLayer = document.createElement('div');
        tLayer.className = 'iot-text-layer';
        box.appendChild(c);
        box.appendChild(mLayer);
        box.appendChild(tLayer);
      }

      function applyZoomAndPaint() {
        var outer = document.getElementById('iot-scale-outer');
        var inner = document.getElementById('iot-scale-inner');
        if (!outer || !inner || !box) return;

        if (lockedW) {
          var availW = outer.clientWidth;
          var ratio = availW > 60 ? Math.min(1.08, availW / lockedW) : 1;
          inner.style.zoom = ratio.toFixed(4);
        }

        if (c && IOT.brush) {
          var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
          var bw = Math.max(20, box.clientWidth);
          var bh = Math.max(20, box.clientHeight);
          if (bh * dpr > 4096) dpr = 4096 / bh;
          c.width = Math.round(bw * dpr);
          c.height = Math.round(bh * dpr);
          var ctx2 = c.getContext('2d');
          ctx2.clearRect(0, 0, c.width, c.height);
          (item.strokes || []).forEach(function (st) {
            IOT.brush.renderStrokeOnCtx(ctx2, c.width, c.height, st);
          });
          IOT.brush.renderOverlayLayersInto(box, item.mesId || '0', item, false);
          Array.prototype.forEach.call(box.querySelectorAll('.iot-mask-strip'), function (strip) {
            strip.onclick = function () { strip.classList.toggle('iot-revealed'); };
          });
        }
      }

      setTimeout(applyZoomAndPaint, 60);
      box.addEventListener('toggle', function () { setTimeout(applyZoomAndPaint, 60); }, true);
      box.addEventListener('click', function () { setTimeout(applyZoomAndPaint, 90); });
    }

    renderStageContent();

    var bLive = document.getElementById('iot-vm-live');
    var bSnap = document.getElementById('iot-vm-snap');
    var bEdit = document.getElementById('iot-vm-edit');
    if (bLive) bLive.addEventListener('click', function () { activeMode = 'live'; renderStageContent(); });
    if (bSnap) bSnap.addEventListener('click', function () { activeMode = 'snap'; renderStageContent(); });
    if (bEdit) bEdit.addEventListener('click', function () { activeMode = 'edit'; renderStageContent(); });

    document.getElementById('iot-save-title-btn').addEventListener('click', async function () {
      var newTitle = document.getElementById('iot-view-title').value.trim();
      if (!newTitle) { IOT.toast('作品名不能为空'); return; }
      var list = IOT.loadVault();
      var target = list.find(function (x) { return x.id === clipId; });
      if (target) {
        target.title = newTitle;
        item = target;
        var ok = await IOT.saveVaultAsync(list);
        if (ok) {
          renderBody();
          IOT.toast('已命名为：《' + newTitle + '》');
        }
      }
    });

    document.getElementById('iot-view-exp-btn').addEventListener('click', async function () {
      var ttl = document.getElementById('iot-view-title').value.trim() || displayTitle;
      if (activeMode !== 'live') {
        activeMode = 'live';
        renderStageContent();
      }
      var liveMes = document.querySelector('#iot-viewer-stage .mes');
      if (liveMes && IOT.brush) {
        /* 临时复位 zoom 为 1 以采集 100% 原始尺寸再乘以 2.4x 超清 PNG */
        var inner = document.getElementById('iot-scale-inner');
        var prevZoom = inner ? inner.style.zoom : '';
        if (inner) inner.style.zoom = '1';
        IOT.toast('正在合成 2.4x 超清无损 PNG...');
        var url = await IOT.brush.captureVisualFloorImage(liveMes, {
          strokes: item.strokes || [],
          masks: item.masks || [],
          texts: item.texts || []
        }, 2.4, 'png');
        if (inner) inner.style.zoom = prevZoom;
        if (url) showImageExportModal(url, ttl);
      } else if (item.snapshotImg) {
        showImageExportModal(item.snapshotImg, ttl);
      }
    });

    document.getElementById('iot-view-fs-btn').addEventListener('click', function () {
      document.getElementById('iot-viewer-box').classList.toggle('iot-fs');
      if (activeMode === 'live') setTimeout(renderStageContent, 60);
    });

    document.getElementById('iot-view-close').addEventListener('click', closeSubModal);
  }

  function showImageExportModal(dataUrl, title) {
    var sub = ensureSubModal();
    var isPng = String(dataUrl || '').indexOf('image/png') >= 0;
    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:580px;height:auto;max-height:90vh;">' +
        '<div class="iot-ws-header">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">超清切图已生成（长按下方图片可存相册）</span>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-dl-img-btn">' + IOT.svg('download', 14) + '<span>下载' + (isPng ? 'PNG' : '图片') + '</span></button>' +
            '<button type="button" class="iot-icon-btn" id="iot-exp-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="text-align:center;padding:14px;">' +
          '<img src="' + dataUrl + '" alt="超清手账切图" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
        '</div>' +
      '</div>';
    sub.classList.add('iot-open');

    document.getElementById('iot-dl-img-btn').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = String(title || 'InkOfTime').replace(/[\\/:*?"<>|]/g, '_') + (isPng ? '.png' : '.jpg');
      a.click();
      IOT.toast('已触发无损下载');
    });
    document.getElementById('iot-exp-close').addEventListener('click', closeSubModal);
  }

  /* ---------- 藏笺夹列表 ---------- */
  function renderClipsTab(body) {
    var all = IOT.loadVault();

    var charStats = {};
    all.forEach(function (it) {
      var cn = (it.charName || '未归类').trim();
      if (!charStats[cn]) charStats[cn] = { count: 0, latest: 0 };
      charStats[cn].count++;
      if ((it.createdAt || 0) > charStats[cn].latest) charStats[cn].latest = it.createdAt || 0;
    });
    var charList = Object.keys(charStats).sort(function (a, b) {
      return charStats[b].latest - charStats[a].latest;
    });
    if (filterChar !== 'all' && !charStats[filterChar]) filterChar = 'all';

    var filtered = all.filter(function (item) {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (filterChar !== 'all' && (item.charName || '未归类').trim() !== filterChar) return false;
      if (searchQuery) {
        var q = searchQuery.toLowerCase();
        var hay = ((item.title || '') + ' ' + (item.text || '') + ' ' + (item.charName || '') + ' ' + (item.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sortOrder === 'oldest') return (a.createdAt || 0) - (b.createdAt || 0);
      if (sortOrder === 'floor-asc') return (Number(a.mesId) || 0) - (Number(b.mesId) || 0);
      if (sortOrder === 'floor-desc') return (Number(b.mesId) || 0) - (Number(a.mesId) || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    var selectedCount = Object.keys(selectedIds).filter(function (k) { return selectedIds[k]; }).length;

    var html =
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px;">' +
        '<input type="text" class="iot-input" id="iot-clip-search" style="flex:1;min-width:130px;" placeholder="搜索作品名、台词、角色..." value="' + escapeHtml(searchQuery) + '"/>' +
        '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="quick-collect">' + IOT.svg('bookmark', 13) + '<span>选楼收藏</span></button>' +
        '<button type="button" class="iot-pill-btn' + (viewMode === 'shelf' ? ' iot-primary' : '') + '" data-ws-act="toggle-shelf">' +
          IOT.svg('folder', 13) + '<span>' + (viewMode === 'shelf' ? '返回卡片流' : '角色书架 (' + charList.length + ')') + '</span>' +
        '</button>' +
        '<button type="button" class="iot-pill-btn' + (batchMode ? ' iot-primary' : '') + '" data-ws-act="toggle-batch">' +
          IOT.svg('check', 13) + '<span>' + (batchMode ? '完成' : '管理') + '</span>' +
        '</button>' +
      '</div>' +

      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' +
        '<select class="iot-select" id="iot-sel-char" style="flex:1;min-width:110px;">' +
          '<option value="all">全部角色 (' + all.length + ')</option>' +
          charList.map(function (cn) {
            return '<option value="' + escapeHtml(cn) + '"' + (filterChar === cn ? ' selected' : '') + '>' +
              escapeHtml(cn) + ' (' + charStats[cn].count + ')</option>';
          }).join('') +
        '</select>' +
        '<select class="iot-select" id="iot-sel-type">' +
          '<option value="all"' + (filterType === 'all' ? ' selected' : '') + '>全部类型</option>' +
          '<option value="annotated-floor"' + (filterType === 'annotated-floor' ? ' selected' : '') + '>手账定格作品</option>' +
          '<option value="raw-floor"' + (filterType === 'raw-floor' ? ' selected' : '') + '>整层藏笺</option>' +
          '<option value="quote"' + (filterType === 'quote' ? ' selected' : '') + '>单句闪卡</option>' +
        '</select>' +
        '<select class="iot-select" id="iot-sel-sort">' +
          '<option value="newest"' + (sortOrder === 'newest' ? ' selected' : '') + '>最新收藏优先</option>' +
          '<option value="oldest"' + (sortOrder === 'oldest' ? ' selected' : '') + '>最早收藏优先</option>' +
          '<option value="floor-asc"' + (sortOrder === 'floor-asc' ? ' selected' : '') + '>按剧情楼层 #0→#999</option>' +
          '<option value="floor-desc"' + (sortOrder === 'floor-desc' ? ' selected' : '') + '>按剧情楼层 #999→#0</option>' +
        '</select>' +
      '</div>';

    if (batchMode) {
      html +=
        '<div class="iot-clip-card" style="margin-bottom:12px;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:9px 12px;">' +
          '<span style="font-size:12px;color:var(--iot-accent);font-weight:600;">已选 ' + selectedCount + ' 项</span>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-all">全选</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-none">清空选择</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-export">导出所选</button>' +
            '<button type="button" class="iot-pill-btn iot-danger" data-ws-act="batch-del">删除所选</button>' +
          '</div>' +
        '</div>';
    }

    if (viewMode === 'shelf') {
      html += charList.length ? (
        '<div class="iot-shelf-grid">' + charList.map(function (cn) {
          return '<div class="iot-shelf-folder" data-open-char="' + escapeHtml(cn) + '">' +
            '<div class="iot-dark-icon-slot">' + IOT.svg('folder', 20) + '</div>' +
            '<div style="min-width:0;flex:1;">' +
              '<div style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(cn) + '</div>' +
              '<div style="font-size:11px;color:var(--iot-text-sub);margin-top:2px;">共 ' + charStats[cn].count + ' 件藏笺</div>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>'
      ) : '<div style="text-align:center;padding:36px;color:var(--iot-text-sub);">暂无角色档案</div>';
    } else if (!filtered.length) {
      html +=
        '<div style="text-align:center;padding:40px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:18px;">' +
          '<div style="margin-bottom:8px;color:var(--iot-accent);">' + IOT.svg('book', 28) + '</div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--iot-text);margin-bottom:6px;">暂无匹配的藏笺作品</div>' +
          '<div style="font-size:12px;line-height:1.6;">藏笺库已升级为 IndexedDB 大容量引擎，点上方「选楼收藏」再多图文楼层也能稳稳存入。</div>' +
        '</div>';
    } else {
      html += '<div class="iot-clip-grid">' + filtered.map(function (item) {
        var isSel = !!selectedIds[item.id];
        var displayTitle = item.title || ((item.charName || '藏笺') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));

        return '<div class="iot-clip-card' + (isSel ? ' iot-selected' : '') + '">' +
          '<div class="iot-clip-meta">' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              (batchMode ? '<input type="checkbox" data-batch-chk="' + escapeHtml(item.id) + '" ' + (isSel ? 'checked' : '') + '/>' : '') +
              '<span class="iot-badge">' + typeLabel(item.type) + '</span>' +
            '</div>' +
            '<span>' + escapeHtml(item.charName || '藏笺') + (item.mesId !== '' && item.mesId !== undefined ? ' · #' + escapeHtml(item.mesId) + '楼' : '') + '</span>' +
          '</div>' +

          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
            '<span style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(displayTitle) + '</span>' +
            '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">打开阅览</button>' +
          '</div>' +

          (item.snapshotImg
            ? '<div class="iot-snap-thumb-wrap" data-view-clip="' + escapeHtml(item.id) + '"><img src="' + item.snapshotImg + '" alt="原楼层定格快照"/></div>'
            : '<div class="iot-clip-preview-box" data-view-clip="' + escapeHtml(item.id) + '">' + escapeHtml((item.text || '点击展开原楼层美化与小剧场排版').slice(0, 220)) + '</div>'
          ) +

          '<div class="iot-clip-meta" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span>' + formatTime(item.createdAt) + '</span>' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">编辑/导回</button>' +
              '<button type="button" class="iot-pill-btn iot-danger" data-del-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">删</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
    }

    body.innerHTML = html;

    var sInput = document.getElementById('iot-clip-search');
    if (sInput) {
      sInput.addEventListener('input', function () {
        searchQuery = sInput.value;
        renderClipsTab(body);
        var again = document.getElementById('iot-clip-search');
        if (again) {
          again.focus();
          again.setSelectionRange(searchQuery.length, searchQuery.length);
        }
      });
    }

    var selChar = document.getElementById('iot-sel-char');
    if (selChar) selChar.addEventListener('change', function () { filterChar = selChar.value; viewMode = 'cards'; renderClipsTab(body); });
    var selType = document.getElementById('iot-sel-type');
    if (selType) selType.addEventListener('change', function () { filterType = selType.value; viewMode = 'cards'; renderClipsTab(body); });
    var selSort = document.getElementById('iot-sel-sort');
    if (selSort) selSort.addEventListener('change', function () { sortOrder = selSort.value; renderClipsTab(body); });
  }

  function renderCreateTab(body) {
    body.innerHTML =
      '<div style="max-width:480px;margin:10px auto;display:flex;flex-direction:column;gap:12px;">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);margin-bottom:2px;">高颜值 RP 楼层书写 · 批注 · 同楼重 roll 归档</div>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-draw" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;border-color:var(--iot-border-strong);">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('pen', 20) + '</div>' +
          '<div><div style="font-weight:700;font-size:14px;">进入当前楼层书写与批注</div><div style="font-size:12px;color:var(--iot-text-sub);">新版增量笔尖印章 · 20款名家字库打字签 · 2.4x 超清 PNG 导图</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="quick-collect" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('layers', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">选楼收藏（IndexedDB 大容量库）</div><div style="font-size:12px;color:var(--iot-text-sub);">自动查重不堆废卡，支持编辑原文与一键覆盖回原楼层不留滑动页</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-tools" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('type', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">画世界波形笔刷工坊 & 20款名家字库舱</div><div style="font-size:12px;color:var(--iot-text-sub);">吸顶实时试写板、笔触波形卡片与 Zeoseven 字库一键扩展</div></div>' +
        '</button>' +
      '</div>';
  }

  function renderCompanionTab(body) {
    var games = [
      ['pictionary', '你画我猜', '灵魂画手大对决'],
      ['cojournal',  '共写手账', '今日份心动交换'],
      ['secret',     'TA的手账', '偷偷翻看TA的秘密'],
      ['bubble',     '陪聊气泡', '作画时的专属挂件'],
      ['moment',     '有趣瞬间', '分享有趣瞬间'],
      ['fortune',    '幸运占卜', '测测今日运势']
    ];
    body.innerHTML =
      '<div class="iot-game-grid">' +
        games.map(function (g) {
          return '<div class="iot-game-card" data-game-card="' + g[0] + '">' +
            '<div>' + IOT.pixelSvg(g[0], 92) + '</div>' +
            '<div style="font-size:15px;font-weight:700;color:var(--iot-text);margin-top:2px;">' + g[1] + '</div>' +
            '<div style="font-size:11.5px;color:var(--iot-text-sub);">' + g[2] + '</div>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  function renderSettingsTab(body) {
    var usedFloors = IOT.brush ? IOT.brush.getUsedFloors() : [];
    var diag = IOT.getStorageDiag ? IOT.getStorageDiag() : { engine: 'IndexedDB', count: 0, sizeMB: '0.00', lastWriteOk: true, lastWriteTime: '-' };

    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:13px;max-width:560px;margin:0 auto;">' +
        '<div class="iot-clip-card" style="border-color:var(--iot-border-strong);">' +
          '<div style="font-weight:700;font-size:13px;color:var(--iot-accent);">存储引擎健康诊断看板</div>' +
          '<div style="font-size:12px;color:var(--iot-text);line-height:1.65;">' +
            '<div>当前引擎：<b>' + escapeHtml(diag.engine) + '</b>（不受 5MB 上限限制）</div>' +
            '<div>馆藏总量：<b>' + diag.count + ' 件作品</b>（约占用 ' + diag.sizeMB + ' MB）</div>' +
            '<div>最近写入：' + (diag.lastWriteOk ? '<span style="color:#85d1a0;">正常 (' + escapeHtml(diag.lastWriteTime) + ')</span>' : '<span style="color:#e07a7a;">异常：' + escapeHtml(diag.lastError) + '</span>') + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">当前聊天原楼层驻留画布 (' + usedFloors.length + ' / ' + IOT.MAX_FLOORS + ' 层)</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);line-height:1.5;">已收入「藏笺夹」的作品永久独立保存，释放下方原楼层画布不会影响藏笺夹里的作品：</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">' +
            (usedFloors.length ? usedFloors.map(function (mid) {
              return '<button type="button" class="iot-pill-btn" data-free-mid="' + escapeHtml(mid) + '">释放 #' + escapeHtml(mid) + ' 楼原画布 ✕</button>';
            }).join('') : '<span style="font-size:12px;color:var(--iot-text-sub);">当前聊天暂无驻留画布</span>') +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">悬浮球外观与贴边设置</div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-set-showfab" ' + (IOT.settings.showFab ? 'checked' : '') + '/>' +
            '<span>显示屏幕常驻悬浮球</span>' +
          '</label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-set-snap" ' + (IOT.settings.fabSnap ? 'checked' : '') + '/>' +
            '<span>紧贴屏幕最边缘 (14px内) 自动半隐收纳</span>' +
          '</label>' +
          '<div style="display:flex;gap:8px;margin-top:4px;">' +
            '<input type="text" class="iot-input" id="iot-set-faburl" style="flex:1;min-width:0;" placeholder="自定义悬浮球图片 URL" value="' + escapeHtml(IOT.settings.customFabUrl || '') + '"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="save-faburl">应用</button>' +
          '</div>' +
          '<div><button type="button" class="iot-pill-btn" data-ws-act="reset-fab">一键重置悬浮球至右下角</button></div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">全馆备份与外部收藏 JSON 搬家（共 ' + diag.count + ' 件）</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="export-json">' + IOT.svg('download', 14) + '<span>导出全馆 JSON 备份</span></button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="import-json">' + IOT.svg('upload', 14) + '<span>导入备份 / 旧收藏搬家</span></button>' +
            '<input type="file" id="iot-import-file" accept=".json" style="display:none;"/>' +
          '</div>' +
        '</div>' +
      '</div>';

    var chkFab = document.getElementById('iot-set-showfab');
    chkFab.addEventListener('change', function () {
      IOT.settings.showFab = !!chkFab.checked;
      IOT.saveSettings();
      var fab = document.getElementById('iot-fab');
      if (fab) fab.style.display = IOT.settings.showFab ? 'flex' : 'none';
      var extChk = document.getElementById('iot-ext-show-fab');
      if (extChk) extChk.checked = IOT.settings.showFab;
    });

    var chkSnap = document.getElementById('iot-set-snap');
    chkSnap.addEventListener('change', function () {
      IOT.settings.fabSnap = !!chkSnap.checked;
      IOT.saveSettings();
    });

    var fileIn = document.getElementById('iot-import-file');
    fileIn.addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = async function () {
        try {
          var parsed = JSON.parse(String(reader.result || ''));
          var list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed.bookmarks) ? parsed.bookmarks : []));
          if (!list.length) { IOT.toast('未识别到有效收藏条目'); return; }
          var current = IOT.loadVault();
          var existingIds = {};
          current.forEach(function (c) { existingIds[c.id] = true; });
          var added = 0;
          list.forEach(function (raw, idx) {
            var id = raw.id || ('imp_' + Date.now() + '_' + idx);
            if (existingIds[id]) return;
            var cname = raw.charName || raw.character || raw.name || '导入藏笺';
            var mid = String(raw.mesId !== undefined ? raw.mesId : (raw.mesid || ''));
            var rawText = raw.rawMes || raw.mes || raw.text || raw.content || '';
            current.push({
              id: id,
              title: raw.title || (cname + (mid ? ' · #' + mid + '楼' : '')),
              type: raw.type || 'raw-floor',
              charName: cname,
              speaker: raw.speaker || raw.name || '',
              isUser: !!raw.isUser,
              chatId: raw.chatId || '',
              mesId: mid,
              origWidth: raw.origWidth || 0,
              rawMes: rawText,
              text: raw.text || rawText,
              htmlSnapshot: raw.htmlSnapshot || '',
              snapshotImg: raw.snapshotImg || '',
              strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
              masks: Array.isArray(raw.masks) ? raw.masks : [],
              texts: Array.isArray(raw.texts) ? raw.texts : [],
              tags: Array.isArray(raw.tags) ? raw.tags : ['外部导入'],
              createdAt: raw.createdAt || Date.now()
            });
            added++;
          });
          var ok = await IOT.saveVaultAsync(current);
          if (ok) {
            renderSettingsTab(body);
            IOT.toast('成功导入 ' + added + ' 件藏笺！');
          }
        } catch (err) {
          IOT.toast('JSON 文件解析失败');
        }
      };
      reader.readAsText(file);
    });
  }

  function renderBody() {
    var body = document.getElementById('iot-ws-body');
    if (!body) return;
    if (currentTab === 'clips') renderClipsTab(body);
    else if (currentTab === 'tools' && IOT.tools) IOT.tools.renderToolsTabInto(body);
    else if (currentTab === 'create') renderCreateTab(body);
    else if (currentTab === 'companion') renderCompanionTab(body);
    else renderSettingsTab(body);
  }

  function exportJsonBlob(items, prefix) {
    var blob = new Blob([JSON.stringify({
      plugin: 'InkOfTime',
      version: IOT.VERSION,
      author: IOT.AUTHOR,
      exportedAt: new Date().toISOString(),
      items: items
    }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (prefix || 'InkOfTime_Vault_') + Date.now() + '.json';
    a.click();
  }

  async function handleBodyClick(e) {
    if (currentTab === 'tools') return;

    var folderEl = e.target.closest('[data-open-char]');
    if (folderEl) {
      filterChar = folderEl.getAttribute('data-open-char');
      viewMode = 'cards';
      renderBody();
      return;
    }

    var bChk = e.target.closest('[data-batch-chk]');
    if (bChk) {
      var bid = bChk.getAttribute('data-batch-chk');
      selectedIds[bid] = !!bChk.checked;
      renderBody();
      return;
    }

    var viewBtn = e.target.closest('[data-view-clip]');
    if (viewBtn) {
      var vid = viewBtn.getAttribute('data-view-clip');
      if (batchMode) {
        selectedIds[vid] = !selectedIds[vid];
        renderBody();
        return;
      }
      openViewer(vid);
      return;
    }

    var delBtn = e.target.closest('[data-del-clip]');
    if (delBtn) {
      var id = delBtn.getAttribute('data-del-clip');
      var next = IOT.loadVault().filter(function (c) { return c.id !== id; });
      delete selectedIds[id];
      await IOT.saveVaultAsync(next);
      renderBody();
      IOT.toast('已移除该件作品');
      return;
    }

    var freeBtn = e.target.closest('[data-free-mid]');
    if (freeBtn && IOT.brush) {
      IOT.brush.clearFloorByMid(freeBtn.getAttribute('data-free-mid'));
      renderBody();
      IOT.toast('已释放该楼层原画布');
      return;
    }

    var gameCard = e.target.closest('[data-game-card]');
    if (gameCard) {
      IOT.toast('独立双 API 玩伴互动将在下一阶段开启');
      return;
    }

    var actBtn = e.target.closest('[data-ws-act]');
    if (!actBtn) return;
    var act = actBtn.getAttribute('data-ws-act');

    if (act === 'quick-collect') {
      openQuickCollectModal();
    } else if (act === 'go-tools') {
      switchTab('tools');
    } else if (act === 'toggle-shelf') {
      viewMode = viewMode === 'shelf' ? 'cards' : 'shelf';
      renderBody();
    } else if (act === 'go-draw') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.enterDraw();
    } else if (act === 'toggle-batch') {
      batchMode = !batchMode;
      if (!batchMode) selectedIds = {};
      renderBody();
    } else if (act === 'batch-all') {
      IOT.loadVault().forEach(function (it) { selectedIds[it.id] = true; });
      renderBody();
    } else if (act === 'batch-none') {
      selectedIds = {};
      renderBody();
    } else if (act === 'batch-del') {
      var remain = IOT.loadVault().filter(function (it) { return !selectedIds[it.id]; });
      await IOT.saveVaultAsync(remain);
      selectedIds = {};
      renderBody();
      IOT.toast('已批量删除所选作品');
    } else if (act === 'batch-export') {
      var chosen = IOT.loadVault().filter(function (it) { return !!selectedIds[it.id]; });
      if (!chosen.length) { IOT.toast('请先勾选至少一件作品'); return; }
      exportJsonBlob(chosen, 'InkOfTime_Selected_');
      IOT.toast('已导出所选的 ' + chosen.length + ' 件作品');
    } else if (act === 'save-faburl') {
      var uInp = document.getElementById('iot-set-faburl');
      IOT.settings.customFabUrl = uInp ? uInp.value.trim() : '';
      IOT.saveSettings();
      IOT.renderFabIcon();
      IOT.toast('悬浮球图标已更新');
    } else if (act === 'reset-fab') {
      IOT.resetFabPos();
    } else if (act === 'export-json') {
      exportJsonBlob(IOT.loadVault(), 'InkOfTime_Vault_');
      IOT.toast('全馆备份已导出');
    } else if (act === 'import-json') {
      var f = document.getElementById('iot-import-file');
      if (f) f.click();
    }
  }

  function openWorkshop(tabId) {
    mountWorkshopModal();
    if (tabId) currentTab = tabId;
    var mask = document.getElementById('iot-modal-mask');
    if (mask) mask.classList.add('iot-open');
    syncFullscreenState();
    switchTab(currentTab);
  }

  function closeWorkshop() {
    var mask = document.getElementById('iot-modal-mask');
    if (mask) mask.classList.remove('iot-open');
  }

  IOT.vault = {
    init: function () {
      mountWorkshopModal();
    },
    open: openWorkshop,
    close: closeWorkshop,
    refresh: renderBody,
    openQuickCollectModal: openQuickCollectModal,
    showImageExportModal: showImageExportModal
  };

})();
