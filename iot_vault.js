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

  function cleanAndSplitParas(rawStr, customTagsStr) {
    var s = IOT.data.cleanTextByStripTags(rawStr, customTagsStr);
    s = s.replace(/<details[\s\S]*?<\/details>/gi, '');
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
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.8);display:none;align-items:center;justify-content:center;padding:10px;pointer-events:auto;z-index:2000055;';
      document.getElementById('iot-root').appendChild(m);
    }
    return m;
  }

  function closeModalBox() {
    var m = document.getElementById('iot-hub-submodal');
    if (m) { m.style.display = 'none'; m.innerHTML = ''; }
  }

  function showImageModal(pngUrl, titleStr) {
    if (IOT.canvas && IOT.canvas.showExportPreviewModal) {
      IOT.canvas.showExportPreviewModal(pngUrl, titleStr);
    }
  }

  /* 1. 干净顺手的选段裁切器（默认全不选无删除线、支持原地新建合集、正文标签过滤、可选是否附带涂鸦） */
  function openFloorCutter(initMid, defaultAttachDoodle) {
    var ctx = IOT.getCtx();
    var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    if (!chat.length) { IOT.toast('当前未打开有效聊天会话'); return; }

    var curMid = initMid !== undefined ? Number(initMid) : (chat.length - 1);
    curMid = IOT.clamp(isNaN(curMid) ? chat.length - 1 : curMid, 0, chat.length - 1);
    var editRawMode = false;
    var extraStrip = (IOT.settings && IOT.settings.stripTags) || 'thinking, status';
    var attachDoodle = !!defaultAttachDoodle;
    var paras = [], picked = {}, selectedCol = IOT.data.getCollections()[0] || '默认合集';

    var mBox = ensureModalBox();
    mBox.style.display = 'flex';

    function loadFloorIntoState(midNum) {
      curMid = IOT.clamp(midNum, 0, chat.length - 1);
      var msg = chat[curMid] || {};
      paras = cleanAndSplitParas(msg.mes || msg.content || '', extraStrip);
      if (!paras.length) paras = ['（富文本或画布楼层）'];
      /* ★ 默认清爽未选态：点哪段选哪段，无刺眼删除线！（若从涂鸦栏整层定格进入则默认全选） */
      picked = {};
      if (defaultAttachDoodle) paras.forEach(function (_, i) { picked[i] = true; });
    }
    loadFloorIntoState(curMid);

    function renderCutter() {
      var keptParas = paras.filter(function (_, i) { return !!picked[i]; });
      var fData = IOT.brush ? IOT.brush.getFloorData(curMid) : null;
      var floorHasInk = !!(fData && ((fData.strokes && fData.strokes.length) || (fData.tapes && fData.tapes.length) || (fData.notes && fData.notes.length)));

      mBox.innerHTML =
        '<div style="width:100%;max-width:540px;max-height:91vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<div style="display:flex;align-items:center;gap:5px;">' +
              '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">楼层选段藏笺</span>' +
              '<input type="number" class="iot-input" id="iot-cut-mid" style="width:66px;height:25px;" min="0" max="' + (chat.length - 1) + '" value="' + curMid + '"/>' +
              '<button type="button" class="iot-btn" id="iot-cut-load" style="height:25px;padding:0 8px;">读楼</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:4px;">' +
              '<button type="button" class="iot-btn' + (!editRawMode ? ' is-primary' : '') + '" id="iot-cut-m-seg" style="height:25px;">点选段落</button>' +
              '<button type="button" class="iot-btn' + (editRawMode ? ' is-primary' : '') + '" id="iot-cut-m-txt" style="height:25px;">手改文字</button>' +
              '<button type="button" class="iot-ic-btn" id="iot-cut-x">' + IOT.svg('close', 15) + '</button>' +
            '</div>' +
          '</div>' +

          '<div style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
            '<div style="display:flex;gap:5px;align-items:center;">' +
              '<input type="text" class="iot-input" id="iot-cut-strip" style="flex:1;height:26px;font-size:11.5px;" value="' + IOT.esc(extraStrip) + '" placeholder="过滤正文标签 (如 thinking, status, summary)"/>' +
              '<button type="button" class="iot-btn" id="iot-cut-refilter" style="height:26px;font-size:11px;">过滤</button>' +
            '</div>' +

            (floorHasInk ? (
              '<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--iot-accent);padding:5px 9px;border-radius:6px;background:var(--iot-accent-soft);cursor:pointer;">' +
                '<input type="checkbox" id="iot-cut-inkchk" ' + (attachDoodle ? 'checked' : '') + '/>' +
                '<span>附带本楼原貌涂鸦定格（若只需纯文字选段请勿勾选）</span>' +
              '</label>'
            ) : '') +

            (!editRawMode ? (
              '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--iot-text-sub);">' +
                '<span>已点选 <b style="color:var(--iot-accent);">' + keptParas.length + '</b> / ' + paras.length + ' 段（轻点段落即可选中）</span>' +
                '<div style="display:flex;gap:5px;">' +
                  '<button type="button" class="iot-btn" id="iot-cut-all" style="height:23px;font-size:11px;">全选整层</button>' +
                  '<button type="button" class="iot-btn" id="iot-cut-clr" style="height:23px;font-size:11px;">清空重选</button>' +
                '</div>' +
              '</div>' +
              '<div id="iot-cut-plist" style="display:flex;flex-direction:column;gap:6px;max-height:33vh;overflow-y:auto;">' +
                paras.map(function (p, idx) {
                  var on = !!picked[idx];
                  return '<div data-pidx="' + idx + '" style="padding:8px 10px;border-radius:8px;cursor:pointer;font-size:12.5px;line-height:1.62;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1.5px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';">' +
                    '<span style="color:var(--iot-accent);font-weight:700;margin-right:6px;">' + (on ? '✓ ' : '') + '#' + (idx + 1) + '</span>' + IOT.esc(p) +
                  '</div>';
                }).join('') +
              '</div>'
            ) : (
              '<textarea id="iot-cut-ta" class="iot-input" style="height:185px;padding:8px;line-height:1.6;resize:vertical;">' + IOT.esc((keptParas.length ? keptParas : paras).join('\n\n')) + '</textarea>'
            )) +

            '<div style="display:flex;gap:6px;align-items:center;padding-top:4px;border-top:1px solid var(--iot-border);">' +
              '<input type="text" class="iot-input" id="iot-cut-title" style="flex:1;" placeholder="标题（留空取选中首句）"/>' +
              '<div id="iot-cut-col-slot" style="width:128px;"></div>' +
              '<button type="button" class="iot-btn" id="iot-cut-addcol" title="新建合集册">+新合集</button>' +
            '</div>' +
            '<input type="text" class="iot-input" id="iot-cut-note" placeholder="随记批注（选填）"/>' +
            '<input type="text" class="iot-input" id="iot-cut-tags" placeholder="标签（空格分隔，如：高光 夜雨）"/>' +
          '</div>' +

          '<div style="padding:8px 12px;background:var(--iot-panel);border-top:1px solid var(--iot-border);display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" class="iot-btn" id="iot-cut-cancel">取消</button>' +
            '<button type="button" class="iot-btn is-primary" id="iot-cut-save">保存所选段落</button>' +
          '</div>' +
        '</div>';

      mBox.querySelector('#iot-cut-col-slot').appendChild(IOT.data.createSearchDropdown(
        IOT.data.getCollections().map(function (c) { return { value: c, label: c, short: c }; }),
        selectedCol, function (v) { selectedCol = v; }, '合集册'
      ));

      mBox.querySelector('#iot-cut-addcol').onclick = async function () {
        var row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:5px;margin-top:4px;';
        row.innerHTML = '<input type="text" class="iot-input" style="flex:1;height:26px;" placeholder="输入新合集名称..."/><button type="button" class="iot-btn is-primary" style="height:26px;">确定</button>';
        mBox.querySelector('#iot-cut-col-slot').parentNode.after(row);
        row.querySelector('button').onclick = async function () {
          var nm = row.querySelector('input').value.trim();
          if (nm) {
            var cols = IOT.data.getCollections();
            if (cols.indexOf(nm) < 0) { cols.push(nm); await IOT.data.saveCollectionsAsync(cols); }
            selectedCol = nm;
            renderCutter();
          }
        };
      };

      var inkChk = mBox.querySelector('#iot-cut-inkchk');
      if (inkChk) inkChk.onchange = function () {
        attachDoodle = !!inkChk.checked;
        if (attachDoodle) { paras.forEach(function (_, i) { picked[i] = true; }); renderCutter(); }
      };

      mBox.querySelector('#iot-cut-refilter').onclick = function () {
        extraStrip = mBox.querySelector('#iot-cut-strip').value.trim();
        loadFloorIntoState(curMid);
        renderCutter();
      };

      mBox.querySelector('#iot-cut-x').onclick = closeModalBox;
      mBox.querySelector('#iot-cut-cancel').onclick = closeModalBox;
      mBox.querySelector('#iot-cut-load').onclick = function () { loadFloorIntoState(Number(mBox.querySelector('#iot-cut-mid').value)); renderCutter(); };
      mBox.querySelector('#iot-cut-m-seg').onclick = function () { editRawMode = false; renderCutter(); };
      mBox.querySelector('#iot-cut-m-txt').onclick = function () { editRawMode = true; renderCutter(); };

      var pList = mBox.querySelector('#iot-cut-plist');
      if (pList) {
        mBox.querySelector('#iot-cut-all').onclick = function () { paras.forEach(function (_, i) { picked[i] = true; }); renderCutter(); };
        mBox.querySelector('#iot-cut-clr').onclick = function () { picked = {}; renderCutter(); };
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
        var useDoodle = floorHasInk && attachDoodle;
        if (!finalTxt && !useDoodle) { IOT.toast('请先轻点勾选你要收藏的段落（或点全选整层）'); return; }

        var msg = chat[curMid] || {};
        var domText = document.querySelector('#chat .mes[mesid="' + curMid + '"] .mes_text');
        var frozenHtml = '', liveW = 360;
        if (useDoodle && domText) {
          liveW = Math.round(domText.getBoundingClientRect().width || domText.clientWidth || 360);
          var cl = domText.cloneNode(true);
          Array.prototype.forEach.call(cl.querySelectorAll('.iot-floor-canvas,.iot-washi-layer,.iot-fnote-layer'), function (n) { n.remove(); });
          frozenHtml = cl.innerHTML.slice(0, 95000);
        }

        var ttl = mBox.querySelector('#iot-cut-title').value.trim() || (finalTxt.split('\n')[0] || '手账定格').slice(0, 18);
        var note = mBox.querySelector('#iot-cut-note').value.trim();
        var tags = mBox.querySelector('#iot-cut-tags').value.split(/[,，\s#]+/).map(function (t) { return t.trim(); }).filter(Boolean);
        var spk = msg.name || (msg.is_user ? '我' : IOT.getCharName());

        var vault = IOT.data.getVault();
        vault.unshift({
          id: 'vc_' + Date.now(),
          type: useDoodle ? 'annotated-floor' : 'raw-floor',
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
          rawMes: useDoodle ? String(msg.mes || msg.content || '') : finalTxt,
          frozenHtml: useDoodle ? frozenHtml : '',
          baseWidth: (fData && fData.baseWidth) || liveW,
          strokes: useDoodle ? ((fData && fData.strokes) || []) : [],
          tapes: useDoodle ? ((fData && fData.tapes) || []) : [],
          notes: useDoodle ? ((fData && fData.notes) || []) : [],
          createdAt: Date.now()
        });
        await IOT.data.saveVaultAsync(vault);
        closeModalBox();
        renderHubBody();
        IOT.toast('已精准收录所选内容至《' + selectedCol + '》');
      };
    }
    renderCutter();
  }

  /* 2. 藏笺详情阅览室（严格尊重纯文字选段，仅在附带涂鸦定格时展示整层涂鸦） */
  function openClipViewer(clipId) {
    var vault = IOT.data.getVault();
    var item = vault.find(function (x) { return x.id === clipId; });
    if (!item) return;
    var hasDoodle = item.type === 'annotated-floor' && ((item.strokes && item.strokes.length) || (item.tapes && item.tapes.length) || (item.notes && item.notes.length));
    var editTab = false, confirmOw = false;

    var mBox = ensureModalBox();
    mBox.style.display = 'flex';

    function paintModal() {
      mBox.innerHTML =
        '<div style="width:100%;max-width:620px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#' + IOT.esc(item.mesId || '0') + ' · ' + IOT.esc(item.title) + '</span>' +
            '<div style="display:flex;gap:4px;">' +
              '<button type="button" class="iot-btn' + (!editTab ? ' is-primary' : '') + '" id="iot-cv-read" style="height:25px;">阅览</button>' +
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
            '<div id="iot-frozen-inner" style="position:relative;padding:12px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);">' +
              '<div id="iot-frozen-html" style="line-height:1.85;font-size:14.5px;white-space:' + (hasDoodle && item.frozenHtml ? 'normal' : 'pre-wrap') + ';"></div>' +
              '<canvas id="iot-frozen-cv" class="iot-floor-canvas"></canvas>' +
              '<div id="iot-frozen-wl" class="iot-washi-layer"></div>' +
            '</div>' +
          '</div>';

        var hBox = bEl.querySelector('#iot-frozen-html');
        if (hasDoodle && item.frozenHtml) hBox.innerHTML = item.frozenHtml;
        else hBox.textContent = item.text || '';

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
                d.setAttribute('data-wstyle', tp.style || 'dots');
                if (tp.color) d.style.setProperty('--iot-custom-washi', tp.color);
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
            '<textarea class="iot-input" id="iot-ed-raw" style="height:220px;padding:8px;line-height:1.6;">' + IOT.esc(item.text || item.rawMes || '') + '</textarea>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              '<button type="button" class="iot-btn is-primary" id="iot-ed-save">保存文本修改</button>' +
              (item.mesId !== '' ? '<button type="button" class="iot-btn" id="iot-ed-ow">' + IOT.svg('layers', 13) + '<span>覆盖回原 #' + IOT.esc(item.mesId) + ' 楼 (不留滑动页)</span></button>' : '') +
              '<button type="button" class="iot-btn" id="iot-ed-end">' + IOT.svg('send', 13) + '<span>作为新消息发至文末</span></button>' +
            '</div>' +
          '</div>';

        bEl.querySelector('#iot-ed-save').onclick = async function () {
          item.title = bEl.querySelector('#iot-ed-ttl').value.trim() || item.title;
          item.note = bEl.querySelector('#iot-ed-note').value.trim();
          item.text = bEl.querySelector('#iot-ed-raw').value;
          item.rawMes = item.text;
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
        IOT.canvas.openStudio({ title: item.title, subtitle: (item.charName || '藏笺') + (item.mesId ? (' · #' + item.mesId + '楼') : ''), bodyText: item.text || '' });
      };
    }
    paintModal();
  }

  /* 3. 总馆中间「＋ 快捷模式选择弹窗」（防误触） */
  function openQuickModeLauncher() {
    var m = ensureModalBox(); m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:400px;background:var(--iot-bg);border:1.5px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--iot-shadow);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">选择你要开启的模式</span><button type="button" class="iot-ic-btn" id="iot-qm-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button type="button" class="iot-game-card" data-qgo="floor" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('pen', 24) + '</div><div style="font-size:13.5px;font-weight:700;">楼层涂鸦</div><div style="font-size:11px;color:var(--iot-text-sub);">原楼层写字/遮罩</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="cut" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('bookmark', 24) + '</div><div style="font-size:13.5px;font-weight:700;">选楼收藏</div><div style="font-size:11px;color:var(--iot-text-sub);">按段点选裁切</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="reader" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('reader', 24) + '</div><div style="font-size:13.5px;font-weight:700;">沉浸阅读</div><div style="font-size:11px;color:var(--iot-text-sub);">跨卡看文/听书搜歌</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="studio" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('layout', 24) + '</div><div style="font-size:13.5px;font-weight:700;">手账创作</div><div style="font-size:11px;color:var(--iot-text-sub);">高定书页拼贴导图</div></button>' +
        '</div>' +
      '</div>';
    m.querySelector('#iot-qm-x').onclick = closeModalBox;
    m.onclick = function (e) {
      var b = e.target.closest('[data-qgo]');
      if (!b) return;
      var act = b.getAttribute('data-qgo');
      closeModalBox();
      if (act === 'cut') { openFloorCutter(undefined, false); return; }
      document.getElementById('iot-hub-overlay').classList.remove('is-open');
      if (act === 'floor' && IOT.brush) IOT.brush.enterFloorMode();
      else if (act === 'reader' && IOT.reader) IOT.reader.openReader();
      else if (act === 'studio' && IOT.canvas) IOT.canvas.openStudio(null);
    };
  }

  /* 4. 四大主标签页渲染（藏笺馆 / 手账集 / 1:1 右图磨砂大卡玩伴厅 / 心语回响同款完整设置中心） */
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
        '<input type="text" class="iot-input" id="iot-v-kw" style="flex:1;min-width:130px;" placeholder="🔍 搜标题、随记、台词或标签..." value="' + IOT.esc(searchKw) + '"/>' +
        '<div id="iot-v-char-dd" style="width:116px;"></div>' +
        '<div id="iot-v-col-dd" style="width:116px;"></div>' +
        '<button type="button" class="iot-btn is-primary" id="iot-v-cut">' + IOT.svg('plus', 13) + '<span>选楼收藏</span></button>' +
      '</div>' +
      (!list.length ? (
        '<div style="text-align:center;padding:48px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:12px;">' +
          '<div style="color:var(--iot-accent);margin-bottom:6px;">' + IOT.svg('book', 24) + '</div>' +
          '<div style="font-size:13px;">暂无藏笺片段，点右上角「+选楼收藏」或在聊天划词即可收录</div>' +
        '</div>'
      ) : (
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;">' +
          list.map(function (it) {
            var hasInk = it.type === 'annotated-floor' && ((it.strokes && it.strokes.length) || (it.tapes && it.tapes.length));
            return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:7px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
                '<div style="display:flex;align-items:center;gap:6px;min-width:0;">' +
                  (it.mesId !== '' ? '<span style="font-size:11px;padding:1px 6px;border-radius:4px;background:var(--iot-accent-soft);color:var(--iot-accent);font-weight:600;">#' + IOT.esc(it.mesId) + '</span>' : '') +
                  '<span style="font-size:13.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(it.title) + '</span>' +
                '</div>' +
                '<div style="display:flex;gap:2px;">' +
                  '<button type="button" class="iot-ic-btn" data-vc-open="' + IOT.esc(it.id) + '" title="查看/编辑">' + IOT.svg('edit', 13) + '</button>' +
                  (it.mesId !== '' ? '<button type="button" class="iot-ic-btn" data-vc-read="' + IOT.esc(it.mesId) + '" title="跳至阅读器">' + IOT.svg('upRight', 14) + '</button>' : '') +
                  '<button type="button" class="iot-ic-btn" data-vc-del="' + IOT.esc(it.id) + '" title="删除">' + IOT.svg('trash', 13) + '</button>' +
                '</div>' +
              '</div>' +
              (it.note ? '<div style="padding-left:8px;border-left:2px solid var(--iot-accent);font-size:11.5px;color:var(--iot-text-sub);">' + IOT.esc(it.note) + '</div>' : '') +
              '<div data-vc-open="' + IOT.esc(it.id) + '" style="font-size:12.5px;line-height:1.65;color:var(--iot-text);max-height:96px;overflow:hidden;cursor:pointer;white-space:pre-wrap;">' + IOT.esc((it.text || '').slice(0, 180)) + '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);font-size:11px;color:var(--iot-text-sub);">' +
                '<div style="display:flex;gap:4px;flex-wrap:wrap;">' +
                  '<span style="color:var(--iot-accent);">' + IOT.esc(it.charName || '手札') + '</span>' +
                  '<span>· ' + IOT.esc(it.collection || '默认合集') + '</span>' +
                  (hasInk ? '<span style="color:var(--iot-accent);">· 手绘定格</span>' : '') +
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
    body.querySelector('#iot-v-cut').onclick = function () { openFloorCutter(undefined, false); };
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
            return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;">' +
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

  /* 玩伴大厅：1:1 右图磨砂圆角大卡片 + 居中 98px 原画像素图标 */
  async function renderPlayTab(body) {
    var games = [
      { id: 'pictionary', name: '你画我猜', sub: '灵魂画手大对决', fb: 'pen' },
      { id: 'cojournal',  name: '共写手账', sub: '今日份心动交换', fb: 'book' },
      { id: 'secret',     name: 'TA的手账', sub: '偷偷翻看TA的秘密', fb: 'lock' },
      { id: 'bubble',     name: '陪聊气泡', sub: '作画时的专属挂件', fb: 'chat' },
      { id: 'moment',     name: '有趣瞬间', sub: '分享有趣瞬间', fb: 'sparkle' },
      { id: 'fortune',    name: '幸运占卜', sub: '测测今日运势', fb: 'sparkle' }
    ];
    var hasOriginals = !!(IOT.iconAssets && IOT.iconAssets.pictionary);
    var accentHex = getCurrentThemeAccent();

    body.innerHTML =
      (!hasOriginals ? '<div style="max-width:520px;margin:0 auto 10px;font-size:11.5px;color:var(--iot-text-sub);padding:7px 10px;border-radius:10px;background:var(--iot-card);border:1px dashed var(--iot-border-strong);">前往「设置」最下方选一次 6 宫格原图即可生成无白边 <code>iot_icons.js</code> 并随主题自动换色</div>' : '') +
      '<div class="iot-game-grid">' +
        games.map(function (g) {
          return '<div class="iot-game-card" data-play="' + g.id + '">' +
            '<div class="iot-game-icon-slot" data-gicon="' + g.id + '" style="color:var(--iot-accent);">' + IOT.svg(g.fb, 36) + '</div>' +
            '<div class="iot-game-title">' + g.name + '</div>' +
            '<div class="iot-game-sub">' + g.sub + '</div>' +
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
          if (slot && tinted) slot.innerHTML = '<img src="' + tinted + '" alt="' + g.name + '"/>';
        } catch (_) {}
      });
    }
  }

  /* 世界书条目搜索勾选弹窗（复刻《心语回响》图四右） */
  async function openWorldBookSelectorModal() {
    var m = ensureModalBox(); m.style.display = 'flex';
    m.innerHTML = '<div style="padding:18px;background:var(--iot-panel);border-radius:12px;">正在扫描角色书与当前世界书条目...</div>';
    var allEntries = await IOT.data.fetchAllWorldBookEntries();
    var pickedMap = {};
    (IOT.settings.selectedWorldEntries || []).forEach(function (e) { pickedMap[e.uid] = e; });

    function paintWb(kw) {
      var q = String(kw || '').toLowerCase();
      var list = allEntries.filter(function (e) { return !q || (e.title + ' ' + e.content).toLowerCase().indexOf(q) >= 0; });
      var cnt = Object.keys(pickedMap).length;
      m.innerHTML =
        '<div style="width:100%;max-width:500px;max-height:88vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">勾选世界书补充人设/设定</span>' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-btn" id="iot-wb-clr" style="height:24px;">清空</button>' +
              '<button type="button" class="iot-btn is-primary" id="iot-wb-ok" style="height:24px;">✓ 保存 (' + cnt + ')</button>' +
              '<button type="button" class="iot-ic-btn" id="iot-wb-x">' + IOT.svg('close', 14) + '</button>' +
            '</div>' +
          '</div>' +
          '<div style="padding:10px;display:flex;flex-direction:column;gap:8px;flex:1;overflow-y:auto;">' +
            '<input type="text" class="iot-input" id="iot-wb-q" placeholder="🔍 过滤条目名称或正文关键词..." value="' + IOT.esc(kw || '') + '"/>' +
            (!list.length ? '<div style="text-align:center;padding:24px;color:var(--iot-text-sub);font-size:12px;">未读取到世界书条目</div>' :
              list.map(function (e) {
                var on = !!pickedMap[e.uid];
                return '<div data-wb-uid="' + IOT.esc(e.uid) + '" style="padding:9px 11px;border-radius:9px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';cursor:pointer;">' +
                  '<div style="font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;"><span>' + (on ? '✓ ' : '□ ') + IOT.esc(e.title) + '</span><span style="font-size:10.5px;color:var(--iot-text-sub);">' + IOT.esc(e.book) + '</span></div>' +
                  '<div style="font-size:11.5px;color:var(--iot-text-sub);margin-top:3px;">' + IOT.esc(e.content.slice(0, 86)) + '...</div></div>';
              }).join('')) +
          '</div>' +
        '</div>';

      m.querySelector('#iot-wb-x').onclick = closeModalBox;
      m.querySelector('#iot-wb-clr').onclick = function () { pickedMap = {}; paintWb(kw); };
      m.querySelector('#iot-wb-ok').onclick = function () {
        IOT.settings.selectedWorldEntries = Object.values(pickedMap);
        IOT.data.saveSettings();
        closeModalBox();
        renderHubBody();
      };
      var qInp = m.querySelector('#iot-wb-q');
      qInp.oninput = function () { paintWb(qInp.value); var ag = m.querySelector('#iot-wb-q'); if (ag) { ag.focus(); ag.setSelectionRange(ag.value.length, ag.value.length); } };
      m.onclick = function (ev) {
        var row = ev.target.closest('[data-wb-uid]');
        if (!row) return;
        var uid = row.getAttribute('data-wb-uid');
        if (pickedMap[uid]) delete pickedMap[uid];
        else { var found = allEntries.find(function (x) { return x.uid === uid; }); if (found) pickedMap[uid] = found; }
        paintWb(qInp.value);
      };
    }
    paintWb('');
  }

  /* 设置页：复刻《心语回响》图三图四 API 预设、拉取模型、头尾双破限、记忆与世界书读取、剥离标签、画笔栏左/右/底停靠 */
  function renderSettingsTab(body) {
    var st = IOT.settings, he = IOT.data.readHeartEchoMemoryBridge();
    var used = IOT.brush ? IOT.brush.getUsedFloors() : [];
    var wbCount = (st.selectedWorldEntries || []).length;
    var presets = Array.isArray(st.apiPresets) ? st.apiPresets : [];

    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:11px;max-width:560px;margin:0 auto 18px;">' +

        /* 卡片 1：独立 API 配置预设 + 拉取模型 + 流式保活 */
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">独立 API 配置预设（建议 Base URL 以 /v1 结尾）</div>' +
          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">' +
            '<div id="iot-s-preset-dd" style="flex:1;min-width:120px;"></div>' +
            '<button type="button" class="iot-btn is-primary" id="iot-s-psave">存预设</button>' +
            '<button type="button" class="iot-btn" id="iot-s-pnew">新建</button>' +
            '<button type="button" class="iot-ic-btn" id="iot-s-pdel" style="color:#e27878;">' + IOT.svg('trash', 14) + '</button>' +
          '</div>' +
          '<input type="text" class="iot-input" id="iot-s-url" placeholder="API Base URL (如 https://api.xxx.com/v1)" value="' + IOT.esc(st.apiUrl || '') + '"/>' +
          '<input type="password" class="iot-input" id="iot-s-key" placeholder="API Key" value="' + IOT.esc(st.apiKey || '') + '"/>' +
          '<div style="display:flex;gap:6px;align-items:center;">' +
            '<input type="text" class="iot-input" id="iot-s-mod" style="flex:1;" placeholder="模型名称" value="' + IOT.esc(st.apiModel || '') + '"/>' +
            '<div id="iot-s-mod-dd" style="display:none;width:130px;"></div>' +
            '<button type="button" class="iot-btn" id="iot-s-fetchm">拉取模型</button>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
            '<label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-s-stream" ' + (st.apiStream ? 'checked' : '') + '/>流式保活</label>' +
            '<div style="display:flex;align-items:center;gap:5px;"><span>超时(s):</span><input type="number" class="iot-input" id="iot-s-to" style="width:68px;height:26px;" value="' + (st.apiTimeout || 120) + '"/></div>' +
          '</div>' +
        '</div>' +

        /* 卡片 2：头尾双破限与防拒答护甲 */
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">头尾双破限与防拒答护甲</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
            '<label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-jb-hon" ' + (st.jbHeadOn ? 'checked' : '') + '/>① 头部前置破限词</label>' +
            '<button type="button" class="iot-btn" id="iot-jb-abs-h" style="height:24px;font-size:11px;">吸取酒馆头部</button>' +
          '</div>' +
          '<textarea class="iot-input" id="iot-jb-h" style="height:56px;padding:6px;font-size:11.5px;">' + IOT.esc(st.jbHead || '') + '</textarea>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">' +
            '<label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-jb-ton" ' + (st.jbTailOn ? 'checked' : '') + '/>② 尾部后置破限词</label>' +
            '<button type="button" class="iot-btn" id="iot-jb-abs-t" style="height:24px;font-size:11px;">吸取酒馆尾部</button>' +
          '</div>' +
          '<textarea class="iot-input" id="iot-jb-t" style="height:52px;padding:6px;font-size:11.5px;">' + IOT.esc(st.jbTail || '') + '</textarea>' +
          '<label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;"><input type="checkbox" id="iot-pf-on" ' + (st.prefillOn ? 'checked' : '') + '/>③ 启用 Assistant 开头预填充</label>' +
          '<input type="text" class="iot-input" id="iot-pf-txt" placeholder="预填充开头 (可选)" value="' + IOT.esc(st.prefillText || '') + '"/>' +
        '</div>' +

        /* 卡片 3：心语回响总结记忆挖取 + 人设面具 + 世界书勾选 + 近N楼 + 标签剥离 */
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">角色人设 ·《心语回响》记忆挖取 · 世界书与标签净化</div>' +
          '<label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;cursor:pointer;">' +
            '<span>优先自动挖取《心语回响》已总结记忆 (' + (he.available ? '已连通' : '未开启') + ')</span>' +
            '<input type="checkbox" id="iot-c-he" ' + (st.useHeMemory !== false ? 'checked' : '') + '/>' +
          '</label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
            '<label class="iot-btn" style="cursor:pointer;"><input type="checkbox" id="iot-c-char" ' + (st.useCharBio !== false ? 'checked' : '') + '/><span>带入角色人设</span></label>' +
            '<label class="iot-btn" style="cursor:pointer;"><input type="checkbox" id="iot-c-user" ' + (st.useUserBio !== false ? 'checked' : '') + '/><span>带入User面具</span></label>' +
            '<button type="button" class="iot-btn is-primary" id="iot-c-wb">选世界书 (' + wbCount + ')</button>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:12px;">' +
            '<span>读取最近正文楼层：</span>' +
            '<input type="range" class="iot-slim-range" id="iot-c-fl" style="flex:1;" min="0" max="30" value="' + (st.recentFloors === undefined ? 8 : st.recentFloors) + '"/>' +
            '<span id="iot-c-flv" style="width:36px;">' + (st.recentFloors === undefined ? 8 : st.recentFloors) + '楼</span>' +
          '</div>' +
          '<div style="font-size:11.5px;color:var(--iot-text-sub);">阅读与收藏自动剥离以下正文标签（逗号分隔）：</div>' +
          '<input type="text" class="iot-input" id="iot-c-strip" value="' + IOT.esc(st.stripTags || '') + '" placeholder="thinking, thought, reasoning, status, summary"/>' +
        '</div>' +

        /* 卡片 4：楼层画笔栏停靠位置 + 字库扩展 + 备份搬家 + 原画打包器 */
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">界面偏好 · 字库扩展 · 备份与作者图标打包</div>' +
          '<div style="display:flex;align-items:center;gap:6px;font-size:12px;">' +
            '<span>楼层画笔栏停靠：</span>' +
            [['left', '左侧'], ['right', '右侧'], ['bottom', '底部']].map(function (pos) {
              return '<button type="button" class="iot-btn' + ((st.floorBarPos || 'left') === pos[0] ? ' is-primary' : '') + '" data-bpos="' + pos[0] + '" style="height:24px;">' + pos[1] + '</button>';
            }).join('') +
          '</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            '<input type="text" class="iot-input" id="iot-s-fn" style="width:105px;" placeholder="新字体简称"/>' +
            '<input type="text" class="iot-input" id="iot-s-fu" style="flex:1;min-width:130px;" placeholder="ZeoSeven编号(如175)或直链"/>' +
            '<button type="button" class="iot-btn" id="iot-s-fadd">+添字库</button>' +
          '</div>' +
          (used.length ? ('<div style="display:flex;gap:5px;flex-wrap:wrap;">' + used.map(function (m) { return '<button type="button" class="iot-btn" data-free-m="' + IOT.esc(m) + '">释放 #' + IOT.esc(m) + ' 楼画布 ✕</button>'; }).join('') + '</div>') : '') +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="iot-btn" id="iot-s-exp">导出全馆备份</button>' +
            '<button type="button" class="iot-btn" id="iot-s-imp">导入旧收藏搬家</button>' +
            '<button type="button" class="iot-btn" id="iot-s-rfab">重置悬浮球</button>' +
            '<button type="button" class="iot-btn" id="iot-s-slice">重切6宫格原画图标</button>' +
          '</div>' +
        '</div>' +

        '<button type="button" class="iot-btn is-primary" id="iot-s-saveall" style="height:36px;font-size:13.5px;">✓ 保存全部设置改动</button>' +
        '<input type="file" id="iot-s-imp-file" accept=".json" style="display:none;"/>' +
        '<input type="file" id="iot-s-slice-file" accept="image/*" style="display:none;"/>' +
      '</div>';

    var pOpts = [{ value: st.activePresetName || '默认配置', label: st.activePresetName || '默认配置' }]
      .concat(presets.filter(function (p) { return p.name !== st.activePresetName; }).map(function (p) { return { value: p.name, label: p.name }; }));
    body.querySelector('#iot-s-preset-dd').appendChild(IOT.data.createSearchDropdown(pOpts, st.activePresetName || '默认配置', function (v) {
      var found = presets.find(function (p) { return p.name === v; });
      if (found) {
        st.activePresetName = found.name; st.apiUrl = found.url; st.apiKey = found.key; st.apiModel = found.model;
        IOT.data.saveSettings(); renderSettingsTab(body); IOT.toast('已切换预设：' + found.name);
      }
    }, 'API预设'));

    function syncInputsToSettings() {
      st.apiUrl = body.querySelector('#iot-s-url').value.trim();
      st.apiKey = body.querySelector('#iot-s-key').value.trim();
      st.apiModel = body.querySelector('#iot-s-mod').value.trim();
      st.apiStream = !!body.querySelector('#iot-s-stream').checked;
      st.apiTimeout = Number(body.querySelector('#iot-s-to').value) || 120;
      st.jbHeadOn = !!body.querySelector('#iot-jb-hon').checked;
      st.jbHead = body.querySelector('#iot-jb-h').value;
      st.jbTailOn = !!body.querySelector('#iot-jb-ton').checked;
      st.jbTail = body.querySelector('#iot-jb-t').value;
      st.prefillOn = !!body.querySelector('#iot-pf-on').checked;
      st.prefillText = body.querySelector('#iot-pf-txt').value;
      st.useHeMemory = !!body.querySelector('#iot-c-he').checked;
      st.useCharBio = !!body.querySelector('#iot-c-char').checked;
      st.useUserBio = !!body.querySelector('#iot-c-user').checked;
      st.recentFloors = Number(body.querySelector('#iot-c-fl').value);
      st.stripTags = body.querySelector('#iot-c-strip').value.trim();
      IOT.data.saveSettings();
    }

    body.querySelector('#iot-s-psave').onclick = function () {
      syncInputsToSettings();
      var nm = st.activePresetName || '默认配置';
      var idx = presets.findIndex(function (p) { return p.name === nm; });
      var obj = { name: nm, url: st.apiUrl, key: st.apiKey, model: st.apiModel };
      if (idx >= 0) presets[idx] = obj; else presets.push(obj);
      st.apiPresets = presets; IOT.data.saveSettings();
      IOT.toast('已保存至预设《' + nm + '》');
    };
    body.querySelector('#iot-s-pnew').onclick = function () {
      syncInputsToSettings();
      var nm = '预设 ' + (presets.length + 1);
      presets.push({ name: nm, url: st.apiUrl, key: st.apiKey, model: st.apiModel });
      st.activePresetName = nm; st.apiPresets = presets; IOT.data.saveSettings();
      renderSettingsTab(body); IOT.toast('已新建 ' + nm);
    };
    body.querySelector('#iot-s-pdel').onclick = function () {
      st.apiPresets = presets.filter(function (p) { return p.name !== st.activePresetName; });
      st.activePresetName = (st.apiPresets[0] && st.apiPresets[0].name) || '默认配置';
      IOT.data.saveSettings(); renderSettingsTab(body);
    };

    body.querySelector('#iot-s-fetchm').onclick = async function () {
      var u = body.querySelector('#iot-s-url').value.trim(), k = body.querySelector('#iot-s-key').value.trim();
      IOT.toast('正在拉取可用模型列表...');
      var models = await IOT.data.fetchModelList(u, k);
      if (!models.length) { IOT.toast('未拉取到模型，请检查 URL 与 Key'); return; }
      var slot = body.querySelector('#iot-s-mod-dd');
      slot.style.display = 'block'; slot.innerHTML = '';
      slot.appendChild(IOT.data.createSearchDropdown(
        models.map(function (m) { return { value: m, label: m, short: m.slice(0, 14) }; }),
        models[0], function (v) { body.querySelector('#iot-s-mod').value = v; syncInputsToSettings(); }, '选择模型'
      ));
      body.querySelector('#iot-s-mod').value = models[0];
      IOT.toast('成功拉取 ' + models.length + ' 个模型！');
    };

    body.querySelector('#iot-jb-abs-h').onclick = function () {
      var res = IOT.data.absorbStPresetPrompts();
      if (res.head) { body.querySelector('#iot-jb-h').value = res.head; IOT.toast('已吸取酒馆当前预设头部提示词'); }
      else IOT.toast('未检测到酒馆预设头部条目');
    };
    body.querySelector('#iot-jb-abs-t').onclick = function () {
      var res = IOT.data.absorbStPresetPrompts();
      if (res.tail) { body.querySelector('#iot-jb-t').value = res.tail; IOT.toast('已吸取酒馆当前预设尾部提示词'); }
      else IOT.toast('未检测到酒馆预设尾部条目');
    };

    body.querySelector('#iot-c-wb').onclick = function () { syncInputsToSettings(); openWorldBookSelectorModal(); };
    body.querySelector('#iot-c-fl').oninput = function (e) { body.querySelector('#iot-c-flv').textContent = e.target.value + '楼'; };

    body.querySelector('#iot-s-fadd').onclick = async function () {
      var nm = body.querySelector('#iot-s-fn').value.trim(), u = body.querySelector('#iot-s-fu').value.trim();
      var added = await IOT.data.addUserFont(nm, u);
      IOT.toast(added ? ('字库《' + nm + '》已启用') : '请填写简称与有效编号/链接');
    };
    body.querySelector('#iot-s-saveall').onclick = function () { syncInputsToSettings(); IOT.toast('全部设置已保存生效！'); };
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
      IOT.toast('正在净边抠底并打包 6 枚原画图标...');
      await IOT.data.sliceSixGridSpriteSheetToIconsJs(f);
      IOT.toast('新版净边 iot_icons.js 已生成！');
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
          '<div id="iot-hub-theme-slot" style="width:126px;"></div>' +
          '<button type="button" class="iot-ic-btn" id="iot-hub-close">' + IOT.svg('close', 16) + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="iot-hub-body" style="flex:1;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch;"></div>' +
      '<div class="iot-dock-wrap"><div class="iot-dock-main" id="iot-hub-dock">' +
        '<button type="button" class="iot-dock-item is-on" data-htab="vault">' + IOT.svg('book', 16) + '<span>藏笺馆</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="studios">' + IOT.svg('layout', 16) + '<span>手账集</span></button>' +
        '<button type="button" class="iot-dock-item" id="iot-hub-go-modes" style="color:var(--iot-accent);font-weight:700;">' +
          '<span style="width:30px;height:30px;border-radius:50%;background:var(--iot-accent);color:var(--iot-accent-text);display:flex;align-items:center;justify-content:center;">' + IOT.svg('plus', 17) + '</span>' +
        '</button>' +
        '<button type="button" class="iot-dock-item" data-htab="play">' + IOT.svg('sparkle', 16) + '<span>玩伴厅</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="settings">' + IOT.svg('settings', 16) + '<span>设置</span></button>' +
      '</div></div>';

    root.appendChild(ov);

    ov.querySelector('#iot-hub-theme-slot').appendChild(IOT.data.createSearchDropdown(
      IOT.data.UI_THEMES.map(function (t) { return { value: t.id, label: t.name, short: t.name.split('·')[1].trim(), swatch: t.fg }; }),
      IOT.settings.theme, function (v) { IOT.data.applyTheme(v); if (hubTab === 'play') renderHubBody(); }, '主题'
    ));

    ov.querySelector('#iot-hub-close').onclick = function () { ov.classList.remove('is-open'); };
    ov.querySelector('#iot-hub-go-modes').onclick = openQuickModeLauncher;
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
      if (pl && IOT.games) { IOT.games.openGame(pl.getAttribute('data-play')); return; }
      var bp = e.target.closest('[data-bpos]');
      if (bp) {
        IOT.settings.floorBarPos = bp.getAttribute('data-bpos');
        IOT.data.saveSettings();
        if (IOT.brush && IOT.brush.applyFloorBarPos) IOT.brush.applyFloorBarPos(IOT.settings.floorBarPos);
        renderHubBody();
        IOT.toast('楼层画笔栏已设为：' + bp.textContent + '停靠');
        return;
      }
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
    openFloorCutter: openFloorCutter,
    showImageModal: showImageModal
  };

})();
