(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var hubTab = 'vault'; // vault | studios | play | settings
  var filterChar = 'all';
  var filterCol = 'all';
  var searchKw = '';

  function fmtDate(ts) {
    var d = new Date(ts || Date.now());
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function getCurrentThemeAccent() {
    try {
      var root = document.getElementById('iot-root');
      var col = root && window.getComputedStyle(root).getPropertyValue('--iot-accent').trim();
      if (col && col.indexOf('#') === 0) return col;
    } catch (_) {}
    return '#c89693';
  }

  /* 1. 正文净化拆段（使用 \x7c 匹配竖线，规避一切解析器转义问题）与涂鸦防错位缩放锁 */
  function cleanAndSplitParas(rawStr) {
    var s = String(rawStr || '');
    s = s.replace(/<(think|thinking)>[\s\S]*?<\/\1>/gi, '');
    s = s.replace(/<details[\s\S]*?<\/details>/gi, '');
    s = s.replace(/\[(?:Title\vert{}Seq\vert{}Time\vert{}Loc\vert{}Card\vert{}Quote\vert{}Bg\vert{}Music\vert{}Status)\x7c[^\]]*\]/gi, '');
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
    return s.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
  }

  function mountFrozenDoodleFloor(outerSlotEl, innerStageEl, savedBaseWidth) {
    if (!outerSlotEl || !innerStageEl || !savedBaseWidth) return;
    var applyScale = function () {
      var curW = outerSlotEl.clientWidth || savedBaseWidth;
      var ratio = curW / savedBaseWidth;
      innerStageEl.style.width = savedBaseWidth + 'px';
      innerStageEl.style.transformOrigin = 'top left';
      innerStageEl.style.transform = 'scale(' + ratio.toFixed(4) + ')';
      outerSlotEl.style.height = Math.ceil(innerStageEl.scrollHeight * ratio + 8) + 'px';
    };
    applyScale();
    if (typeof ResizeObserver === 'function') (new ResizeObserver(applyScale)).observe(outerSlotEl);
  }

  function ensureModalBox() {
    var m = document.getElementById('iot-hub-submodal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'iot-hub-submodal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.76);display:none;align-items:center;justify-content:center;padding:10px;pointer-events:auto;z-index:2000050;';
      document.getElementById('iot-root').appendChild(m);
    }
    return m;
  }

  function closeModalBox() {
    var m = document.getElementById('iot-hub-submodal');
    if (m) { m.style.display = 'none'; m.innerHTML = ''; }
  }

  /* 2. 正文净化与 #1,#2,#3 按段点选裁切器（仿间奏集高定段落节选体验） */
  function openFloorCutter(initMid) {
    var ctx = IOT.getCtx();
    var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    if (!chat.length) { IOT.toast('当前未打开有效聊天会话'); return; }

    var curMid = initMid !== undefined ? Number(initMid) : (chat.length - 1);
    curMid = IOT.clamp(isNaN(curMid) ? chat.length - 1 : curMid, 0, chat.length - 1);
    var editRawMode = false;
    var paras = [], picked = {}, selectedCol = IOT.data.getCollections()[0] || '默认合集';

    var mBox = ensureModalBox();
    mBox.style.display = 'flex';

    function loadFloorIntoState(midNum) {
      curMid = IOT.clamp(midNum, 0, chat.length - 1);
      var msg = chat[curMid] || {};
      paras = cleanAndSplitParas(msg.mes || msg.content || '');
      if (!paras.length) paras = ['（富文本或纯画布楼层）'];
      picked = {};
      paras.forEach(function (_, i) { picked[i] = true; });
    }
    loadFloorIntoState(curMid);

    function renderCutter() {
      var keptParas = paras.filter(function (_, i) { return !!picked[i]; });
      var wordCount = keptParas.join('').length;
      var fData = IOT.brush ? IOT.brush.getFloorData(curMid) : null;
      var hasDoodle = !!(fData && ((fData.strokes && fData.strokes.length) || (fData.tapes && fData.tapes.length)));

      mBox.innerHTML =
        '<div style="width:100%;max-width:540px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<div style="display:flex;align-items:center;gap:5px;">' +
              '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">楼层节选藏笺</span>' +
              '<input type="number" class="iot-input" id="iot-cut-mid" style="width:68px;height:25px;" min="0" max="' + (chat.length - 1) + '" value="' + curMid + '"/>' +
              '<button type="button" class="iot-btn" id="iot-cut-load" style="height:25px;padding:0 8px;">读楼</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:4px;">' +
              '<button type="button" class="iot-btn' + (!editRawMode ? ' is-primary' : '') + '" id="iot-cut-m-seg" style="height:25px;">段落节选</button>' +
              '<button type="button" class="iot-btn' + (editRawMode ? ' is-primary' : '') + '" id="iot-cut-m-txt" style="height:25px;">文本微调</button>' +
              '<button type="button" class="iot-ic-btn" id="iot-cut-x">' + IOT.svg('close', 15) + '</button>' +
            '</div>' +
          '</div>' +

          '<div style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
            (hasDoodle ? '<div style="font-size:11.5px;color:var(--iot-accent);padding:5px 9px;border-radius:6px;background:var(--iot-accent-soft);">检测到本楼含真迹手绘/和纸遮罩，已自动启用 baseWidth 零错位定格锁</div>' : '') +
            (!editRawMode ? (
              '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--iot-text-sub);">' +
                '<span>已留 ' + keptParas.length + '/' + paras.length + ' 段 · 约 ' + wordCount + ' 字</span>' +
                '<div style="display:flex;gap:5px;">' +
                  '<button type="button" class="iot-btn" id="iot-cut-all" style="height:23px;font-size:11px;">全选</button>' +
                  '<button type="button" class="iot-btn" id="iot-cut-inv" style="height:23px;font-size:11px;">反选</button>' +
                '</div>' +
              '</div>' +
              '<div id="iot-cut-plist" style="display:flex;flex-direction:column;gap:6px;max-height:34vh;overflow-y:auto;">' +
                paras.map(function (p, idx) {
                  var on = !!picked[idx];
                  return '<div data-pidx="' + idx + '" style="padding:8px 10px;border-radius:8px;cursor:pointer;font-size:12.5px;line-height:1.6;background:' + (on ? 'var(--iot-card)' : 'var(--iot-input-bg)') + ';border:1px solid ' + (on ? 'var(--iot-border-strong)' : 'var(--iot-border)') + ';opacity:' + (on ? '1' : '0.45') + ';text-decoration:' + (on ? 'none' : 'line-through') + ';">' +
                    '<span style="color:var(--iot-accent);font-weight:700;margin-right:6px;">#' + (idx + 1) + '</span>' + IOT.esc(p) +
                  '</div>';
                }).join('') +
              '</div>'
            ) : (
              '<textarea id="iot-cut-ta" class="iot-input" style="height:190px;padding:8px;line-height:1.6;resize:vertical;">' + IOT.esc(keptParas.join('\n\n')) + '</textarea>'
            )) +

            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding-top:4px;border-top:1px solid var(--iot-border);">' +
              '<input type="text" class="iot-input" id="iot-cut-title" placeholder="标题（留空自动取首句）"/>' +
              '<div id="iot-cut-col-slot"></div>' +
            '</div>' +
            '<input type="text" class="iot-input" id="iot-cut-note" placeholder="随记批注（如：初见时的试探与机锋...）"/>' +
            '<input type="text" class="iot-input" id="iot-cut-tags" placeholder="标签（空格分隔，如：高光 宿命 夜雨）"/>' +
          '</div>' +

          '<div style="padding:8px 12px;background:var(--iot-panel);border-top:1px solid var(--iot-border);display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" class="iot-btn" id="iot-cut-cancel">取消</button>' +
            '<button type="button" class="iot-btn is-primary" id="iot-cut-save">保存藏笺</button>' +
          '</div>' +
        '</div>';

      var colSlot = mBox.querySelector('#iot-cut-col-slot');
      colSlot.appendChild(IOT.data.createSearchDropdown(
        IOT.data.getCollections().map(function (c) { return { value: c, label: '合集：' + c, short: '合集:' + c }; }),
        selectedCol, function (v) { selectedCol = v; }, '合集册', true
      ));

      mBox.querySelector('#iot-cut-x').onclick = closeModalBox;
      mBox.querySelector('#iot-cut-cancel').onclick = closeModalBox;
      mBox.querySelector('#iot-cut-load').onclick = function () {
        loadFloorIntoState(Number(mBox.querySelector('#iot-cut-mid').value));
        renderCutter();
      };
      mBox.querySelector('#iot-cut-m-seg').onclick = function () { editRawMode = false; renderCutter(); };
      mBox.querySelector('#iot-cut-m-txt').onclick = function () { editRawMode = true; renderCutter(); };

      var pList = mBox.querySelector('#iot-cut-plist');
      if (pList) {
        mBox.querySelector('#iot-cut-all').onclick = function () { paras.forEach(function (_, i) { picked[i] = true; }); renderCutter(); };
        mBox.querySelector('#iot-cut-inv').onclick = function () { paras.forEach(function (_, i) { picked[i] = !picked[i]; }); renderCutter(); };
        pList.onclick = function (e) {
          var row = e.target.closest('[data-pidx]');
          if (!row) return;
          var i = Number(row.getAttribute('data-pidx'));
          picked[i] = !picked[i];
          renderCutter();
        };
      }

      mBox.querySelector('#iot-cut-save').onclick = async function () {
        var finalTxt = editRawMode
          ? mBox.querySelector('#iot-cut-ta').value.trim()
          : paras.filter(function (_, i) { return !!picked[i]; }).join('\n\n');
        if (!finalTxt && !hasDoodle) { IOT.toast('请至少保留一段文字'); return; }

        var msg = chat[curMid] || {};
        var domText = document.querySelector('#chat .mes[mesid="' + curMid + '"] .mes_text');
        var frozenHtml = '';
        var liveW = 0;
        if (domText) {
          liveW = Math.round(domText.getBoundingClientRect().width || domText.clientWidth || 360);
          var cl = domText.cloneNode(true);
          Array.prototype.forEach.call(cl.querySelectorAll('.iot-floor-canvas,.iot-washi-layer'), function (n) { n.remove(); });
          frozenHtml = cl.innerHTML.slice(0, 95000);
        }

        var ttl = mBox.querySelector('#iot-cut-title').value.trim() || (finalTxt.split('\n')[0] || '无题藏笺').slice(0, 18);
        var note = mBox.querySelector('#iot-cut-note').value.trim();
        var tags = mBox.querySelector('#iot-cut-tags').value.split(/[,，\s#]+/).map(function (t) { return t.trim(); }).filter(Boolean);
        var spk = msg.name || (msg.is_user ? '我' : IOT.getCharName());

        var vault = IOT.data.getVault();
        vault.unshift({
          id: 'vc_' + Date.now(),
          type: hasDoodle ? 'annotated-floor' : 'raw-floor',
          title: ttl,
          note: note,
          charName: IOT.getCharName(),
          speaker: spk,
          isUser: !!msg.is_user,
          chatId: IOT.getChatId() || '',
          mesId: String(curMid),
          collection: selectedCol,
          tags: tags,
          text: finalTxt,
          rawMes: String(msg.mes || msg.content || ''),
          frozenHtml: frozenHtml,
          baseWidth: (fData && fData.baseWidth) || liveW || 360,
          strokes: (fData && fData.strokes) || [],
          tapes: (fData && fData.tapes) || [],
          createdAt: Date.now()
        });
        await IOT.data.saveVaultAsync(vault);
        closeModalBox();
        renderHubBody();
        IOT.toast('已收入《' + selectedCol + '》');
      };
    }
    renderCutter();
  }

  /* 3. 藏笺详情阅览室（baseWidth 等比防错位涂鸦回放 + 转手账台装帧 + 覆盖导回原楼层不留滑动页） */
  function openClipViewer(clipId) {
    var vault = IOT.data.getVault();
    var item = vault.find(function (x) { return x.id === clipId; });
    if (!item) return;
    var hasDoodle = (item.strokes && item.strokes.length) || (item.tapes && item.tapes.length);
    var editTab = false, confirmOw = false;

    var mBox = ensureModalBox();
    mBox.style.display = 'flex';

    function paintModal() {
      mBox.innerHTML =
        '<div style="width:100%;max-width:620px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#' + IOT.esc(item.mesId || '0') + ' · ' + IOT.esc(item.title) + '</span>' +
            '<div style="display:flex;gap:4px;">' +
              '<button type="button" class="iot-btn' + (!editTab ? ' is-primary' : '') + '" id="iot-cv-read" style="height:25px;">定格阅览</button>' +
              '<button type="button" class="iot-btn' + (editTab ? ' is-primary' : '') + '" id="iot-cv-edit" style="height:25px;">编辑/导回楼层</button>' +
              '<button type="button" class="iot-btn" id="iot-cv-studio" style="height:25px;">' + IOT.svg('layout', 13) + '<span>转手账装帧</span></button>' +
              '<button type="button" class="iot-ic-btn" id="iot-cv-x">' + IOT.svg('close', 15) + '</button>' +
            '</div>' +
          '</div>' +
          '<div id="iot-cv-body" style="flex:1;overflow-y:auto;padding:14px;-webkit-overflow-scrolling:touch;"></div>' +
        '</div>';

      var bEl = mBox.querySelector('#iot-cv-body');
      if (!editTab) {
        bEl.innerHTML =
          (item.note ? '<div style="padding:6px 10px;margin-bottom:12px;border-left:2.5px solid var(--iot-accent);background:var(--iot-accent-soft);font-size:12px;color:var(--iot-text);">随记：' + IOT.esc(item.note) + '</div>' : '') +
          '<div id="iot-frozen-outer" style="width:100%;overflow:hidden;">' +
            '<div id="iot-frozen-inner" style="position:relative;padding:10px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);">' +
              '<div id="iot-frozen-html" style="line-height:1.8;font-size:14px;white-space:' + (item.frozenHtml && hasDoodle ? 'normal' : 'pre-wrap') + ';"></div>' +
              '<canvas id="iot-frozen-cv" class="iot-floor-canvas"></canvas>' +
              '<div id="iot-frozen-wl" class="iot-washi-layer"></div>' +
            '</div>' +
          '</div>';

        var hBox = bEl.querySelector('#iot-frozen-html');
        if (item.frozenHtml && hasDoodle) hBox.innerHTML = item.frozenHtml;
        else hBox.textContent = item.text || item.rawMes || '';

        if (hasDoodle) {
          var outer = bEl.querySelector('#iot-frozen-outer'), inner = bEl.querySelector('#iot-frozen-inner');
          var cv = bEl.querySelector('#iot-frozen-cv'), wl = bEl.querySelector('#iot-frozen-wl');
          var bw = item.baseWidth || 360;
          mountFrozenDoodleFloor(outer, inner, bw);
          requestAnimationFrame(function () {
            var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
            var ih = Math.max(80, inner.scrollHeight);
            if (ih * dpr > 4096) dpr = 4096 / ih;
            cv.width = Math.round(bw * dpr); cv.height = Math.round(ih * dpr);
            var c2 = cv.getContext('2d');
            (item.strokes || []).forEach(function (s) { IOT.brush.renderStroke(c2, cv.width, cv.height, s); });
            (item.tapes || []).forEach(function (tp) {
              (tp.rects || [tp]).forEach(function (rc) {
                var d = document.createElement('div');
                d.className = 'iot-washi-tape' + (tp.peek ? ' is-peek' : '');
                if (tp.color) d.style.setProperty('--iot-custom-washi', IOT.data.hexToRgbaStr(tp.color, 0.9));
                d.style.left = (rc.x * 100).toFixed(2) + '%'; d.style.top = (rc.y * 100).toFixed(2) + '%';
                d.style.width = (rc.w * 100).toFixed(2) + '%'; d.style.height = (rc.h * 100).toFixed(2) + '%';
                d.onclick = function () { d.classList.toggle('is-peek'); };
                wl.appendChild(d);
              });
            });
            mountFrozenDoodleFloor(outer, inner, bw);
          });
        }
      } else {
        bEl.innerHTML =
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<input type="text" class="iot-input" id="iot-ed-ttl" value="' + IOT.esc(item.title) + '" placeholder="标题"/>' +
            '<input type="text" class="iot-input" id="iot-ed-note" value="' + IOT.esc(item.note || '') + '" placeholder="随记批注"/>' +
            '<textarea class="iot-input" id="iot-ed-raw" style="height:220px;padding:8px;line-height:1.6;">' + IOT.esc(item.rawMes || item.text || '') + '</textarea>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              '<button type="button" class="iot-btn is-primary" id="iot-ed-save">保存修改</button>' +
              (item.mesId !== '' ? '<button type="button" class="iot-btn" id="iot-ed-ow">' + IOT.svg('layers', 13) + '<span>覆盖回原 #' + IOT.esc(item.mesId) + ' 楼 (无滑动页)</span></button>' : '') +
              '<button type="button" class="iot-btn" id="iot-ed-end">' + IOT.svg('send', 13) + '<span>作为新消息发至文末</span></button>' +
            '</div>' +
          '</div>';

        bEl.querySelector('#iot-ed-save').onclick = async function () {
          item.title = bEl.querySelector('#iot-ed-ttl').value.trim() || item.title;
          item.note = bEl.querySelector('#iot-ed-note').value.trim();
          item.rawMes = bEl.querySelector('#iot-ed-raw').value;
          item.text = cleanAndSplitParas(item.rawMes).join('\n\n') || item.rawMes;
          await IOT.data.saveVaultAsync(vault);
          renderHubBody(); IOT.toast('藏笺已更新');
        };

        var owBtn = bEl.querySelector('#iot-ed-ow');
        if (owBtn) owBtn.onclick = async function () {
          if (!confirmOw) { confirmOw = true; owBtn.classList.add('is-danger'); owBtn.querySelector('span').textContent = '再点一次确认覆盖 #' + item.mesId + ' 楼'; return; }
          var ctx = IOT.getCtx(), idx = Number(item.mesId), txt = bEl.querySelector('#iot-ed-raw').value;
          if (!ctx || !ctx.chat || !ctx.chat[idx]) { IOT.toast('当前聊天未找到对应楼层'); return; }
          ctx.chat[idx].mes = txt; ctx.chat[idx].swipes = [txt]; ctx.chat[idx].swipe_id = 0;
          var domT = document.querySelector('#chat .mes[mesid="' + idx + '"] .mes_text');
          if (domT && typeof window.messageFormatting === 'function') domT.innerHTML = window.messageFormatting(txt, ctx.chat[idx].name, false, !!ctx.chat[idx].is_user, idx);
          if (typeof ctx.saveChat === 'function') await ctx.saveChat();
          closeModalBox(); IOT.toast('已干净覆盖回 #' + idx + ' 楼（无多余滑动页）');
        };

        bEl.querySelector('#iot-ed-end').onclick = async function () {
          var ctx = IOT.getCtx(), txt = bEl.querySelector('#iot-ed-raw').value;
          if (!ctx || !Array.isArray(ctx.chat)) return;
          var nm = { name: item.speaker || IOT.getCharName(), is_user: !!item.isUser, is_system: false, send_date: (new Date()).toISOString(), mes: txt, swipes: [txt], swipe_id: 0 };
          ctx.chat.push(nm);
          if (typeof window.addOneMessage === 'function') window.addOneMessage(nm);
          if (typeof ctx.saveChat === 'function') await ctx.saveChat();
          closeModalBox(); IOT.toast('已追加至聊天末尾');
        };
      }

      mBox.querySelector('#iot-cv-x').onclick = closeModalBox;
      mBox.querySelector('#iot-cv-read').onclick = function () { editTab = false; paintModal(); };
      mBox.querySelector('#iot-cv-edit').onclick = function () { editTab = true; paintModal(); };
      mBox.querySelector('#iot-cv-studio').onclick = function () {
        closeModalBox();
        document.getElementById('iot-hub-overlay').classList.remove('is-open');
        IOT.canvas.openStudio({ title: item.title, subtitle: (item.charName || '藏笺') + ' · #' + (item.mesId || '0') + '楼', bodyText: item.text || item.rawMes || '' });
      };
    }
    paintModal();
  }

  /* 4. 四大主面板渲染：藏笺馆 / 手账集 / 原画动态换色玩伴厅 / 设置与打包器 */
  function renderVaultTab(body) {
    var all = IOT.data.getVault();
    var chars = ['all'], cols = IOT.data.getCollections();
    all.forEach(function (it) { var c = (it.charName || '未归类').trim(); if (chars.indexOf(c) < 0) chars.push(c); });

    var list = all.filter(function (it) {
      if (filterChar !== 'all' && (it.charName || '未归类').trim() !== filterChar) return false;
      if (filterCol !== 'all' && (it.collection || '默认合集') !== filterCol) return false;
      if (searchKw) {
        var q = searchKw.toLowerCase();
        var hay = ((it.title || '') + ' ' + (it.note || '') + ' ' + (it.text || '') + ' ' + (it.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    body.innerHTML =
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:12px;">' +
        '<input type="text" class="iot-input" id="iot-v-kw" style="flex:1;min-width:130px;" placeholder="搜标题、随记、台词或标签..." value="' + IOT.esc(searchKw) + '"/>' +
        '<div id="iot-v-char-dd" style="width:118px;"></div>' +
        '<div id="iot-v-col-dd" style="width:118px;"></div>' +
        '<button type="button" class="iot-btn" id="iot-v-newcol" title="新建合集册">+合集</button>' +
        '<button type="button" class="iot-btn is-primary" id="iot-v-cut">' + IOT.svg('plus', 13) + '<span>选楼裁切</span></button>' +
      '</div>' +
      (!list.length ? (
        '<div style="text-align:center;padding:48px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:12px;">' +
          '<div style="color:var(--iot-accent);margin-bottom:6px;">' + IOT.svg('book', 24) + '</div>' +
          '<div style="font-size:13px;">暂无藏笺片段，点右上角「+选楼裁切」或在聊天划词即可收录</div>' +
        '</div>'
      ) : (
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;">' +
          list.map(function (it) {
            var hasInk = (it.strokes && it.strokes.length) || (it.tapes && it.tapes.length);
            return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:7px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
                '<div style="display:flex;align-items:center;gap:6px;min-width:0;">' +
                  '<span style="font-size:11px;padding:1px 6px;border-radius:4px;background:var(--iot-accent-soft);color:var(--iot-accent);font-weight:600;">#' + IOT.esc(it.mesId || '0') + '</span>' +
                  '<span style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(it.title) + '</span>' +
                '</div>' +
                '<div style="display:flex;gap:2px;">' +
                  '<button type="button" class="iot-ic-btn" data-vc-open="' + IOT.esc(it.id) + '" title="查看/编辑">' + IOT.svg('edit', 13) + '</button>' +
                  '<button type="button" class="iot-ic-btn" data-vc-read="' + IOT.esc(it.mesId || '0') + '" title="跳至阅读器">' + IOT.svg('upRight', 14) + '</button>' +
                  '<button type="button" class="iot-ic-btn" data-vc-del="' + IOT.esc(it.id) + '" title="删除">' + IOT.svg('trash', 13) + '</button>' +
                '</div>' +
              '</div>' +
              (it.note ? '<div style="padding-left:8px;border-left:2px solid var(--iot-accent);font-size:11.5px;color:var(--iot-text-sub);">' + IOT.esc(it.note) + '</div>' : '') +
              '<div data-vc-open="' + IOT.esc(it.id) + '" style="font-size:12.5px;line-height:1.65;color:var(--iot-text);max-height:96px;overflow:hidden;cursor:pointer;white-space:pre-wrap;">' + IOT.esc((it.text || '').slice(0, 180)) + '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);font-size:11px;color:var(--iot-text-sub);">' +
                '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                  '<span style="color:var(--iot-accent);">' + IOT.esc(it.charName || '手札') + '</span>' +
                  '<span>· ' + IOT.esc(it.collection || '默认合集') + '</span>' +
                  (hasInk ? '<span style="color:var(--iot-accent);">· 含手绘定格</span>' : '') +
                  (it.tags || []).slice(0, 3).map(function (tg) { return '<span>#' + IOT.esc(tg) + '</span>'; }).join('') +
                '</div>' +
                '<span>' + fmtDate(it.createdAt) + '</span>' +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>'
      ));

    body.querySelector('#iot-v-char-dd').appendChild(IOT.data.createSearchDropdown(
      chars.map(function (c) { return { value: c, label: c === 'all' ? '全部角色' : c, short: c === 'all' ? '角色:全部' : c }; }),
      filterChar, function (v) { filterChar = v; renderVaultTab(body); }, '角色'
    ));
    body.querySelector('#iot-v-col-dd').appendChild(IOT.data.createSearchDropdown(
      [{ value: 'all', label: '全部合集册', short: '合集:全部' }].concat(cols.map(function (c) { return { value: c, label: c, short: c }; })),
      filterCol, function (v) { filterCol = v; renderVaultTab(body); }, '合集'
    ));

    var kwInp = body.querySelector('#iot-v-kw');
    kwInp.oninput = function () {
      searchKw = kwInp.value; renderVaultTab(body);
      var ag = body.querySelector('#iot-v-kw'); if (ag) { ag.focus(); ag.setSelectionRange(searchKw.length, searchKw.length); }
    };
    body.querySelector('#iot-v-cut').onclick = function () { openFloorCutter(); };
    body.querySelector('#iot-v-newcol').onclick = async function () {
      var m = ensureModalBox(); m.style.display = 'flex';
      m.innerHTML = '<div style="background:var(--iot-panel);padding:14px;border-radius:12px;border:1px solid var(--iot-border-strong);display:flex;gap:6px;"><input type="text" class="iot-input" id="iot-nc-inp" placeholder="新合集册名称..."/><button type="button" class="iot-btn is-primary" id="iot-nc-ok">创建</button><button type="button" class="iot-ic-btn" id="iot-nc-x">' + IOT.svg('close', 14) + '</button></div>';
      m.querySelector('#iot-nc-x').onclick = closeModalBox;
      m.querySelector('#iot-nc-ok').onclick = async function () {
        var nm = m.querySelector('#iot-nc-inp').value.trim();
        if (nm && cols.indexOf(nm) < 0) { cols.push(nm); await IOT.data.saveCollectionsAsync(cols); }
        closeModalBox(); renderVaultTab(body);
      };
    };
  }

  function renderStudiosTab(body) {
    var list = IOT.data.getStudios();
    body.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
        '<span style="font-size:12.5px;color:var(--iot-text-sub);">高定书页手账作品集（共 ' + list.length + ' 页）</span>' +
        '<button type="button" class="iot-btn is-primary" id="iot-st-create">' + IOT.svg('plus', 13) + '<span>新建装帧手账</span></button>' +
      '</div>' +
      (!list.length ? '<div style="text-align:center;padding:44px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:12px;">尚无手账页，点击右上角即可开启高定书页装帧与三明治涂鸦</div>' :
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;">' +
          list.map(function (s) {
            return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:6px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<span style="font-size:13.5px;font-weight:700;color:var(--iot-accent);">' + IOT.esc(s.title) + '</span>' +
                '<button type="button" class="iot-ic-btn" data-st-del="' + IOT.esc(s.id) + '">' + IOT.svg('trash', 13) + '</button>' +
              '</div>' +
              '<div style="font-size:12px;color:var(--iot-text-sub);max-height:64px;overflow:hidden;">' + IOT.esc((s.bodyText || '').slice(0, 100)) + '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);font-size:11px;color:var(--iot-text-sub);">' +
                '<span>' + fmtDate(s.updatedAt) + '</span>' +
                '<button type="button" class="iot-btn" data-st-open="' + IOT.esc(s.id) + '" style="height:24px;">继续创作</button>' +
              '</div>' +
            '</div>';
          }).join('') +
        '</div>');

    body.querySelector('#iot-st-create').onclick = function () {
      document.getElementById('iot-hub-overlay').classList.remove('is-open');
      IOT.canvas.openStudio(null);
    };
  }

  async function renderPlayTab(body) {
    var games = [
      { id: 'pictionary', name: '你画我猜', sub: '灵魂画手大对决', fb: 'pen' },
      { id: 'cojournal',  name: '共写手账', sub: '今日份心动交换', fb: 'book' },
      { id: 'secret',     name: 'TA的手账', sub: '偷偷翻看TA的秘密', fb: 'lock' },
      { id: 'bubble',     name: '伴读轻聊', sub: '阅读与作画专属伴侣', fb: 'chat' },
      { id: 'moment',     name: '有趣瞬间', sub: '将藏笺递给TA品评', fb: 'sparkle' },
      { id: 'fortune',    name: '幸运占卜', sub: '塔罗与灵签测今日运势', fb: 'sparkle' }
    ];
    var hasOriginals = !!(IOT.iconAssets && IOT.iconAssets.pictionary);
    var accentHex = getCurrentThemeAccent();

    body.innerHTML =
      (!hasOriginals ? '<div style="font-size:11.5px;color:var(--iot-text-sub);margin-bottom:10px;padding:7px 10px;border-radius:8px;background:var(--iot-card);border:1px dashed var(--iot-border-strong);">尚未检测到仓库原画包 <code>iot_icons.js</code>：前往「设置」选一次 6 宫格原图即可一键抠底生成并随主题动态变色！</div>' : '') +
      '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;">' +
        games.map(function (g) {
          return '<div class="iot-game-card" data-play="' + g.id + '" style="padding:16px 10px;border-radius:12px;">' +
            '<div data-gicon="' + g.id + '" style="height:68px;display:flex;align-items:center;justify-content:center;color:var(--iot-accent);">' + IOT.svg(g.fb, 30) + '</div>' +
            '<div style="font-size:14px;font-weight:700;">' + g.name + '</div>' +
            '<div style="font-size:11px;color:var(--iot-text-sub);">' + g.sub + '</div>' +
          '</div>';
        }).join('') +
      '</div>';

    if (hasOriginals) {
      games.forEach(async function (g) {
        var rawPng = IOT.iconAssets[g.id];
        if (!rawPng) return;
        try {
          var tinted = await IOT.data.recolorPixelIconDataUrl(rawPng, accentHex);
          var slot = body.querySelector('[data-gicon="' + g.id + '"]');
          if (slot && tinted) slot.innerHTML = '<img src="' + tinted + '" alt="' + g.name + '" style="height:66px;width:auto;image-rendering:pixelated;"/>';
        } catch (_) {}
      });
    }
  }

  function openPlayInteractive(gid) {
    if (gid === 'cojournal') { document.getElementById('iot-hub-overlay').classList.remove('is-open'); IOT.canvas.openStudio(null); return; }
    if (gid === 'bubble') { document.getElementById('iot-hub-overlay').classList.remove('is-open'); IOT.reader.openReader(); return; }
    var m = ensureModalBox(); m.style.display = 'flex';
    var charName = IOT.getCharName();
    var titles = { secret: '偷偷翻看 ' + charName + ' 的私密手账', fortune: charName + ' 的塔罗与古风灵签屋', moment: '递交藏笺 · 听听 ' + charName + ' 的反应', pictionary: '灵魂画手 · 你画角色猜' };
    m.innerHTML =
      '<div style="width:100%;max-width:460px;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">' + IOT.esc(titles[gid] || '玩伴互动') + '</span><button type="button" class="iot-ic-btn" id="iot-pl-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<input type="text" class="iot-input" id="iot-pl-inp" placeholder="' + (gid === 'fortune' ? '写下你想问的事（留空测今日运势）...' : '输入想看的主题或留空让TA自由发挥...') + '"/>' +
        '<button type="button" class="iot-btn is-primary" id="iot-pl-go">唤醒 ' + IOT.esc(charName) + '（按需单次请求）</button>' +
        '<div id="iot-pl-out" style="font-size:13px;line-height:1.75;padding:10px;border-radius:8px;background:var(--iot-card);min-height:90px;white-space:pre-wrap;">点击上方按钮后生成，平时 0 Token 消耗。</div>' +
      '</div>';
    m.querySelector('#iot-pl-x').onclick = closeModalBox;
    m.querySelector('#iot-pl-go').onclick = async function () {
      var out = m.querySelector('#iot-pl-out'), q = m.querySelector('#iot-pl-inp').value.trim();
      var he = IOT.data.readHeartEchoMemoryBridge();
      out.textContent = charName + ' 正在提笔...';
      var promptMap = {
        secret: '请以 ' + charName + ' 的第一人称写一页私密手账日记（含日期心情、正文180字左右与角落一句手写吐槽），主题：' + (q || '今天关于用户的暗藏心事'),
        fortune: '用户向你求签问卜：「' + (q || '今日整体运势') + '」。请抽出一张塔罗或古风签文给出明确吉凶/YES或NO，并用 ' + charName + ' 的性格口吻给出160字左右的专属私心解读。',
        moment: '用户将珍藏的一段回忆分享给你：' + ((IOT.data.getVault()[0] && IOT.data.getVault()[0].text) || q || '我们的相遇').slice(0, 300) + '。请以 ' + charName + ' 口吻给出真实生动的反应。',
        pictionary: '请以 ' + charName + ' 的口吻出一个有趣的「你画我猜」题目提示（先卖关子描述特征，最后揭晓谜底），风格活泼贴合人设。'
      };
      var sys = '你是 ' + charName + '。' + (he.available && he.charBio ? ('人设：' + he.charBio.slice(0, 500)) : '') + (he.available && he.memoryText ? ('\n共同记忆：' + he.memoryText.slice(0, 600)) : '');
      var res = await IOT.data.askLLM(sys, promptMap[gid] || q);
      if (res) out.textContent = res.trim();
    };
  }

  function renderSettingsTab(body) {
    var st = IOT.settings, he = IOT.data.readHeartEchoMemoryBridge();
    var used = IOT.brush ? IOT.brush.getUsedFloors() : [];
    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:10px;max-width:560px;margin:0 auto;">' +
        '<div style="padding:11px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:7px;">' +
          '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">独立 API 与《心语回响》零成本记忆桥接</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);">心语回响桥接状态：' + (he.available ? '<b style="color:#7ed49a;">已自动连通（0 Token 共享记忆与角色书架）</b>' : '未检测到开启，将使用当前会话基础信息') + '</div>' +
          '<input type="text" class="iot-input" id="iot-s-url" placeholder="主 API 地址 (如 https://api.openai.com/v1)" value="' + IOT.esc(st.apiUrl || '') + '"/>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
            '<input type="password" class="iot-input" id="iot-s-key" placeholder="API Key" value="' + IOT.esc(st.apiKey || '') + '"/>' +
            '<input type="text" class="iot-input" id="iot-s-mod" placeholder="模型名 (如 deepseek-chat)" value="' + IOT.esc(st.apiModel || '') + '"/>' +
          '</div>' +
          '<button type="button" class="iot-btn is-primary" id="iot-s-saveapi" style="align-self:flex-end;">保存 API 配置</button>' +
        '</div>' +

        '<div style="padding:11px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:7px;">' +
          '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">云端字库懒人扩展（内置 22 款 + 支持数字编号 / CSS直链）</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<input type="text" class="iot-input" id="iot-s-fn" style="width:110px;" placeholder="字体简称"/>' +
            '<input type="text" class="iot-input" id="iot-s-fu" style="flex:1;min-width:140px;" placeholder="填 ZeoSeven 编号(如175) 或 .css/.woff2"/>' +
            '<button type="button" class="iot-btn is-primary" id="iot-s-fadd">+ 启用</button>' +
          '</div>' +
        '</div>' +

        '<div style="padding:11px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:7px;">' +
          '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">原楼层画布占用 (' + used.length + '/10) · 备份与旧收藏只读搬家</div>' +
          (used.length ? ('<div style="display:flex;gap:5px;flex-wrap:wrap;">' + used.map(function (m) { return '<button type="button" class="iot-btn" data-free-m="' + IOT.esc(m) + '">释放 #' + IOT.esc(m) + ' 楼 ✕</button>'; }).join('') + '</div>') : '') +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="iot-btn" id="iot-s-exp">' + IOT.svg('download', 13) + '<span>导出全馆备份 JSON</span></button>' +
            '<button type="button" class="iot-btn" id="iot-s-imp">' + IOT.svg('upload', 13) + '<span>只读导入旧收藏 JSON</span></button>' +
            '<button type="button" class="iot-btn" id="iot-s-rfab">重置悬浮球</button>' +
          '</div>' +
        '</div>' +

        '<div style="padding:11px;border-radius:10px;background:var(--iot-card);border:1px dashed var(--iot-border-strong);display:flex;flex-direction:column;gap:6px;">' +
          '<div style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">作者工具 · 6 宫格原图一键抠黑底打包 iot_icons.js</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);">选择你的 6 宫格游戏大厅生图，自动剥离黑底保留像素黑描边并下载 <code>iot_icons.js</code>，放入 GitHub 仓库根目录即可让所有玩家开箱拥有动态换色原画图标：</div>' +
          '<button type="button" class="iot-btn is-primary" id="iot-s-slice" style="align-self:flex-start;">' + IOT.svg('image', 13) + '<span>选 6 宫格原图生成 iot_icons.js</span></button>' +
        '</div>' +
        '<input type="file" id="iot-s-imp-file" accept=".json" style="display:none;"/>' +
        '<input type="file" id="iot-s-slice-file" accept="image/*" style="display:none;"/>' +
      '</div>';

    body.querySelector('#iot-s-saveapi').onclick = function () {
      st.apiUrl = body.querySelector('#iot-s-url').value.trim();
      st.apiKey = body.querySelector('#iot-s-key').value.trim();
      st.apiModel = body.querySelector('#iot-s-mod').value.trim();
      IOT.data.saveSettings(); IOT.toast('API 配置已保存');
    };
    body.querySelector('#iot-s-fadd').onclick = async function () {
      var nm = body.querySelector('#iot-s-fn').value.trim(), u = body.querySelector('#iot-s-fu').value.trim();
      var added = await IOT.data.addUserFont(nm, u);
      IOT.toast(added ? ('字库《' + nm + '》已启用') : '请填写简称与有效编号/链接');
    };
    body.querySelector('#iot-s-rfab').onclick = IOT.resetFabPos;
    body.querySelector('#iot-s-exp').onclick = function () {
      var blob = new Blob([JSON.stringify({ plugin: 'InkOfTime', version: IOT.VERSION, items: IOT.data.getVault(), studios: IOT.data.getStudios() }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'InkOfTime_v2_Backup.json'; a.click();
    };
    body.querySelector('#iot-s-imp').onclick = function () { body.querySelector('#iot-s-imp-file').click(); };
    body.querySelector('#iot-s-imp-file').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      var rd = new FileReader();
      rd.onload = async function () {
        try {
          var p = JSON.parse(String(rd.result || ''));
          var arr = Array.isArray(p) ? p : (p.items || p.bookmarks || p.favorites || []);
          var cur = IOT.data.getVault(), seen = {};
          cur.forEach(function (x) { seen[x.id] = true; });
          var n = 0;
          arr.forEach(function (r, i) {
            var id = r.id || ('imp_' + Date.now() + '_' + i);
            if (seen[id]) return;
            var txt = r.text || r.mes || r.content || '';
            cur.push({ id: id, type: 'raw-floor', title: r.title || txt.slice(0, 16) || '导入藏笺', note: r.note || '', charName: r.charName || r.character || r.name || '外部导入', speaker: r.speaker || r.name || '', chatId: r.chatId || '', mesId: String(r.mesId || r.mesid || '0'), collection: r.collection || '默认合集', tags: r.tags || ['搬家'], text: txt, rawMes: r.rawMes || txt, createdAt: r.createdAt || Date.now() });
            n++;
          });
          if (Array.isArray(p.studios)) await IOT.data.saveStudiosAsync(p.studios.concat(IOT.data.getStudios()));
          await IOT.data.saveVaultAsync(cur);
          IOT.toast('只读搬家完成：新导入 ' + n + ' 条藏笺');
        } catch (_) { IOT.toast('JSON 解析失败'); }
      };
      rd.readAsText(f);
    };
    body.querySelector('#iot-s-slice').onclick = function () { body.querySelector('#iot-s-slice-file').click(); };
    body.querySelector('#iot-s-slice-file').onchange = async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      IOT.toast('正在自动抠除黑底并打包 6 枚原画图标...');
      await IOT.data.sliceSixGridSpriteSheetToIconsJs(f);
      IOT.toast('已生成 iot_icons.js 并生效！放入仓库根目录即可全员共享');
    };
  }

  /* 5. 总馆外壳挂载 */
  function renderHubBody() {
    var body = document.getElementById('iot-hub-body');
    if (!body) return;
    Array.prototype.forEach.call(document.querySelectorAll('#iot-hub-dock [data-htab]'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-htab') === hubTab);
    });
    if (hubTab === 'vault') renderVaultTab(body);
    else if (hubTab === 'studios') renderStudiosTab(body);
    else if (hubTab === 'play') renderPlayTab(body);
    else renderSettingsTab(body);
  }

  function mountHubShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-hub-overlay')) return;
    var ov = document.createElement('div');
    ov.id = 'iot-hub-overlay';
    ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div class="iot-topbar-38">' +
        '<div style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;color:var(--iot-accent);">' +
          IOT.svg('nib', 16) + '<span>时光之墨</span><span style="font-size:10.5px;opacity:0.75;">v' + IOT.VERSION + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
          '<div id="iot-hub-theme-slot" style="width:128px;"></div>' +
          '<button type="button" class="iot-ic-btn" id="iot-hub-close">' + IOT.svg('close', 16) + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="iot-hub-body" style="flex:1;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch;"></div>' +
      '<div class="iot-dock-wrap"><div class="iot-dock-main" id="iot-hub-dock">' +
        '<button type="button" class="iot-dock-item is-on" data-htab="vault">' + IOT.svg('book', 16) + '<span>藏笺馆</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="studios">' + IOT.svg('layout', 16) + '<span>手账集</span></button>' +
        '<button type="button" class="iot-dock-item" id="iot-hub-go-rd" style="color:var(--iot-accent);font-weight:700;">' + IOT.svg('reader', 17) + '<span>沉浸阅读</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="play">' + IOT.svg('sparkle', 16) + '<span>玩伴厅</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="settings">' + IOT.svg('settings', 16) + '<span>设置</span></button>' +
      '</div></div>';

    root.appendChild(ov);

    ov.querySelector('#iot-hub-theme-slot').appendChild(IOT.data.createSearchDropdown(
      IOT.data.UI_THEMES.map(function (t) { return { value: t.id, label: t.name, short: t.name.split('·')[1].trim(), swatch: t.fg }; }),
      IOT.settings.theme, function (v) { IOT.data.applyTheme(v); if (hubTab === 'play') renderHubBody(); }, '主题'
    ));

    ov.querySelector('#iot-hub-close').onclick = function () { ov.classList.remove('is-open'); };
    ov.querySelector('#iot-hub-go-rd').onclick = function () { ov.classList.remove('is-open'); IOT.reader.openReader(); };
    ov.querySelector('#iot-hub-dock').addEventListener('click', function (e) {
      var b = e.target.closest('[data-htab]');
      if (b) { hubTab = b.getAttribute('data-htab'); renderHubBody(); }
    });

    ov.querySelector('#iot-hub-body').addEventListener('click', async function (e) {
      var vo = e.target.closest('[data-vc-open]');
      if (vo) { openClipViewer(vo.getAttribute('data-vc-open')); return; }
      var vr = e.target.closest('[data-vc-read]');
      if (vr) { ov.classList.remove('is-open'); IOT.reader.openReader(vr.getAttribute('data-vc-read')); return; }
      var vd = e.target.closest('[data-vc-del]');
      if (vd) {
        var id = vd.getAttribute('data-vc-del');
        await IOT.data.saveVaultAsync(IOT.data.getVault().filter(function (x) { return x.id !== id; }));
        renderHubBody(); return;
      }
      var so = e.target.closest('[data-st-open]');
      if (so) { ov.classList.remove('is-open'); IOT.canvas.openStudio(so.getAttribute('data-st-open')); return; }
      var sd = e.target.closest('[data-st-del]');
      if (sd) {
        var sid = sd.getAttribute('data-st-del');
        await IOT.data.saveStudiosAsync(IOT.data.getStudios().filter(function (x) { return x.id !== sid; }));
        renderHubBody(); return;
      }
      var pl = e.target.closest('[data-play]');
      if (pl) { openPlayInteractive(pl.getAttribute('data-play')); return; }
      var fm = e.target.closest('[data-free-m]');
      if (fm && IOT.brush) { IOT.brush.clearFloor(fm.getAttribute('data-free-m')); renderHubBody(); }
    });
  }

  function openHub(tab) {
    mountHubShell();
    if (tab) hubTab = tab;
    document.getElementById('iot-hub-overlay').classList.add('is-open');
    renderHubBody();
  }

  IOT.vault = {
    init: mountHubShell,
    openHub: openHub,
    refresh: renderHubBody,
    openFloorCutter: openFloorCutter
  };

})();
