(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var currentTab = 'clips';
  var viewLayout = 'cards'; // cards | folders (按角色档案袋折叠书架)
  var filterType = 'all';
  var filterChar = 'all';
  var filterTag = 'all';
  var sortOrder = 'newest'; // newest | oldest | starred
  var searchQuery = '';

  var batchMode = false;
  var selectedIds = {};

  /* 玩伴 6 模块定义 + 内存图标缓存 */
  var GAME_DEFS = [
    { id: 'pictionary', title: '你画我猜', sub: '灵魂画手大对决', svg: 'g_pictionary' },
    { id: 'cojournal',  title: '共写手账', sub: '今日份心动交换', svg: 'g_cojournal' },
    { id: 'secret',     title: 'TA的手账', sub: '偷偷翻看TA的秘密', svg: 'g_secret' },
    { id: 'bubble',     title: '陪聊气泡', sub: '作画时的专属挂件', svg: 'g_bubble' },
    { id: 'moment',     title: '有趣瞬间', sub: '分享定格手账瞬间', svg: 'g_moment' },
    { id: 'fortune',    title: '幸运占卜', sub: '测测今日运势与签文', svg: 'g_fortune' }
  ];
  var customGameIconCache = {};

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
    if (type === 'annotated-floor') return '手账定格';
    if (type === 'quote') return '单句闪卡';
    if (type === 'free-note') return '自由手账';
    return '楼层藏笺';
  }

  async function preloadGameIcons() {
    for (var i = 0; i < GAME_DEFS.length; i++) {
      var gid = GAME_DEFS[i].id;
      var saved = await IOT.db.get('gicon_' + gid);
      if (saved) customGameIconCache[gid] = saved;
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
            '<button type="button" class="iot-pill-btn" id="iot-ws-theme-btn" title="选择主题色卡">' +
              IOT.svg('palette', 13) +
              '<span id="iot-theme-label">' + escapeHtml(curThemeObj.name) + '</span>' +
            '</button>' +
            '<button type="button" class="iot-icon-circle" id="iot-ws-fs-btn" title="切换全屏">' +
              IOT.svg('expand', 14) +
            '</button>' +
            '<button type="button" class="iot-icon-circle" id="iot-ws-close" title="关闭面板">' +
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
      var tid = opt.getAttribute('data-pick-theme');
      IOT.applyTheme(tid);
      document.getElementById('iot-theme-menu').classList.remove('iot-open');
      if (currentTab === 'companion') renderBody();
      IOT.toast('已切换色卡：' + opt.textContent.trim());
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

  /* =========================================================
     独立「收藏楼层选择弹窗」（悬浮球与主馆一键直达：可勾选预览 / 可输区间 / 可屏幕点选）
     ========================================================= */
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

  function openFloorCollector() {
    var root = document.getElementById('iot-root');
    var sub = document.getElementById('iot-submodal');
    if (!sub) {
      sub = document.createElement('div');
      sub.id = 'iot-submodal';
      sub.className = 'iot-submodal';
      root.appendChild(sub);
    }

    var ctx = IOT.getCtx();
    var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    var total = chat.length;
    var recentStart = Math.max(0, total - 40);
    var previewRows = [];
    for (var i = total - 1; i >= recentStart; i--) {
      var m = chat[i];
      if (!m) continue;
      var spk = m.name || (m.is_user ? '我' : IOT.getCharName());
      var plain = String(m.mes || m.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      previewRows.push({ idx: i, speaker: spk, snippet: plain.slice(0, 68) || '（富文本/状态栏楼层）' });
    }

    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:560px;height:auto;max-height:88vh;">' +
        '<div class="iot-ws-header">' +
          '<div class="iot-ws-brand">' + IOT.svg('bookmark', 16) + '<span>选择要收藏的楼层（共 ' + total + ' 层）</span></div>' +
          '<button type="button" class="iot-icon-circle" id="iot-fc-close">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div class="iot-ws-body" style="display:flex;flex-direction:column;gap:12px;">' +
          '<div class="iot-clip-card">' +
            '<div style="font-size:12px;font-weight:600;color:var(--iot-accent);">方式一：直接输入任意历史楼层号或区间（免翻页，含完整尾部小剧场）</div>' +
            '<div style="display:flex;gap:7px;">' +
              '<input type="text" class="iot-input" id="iot-fc-range" style="flex:1;" placeholder="如：0, 12, 520-525（范围 0 ~ ' + Math.max(0, total - 1) + '）"/>' +
              '<button type="button" class="iot-pill-btn iot-primary" id="iot-fc-range-btn">收藏输入层</button>' +
            '</div>' +
          '</div>' +

          '<div class="iot-clip-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<span style="font-size:12px;font-weight:600;color:var(--iot-accent);">方式二：勾选最近楼层（点击即可多选）</span>' +
              '<button type="button" class="iot-pill-btn iot-primary" id="iot-fc-chk-btn">收藏已勾选</button>' +
            '</div>' +
            '<div class="iot-floor-list" id="iot-fc-list">' +
              (previewRows.length ? previewRows.map(function (r) {
                return '<label class="iot-floor-row">' +
                  '<input type="checkbox" value="' + r.idx + '" style="margin-top:3px;"/>' +
                  '<div style="min-width:0;flex:1;">' +
                    '<div style="font-weight:700;color:var(--iot-accent);margin-bottom:2px;">#' + r.idx + ' 楼 · ' + escapeHtml(r.speaker) + '</div>' +
                    '<div style="color:var(--iot-text-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(r.snippet) + '</div>' +
                  '</div>' +
                '</label>';
              }).join('') : '<div style="color:var(--iot-text-sub);font-size:12px;padding:12px;text-align:center;">当前未打开聊天记录</div>') +
            '</div>' +
          '</div>' +

          '<button type="button" class="iot-pill-btn" id="iot-fc-screen-pick" style="padding:10px;">方式三：回到聊天屏幕直接手点消息气泡收藏</button>' +
        '</div>' +
      '</div>';

    sub.classList.add('iot-open');

    document.getElementById('iot-fc-close').addEventListener('click', function () {
      sub.classList.remove('iot-open');
    });

    document.getElementById('iot-fc-range-btn').addEventListener('click', async function () {
      var val = document.getElementById('iot-fc-range').value;
      var nums = parseFloorRangeInput(val, total);
      if (!nums.length) { IOT.toast('请输入有效楼层号'); return; }
      var got = await IOT.brush.collectFloorsByNumbers(nums);
      sub.classList.remove('iot-open');
      if (currentTab === 'clips') renderBody();
      IOT.toast('已成功收藏 ' + got + ' 层记录至藏笺夹！');
    });

    document.getElementById('iot-fc-chk-btn').addEventListener('click', async function () {
      var chks = sub.querySelectorAll('#iot-fc-list input[type="checkbox"]:checked');
      var nums = Array.prototype.map.call(chks, function (c) { return Number(c.value); });
      if (!nums.length) { IOT.toast('请先勾选至少一个楼层'); return; }
      var got = await IOT.brush.collectFloorsByNumbers(nums);
      sub.classList.remove('iot-open');
      if (currentTab === 'clips') renderBody();
      IOT.toast('已成功收藏 ' + got + ' 层记录至藏笺夹！');
    });

    document.getElementById('iot-fc-screen-pick').addEventListener('click', function () {
      sub.classList.remove('iot-open');
      closeWorkshop();
      if (IOT.brush) IOT.brush.startFloorPickMode();
    });
  }

  /* =========================================================
     藏笺夹（支持角色档案袋书架折叠 + 角色下拉框 + 最新/最早/星标排序 + 自定义标签）
     ========================================================= */
  function renderClipsTab(body) {
    var all = IOT.loadVault();

    var charCounts = {};
    var tagCounts = {};
    all.forEach(function (it) {
      var cn = (it.charName || '自由手札').trim();
      charCounts[cn] = (charCounts[cn] || 0) + 1;
      (it.tags || []).forEach(function (tg) {
        if (tg) tagCounts[tg] = (tagCounts[tg] || 0) + 1;
      });
    });
    var charList = Object.keys(charCounts).sort(function (a, b) { return charCounts[b] - charCounts[a]; });
    var tagList = Object.keys(tagCounts);
    if (filterChar !== 'all' && !charCounts[filterChar]) filterChar = 'all';
    if (filterTag !== 'all' && !tagCounts[filterTag]) filterTag = 'all';

    var filtered = all.filter(function (item) {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (filterChar !== 'all' && (item.charName || '自由手札').trim() !== filterChar) return false;
      if (filterTag !== 'all' && (!Array.isArray(item.tags) || item.tags.indexOf(filterTag) < 0)) return false;
      if (sortOrder === 'starred' && !item.starred) return false;
      if (searchQuery) {
        var q = searchQuery.toLowerCase();
        var hay = ((item.title || '') + ' ' + (item.text || '') + ' ' + (item.charName || '') + ' ' + (item.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (!!b.starred !== !!a.starred && sortOrder === 'newest') return b.starred ? 1 : -1;
      if (sortOrder === 'oldest') return (a.createdAt || 0) - (b.createdAt || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    var selectedCount = Object.keys(selectedIds).filter(function (k) { return selectedIds[k]; }).length;

    var html =
      /* 第一排：搜索 + 选楼 + 新建手账 + 批量管理 */
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px;">' +
        '<input type="text" class="iot-input" id="iot-clip-search" style="flex:1;min-width:130px;" placeholder="搜作品名、角色、正文或 #标签..." value="' + escapeHtml(searchQuery) + '"/>' +
        '<button type="button" class="iot-pill-btn" data-ws-act="open-collector">' + IOT.svg('layers', 13) + '<span>选楼收藏</span></button>' +
        '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="open-studio">' + IOT.svg('plus', 13) + '<span>手账画布</span></button>' +
        '<button type="button" class="iot-pill-btn' + (batchMode ? ' iot-primary' : '') + '" data-ws-act="toggle-batch">' +
          IOT.svg('check', 13) + '<span>' + (batchMode ? '完成' : '管理') + '</span>' +
        '</button>' +
      '</div>' +

      /* 第二排：不爆屏的多维分类控制栏（档案袋视图切换 + 角色下拉框 + 时间/星标下拉框 + 标签下拉框） */
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">' +
        '<button type="button" class="iot-pill-btn' + (viewLayout === 'folders' ? ' iot-primary' : '') + '" data-ws-act="toggle-folders">' +
          IOT.svg('folder', 13) + '<span>' + (viewLayout === 'folders' ? '返回卡片流' : '角色档案袋 (' + charList.length + ')') + '</span>' +
        '</button>' +
        '<select id="iot-sel-char" class="iot-input" style="padding:5px 8px;font-size:12px;max-width:140px;">' +
          '<option value="all">角色：全部 (' + all.length + ')</option>' +
          charList.map(function (cn) {
            return '<option value="' + escapeHtml(cn) + '"' + (filterChar === cn ? ' selected' : '') + '>' + escapeHtml(cn) + ' (' + charCounts[cn] + ')</option>';
          }).join('') +
        '</select>' +
        '<select id="iot-sel-sort" class="iot-input" style="padding:5px 8px;font-size:12px;">' +
          '<option value="newest"' + (sortOrder === 'newest' ? ' selected' : '') + '>排序：最新收藏优先</option>' +
          '<option value="oldest"' + (sortOrder === 'oldest' ? ' selected' : '') + '>排序：最早收藏优先</option>' +
          '<option value="starred"' + (sortOrder === 'starred' ? ' selected' : '') + '>筛选：仅看 ★ 星标置顶</option>' +
        '</select>' +
        (tagList.length ? (
          '<select id="iot-sel-tag" class="iot-input" style="padding:5px 8px;font-size:12px;max-width:125px;">' +
            '<option value="all">标签：全部</option>' +
            tagList.map(function (tg) {
              return '<option value="' + escapeHtml(tg) + '"' + (filterTag === tg ? ' selected' : '') + '>#' + escapeHtml(tg) + '</option>';
            }).join('') +
          '</select>'
        ) : '') +
      '</div>';

    if (batchMode) {
      html +=
        '<div class="iot-clip-card" style="margin-bottom:10px;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:8px 12px;">' +
          '<span style="font-size:12px;color:var(--iot-accent);font-weight:600;">已选 ' + selectedCount + ' 项</span>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-all">全选当前</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-tag">+加标签</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-export">导出</button>' +
            '<button type="button" class="iot-pill-btn iot-danger" data-ws-act="batch-del">删除</button>' +
          '</div>' +
        '</div>';
    }

    /* 角色档案袋折叠书架视图（角色再多也整整齐齐！） */
    if (viewLayout === 'folders') {
      html += '<div class="iot-folder-grid">' +
        (charList.length ? charList.map(function (cn) {
          return '<div class="iot-char-folder" data-open-folder="' + escapeHtml(cn) + '">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;color:var(--iot-accent);">' +
              IOT.svg('folder', 24) +
              '<span class="iot-badge">' + charCounts[cn] + ' 篇</span>' +
            '</div>' +
            '<div style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(cn) + '</div>' +
            '<div style="font-size:11px;color:var(--iot-text-sub);">点击展开该角色手账与藏笺</div>' +
          '</div>';
        }).join('') : '<div style="color:var(--iot-text-sub);font-size:12px;">暂无角色档案</div>') +
      '</div>';
      body.innerHTML = html;
      bindFilterSelects(body);
      return;
    }

    /* 类型胶囊栏 */
    var filters = [
      ['all', '全部'],
      ['annotated-floor', '手账定格'],
      ['raw-floor', '楼层藏笺'],
      ['quote', '单句闪卡'],
      ['free-note', '自由手账']
    ];
    html += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">' +
      filters.map(function (f) {
        var active = filterType === f[0] ? ' iot-primary' : '';
        return '<button type="button" class="iot-pill-btn' + active + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
      }).join('') +
      (filterChar !== 'all' ? '<button type="button" class="iot-pill-btn iot-primary" data-char-clear="1">角色：' + escapeHtml(filterChar) + ' ✕</button>' : '') +
    '</div>';

    if (!filtered.length) {
      html +=
        '<div style="text-align:center;padding:38px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:18px;">' +
          '<div style="margin-bottom:8px;color:var(--iot-accent);">' + IOT.svg('book', 26) + '</div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--iot-text);margin-bottom:6px;">当前筛选下暂无藏笺作品</div>' +
          '<div style="font-size:12px;line-height:1.6;">点上方「选楼收藏」可按楼层号勾选任意历史记录，或点「手账画布」用自由文本框、贴纸与背景图排版创作。</div>' +
        '</div>';
    } else {
      html += '<div class="iot-clip-grid">' + filtered.map(function (item) {
        var strokeCnt = Array.isArray(item.strokes) ? item.strokes.length : 0;
        var maskCnt = Array.isArray(item.masks) ? item.masks.length : 0;
        var itemCnt = Array.isArray(item.items) ? item.items.length : 0;
        var isSel = !!selectedIds[item.id];
        var displayTitle = item.title || ((item.charName || '手札') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));

        return '<div class="iot-clip-card' + (isSel ? ' iot-selected' : '') + '">' +
          '<div class="iot-clip-meta">' +
            '<div style="display:flex;align-items:center;gap:5px;">' +
              (batchMode ? '<input type="checkbox" data-batch-chk="' + escapeHtml(item.id) + '" ' + (isSel ? 'checked' : '') + '/>' : '') +
              '<span class="iot-badge">' + typeLabel(item.type) + '</span>' +
              '<span>' + escapeHtml(item.charName || '自由手札') + (item.mesId !== '' && item.mesId !== undefined ? ' · #' + escapeHtml(item.mesId) + '楼' : '') + '</span>' +
            '</div>' +
            '<button type="button" class="iot-star-btn' + (item.starred ? ' iot-starred' : '') + '" data-star-id="' + escapeHtml(item.id) + '" title="星标置顶">' + (item.starred ? '★' : '☆') + '</button>' +
          '</div>' +

          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
            '<span style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(displayTitle) + '</span>' +
            '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" style="padding:3px 9px;font-size:11px;flex-shrink:0;">实景阅览</button>' +
          '</div>' +

          '<div class="iot-clip-preview-box" data-view-clip="' + escapeHtml(item.id) + '">' +
            escapeHtml((item.text || (itemCnt ? '（自由排版手账画布 · 含 ' + itemCnt + ' 个图文组件，点击打开）' : '（纯手绘作品，点击打开定格画面）')).slice(0, 220)) +
          '</div>' +

          '<div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:11px;color:var(--iot-accent);">' +
            (strokeCnt ? '<span>' + strokeCnt + '笔真迹</span>' : '') +
            (maskCnt ? '<span>· ' + maskCnt + '处遮罩</span>' : '') +
            (Array.isArray(item.tags) ? item.tags.slice(0, 3).map(function (tg) {
              return '<span style="color:var(--iot-text-sub);">#' + escapeHtml(tg) + '</span>';
            }).join('') : '') +
            '<button type="button" class="iot-pill-btn" data-add-tag="' + escapeHtml(item.id) + '" style="padding:1px 6px;font-size:10px;margin-left:auto;">+标签</button>' +
          '</div>' +

          '<div class="iot-clip-meta" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span>' + formatTime(item.createdAt) + '</span>' +
            '<div style="display:flex;gap:5px;">' +
              (item.type === 'free-note' ? '<button type="button" class="iot-pill-btn" data-edit-note="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">继续排版</button>' : '') +
              '<button type="button" class="iot-pill-btn" data-del-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">移除</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>';
    }

    body.innerHTML = html;
    bindFilterSelects(body);
  }

  function bindFilterSelects(body) {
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
        viewLayout = 'cards';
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
    var selTag = document.getElementById('iot-sel-tag');
    if (selTag) {
      selTag.addEventListener('change', function () {
        filterTag = selTag.value;
        renderClipsTab(body);
      });
    }
  }

  function renderCreateTab(body) {
    body.innerHTML =
      '<div style="max-width:480px;margin:8px auto;display:flex;flex-direction:column;gap:11px;">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);margin-bottom:2px;">选择创作与藏笺模式</div>' +
        '<button type="button" class="iot-clip-card" data-ws-act="open-studio" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;border-color:var(--iot-border-strong);">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('edit', 20) + '</div>' +
          '<div><div style="font-weight:700;font-size:14px;">自由排版手账 & 学习笔记画布台</div><div style="font-size:12px;color:var(--iot-text-sub);">支持任意拖动文本框、导入贴纸与自定义背景图、一键套用日计划/学术笔记模板</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-draw" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('pen', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">进入当前楼层涂鸦批注</div><div style="font-size:12px;color:var(--iot-text-sub);">零漏墨柳叶出锋笔、水彩荧光笔、四式实心马赛克遮罩与实景楼层截图</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="open-collector" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('layers', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">勾选 / 按楼层号区间收藏聊天</div><div style="font-size:12px;color:var(--iot-text-sub);">支持预览勾选最近楼层、输入历史区间或回屏幕点选，完整保留尾部小剧场</div></div>' +
        '</button>' +
      '</div>';
  }

  function renderToolsTab(body) {
    var folders = [
      ['三式零漏墨手写笔组', '柳叶出锋勾线 / 顺滑圆头 / 斜平头英文马克笔'],
      ['护眼水彩荧光笔组', '离屏合成不叠黑不糊字 + 水平自动拉直'],
      ['四式100%不透字记忆遮罩', '像素马赛克 / 纯色块 / 斜纹和纸 / 星点印章'],
      ['自由手账贴纸与背景仓', '支持手机相册免抠 PNG/GIF 与图床 URL 直链导入'],
      ['杂志感笔记排版模板', '内置复古学术读书页 / Daily Planner 日计划 / 康奈尔'],
      ['酒馆楼层实景截图引擎', '支持切换「含头像顶栏」或「仅正文手账区」原貌直出']
    ];
    body.innerHTML =
      '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:12px;">当前已装配的笔刷、模板与截图资产库：</div>' +
      '<div class="iot-clip-grid">' +
        folders.map(function (f) {
          return '<div class="iot-clip-card" style="flex-direction:row;align-items:center;gap:12px;">' +
            '<div class="iot-dark-icon-slot">' + IOT.svg('folder', 20) + '</div>' +
            '<div><div style="font-size:13px;font-weight:600;">' + f[0] + '</div><div style="font-size:11px;color:var(--iot-text-sub);margin-top:3px;">' + f[1] + '</div></div>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  /* =========================================================
     玩伴大厅：支持一键上传你那张《游戏大厅》原图自动智能抠出 6 个卖家秀像素图标！
     也支持单个填 URL / 单张传图，并配备「保持原图黑粉 / 跟随主题色相」开关
     ========================================================= */
  function autoSliceGameHallSheet(file, onDone) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = async function () {
        var W = img.width, H = img.height;
        /* 精确对应你《游戏大厅》截图中 2列×3行 6 个像素图标的相对区域 */
        var boxes = [
          { id: 'pictionary', x: 0.10, y: 0.135, w: 0.32, h: 0.125 },
          { id: 'cojournal',  x: 0.58, y: 0.135, w: 0.32, h: 0.125 },
          { id: 'secret',     x: 0.12, y: 0.395, w: 0.30, h: 0.125 },
          { id: 'bubble',     x: 0.58, y: 0.395, w: 0.32, h: 0.125 },
          { id: 'moment',     x: 0.10, y: 0.650, w: 0.32, h: 0.130 },
          { id: 'fortune',    x: 0.58, y: 0.650, w: 0.32, h: 0.130 }
        ];

        for (var i = 0; i < boxes.length; i++) {
          var b = boxes[i];
          var sx = Math.round(W * b.x), sy = Math.round(H * b.y);
          var sw = Math.round(W * b.w), sh = Math.round(H * b.h);
          var c = document.createElement('canvas');
          c.width = 160;
          c.height = 160;
          var ctx = c.getContext('2d');
          var scale = Math.min(160 / sw, 160 / sh);
          var dw = sw * scale, dh = sh * scale;
          ctx.drawImage(img, sx, sy, sw, sh, (160 - dw) / 2, (160 - dh) / 2, dw, dh);

          /* 智能抠除原图四周的深灰卡片底色 (#2c2c2c 附近)，保留内部黑色像素描边与樱花粉高光 */
          var imgData = ctx.getImageData(0, 0, 160, 160);
          var d = imgData.data;
          var bgR = d[0], bgG = d[1], bgB = d[2];
          var visited = new Uint8Array(160 * 160);
          var queue = [];

          for (var edge = 0; edge < 160; edge++) {
            queue.push(edge, 159 * 160 + edge, edge * 160, edge * 160 + 159);
          }
          while (queue.length) {
            var idx = queue.pop();
            if (idx < 0 || idx >= 25600 || visited[idx]) continue;
            visited[idx] = 1;
            var p = idx * 4;
            var diff = Math.abs(d[p] - bgR) + Math.abs(d[p + 1] - bgG) + Math.abs(d[p + 2] - bgB);
            if (diff < 42) {
              d[p + 3] = 0;
              var x = idx % 160, y = (idx / 160) | 0;
              if (x > 0) queue.push(idx - 1);
              if (x < 159) queue.push(idx + 1);
              if (y > 0) queue.push(idx - 160);
              if (y < 159) queue.push(idx + 160);
            }
          }
          ctx.putImageData(imgData, 0, 0);
          var outUrl = c.toDataURL('image/png');
          customGameIconCache[b.id] = outUrl;
          await IOT.db.set('gicon_' + b.id, outUrl);
        }
        onDone();
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function renderCompanionTab(body) {
    var filterCss = IOT.getIconFilterCss();

    body.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">' +
        '<span style="font-size:12px;color:var(--iot-text-sub);">支持一键导入你原版《游戏大厅》截图自动抠出 6 个卖家秀像素图标，或单张换图：</span>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
          '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="open-icon-mgr">' + IOT.svg('image', 13) + '<span>自定义/导入原版像素图</span></button>' +
          '<label class="iot-pill-btn" style="cursor:pointer;">' +
            '<input type="checkbox" id="iot-chk-icon-tint" ' + (IOT.settings.iconFollowTheme ? 'checked' : '') + '/>' +
            '<span>原图随色卡微调色相</span>' +
          '</label>' +
        '</div>' +
      '</div>' +

      '<div id="iot-icon-mgr-drawer" style="display:none;margin-bottom:12px;" class="iot-clip-card">' +
        '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">卖家秀原版图标导入器</div>' +
        '<div style="font-size:11.5px;color:var(--iot-text-sub);line-height:1.5;">懒人一键法：直接选择你发给我的那张<b>《游戏大厅》6宫格完整原图</b>，插件会自动帮你把 6 个像素图标精准裁切并抠成透明底！也支持点击下方单个模块单独传图或填 URL：</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
          '<button type="button" class="iot-pill-btn iot-primary" id="iot-btn-slice-sheet">' + IOT.svg('upload', 13) + '<span>上传《游戏大厅》整张截图自动抠6图</span></button>' +
          '<button type="button" class="iot-pill-btn iot-danger" id="iot-btn-reset-gicons">恢复简洁细线图标</button>' +
          '<input type="file" id="iot-sheet-file" accept="image/*" style="display:none;"/>' +
          '<input type="file" id="iot-single-gfile" accept="image/*" style="display:none;"/>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:4px;">' +
          GAME_DEFS.map(function (g) {
            return '<button type="button" class="iot-pill-btn" data-up-gicon="' + g.id + '">换「' + g.title + '」图</button>';
          }).join('') +
        '</div>' +
      '</div>' +

      '<div class="iot-game-grid">' +
        GAME_DEFS.map(function (g) {
          var customSrc = (IOT.settings.gameIconUrls && IOT.settings.gameIconUrls[g.id]) || customGameIconCache[g.id] || '';
          var iconHtml = customSrc
            ? '<img class="iot-game-icon-img" src="' + escapeHtml(customSrc) + '" style="filter:' + filterCss + ';" alt="' + g.title + '"/>'
            : '<div class="iot-dark-icon-slot" style="width:54px;height:54px;border-radius:16px;">' + IOT.svg(g.svg, 26) + '</div>';

          return '<div class="iot-game-card" data-game-card="' + g.id + '">' +
            iconHtml +
            '<div style="font-size:14px;font-weight:700;color:var(--iot-text);">' + g.title + '</div>' +
            '<div style="font-size:11px;color:var(--iot-text-sub);">' + g.sub + '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    var chkTint = document.getElementById('iot-chk-icon-tint');
    if (chkTint) {
      chkTint.addEventListener('change', function () {
        IOT.settings.iconFollowTheme = !!chkTint.checked;
        IOT.saveSettings();
        renderCompanionTab(body);
      });
    }

    var sheetBtn = document.getElementById('iot-btn-slice-sheet');
    var sheetFile = document.getElementById('iot-sheet-file');
    if (sheetBtn && sheetFile) {
      sheetBtn.addEventListener('click', function () { sheetFile.click(); });
      sheetFile.addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        if (!f) return;
        autoSliceGameHallSheet(f, function () {
          renderCompanionTab(body);
          IOT.toast('6 个原版像素图标已自动抠图装填完毕！');
        });
      });
    }

    var rstBtn = document.getElementById('iot-btn-reset-gicons');
    if (rstBtn) {
      rstBtn.addEventListener('click', async function () {
        customGameIconCache = {};
        IOT.settings.gameIconUrls = {};
        IOT.saveSettings();
        for (var i = 0; i < GAME_DEFS.length; i++) {
          await IOT.db.del('gicon_' + GAME_DEFS[i].id);
        }
        renderCompanionTab(body);
        IOT.toast('已恢复默认细线徽章图标');
      });
    }

    var pendingGid = null;
    var singleFile = document.getElementById('iot-single-gfile');
    Array.prototype.forEach.call(body.querySelectorAll('[data-up-gicon]'), function (btn) {
      btn.addEventListener('click', function () {
        pendingGid = btn.getAttribute('data-up-gicon');
        if (singleFile) singleFile.click();
      });
    });
    if (singleFile) {
      singleFile.addEventListener('change', function (ev) {
        var f = ev.target.files && ev.target.files[0];
        if (!f || !pendingGid) return;
        var rd = new FileReader();
        rd.onload = async function () {
          var url = String(rd.result);
          customGameIconCache[pendingGid] = url;
          await IOT.db.set('gicon_' + pendingGid, url);
          renderCompanionTab(body);
          IOT.toast('图标已替换');
        };
        rd.readAsDataURL(f);
      });
    }
  }

  function renderSettingsTab(body) {
    var usedFloors = IOT.brush ? IOT.brush.getUsedFloors() : [];
    var vaultCount = IOT.loadVault().length;

    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:13px;max-width:560px;margin:0 auto;">' +
        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">楼层实景截图与定格范围设置</div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-set-fullmes" ' + (IOT.settings.captureFullMes ? 'checked' : '') + '/>' +
            '<span>导出楼层手账图片时包含「角色头像与楼层顶栏」（关闭则仅截取正文手账区）</span>' +
          '</label>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">当前聊天原楼层驻留画布 (' + usedFloors.length + ' / ' + IOT.MAX_FLOORS + ' 层)</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);line-height:1.5;">每笔落手自动保存纯矢量坐标。已定格收入藏笺夹的作品独立保存，释放下方原楼层画布不影响馆藏作品：</div>' +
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
            '<input type="text" class="iot-input" id="iot-set-faburl" style="flex:1;" placeholder="自定义悬浮球图片 URL" value="' + escapeHtml(IOT.settings.customFabUrl || '') + '"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="save-faburl">应用</button>' +
          '</div>' +
          '<div><button type="button" class="iot-pill-btn" data-ws-act="reset-fab">一键重置悬浮球至右下角</button></div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">全馆数据备份与旧收藏搬家（共 ' + vaultCount + ' 件作品）</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="export-json">' + IOT.svg('download', 14) + '<span>导出全馆 JSON 备份</span></button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="import-json">' + IOT.svg('upload', 14) + '<span>导入备份 / 外部收藏JSON搬家</span></button>' +
            '<input type="file" id="iot-import-file" accept=".json" style="display:none;"/>' +
          '</div>' +
        '</div>' +
      '</div>';

    var chkFull = document.getElementById('iot-set-fullmes');
    chkFull.addEventListener('change', function () {
      IOT.settings.captureFullMes = !!chkFull.checked;
      IOT.saveSettings();
    });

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
              strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
              masks: Array.isArray(raw.masks) ? raw.masks : [],
              items: Array.isArray(raw.items) ? raw.items : [],
              starred: !!raw.starred,
              tags: Array.isArray(raw.tags) ? raw.tags : ['外部导入'],
              createdAt: raw.createdAt || Date.now()
            });
            added++;
          });
          IOT.saveVault(current);
          renderSettingsTab(body);
          IOT.toast('成功导入 ' + added + ' 件作品！');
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

  /* 内联小标签输入浮窗（不调用丑浏览器 prompt） */
  function openInlineTagEditor(targetIds) {
    var sub = document.getElementById('iot-submodal') || (function () {
      var s = document.createElement('div');
      s.id = 'iot-submodal';
      s.className = 'iot-submodal';
      document.getElementById('iot-root').appendChild(s);
      return s;
    })();

    sub.innerHTML =
      '<div class="iot-sub-box" style="max-width:380px;height:auto;">' +
        '<div class="iot-ws-header">' +
          '<span style="font-weight:700;color:var(--iot-accent);font-size:13px;">添加分类标签</span>' +
          '<button type="button" class="iot-icon-circle" id="iot-tg-cancel">' + IOT.svg('close', 14) + '</button>' +
        '</div>' +
        '<div class="iot-ws-body" style="display:flex;flex-direction:column;gap:10px;">' +
          '<input type="text" class="iot-input" id="iot-tg-inp" placeholder="输入标签名（多个用空格分隔，如：高光 考点）"/>' +
          '<button type="button" class="iot-pill-btn iot-primary" id="iot-tg-ok">确认贴上标签</button>' +
        '</div>' +
      '</div>';
    sub.classList.add('iot-open');

    document.getElementById('iot-tg-cancel').addEventListener('click', function () {
      sub.classList.remove('iot-open');
    });
    document.getElementById('iot-tg-ok').addEventListener('click', function () {
      var raw = document.getElementById('iot-tg-inp').value.trim();
      var tags = raw.split(/[,，\s#]+/).filter(Boolean);
      if (!tags.length) { sub.classList.remove('iot-open'); return; }
      var vault = IOT.loadVault();
      vault.forEach(function (it) {
        if (targetIds.indexOf(it.id) >= 0) {
          if (!Array.isArray(it.tags)) it.tags = [];
          tags.forEach(function (t) {
            if (it.tags.indexOf(t) < 0) it.tags.push(t);
          });
        }
      });
      IOT.saveVault(vault);
      sub.classList.remove('iot-open');
      renderBody();
      IOT.toast('标签已更新');
    });
  }

  function handleBodyClick(e) {
    var folderCard = e.target.closest('[data-open-folder]');
    if (folderCard) {
      filterChar = folderCard.getAttribute('data-open-folder');
      viewLayout = 'cards';
      renderBody();
      return;
    }

    if (e.target.closest('[data-char-clear]')) {
      filterChar = 'all';
      renderBody();
      return;
    }

    var starBtn = e.target.closest('[data-star-id]');
    if (starBtn) {
      var sid = starBtn.getAttribute('data-star-id');
      var list = IOT.loadVault();
      var stItem = list.find(function (c) { return c.id === sid; });
      if (stItem) {
        stItem.starred = !stItem.starred;
        IOT.saveVault(list);
        renderBody();
      }
      return;
    }

    var tagBtn = e.target.closest('[data-add-tag]');
    if (tagBtn) {
      openInlineTagEditor([tagBtn.getAttribute('data-add-tag')]);
      return;
    }

    var fBtn = e.target.closest('[data-filter]');
    if (fBtn) {
      filterType = fBtn.getAttribute('data-filter');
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
      if (IOT.studio) IOT.studio.openViewer(vid);
      return;
    }

    var editNoteBtn = e.target.closest('[data-edit-note]');
    if (editNoteBtn && IOT.studio) {
      IOT.studio.openStudio(editNoteBtn.getAttribute('data-edit-note'));
      return;
    }

    var delBtn = e.target.closest('[data-del-clip]');
    if (delBtn) {
      var id = delBtn.getAttribute('data-del-clip');
      var next = IOT.loadVault().filter(function (c) { return c.id !== id; });
      delete selectedIds[id];
      IOT.db.del('html_' + id);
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
      IOT.toast('该互动模块将在 Stage 2 接入独立双 API 后开启');
      return;
    }

    var actBtn = e.target.closest('[data-ws-act]');
    if (!actBtn) return;
    var act = actBtn.getAttribute('data-ws-act');

    if (act === 'open-studio' && IOT.studio) {
      IOT.studio.openStudio();
    } else if (act === 'open-collector') {
      openFloorCollector();
    } else if (act === 'toggle-folders') {
      viewLayout = viewLayout === 'folders' ? 'cards' : 'folders';
      renderBody();
    } else if (act === 'open-icon-mgr') {
      var dr = document.getElementById('iot-icon-mgr-drawer');
      if (dr) dr.style.display = dr.style.display === 'none' ? 'flex' : 'none';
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
    } else if (act === 'batch-tag') {
      var ids = Object.keys(selectedIds).filter(function (k) { return selectedIds[k]; });
      if (!ids.length) { IOT.toast('请先勾选作品'); return; }
      openInlineTagEditor(ids);
    } else if (act === 'batch-del') {
      var remain = IOT.loadVault().filter(function (it) {
        if (selectedIds[it.id]) { IOT.db.del('html_' + it.id); return false; }
        return true;
      });
      IOT.saveVault(remain);
      selectedIds = {};
      renderBody();
      IOT.toast('已批量删除所选作品');
    } else if (act === 'batch-export') {
      var chosen = IOT.loadVault().filter(function (it) { return !!selectedIds[it.id]; });
      if (!chosen.length) { IOT.toast('请先勾选至少一件作品'); return; }
      exportJsonBlob(chosen, 'InkOfTime_Selected_');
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
    init: async function () {
      await preloadGameIcons();
      mountWorkshopModal();
    },
    open: openWorkshop,
    close: closeWorkshop,
    refresh: renderBody,
    openFloorCollector: openFloorCollector
  };

})();
