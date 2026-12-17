(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var currentTab = 'clips';
  var filterType = 'all';
  var filterChar = 'all';
  var sortOrder = 'newest'; // newest | oldest | floor-asc | floor-desc
  var viewMode = 'cards';   // cards | shelf (角色档案文件夹视图，防角色爆炸)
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

  /* =========================================================
     悬浮球「快捷藏楼」二合一弹窗（直接勾选楼层 / 输入楼层号区间 / 屏幕轻点）
     ========================================================= */
  function openQuickCollectModal() {
    var sub = ensureSubModal();
    var ctx = IOT.getCtx();
    var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    var total = chat.length;

    /* 默认展示最近 15 层带开头文字预览，方便直接打钩 */
    var recentList = [];
    for (var i = total - 1; i >= Math.max(0, total - 15); i--) {
      var m = chat[i];
      if (!m) continue;
      var raw = IOT.brush ? IOT.brush.stripRawTagsFallback(m.mes || m.content || '') : String(m.mes || '');
      recentList.push({
        mid: i,
        speaker: m.name || (m.is_user ? '我' : IOT.getCharName()),
        preview: raw.replace(/\s+/g, ' ').slice(0, 46) || '（富文本/美化卡楼层）'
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
            '<div style="font-size:12px;font-weight:600;color:var(--iot-accent);">方式一：按楼层号或区间精准收录（免翻页）</div>' +
            '<div style="display:flex;gap:6px;margin-top:4px;">' +
              '<input type="text" class="iot-input" id="iot-qc-range" style="flex:1;min-width:0;" placeholder="输入如：12 或 50-55 或 726,728"/>' +
              '<button type="button" class="iot-pill-btn iot-primary" id="iot-qc-range-btn">收录</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);display:flex;justify-content:space-between;align-items:center;">' +
            '<span>方式二：直接勾选最近楼层</span>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-qc-chk-btn">收藏所勾选楼层</button>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:6px;max-height:42vh;overflow-y:auto;">' +
            (recentList.length ? recentList.map(function (r) {
              return '<label class="iot-clip-card" style="padding:9px 11px;flex-direction:row;align-items:center;gap:9px;cursor:pointer;">' +
                '<input type="checkbox" class="iot-qc-cb" value="' + r.mid + '"/>' +
                '<div style="min-width:0;flex:1;">' +
                  '<div style="font-size:12px;font-weight:700;color:var(--iot-accent);">#' + r.mid + ' 楼 · ' + escapeHtml(r.speaker) + '</div>' +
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

    document.getElementById('iot-qc-range-btn').addEventListener('click', function () {
      var val = document.getElementById('iot-qc-range').value;
      var nums = parseFloorRangeInput(val, total);
      if (!nums.length) { IOT.toast('请输入 0 ~ ' + Math.max(0, total - 1) + ' 之间的有效楼层号'); return; }
      var got = IOT.brush ? IOT.brush.collectFloorsByNumbers(nums) : 0;
      closeSubModal();
      if (document.getElementById('iot-modal-mask').classList.contains('iot-open')) renderBody();
      IOT.toast('成功收录 ' + got + ' 层记录至藏笺夹！');
    });

    document.getElementById('iot-qc-chk-btn').addEventListener('click', function () {
      var cbs = sub.querySelectorAll('.iot-qc-cb:checked');
      var nums = [];
      for (var i = 0; i < cbs.length; i++) nums.push(Number(cbs[i].value));
      if (!nums.length) { IOT.toast('请先勾选至少一个楼层'); return; }
      var got = IOT.brush ? IOT.brush.collectFloorsByNumbers(nums) : 0;
      closeSubModal();
      if (document.getElementById('iot-modal-mask').classList.contains('iot-open')) renderBody();
      IOT.toast('成功收录 ' + got + ' 层记录至藏笺夹！');
    });
  }

  /* =========================================================
     全屏定格阅览室（支持：① 1:1 截图级手账定格图；② #chat 同名样式沙盒展开小剧场）
     ========================================================= */
  function openViewer(clipId) {
    var vault = IOT.loadVault();
    var item = vault.find(function (c) { return c.id === clipId; });
    if (!item) return;

    var sub = ensureSubModal();
    var displayTitle = item.title || ((item.charName || '藏笺') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));
    var hasSnap = !!item.snapshotImg;
    var activeTab = hasSnap ? 'snap' : 'live';

    sub.innerHTML =
      '<div class="iot-sub-box" id="iot-viewer-box">' +
        '<div class="iot-ws-header">' +
          '<div style="display:flex;align-items:center;gap:6px;flex:1;min-width:0;">' +
            '<input type="text" class="iot-input" id="iot-view-title" style="font-weight:700;flex:1;min-width:80px;padding:6px 9px;" value="' + escapeHtml(displayTitle) + '" placeholder="输入作品名..."/>' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-save-title-btn">存名</button>' +
          '</div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-view-exp-btn" title="导出图片">' + IOT.svg('image', 14) + '<span>导图</span></button>' +
            '<button type="button" class="iot-icon-btn" id="iot-view-fs-btn" title="全屏切换">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-icon-btn" id="iot-view-close" title="关闭">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

        '<div style="padding:8px 14px;background:var(--iot-panel);border-bottom:1px solid var(--iot-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<span style="font-size:12px;color:var(--iot-text-sub);">' + escapeHtml(item.charName || '藏笺') + (item.mesId ? ' · #' + escapeHtml(item.mesId) + '楼' : '') + '</span>' +
          '<div style="display:flex;gap:6px;">' +
            (hasSnap ? '<button type="button" class="iot-pill-btn iot-primary" id="iot-vt-snap">1:1 定格手账画作</button>' : '') +
            '<button type="button" class="iot-pill-btn' + (!hasSnap ? ' iot-primary' : '') + '" id="iot-vt-live">原楼层交互排版 (可点开小剧场)</button>' +
          '</div>' +
        '</div>' +

        '<div class="iot-ws-body" id="iot-viewer-stage" style="padding:14px;"></div>' +
      '</div>';

    sub.classList.add('iot-open');

    function renderStageContent() {
      var stg = document.getElementById('iot-viewer-stage');
      if (!stg) return;

      if (activeTab === 'snap' && item.snapshotImg) {
        stg.innerHTML =
          '<div style="text-align:center;">' +
            '<img src="' + item.snapshotImg + '" alt="1:1定格作品" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
          '</div>';
        return;
      }

      /* 使用 .mes 与 .mes_text 同名沙盒包裹，让酒馆美化卡 CSS 和 <details> 小剧场全部生效！ */
      stg.innerHTML =
        '<div class="mes" style="position:relative;padding:14px;border-radius:14px;background:var(--iot-card);border:1px solid var(--iot-border);">' +
          '<div class="mes_block" style="width:100%;">' +
            '<div class="mes_text" id="iot-sandbox-mestext" style="position:relative;min-height:120px;"></div>' +
          '</div>' +
        '</div>';

      var box = document.getElementById('iot-sandbox-mestext');
      if (item.htmlSnapshot) {
        box.innerHTML = item.htmlSnapshot;
      } else {
        box.style.whiteSpace = 'pre-wrap';
        box.textContent = item.text || '';
      }

      /* 若有涂鸦或遮罩，在原排版沙盒上同步挂载可交互遮罩层与墨迹 */
      if ((Array.isArray(item.strokes) && item.strokes.length) || (Array.isArray(item.masks) && item.masks.length)) {
        var c = document.createElement('canvas');
        c.className = 'iot-canvas';
        var mLayer = document.createElement('div');
        mLayer.className = 'iot-mask-layer';
        box.appendChild(c);
        box.appendChild(mLayer);

        var paintOverlay = function () {
          var dpr = Math.min(window.devicePixelRatio || 1, 2);
          var w = Math.max(20, box.clientWidth);
          var h = Math.max(20, box.clientHeight);
          if (h * dpr > 3840) dpr = 3840 / h;
          c.width = Math.round(w * dpr);
          c.height = Math.round(h * dpr);
          var ctx2 = c.getContext('2d');
          ctx2.clearRect(0, 0, c.width, c.height);
          if (IOT.brush && Array.isArray(item.strokes)) {
            item.strokes.forEach(function (st) {
              IOT.brush.renderStrokeOnCtx(ctx2, c.width, c.height, st);
            });
          }
          mLayer.innerHTML = '';
          if (Array.isArray(item.masks)) {
            item.masks.forEach(function (m) {
              var strip = document.createElement('div');
              strip.className = 'iot-mask-strip' + (m.revealed ? ' iot-revealed' : '');
              strip.setAttribute('data-mstyle', m.style || 'washi');
              strip.style.left = (m.x * 100).toFixed(2) + '%';
              strip.style.top = (m.y * 100).toFixed(2) + '%';
              strip.style.width = (m.w * 100).toFixed(2) + '%';
              strip.style.height = (m.h * 100).toFixed(2) + '%';
              strip.addEventListener('click', function () {
                strip.classList.toggle('iot-revealed');
              });
              mLayer.appendChild(strip);
            });
          }
        };
        setTimeout(paintOverlay, 60);
        box.addEventListener('toggle', function () { setTimeout(paintOverlay, 50); }, true);
      }
    }

    renderStageContent();

    var btnSnap = document.getElementById('iot-vt-snap');
    var btnLive = document.getElementById('iot-vt-live');
    if (btnSnap && btnLive) {
      btnSnap.addEventListener('click', function () {
        activeTab = 'snap';
        btnSnap.classList.add('iot-primary');
        btnLive.classList.remove('iot-primary');
        renderStageContent();
      });
      btnLive.addEventListener('click', function () {
        activeTab = 'live';
        btnLive.classList.add('iot-primary');
        btnSnap.classList.remove('iot-primary');
        renderStageContent();
      });
    }

    document.getElementById('iot-save-title-btn').addEventListener('click', function () {
      var newTitle = document.getElementById('iot-view-title').value.trim();
      if (!newTitle) { IOT.toast('作品名不能为空'); return; }
      var list = IOT.loadVault();
      var target = list.find(function (x) { return x.id === clipId; });
      if (target) {
        target.title = newTitle;
        IOT.saveVault(list);
        renderBody();
        IOT.toast('已命名为：《' + newTitle + '》');
      }
    });

    document.getElementById('iot-view-exp-btn').addEventListener('click', async function () {
      var ttl = document.getElementById('iot-view-title').value.trim() || displayTitle;
      if (item.snapshotImg && activeTab === 'snap') {
        showImageExportModal(item.snapshotImg, ttl);
        return;
      }
      var liveMes = document.querySelector('#iot-viewer-stage .mes');
      if (liveMes && IOT.brush) {
        IOT.toast('正在合成当前排版长图...');
        var url = await IOT.brush.captureVisualFloorImage(liveMes, { strokes: item.strokes || [], masks: item.masks || [] }, 1.8);
        if (url) showImageExportModal(url, ttl);
      }
    });

    document.getElementById('iot-view-fs-btn').addEventListener('click', function () {
      document.getElementById('iot-viewer-box').classList.toggle('iot-fs');
    });

    document.getElementById('iot-view-close').addEventListener('click', closeSubModal);
  }

  function showImageExportModal(dataUrl, title) {
    var sub = ensureSubModal();
    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:560px;height:auto;max-height:90vh;">' +
        '<div class="iot-ws-header">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">长按下方图片即可存相册</span>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn iot-primary" id="iot-dl-img-btn">' + IOT.svg('download', 14) + '<span>下载PNG</span></button>' +
            '<button type="button" class="iot-icon-btn" id="iot-exp-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="iot-ws-body" style="text-align:center;padding:14px;">' +
          '<img src="' + dataUrl + '" alt="手账切图" style="max-width:100%;border-radius:12px;border:1px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>' +
        '</div>' +
      '</div>';
    sub.classList.add('iot-open');

    document.getElementById('iot-dl-img-btn').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = String(title || 'InkOfTime').replace(/[\\/:*?"<>|]/g, '_') + '.jpg';
      a.click();
      IOT.toast('已触发下载');
    });
    document.getElementById('iot-exp-close').addEventListener('click', closeSubModal);
  }

  /* =========================================================
     藏笺夹主视图：角色档案书架双视图 + 紧凑下拉角色/排序筛选（防百角色爆栏）
     ========================================================= */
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

    /* 多维排序引擎 */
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
      '</div>';

    /* 紧凑三联下拉筛选栏（角色不爆排 + 时间/楼层号排序 + 类型分类） */
    html +=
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

    /* 视图 A：角色档案文件夹网格（角色再多也清爽不拥挤） */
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
          '<div style="font-size:12px;line-height:1.6;">点上方「选楼收藏」可按楼层号收录任意旧楼层，或在楼层涂鸦后点书签键定格 1:1 截图级手账作品。</div>' +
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
            '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">查看全文</button>' +
          '</div>' +

          (item.snapshotImg
            ? '<div class="iot-snap-thumb-wrap" data-view-clip="' + escapeHtml(item.id) + '"><img src="' + item.snapshotImg + '" alt="原楼层定格快照"/></div>'
            : '<div class="iot-clip-preview-box" data-view-clip="' + escapeHtml(item.id) + '">' + escapeHtml((item.text || '点击展开原楼层美化与小剧场排版').slice(0, 220)) + '</div>'
          ) +

          '<div class="iot-clip-meta" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span>' + formatTime(item.createdAt) + '</span>' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">改名/小剧场</button>' +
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
    if (selChar) {
      selChar.addEventListener('change', function () {
        filterChar = selChar.value;
        viewMode = 'cards';
        renderClipsTab(body);
      });
    }
    var selType = document.getElementById('iot-sel-type');
    if (selType) {
      selType.addEventListener('change', function () {
        filterType = selType.value;
        viewMode = 'cards';
        renderClipsTab(body);
      });
    }
    var selSort = document.getElementById('iot-sel-sort');
    if (selSort) {
      selSort.addEventListener('change', function () {
        sortOrder = selSort.value;
        renderClipsTab(body);
      });
    }
  }

  function renderCreateTab(body) {
    body.innerHTML =
      '<div style="max-width:480px;margin:10px auto;display:flex;flex-direction:column;gap:12px;">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);margin-bottom:2px;">专注于酒馆楼层的批注与珍藏</div>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-draw" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;border-color:var(--iot-border-strong);">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('pen', 20) + '</div>' +
          '<div><div style="font-weight:700;font-size:14px;">进入当前楼层涂鸦批注</div><div style="font-size:12px;color:var(--iot-text-sub);">柳叶尖锋钢笔 · 零漏墨水彩荧光笔 · 4款100%不透字遮罩胶带</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="quick-collect" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('layers', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">按楼层号 / 勾选收藏历史楼层</div><div style="font-size:12px;color:var(--iot-text-sub);">支持输入楼层区间免翻页收录，完整保留美化卡与尾部折叠小剧场</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-pick" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('bookmark', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">回到聊天屏幕轻点藏楼</div><div style="font-size:12px;color:var(--iot-text-sub);">点哪层收哪层，若该层画了手账将自动生成 1:1 截图级定格作品</div></div>' +
        '</button>' +
      '</div>';
  }

  function renderToolsTab(body) {
    var folders = [
      ['柳叶尖锋勾线笔组', '已升级 · 多边形包络出锋 + 离屏合成零漏墨'],
      ['水彩护眼荧光笔组', '已激活 · 单路径不糊字 + 水平自动拉直'],
      ['四式严密记忆遮罩', '已升级 · 100%不透字（波点和纸/纯色/马赛克/印章）'],
      ['可调参几何波浪尺', '已激活 · 支持波长疏密、起伏高度与虚线描边'],
      ['原貌视觉快照合成器', '已升级 · 1:1 定格美化卡真实画面与小剧场沙盒']
    ];
    body.innerHTML =
      '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:12px;">当前已装配的核心笔刷与快照引擎：</div>' +
      '<div class="iot-clip-grid">' +
        folders.map(function (f) {
          return '<div class="iot-clip-card" style="flex-direction:row;align-items:center;gap:12px;">' +
            '<div class="iot-dark-icon-slot">' + IOT.svg('folder', 20) + '</div>' +
            '<div><div style="font-size:13px;font-weight:600;">' + f[0] + '</div><div style="font-size:11px;color:var(--iot-text-sub);margin-top:3px;">' + f[1] + '</div></div>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  function renderCompanionTab(body) {
    var games = [
      ['pictionary', '你画我猜', '灵魂画手大对决'],
      ['cojournal',  '共写手账', '今日份心动交换'],
      ['secret',     'TA的手账', '偷偷翻看TA的秘密'],
      ['bubble',     '陪聊气泡', '作画时的专属挂件'],
      ['moment',     '有趣瞬间', '分享有趣定格瞬间'],
      ['fortune',    '幸运占卜', '测测今日运势']
    ];
    body.innerHTML =
      '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:12px;">24×24 逐格精修像素图标（随右上角主题色卡自动换色，已彻底清除显卡残影框）：</div>' +
      '<div class="iot-game-grid">' +
        games.map(function (g) {
          return '<div class="iot-game-card" data-game-card="' + g[0] + '">' +
            '<div>' + IOT.pixelSvg(g[0], 64) + '</div>' +
            '<div style="font-size:14px;font-weight:700;color:var(--iot-text);">' + g[1] + '</div>' +
            '<div style="font-size:11px;color:var(--iot-text-sub);">' + g[2] + '</div>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  function renderSettingsTab(body) {
    var usedFloors = IOT.brush ? IOT.brush.getUsedFloors() : [];
    var vaultCount = IOT.loadVault().length;

    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:14px;max-width:560px;margin:0 auto;">' +
        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">当前聊天原楼层驻留画布 (' + usedFloors.length + ' / ' + IOT.MAX_FLOORS + ' 层)</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);line-height:1.5;">已定格收入「藏笺夹」的作品永久独立保存，释放下方原楼层画布不会影响藏笺夹里的作品：</div>' +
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
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">全馆备份与外部收藏 JSON 搬家（共 ' + vaultCount + ' 件）</div>' +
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
      reader.onload = function () {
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
            current.push({
              id: id,
              title: raw.title || (cname + (mid ? ' · #' + mid + '楼' : '')),
              type: raw.type || 'raw-floor',
              charName: cname,
              speaker: raw.speaker || raw.name || '',
              chatId: raw.chatId || '',
              mesId: mid,
              text: raw.text || raw.mes || raw.content || '',
              htmlSnapshot: raw.htmlSnapshot || '',
              snapshotImg: raw.snapshotImg || '',
              strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
              masks: Array.isArray(raw.masks) ? raw.masks : [],
              tags: Array.isArray(raw.tags) ? raw.tags : ['外部导入'],
              createdAt: raw.createdAt || Date.now()
            });
            added++;
          });
          IOT.saveVault(current);
          renderSettingsTab(body);
          IOT.toast('成功导入 ' + added + ' 件藏笺！');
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
    else if (currentTab === 'create') renderCreateTab(body);
    else if (currentTab === 'tools') renderToolsTab(body);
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

  function handleBodyClick(e) {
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
      IOT.saveVault(next);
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
    } else if (act === 'toggle-shelf') {
      viewMode = viewMode === 'shelf' ? 'cards' : 'shelf';
      renderBody();
    } else if (act === 'go-draw') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.enterDraw();
    } else if (act === 'go-pick') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.startFloorPickMode();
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
      IOT.saveVault(remain);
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
