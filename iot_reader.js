(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var state = {
    open: false,
    pip: false,
    chrome: false,
    drawer: '',       // '' | settings | toc | reply | chat
    setTab: 'color',  // color | typo | bg | music | source
    rawCssMode: false,
    showCot: false,
    sourceType: 'chat', // chat | book | he_shelf
    sourceId: '',
    chapters: [],
    chapIdx: 0,
    pages: [[]],
    pageIdx: 0,
    customPal: null,
    wallpaper: '',
    audioUrl: '',
    audioName: '',
    playing: false
  };

  var fxAnimId = 0;
  var fxParticles = [];
  var audioEl = null;

  function getPal() {
    var pid = (IOT.settings && IOT.settings.readerPalette) || 'warm_book';
    if (pid === 'custom_live' && state.customPal) return state.customPal;
    return IOT.data.PAPER_PALETTES.find(function (p) { return p.id === pid; }) || IOT.data.PAPER_PALETTES[1];
  }

  /* 1. 正文净化（剥离思维链与隐藏代码标签，保留 ··· 按需展开）与章节提取 */
  function parseCleanFloor(rawStr) {
    var s = String(rawStr || '');
    var cots = [];
    s = s.replace(/<(think|thinking)>([\s\S]*?)<\/\1>/gi, function (_, _t, inner) {
      if (inner && inner.trim()) cots.push(inner.trim());
      return '';
    });
    s = s.replace(/<details[\s\S]*?<\/details>/gi, function (m) {
      var cleanM = m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (cleanM) cots.push(cleanM);
      return '';
    });
    var titleHint = '';
    var tm = s.match(/\[(?:Title\vert{}Time\vert{}Loc)\Vert{}([^\]]+)\]/i);
    if (tm && tm[1]) titleHint = tm[1].replace(/\|/g, ' · ').trim();
    s = s.replace(/\[(?:Title\vert{}Seq\vert{}Time\vert{}Loc\vert{}Card\vert{}Quote\vert{}Bg\vert{}Music\vert{}Status)[^\]]*\]/gi, '');
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
    var paras = s.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
    if (!titleHint && paras.length) titleHint = paras[0].slice(0, 26);
    return { title: titleHint || '无题段落', paras: paras, cot: cots.join('\n---\n') };
  }

  function syncRawChatCssMirror() {
    var sid = 'iot-rd-css-mirror';
    var st = document.getElementById(sid);
    if (!st) { st = document.createElement('style'); st.id = sid; document.head.appendChild(st); }
    var rules = [];
    Array.prototype.forEach.call(document.querySelectorAll('style'), function (tag) {
      if (tag.id === sid) return;
      var t = tag.textContent || '';
      if (t.indexOf('#chat') >= 0) rules.push(t.replace(/#chat(?=\s+[.#a-zA-Z\[*>])/g, '.iot-rd-raw-mirror'));
    });
    st.textContent = rules.join('\n');
  }

  function loadChaptersFromSource() {
    state.chapters = [];
    if (state.sourceType === 'book') {
      var book = IOT.data.getBooks().find(function (b) { return b.id === state.sourceId; });
      if (book && Array.isArray(book.chapters)) state.chapters = book.chapters;
    } else if (state.sourceType === 'he_shelf') {
      var he = IOT.data.readHeartEchoMemoryBridge();
      var branch = he.shelf && he.shelf[state.sourceId];
      var msgs = (branch && (branch.messages || branch.chat || branch.items)) || [];
      if (Array.isArray(msgs)) {
        msgs.forEach(function (m, idx) {
          var parsed = parseCleanFloor(m.mes || m.content || m.text || '');
          if (!parsed.paras.length) return;
          state.chapters.push({ idx: state.chapters.length, mid: idx, speaker: m.name || '归档', title: parsed.title, paras: parsed.paras, cot: parsed.cot, rawHtml: '' });
        });
      }
    } else {
      var ctx = IOT.getCtx();
      var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
      chat.forEach(function (m, mid) {
        if (!m || m.is_system) return;
        var raw = String(m.mes || m.content || '');
        var parsed = parseCleanFloor(raw);
        var domMes = document.querySelector('#chat .mes[mesid="' + mid + '"] .mes_text');
        var rawHtml = '';
        if (domMes) {
          var cl = domMes.cloneNode(true);
          Array.prototype.forEach.call(cl.querySelectorAll('.iot-floor-canvas,.iot-washi-layer'), function (n) { n.remove(); });
          rawHtml = cl.innerHTML;
        } else if (typeof window.messageFormatting === 'function') {
          try { rawHtml = window.messageFormatting(raw, m.name, false, !!m.is_user, null, {}, false); } catch (_) { rawHtml = IOT.esc(raw); }
        }
        state.chapters.push({
          idx: state.chapters.length,
          mid: mid,
          isUser: !!m.is_user,
          speaker: m.name || (m.is_user ? '我' : IOT.getCharName()),
          title: parsed.title,
          paras: parsed.paras.length ? parsed.paras : ['（富文本楼层）'],
          cot: parsed.cot,
          rawHtml: rawHtml
        });
      });
    }
    if (!state.chapters.length) {
      state.chapters = [{ idx: 0, mid: 0, speaker: IOT.getCharName(), title: '暂无章节内容', paras: ['当前会话暂无可阅读楼层，也可在设置「书源」导入本地 TXT / MD 文档。'], cot: '', rawHtml: '' }];
    }
    state.chapIdx = IOT.clamp(state.chapIdx, 0, state.chapters.length - 1);
    rebuildPages();
  }

  function buildBalancedPages(allParas, maxWeight) {
    var limit = maxWeight || 620;
    if (!Array.isArray(allParas) || allParas.length <= 4) return [allParas || []];
    var pages = [], cur = [], w = 0;
    allParas.forEach(function (p, idx) {
      var pw = Math.max(55, String(p || '').length);
      if (w + pw > limit && cur.length >= 2) { pages.push(cur); cur = []; w = 0; }
      cur.push(p); w += pw;
      if (idx === allParas.length - 1 && cur.length) pages.push(cur);
    });
    return pages.length ? pages : [allParas];
  }

  function rebuildPages() {
    var ch = state.chapters[state.chapIdx];
    state.pages = ch ? buildBalancedPages(ch.paras, 580) : [[]];
    state.pageIdx = IOT.clamp(state.pageIdx, 0, state.pages.length - 1);
  }

  /* 2. 4 款景深微动效绘制器（落樱 / 蓬松纯白柔雪 / 细雨 / 暖白浮光微尘） */
  function drawSakuraPetal(c, sz, colHex, alpha, isDark) {
    c.beginPath(); c.moveTo(0, sz);
    c.bezierCurveTo(-sz * 0.84, sz * 0.42, -sz * 0.90, -sz * 0.58, -sz * 0.20, -sz);
    c.lineTo(0, -sz * 0.74); c.lineTo(sz * 0.20, -sz);
    c.bezierCurveTo(sz * 0.90, -sz * 0.58, sz * 0.84, sz * 0.42, 0, sz); c.closePath();
    var g = c.createRadialGradient(0, sz * 0.5, sz * 0.08, 0, 0, sz * 1.4);
    g.addColorStop(0, IOT.data.hexToRgbaStr(colHex, alpha));
    g.addColorStop(0.6, isDark ? 'rgba(255,230,238,' + (alpha * 0.5).toFixed(2) + ')' : IOT.data.hexToRgbaStr(colHex, alpha * 0.4));
    g.addColorStop(1, 'rgba(255,245,248,0.02)');
    c.fillStyle = g; c.fill();
  }

  function drawFluffySnow(c, p, isDark) {
    var r = p.sz; c.translate(p.x, p.y); c.rotate(p.rot);
    var a = p.alpha * (isDark ? 0.9 : 0.95);
    var g = c.createRadialGradient(-r * 0.15, -r * 0.15, r * 0.08, 0, 0, r * 1.25);
    g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(2) + ')');
    g.addColorStop(0.55, 'rgba(246,250,255,' + (a * 0.65).toFixed(2) + ')');
    g.addColorStop(1, 'rgba(240,246,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.25, 0, Math.PI * 2); c.fill();
  }

  function startOrStopFxLoop() {
    cancelAnimationFrame(fxAnimId);
    var cv = document.getElementById('iot-rd-fx-cv');
    var fx = (IOT.settings && IOT.settings.readerFx) || 'none';
    if (!cv || !state.open || state.pip || fx === 'none') {
      if (cv) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      return;
    }
    var w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    cv.width = w; cv.height = h;
    var count = fx === 'rain' ? 34 : 22;
    fxParticles = [];
    for (var i = 0; i < count; i++) {
      fxParticles.push({
        x: Math.random() * w, y: Math.random() * h,
        sz: fx === 'snow' ? (2.8 + Math.random() * 4.2) : (4 + Math.random() * 4.5),
        vx: (Math.random() - 0.35) * 0.6, vy: fx === 'rain' ? (7 + Math.random() * 5) : (0.5 + Math.random() * 0.9),
        rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.02,
        alpha: 0.28 + Math.random() * 0.42
      });
    }
    var c2d = cv.getContext('2d');
    function tick() {
      if (!state.open || state.pip || IOT.settings.readerFx !== fx) return;
      c2d.clearRect(0, 0, w, h);
      var pal = getPal();
      fxParticles.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > h + 16) { p.y = -12; p.x = Math.random() * w; }
        if (p.x > w + 16) p.x = -12; else if (p.x < -16) p.x = w + 12;
        c2d.save();
        if (fx === 'sakura') { c2d.translate(p.x, p.y); c2d.rotate(p.rot); drawSakuraPetal(c2d, p.sz, '#f29cb0', p.alpha, pal.dark); }
        else if (fx === 'snow') { drawFluffySnow(c2d, p, pal.dark); }
        else if (fx === 'rain') {
          c2d.strokeStyle = pal.dark ? 'rgba(200,220,245,0.22)' : 'rgba(90,115,145,0.22)';
          c2d.lineWidth = 1; c2d.beginPath(); c2d.moveTo(p.x, p.y); c2d.lineTo(p.x - 1.5, p.y + 13); c2d.stroke();
        } else if (fx === 'dust') {
          c2d.fillStyle = IOT.data.hexToRgbaStr(pal.accent, p.alpha * 0.55);
          c2d.beginPath(); c2d.arc(p.x, p.y, p.sz * 0.45, 0, Math.PI * 2); c2d.fill();
        }
        c2d.restore();
      });
      fxAnimId = requestAnimationFrame(tick);
    }
    tick();
  }

  /* 3. 阅读主视图渲染（书页精排 / 酒馆原CSS / 悬浮小窗同步） */
  function renderReaderStage() {
    var box = document.getElementById('iot-rd-overlay');
    var body = document.getElementById('iot-rd-content');
    if (!box || !body) return;
    var pal = getPal(), st = IOT.settings;
    var fObj = IOT.data.getFontById(st.readerFont || 'chuxia');
    IOT.data.ensureCloudFontLoaded(fObj.id);

    box.style.background = pal.paper;
    box.style.color = pal.text;
    var wpLayer = document.getElementById('iot-rd-wp');
    if (wpLayer) wpLayer.style.cssText = state.wallpaper ? ('position:absolute;inset:0;background:url("' + IOT.esc(state.wallpaper) + '") center/cover no-repeat;opacity:0.32;pointer-events:none;') : 'display:none;';

    var ch = state.chapters[state.chapIdx] || state.chapters[0];
    var topTitle = document.getElementById('iot-rd-top-title');
    if (topTitle) topTitle.textContent = (ch.mid !== undefined ? ('#' + ch.mid + ' · ') : '') + ch.title;

    var modeBtn = document.getElementById('iot-rd-css-btn');
    if (modeBtn) modeBtn.innerHTML = IOT.svg(state.rawCssMode ? 'layers' : 'reader', 13) + '<span>' + (state.rawCssMode ? '酒馆原CSS' : '书页精排') + '</span>';

    if (state.rawCssMode && ch.rawHtml) {
      syncRawChatCssMirror();
      body.className = 'iot-rd-raw-mirror';
      body.style.cssText = 'flex:1;overflow-y:auto;padding:18px ' + (st.readerMargin || 20) + 'px 54px;position:relative;z-index:2;-webkit-overflow-scrolling:touch;';
      body.innerHTML = '<div class="mes" is_user="' + (ch.isUser ? 'true' : 'false') + '"><div class="mes_text">' + ch.rawHtml + '</div></div>';
      return;
    }

    body.className = 'iot-stage-wrap';
    body.style.cssText = 'flex:1;overflow-y:auto;padding:26px ' + (st.readerMargin || 22) + 'px 56px;position:relative;z-index:2;--iot-ff:' + fObj.stack + ';--iot-title-ff:' + fObj.stack + ';-webkit-overflow-scrolling:touch;';

    var isPaged = st.readerPageMode === 'paged' && !state.pip;
    var parasToRender = isPaged ? (state.pages[state.pageIdx] || []) : ch.paras;

    var cotHtml = (state.showCot && ch.cot)
      ? ('<div style="margin-bottom:14px;padding:10px 12px;border-radius:8px;background:' + pal.mark + ';border:1px dashed ' + pal.border + ';font-size:12px;color:' + pal.sub + ';white-space:pre-wrap;">' + IOT.esc(ch.cot) + '</div>')
      : '';

    body.innerHTML =
      '<div class="iot-prose-zone" style="max-width:680px;margin:0 auto;">' +
        '<div class="iot-chrome-lock" style="color:' + pal.sub + ';margin-bottom:6px;display:flex;justify-content:space-between;">' +
          '<span>' + IOT.esc(ch.speaker || '') + (ch.mid !== undefined ? (' · #' + ch.mid + '楼') : '') + '</span>' +
          '<span>' + (state.chapIdx + 1) + ' / ' + state.chapters.length + (isPaged ? (' · 页 ' + (state.pageIdx + 1) + '/' + state.pages.length) : '') + '</span>' +
        '</div>' +
        '<div class="iot-prose-title" style="font-size:' + ((st.readerSize || 16) + 4) + 'px;color:' + pal.accent + ';font-weight:' + fObj.titleWeight + ';margin-bottom:16px;">' + IOT.esc(ch.title) + '</div>' +
        cotHtml +
        '<div style="font-size:' + (st.readerSize || 16) + 'px;line-height:' + (st.readerLineHeight || 1.9) + ';text-align:justify;">' +
          parasToRender.map(function (p) { return '<p style="margin:0 0 0.9em 0;text-indent:2em;">' + IOT.esc(p) + '</p>'; }).join('') +
        '</div>' +
        (!isPaged ? (
          '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:26px;padding-top:14px;border-top:1px solid ' + pal.border + ';">' +
            '<button type="button" class="iot-btn" data-nav="-1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">上一章</button>' +
            '<button type="button" class="iot-btn" data-nav="1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">下一章</button>' +
          '</div>'
        ) : '') +
      '</div>';
    body.scrollTop = 0;
  }

  function stepPageOrChapter(dir) {
    var isPaged = IOT.settings.readerPageMode === 'paged' && !state.pip && !state.rawCssMode;
    if (isPaged) {
      if (dir > 0 && state.pageIdx < state.pages.length - 1) { state.pageIdx++; renderReaderStage(); return; }
      if (dir < 0 && state.pageIdx > 0) { state.pageIdx--; renderReaderStage(); return; }
    }
    var nextChap = state.chapIdx + dir;
    if (nextChap < 0 || nextChap >= state.chapters.length) {
      IOT.toast(dir < 0 ? '已是第一章' : '已读至末尾（轻点底边可直发消息推进剧情）');
      return;
    }
    state.chapIdx = nextChap;
    rebuildPages();
    if (dir < 0 && isPaged) state.pageIdx = Math.max(0, state.pages.length - 1);
    renderReaderStage();
  }

  /* 4. 半屏抽屉：五栏阅读设置 / 章节目录 / 底边直发消息 / 伴读轻聊 */
  function renderDrawer() {
    var dr = document.getElementById('iot-rd-drawer');
    if (!dr) return;
    if (!state.drawer) { dr.style.display = 'none'; return; }
    dr.style.display = 'flex';
    var st = IOT.settings, pal = getPal();

    if (state.drawer === 'toc') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="font-size:13.5px;font-weight:700;color:var(--iot-accent);">章节与楼层目录 (' + state.chapters.length + ')</span>' +
          '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-toc-q" style="flex:1;" placeholder="搜标题/正文，或输 #楼层号 秒跳..."/>' +
          '<button type="button" class="iot-btn is-primary" id="iot-toc-go">跳转</button>' +
        '</div>' +
        '<div id="iot-toc-list" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:5px;max-height:48vh;"></div>';

      var listEl = dr.querySelector('#iot-toc-list');
      function paintToc(kw) {
        var q = String(kw || '').trim().toLowerCase();
        var floorNum = q.indexOf('#') === 0 ? Number(q.slice(1)) : NaN;
        var arr = state.chapters.filter(function (c) {
          if (!isNaN(floorNum)) return Number(c.mid) === floorNum;
          if (!q) return true;
          return (c.title + ' ' + c.paras.join(' ')).toLowerCase().indexOf(q) >= 0;
        });
        listEl.innerHTML = arr.map(function (c) {
          var on = c.idx === state.chapIdx;
          return '<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';">' +
            '<div data-jump-idx="' + c.idx + '" style="flex:1;min-width:0;cursor:pointer;">' +
              '<div style="font-size:11px;color:var(--iot-accent);">第 ' + (c.idx + 1) + ' 节' + (c.mid !== undefined ? (' · #' + c.mid + '楼') : '') + ' · ' + IOT.esc(c.speaker || '') + '</div>' +
              '<div style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(c.title) + '</div>' +
            '</div>' +
            (c.mid !== undefined && state.sourceType === 'chat' ? '<button type="button" class="iot-ic-btn" data-star-mid="' + c.mid + '" title="按段裁切收藏">' + IOT.svg('bookmark', 14) + '</button>' : '') +
          '</div>';
        }).join('');
      }
      paintToc('');
      var inpQ = dr.querySelector('#iot-toc-q');
      inpQ.oninput = function () { paintToc(inpQ.value); };
      dr.querySelector('#iot-toc-go').onclick = function () {
        var v = inpQ.value.trim();
        var target = v.indexOf('#') === 0
          ? state.chapters.find(function (c) { return String(c.mid) === v.slice(1); })
          : state.chapters[Math.max(0, ( parseInt(v, 10) || 1 ) - 1)];
        if (target) { state.chapIdx = target.idx; rebuildPages(); state.drawer = ''; renderDrawer(); renderReaderStage(); }
      };
      listEl.onclick = function (e) {
        var stBtn = e.target.closest('[data-star-mid]');
        if (stBtn && IOT.vault && IOT.vault.openFloorCutter) {
          IOT.vault.openFloorCutter(stBtn.getAttribute('data-star-mid'));
          return;
        }
        var jp = e.target.closest('[data-jump-idx]');
        if (jp) { state.chapIdx = Number(jp.getAttribute('data-jump-idx')); rebuildPages(); state.drawer = ''; renderDrawer(); renderReaderStage(); }
      };

    } else if (state.drawer === 'reply') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">直发消息至酒馆聊天（免退出阅读）</span>' +
          '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-rd-direct-inp" style="flex:1;height:34px;" placeholder="写下回复推进新楼层剧情..."/>' +
          '<button type="button" class="iot-btn is-primary" id="iot-rd-direct-send" style="height:34px;">' + IOT.svg('send', 13) + '<span>发送</span></button>' +
        '</div>';
      dr.querySelector('#iot-rd-direct-send').onclick = function () {
        var txt = dr.querySelector('#iot-rd-direct-inp').value.trim();
        var stTa = document.getElementById('send_textarea');
        var stBtn = document.getElementById('send_but');
        if (!txt || !stTa || !stBtn) { IOT.toast('未找到酒馆发送框或内容为空'); return; }
        stTa.value = txt;
        stTa.dispatchEvent(new Event('input', { bubbles: true }));
        stBtn.click();
        state.drawer = ''; renderDrawer();
        IOT.toast('已发送至酒馆，新楼层生成后将自动同步至阅读器');
      };

    } else if (state.drawer === 'settings') {
      var tabs = [['color', '色彩'], ['typo', '排版'], ['bg', '背景'], ['music', '伴读'], ['source', '书源']];
      var subHtml = '';

      if (state.setTab === 'color') {
        subHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">' +
          IOT.data.PAPER_PALETTES.slice(0, 6).concat([IOT.data.PAPER_PALETTES[6], IOT.data.PAPER_PALETTES[8], IOT.data.PAPER_PALETTES[10]]).map(function (p) {
            var on = st.readerPalette === p.id;
            return '<button type="button" data-rpal="' + p.id + '" style="padding:10px 8px;border-radius:10px;background:' + p.paper + ';color:' + p.text + ';border:' + (on ? ('2px solid ' + p.accent) : ('1px solid ' + p.border)) + ';text-align:left;cursor:pointer;">' +
              '<div style="font-size:16px;font-weight:700;">Aa</div><div style="font-size:11px;opacity:0.8;">' + IOT.esc(p.short) + '</div>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;">' +
          '<span style="font-size:12px;color:var(--iot-text-sub);">自定义护眼纸色（自动配反差墨色）</span>' +
          '<button type="button" class="iot-btn" id="iot-rd-cwheel" data-open-cwheel="1">' + IOT.svg('palette', 13) + '<span>打开色环</span></button>' +
        '</div>';
      } else if (state.setTab === 'typo') {
        subHtml =
          '<div style="display:flex;align-items:center;justify-content:space-between;">' +
            '<span style="font-size:12px;">字号</span>' +
            '<div style="display:flex;align-items:center;gap:8px;"><button type="button" class="iot-btn" data-fs="-1">-</button><span>' + st.readerSize + 'px</span><button type="button" class="iot-btn" data-fs="1">+</button></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;">' +
            '<span style="font-size:12px;">行距</span>' +
            '<div style="display:flex;align-items:center;gap:8px;"><button type="button" class="iot-btn" data-lh="-0.1">-</button><span>' + Number(st.readerLineHeight).toFixed(1) + '</span><button type="button" class="iot-btn" data-lh="0.1">+</button></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<span style="font-size:12px;white-space:nowrap;">页边距</span>' +
            '<input type="range" class="iot-slim-range" id="iot-rd-mg" style="flex:1;" min="12" max="44" value="' + (st.readerMargin || 22) + '"/>' +
          '</div>' +
          '<div id="iot-rd-font-slot"></div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="iot-btn' + (st.readerPageMode !== 'paged' ? ' is-primary' : '') + '" data-pm="scroll" style="flex:1;">上下长卷滚动</button>' +
            '<button type="button" class="iot-btn' + (st.readerPageMode === 'paged' ? ' is-primary' : '') + '" data-pm="paged" style="flex:1;">左右平移翻页</button>' +
          '</div>';
      } else if (state.setTab === 'bg') {
        var fxs = [['none', '无动效'], ['sakura', '半透落樱'], ['snow', '蓬松柔雪'], ['rain', '微雨听风'], ['dust', '浮光微尘']];
        subHtml =
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            fxs.map(function (f) { return '<button type="button" class="iot-btn' + ((st.readerFx || 'none') === f[0] ? ' is-primary' : '') + '" data-rfx="' + f[0] + '">' + f[1] + '</button>'; }).join('') +
          '</div>' +
          '<div style="display:flex;gap:8px;padding-top:4px;">' +
            '<button type="button" class="iot-btn" id="iot-rd-up-wp">' + IOT.svg('upload', 13) + '<span>上传本地纸张壁纸</span></button>' +
            (state.wallpaper ? '<button type="button" class="iot-btn is-danger" id="iot-rd-clr-wp">清除壁纸</button>' : '') +
          '</div>';
      } else if (state.setTab === 'music') {
        subHtml =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<button type="button" class="iot-btn" id="iot-rd-up-aud">' + IOT.svg('music', 13) + '<span>选本地白噪音/音乐</span></button>' +
            (state.audioUrl ? ('<button type="button" class="iot-btn is-primary" id="iot-rd-play-aud">' + (state.playing ? '暂停：' : '播放：') + IOT.esc(state.audioName.slice(0, 10)) + '</button>') : '<span style="font-size:11.5px;color:var(--iot-text-sub);">纯本地零流量播放</span>') +
          '</div>' +
          '<div style="display:flex;gap:6px;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<input type="text" class="iot-input" id="iot-rd-chat-inp" style="flex:1;" placeholder="唤醒角色共读当前段落（不点发送 0 消耗）..."/>' +
            '<button type="button" class="iot-btn is-primary" id="iot-rd-chat-btn">伴读</button>' +
          '</div>' +
          '<div id="iot-rd-chat-out" style="font-size:12.5px;line-height:1.6;color:var(--iot-accent);"></div>';
      } else {
        var he = IOT.data.readHeartEchoMemoryBridge();
        var shelfKeys = he.available && he.shelf ? Object.keys(he.shelf) : [];
        var books = IOT.data.getBooks();
        subHtml =
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="iot-btn' + (state.sourceType === 'chat' ? ' is-primary' : '') + '" data-src-chat="1">当前聊天窗口</button>' +
            '<button type="button" class="iot-btn" id="iot-rd-imp-txt">' + IOT.svg('upload', 13) + '<span>导入 .txt / .md 书籍</span></button>' +
          '</div>' +
          (books.length ? ('<div style="display:flex;flex-wrap:wrap;gap:6px;">' + books.map(function (b) {
            return '<button type="button" class="iot-btn' + (state.sourceType === 'book' && state.sourceId === b.id ? ' is-primary' : '') + '" data-src-book="' + IOT.esc(b.id) + '">' + IOT.esc(b.title) + '</button>';
          }).join('') + '</div>') : '') +
          (shelfKeys.length ? ('<div style="font-size:11px;color:var(--iot-text-sub);">跨插件直读《心语回响》角色书架：</div><div style="display:flex;flex-wrap:wrap;gap:6px;">' + shelfKeys.slice(0, 8).map(function (k) {
            return '<button type="button" class="iot-btn' + (state.sourceType === 'he_shelf' && state.sourceId === k ? ' is-primary' : '') + '" data-src-he="' + IOT.esc(k) + '">' + IOT.esc(k) + '</button>';
          }).join('') + '</div>') : '');
      }

      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<div style="display:flex;gap:4px;background:var(--iot-input-bg);padding:3px;border-radius:8px;">' +
            tabs.map(function (t) { return '<button type="button" class="iot-btn' + (state.setTab === t[0] ? ' is-primary' : '') + '" data-stab="' + t[0] + '" style="height:25px;border:0;">' + t[1] + '</button>'; }).join('') +
          '</div>' +
          '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        subHtml;

      var fSlot = dr.querySelector('#iot-rd-font-slot');
      if (fSlot) {
        fSlot.appendChild(IOT.data.createSearchDropdown(
          IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '字库：' + f.name, fontStack: f.stack }; }),
          st.readerFont, function (v) { st.readerFont = v; IOT.data.saveSettings(); renderReaderStage(); }, '字库', true
        ));
      }
      var mg = dr.querySelector('#iot-rd-mg');
      if (mg) mg.oninput = function () { st.readerMargin = Number(mg.value); IOT.data.saveSettings(); renderReaderStage(); };
      var cw = dr.querySelector('#iot-rd-cwheel');
      if (cw) cw.onclick = function (e) {
        e.stopPropagation();
        IOT.brush.openColorWheel(cw, pal.paper, function (hx) {
          st.readerPalette = 'custom_live';
          state.customPal = IOT.data.buildSmartPaletteFromPaperHex(hx, state.customPal, 'paper', hx);
          IOT.data.saveSettings(); renderReaderStage();
        });
      };
      var wpBtn = dr.querySelector('#iot-rd-up-wp');
      if (wpBtn) wpBtn.onclick = function () { document.getElementById('iot-rd-wp-file').click(); };
      var wpClr = dr.querySelector('#iot-rd-clr-wp');
      if (wpClr) wpClr.onclick = function () { state.wallpaper = ''; renderReaderStage(); renderDrawer(); };
      var audBtn = dr.querySelector('#iot-rd-up-aud');
      if (audBtn) audBtn.onclick = function () { document.getElementById('iot-rd-aud-file').click(); };
      var playBtn = dr.querySelector('#iot-rd-play-aud');
      if (playBtn) playBtn.onclick = function () {
        if (!audioEl) return;
        if (state.playing) { audioEl.pause(); state.playing = false; } else { audioEl.play(); state.playing = true; }
        renderDrawer();
      };
      var chatBtn = dr.querySelector('#iot-rd-chat-btn');
      if (chatBtn) chatBtn.onclick = async function () {
        var q = dr.querySelector('#iot-rd-chat-inp').value.trim() || '陪我聊聊这一段剧情或知识点吧。';
        var out = dr.querySelector('#iot-rd-chat-out');
        var ch = state.chapters[state.chapIdx];
        var he = IOT.data.readHeartEchoMemoryBridge();
        out.textContent = IOT.getCharName() + ' 正在伴读思考...';
        var sys = '你是 ' + IOT.getCharName() + '，正与用户并肩共读一页书卷。请用你的人设口吻专注回应当前段落内容（80字内），禁止催促睡觉或说无关日常套话。' +
          (he.available && he.charBio ? ('\n人设：' + he.charBio.slice(0, 500)) : '') +
          (he.available && he.memoryText ? ('\n记忆：' + he.memoryText.slice(0, 600)) : '');
        var ans = await IOT.data.askLLM(sys, '【共读段落】：\n' + ch.paras.join('\n').slice(0, 900) + '\n\n【用户说】：' + q);
        out.textContent = ans ? (IOT.getCharName() + '：「' + ans.trim() + '」') : '';
      };
      var impTxt = dr.querySelector('#iot-rd-imp-txt');
      if (impTxt) impTxt.onclick = function () { document.getElementById('iot-rd-txt-file').click(); };
    }

    dr.onclick = function (e) {
      if (e.target.closest('[data-close-dr]')) { state.drawer = ''; renderDrawer(); return; }
      var sb = e.target.closest('[data-stab]');
      if (sb) { state.setTab = sb.getAttribute('data-stab'); renderDrawer(); return; }
      var rp = e.target.closest('[data-rpal]');
      if (rp) { st.readerPalette = rp.getAttribute('data-rpal'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var fs = e.target.closest('[data-fs]');
      if (fs) { st.readerSize = IOT.clamp((st.readerSize || 16) + Number(fs.getAttribute('data-fs')), 12, 26); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var lh = e.target.closest('[data-lh]');
      if (lh) { st.readerLineHeight = IOT.clamp(Number(((st.readerLineHeight || 1.9) + Number(lh.getAttribute('data-lh'))).toFixed(1)), 1.4, 2.6); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var pm = e.target.closest('[data-pm]');
      if (pm) { st.readerPageMode = pm.getAttribute('data-pm'); IOT.data.saveSettings(); rebuildPages(); renderReaderStage(); renderDrawer(); return; }
      var rfx = e.target.closest('[data-rfx]');
      if (rfx) { st.readerFx = rfx.getAttribute('data-rfx'); IOT.data.saveSettings(); startOrStopFxLoop(); renderDrawer(); return; }
      if (e.target.closest('[data-src-chat]')) { state.sourceType = 'chat'; state.chapIdx = Math.max(0, state.chapters.length - 1); loadChaptersFromSource(); renderReaderStage(); renderDrawer(); return; }
      var bk = e.target.closest('[data-src-book]');
      if (bk) { state.sourceType = 'book'; state.sourceId = bk.getAttribute('data-src-book'); state.chapIdx = 0; loadChaptersFromSource(); renderReaderStage(); renderDrawer(); return; }
      var sh = e.target.closest('[data-src-he]');
      if (sh) { state.sourceType = 'he_shelf'; state.sourceId = sh.getAttribute('data-src-he'); state.chapIdx = 0; loadChaptersFromSource(); renderReaderStage(); renderDrawer(); }
    };
  }

  /* 5. 挂载全屏/悬浮小窗双态外壳与手势热区 */
  function applyPipGeometry(ov) {
    if (state.pip) {
      ov.style.cssText = 'position:fixed;right:12px;top:72px;left:auto;bottom:auto;width:300px;height:410px;border-radius:14px;border:1.5px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);overflow:hidden;display:flex;flex-direction:column;pointer-events:auto;z-index:2000015;';
    } else {
      ov.style.cssText = '';
    }
    var pipHandle = document.getElementById('iot-rd-pip-resize');
    if (pipHandle) pipHandle.style.display = state.pip ? 'block' : 'none';
    var topbar = document.getElementById('iot-rd-topbar');
    if (topbar) topbar.style.display = (state.chrome || state.pip) ? 'flex' : 'none';
    startOrStopFxLoop();
  }

  function mountReaderShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-rd-overlay')) return;
    var ov = document.createElement('div');
    ov.id = 'iot-rd-overlay';
    ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div id="iot-rd-wp"></div>' +
      '<canvas id="iot-rd-fx-cv" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;"></canvas>' +
      '<div class="iot-topbar-38" id="iot-rd-topbar" style="display:none;position:relative;z-index:5;touch-action:none;">' +
        '<div style="display:flex;align-items:center;gap:4px;min-width:0;flex:1;">' +
          '<button type="button" class="iot-ic-btn" data-rtop="close">' + IOT.svg('back', 17) + '</button>' +
          '<button type="button" class="iot-btn" data-rtop="toc" style="height:25px;padding:0 8px;">' + IOT.svg('list', 13) + '<span>目录</span></button>' +
          '<span id="iot-rd-top-title" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.85;"></span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:4px;">' +
          '<button type="button" class="iot-btn" id="iot-rd-css-btn" data-rtop="rawcss" style="height:25px;padding:0 8px;"></button>' +
          '<button type="button" class="iot-ic-btn" data-rtop="pip" title="悬浮小窗切换">' + IOT.svg('pip', 15) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-rtop="cot" title="展开被折叠的思维链/状态栏">' + IOT.svg('more', 15) + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="iot-rd-content"></div>' +
      '<div id="iot-rd-drawer" style="display:none;position:absolute;left:0;right:0;bottom:0;z-index:10;background:var(--iot-panel);color:var(--iot-text);border-top:1.5px solid var(--iot-border-strong);border-radius:18px 18px 0 0;padding:14px;flex-direction:column;gap:10px;box-shadow:0 -10px 32px rgba(0,0,0,0.55);max-height:72vh;overflow-y:auto;"></div>' +
      '<div id="iot-rd-pip-resize" style="display:none;position:absolute;right:0;bottom:0;width:20px;height:20px;cursor:nwse-resize;z-index:12;background:linear-gradient(135deg,transparent 50%,var(--iot-accent) 50%);opacity:0.7;"></div>' +
      '<input type="file" id="iot-rd-txt-file" accept=".txt,.md" style="display:none;"/>' +
      '<input type="file" id="iot-rd-wp-file" accept="image/*" style="display:none;"/>' +
      '<input type="file" id="iot-rd-aud-file" accept="audio/*" style="display:none;"/>';

    root.appendChild(ov);

    /* 顶栏按钮与小窗拖拽 */
    var topbar = ov.querySelector('#iot-rd-topbar');
    topbar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rtop]');
      if (!b) return;
      var act = b.getAttribute('data-rtop');
      if (act === 'close') { state.open = false; state.pip = false; ov.classList.remove('is-open'); startOrStopFxLoop(); }
      else if (act === 'toc') { state.drawer = state.drawer === 'toc' ? '' : 'toc'; renderDrawer(); }
      else if (act === 'rawcss') { state.rawCssMode = !state.rawCssMode; renderReaderStage(); }
      else if (act === 'pip') { state.pip = !state.pip; state.drawer = ''; renderDrawer(); applyPipGeometry(ov); renderReaderStage(); }
      else if (act === 'cot') { state.showCot = !state.showCot; renderReaderStage(); IOT.toast(state.showCot ? '已展开本楼折叠思维链/状态注记' : '已隐藏思维链注记'); }
    });

    topbar.addEventListener('pointerdown', function (e) {
      if (!state.pip || e.target.closest('button')) return;
      var r = ov.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      try { topbar.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) {
        ov.style.right = 'auto';
        ov.style.left = IOT.clamp(r.left + ev.clientX - sx, 4, window.innerWidth - 160) + 'px';
        ov.style.top = IOT.clamp(r.top + ev.clientY - sy, 4, window.innerHeight - 100) + 'px';
      }
      function up() { topbar.removeEventListener('pointermove', mv); topbar.removeEventListener('pointerup', up); }
      topbar.addEventListener('pointermove', mv); topbar.addEventListener('pointerup', up);
    });

    var rz = ov.querySelector('#iot-rd-pip-resize');
    rz.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var r = ov.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      try { rz.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) {
        ov.style.width = IOT.clamp(r.width + ev.clientX - sx, 230, window.innerWidth - 16) + 'px';
        ov.style.height = IOT.clamp(r.height + ev.clientY - sy, 240, window.innerHeight - 24) + 'px';
      }
      function up() { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); }
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
    });

    /* 正文热区点击：顶区唤顶栏、底边唤直发输入框、左右边缘平移翻页、中央唤出五栏半屏设置抽屉 */
    var content = ov.querySelector('#iot-rd-content');
    content.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-nav]');
      if (nav) { stepPageOrChapter(Number(nav.getAttribute('data-nav'))); return; }
      if (window.getSelection && !window.getSelection().isCollapsed) return;
      if (state.drawer) { state.drawer = ''; renderDrawer(); return; }
      if (state.pip) return;

      var r = ov.getBoundingClientRect();
      var rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
      if (ry < 0.13) {
        state.chrome = !state.chrome;
        topbar.style.display = state.chrome ? 'flex' : 'none';
      } else if (ry > 0.88 && state.sourceType === 'chat') {
        state.drawer = 'reply'; renderDrawer();
      } else if (IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && rx < 0.24) {
        stepPageOrChapter(-1);
      } else if (IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && rx > 0.76) {
        stepPageOrChapter(1);
      } else {
        state.chrome = true; topbar.style.display = 'flex';
        state.drawer = 'settings'; renderDrawer();
      }
    });

    /* 导入 TXT/MD 书籍、壁纸、本地音频 */
    ov.querySelector('#iot-rd-txt-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      var reader = new FileReader();
      reader.onload = async function () {
        var raw = String(reader.result || '');
        var lines = raw.split(/\r?\n/);
        var chaps = [], cur = { idx: 0, title: f.name.replace(/\.[^.]+$/, ''), paras: [] };
        lines.forEach(function (ln) {
          var t = ln.trim(); if (!t) return;
          if (/^(第[零一二三四五六七八九十百千万0-9]+[章节回卷]|#{1,3}\s+)/.test(t) && cur.paras.length >= 2) {
            chaps.push(cur);
            cur = { idx: chaps.length, title: t.replace(/^#+\s*/, '').slice(0, 32), paras: [] };
          } else cur.paras.push(t);
        });
        if (cur.paras.length) chaps.push(cur);
        var bk = { id: 'bk_' + Date.now(), title: f.name.replace(/\.[^.]+$/, ''), chapters: chaps };
        var books = IOT.data.getBooks(); books.unshift(bk);
        await IOT.data.saveBooksAsync(books);
        state.sourceType = 'book'; state.sourceId = bk.id; state.chapIdx = 0;
        loadChaptersFromSource(); renderReaderStage(); renderDrawer();
        IOT.toast('已导入书籍《' + bk.title + '》共 ' + chaps.length + ' 章');
      };
      reader.readAsText(f);
    });

    ov.querySelector('#iot-rd-wp-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      state.wallpaper = await IOT.data.compressVisualFileToDataUrl(f, 1200, 0.88);
      renderReaderStage(); renderDrawer();
    });

    ov.querySelector('#iot-rd-aud-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      if (!audioEl) { audioEl = new Audio(); audioEl.loop = true; }
      state.audioUrl = URL.createObjectURL(f);
      state.audioName = f.name;
      audioEl.src = state.audioUrl; audioEl.play(); state.playing = true;
      renderDrawer();
    });

    try {
      var ctx = IOT.getCtx();
      var evSrc = (ctx && ctx.eventSource) || window.eventSource;
      var evTypes = (ctx && ctx.event_types) || window.event_types;
      var msgEvt = evTypes && (evTypes.MESSAGE_RECEIVED || evTypes.CHARACTER_MESSAGE_RENDERED);
      if (evSrc && msgEvt) {
        evSrc.on(msgEvt, function () {
          if (state.open && state.sourceType === 'chat') {
            var atEnd = state.chapIdx >= state.chapters.length - 1;
            loadChaptersFromSource();
            if (atEnd) { state.chapIdx = state.chapters.length - 1; rebuildPages(); }
            renderReaderStage();
          }
        });
      }
    } catch (_) {}
  }

  function openReader(jumpFloorMid) {
    mountReaderShell();
    state.open = true; state.drawer = '';
    if (jumpFloorMid !== undefined) state.sourceType = 'chat';
    loadChaptersFromSource();
    if (jumpFloorMid !== undefined) {
      var found = state.chapters.find(function (c) { return String(c.mid) === String(jumpFloorMid); });
      if (found) state.chapIdx = found.idx;
    } else if (state.sourceType === 'chat') {
      state.chapIdx = Math.max(0, state.chapters.length - 1);
    }
    rebuildPages();
    var ov = document.getElementById('iot-rd-overlay');
    ov.classList.add('is-open');
    applyPipGeometry(ov);
    renderReaderStage();
  }

  IOT.reader = {
    init: mountReaderShell,
    openReader: openReader
  };

})();
