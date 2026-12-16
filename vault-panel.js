(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var currentTab = 'clips'; // clips | tools | create | companion | settings
  var filterType = 'all';
  var searchQuery = '';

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
    if (type === 'annotated-floor') return '手账批注楼层';
    if (type === 'quote') return '单句摘录闪卡';
    if (type === 'free-note') return '空白随笔手札';
    return '原楼层藏笺';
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
            '<button type="button" class="iot-pill-btn" id="iot-ws-theme-btn" title="切换色系主题">' +
              IOT.svg('palette', 14) +
              '<span id="iot-theme-label">' + escapeHtml(curThemeObj.name) + '</span>' +
            '</button>' +
            '<button type="button" class="iot-pill-btn" id="iot-ws-close">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +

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

    mask.addEventListener('click', function (e) {
      if (e.target === mask) closeWorkshop();
    });
    document.getElementById('iot-ws-close').addEventListener('click', closeWorkshop);
    document.getElementById('iot-ws-theme-btn').addEventListener('click', function () {
      IOT.cycleTheme();
    });

    document.getElementById('iot-ws-dock').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-dock]');
      if (!btn) return;
      switchTab(btn.getAttribute('data-dock'));
    });

    /* 主面板内容区统一事件委托 */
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

  function renderClipsTab(body) {
    var all = IOT.loadVault();
    var filtered = all.filter(function (item) {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (searchQuery) {
        var q = searchQuery.toLowerCase();
        var hay = ((item.text || '') + ' ' + (item.charName || '') + ' ' + (item.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    var filters = [
      ['all', '全部 (' + all.length + ')'],
      ['annotated-floor', '手账批注'],
      ['raw-floor', '整层藏笺'],
      ['quote', '单句闪卡'],
      ['free-note', '随笔手札']
    ];

    var html =
      '<div class="iot-filter-bar">' +
        '<input type="text" class="iot-input" id="iot-clip-search" placeholder="搜索角色、句子或标签..." value="' + escapeHtml(searchQuery) + '"/>' +
        '<button type="button" class="iot-pill-btn" data-ws-act="new-note">' + IOT.svg('plus', 14) + '<span>记一页随笔</span></button>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">' +
        filters.map(function (f) {
          var active = filterType === f[0] ? ' iot-primary' : '';
          return '<button type="button" class="iot-pill-btn' + active + '" data-filter="' + f[0] + '">' + f[1] + '</button>';
        }).join('') +
      '</div>';

    if (!filtered.length) {
      html +=
        '<div style="text-align:center;padding:42px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:18px;">' +
          '<div style="margin-bottom:8px;color:var(--iot-accent);">' + IOT.svg('book', 28) + '</div>' +
          '<div style="font-size:14px;font-weight:600;color:var(--iot-text);margin-bottom:6px;">藏笺夹还是空的</div>' +
          '<div style="font-size:12px;line-height:1.6;">点悬浮球的「楼层涂鸦」画完点书签键、或直接用鼠标在聊天里划选喜欢的句子，都能永久收藏到这里（不受10层限制）。</div>' +
        '</div>';
    } else {
      html += '<div class="iot-clip-grid">' + filtered.map(function (item) {
        var maskCount = Array.isArray(item.masks) ? item.masks.length : 0;
        return '<div class="iot-clip-card" data-clip-id="' + escapeHtml(item.id) + '">' +
          '<div class="iot-clip-meta">' +
            '<span class="iot-badge">' + typeLabel(item.type) + '</span>' +
            '<span>' + escapeHtml(item.charName || '手札') + (item.mesId ? ' · #' + escapeHtml(item.mesId) + '楼' : '') + '</span>' +
          '</div>' +
          (item.thumb ? '<img class="iot-clip-thumb" src="' + item.thumb + '" alt="涂鸦快照"/>' : '') +
          '<div class="iot-clip-text">' + escapeHtml(item.text || '（纯手绘墨迹快照）') + '</div>' +
          (maskCount ? '<div style="font-size:11px;color:var(--iot-accent);">含 ' + maskCount + ' 处记忆遮罩考点</div>' : '') +
          '<div class="iot-clip-meta" style="margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span>' + formatTime(item.createdAt) + '</span>' +
            '<div style="display:flex;gap:6px;">' +
              '<button type="button" class="iot-pill-btn" data-copy-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">复制文</button>' +
              '<button type="button" class="iot-pill-btn" data-del-clip="' + escapeHtml(item.id) + '" style="padding:3px 8px;font-size:11px;">移除</button>' +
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
      '<div style="max-width:460px;margin:12px auto;display:flex;flex-direction:column;gap:12px;">' +
        '<div style="font-size:14px;font-weight:700;color:var(--iot-accent);margin-bottom:4px;">选择你的创作或收藏方式</div>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-draw" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('pen', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">进入酒馆楼层涂鸦</div><div style="font-size:12px;color:var(--iot-text-sub);">唤出左侧《画世界》勾线笔、荧光笔与记忆遮罩胶带</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="go-pick" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('bookmark', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">点选收藏整层消息</div><div style="font-size:12px;color:var(--iot-text-sub);">回到聊天轻点任意楼层，原封不动永久收进藏笺夹</div></div>' +
        '</button>' +
        '<button type="button" class="iot-clip-card" data-ws-act="new-note" style="flex-direction:row;align-items:center;cursor:pointer;text-align:left;">' +
          '<div class="iot-dark-icon-slot">' + IOT.svg('book', 20) + '</div>' +
          '<div><div style="font-weight:600;font-size:14px;">新建随笔手札卡片</div><div style="font-size:12px;color:var(--iot-text-sub);">快速记录一段读书灵感、考点笔记或心情便签</div></div>' +
        '</button>' +
      '</div>';
  }

  function renderToolsTab(body) {
    var folders = [
      ['《画世界》流线勾线笔组', '已激活 · 支持速度笔锋与防抖牵引'],
      ['护眼水彩荧光笔组', '已激活 · 支持水平直线自动吸附'],
      ['不背单词 · 记忆遮罩胶带', '已激活 · 支持聊天内点按透字背诵'],
      ['手账贴纸与纸张底纹库', 'Stage 2 接入 · 支持图床直链与免抠PNG导入'],
      ['云端字库与长图装帧台', 'Stage 2 接入 · 继承《心语回响》羽化顶图与字库解析']
    ];
    body.innerHTML =
      '<div style="font-size:13px;color:var(--iot-text-sub);margin-bottom:12px;">当前已装配的笔刷与手账资产库（黑粉珐琅底托自动适配浅色/深色主题）：</div>' +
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
    var cards = [
      ['Reeden 纯净阅读 & 悬浮小窗', '支持酒馆楼层转小说排版 / 导入 TXT·MD / 边看书边回剧情'],
      ['共读轻聊条 & 递给 TA 看', '零日常废话、不催睡觉，可选手动分享手账或伴读提问'],
      ['灵魂画手 · 你画我猜', '双向作画猜词对决台，兼容你定制的黑粉游戏图标'],
      ['轻占卜 · 塔罗与摇签便签', 'Yes/No 单牌与古风求签，支持一键贴进手账本']
    ];
    body.innerHTML =
      '<div style="font-size:13px;color:var(--iot-text-sub);margin-bottom:12px;">Stage 1 地基已就绪！以下玩伴与阅读小窗卡槽已预留好黑粉图标位，将在下一阶段无缝填入：</div>' +
      '<div class="iot-clip-grid">' +
        cards.map(function (c) {
          return '<div class="iot-clip-card" style="flex-direction:row;align-items:center;gap:12px;">' +
            '<div class="iot-dark-icon-slot">' + IOT.svg('sparkle', 20) + '</div>' +
            '<div><div style="font-size:13px;font-weight:600;">' + c[0] + '</div><div style="font-size:11px;color:var(--iot-text-sub);margin-top:3px;">' + c[1] + '</div></div>' +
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
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">当前聊天原楼层画布占用 (' + usedFloors.length + ' / ' + IOT.MAX_FLOORS + ' 层)</div>' +
          '<div style="font-size:12px;color:var(--iot-text-sub);line-height:1.5;">采用纯矢量坐标存储（每层仅数 KB，绝不撑爆 TT 存储）。若满 10 层，可先收藏入藏笺夹，再点击下方楼层号释放原画布：</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">' +
            (usedFloors.length ? usedFloors.map(function (mid) {
              return '<button type="button" class="iot-pill-btn" data-free-mid="' + escapeHtml(mid) + '">释放 #' + escapeHtml(mid) + ' 楼画布 ✕</button>';
            }).join('') : '<span style="font-size:12px;color:var(--iot-text-sub);">当前聊天暂无驻留画布</span>') +
          '</div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">悬浮球外观与防丢设置</div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-set-showfab" ' + (IOT.settings.showFab ? 'checked' : '') + '/>' +
            '<span>显示屏幕常驻悬浮球（关闭后仍可从魔法棒进入）</span>' +
          '</label>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">' +
            '<input type="checkbox" id="iot-set-snap" ' + (IOT.settings.fabSnap ? 'checked' : '') + '/>' +
            '<span>松手靠边自动半隐收纳</span>' +
          '</label>' +
          '<div style="display:flex;gap:8px;margin-top:4px;">' +
            '<input type="text" class="iot-input" id="iot-set-faburl" placeholder="自定义悬浮球图片 URL (留空用默认钢笔SVG)" value="' + escapeHtml(IOT.settings.customFabUrl || '') + '"/>' +
            '<button type="button" class="iot-pill-btn iot-primary" data-ws-act="save-faburl">应用</button>' +
          '</div>' +
          '<div><button type="button" class="iot-pill-btn" data-ws-act="reset-fab">一键重置悬浮球至右下角</button></div>' +
        '</div>' +

        '<div class="iot-clip-card">' +
          '<div style="font-weight:600;font-size:13px;color:var(--iot-accent);">藏笺夹备份与旧收藏搬家（当前共 ' + vaultCount + ' 条）</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
            '<button type="button" class="iot-pill-btn" data-ws-act="export-json">' + IOT.svg('download', 14) + '<span>导出全馆 JSON 备份</span></button>' +
            '<button type="button" class="iot-pill-btn" data-ws-act="import-json">' + IOT.svg('upload', 14) + '<span>导入备份 / 兼容JSON搬家</span></button>' +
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
            current.push({
              id: id,
              type: raw.type || 'raw-floor',
              charName: raw.charName || raw.character || raw.name || '导入藏笺',
              speaker: raw.speaker || raw.name || '',
              chatId: raw.chatId || '',
              mesId: String(raw.mesId !== undefined ? raw.mesId : (raw.mesid || '')),
              text: raw.text || raw.mes || raw.content || '',
              strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
              masks: Array.isArray(raw.masks) ? raw.masks : [],
              thumb: raw.thumb || '',
              tags: Array.isArray(raw.tags) ? raw.tags : ['外部导入'],
              createdAt: raw.createdAt || Date.now()
            });
            added++;
          });
          IOT.saveVault(current);
          renderSettingsTab(body);
          IOT.toast('成功导入 ' + added + ' 条藏笺记录！');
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

  function handleBodyClick(e) {
    var fBtn = e.target.closest('[data-filter]');
    if (fBtn) {
      filterType = fBtn.getAttribute('data-filter');
      renderBody();
      return;
    }

    var delBtn = e.target.closest('[data-del-clip]');
    if (delBtn) {
      var id = delBtn.getAttribute('data-del-clip');
      var next = IOT.loadVault().filter(function (c) { return c.id !== id; });
      IOT.saveVault(next);
      renderBody();
      IOT.toast('已移除该条藏笺');
      return;
    }

    var copyBtn = e.target.closest('[data-copy-clip]');
    if (copyBtn) {
      var cid = copyBtn.getAttribute('data-copy-clip');
      var found = IOT.loadVault().find(function (c) { return c.id === cid; });
      if (found && navigator.clipboard) {
        navigator.clipboard.writeText(found.text || '');
        IOT.toast('正文已复制到剪贴板');
      }
      return;
    }

    var freeBtn = e.target.closest('[data-free-mid]');
    if (freeBtn && IOT.brush) {
      IOT.brush.clearFloorByMid(freeBtn.getAttribute('data-free-mid'));
      renderBody();
      IOT.toast('已释放该楼层原画布占用');
      return;
    }

    var actBtn = e.target.closest('[data-ws-act]');
    if (!actBtn) return;
    var act = actBtn.getAttribute('data-ws-act');

    if (act === 'go-draw') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.enterDraw();
    } else if (act === 'go-pick') {
      closeWorkshop();
      if (IOT.brush) IOT.brush.startFloorPickMode();
    } else if (act === 'new-note') {
      var txt = window.prompt('写下一段随笔手札或学习笔记：');
      if (txt && txt.trim()) {
        var v = IOT.loadVault();
        v.unshift({
          id: 'note_' + Date.now(),
          type: 'free-note',
          charName: IOT.getCharName(),
          speaker: IOT.AUTHOR,
          chatId: IOT.getChatId() || '',
          mesId: '',
          text: txt.trim(),
          strokes: [],
          masks: [],
          thumb: '',
          tags: ['随笔手札'],
          createdAt: Date.now()
        });
        IOT.saveVault(v);
        switchTab('clips');
        IOT.toast('随笔已存入藏笺夹');
      }
    } else if (act === 'save-faburl') {
      var inp = document.getElementById('iot-set-faburl');
      IOT.settings.customFabUrl = inp ? inp.value.trim() : '';
      IOT.saveSettings();
      IOT.renderFabIcon();
      IOT.toast('悬浮球图标已更新');
    } else if (act === 'reset-fab') {
      IOT.resetFabPos();
    } else if (act === 'export-json') {
      var blob = new Blob([JSON.stringify({
        plugin: 'InkOfTime',
        author: IOT.AUTHOR,
        exportedAt: new Date().toISOString(),
        items: IOT.loadVault()
      }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'InkOfTime_Vault_' + Date.now() + '.json';
      a.click();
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
    close: closeWorkshop
  };

})();
