(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var hubTab = 'vault'; // vault | studios | play | settings
  var filterChar = 'all', filterCol = 'all', searchKw = '';

  function fmtDate(ts) {
    var d = new Date(ts || Date.now()), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* 使用 anyColorToHex 解析浏览器计算出的 rgb(...)，解决跟随酒馆蓝色主题图标退回粉色的问题 */
  function getCurrentThemeAccent() {
    try {
      var root = document.getElementById('iot-root');
      if (root) {
        var probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;color:var(--iot-accent);pointer-events:none;opacity:0;';
        root.appendChild(probe);
        var computed = window.getComputedStyle(probe).color;
        probe.remove();
        if (computed) return IOT.data.anyColorToHex(computed, '#d9b382');
      }
    } catch (_) {}
    return '#d9b382';
  }

  function renderCheckBoxSvg(checked) {
    return checked
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="var(--iot-accent)" stroke="var(--iot-accent-text)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:3px;"><rect x="3" y="3" width="18" height="18" rx="4" stroke="var(--iot-accent)"/><polyline points="8 12.5 11 15.5 16.5 9.5"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--iot-text-sub)" stroke-width="1.8" style="flex-shrink:0;margin-top:3px;opacity:0.7;"><rect x="3" y="3" width="18" height="18" rx="4"/></svg>';
  }

  function splitParasWithTagFilter(rawStr, activeTagsArr, stripDetails) {
    var s = (activeTagsArr && activeTagsArr.length) ? IOT.data.cleanTextByStripTags(rawStr, activeTagsArr.join(',')) : String(rawStr || '');
    if (stripDetails) s = s.replace(/<details[\s\S]*?<\/details>/gi, '');
    s = s.replace(/```html[\s\S]*?```/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
    return s.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
  }

  function mountFrozenDoodleFloor(outerEl, innerEl, savedBaseWidth) {
    if (!outerEl || !innerEl || !savedBaseWidth) return;
    var apply = function () {
      var curW = outerEl.clientWidth || savedBaseWidth, ratio = curW / savedBaseWidth;
      innerEl.style.width = savedBaseWidth + 'px';
      innerEl.style.transformOrigin = 'top left';
      innerEl.style.transform = 'scale(' + ratio.toFixed(4) + ')';
      outerEl.style.height = Math.ceil(innerEl.scrollHeight * ratio + 8) + 'px';
    };
    apply();
    if (typeof ResizeObserver === 'function') (new ResizeObserver(apply)).observe(outerEl);
  }

  function ensureModalBox() {
    var m = document.getElementById('iot-hub-submodal');
    if (!m) {
      m = document.createElement('div'); m.id = 'iot-hub-submodal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);display:none;align-items:center;justify-content:center;padding:10px;pointer-events:auto;z-index:2147483055;';
      document.getElementById('iot-root').appendChild(m);
    }
    return m;
  }
  function closeModalBox() { var m = document.getElementById('iot-hub-submodal'); if (m) { m.style.display = 'none'; m.innerHTML = ''; } }
  function showImageModal(pngUrl, titleStr) { if (IOT.canvas && IOT.canvas.showExportPreviewModal) IOT.canvas.showExportPreviewModal(pngUrl, titleStr); }

  function captureFullUnstrippedHtml(msg, mid, stripForCard) {
    var raw = String((msg && (msg.mes || msg.content)) || '');
    var domMes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    var domText = domMes && domMes.querySelector('.mes_text');
    if (domText && !stripForCard) {
      var liveW = Math.round(domText.getBoundingClientRect().width || domText.clientWidth || 360);
      var cl = domText.cloneNode(true);
      Array.prototype.forEach.call(cl.querySelectorAll('.iot-floor-canvas,.iot-washi-layer,.iot-fnote-layer'), function (n) { n.remove(); });
      var lfs = domText.querySelectorAll('iframe'), cfs = cl.querySelectorAll('iframe');
      for (var i = 0; i < Math.min(lfs.length, cfs.length); i++) {
        var lh = Math.max(150, Math.round(lfs[i].getBoundingClientRect().height || 240));
        cfs[i].style.width = '100%'; cfs[i].style.minHeight = lh + 'px'; cfs[i].style.border = '0';
        try {
          var doc = lfs[i].contentDocument;
          if (doc && doc.documentElement && doc.body && doc.body.innerHTML.trim()) { cfs[i].removeAttribute('src'); cfs[i].setAttribute('srcdoc', doc.documentElement.outerHTML); }
        } catch (_) {}
      }
      /* 若原楼存在独立 .mes_reasoning 思维链块，一并拼在顶部折叠框里完整带走 */
      var cotPre = '';
      var cotMatch = raw.match(/<(think|thinking|reasoning|thought)\b[^>]*>([\s\S]*?)<\/\1>/i);
      var extraCot = (msg && msg.extra && msg.extra.reasoning) ? String(msg.extra.reasoning) : (cotMatch ? cotMatch[2] : '');
      if (extraCot && cl.innerHTML.indexOf(extraCot.slice(0, 20)) < 0) {
        cotPre = '<details style="margin-bottom:10px;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,0.25);border:1px dashed var(--iot-border);font-size:12px;"><summary style="cursor:pointer;color:var(--iot-accent);">展开思维链 (随整楼完整保存)</summary><div style="white-space:pre-wrap;margin-top:6px;opacity:0.85;">' + IOT.esc(extraCot.trim()) + '</div></details>';
      }
      return { html: (cotPre + cl.innerHTML).slice(0, 130000), width: liveW };
    }
    var src = stripForCard ? IOT.data.cleanTextByStripTags(raw) : raw;
    var fmt = src;
    if (typeof window.messageFormatting === 'function') {
      try { fmt = window.messageFormatting(src, msg.name, false, !!msg.is_user, Number(mid)); } catch (_) {}
    }
    return { html: fmt.slice(0, 130000), width: 360 };
  }

  /* 1. 前置打勾清单式选楼与选段器（整楼收藏支持“一字不去掉”完整带走思维链/状态栏/尾部功能） */
  function openFloorCutter(initMid, defaultAttachDoodle) {
    var ctx = IOT.getCtx(), chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    if (!chat.length) { IOT.toast('当前未打开有效聊天会话'); return; }

    var step = initMid !== undefined ? 2 : 1;
    var selectedMids = {};
    if (initMid !== undefined) selectedMids[IOT.clamp(Number(initMid) || 0, 0, chat.length - 1)] = true;
    else selectedMids[chat.length - 1] = true;

    var saveMode = defaultAttachDoodle ? 'full' : 'excerpt';
    var fullStripTags = false; // 默认 false：一字不去掉，完整保留思维链、状态栏与尾部功能！
    var attachDoodle = defaultAttachDoodle !== false;
    var editTextMode = false;
    var baseTags = String((IOT.settings && IOT.settings.stripTags) || 'thinking, thought, reasoning, status').split(/[,，\s]+/).filter(Boolean);
    var activeTagMap = {}; baseTags.forEach(function (t) { activeTagMap[t] = true; });
    var stripDetailsFold = false;
    var paras = [], pickedParas = {}, selectedCol = IOT.data.getCollections()[0] || '默认合集';

    var mBox = ensureModalBox(); mBox.style.display = 'flex';

    function getPrimaryMid() {
      var keys = Object.keys(selectedMids).filter(function (k) { return selectedMids[k]; }).map(Number).sort(function (a, b) { return a - b; });
      return keys.length ? keys[0] : (chat.length - 1);
    }

    function rebuildExcerptParas() {
      var mid = getPrimaryMid(), msg = chat[mid] || {};
      var tagsOn = Object.keys(activeTagMap).filter(function (k) { return activeTagMap[k]; });
      paras = splitParasWithTagFilter(msg.mes || msg.content || '', tagsOn, stripDetailsFold);
      if (!paras.length) paras = ['（本楼为富文本卡片，建议切至左侧「整楼完整带走」）'];
      pickedParas = {};
    }
    if (step === 2) rebuildExcerptParas();

    function paintWizard() {
      var midsArr = Object.keys(selectedMids).filter(function (k) { return selectedMids[k]; }).map(Number).sort(function (a, b) { return a - b; });

      if (step === 1) {
        var startIdx = Math.max(0, chat.length - 30), recentList = [];
        for (var i = chat.length - 1; i >= startIdx; i--) if (chat[i] && !chat[i].is_system) recentList.push(i);

        mBox.innerHTML =
          '<div style="width:100%;max-width:520px;max-height:88vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
            '<div class="iot-topbar-38"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">选择楼层（支持跨楼打勾多选）</span><button type="button" class="iot-ic-btn" id="iot-wz-x">' + IOT.svg('close', 15) + '</button></div>' +
            '<div style="padding:12px;display:flex;flex-direction:column;gap:8px;flex:1;overflow-y:auto;">' +
              '<div style="display:flex;gap:6px;"><input type="text" class="iot-input" id="iot-wz-range" style="flex:1;" placeholder="输楼层号或区间快速打勾 (如: 12 或 15-18)"/><button type="button" class="iot-btn" id="iot-wz-addrange">打勾</button><button type="button" class="iot-btn" id="iot-wz-clr">清空</button></div>' +
              '<div id="iot-wz-flist" style="border:1px solid var(--iot-border);border-radius:10px;background:var(--iot-card);max-height:48vh;overflow-y:auto;">' +
                recentList.map(function (mIdx, rIdx) {
                  var m = chat[mIdx], on = !!selectedMids[mIdx], hasInk = !!(IOT.brush && IOT.brush.getFloorData(mIdx));
                  var preview = String(m.mes || m.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 58);
                  return '<div data-fpick="' + mIdx + '" style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;cursor:pointer;' + (rIdx > 0 ? 'border-top:1px solid var(--iot-border);' : '') + 'background:' + (on ? 'var(--iot-accent-soft)' : 'transparent') + ';">' +
                    renderCheckBoxSvg(on) +
                    '<div style="min-width:0;flex:1;"><div style="font-size:12.5px;font-weight:700;color:' + (on ? 'var(--iot-accent)' : 'var(--iot-text)') + ';">#' + mIdx + ' 楼 · ' + IOT.esc(m.name || (m.is_user ? '我' : IOT.getCharName())) + (hasInk ? ' · [含涂鸦]' : '') + '</div>' +
                    '<div style="font-size:12px;color:var(--iot-text-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px;">' + IOT.esc(preview || '（富文本卡片楼层）') + '</div></div></div>';
                }).join('') +
              '</div></div>' +
            '<div style="padding:10px 12px;background:var(--iot-panel);border-top:1px solid var(--iot-border);display:flex;justify-content:space-between;gap:8px;">' +
              '<button type="button" class="iot-btn" id="iot-wz-batchfull" style="flex:1;">整楼一字不删直接存 (' + midsArr.length + '层)</button>' +
              '<button type="button" class="iot-btn is-primary" id="iot-wz-next" style="flex:1;">下一步 · 选段或设置 →</button></div></div>';

        mBox.querySelector('#iot-wz-x').onclick = closeModalBox;
        mBox.querySelector('#iot-wz-clr').onclick = function () { selectedMids = {}; paintWizard(); };
        mBox.querySelector('#iot-wz-addrange').onclick = function () {
          mBox.querySelector('#iot-wz-range').value.split(/[,，\s]+/).forEach(function (part) {
            var seg = part.split('-');
            if (seg.length === 2) {
              var a = Math.max(0, parseInt(seg[0], 10)), b = Math.min(chat.length - 1, parseInt(seg[1], 10));
              for (var k = Math.min(a, b); k <= Math.max(a, b); k++) if (!isNaN(k)) selectedMids[k] = true;
            } else { var n = parseInt(part, 10); if (!isNaN(n) && n >= 0 && n < chat.length) selectedMids[n] = true; }
          });
          paintWizard();
        };
        mBox.querySelector('#iot-wz-flist').onclick = function (e) {
          var row = e.target.closest('[data-fpick]'); if (!row) return;
          var idx = Number(row.getAttribute('data-fpick')); selectedMids[idx] = !selectedMids[idx]; paintWizard();
        };
        mBox.querySelector('#iot-wz-batchfull').onclick = async function () {
          if (!midsArr.length) { IOT.toast('请至少打勾 1 个楼层'); return; }
          await commitFullFloorsSave(midsArr, selectedCol, '', [], true, false, '');
        };
        mBox.querySelector('#iot-wz-next').onclick = function () {
          if (!midsArr.length) { IOT.toast('请至少打勾 1 个楼层'); return; }
          if (midsArr.length > 1) saveMode = 'full';
          step = 2; rebuildExcerptParas(); paintWizard();
        };
        return;
      }

      var pMid = getPrimaryMid(), fData = IOT.brush ? IOT.brush.getFloorData(pMid) : null;
      var hasInk2 = !!(fData && ((fData.strokes && fData.strokes.length) || (fData.tapes && fData.tapes.length) || (fData.notes && fData.notes.length)));
      var keptParas = paras.filter(function (_, i) { return !!pickedParas[i]; });

      mBox.innerHTML =
        '<div style="width:100%;max-width:540px;max-height:91vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38">' +
            '<div style="display:flex;align-items:center;gap:5px;"><button type="button" class="iot-btn" id="iot-wz-back" style="height:25px;padding:0 7px;">← 重选楼层</button><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">#' + midsArr.join(', #') + ' 楼</span></div>' +
            '<button type="button" class="iot-ic-btn" id="iot-wz-x2">' + IOT.svg('close', 15) + '</button></div>' +

          '<div style="padding:12px;display:flex;flex-direction:column;gap:9px;flex:1;overflow-y:auto;">' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;background:var(--iot-input-bg);padding:4px;border-radius:10px;">' +
              '<button type="button" class="iot-btn' + (saveMode === 'full' ? ' is-primary' : '') + '" id="iot-sm-full" style="border:0;">整楼完整带走 (重Roll存档)</button>' +
              '<button type="button" class="iot-btn' + (saveMode === 'excerpt' ? ' is-primary' : '') + '" id="iot-sm-exc" style="border:0;">按段打勾节选</button></div>' +

            (saveMode === 'full' ? (
              '<div style="padding:12px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;font-size:12.5px;">' +
                '<label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">' +
                  '<input type="radio" name="iot_full_opt" id="iot-fo-raw" ' + (!fullStripTags ? 'checked' : '') + ' style="margin-top:3px;"/>' +
                  '<div><b>一字不删 · 完完整整带走（推荐重 Roll 使用）</b><div style="font-size:11.5px;color:var(--iot-text-sub);">原封不动保留思维链、状态栏与全部尾部折叠小剧场，随时 1:1 完整导回原楼层。</div></div></label>' +
                '<label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;padding-top:6px;border-top:1px dashed var(--iot-border);">' +
                  '<input type="radio" name="iot_full_opt" id="iot-fo-clean" ' + (fullStripTags ? 'checked' : '') + ' style="margin-top:3px;"/>' +
                  '<div><b>去掉思维链等杂项标签收藏</b><div style="font-size:11.5px;color:var(--iot-text-sub);">按设置剥离标签，仅保存干净的正文展示效果。</div></div></label>' +
                (hasInk2 ? ('<label style="display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:6px;background:var(--iot-accent-soft);color:var(--iot-accent);cursor:pointer;"><input type="checkbox" id="iot-full-ink" ' + (attachDoodle ? 'checked' : '') + '/><span>一并带走本楼手绘笔迹、遮罩与 T 文字签</span></label>') : '') +
              '</div>'
            ) : (
              /* ★ 清爽书卷列表：每段左侧前置独立打勾框 ☐ / ☑，无杂乱花哨边框！ */
              '<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:11px;color:var(--iot-text-sub);">' +
                '<span>过滤标签：</span>' +
                Object.keys(activeTagMap).map(function (tg) {
                  return '<button type="button" class="iot-btn' + (activeTagMap[tg] ? ' is-primary' : '') + '" data-tgl-tag="' + IOT.esc(tg) + '" style="height:21px;padding:0 6px;font-size:10.5px;">' + IOT.esc(tg) + '</button>';
                }).join('') +
                '<button type="button" class="iot-btn' + (stripDetailsFold ? ' is-primary' : '') + '" id="iot-tgl-det" style="height:21px;padding:0 6px;font-size:10.5px;">去details</button>' +
                '<span style="margin-left:auto;display:flex;gap:4px;">' +
                  '<button type="button" class="iot-btn" id="iot-exc-all" style="height:21px;padding:0 6px;font-size:10.5px;">全勾</button>' +
                  '<button type="button" class="iot-btn" id="iot-exc-Mode" style="height:21px;padding:0 6px;font-size:10.5px;">' + (editTextMode ? '回打勾列表' : '手改文字') + '</button></span></div>' +

              (!editTextMode ? (
                '<div id="iot-exc-plist" style="border:1px solid var(--iot-border);border-radius:10px;background:var(--iot-card);max-height:34vh;overflow-y:auto;">' +
                  paras.map(function (p, idx) {
                    var on = !!pickedParas[idx];
                    return '<div data-pidx="' + idx + '" style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;cursor:pointer;' + (idx > 0 ? 'border-top:1px solid var(--iot-border);' : '') + 'background:' + (on ? 'var(--iot-accent-soft)' : 'transparent') + ';">' +
                      renderCheckBoxSvg(on) +
                      '<div style="font-size:13px;line-height:1.7;color:var(--iot-text);flex:1;">' + IOT.esc(p) + '</div></div>';
                  }).join('') + '</div>'
              ) : (
                '<textarea id="iot-exc-ta" class="iot-input" style="height:180px;padding:9px;line-height:1.65;font-size:13px;resize:vertical;">' + IOT.esc((keptParas.length ? keptParas : paras).join('\n\n')) + '</textarea>'
              ))
            )) +

            '<div style="display:flex;gap:6px;align-items:center;padding-top:4px;border-top:1px solid var(--iot-border);">' +
              '<input type="text" class="iot-input" id="iot-cut-title" style="flex:1;" placeholder="标题（留空自动生成）"/>' +
              '<div id="iot-cut-col-slot" style="width:124px;"></div>' +
              '<button type="button" class="iot-btn" id="iot-cut-addcol">+新合集</button></div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
              '<input type="text" class="iot-input" id="iot-cut-note" placeholder="随记批注（选填）"/>' +
              '<input type="text" class="iot-input" id="iot-cut-tags" placeholder="标签（空格分隔）"/></div>' +
          '</div>' +
          '<div style="padding:9px 12px;background:var(--iot-panel);border-top:1px solid var(--iot-border);display:flex;justify-content:flex-end;gap:8px;">' +
            '<button type="button" class="iot-btn" id="iot-cut-cancel">取消</button>' +
            '<button type="button" class="iot-btn is-primary" id="iot-cut-save">保存藏笺</button></div></div>';

      mBox.querySelector('#iot-cut-col-slot').appendChild(IOT.data.createSearchDropdown(IOT.data.getCollections().map(function (c) { return { value: c, label: c, short: c }; }), selectedCol, function (v) { selectedCol = v; }, '合集册'));
      mBox.querySelector('#iot-wz-back').onclick = function () { step = 1; paintWizard(); };
      mBox.querySelector('#iot-wz-x2').onclick = closeModalBox;
      mBox.querySelector('#iot-cut-cancel').onclick = closeModalBox;
      mBox.querySelector('#iot-sm-full').onclick = function () { saveMode = 'full'; paintWizard(); };
      mBox.querySelector('#iot-sm-exc').onclick = function () { saveMode = 'excerpt'; rebuildExcerptParas(); paintWizard(); };

      var rRaw = mBox.querySelector('#iot-fo-raw'), rClean = mBox.querySelector('#iot-fo-clean');
      if (rRaw) rRaw.onchange = function () { fullStripTags = false; };
      if (rClean) rClean.onchange = function () { fullStripTags = true; };
      var inkC = mBox.querySelector('#iot-full-ink'); if (inkC) inkC.onchange = function () { attachDoodle = !!inkC.checked; };

      mBox.querySelector('#iot-cut-addcol').onclick = function () {
        var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:5px;margin-top:4px;';
        row.innerHTML = '<input type="text" class="iot-input" style="flex:1;height:26px;" placeholder="新合集名称..."/><button type="button" class="iot-btn is-primary" style="height:26px;">确定</button>';
        mBox.querySelector('#iot-cut-col-slot').parentNode.after(row);
        row.querySelector('button').onclick = async function () {
          var nm = row.querySelector('input').value.trim();
          if (nm) { var cols = IOT.data.getCollections(); if (cols.indexOf(nm) < 0) { cols.push(nm); await IOT.data.saveCollectionsAsync(cols); } selectedCol = nm; paintWizard(); }
        };
      };

      if (saveMode === 'excerpt') {
        mBox.querySelector('#iot-tgl-det').onclick = function () { stripDetailsFold = !stripDetailsFold; rebuildExcerptParas(); paintWizard(); };
        mBox.querySelector('#iot-exc-all').onclick = function () {
          var allChecked = paras.every(function (_, i) { return !!pickedParas[i]; });
          paras.forEach(function (_, i) { pickedParas[i] = !allChecked; });
          paintWizard();
        };
        mBox.querySelector('#iot-exc-Mode').onclick = function () { editTextMode = !editTextMode; paintWizard(); };
        var pList = mBox.querySelector('#iot-exc-plist');
        if (pList) pList.onclick = function (e) { var r = e.target.closest('[data-pidx]'); if (r) { var i = Number(r.getAttribute('data-pidx')); pickedParas[i] = !pickedParas[i]; paintWizard(); } };
        mBox.onclick = function (e) { var tb = e.target.closest('[data-tgl-tag]'); if (tb) { var k = tb.getAttribute('data-tgl-tag'); activeTagMap[k] = !activeTagMap[k]; rebuildExcerptParas(); paintWizard(); } };
      }

      mBox.querySelector('#iot-cut-save').onclick = async function () {
        var ttl = mBox.querySelector('#iot-cut-title').value.trim();
        var note = mBox.querySelector('#iot-cut-note').value.trim();
        var tags = mBox.querySelector('#iot-cut-tags').value.split(/[,，\s#]+/).filter(Boolean);
        if (saveMode === 'full') {
          await commitFullFloorsSave(midsArr, selectedCol, note, tags, attachDoodle, fullStripTags, ttl);
          return;
        }
        var finalTxt = editTextMode ? mBox.querySelector('#iot-exc-ta').value.trim() : paras.filter(function (_, i) { return !!pickedParas[i]; }).join('\n\n');
        if (!finalTxt) { IOT.toast('请先在段落前打勾选择要收藏的内容'); return; }
        var msg = chat[pMid] || {}, spk = msg.name || (msg.is_user ? '我' : IOT.getCharName());
        var vault = IOT.data.getVault();
        vault.unshift({
          id: 'vc_' + Date.now(), type: 'quote',
          title: ttl || (finalTxt.split('\n')[0] || '佳句书摘').slice(0, 20),
          note: note, charName: IOT.getCharName(), speaker: spk, isUser: !!msg.is_user,
          chatId: IOT.getChatId() || '', mesId: String(pMid), collection: selectedCol, tags: tags,
          text: finalTxt, rawMes: finalTxt, frozenHtml: '', createdAt: Date.now()
        });
        await IOT.data.saveVaultAsync(vault);
        closeModalBox(); renderHubBody(); IOT.toast('已收入《' + selectedCol + '》');
      };
    }

    async function commitFullFloorsSave(midsList, colName, noteStr, tagsArr, withInk, doStrip, customTitle) {
      var vault = IOT.data.getVault();
      midsList.slice().reverse().forEach(function (midNum, idx) {
        var msg = chat[midNum] || {}, origRaw = String(msg.mes || msg.content || '');
        /* 若用户选一字不删 (!doStrip)，完整保留 origRaw（含 <think> 思维链、状态栏与尾部功能） */
        var savedRaw = doStrip ? IOT.data.cleanTextByStripTags(origRaw) : origRaw;
        var snap = captureFullUnstrippedHtml(msg, midNum, doStrip);
        var fd = (withInk && IOT.brush) ? IOT.brush.getFloorData(midNum) : null;
        var hasD = !!(fd && ((fd.strokes && fd.strokes.length) || (fd.tapes && fd.tapes.length) || (fd.notes && fd.notes.length)));
        var cleanPreview = splitParasWithTagFilter(origRaw, baseTags, true).join('\n\n') || '（完整原貌楼层 · 含状态栏与尾部小剧场）';
        var spk = msg.name || (msg.is_user ? '我' : IOT.getCharName());
        vault.unshift({
          id: 'vc_' + Date.now() + '_' + idx,
          type: hasD ? 'annotated-floor' : 'full-floor',
          title: (midsList.length === 1 && customTitle) ? customTitle : (spk + ' · #' + midNum + '楼完整存档'),
          note: noteStr, charName: IOT.getCharName(), speaker: spk, isUser: !!msg.is_user,
          chatId: IOT.getChatId() || '', mesId: String(midNum), collection: colName, tags: tagsArr,
          text: cleanPreview, rawMes: savedRaw, frozenHtml: snap.html,
          baseWidth: (fd && fd.baseWidth) || snap.width || 360,
          strokes: hasD ? (fd.strokes || []) : [], tapes: hasD ? (fd.tapes || []) : [], notes: hasD ? (fd.notes || []) : [],
          createdAt: Date.now()
        });
      });
      await IOT.data.saveVaultAsync(vault);
      closeModalBox(); renderHubBody(); IOT.toast('已完整归档 ' + midsList.length + ' 层（含思维链/状态栏/尾部功能）');
    }

    paintWizard();
  }

  /* 2. 藏笺原貌阅览室（完整交互状态栏/折叠小剧场 + 1:1 导回原楼层） */
  function openClipViewer(clipId) {
    var vault = IOT.data.getVault(), item = vault.find(function (x) { return x.id === clipId; });
    if (!item) return;
    var hasDoodle = (item.strokes && item.strokes.length) || (item.tapes && item.tapes.length) || (item.notes && item.notes.length);
    var isFullHtml = !!(item.frozenHtml && (item.type === 'full-floor' || item.type === 'annotated-floor' || hasDoodle));
    var editTab = false, confirmOw = false;
    var mBox = ensureModalBox(); mBox.style.display = 'flex';

    function paintModal() {
      mBox.innerHTML =
        '<div style="width:100%;max-width:640px;max-height:91vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;box-shadow:var(--iot-shadow);display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (item.mesId ? ('#' + IOT.esc(item.mesId) + ' · ') : '') + IOT.esc(item.title) + '</span>' +
            '<div style="display:flex;gap:4px;"><button type="button" class="iot-btn' + (!editTab ? ' is-primary' : '') + '" id="iot-cv-read" style="height:25px;">原貌阅览</button><button type="button" class="iot-btn' + (editTab ? ' is-primary' : '') + '" id="iot-cv-edit" style="height:25px;">完整源码/导回</button><button type="button" class="iot-btn" id="iot-cv-studio" style="height:25px;">转手账</button><button type="button" class="iot-ic-btn" id="iot-cv-x">' + IOT.svg('close', 15) + '</button></div></div>' +
          '<div id="iot-cv-body" style="flex:1;overflow-y:auto;padding:14px;-webkit-overflow-scrolling:touch;"></div></div>';

      var bEl = mBox.querySelector('#iot-cv-body');
      if (!editTab) {
        bEl.innerHTML =
          (item.note ? '<div style="padding:7px 11px;margin-bottom:12px;border-left:3px solid var(--iot-accent);background:var(--iot-accent-soft);font-size:12.5px;border-radius:0 8px 8px 0;">随记：' + IOT.esc(item.note) + '</div>' : '') +
          '<div id="iot-frozen-outer" style="width:100%;overflow:hidden;">' +
            '<div id="iot-frozen-inner" class="iot-rd-raw-mirror" style="position:relative;padding:' + (hasDoodle ? '0' : '14px') + ';border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);">' +
              '<div id="iot-frozen-html" class="mes_text" style="position:relative;line-height:1.85;font-size:14.5px;white-space:' + (isFullHtml ? 'normal' : 'pre-wrap') + ';">' +
                '<div id="iot-frozen-content"></div><canvas id="iot-frozen-cv" class="iot-floor-canvas"></canvas><div id="iot-frozen-wl" class="iot-washi-layer"></div><div id="iot-frozen-nl" class="iot-fnote-layer"></div>' +
              '</div></div></div>';
        var cBox = bEl.querySelector('#iot-frozen-content');
        if (isFullHtml) {
          cBox.innerHTML = item.frozenHtml;
          var idMap = {}, pfx = 'iot_vlt_';
          Array.prototype.forEach.call(cBox.querySelectorAll('[id]'), function (el) { var id = el.getAttribute('id'); if (id) { idMap[id] = pfx + id; el.setAttribute('id', idMap[id]); } });
          Array.prototype.forEach.call(cBox.querySelectorAll('label[for]'), function (lb) { var f = lb.getAttribute('for'); if (f && idMap[f]) lb.setAttribute('for', idMap[f]); });
        } else cBox.textContent = item.text || item.rawMes || '';

        if (hasDoodle && IOT.brush) {
          var outer = bEl.querySelector('#iot-frozen-outer'), inner = bEl.querySelector('#iot-frozen-inner'), hostBox = bEl.querySelector('#iot-frozen-html');
          var cv = bEl.querySelector('#iot-frozen-cv'), wl = bEl.querySelector('#iot-frozen-wl'), nl = bEl.querySelector('#iot-frozen-nl'), bw = item.baseWidth || 360;
          mountFrozenDoodleFloor(outer, inner, bw);
          requestAnimationFrame(function () {
            IOT.brush.syncCanvasDimensions(cv, hostBox);
            var c2 = cv.getContext('2d'); (item.strokes || []).forEach(function (s) { IOT.brush.renderStroke(c2, cv.width, cv.height, s); });
            IOT.brush.renderOverlayElementsInto(wl, nl, item, false, item.mesId, hostBox);
            mountFrozenDoodleFloor(outer, inner, bw);
          });
        }
      } else {
        bEl.innerHTML =
          '<div style="display:flex;flex-direction:column;gap:8px;">' +
            '<input type="text" class="iot-input" id="iot-ed-ttl" value="' + IOT.esc(item.title) + '" placeholder="标题"/>' +
            '<input type="text" class="iot-input" id="iot-ed-note" value="' + IOT.esc(item.note || '') + '" placeholder="随记批注"/>' +
            '<div style="font-size:11.5px;color:var(--iot-text-sub);">完整原始源码（含思维链、状态栏与尾部功能，可原封不动导回原楼层）：</div>' +
            '<textarea class="iot-input" id="iot-ed-raw" style="height:220px;padding:8px;line-height:1.6;font-family:monospace;">' + IOT.esc(item.rawMes || item.text || '') + '</textarea>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;"><button type="button" class="iot-btn is-primary" id="iot-ed-save">保存修改</button>' +
              (item.mesId !== '' ? '<button type="button" class="iot-btn" id="iot-ed-ow">' + IOT.svg('layers', 13) + '<span>完整覆盖回 #' + IOT.esc(item.mesId) + ' 楼 (无滑动页)</span></button>' : '') +
              '<button type="button" class="iot-btn" id="iot-ed-end">' + IOT.svg('send', 13) + '<span>作为新楼层追加文末</span></button></div></div>';

        bEl.querySelector('#iot-ed-save').onclick = async function () {
          item.title = bEl.querySelector('#iot-ed-ttl').value.trim() || item.title; item.note = bEl.querySelector('#iot-ed-note').value.trim();
          item.rawMes = bEl.querySelector('#iot-ed-raw').value; if (item.type === 'quote') item.text = item.rawMes;
          await IOT.data.saveVaultAsync(vault); renderHubBody(); IOT.toast('已更新');
        };
        var owBtn = bEl.querySelector('#iot-ed-ow');
        if (owBtn) owBtn.onclick = async function () {
          if (!confirmOw) { confirmOw = true; owBtn.classList.add('is-danger'); owBtn.querySelector('span').textContent = '再点一次确认覆盖 #' + item.mesId + ' 楼'; return; }
          var ctx = IOT.getCtx(), idx = Number(item.mesId), txt = bEl.querySelector('#iot-ed-raw').value;
          if (!ctx || !ctx.chat || !ctx.chat[idx]) { IOT.toast('当前聊天未找到 #' + idx + ' 楼'); return; }
          ctx.chat[idx].mes = txt; ctx.chat[idx].swipes = [txt]; ctx.chat[idx].swipe_id = 0;
          var domT = document.querySelector('#chat .mes[mesid="' + idx + '"] .mes_text');
          if (domT && typeof window.messageFormatting === 'function') domT.innerHTML = window.messageFormatting(txt, ctx.chat[idx].name, false, !!ctx.chat[idx].is_user, idx);
          if (typeof ctx.saveChat === 'function') await ctx.saveChat();
          closeModalBox(); IOT.toast('已完整带思维链与尾部覆盖回 #' + idx + ' 楼！');
        };
        bEl.querySelector('#iot-ed-end').onclick = async function () {
          var ctx = IOT.getCtx(), txt = bEl.querySelector('#iot-ed-raw').value;
          if (!ctx || !Array.isArray(ctx.chat)) return;
          var nm = { name: item.speaker || IOT.getCharName(), is_user: !!item.isUser, is_system: false, send_date: (new Date()).toISOString(), mes: txt, swipes: [txt], swipe_id: 0 };
          ctx.chat.push(nm); if (typeof window.addOneMessage === 'function') window.addOneMessage(nm);
          if (typeof ctx.saveChat === 'function') await ctx.saveChat();
          closeModalBox(); IOT.toast('已追加至聊天末尾');
        };
      }

      mBox.querySelector('#iot-cv-x').onclick = closeModalBox;
      mBox.querySelector('#iot-cv-read').onclick = function () { editTab = false; paintModal(); };
      mBox.querySelector('#iot-cv-edit').onclick = function () { editTab = true; paintModal(); };
      mBox.querySelector('#iot-cv-studio').onclick = function () {
        closeModalBox(); document.getElementById('iot-hub-overlay').classList.remove('is-open');
        var tbSeeds = (item.notes || []).map(function (nt, idx) { return { id: 'tb_imp_' + idx, x: Math.round((nt.x || 0.15) * 100), y: Math.round((nt.y || 0.2) * 100), text: nt.text, fontId: nt.fontId || 'xieyi', size: nt.size || 17, color: nt.color || '', rot: nt.rot || 0, bg: !!nt.bg }; });
        IOT.canvas.openStudio({ title: item.title, subtitle: (item.charName || '藏笺') + (item.mesId ? (' · #' + item.mesId + '楼') : ''), bodyText: item.text || '', textBoxes: tbSeeds });
      };
    }
    paintModal();
  }

  function openQuickModeLauncher() {
    var m = ensureModalBox(); m.style.display = 'flex';
    m.innerHTML =
      '<div style="width:100%;max-width:400px;background:var(--iot-bg);border:1.5px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--iot-shadow);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">选择你要开启的模式</span><button type="button" class="iot-ic-btn" id="iot-qm-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button type="button" class="iot-game-card" data-qgo="floor" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('pen', 24) + '</div><div style="font-size:13.5px;font-weight:700;">楼层涂鸦</div><div style="font-size:11px;color:var(--iot-text-sub);">原楼层写字/遮罩</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="cut" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('bookmark', 24) + '</div><div style="font-size:13.5px;font-weight:700;">收藏楼层</div><div style="font-size:11px;color:var(--iot-text-sub);">整楼存档/打勾选段</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="reader" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('reader', 24) + '</div><div style="font-size:13.5px;font-weight:700;">沉浸阅读</div><div style="font-size:11px;color:var(--iot-text-sub);">岁帖版式/歌单歌词</div></button>' +
          '<button type="button" class="iot-game-card" data-qgo="studio" style="padding:14px 10px;"><div style="color:var(--iot-accent);">' + IOT.svg('layout', 24) + '</div><div style="font-size:13.5px;font-weight:700;">手账创作</div><div style="font-size:11px;color:var(--iot-text-sub);">空白画布/嵌段拼贴</div></button></div></div>';
    m.querySelector('#iot-qm-x').onclick = closeModalBox;
    m.onclick = function (e) {
      var b = e.target.closest('[data-qgo]'); if (!b) return;
      var act = b.getAttribute('data-qgo'); closeModalBox();
      if (act === 'cut') { openFloorCutter(); return; }
      document.getElementById('iot-hub-overlay').classList.remove('is-open');
      if (act === 'floor' && IOT.brush) IOT.brush.enterFloorMode();
      else if (act === 'reader' && IOT.reader) IOT.reader.openReader();
      else if (act === 'studio' && IOT.canvas) IOT.canvas.openLauncher();
    };
  }

  /* 3. 藏笺馆 / 手账集 / 十色精准染色玩伴厅 */
  function renderVaultTab(body) {
    var all = IOT.data.getVault(), chars = ['all'], cols = IOT.data.getCollections();
    all.forEach(function (it) { var c = (it.charName || '未归类').trim(); if (chars.indexOf(c) < 0) chars.push(c); });
    var list = all.filter(function (it) {
      if (filterChar !== 'all' && (it.charName || '未归类').trim() !== filterChar) return false;
      if (filterCol !== 'all' && (it.collection || '默认合集') !== filterCol) return false;
      if (searchKw) {
        var hay = ((it.title || '') + ' ' + (it.note || '') + ' ' + (it.text || '') + ' ' + (it.tags || []).join(' ')).toLowerCase();
        if (hay.indexOf(searchKw.toLowerCase()) < 0) return false;
      }
      return true;
    });

    body.innerHTML =
      '<div style="max-width:780px;margin:0 auto;">' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:14px;">' +
          '<input type="text" class="iot-input" id="iot-v-kw" style="flex:1;min-width:130px;" placeholder="搜标题、随记、台词或标签..." value="' + IOT.esc(searchKw) + '"/>' +
          '<div id="iot-v-char-dd" style="width:112px;"></div><div id="iot-v-col-dd" style="width:112px;"></div>' +
          '<button type="button" class="iot-btn is-primary" id="iot-v-cut">' + IOT.svg('plus', 13) + '<span>选楼收藏</span></button></div>' +
        (!list.length ? (
          '<div style="text-align:center;padding:52px 16px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:14px;"><div style="color:var(--iot-accent);margin-bottom:6px;">' + IOT.svg('book', 26) + '</div><div style="font-size:13px;">尚无藏笺，点右上角「+选楼收藏」可整楼完整存档或打勾选段</div></div>'
        ) : (
          '<div style="display:flex;flex-direction:column;gap:11px;">' +
            list.map(function (it) {
              var isFull = it.type === 'full-floor' || it.type === 'annotated-floor';
              var hasInk = (it.strokes && it.strokes.length) || (it.tapes && it.tapes.length) || (it.notes && it.notes.length);
              return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:8px;">' +
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                  '<div data-vc-open="' + IOT.esc(it.id) + '" style="display:flex;align-items:center;gap:7px;min-width:0;cursor:pointer;flex:1;">' +
                    '<span style="font-size:10.5px;padding:2px 7px;border-radius:5px;background:' + (isFull ? 'var(--iot-accent)' : 'var(--iot-accent-soft)') + ';color:' + (isFull ? 'var(--iot-accent-text)' : 'var(--iot-accent)') + ';font-weight:700;flex-shrink:0;">' + (isFull ? ('整楼' + (it.mesId ? '#' + IOT.esc(it.mesId) : '')) : ('选段' + (it.mesId ? '#' + IOT.esc(it.mesId) : ''))) + '</span>' +
                    '<span style="font-size:14.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(it.title) + '</span></div>' +
                  '<div style="display:flex;gap:3px;flex-shrink:0;">' +
                    '<button type="button" class="iot-ic-btn" data-vc-open="' + IOT.esc(it.id) + '" title="原貌阅览/导回">' + IOT.svg('eye', 14) + '</button>' +
                    (it.mesId !== '' ? '<button type="button" class="iot-ic-btn" data-vc-read="' + IOT.esc(it.mesId) + '" title="在阅读器定位">' + IOT.svg('upRight', 14) + '</button>' : '') +
                    '<button type="button" class="iot-ic-btn" data-vc-del="' + IOT.esc(it.id) + '" title="删除">' + IOT.svg('trash', 13) + '</button></div></div>' +
                (it.note ? '<div style="padding:5px 10px;border-left:2.5px solid var(--iot-accent);background:var(--iot-input-bg);border-radius:0 6px 6px 0;font-size:12px;color:var(--iot-text-sub);">' + IOT.esc(it.note) + '</div>' : '') +
                '<div data-vc-open="' + IOT.esc(it.id) + '" style="font-size:13.5px;line-height:1.78;color:var(--iot-text);cursor:pointer;white-space:pre-wrap;">' + IOT.esc((it.text || '').slice(0, 220)) + ((it.text || '').length > 220 ? '...' : '') + '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--iot-border);font-size:11px;color:var(--iot-text-sub);">' +
                  '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span style="color:var(--iot-accent);font-weight:600;">' + IOT.esc(it.charName || '手札') + '</span><span>· ' + IOT.esc(it.collection || '默认合集') + '</span>' + (hasInk ? '<span style="color:var(--iot-accent);">· 含手绘定格</span>' : '') + (it.tags || []).slice(0, 4).map(function (tg) { return '<span>#' + IOT.esc(tg) + '</span>'; }).join('') + '</div><span>' + fmtDate(it.createdAt) + '</span></div></div>';
            }).join('') + '</div>')) + '</div>';

    body.querySelector('#iot-v-char-dd').appendChild(IOT.data.createSearchDropdown(chars.map(function (c) { return { value: c, label: c === 'all' ? '全部角色' : c, short: c === 'all' ? '角色:全部' : c }; }), filterChar, function (v) { filterChar = v; renderVaultTab(body); }, '角色'));
    body.querySelector('#iot-v-col-dd').appendChild(IOT.data.createSearchDropdown([{ value: 'all', label: '全部合集册', short: '合集:全部' }].concat(cols.map(function (c) { return { value: c, label: c, short: c }; })), filterCol, function (v) { filterCol = v; renderVaultTab(body); }, '合集'));
    var kwInp = body.querySelector('#iot-v-kw');
    kwInp.oninput = function () { searchKw = kwInp.value; renderVaultTab(body); var ag = body.querySelector('#iot-v-kw'); if (ag) { ag.focus(); ag.setSelectionRange(searchKw.length, searchKw.length); } };
    body.querySelector('#iot-v-cut').onclick = function () { openFloorCutter(); };
  }

  function renderStudiosTab(body) {
    var list = IOT.data.getStudios();
    body.innerHTML =
      '<div style="max-width:780px;margin:0 auto;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><span style="font-size:12.5px;color:var(--iot-text-sub);">手账草稿与装帧作品箱（共 ' + list.length + ' 页）</span><button type="button" class="iot-btn is-primary" id="iot-st-create">' + IOT.svg('plus', 13) + '<span>新建手账 / 空白画布</span></button></div>' +
        (!list.length ? '<div style="text-align:center;padding:44px;color:var(--iot-text-sub);border:1px dashed var(--iot-border);border-radius:14px;">尚无保存的手账页，点击右上角可新建空白画布或听雪岁帖装帧</div>' :
          '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;">' + list.map(function (s) {
            return '<div style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13.5px;font-weight:700;color:var(--iot-accent);">' + IOT.esc(s.title) + '</span><button type="button" class="iot-ic-btn" data-st-del="' + IOT.esc(s.id) + '">' + IOT.svg('trash', 13) + '</button></div>' +
              '<div style="font-size:12px;color:var(--iot-text-sub);max-height:60px;overflow:hidden;">' + IOT.esc((s.bodyText || '（纯手绘贴纸画布）').slice(0, 90)) + '</div>' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px;border-top:1px solid var(--iot-border);font-size:11px;color:var(--iot-text-sub);"><span>' + fmtDate(s.updatedAt) + '</span><button type="button" class="iot-btn is-primary" data-st-open="' + IOT.esc(s.id) + '" style="height:24px;">打开编辑</button></div></div>';
          }).join('') + '</div>') + '</div>';
    body.querySelector('#iot-st-create').onclick = function () { document.getElementById('iot-hub-overlay').classList.remove('is-open'); IOT.canvas.openLauncher(); };
  }

  async function renderPlayTab(body) {
    var games = [
      { id: 'pictionary', name: '你画我猜', sub: '灵魂画手大对决', fb: 'pen' },
      { id: 'cojournal',  name: '共写手账', sub: '今日份心动交换', fb: 'book' },
      { id: 'secret',     name: 'TA的手账', sub: '偷偷翻看TA的秘密', fb: 'lock' },
      { id: 'bubble',     name: '陪聊气泡', sub: '作画时的专属挂件', fb: 'chat' },
      { id: 'moment',     name: '有趣瞬间', sub: '分享有趣瞬间', fb: 'sparkle' },
      { id: 'fortune',    name: '幸运占卜', sub: '测测今日运势', fb: 'sparkle' }
    ];
    var hasOriginals = !!(IOT.iconAssets && IOT.iconAssets.pictionary), accentHex = getCurrentThemeAccent();
    body.innerHTML =
      (!hasOriginals ? '<div style="max-width:520px;margin:0 auto 10px;font-size:11.5px;color:var(--iot-text-sub);padding:7px 10px;border-radius:10px;background:var(--iot-card);border:1px dashed var(--iot-border-strong);">前往「设置」最下方选一次 6 宫格原图即可生成 <code>iot_icons.js</code> 并随 10 套主题动态换色</div>' : '') +
      '<div class="iot-game-grid">' + games.map(function (g) {
        return '<div class="iot-game-card" data-play="' + g.id + '"><div class="iot-game-icon-slot" data-gicon="' + g.id + '" style="color:var(--iot-accent);">' + IOT.svg(g.fb, 36) + '</div><div class="iot-game-title">' + g.name + '</div><div class="iot-game-sub">' + g.sub + '</div></div>';
      }).join('') + '</div>';

    if (hasOriginals) {
      games.forEach(async function (g) {
        var rawPng = IOT.iconAssets[g.id]; if (!rawPng) return;
        try {
          var tinted = await IOT.data.recolorPixelIconDataUrl(rawPng, accentHex);
          var slot = body.querySelector('[data-gicon="' + g.id + '"]');
          if (slot && tinted) slot.innerHTML = '<img src="' + tinted + '" alt="' + g.name + '"/>';
        } catch (_) {}
      });
    }
  }

  /* 4. 预设条目选择器、世界书选择器与设置页 */
  function openStPresetPickerModal(targetMode, onDone) {
    var items = IOT.data.getStPresetPromptItems(), m = ensureModalBox(); m.style.display = 'flex';
    var pickedMap = {};
    if (targetMode === 'extra') (IOT.settings.selectedPresetPrompts || []).forEach(function (p) { pickedMap[p.id] = p; });
    function paint(kw) {
      var q = String(kw || '').toLowerCase(), list = items.filter(function (x) { return !q || (x.name + ' ' + x.content).toLowerCase().indexOf(q) >= 0; });
      var titleStr = targetMode === 'head' ? '点选吸取为「头部破限」的预设条目' : (targetMode === 'tail' ? '点选吸取为「尾部破限」的预设条目' : '勾选附加预设条目');
      m.innerHTML =
        '<div style="width:100%;max-width:500px;max-height:86vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38"><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">' + titleStr + '</span><div style="display:flex;gap:5px;">' + (targetMode === 'extra' ? '<button type="button" class="iot-btn is-primary" id="iot-pr-ok" style="height:24px;">✓ 确定 (' + Object.keys(pickedMap).length + ')</button>' : '') + '<button type="button" class="iot-ic-btn" id="iot-pr-x">' + IOT.svg('close', 14) + '</button></div></div>' +
          '<div style="padding:10px;display:flex;flex-direction:column;gap:7px;flex:1;overflow-y:auto;"><input type="text" class="iot-input" id="iot-pr-q" placeholder="搜索预设条目名..." value="' + IOT.esc(kw || '') + '"/>' +
            (!list.length ? '<div style="text-align:center;padding:24px;color:var(--iot-text-sub);font-size:12px;">未读取到酒馆聊天补全预设条目</div>' :
              list.map(function (it, idx) {
                var on = !!pickedMap[it.id];
                return '<div data-pr-idx="' + idx + '" style="padding:8px 10px;border-radius:8px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';cursor:pointer;"><div style="font-size:12px;font-weight:700;display:flex;justify-content:space-between;"><span>' + (targetMode === 'extra' ? (on ? '✓ ' : '□ ') : '→ ') + IOT.esc(it.name) + '</span><span style="font-size:10.5px;color:var(--iot-text-sub);">' + (it.enabled ? '已启用' : '未启用') + '</span></div><div style="font-size:11px;color:var(--iot-text-sub);margin-top:3px;">' + IOT.esc(it.content.slice(0, 90)) + '...</div></div>';
              }).join('')) + '</div></div>';
      m.querySelector('#iot-pr-x').onclick = closeModalBox;
      var okB = m.querySelector('#iot-pr-ok'); if (okB) okB.onclick = function () { IOT.settings.selectedPresetPrompts = Object.values(pickedMap); IOT.data.saveSettings(); closeModalBox(); if (onDone) onDone(); };
      var qInp = m.querySelector('#iot-pr-q'); qInp.oninput = function () { paint(qInp.value); var ag = m.querySelector('#iot-pr-q'); if (ag) { ag.focus(); ag.setSelectionRange(ag.value.length, ag.value.length); } };
      m.onclick = function (ev) {
        var row = ev.target.closest('[data-pr-idx]'); if (!row) return;
        var chosen = list[Number(row.getAttribute('data-pr-idx'))]; if (!chosen) return;
        if (targetMode === 'extra') { if (pickedMap[chosen.id]) delete pickedMap[chosen.id]; else pickedMap[chosen.id] = chosen; paint(qInp.value); }
        else { closeModalBox(); if (onDone) onDone(chosen.content, chosen.name); }
      };
    }
    paint('');
  }

  async function openWorldBookSelectorModal() {
    var m = ensureModalBox(); m.style.display = 'flex';
    m.innerHTML = '<div style="padding:18px;background:var(--iot-panel);border-radius:12px;">正在扫描世界书条目...</div>';
    var allEntries = await IOT.data.fetchAllWorldBookEntries(), pickedMap = {};
    (IOT.settings.selectedWorldEntries || []).forEach(function (e) { pickedMap[e.uid] = e; });
    function paintWb(kw) {
      var q = String(kw || '').toLowerCase(), list = allEntries.filter(function (e) { return !q || (e.title + ' ' + e.content).toLowerCase().indexOf(q) >= 0; });
      m.innerHTML =
        '<div style="width:100%;max-width:500px;max-height:88vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;">' +
          '<div class="iot-topbar-38"><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">勾选世界书补充设定</span><div style="display:flex;gap:5px;"><button type="button" class="iot-btn" id="iot-wb-clr" style="height:24px;">清空</button><button type="button" class="iot-btn is-primary" id="iot-wb-ok" style="height:24px;">✓ 保存 (' + Object.keys(pickedMap).length + ')</button><button type="button" class="iot-ic-btn" id="iot-wb-x">' + IOT.svg('close', 14) + '</button></div></div>' +
          '<div style="padding:10px;display:flex;flex-direction:column;gap:8px;flex:1;overflow-y:auto;"><input type="text" class="iot-input" id="iot-wb-q" placeholder="过滤条目名称或正文..." value="' + IOT.esc(kw || '') + '"/>' +
            (!list.length ? '<div style="text-align:center;padding:24px;color:var(--iot-text-sub);font-size:12px;">未读取到世界书条目</div>' :
              list.map(function (e) { var on = !!pickedMap[e.uid]; return '<div data-wb-uid="' + IOT.esc(e.uid) + '" style="padding:9px 11px;border-radius:9px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';cursor:pointer;"><div style="font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;"><span>' + (on ? '✓ ' : '□ ') + IOT.esc(e.title) + '</span><span style="font-size:10.5px;color:var(--iot-text-sub);">' + IOT.esc(e.book) + '</span></div><div style="font-size:11.5px;color:var(--iot-text-sub);margin-top:3px;">' + IOT.esc(e.content.slice(0, 86)) + '...</div></div>'; }).join('')) + '</div></div>';
      m.querySelector('#iot-wb-x').onclick = closeModalBox;
      m.querySelector('#iot-wb-clr').onclick = function () { pickedMap = {}; paintWb(kw); };
      m.querySelector('#iot-wb-ok').onclick = function () { IOT.settings.selectedWorldEntries = Object.values(pickedMap); IOT.data.saveSettings(); closeModalBox(); renderHubBody(); };
      var qInp = m.querySelector('#iot-wb-q'); qInp.oninput = function () { paintWb(qInp.value); var ag = m.querySelector('#iot-wb-q'); if (ag) { ag.focus(); ag.setSelectionRange(ag.value.length, ag.value.length); } };
      m.onclick = function (ev) { var row = ev.target.closest('[data-wb-uid]'); if (!row) return; var uid = row.getAttribute('data-wb-uid'); if (pickedMap[uid]) delete pickedMap[uid]; else { var f = allEntries.find(function (x) { return x.uid === uid; }); if (f) pickedMap[uid] = f; } paintWb(qInp.value); };
    }
    paintWb('');
  }

  async function renderSettingsTab(body) {
    var st = IOT.settings, he = IOT.data.readHeartEchoMemoryBridge(), heApi = IOT.data.readHeartEchoApiConfig();
    var used = IOT.brush ? IOT.brush.getUsedFloors() : [];
    var wbCount = (st.selectedWorldEntries || []).length, prCount = (st.selectedPresetPrompts || []).length;
    var presets = Array.isArray(st.apiPresets) ? st.apiPresets : [];
    var charsList = await IOT.data.fetchStCharactersList(), personasList = IOT.data.getStPersonasList();

    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:11px;max-width:560px;margin:0 auto 20px;">' +
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">全自适应 API 通道与预设管理</div>' +
          '<div id="iot-s-src-dd"></div>' +
          (heApi ? '<div style="font-size:11px;color:#7ed49a;">已连通《心语回响》保存的 API 配置，选「自动」可免填直用！</div>' : '') +
          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;"><div id="iot-s-preset-dd" style="width:120px;"></div><input type="text" class="iot-input" id="iot-s-pname" style="flex:1;min-width:95px;" value="' + IOT.esc(st.activePresetName || '默认配置') + '" placeholder="预设名"/><button type="button" class="iot-btn is-primary" id="iot-s-psave">存预设</button><button type="button" class="iot-btn" id="iot-s-pnew">新建</button><button type="button" class="iot-ic-btn" id="iot-s-pdel" style="color:#e27878;">' + IOT.svg('trash', 14) + '</button></div>' +
          '<input type="text" class="iot-input" id="iot-s-url" placeholder="主 API Base URL (建议以 /v1 结尾)" value="' + IOT.esc(st.apiUrl || '') + '"/>' +
          '<input type="password" class="iot-input" id="iot-s-key" placeholder="主 API Key" value="' + IOT.esc(st.apiKey || '') + '"/>' +
          '<div style="display:flex;gap:6px;align-items:center;"><input type="text" class="iot-input" id="iot-s-mod" style="flex:1;" placeholder="手填或拉取模型名称" value="' + IOT.esc(st.apiModel || '') + '"/><button type="button" class="iot-btn" id="iot-s-fetchm">拉取模型</button></div>' +
          '<div id="iot-s-mod-dd" style="display:none;width:100%;"></div>' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;font-size:12px;"><label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-s-stream" ' + (st.apiStream !== false ? 'checked' : '') + '/>流式保活</label><div style="display:flex;align-items:center;gap:5px;"><span>推理:</span><div id="iot-s-effort-dd" style="width:112px;"></div></div><div style="display:flex;align-items:center;gap:5px;"><span>超时(s):</span><input type="number" class="iot-input" id="iot-s-to" style="width:68px;height:27px;" value="' + (st.apiTimeout || 600) + '"/></div></div>' +
          '<div style="padding-top:6px;border-top:1px dashed var(--iot-border);display:flex;flex-direction:column;gap:6px;"><label style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;cursor:pointer;"><span>单独配置识图模型 API（你画我猜 / 递看手账）</span><input type="checkbox" id="iot-v-on" ' + (st.visionOn ? 'checked' : '') + '/></label>' +
            '<div id="iot-v-box" style="display:' + (st.visionOn ? 'flex' : 'none') + ';flex-direction:column;gap:6px;"><input type="text" class="iot-input" id="iot-v-url" placeholder="识图 API Base URL" value="' + IOT.esc(st.visionUrl || '') + '"/><input type="password" class="iot-input" id="iot-v-key" placeholder="识图 API Key" value="' + IOT.esc(st.visionKey || '') + '"/><div style="display:flex;gap:6px;"><input type="text" class="iot-input" id="iot-v-mod" style="flex:1;" placeholder="识图模型" value="' + IOT.esc(st.visionModel || '') + '"/><button type="button" class="iot-btn" id="iot-v-fetchm">拉取</button></div><div id="iot-v-mod-dd" style="display:none;width:100%;"></div></div></div></div>' +

        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">头尾双破限与预设条目吸取</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;"><label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-jb-hon" ' + (st.jbHeadOn ? 'checked' : '') + '/>① 头部前置破限词</label><button type="button" class="iot-btn" id="iot-jb-abs-h" style="height:24px;font-size:11px;">从酒馆预设选条目吸取</button></div>' +
          '<textarea class="iot-input" id="iot-jb-h" style="height:54px;padding:6px;font-size:11.5px;">' + IOT.esc(st.jbHead || '') + '</textarea>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;"><label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="iot-jb-ton" ' + (st.jbTailOn ? 'checked' : '') + '/>② 尾部后置破限词</label><button type="button" class="iot-btn" id="iot-jb-abs-t" style="height:24px;font-size:11px;">从酒馆预设选条目吸取</button></div>' +
          '<textarea class="iot-input" id="iot-jb-t" style="height:50px;padding:6px;font-size:11.5px;">' + IOT.esc(st.jbTail || '') + '</textarea>' +
          '<label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;"><input type="checkbox" id="iot-pf-on" ' + (st.prefillOn ? 'checked' : '') + '/>③ 启用 Assistant 开头预填充</label>' +
          '<input type="text" class="iot-input" id="iot-pf-txt" placeholder="预填充开头 (可选)" value="' + IOT.esc(st.prefillText || '') + '"/></div>' +

        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">角色/面具切换 ·《心语回响》记忆 · 世界书与预设</div>' +
          '<label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;cursor:pointer;"><span>优先自动挖取《心语回响》已总结记忆 (' + (he.available ? '已连通' : '未开启') + ')</span><input type="checkbox" id="iot-c-he" ' + (st.useHeMemory !== false ? 'checked' : '') + '/></label>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:center;"><label style="font-size:12px;display:flex;align-items:center;gap:5px;"><input type="checkbox" id="iot-c-char" ' + (st.useCharBio !== false ? 'checked' : '') + '/>角色人设：</label><div id="iot-c-chardd"></div><label style="font-size:12px;display:flex;align-items:center;gap:5px;"><input type="checkbox" id="iot-c-user" ' + (st.useUserBio !== false ? 'checked' : '') + '/>User面具：</label><div id="iot-c-userdd"></div></div>' +
          '<div style="display:flex;gap:6px;"><button type="button" class="iot-btn is-primary" id="iot-c-wb" style="flex:1;">选世界书条目 (' + wbCount + ')</button><button type="button" class="iot-btn" id="iot-c-pr" style="flex:1;">选附加预设条目 (' + prCount + ')</button></div>' +
          '<div style="display:flex;align-items:center;gap:8px;font-size:12px;"><span>读取最近楼层：</span><input type="range" class="iot-slim-range" id="iot-c-flr" style="flex:1;" min="0" max="150" value="' + Math.min(150, st.recentFloors === undefined ? 12 : st.recentFloors) + '"/><input type="number" class="iot-input" id="iot-c-fln" style="width:66px;height:26px;" min="0" max="300" value="' + (st.recentFloors === undefined ? 12 : st.recentFloors) + '"/><span>楼</span></div>' +
          '<input type="text" class="iot-input" id="iot-c-strip" value="' + IOT.esc(st.stripTags || '') + '" placeholder="阅读器默认剥离标签"/></div>' +

        /* 真人 TTS 音色快捷预设与安卓内置语音科普 */
        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">真人 TTS 语音配置 & 环境音/音乐线路</div>' +
          '<div style="display:flex;gap:6px;"><button type="button" class="iot-btn' + (st.ttsProvider !== 'openai' ? ' is-primary' : '') + '" id="iot-tts-p1" style="flex:1;">手机系统默认语音</button><button type="button" class="iot-btn' + (st.ttsProvider === 'openai' ? ' is-primary' : '') + '" id="iot-tts-p2" style="flex:1;">真人语音 API (硅基/OpenAI)</button></div>' +
          (st.ttsProvider !== 'openai' ? (
            '<div style="font-size:11.5px;color:var(--iot-text-sub);line-height:1.55;">为什么之前有一堆字母且声音一样：安卓自带语音引擎通常只内置 1 套中文女声，列表里的字母只是外语地区代号；想听温柔男声/清冷少年音，请点右侧切至「真人语音 API」（支持硅基流动 SiliconFlow 免费真人音色或 OpenAI TTS）。</div>'
          ) : (
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<input type="text" class="iot-input" id="iot-tts-url" placeholder="TTS 地址 (如 https://api.siliconflow.cn/v1 或留空复用主API)" value="' + IOT.esc(st.ttsApiUrl || '') + '"/>' +
              '<input type="password" class="iot-input" id="iot-tts-key" placeholder="TTS Key (留空默认复用主Key)" value="' + IOT.esc(st.ttsApiKey || '') + '"/>' +
              '<div id="iot-tts-preset-vc"></div>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;"><input type="text" class="iot-input" id="iot-tts-mod" placeholder="模型名" value="' + IOT.esc(st.ttsApiModel || 'tts-1') + '"/><input type="text" class="iot-input" id="iot-tts-vc" placeholder="音色代号" value="' + IOT.esc(st.ttsApiVoice || 'nova') + '"/></div></div>'
          )) +
          '<input type="text" class="iot-input" id="iot-s-noiseurl" placeholder="可选：填入真实雨声/海浪 MP3 外链地址" value="' + IOT.esc(st.customNoiseUrl || '') + '"/>' +
          '<input type="text" class="iot-input" id="iot-s-meting" placeholder="可选：自定义 Meting 音乐解析接口地址" value="' + IOT.esc(st.customMetingApi || '') + '"/></div>' +

        '<div style="padding:12px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--iot-accent);">界面专注 · 字库扩展 · 备份与图标打包</div>' +
          '<label style="display:flex;justify-content:space-between;align-items:center;font-size:12px;cursor:pointer;"><span>进入阅读/手账/涂鸦时自动隐藏其他插件悬浮球</span><input type="checkbox" id="iot-s-shield" ' + (st.hideOtherFloats !== false ? 'checked' : '') + '/></label>' +
          '<div style="display:flex;align-items:center;gap:6px;font-size:12px;"><span>楼层画笔栏停靠：</span>' + [['left', '左侧'], ['right', '右侧'], ['bottom', '底部双排']].map(function (pos) { return '<button type="button" class="iot-btn' + ((st.floorBarPos || 'left') === pos[0] ? ' is-primary' : '') + '" data-bpos="' + pos[0] + '" style="height:24px;">' + pos[1] + '</button>'; }).join('') + '</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;"><input type="text" class="iot-input" id="iot-s-fn" style="width:105px;" placeholder="新字体简称"/><input type="text" class="iot-input" id="iot-s-fu" style="flex:1;min-width:130px;" placeholder="ZeoSeven编号或直链"/><button type="button" class="iot-btn" id="iot-s-fadd">+添字库</button></div>' +
          (used.length ? ('<div style="display:flex;gap:5px;flex-wrap:wrap;">' + used.map(function (m) { return '<button type="button" class="iot-btn" data-free-m="' + IOT.esc(m) + '">释放 #' + IOT.esc(m) + ' 楼画布 ✕</button>'; }).join('') + '</div>') : '') +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="iot-btn" id="iot-s-exp">导出全馆备份</button><button type="button" class="iot-btn" id="iot-s-imp">导入旧收藏</button><button type="button" class="iot-btn" id="iot-s-rfab">重置悬浮球</button><button type="button" class="iot-btn" id="iot-s-slice">重切6宫格原画图标</button></div></div>' +

        '<button type="button" class="iot-btn is-primary" id="iot-s-saveall" style="height:36px;font-size:13.5px;">✓ 保存全部设置改动</button>' +
        '<input type="file" id="iot-s-imp-file" accept=".json" style="display:none;"/><input type="file" id="iot-s-slice-file" accept="image/*" style="display:none;"/></div>';

    body.querySelector('#iot-s-src-dd').appendChild(IOT.data.createSearchDropdown([
      { value: 'auto', label: '自动自适应 (优先借用心语回响，无则走酒馆主API)', short: '通道：自动自适应' },
      { value: 'heart_echo', label: '直连同步《心语回响》已填 API', short: '通道：同步心语回响' },
      { value: 'tavern', label: '免 Key 直接走酒馆当前主聊天 API', short: '通道：酒馆主API' },
      { value: 'custom', label: '使用下方独立自定义 API', short: '通道：独立自定义' }
    ], st.apiSource || 'auto', function (v) { st.apiSource = v; IOT.data.saveSettings(); }, 'API通道'));

    body.querySelector('#iot-s-effort-dd').appendChild(IOT.data.createSearchDropdown([
      { value: 'auto', label: '自动 (auto · 防400报错)', short: '自动(auto)' },
      { value: 'low', label: '低推理 (low)', short: '低(low)' },
      { value: 'medium', label: '中推理 (medium)', short: '中(medium)' },
      { value: 'high', label: '高推理 (high)', short: '高(high)' }
    ], st.apiEffort || 'auto', function (v) { st.apiEffort = v; IOT.data.saveSettings(); }, '推理强度'));

    var pOpts = (presets.length ? presets : [{ name: st.activePresetName || '默认配置' }]).map(function (p) { return { value: p.name, label: p.name, short: p.name }; });
    body.querySelector('#iot-s-preset-dd').appendChild(IOT.data.createSearchDropdown(pOpts, st.activePresetName || '默认配置', function (v) {
      var found = presets.find(function (p) { return p.name === v; });
      if (found) { st.activePresetName = found.name; st.apiUrl = found.url; st.apiKey = found.key; st.apiModel = found.model; IOT.data.saveSettings(); renderSettingsTab(body); }
    }, '选预设'));

    body.querySelector('#iot-c-chardd').appendChild(IOT.data.createSearchDropdown(
      [{ value: '', label: '跟随当前聊天角色 (' + IOT.getCharName() + ')', short: '当前:' + IOT.getCharName().slice(0, 6) }].concat(charsList.map(function (c) { return { value: c.avatar, label: '切换：' + c.name, short: c.name }; })),
      st.overrideCharAvatar || '', function (v) { st.overrideCharAvatar = v; IOT.data.saveSettings(); }, '角色切换'
    ));
    body.querySelector('#iot-c-userdd').appendChild(IOT.data.createSearchDropdown(
      [{ value: '', label: '跟随酒馆当前启用面具', short: '跟随当前面具' }].concat(personasList.map(function (p) { return { value: p.key, label: '面具：' + p.name, short: p.name }; })),
      st.overridePersonaKey || '', function (v) { st.overridePersonaKey = v; IOT.data.saveSettings(); }, '面具切换'
    ));

    var vcSlot = body.querySelector('#iot-tts-preset-vc');
    if (vcSlot) {
      var vPresets = [
        { value: 'tts-1::onyx', label: 'OpenAI · Onyx (低沉磁性男声)', short: '快捷选音色：点击切换' },
        { value: 'tts-1::echo', label: 'OpenAI · Echo (温润青年男声)', short: 'OpenAI · Echo 男声' },
        { value: 'tts-1::nova', label: 'OpenAI · Nova (清亮自然女声)', short: 'OpenAI · Nova 女声' },
        { value: 'tts-1::shimmer', label: 'OpenAI · Shimmer (温柔治愈女声)', short: 'OpenAI · Shimmer 女声' },
        { value: 'FunAudioLLM/CosyVoice2-0.5B::FunAudioLLM/CosyVoice2-0.5B:alex', label: '硅基流动 · Alex (沉稳中文男声)', short: '硅基 · Alex 男声' },
        { value: 'FunAudioLLM/CosyVoice2-0.5B::FunAudioLLM/CosyVoice2-0.5B:benjamin', label: '硅基流动 · Benjamin (低音男声)', short: '硅基 · Benjamin 男声' },
        { value: 'FunAudioLLM/CosyVoice2-0.5B::FunAudioLLM/CosyVoice2-0.5B:anna', label: '硅基流动 · Anna (温柔中文女声)', short: '硅基 · Anna 女声' }
      ];
      vcSlot.appendChild(IOT.data.createSearchDropdown(vPresets, '', function (val) {
        var sp = val.split('::');
        body.querySelector('#iot-tts-mod').value = sp[0];
        body.querySelector('#iot-tts-vc').value = sp[1];
      }, '快捷选择热门真人男女音色'));
    }

    function syncInputsToSettings() {
      st.activePresetName = body.querySelector('#iot-s-pname').value.trim() || st.activePresetName || '默认配置';
      st.apiUrl = body.querySelector('#iot-s-url').value.trim(); st.apiKey = body.querySelector('#iot-s-key').value.trim(); st.apiModel = body.querySelector('#iot-s-mod').value.trim();
      st.apiStream = !!body.querySelector('#iot-s-stream').checked; st.apiTimeout = Math.max(30, Number(body.querySelector('#iot-s-to').value) || 600);
      st.visionOn = !!body.querySelector('#iot-v-on').checked; st.visionUrl = body.querySelector('#iot-v-url').value.trim(); st.visionKey = body.querySelector('#iot-v-key').value.trim(); st.visionModel = body.querySelector('#iot-v-mod').value.trim();
      st.jbHeadOn = !!body.querySelector('#iot-jb-hon').checked; st.jbHead = body.querySelector('#iot-jb-h').value;
      st.jbTailOn = !!body.querySelector('#iot-jb-ton').checked; st.jbTail = body.querySelector('#iot-jb-t').value;
      st.prefillOn = !!body.querySelector('#iot-pf-on').checked; st.prefillText = body.querySelector('#iot-pf-txt').value;
      st.useHeMemory = !!body.querySelector('#iot-c-he').checked; st.useCharBio = !!body.querySelector('#iot-c-char').checked; st.useUserBio = !!body.querySelector('#iot-c-user').checked;
      st.recentFloors = IOT.clamp(Number(body.querySelector('#iot-c-fln').value) || 0, 0, 300); st.stripTags = body.querySelector('#iot-c-strip').value.trim();
      st.hideOtherFloats = !!body.querySelector('#iot-s-shield').checked; st.customNoiseUrl = body.querySelector('#iot-s-noiseurl').value.trim(); st.customMetingApi = body.querySelector('#iot-s-meting').value.trim();
      if (st.ttsProvider === 'openai' && body.querySelector('#iot-tts-url')) {
        st.ttsApiUrl = body.querySelector('#iot-tts-url').value.trim(); st.ttsApiKey = body.querySelector('#iot-tts-key').value.trim();
        st.ttsApiModel = body.querySelector('#iot-tts-mod').value.trim() || 'tts-1'; st.ttsApiVoice = body.querySelector('#iot-tts-vc').value.trim() || 'nova';
      }
      IOT.data.saveSettings();
    }

    body.querySelector('#iot-v-on').onchange = function (e) { body.querySelector('#iot-v-box').style.display = e.target.checked ? 'flex' : 'none'; syncInputsToSettings(); };
    body.querySelector('#iot-tts-p1').onclick = function () { syncInputsToSettings(); st.ttsProvider = 'system'; IOT.data.saveSettings(); renderSettingsTab(body); };
    body.querySelector('#iot-tts-p2').onclick = function () { syncInputsToSettings(); st.ttsProvider = 'openai'; IOT.data.saveSettings(); renderSettingsTab(body); };

    body.querySelector('#iot-s-psave').onclick = function () {
      var oldName = st.activePresetName; syncInputsToSettings(); var newName = st.activePresetName;
      var idx = presets.findIndex(function (p) { return p.name === oldName || p.name === newName; });
      var obj = { name: newName, url: st.apiUrl, key: st.apiKey, model: st.apiModel };
      if (idx >= 0) presets[idx] = obj; else presets.push(obj);
      st.apiPresets = presets; IOT.data.saveSettings(); renderSettingsTab(body); IOT.toast('已保存预设《' + newName + '》');
    };
    body.querySelector('#iot-s-pnew').onclick = function () {
      syncInputsToSettings(); var nm = '新预设 ' + (presets.length + 1);
      presets.push({ name: nm, url: st.apiUrl, key: st.apiKey, model: st.apiModel });
      st.activePresetName = nm; st.apiPresets = presets; IOT.data.saveSettings(); renderSettingsTab(body);
    };
    body.querySelector('#iot-s-pdel').onclick = function () {
      st.apiPresets = presets.filter(function (p) { return p.name !== st.activePresetName; });
      st.activePresetName = (st.apiPresets[0] && st.apiPresets[0].name) || '默认配置'; IOT.data.saveSettings(); renderSettingsTab(body);
    };

    body.querySelector('#iot-s-fetchm').onclick = async function () {
      var models = await IOT.data.fetchModelList(body.querySelector('#iot-s-url').value.trim(), body.querySelector('#iot-s-key').value.trim());
      if (!models.length) { IOT.toast('未拉取到模型，请检查 URL 与 Key'); return; }
      var slot = body.querySelector('#iot-s-mod-dd'); slot.style.display = 'block'; slot.innerHTML = '';
      slot.appendChild(IOT.data.createSearchDropdown(models.map(function (m) { return { value: m, label: m, short: '已选：' + m }; }), models[0], function (v) { body.querySelector('#iot-s-mod').value = v; syncInputsToSettings(); }, '选择模型'));
      body.querySelector('#iot-s-mod').value = models[0]; st.apiSource = 'custom'; syncInputsToSettings(); IOT.toast('拉取到 ' + models.length + ' 个模型');
    };
    body.querySelector('#iot-v-fetchm').onclick = async function () {
      var models = await IOT.data.fetchModelList(body.querySelector('#iot-v-url').value.trim(), body.querySelector('#iot-v-key').value.trim());
      if (!models.length) { IOT.toast('未拉取到识图模型'); return; }
      var slot = body.querySelector('#iot-v-mod-dd'); slot.style.display = 'block'; slot.innerHTML = '';
      slot.appendChild(IOT.data.createSearchDropdown(models.map(function (m) { return { value: m, label: m, short: '识图：' + m }; }), models[0], function (v) { body.querySelector('#iot-v-mod').value = v; syncInputsToSettings(); }, '识图模型'));
      body.querySelector('#iot-v-mod').value = models[0]; syncInputsToSettings();
    };

    body.querySelector('#iot-jb-abs-h').onclick = function () { openStPresetPickerModal('head', function (c, n) { body.querySelector('#iot-jb-h').value = c; body.querySelector('#iot-jb-hon').checked = true; syncInputsToSettings(); IOT.toast('已吸取《' + n + '》'); }); };
    body.querySelector('#iot-jb-abs-t').onclick = function () { openStPresetPickerModal('tail', function (c, n) { body.querySelector('#iot-jb-t').value = c; body.querySelector('#iot-jb-ton').checked = true; syncInputsToSettings(); IOT.toast('已吸取《' + n + '》'); }); };
    body.querySelector('#iot-c-pr').onclick = function () { syncInputsToSettings(); openStPresetPickerModal('extra', function () { renderSettingsTab(body); }); };
    body.querySelector('#iot-c-wb').onclick = function () { syncInputsToSettings(); openWorldBookSelectorModal(); };

    var flR = body.querySelector('#iot-c-flr'), flN = body.querySelector('#iot-c-fln');
    flR.oninput = function () { flN.value = flR.value; }; flN.oninput = function () { flR.value = Math.min(150, Number(flN.value) || 0); };

    body.querySelector('#iot-s-fadd').onclick = async function () {
      var nm = body.querySelector('#iot-s-fn').value.trim(), u = body.querySelector('#iot-s-fu').value.trim();
      IOT.toast((await IOT.data.addUserFont(nm, u)) ? ('字库《' + nm + '》已启用') : '请填简称与有效编号/链接');
    };
    body.querySelector('#iot-s-saveall').onclick = function () { syncInputsToSettings(); IOT.toast('全部设置已保存生效！'); };
    body.querySelector('#iot-s-rfab').onclick = IOT.resetFabPos;
    body.querySelector('#iot-s-exp').onclick = function () {
      var blob = new Blob([JSON.stringify({ plugin: 'InkOfTime', version: IOT.VERSION, items: IOT.data.getVault(), studios: IOT.data.getStudios(), musicAlbums: IOT.data.getMusicAlbums() }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'InkOfTime_v2.3_Backup.json'; a.click();
    };
    body.querySelector('#iot-s-imp').onclick = function () { body.querySelector('#iot-s-imp-file').click(); };
    body.querySelector('#iot-s-imp-file').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      var rd = new FileReader();
      rd.onload = async function () {
        try {
          var p = JSON.parse(String(rd.result || '')), arr = Array.isArray(p) ? p : (p.items || p.bookmarks || p.favorites || []);
          var cur = IOT.data.getVault(), seen = {}, n = 0; cur.forEach(function (x) { seen[x.id] = true; });
          arr.forEach(function (r, i) {
            var id = r.id || ('imp_' + Date.now() + '_' + i); if (seen[id]) return;
            var txt = r.text || r.mes || r.content || '';
            cur.push({ id: id, type: r.type || 'quote', title: r.title || txt.slice(0, 16) || '导入藏笺', note: r.note || '', charName: r.charName || r.character || r.name || '外部导入', speaker: r.speaker || r.name || '', chatId: r.chatId || '', mesId: String(r.mesId || r.mesid || ''), collection: r.collection || '默认合集', tags: r.tags || ['搬家'], text: txt, rawMes: r.rawMes || txt, frozenHtml: r.frozenHtml || '', createdAt: r.createdAt || Date.now() });
            n++;
          });
          if (Array.isArray(p.studios)) await IOT.data.saveStudiosAsync(p.studios.concat(IOT.data.getStudios()));
          if (Array.isArray(p.musicAlbums)) await IOT.data.saveMusicAlbumsAsync(p.musicAlbums);
          await IOT.data.saveVaultAsync(cur); IOT.toast('新导入 ' + n + ' 条藏笺');
        } catch (_) { IOT.toast('JSON 解析失败'); }
      };
      rd.readAsText(f);
    };
    body.querySelector('#iot-s-slice').onclick = function () { body.querySelector('#iot-s-slice-file').click(); };
    body.querySelector('#iot-s-slice-file').onchange = async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      await IOT.data.sliceSixGridSpriteSheetToIconsJs(f); IOT.toast('新版 iot_icons.js 已生成！');
    };
  }

  /* 5. 总馆外壳挂载 */
  function renderHubBody() {
    var body = document.getElementById('iot-hub-body'); if (!body) return;
    Array.prototype.forEach.call(document.querySelectorAll('#iot-hub-dock [data-htab]'), function (b) { b.classList.toggle('is-on', b.getAttribute('data-htab') === hubTab); });
    if (hubTab === 'vault') renderVaultTab(body);
    else if (hubTab === 'studios') renderStudiosTab(body);
    else if (hubTab === 'play') renderPlayTab(body);
    else renderSettingsTab(body);
  }

  function mountHubShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-hub-overlay')) return;
    var ov = document.createElement('div'); ov.id = 'iot-hub-overlay'; ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div class="iot-topbar-38">' +
        '<div style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:700;color:var(--iot-accent);">' + IOT.svg('nib', 16) + '<span>时光之墨</span><span style="font-size:10.5px;opacity:0.75;">v' + IOT.VERSION + '</span></div>' +
        '<div style="display:flex;align-items:center;gap:6px;"><div id="iot-hub-theme-slot" style="width:132px;"></div><button type="button" class="iot-ic-btn" id="iot-hub-close">' + IOT.svg('close', 16) + '</button></div></div>' +
      '<div id="iot-hub-body" style="flex:1;overflow-y:auto;padding:12px;-webkit-overflow-scrolling:touch;"></div>' +
      '<div class="iot-dock-wrap"><div class="iot-dock-main" id="iot-hub-dock">' +
        '<button type="button" class="iot-dock-item is-on" data-htab="vault">' + IOT.svg('book', 16) + '<span>藏笺馆</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="studios">' + IOT.svg('layout', 16) + '<span>手账集</span></button>' +
        '<button type="button" class="iot-dock-item" id="iot-hub-go-modes"><span style="width:30px;height:30px;border-radius:50%;background:var(--iot-accent);color:var(--iot-accent-text);display:flex;align-items:center;justify-content:center;">' + IOT.svg('plus', 17) + '</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="play">' + IOT.svg('sparkle', 16) + '<span>玩伴厅</span></button>' +
        '<button type="button" class="iot-dock-item" data-htab="settings">' + IOT.svg('settings', 16) + '<span>设置</span></button></div></div>';

    root.appendChild(ov);
    ov.querySelector('#iot-hub-theme-slot').appendChild(IOT.data.createSearchDropdown(
      IOT.data.UI_THEMES.map(function (t) { return { value: t.id, label: t.name, short: t.name.split('·')[1].trim(), swatch: t.fg }; }),
      IOT.settings.theme, function (v) { IOT.data.applyTheme(v); if (hubTab === 'play') setTimeout(renderHubBody, 30); }, '主题'
    ));

    ov.querySelector('#iot-hub-close').onclick = function () { ov.classList.remove('is-open'); };
    ov.querySelector('#iot-hub-go-modes').onclick = openQuickModeLauncher;
    ov.querySelector('#iot-hub-dock').addEventListener('click', function (e) { var b = e.target.closest('[data-htab]'); if (b) { hubTab = b.getAttribute('data-htab'); renderHubBody(); } });

    ov.querySelector('#iot-hub-body').addEventListener('click', async function (e) {
      var vo = e.target.closest('[data-vc-open]'); if (vo) { openClipViewer(vo.getAttribute('data-vc-open')); return; }
      var vr = e.target.closest('[data-vc-read]'); if (vr) { ov.classList.remove('is-open'); IOT.reader.openReader(vr.getAttribute('data-vc-read')); return; }
      var vd = e.target.closest('[data-vc-del]'); if (vd) { var id = vd.getAttribute('data-vc-del'); await IOT.data.saveVaultAsync(IOT.data.getVault().filter(function (x) { return x.id !== id; })); renderHubBody(); return; }
      var so = e.target.closest('[data-st-open]'); if (so) { ov.classList.remove('is-open'); IOT.canvas.openStudio(so.getAttribute('data-st-open')); return; }
      var sd = e.target.closest('[data-st-del]'); if (sd) { var sid = sd.getAttribute('data-st-del'); await IOT.data.saveStudiosAsync(IOT.data.getStudios().filter(function (x) { return x.id !== sid; })); renderHubBody(); return; }
      var pl = e.target.closest('[data-play]'); if (pl && IOT.games) { IOT.games.openGame(pl.getAttribute('data-play')); return; }
      var bp = e.target.closest('[data-bpos]');
      if (bp) {
        IOT.settings.floorBarPos = bp.getAttribute('data-bpos'); IOT.data.saveSettings();
        if (IOT.brush && IOT.brush.applyFloorBarPos) IOT.brush.applyFloorBarPos(IOT.settings.floorBarPos);
        renderHubBody(); IOT.toast('画笔栏已设为：' + bp.textContent); return;
      }
      var fm = e.target.closest('[data-free-m]'); if (fm && IOT.brush) { IOT.brush.clearFloor(fm.getAttribute('data-free-m')); renderHubBody(); }
    });
  }

  function openHub(tab) { mountHubShell(); if (tab) hubTab = tab; document.getElementById('iot-hub-overlay').classList.add('is-open'); renderHubBody(); }

  IOT.vault = { init: mountHubShell, openHub: openHub, refresh: renderHubBody, openFloorCutter: openFloorCutter, showImageModal: showImageModal };

})();
