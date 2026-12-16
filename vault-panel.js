(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var currentTab = 'clips';
  var filterType = 'all';
  var filterChar = 'all';
  var searchQuery = '';

  /* 批量管理与按楼层号选楼面板状态 */
  var batchMode = false;
  var selectedIds = {};
  var showFloorSelector = false;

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
    if (type === 'free-note') return '空白手账页';
    return '原楼层藏笺';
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
            IOT.svg('nib', 18) +
            '<span>时光之墨</span>' +
            '<span class="iot-ws-ver">v' + IOT.VERSION + '</span>' +
          '</div>' +
          '<div class="iot-ws-actions">' +
            '<button type="button" class="iot-pill-btn" id="iot-ws-theme-btn" title="选择主题色卡">' +
              IOT.svg('palette', 14) +
              '<span id="iot-theme-label">' + escapeHtml(curThemeObj.name) + '</span>' +
            '</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-ws-fs-btn" title="切换全屏/窗口">' +
              IOT.svg('expand', 14) +
            '</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-ws-close" title="关闭">' + IOT.svg('close', 15) + '</button>' +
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
        for (var k = a; k <= b && res.length < 50; k++) {
          if (k >= 0 && k < maxLen && !seen[k]) { seen[k] = true; res.push(k); }
        }
      } else if (/^\d+$/.test(part)) {
        var n = Number(part);
        if (n >= 0 && n < maxLen && !seen[n]) { seen[n] = true; res.push(n); }
      }
    });
    return res;
  }

  function renderClipsTab(body) {
    var all = IOT.loadVault();

    /* 提取跨角色分类书架列表 */
    var charSet = {};
    all.forEach(function (it) {
      var cn = (it.charName || '未归类').trim();
      charSet[cn] = (charSet[cn] || 0) + 1;
    });
    var charList = Object.keys(charSet);
    if (filterChar !== 'all' && !charSet[filterChar]) filterChar = 'all';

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

    var filters = [
      ['all', '全部 (' + all.length + ')'],
      ['annotated-floor', '定格作品'],
      ['raw-floor', '整层藏笺'],
      ['quote', '单句闪卡'],
      ['free-note', '空白手账']
    ];

    var ctx = IOT.getCtx();
    var totalChatFloors = (ctx && Array.isArray(ctx.chat)) ? ctx.chat.length : 0;
    var selectedCount = Object.keys(selectedIds).filter(function (k) { return selectedIds[k]; }).length;

    var html =
      '<div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:10px;">' +
        '<input type="text" class="iot-input" id="iot-clip-search" style="flex:1;min-width:140px;" placeholder="搜索作品名、句子、角色..." value="' + escapeHtml(searchQuery) + '"/>' +
        '<button type="button" class="iot-pill-btn" data-ws-act="toggle-floor-sel">' + IOT.svg('layers', 14) + '<span>按楼层号藏楼</span></button>' +
        '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="open-studio">' + IOT.svg('plus', 14) + '<span>新建手账页</span></button>' +
        '<button type="button" class="iot-pill-btn' + (batchMode ? ' iot-primary' : '') + '" data-ws-act="toggle-batch">' +
          IOT.svg('check', 14) + '<span>' + (batchMode ? '退出管理' : '批量管理') + '</span>' +
        '</button>' +
      '</div>';

    /* 按楼层号/区间收藏旧楼层抽屉 */
    if (showFloorSelector) {
      html +=
        '<div class="iot-clip-card" style="margin-bottom:12px;border-color:var(--iot-border-strong);">' +
          '<div style="font-size:12px;font-weight:600;color:var(--iot-accent);">按楼层号直接收藏旧楼层（当前聊天共 ' + totalChatFloors + ' 层：#0 ~ #' + Math.max(0, totalChatFloors - 1) + '）</div>' +
          '<div style="font-size:11px;color:var(--iot-text-sub);">无需往上狂翻聊天记录，输入楼层号（如 <code>12</code>）或区间（如 <code>50-55</code>）即可完整提取原文与小剧场：</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<input type="text" class="iot-input" id="iot-range-inp" style="flex:1;min-width:150px;" placeholder="例如：12, 58, 100-103"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="exec-range-collect">一键收入藏笺夹</button>' +
          '</div>' +
        '</div>';
    }

    /* 批量操作工具条 */
    if (batchMode) {
      html +=
        '<div class="iot-clip-card" style="margin-bottom:12px;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:9px 12px;">' +
          '<span style="font-size:12px;color:var(--iot-accent);font-weight:600;">已勾选 ' + selectedCount + ' 项作品</span>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-all">全选当前</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-none">取消全选</button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="batch-export">导出所选</button>' +
            '<button type="button" class="iot-pill-btn iot-danger" data-ws-act="batch-del">删除所选</button>' +
          '</div>' +
        '</div>';
    }

    /* 角色分类书架栏 */
    if (charList.length > 0) {
      html += '<div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:6px;scrollbar-width:none;">' +
        '<button type="button" class="iot-pill-btn' + (filterChar === 'all' ? ' iot-primary' : '') + '" data-char="all">全部角色</button>' +
        charList.map(function (cn) {
          var on = filterChar === cn ? ' iot-primary' : '';
          return '<button type="button" class="iot-pill-btn' + on + '" data-char="' + escapeHtml(cn) + '">' + escapeHtml(cn) + ' (' + charSet[cn] + ')</button>';
        }).join('') +
      '</div>';
    }

    /* 类型筛选栏 */
    html += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:13px;">' +
      filters.map(function (f) {
        var active = filterType === f[0] ? ' iot-primary' : '';
        return '<button type="button" class="iot-pill-btn' + active + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
      }).join('') +
    '</div>';

    if (!filtered.length) {
      html +=
        '<div style="text-align:center;padding:40px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:18px;">' +
          '<div style="margin-bottom:8px;color:var(--iot-accent);">' + IOT.svg('book', 28) + '</div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--iot-text);margin-bottom:6px;">暂无匹配的藏笺作品</div>' +
          '<div style="font-size:12px;line-height:1.6;">可点右上角「新建手账页」在空白信纸上自由写画，或用「按楼层号藏楼」一键收录任意历史楼层。</div>' +
        '</div>';
    } else {
      html += '<div class="iot-clip-grid">' + filtered.map(function (item) {
        var strokeCnt = Array.isArray(item.strokes) ? item.strokes.length : 0;
        var maskCnt = Array.isArray(item.masks) ? item.masks.length : 0;
        var isSel = !!selectedIds[item.id];
        var displayTitle = item.title || ((item.charName || '手札') + (item.mesId ? ' · #' + item.mesId + '楼' : ''));

        return '<div class="iot-clip-card' + (isSel ? ' iot-selected' : '') + '" data-card-id="' + escapeHtml(item.id) + '">' +
          '<div class="iot-clip-meta">' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              (batchMode ? '<input type="checkbox" data-batch-chk="' + escapeHtml(item.id) + '" ' + (isSel ? 'checked' : '') + '/>' : '') +
              '<span class="iot-badge">' + typeLabel(item.type) + '</span>' +
            '</div>' +
            '<span>' + escapeHtml(item.charName || '自由手札') + (item.mesId !== '' && item.mesId !== undefined ? ' · #' + escapeHtml(item.mesId) + '楼' : '') + '</span>' +
          '</div>' +

          '<div class="iot-card-title-row">' +
            '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(displayTitle) + '</span>' +
            '<button type="button" class="iot-pill-btn" data-view-clip="' + escapeHtml(item.id) + '" title="打开全屏定格阅览室与改名" style="padding:3px 8px;font-size:11px;">' +
              IOT.svg('expand', 12) + '<span>定格阅览</span>' +
            '</button>' +
          '</div>' +

          '<div class="iot-clip-preview-box" data-view-clip="' + escapeHtml(item.id) + '">' +
            escapeHtml((item.text || '（纯手绘手账页，点击打开定格画面）').slice(0, 260)) +
          '</div>' +

          '<div style="display:flex;flex-wrap:wrap;gap:6px;font-size:11px;color:var(--iot-accent);">' +
            (strokeCnt ? '<span>含 ' + strokeCnt + ' 笔真迹涂鸦（点开 1:1 叠层还原）</span>' : '') +
            (maskCnt ? '<span>· ' + maskCnt + ' 处和纸遮罩</span>' : '') +
            (item.paper ? '<span>· 纸张：' + escapeHtml(item.paperName || '手账笺') + '</span>' : '') +
          '</div>' +

          '<div class="iot-clip-meta" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span>' + formatTime(item.createdAt) + '</span>' +
            '<div style="display:flex;gap:5px;">' +
              (item.type === 'free-note' ? '<button type="button" class="iot-pill-btn" data-edit-note="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">编辑</button>' : '') +
              '<button type="button" class="iot-pill-btn" data-exp-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">导图</button>' +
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
  }

  function renderCreateTab(body) {
    body.innerHTML =
      '<div style="max-width:480px;margin:8px auto;display:flex;flex-direction:column;gap:11px;">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);margin-bottom:2px;">开始一页新的创作或藏笺</div>' +
        '<button type="button" class="iot-clip-card" data-ws-act="open-studio" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;border-color:var(--iot-border-strong);">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('edit', 20) + '</div>' +
          '<div><div style="font-weight:700;font-size:14px;">独立空白手账 & 笔记纸工坊（新）</div><div style="font-size:12px;color:var(--iot-text-sub);">内置方格/点阵/康奈尔/信纸 6 款底纹，离开聊天楼层也能自由写字画画</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-draw" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('pen', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">进入当前楼层涂鸦批注</div><div style="font-size:12px;color:var(--iot-text-sub);">唤出左侧流线勾线笔、水彩荧光笔与和纸记忆遮罩胶带</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-pick" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('bookmark', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">在屏幕点选收藏整层</div><div style="font-size:12px;color:var(--iot-text-sub);">回到聊天轻点任意一条可见消息，完整保留原文与尾部小剧场</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="jump-range" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('layers', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">输入楼层号收藏历史旧楼层</div><div style="font-size:12px;color:var(--iot-text-sub);">支持单层或区间（如 10-15 楼）免翻页直接提取收藏</div></div>' +
        '</button>' +
      '</div>';
  }

  function renderToolsTab(body) {
    var folders = [
      ['流线防抖勾线笔组', '已激活 · 支持速度笔锋与牵引滑条调节'],
      ['水彩护眼荧光笔组', '已激活 · 单路径不糊字 + 水平自动拉直'],
      ['和纸手撕记忆胶带', '已激活 · 支持按角色名/考点词一键自动打码'],
      ['可调参几何波浪尺', '已激活 · 支持波长疏密、振幅与虚线切换'],
      ['六款零体积手账纸模板', '已激活 · 素笺/方格/点阵/信纸/康奈尔/星框'],
      ['免抠贴纸与云端字库包', '下一阶段扩展 · 支持图床 URL 与外部字体直链']
    ];
    body.innerHTML =
      '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:12px;">当前已装配的笔刷与手账纸资产库：</div>' +
      '<div class="iot-clip-grid">' +
        folders.map(function (f) {
          return '<div class="iot-clip-card" style="flex-direction:row;align-items:center;gap:12px;">' +
            '<div class="iot-dark-icon-slot">' + IOT.svg('folder', 20) + '</div>' +
            '<div><div style="font-size:13px;font-weight:600;">' + f[0] + '</div><div style="font-size:11px;color:var(--iot-text-sub);margin-top:3px;">' + f[1] + '</div></div>' +
          '</div>';
        }).join('') +
      '</div>';
  }

  /* 玩伴大厅：1:1 复刻图 6 像素图标，且颜色自动跟随你选的摩卡豆沙/宣纸桃墨等任意色卡！ */
  function renderCompanionTab(body) {
    var games = [
      ['pictionary', '你画我猜', '灵魂画手大对决'],
      ['cojournal',  '共写手账', '今日份心动交换'],
      ['secret',     'TA的手账', '偷偷翻看TA的秘密'],
      ['bubble',     '陪聊气泡', '作画与阅读专属挂件'],
      ['moment',     '有趣瞬间', '将定格作品分享给TA'],
      ['fortune',    '幸运占卜', '塔罗与摇签测今日运势']
    ];
    body.innerHTML =
      '<div style="font-size:12px;color:var(--iot-text-sub);margin-bottom:12px;">像素图标已绑定动态主题色引擎（试着点右上角切换不同色卡，图标色彩会自动同步变色！独立 API 玩法将在 Stage 2 接入）：</div>' +
      '<div class="iot-game-grid">' +
        games.map(function (g) {
          return '<div class="iot-game-card" data-game-card="' + g[0] + '">' +
            '<div>' + IOT.pixelSvg(g[0], 54) + '</div>' +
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
          '<div style="font-size:12px;color:var(--iot-text-sub);line-height:1.5;">每笔落手 0.4 秒自动保存矢量坐标（每层仅数 KB）。已定格收入「藏笺夹」的作品永久独立保存，即使在下方释放原楼层画布也绝不影响藏笺夹里的定格作品：</div>' +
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
            '<input type="text" class="iot-input" id="iot-set-faburl" style="flex:1;" placeholder="自定义悬浮球图片 URL (留空用默认钢笔图标)" value="' + escapeHtml(IOT.settings.customFabUrl || '') + '"/>' +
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
              paper: raw.paper || '',
              paperName: raw.paperName || '',
              strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
              masks: Array.isArray(raw.masks) ? raw.masks : [],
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

  function handleBodyClick(e) {
    var cBtn = e.target.closest('[data-char]');
    if (cBtn) {
      filterChar = cBtn.getAttribute('data-char');
      renderBody();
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

    var expBtn = e.target.closest('[data-exp-clip]');
    if (expBtn && IOT.studio) {
      var item = IOT.loadVault().find(function (c) { return c.id === expBtn.getAttribute('data-exp-clip'); });
      if (item) IOT.studio.exportCardImage(item);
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
      IOT.toast('该互动模块将在 Stage 2 接入独立双 API 后开启');
      return;
    }

    var actBtn = e.target.closest('[data-ws-act]');
    if (!actBtn) return;
    var act = actBtn.getAttribute('data-ws-act');

    if (act === 'open-studio' && IOT.studio) {
      IOT.studio.openStudio();
    } else if (act === 'go-draw') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.enterDraw();
    } else if (act === 'go-pick') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.startFloorPickMode();
    } else if (act === 'jump-range') {
      showFloorSelector = true;
      switchTab('clips');
    } else if (act === 'toggle-floor-sel') {
      showFloorSelector = !showFloorSelector;
      renderBody();
    } else if (act === 'exec-range-collect' && IOT.brush) {
      var inp = document.getElementById('iot-range-inp');
      var ctx = IOT.getCtx();
      var total = (ctx && Array.isArray(ctx.chat)) ? ctx.chat.length : 0;
      var nums = parseFloorRangeInput(inp ? inp.value : '', total);
      if (!nums.length) {
        IOT.toast('请输入有效楼层号（0 ~ ' + Math.max(0, total - 1) + '）');
        return;
      }
      var got = IOT.brush.collectFloorsByNumbers(nums);
      showFloorSelector = false;
      renderBody();
      IOT.toast('成功收录 ' + got + ' 层聊天记录！');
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
    refresh: renderBody
  };

})();
