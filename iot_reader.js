(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var state = {
    open: false,
    pip: false,
    chrome: false,
    drawer: '',        // '' | settings | toc | reply
    setTab: 'color',   // color | typo | bg | audio | source
    tocDetail: true,   // true=缩览上下文(搜词神器) | false=简略标题
    rawCssMode: false,
    showCot: false,
    sourceType: 'chat', // chat | branch | book
    sourceKey: '',
    branchMeta: null,  // { charName, avatar, chatFile }
    branchMsgs: [],
    chapters: [],
    chapIdx: 0,
    pages: [[]],
    pageIdx: 0,
    customPal: null,
    searchTracks: [],
    curTrackIdx: -1,
    playingMusic: false,
    speakingTts: false,
    browsingChar: null,
    browsingChats: []
  };

  var fxAnimId = 0, fxParticles = [];
  var musicAudio = null, stNativeAudio = null;

  function getPal() {
    var pid = (IOT.settings && IOT.settings.readerPalette) || 'warm_book';
    if (pid === 'custom_live' && state.customPal) return state.customPal;
    return IOT.data.PAPER_PALETTES.find(function (p) { return p.id === pid; }) || IOT.data.PAPER_PALETTES[1];
  }

  function getActiveWallpaperUrl() {
    var wid = IOT.settings && IOT.settings.activeWallpaperId;
    if (!wid) return '';
    var found = IOT.data.getWallpapers().find(function (w) { return w.id === wid; });
    return found ? found.url : '';
  }

  function detectTavernBgCss() {
    var targets = ['bg_custom', 'bg1', 'bg2'];
    for (var i = 0; i < targets.length; i++) {
      var el = document.getElementById(targets[i]);
      if (!el) continue;
      var bg = window.getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none') return bg;
    }
    return '';
  }

  /* 1. 正文净化、思维链提取与双引号台词独立高亮渲染 */
  function parseFloorMessage(rawStr) {
    var s = String(rawStr || '');
    var cots = [];
    s = s.replace(/<(think|thinking|reasoning|thought)>([\s\S]*?)<\/\1>/gi, function (_, _t, inner) {
      if (inner && inner.trim()) cots.push(inner.trim());
      return '';
    });
    var titleHint = '';
    var tm = s.match(/\[(?:Title\x7c\vert{}Time\x7c\vert{}Loc\x7c)([^\]]+)\]/i);
    if (tm && tm[1]) titleHint = tm[1].replace(/\x7c/g, ' · ').trim();

    s = IOT.data.cleanTextByStripTags(s);
    s = s.replace(/<details[\s\S]*?<\/details>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
    var paras = s.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
    if (!titleHint && paras.length) titleHint = paras[0].slice(0, 26);
    return { title: titleHint || '无题章节', paras: paras, cot: cots.join('\n---\n') };
  }

  function formatParagraphWithDialogue(escapedPara) {
    if (!IOT.settings || !IOT.settings.rdQuoteOn) return escapedPara;
    /* 匹配中文双引号 “...”、「...」、『...』 与成对直引号 &quot;...&quot; */
    return escapedPara
      .replace(/(“[^”]+”|「[^」]+」|『[^』]+』|&quot;[^&]+&quot;)/g, '<span class="iot-dialogue-span">$1</span>');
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
    for (var s = 0; s < document.styleSheets.length; s++) {
      try {
        var cRules = document.styleSheets[s].cssRules;
        for (var r = 0; r < cRules.length; r++) {
          var ct = cRules[r].cssText || '';
          if (ct.indexOf('#chat ') >= 0 || ct.indexOf('#chat>') >= 0) rules.push(ct.replace(/#chat(?=\s+[.#a-zA-Z\[*>])/g, '.iot-rd-raw-mirror'));
        }
      } catch (_) {}
    }
    st.textContent = rules.join('\n');
  }

  function activateClonedScripts(rootEl) {
    if (!rootEl) return;
    Array.prototype.forEach.call(rootEl.querySelectorAll('script'), function (oldS) {
      try {
        var ns = document.createElement('script');
        for (var a = 0; a < oldS.attributes.length; a++) ns.setAttribute(oldS.attributes[a].name, oldS.attributes[a].value);
        ns.textContent = oldS.textContent;
        oldS.parentNode.replaceChild(ns, oldS);
      } catch (_) {}
    });
  }

  /* 2. 跨源章节装载（当前聊天 / 其他角色与聊天分支 / 本地书籍）+ 阅读进度自动记忆 */
  function saveReadingProgress() {
    if (!IOT.settings || !state.open) return;
    var body = document.getElementById('iot-rd-content');
    IOT.settings.rdLastKey = state.sourceKey;
    IOT.settings.rdLastChap = state.chapIdx;
    IOT.settings.rdLastScroll = body ? Math.round(body.scrollTop) : 0;
    IOT.data.saveSettings();
  }

  function buildFullMesHtmlForChatFloor(m, mid, defaultAvatar) {
    var domMes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    if (domMes) {
      var cloneMes = domMes.cloneNode(true);
      Array.prototype.forEach.call(cloneMes.querySelectorAll('.iot-floor-canvas,.iot-washi-layer,.iot-fnote-layer,.mes_buttons'), function (n) { n.remove(); });
      var liveFrames = domMes.querySelectorAll('iframe'), cloneFrames = cloneMes.querySelectorAll('iframe');
      for (var f = 0; f < Math.min(liveFrames.length, cloneFrames.length); f++) {
        try {
          var doc = liveFrames[f].contentDocument;
          if (doc && doc.documentElement) cloneFrames[f].setAttribute('srcdoc', doc.documentElement.outerHTML);
        } catch (_) {}
      }
      return cloneMes.outerHTML;
    }
    var raw = String(m.mes || m.content || '');
    var formatted = raw;
    if (typeof window.messageFormatting === 'function') {
      try { formatted = window.messageFormatting(raw, m.name, false, !!m.is_user, mid); } catch (_) {}
    }
    var avSrc = m.is_user ? '/User Avatars/user-default.png' : (defaultAvatar ? ('/characters/' + encodeURIComponent(defaultAvatar)) : IOT.data.getActiveAvatarUrl());
    return '<div class="mes" mesid="' + mid + '" is_user="' + (m.is_user ? 'true' : 'false') + '" style="display:flex;gap:10px;align-items:flex-start;">' +
      (avSrc ? '<div class="avatar" style="width:42px;height:42px;border-radius:50%;overflow:hidden;flex-shrink:0;"><img src="' + IOT.esc(avSrc) + '" style="width:100%;height:100%;object-fit:cover;"/></div>' : '') +
      '<div class="mes_block" style="flex:1;min-width:0;"><div class="ch_name" style="font-weight:700;margin-bottom:4px;">' + IOT.esc(m.name || '') + '</div><div class="mes_text">' + formatted + '</div></div></div>';
  }

  function loadChaptersFromSource() {
    state.chapters = [];
    if (state.sourceType === 'book') {
      var book = IOT.data.getBooks().find(function (b) { return b.id === state.sourceKey; });
      if (book && Array.isArray(book.chapters)) state.chapters = book.chapters;
    } else if (state.sourceType === 'branch' && Array.isArray(state.branchMsgs)) {
      var bMeta = state.branchMeta || {};
      state.branchMsgs.forEach(function (m, idx) {
        if (!m || m.is_system) return;
        var raw = String(m.mes || m.content || '');
        var parsed = parseFloorMessage(raw);
        if (!parsed.paras.length && !raw.trim()) return;
        if (m.extra && m.extra.reasoning && !parsed.cot) parsed.cot = String(m.extra.reasoning);
        state.chapters.push({
          idx: state.chapters.length, mid: idx, isUser: !!m.is_user,
          speaker: m.name || (m.is_user ? '我' : (bMeta.charName || '角色')),
          title: parsed.title, paras: parsed.paras.length ? parsed.paras : ['（富文本楼层）'],
          cot: parsed.cot,
          fullMesHtml: buildFullMesHtmlForChatFloor(m, idx, bMeta.avatar)
        });
      });
    } else {
      state.sourceType = 'chat';
      state.sourceKey = 'chat_' + (IOT.getChatId() || 'live');
      var ctx = IOT.getCtx();
      var chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
      chat.forEach(function (m, mid) {
        if (!m || m.is_system) return;
        var raw = String(m.mes || m.content || '');
        var parsed = parseFloorMessage(raw);
        if (m.extra && m.extra.reasoning && !parsed.cot) parsed.cot = String(m.extra.reasoning);
        state.chapters.push({
          idx: state.chapters.length, mid: mid, isUser: !!m.is_user,
          speaker: m.name || (m.is_user ? '我' : IOT.getCharName()),
          title: parsed.title, paras: parsed.paras.length ? parsed.paras : ['（富文本楼层）'],
          cot: parsed.cot,
          fullMesHtml: buildFullMesHtmlForChatFloor(m, mid, '')
        });
      });
    }
    if (!state.chapters.length) {
      state.chapters = [{ idx: 0, mid: 0, speaker: IOT.getCharName(), title: '暂无章节内容', paras: ['当前会话暂无楼层，可在设置「书源」切换其他角色分支或导入 TXT/MD 书籍。'], cot: '', fullMesHtml: '' }];
    }
    state.chapIdx = IOT.clamp(state.chapIdx, 0, state.chapters.length - 1);
    rebuildPages();
  }

  function rebuildPages() {
    var ch = state.chapters[state.chapIdx];
    var allParas = (ch && ch.paras) || [];
    var limit = 560, pages = [], cur = [], w = 0;
    allParas.forEach(function (p, idx) {
      var pw = Math.max(52, String(p || '').length);
      if (w + pw > limit && cur.length >= 2) { pages.push(cur); cur = []; w = 0; }
      cur.push(p); w += pw;
      if (idx === allParas.length - 1 && cur.length) pages.push(cur);
    });
    state.pages = pages.length ? pages : [allParas];
    state.pageIdx = IOT.clamp(state.pageIdx, 0, state.pages.length - 1);
  }

  /* 3. 支持三模式改色的 4 款景深微动效 */
  function resolveFxColor(pal, fxKind) {
    var mode = (IOT.settings && IOT.settings.rdFxColorMode) || 'default';
    if (mode === 'accent') return pal.accent;
    if (mode === 'custom' && IOT.settings.rdFxCustomColor) return IOT.settings.rdFxCustomColor;
    if (fxKind === 'sakura') return '#f49db2';
    if (fxKind === 'snow') return '#ffffff';
    if (fxKind === 'rain') return pal.dark ? '#b8d0eb' : '#5e7a99';
    return pal.accent;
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
    fxParticles = [];
    var cnt = fx === 'rain' ? 36 : 22;
    for (var i = 0; i < cnt; i++) {
      fxParticles.push({
        x: Math.random() * w, y: Math.random() * h,
        sz: fx === 'snow' ? (2.6 + Math.random() * 4) : (4 + Math.random() * 4.5),
        vx: (Math.random() - 0.35) * 0.6, vy: fx === 'rain' ? (7 + Math.random() * 5) : (0.5 + Math.random() * 0.9),
        rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.02, alpha: 0.3 + Math.random() * 0.42
      });
    }
    var c2d = cv.getContext('2d');
    function tick() {
      if (!state.open || state.pip || IOT.settings.readerFx !== fx) return;
      c2d.clearRect(0, 0, w, h);
      var pal = getPal(), col = resolveFxColor(pal, fx);
      fxParticles.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > h + 14) { p.y = -10; p.x = Math.random() * w; }
        if (p.x > w + 14) p.x = -10; else if (p.x < -14) p.x = w + 10;
        c2d.save();
        if (fx === 'sakura') {
          c2d.translate(p.x, p.y); c2d.rotate(p.rot);
          var sz = p.sz;
          c2d.beginPath(); c2d.moveTo(0, sz);
          c2d.bezierCurveTo(-sz * 0.84, sz * 0.4, -sz * 0.9, -sz * 0.58, -sz * 0.2, -sz);
          c2d.lineTo(0, -sz * 0.72); c2d.lineTo(sz * 0.2, -sz);
          c2d.bezierCurveTo(sz * 0.9, -sz * 0.58, sz * 0.84, sz * 0.4, 0, sz); c2d.closePath();
          c2d.fillStyle = IOT.data.hexToRgbaStr(col, p.alpha); c2d.fill();
        } else if (fx === 'snow') {
          var g = c2d.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, p.sz * 1.25);
          g.addColorStop(0, IOT.data.hexToRgbaStr(col, p.alpha));
          g.addColorStop(1, IOT.data.hexToRgbaStr(col, 0));
          c2d.fillStyle = g; c2d.beginPath(); c2d.arc(p.x, p.y, p.sz * 1.25, 0, Math.PI * 2); c2d.fill();
        } else if (fx === 'rain') {
          c2d.strokeStyle = IOT.data.hexToRgbaStr(col, 0.28); c2d.lineWidth = 1.1;
          c2d.beginPath(); c2d.moveTo(p.x, p.y); c2d.lineTo(p.x - 1.5, p.y + 13); c2d.stroke();
        } else {
          c2d.fillStyle = IOT.data.hexToRgbaStr(col, p.alpha * 0.6);
          c2d.beginPath(); c2d.arc(p.x, p.y, p.sz * 0.45, 0, Math.PI * 2); c2d.fill();
        }
        c2d.restore();
      });
      fxAnimId = requestAnimationFrame(tick);
    }
    tick();
  }

  /* 4. TTS 听书引擎（支持只读双引号 / 读全文 + 优先播放酒馆楼层已生成的原生语音！） */
  function stopTts() {
    state.speakingTts = false;
    if (stNativeAudio) { try { stNativeAudio.pause(); } catch (_) {} stNativeAudio = null; }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (_) {} }
  }

  function toggleTtsReadCurrent() {
    if (state.speakingTts) { stopTts(); renderDrawer(); IOT.toast('已停止朗读'); return; }
    var ch = state.chapters[state.chapIdx];
    if (!ch) return;

    /* 优先检测当前楼层在酒馆 #chat 里是否已生成原生 TTS <audio> */
    if (state.sourceType === 'chat' && ch.mid !== undefined) {
      var domAudio = document.querySelector('#chat .mes[mesid="' + ch.mid + '"] audio[src]');
      if (domAudio && domAudio.src) {
        stNativeAudio = new Audio(domAudio.src);
        stNativeAudio.playbackRate = Number(IOT.settings.ttsRate) || 1.0;
        state.speakingTts = true;
        stNativeAudio.onended = function () { state.speakingTts = false; renderDrawer(); };
        stNativeAudio.play().catch(function () { state.speakingTts = false; });
        renderDrawer();
        IOT.toast('正在播放酒馆本楼已生成的原生 TTS 语音');
        return;
      }
    }

    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      IOT.toast('当前设备 WebView 未开启系统语音合成引擎');
      return;
    }
    var fullText = ch.paras.join('\n');
    var toRead = fullText;
    if (IOT.settings.ttsMode === 'quote') {
      var matches = fullText.match(/“[^”]+”|「[^」]+」|『[^』]+』|"[^"]+"/g);
      if (matches && matches.length) {
        toRead = matches.map(function (q) { return q.slice(1, -1); }).join('。');
      } else {
        IOT.toast('本层未检测到双引号对话，自动为您朗读全文');
      }
    }
    var utter = new SpeechSynthesisUtterance(toRead);
    utter.lang = 'zh-CN';
    utter.rate = Number(IOT.settings.ttsRate) || 1.0;
    state.speakingTts = true;
    utter.onend = function () { state.speakingTts = false; renderDrawer(); };
    utter.onerror = function () { state.speakingTts = false; renderDrawer(); };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    renderDrawer();
    IOT.toast(IOT.settings.ttsMode === 'quote' ? '开始朗读本楼双引号内台词' : '开始朗读本楼全文');
  }

  function playPlaylistTrack(idx) {
    var pl = IOT.data.getPlaylist();
    if (!pl.length) return;
    state.curTrackIdx = ((idx % pl.length) + pl.length) % pl.length;
    var tr = pl[state.curTrackIdx];
    if (!musicAudio) {
      musicAudio = new Audio();
      musicAudio.onended = function () { playPlaylistTrack(state.curTrackIdx + 1); };
      musicAudio.onerror = function () { IOT.toast('该曲目受版权限制或链接失效，自动跳至下一首'); playPlaylistTrack(state.curTrackIdx + 1); };
    }
    musicAudio.src = tr.url;
    musicAudio.play().then(function () {
      state.playingMusic = true;
      renderDrawer();
    }).catch(function () {
      state.playingMusic = false;
      IOT.toast('播放被拦截，请再点一次播放键');
    });
  }

  /* 5. 阅读主界面渲染（支持 Reeden 页眉页脚版框 / 双引号台词美化 / 酒馆原CSS毛玻璃透底+头像+思维链） */
  function buildReedenMetaSlot(slotType, ch, isPaged) {
    if (slotType === 'none') return '';
    if (slotType === 'chapter') return IOT.esc(ch.title.slice(0, 18));
    if (slotType === 'floor') return ch.mid !== undefined ? ('#' + ch.mid + ' 楼') : ('第 ' + (state.chapIdx + 1) + ' 节');
    if (slotType === 'char') return IOT.esc((state.branchMeta && state.branchMeta.charName) || ch.speaker || IOT.getCharName());
    if (slotType === 'progress') {
      var pct = Math.round(((state.chapIdx + 1) / Math.max(1, state.chapters.length)) * 100);
      return (isPaged ? ('页 ' + (state.pageIdx + 1) + '/' + state.pages.length + ' · ') : '') + pct + '%';
    }
    if (slotType === 'time') { var d = new Date(); return d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
    return '';
  }

  function renderReaderStage(restoreScrollPos) {
    var box = document.getElementById('iot-rd-overlay');
    var body = document.getElementById('iot-rd-content');
    if (!box || !body) return;
    var pal = getPal(), st = IOT.settings;
    var fObj = IOT.data.getFontById(st.readerFont || 'chuxia');
    var qfObj = IOT.data.getFontById(st.rdQuoteFont || 'kaiti');
    IOT.data.ensureCloudFontLoaded(fObj.id);
    if (st.rdQuoteOn) IOT.data.ensureCloudFontLoaded(qfObj.id);

    var ch = state.chapters[state.chapIdx] || state.chapters[0];
    var topTitle = document.getElementById('iot-rd-top-title');
    if (topTitle) topTitle.textContent = (ch.mid !== undefined ? ('#' + ch.mid + ' · ') : '') + ch.title;
    var modeBtn = document.getElementById('iot-rd-css-btn');
    if (modeBtn) modeBtn.innerHTML = IOT.svg(state.rawCssMode ? 'layers' : 'reader', 13) + '<span>' + (state.rawCssMode ? '酒馆原CSS' : '书页精排') + '</span>';

    var wpLayer = document.getElementById('iot-rd-wp');

    /* 模式 A：酒馆原 CSS 模式（自动同步酒馆背景图毛玻璃透底 + 完整带入头像 + 可点开思维链与尾部功能） */
    if (state.rawCssMode && ch.fullMesHtml) {
      syncRawChatCssMirror();
      var stBg = detectTavernBgCss();
      box.style.background = '#141418';
      box.style.color = 'var(--SmartThemeBodyColor, #eee)';
      if (wpLayer) {
        wpLayer.style.cssText = stBg
          ? ('position:absolute;inset:0;background-image:' + stBg + ';background-size:cover;background-position:center;opacity:0.48;pointer-events:none;z-index:0;')
          : 'display:none;';
      }
      body.className = 'iot-rd-raw-mirror';
      body.style.cssText = 'flex:1;overflow-y:auto;padding:18px ' + (st.readerMargin || 16) + 'px 56px;position:relative;z-index:2;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);-webkit-overflow-scrolling:touch;';
      var rawCotHtml = (state.showCot && ch.cot)
        ? ('<div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,0.45);border:1px dashed rgba(255,255,255,0.28);font-size:12px;color:#ccc;white-space:pre-wrap;">【思维链】\n' + IOT.esc(ch.cot) + '</div>')
        : '';
      body.innerHTML = rawCotHtml + ch.fullMesHtml +
        '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:22px;">' +
          '<button type="button" class="iot-btn" data-nav="-1" style="flex:1;">上一楼</button>' +
          '<button type="button" class="iot-btn" data-nav="1" style="flex:1;">下一楼</button>' +
        '</div>';
      activateClonedScripts(body);
      /* 若点开了右上角 ···，同步展开酒馆原生的 .mes_reasoning_details */
      if (state.showCot) {
        Array.prototype.forEach.call(body.querySelectorAll('details.mes_reasoning_details, .mes_reasoning details'), function (d) { d.setAttribute('open', 'open'); });
      }
      body.scrollTop = restoreScrollPos || 0;
      return;
    }

    /* 模式 B：番茄 / Reeden 高定书页精排模式 */
    box.style.background = pal.paper;
    box.style.color = pal.text;
    var userWp = getActiveWallpaperUrl();
    if (wpLayer) {
      wpLayer.style.cssText = userWp
        ? ('position:absolute;inset:0;background:url("' + IOT.esc(userWp) + '") center/cover no-repeat;opacity:0.32;pointer-events:none;z-index:0;')
        : 'display:none;';
    }

    var qCol = st.rdQuoteOn ? (st.rdQuoteColor || pal.accent) : pal.text;
    body.className = 'iot-stage-wrap';
    body.style.cssText = 'flex:1;overflow-y:auto;padding:16px ' + (st.readerMargin || 22) + 'px 20px;position:relative;z-index:2;display:flex;flex-direction:column;' +
      '--iot-ff:' + fObj.stack + ';--iot-title-ff:' + fObj.stack + ';--iot-quote-ff:' + qfObj.stack + ';--iot-quote-col:' + qCol + ';--iot-page-border:' + pal.border + ';-webkit-overflow-scrolling:touch;';

    var isPaged = st.readerPageMode === 'paged' && !state.pip;
    var parasToRender = isPaged ? (state.pages[state.pageIdx] || []) : ch.paras;
    var frameCls = st.readerFrame === 'single' ? ' iot-reeden-frame-single' : (st.readerFrame === 'double' ? ' iot-reeden-frame-double' : '');

    var cotHtml = (state.showCot && ch.cot)
      ? ('<div style="margin-bottom:14px;padding:10px 12px;border-radius:8px;background:' + pal.mark + ';border:1px dashed ' + pal.border + ';font-size:12px;color:' + pal.sub + ';white-space:pre-wrap;">' + IOT.esc(ch.cot) + '</div>')
      : '';

    body.innerHTML =
      '<div class="iot-chrome-lock" style="max-width:680px;width:100%;margin:0 auto 10px;display:flex;justify-content:space-between;color:' + pal.sub + ';">' +
        '<span>' + buildReedenMetaSlot(st.rdHeaderLeft || 'chapter', ch, isPaged) + '</span>' +
        '<span>' + buildReedenMetaSlot(st.rdHeaderRight || 'floor', ch, isPaged) + '</span>' +
      '</div>' +
      '<div class="iot-prose-zone' + frameCls + '" style="max-width:680px;width:100%;margin:0 auto;flex:1;">' +
        ((!isPaged || state.pageIdx === 0) ? ('<div class="iot-prose-title" style="font-size:' + ((st.readerSize || 16) + 4) + 'px;color:' + pal.accent + ';font-weight:' + fObj.titleWeight + ';margin-bottom:16px;">' + IOT.esc(ch.title) + '</div>') : '') +
        cotHtml +
        '<div style="font-size:' + (st.readerSize || 16) + 'px;line-height:' + (st.readerLineHeight || 1.9) + ';text-align:justify;">' +
          parasToRender.map(function (p) {
            return '<p style="margin:0 0 0.88em 0;text-indent:2em;">' + formatParagraphWithDialogue(IOT.esc(p)) + '</p>';
          }).join('') +
        '</div>' +
        (!isPaged ? (
          '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:24px;padding-top:14px;border-top:1px solid ' + pal.border + ';">' +
            '<button type="button" class="iot-btn" data-nav="-1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">上一章</button>' +
            '<button type="button" class="iot-btn" data-nav="1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">下一章</button>' +
          '</div>'
        ) : '') +
      '</div>' +
      '<div class="iot-chrome-lock" style="max-width:680px;width:100%;margin:10px auto 0;display:flex;justify-content:space-between;color:' + pal.sub + ';">' +
        '<span>' + buildReedenMetaSlot(st.rdFooterLeft || 'char', ch, isPaged) + '</span>' +
        '<span>' + (isPaged ? '左右划动或轻点边缘翻页 · ' : '双指轻点屏幕呼出菜单 · ') + buildReedenMetaSlot(st.rdFooterRight || 'progress', ch, isPaged) + '</span>' +
      '</div>';

    body.scrollTop = restoreScrollPos || 0;
  }

  function stepPageOrChapter(dir) {
    var isPaged = IOT.settings.readerPageMode === 'paged' && !state.pip && !state.rawCssMode;
    if (isPaged) {
      if (dir > 0 && state.pageIdx < state.pages.length - 1) { state.pageIdx++; renderReaderStage(0); saveReadingProgress(); return; }
      if (dir < 0 && state.pageIdx > 0) { state.pageIdx--; renderReaderStage(0); saveReadingProgress(); return; }
    }
    var nextChap = state.chapIdx + dir;
    if (nextChap < 0 || nextChap >= state.chapters.length) {
      IOT.toast(dir < 0 ? '已是第一章' : '已读至末尾（双指呼出菜单可直发消息推进剧情）');
      return;
    }
    state.chapIdx = nextChap;
    rebuildPages();
    state.pageIdx = (dir < 0 && isPaged) ? Math.max(0, state.pages.length - 1) : 0;
    renderReaderStage(0);
    saveReadingProgress();
  }

  /* 6. 聊天记录搜索器级「目录抽屉」（支持简略/缩览周边段落高亮 + 自动滚到当前阅读楼层！） */
  function buildKeywordSnippetHtml(fullText, keyword) {
    if (!keyword) return IOT.esc(fullText.slice(0, 78)) + (fullText.length > 78 ? '...' : '');
    var lower = fullText.toLowerCase(), q = keyword.toLowerCase();
    var idx = lower.indexOf(q);
    if (idx < 0) return IOT.esc(fullText.slice(0, 78));
    var start = Math.max(0, idx - 34);
    var end = Math.min(fullText.length, idx + keyword.length + 46);
    var prefix = (start > 0 ? '...' : '') + IOT.esc(fullText.slice(start, idx));
    var hit = '<mark style="background:var(--iot-accent);color:var(--iot-accent-text);padding:0 3px;border-radius:3px;font-weight:700;">' + IOT.esc(fullText.slice(idx, idx + keyword.length)) + '</mark>';
    var suffix = IOT.esc(fullText.slice(idx + keyword.length, end)) + (end < fullText.length ? '...' : '');
    return prefix + hit + suffix;
  }

  function renderDrawer() {
    var dr = document.getElementById('iot-rd-drawer');
    if (!dr) return;
    if (!state.drawer) { dr.style.display = 'none'; return; }
    dr.style.display = 'flex';
    var st = IOT.settings, pal = getPal();

    if (state.drawer === 'toc') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);">章节目录与记录搜索器 (' + state.chapters.length + ')</span>' +
          '<div style="display:flex;gap:5px;align-items:center;">' +
            '<button type="button" class="iot-btn' + (!state.tocDetail ? ' is-primary' : '') + '" id="iot-toc-m1" style="height:24px;font-size:11px;">简略</button>' +
            '<button type="button" class="iot-btn' + (state.tocDetail ? ' is-primary' : '') + '" id="iot-toc-m2" style="height:24px;font-size:11px;">缩览上下文</button>' +
            '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-toc-q" style="flex:1;" placeholder="🔍 搜剧情关键词看周边段落，或输 #楼层号..."/>' +
          '<button type="button" class="iot-btn" id="iot-toc-cur">定位当前</button>' +
        '</div>' +
        '<div id="iot-toc-list" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px;max-height:50vh;padding-right:2px;"></div>';

      var listEl = dr.querySelector('#iot-toc-list');
      var inpQ = dr.querySelector('#iot-toc-q');

      function paintToc(kw) {
        var q = String(kw || '').trim();
        var qLow = q.toLowerCase();
        var floorNum = q.indexOf('#') === 0 ? Number(q.slice(1)) : NaN;
        var arr = state.chapters.filter(function (c) {
          if (!isNaN(floorNum)) return Number(c.mid) === floorNum;
          if (!qLow) return true;
          return (c.title + '\n' + c.paras.join('\n')).toLowerCase().indexOf(qLow) >= 0;
        });

        listEl.innerHTML = arr.map(function (c) {
          var on = c.idx === state.chapIdx;
          var fullStr = c.paras.join(' ');
          return '<div data-toc-row="' + c.idx + '" style="padding:8px 10px;border-radius:9px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';display:flex;flex-direction:column;gap:5px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
              '<div style="min-width:0;flex:1;">' +
                '<span style="font-size:11px;color:var(--iot-accent);font-weight:700;">' + (c.mid !== undefined ? ('#' + c.mid + '楼') : ('第' + (c.idx + 1) + '章')) + ' · ' + IOT.esc(c.speaker || '') + '</span>' +
                '<div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(c.title) + '</div>' +
              '</div>' +
              '<div style="display:flex;gap:4px;flex-shrink:0;">' +
                '<button type="button" class="iot-btn is-primary" data-jump-idx="' + c.idx + '" style="height:24px;padding:0 8px;font-size:11px;">进入阅读</button>' +
                (c.mid !== undefined && state.sourceType === 'chat' ? '<button type="button" class="iot-ic-btn" data-star-mid="' + c.mid + '" style="width:24px;height:24px;" title="选段收藏">' + IOT.svg('bookmark', 13) + '</button>' : '') +
              '</div>' +
            '</div>' +
            ((state.tocDetail || q) ? ('<div style="font-size:11.5px;line-height:1.55;color:var(--iot-text-sub);background:var(--iot-input-bg);padding:6px 8px;border-radius:6px;">' + buildKeywordSnippetHtml(fullStr, q.indexOf('#') === 0 ? '' : q) + '</div>') : '') +
          '</div>';
        }).join('');
      }
      paintToc('');

      /* ★ 打开目录自动滚动到当前正在读的那一楼居中位置！ */
      var scrollToCurrent = function () {
        var curRow = listEl.querySelector('[data-toc-row="' + state.chapIdx + '"]');
        if (curRow && curRow.scrollIntoView) curRow.scrollIntoView({ block: 'center' });
      };
      requestAnimationFrame(scrollToCurrent);

      dr.querySelector('#iot-toc-cur').onclick = scrollToCurrent;
      dr.querySelector('#iot-toc-m1').onclick = function () { state.tocDetail = false; renderDrawer(); };
      dr.querySelector('#iot-toc-m2').onclick = function () { state.tocDetail = true; renderDrawer(); };
      inpQ.oninput = function () { paintToc(inpQ.value); };

      listEl.onclick = function (e) {
        var stBtn = e.target.closest('[data-star-mid]');
        if (stBtn && IOT.vault) {
          /* 从阅读器打开选段收藏，默认纯净文字选段（不强带涂鸦） */
          IOT.vault.openFloorCutter(stBtn.getAttribute('data-star-mid'), false);
          return;
        }
        var jp = e.target.closest('[data-jump-idx]');
        if (jp) {
          state.chapIdx = Number(jp.getAttribute('data-jump-idx'));
          rebuildPages(); state.pageIdx = 0; state.drawer = '';
          renderDrawer(); renderReaderStage(0); saveReadingProgress();
        }
      };

    } else if (state.drawer === 'reply') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">免退出阅读 · 直发消息至酒馆推进剧情</span>' +
          '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-rd-direct-inp" style="flex:1;height:34px;" placeholder="写下回复发送给酒馆..."/>' +
          '<button type="button" class="iot-btn is-primary" id="iot-rd-direct-send" style="height:34px;">' + IOT.svg('send', 13) + '<span>发送</span></button>' +
        '</div>';
      dr.querySelector('#iot-rd-direct-send').onclick = function () {
        var txt = dr.querySelector('#iot-rd-direct-inp').value.trim();
        var stTa = document.getElementById('send_textarea'), stBtn = document.getElementById('send_but');
        if (!txt || !stTa || !stBtn) { IOT.toast('未找到酒馆输入框或内容为空'); return; }
        stTa.value = txt; stTa.dispatchEvent(new Event('input', { bubbles: true })); stBtn.click();
        state.drawer = ''; renderDrawer();
        IOT.toast('已发送！新回复生成后将自动同步至阅读器');
      };

    } else if (state.drawer === 'settings') {
      var tabs = [['color', '色彩'], ['typo', '排版'], ['bg', '壁纸/动效'], ['audio', '听书/音乐'], ['source', '跨卡书源']];
      var subHtml = '';

      if (state.setTab === 'color') {
        subHtml = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;">' +
          IOT.data.PAPER_PALETTES.slice(0, 6).concat([IOT.data.PAPER_PALETTES[6], IOT.data.PAPER_PALETTES[8], IOT.data.PAPER_PALETTES[10]]).map(function (p) {
            var on = st.readerPalette === p.id;
            return '<button type="button" data-rpal="' + p.id + '" style="padding:9px 8px;border-radius:9px;background:' + p.paper + ';color:' + p.text + ';border:' + (on ? ('2px solid ' + p.accent) : ('1px solid ' + p.border)) + ';text-align:left;cursor:pointer;">' +
              '<div style="font-size:15px;font-weight:700;">Aa</div><div style="font-size:11px;opacity:0.82;">' + IOT.esc(p.short) + '</div></button>';
          }).join('') +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:4px;">' +
          '<span style="font-size:12px;color:var(--iot-text-sub);">三通道自定纸底 / 正文 / 强调色</span>' +
          '<button type="button" class="iot-btn" id="iot-rd-cwheel" data-open-cwheel="1">' + IOT.svg('palette', 13) + '<span>打开大色环</span></button>' +
        '</div>';

      } else if (state.setTab === 'typo') {
        subHtml =
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" class="iot-btn' + (st.readerPageMode !== 'paged' ? ' is-primary' : '') + '" data-pm="scroll" style="flex:1;">上下长卷滚动</button>' +
            '<button type="button" class="iot-btn' + (st.readerPageMode === 'paged' ? ' is-primary' : '') + '" data-pm="paged" style="flex:1;">左右划动/点边翻页</button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;">字号</span><div style="display:flex;align-items:center;gap:5px;"><button type="button" class="iot-btn" data-fs="-1">-</button><span>' + st.readerSize + '</span><button type="button" class="iot-btn" data-fs="1">+</button></div></div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;">行距</span><div style="display:flex;align-items:center;gap:5px;"><button type="button" class="iot-btn" data-lh="-0.1">-</button><span>' + Number(st.readerLineHeight).toFixed(1) + '</span><button type="button" class="iot-btn" data-lh="0.1">+</button></div></div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px;"><span style="font-size:12px;">正文字库</span><div id="iot-rd-font-slot" style="flex:1;"></div></div>' +
          /* 双引号内台词独立字体与颜色便捷开关 */
          '<div style="padding:8px 10px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;cursor:pointer;">' +
              '<span>双引号 “台词” 独立字体与颜色</span><input type="checkbox" id="iot-rd-qon" ' + (st.rdQuoteOn ? 'checked' : '') + '/>' +
            '</label>' +
            (st.rdQuoteOn ? (
              '<div style="display:flex;gap:6px;align-items:center;"><div id="iot-rd-qfont-slot" style="flex:1;"></div>' +
                '<button type="button" class="iot-btn" id="iot-rd-qcol" data-open-cwheel="1"><span style="width:12px;height:12px;border-radius:50%;background:' + (st.rdQuoteColor || pal.accent) + ';"></span><span>台词色</span></button></div>'
            ) : '') +
          '</div>' +
          /* Reeden 书页版框与页眉页脚 */
          '<div style="display:flex;gap:5px;align-items:center;font-size:11.5px;">' +
            '<span>Reeden 版框：</span>' +
            [['none', '无框'], ['single', '极简细框'], ['double', '古籍双栏']].map(function (fr) {
              return '<button type="button" class="iot-btn' + ((st.readerFrame || 'none') === fr[0] ? ' is-primary' : '') + '" data-rframe="' + fr[0] + '" style="height:24px;">' + fr[1] + '</button>';
            }).join('') +
          '</div>';

      } else if (state.setTab === 'bg') {
        var fxs = [['none', '无动效'], ['sakura', '半透落樱'], ['snow', '蓬松柔雪'], ['rain', '微雨听风'], ['dust', '浮光微尘']];
        var wps = IOT.data.getWallpapers();
        subHtml =
          '<div style="font-size:11.5px;color:var(--iot-text-sub);">景深微动效与色彩模式：</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            fxs.map(function (f) { return '<button type="button" class="iot-btn' + ((st.readerFx || 'none') === f[0] ? ' is-primary' : '') + '" data-rfx="' + f[0] + '">' + f[1] + '</button>'; }).join('') +
          '</div>' +
          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">' +
            [['default', '默认色'], ['accent', '随当前色卡'], ['custom', '自选动效色']].map(function (cm) {
              return '<button type="button" class="iot-btn' + ((st.rdFxColorMode || 'default') === cm[0] ? ' is-primary' : '') + '" data-fxcm="' + cm[0] + '" style="height:24px;font-size:11px;">' + cm[1] + '</button>';
            }).join('') +
            (st.rdFxColorMode === 'custom' ? '<button type="button" class="iot-btn" id="iot-fx-cpick" data-open-cwheel="1" style="height:24px;"><span style="width:12px;height:12px;border-radius:50%;background:' + (st.rdFxCustomColor || '#ff9ebb') + ';"></span><span>选色</span></button>' : '') +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--iot-border);">' +
            '<span style="font-size:11.5px;color:var(--iot-text-sub);">永久壁纸库（传一次永久留存 · 共 ' + wps.length + ' 张）</span>' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-btn is-primary" id="iot-rd-up-wp" style="height:25px;">+ 添加壁纸</button>' +
              (st.activeWallpaperId ? '<button type="button" class="iot-btn" id="iot-rd-off-wp" style="height:25px;">用纯色纸</button>' : '') +
            '</div>' +
          '</div>' +
          (wps.length ? (
            '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">' +
              wps.map(function (w) {
                var on = st.activeWallpaperId === w.id;
                return '<div style="position:relative;height:52px;border-radius:7px;overflow:hidden;border:' + (on ? '2px solid var(--iot-accent)' : '1px solid var(--iot-border)') + ';cursor:pointer;" data-pick-wp="' + IOT.esc(w.id) + '">' +
                  '<img src="' + w.url + '" style="width:100%;height:100%;object-fit:cover;"/>' +
                  '<span data-del-wp="' + IOT.esc(w.id) + '" style="position:absolute;right:2px;top:2px;background:rgba(0,0,0,0.65);color:#fff;font-size:10px;padding:1px 5px;border-radius:4px;">✕</span>' +
                '</div>';
              }).join('') +
            '</div>'
          ) : '');

      } else if (state.setTab === 'audio') {
        var pl = IOT.data.getPlaylist();
        var curTr = pl[state.curTrackIdx];
        var activeNoise = IOT.data.getActiveNoise();
        subHtml =
          /* 模块1：TTS 听书（支持只读双引号 + 优先播酒馆原生已生成语音） */
          '<div style="padding:8px 10px;border-radius:9px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<span style="font-size:12px;font-weight:700;color:var(--iot-accent);">TTS 听书（自动优先播酒馆原生已生成语音）</span>' +
              '<button type="button" class="iot-btn is-primary" id="iot-tts-play" style="height:25px;">' + IOT.svg('volume', 13) + '<span>' + (state.speakingTts ? '停止朗读' : '朗读本章') + '</span></button>' +
            '</div>' +
            '<div style="display:flex;gap:6px;align-items:center;">' +
              '<button type="button" class="iot-btn' + (st.ttsMode === 'quote' ? ' is-primary' : '') + '" data-ttsm="quote" style="height:24px;font-size:11px;">只读双引号台词</button>' +
              '<button type="button" class="iot-btn' + (st.ttsMode !== 'quote' ? ' is-primary' : '') + '" data-ttsm="full" style="height:24px;font-size:11px;">朗读全文</button>' +
              '<span style="font-size:11px;margin-left:auto;">语速</span>' +
              '<input type="range" class="iot-slim-range" id="iot-tts-rate" style="width:66px;" min="0.7" max="1.6" step="0.1" value="' + (st.ttsRate || 1.0) + '"/>' +
            '</div>' +
          '</div>' +

          /* 模块2：零流量白噪音 */
          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">' +
            '<span style="font-size:11.5px;color:var(--iot-text-sub);">白噪音：</span>' +
            [['rain', '夜雨敲窗'], ['fire', '壁炉篝火'], ['ocean', '深海潮汐']].map(function (ns) {
              return '<button type="button" class="iot-btn' + (activeNoise === ns[0] ? ' is-primary' : '') + '" data-noise="' + ns[0] + '" style="height:24px;font-size:11px;">' + ns[1] + '</button>';
            }).join('') +
          '</div>' +

          /* 模块3：免找音源直接搜歌 + 粘贴网易云歌单分享链接导入 */
          '<div style="padding:8px 10px;border-radius:9px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;">' +
              '<span style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (curTr ? ('正在播：' + IOT.esc(curTr.title + ' - ' + curTr.artist)) : ('我的常驻歌单 (' + pl.length + ' 首)')) + '</span>' +
              '<div style="display:flex;gap:4px;">' +
                '<button type="button" class="iot-btn" id="iot-m-prev" style="height:24px;padding:0 7px;">|◀</button>' +
                '<button type="button" class="iot-btn is-primary" id="iot-m-toggle" style="height:24px;padding:0 9px;">' + (state.playingMusic ? '暂停' : '播放') + '</button>' +
                '<button type="button" class="iot-btn" id="iot-m-next" style="height:24px;padding:0 7px;">▶|</button>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;gap:5px;">' +
              '<input type="text" class="iot-input" id="iot-m-kw" style="flex:1;" placeholder="直接搜歌名/歌手，或粘贴网易云歌单分享链接..."/>' +
              '<button type="button" class="iot-btn is-primary" id="iot-m-search">搜歌/导单</button>' +
            '</div>' +
            (state.searchTracks.length ? (
              '<div style="max-height:110px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;border-top:1px dashed var(--iot-border);padding-top:4px;">' +
                state.searchTracks.slice(0, 15).map(function (t, idx) {
                  return '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 4px;">' +
                    '<span data-play-search="' + idx + '" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;">' + IOT.esc(t.title + ' · ' + t.artist) + '</span>' +
                    '<button type="button" class="iot-btn" data-add-pl="' + idx + '" style="height:21px;padding:0 6px;">+歌单</button></div>';
                }).join('') +
              '</div>'
            ) : '') +
            (pl.length ? (
              '<div style="max-height:105px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;border-top:1px solid var(--iot-border);padding-top:4px;">' +
                pl.map(function (t, idx) {
                  return '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 4px;color:' + (idx === state.curTrackIdx ? 'var(--iot-accent)' : 'var(--iot-text)') + ';">' +
                    '<span data-play-pl="' + idx + '" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;">' + (idx + 1) + '. ' + IOT.esc(t.title + ' - ' + t.artist) + '</span>' +
                    '<span data-del-pl="' + idx + '" style="cursor:pointer;opacity:0.65;padding:0 4px;">✕</span></div>';
                }).join('') +
              '</div>'
            ) : '') +
          '</div>';

      } else {
        /* 跨角色与多聊天分支浏览器 + 本地 TXT/MD 书架 */
        var books = IOT.data.getBooks();
        subHtml =
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="iot-btn' + (state.sourceType === 'chat' ? ' is-primary' : '') + '" data-src-chat="1">当前活跃聊天窗口</button>' +
            '<button type="button" class="iot-btn" id="iot-src-browse-chars">' + IOT.svg('folder', 13) + '<span>浏览其他角色 & 分支窗口</span></button>' +
            '<button type="button" class="iot-btn" id="iot-rd-imp-txt">' + IOT.svg('upload', 13) + '<span>导入 TXT/MD</span></button>' +
          '</div>' +
          '<div id="iot-branch-browser" style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;"></div>' +
          (books.length ? (
            '<div style="font-size:11px;color:var(--iot-text-sub);">本地导入书架：</div><div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              books.map(function (b) {
                return '<button type="button" class="iot-btn' + (state.sourceType === 'book' && state.sourceKey === b.id ? ' is-primary' : '') + '" data-src-book="' + IOT.esc(b.id) + '">' + IOT.esc(b.title) + '</button>';
              }).join('') +
            '</div>'
          ) : '');
      }

      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
          '<div style="display:flex;gap:3px;background:var(--iot-input-bg);padding:3px;border-radius:8px;overflow-x:auto;scrollbar-width:none;">' +
            tabs.map(function (t) { return '<button type="button" class="iot-btn' + (state.setTab === t[0] ? ' is-primary' : '') + '" data-stab="' + t[0] + '" style="height:25px;border:0;font-size:11.5px;padding:0 8px;">' + t[1] + '</button>'; }).join('') +
          '</div>' +
          '<div style="display:flex;gap:4px;">' +
            (state.sourceType === 'chat' ? '<button type="button" class="iot-btn" id="iot-rd-open-reply" style="height:25px;font-size:11px;">回消息</button>' : '') +
            '<button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' + subHtml;

      var repBtn = dr.querySelector('#iot-rd-open-reply');
      if (repBtn) repBtn.onclick = function () { state.drawer = 'reply'; renderDrawer(); };

      var fSlot = dr.querySelector('#iot-rd-font-slot');
      if (fSlot) fSlot.appendChild(IOT.data.createSearchDropdown(
        IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }),
        st.readerFont, function (v) { st.readerFont = v; IOT.data.saveSettings(); renderReaderStage(); }, '正文'
      ));

      var qOn = dr.querySelector('#iot-rd-qon');
      if (qOn) qOn.onchange = function () { st.rdQuoteOn = !!qOn.checked; IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); };
      var qfSlot = dr.querySelector('#iot-rd-qfont-slot');
      if (qfSlot) qfSlot.appendChild(IOT.data.createSearchDropdown(
        IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '台词:' + f.short, fontStack: f.stack }; }),
        st.rdQuoteFont || 'kaiti', function (v) { st.rdQuoteFont = v; IOT.data.saveSettings(); renderReaderStage(); }, '台词字体'
      ));
      var qColBtn = dr.querySelector('#iot-rd-qcol');
      if (qColBtn) qColBtn.onclick = function (e) {
        e.stopPropagation();
        IOT.brush.openColorWheel(qColBtn, st.rdQuoteColor || pal.accent, function (hx) { st.rdQuoteColor = hx; IOT.data.saveSettings(); renderReaderStage(); });
      };

      var cw = dr.querySelector('#iot-rd-cwheel');
      if (cw) cw.onclick = function (e) {
        e.stopPropagation();
        IOT.brush.openColorWheel(cw, pal.paper, function (hx, chKey) {
          st.readerPalette = 'custom_live';
          state.customPal = IOT.data.buildSmartPaletteFromPaperHex(pal.paper, state.customPal || pal, chKey || 'paper', hx);
          IOT.data.saveSettings(); renderReaderStage();
        }, [
          { key: 'paper', label: '纸底色', hex: pal.paper },
          { key: 'text',  label: '正文色', hex: pal.text },
          { key: 'accent',label: '强调色', hex: pal.accent }
        ]);
      };

      var fxPick = dr.querySelector('#iot-fx-cpick');
      if (fxPick) fxPick.onclick = function (e) {
        e.stopPropagation();
        IOT.brush.openColorWheel(fxPick, st.rdFxCustomColor || '#ff9ebb', function (hx) { st.rdFxCustomColor = hx; IOT.data.saveSettings(); startOrStopFxLoop(); });
      };
      var wpUp = dr.querySelector('#iot-rd-up-wp');
      if (wpUp) wpUp.onclick = function () { document.getElementById('iot-rd-wp-file').click(); };
      var wpOff = dr.querySelector('#iot-rd-off-wp');
      if (wpOff) wpOff.onclick = function () { st.activeWallpaperId = ''; IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); };

      var ttsBtn = dr.querySelector('#iot-tts-play');
      if (ttsBtn) ttsBtn.onclick = toggleTtsReadCurrent;
      var ttsRate = dr.querySelector('#iot-tts-rate');
      if (ttsRate) ttsRate.oninput = function (e) { st.ttsRate = Number(e.target.value); IOT.data.saveSettings(); };

      var mSearch = dr.querySelector('#iot-m-search');
      if (mSearch) mSearch.onclick = async function () {
        var kw = dr.querySelector('#iot-m-kw').value.trim();
        if (!kw) return;
        IOT.toast('正在多线路检索曲目...');
        var isLink = /playlist|song|http|^\d{6,}$/i.test(kw);
        var tracks = isLink ? await IOT.data.parseMusicLinkOrPlaylist(kw) : await IOT.data.searchMusicOnline(kw);
        if (!tracks.length) { IOT.toast('未搜到可播音源，可换个关键词试试'); return; }
        if (isLink && tracks.length > 1) {
          var merged = tracks.concat(IOT.data.getPlaylist());
          await IOT.data.savePlaylistAsync(merged);
          IOT.toast('已整单导入 ' + tracks.length + ' 首歌曲并永久保存！');
          playPlaylistTrack(0);
        } else {
          state.searchTracks = tracks;
          renderDrawer();
        }
      };
      var mToggle = dr.querySelector('#iot-m-toggle');
      if (mToggle) mToggle.onclick = function () {
        if (!musicAudio || state.curTrackIdx < 0) { playPlaylistTrack(0); return; }
        if (state.playingMusic) { musicAudio.pause(); state.playingMusic = false; }
        else { musicAudio.play(); state.playingMusic = true; }
        renderDrawer();
      };
      var mPrev = dr.querySelector('#iot-m-prev'); if (mPrev) mPrev.onclick = function () { playPlaylistTrack(state.curTrackIdx - 1); };
      var mNext = dr.querySelector('#iot-m-next'); if (mNext) mNext.onclick = function () { playPlaylistTrack(state.curTrackIdx + 1); };

      var impTxt = dr.querySelector('#iot-rd-imp-txt');
      if (impTxt) impTxt.onclick = function () { document.getElementById('iot-rd-txt-file').click(); };

      var browseBtn = dr.querySelector('#iot-src-browse-chars');
      if (browseBtn) browseBtn.onclick = async function () {
        var bBox = dr.querySelector('#iot-branch-browser');
        bBox.innerHTML = '<span style="font-size:11.5px;color:var(--iot-text-sub);">正在读取酒馆角色库...</span>';
        var chars = await IOT.data.fetchStCharactersList();
        bBox.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:5px;">' + chars.map(function (c) {
          return '<button type="button" class="iot-btn" data-bchar="' + IOT.esc(c.avatar) + '" data-bname="' + IOT.esc(c.name) + '" style="height:25px;">' + IOT.esc(c.name) + '</button>';
        }).join('') + '</div>';

        bBox.onclick = async function (ev) {
          var cb = ev.target.closest('[data-bchar]');
          if (cb) {
            var av = cb.getAttribute('data-bchar'), nm = cb.getAttribute('data-bname');
            bBox.innerHTML = '<span style="font-size:11.5px;color:var(--iot-accent);">正在读取 ' + IOT.esc(nm) + ' 的所有聊天分支...</span>';
            var chats = await IOT.data.fetchStCharacterChats(av);
            bBox.innerHTML = '<div style="font-size:11.5px;font-weight:700;color:var(--iot-accent);">点选 ' + IOT.esc(nm) + ' 的聊天分支窗口（共 ' + chats.length + ' 个）：</div>' +
              chats.map(function (cf) {
                return '<button type="button" class="iot-btn" data-bfile="' + IOT.esc(cf.fileName) + '" data-av="' + IOT.esc(av) + '" data-nm="' + IOT.esc(nm) + '" style="justify-content:flex-start;text-align:left;">' + IOT.svg('book', 12) + '<span style="overflow:hidden;text-overflow:ellipsis;">' + IOT.esc(cf.fileName) + '</span></button>';
              }).join('');
            return;
          }
          var fb = ev.target.closest('[data-bfile]');
          if (fb) {
            var fn = fb.getAttribute('data-bfile'), av2 = fb.getAttribute('data-av'), nm2 = fb.getAttribute('data-nm');
            IOT.toast('正在加载分支《' + fn + '》...');
            var msgs = await IOT.data.fetchStBranchMessages(nm2, av2, fn);
            if (!msgs.length) { IOT.toast('该分支暂无可读正文'); return; }
            state.sourceType = 'branch';
            state.sourceKey = 'br_' + av2 + '_' + fn;
            state.branchMeta = { charName: nm2, avatar: av2, chatFile: fn };
            state.branchMsgs = msgs;
            state.chapIdx = Math.max(0, msgs.length - 1);
            loadChaptersFromSource();
            state.chapIdx = Math.max(0, state.chapters.length - 1);
            rebuildPages(); state.drawer = ''; renderDrawer(); renderReaderStage(0); saveReadingProgress();
            IOT.toast('已进入 ' + nm2 + ' 分支（共 ' + state.chapters.length + ' 章）');
          }
        };
      };
    }

    dr.onclick = async function (e) {
      if (e.target.closest('[data-close-dr]')) { state.drawer = ''; renderDrawer(); return; }
      var sb = e.target.closest('[data-stab]'); if (sb) { state.setTab = sb.getAttribute('data-stab'); renderDrawer(); return; }
      var rp = e.target.closest('[data-rpal]'); if (rp) { st.readerPalette = rp.getAttribute('data-rpal'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var fs = e.target.closest('[data-fs]'); if (fs) { st.readerSize = IOT.clamp((st.readerSize || 16) + Number(fs.getAttribute('data-fs')), 12, 28); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var lh = e.target.closest('[data-lh]'); if (lh) { st.readerLineHeight = IOT.clamp(Number(((st.readerLineHeight || 1.9) + Number(lh.getAttribute('data-lh'))).toFixed(1)), 1.4, 2.6); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var pm = e.target.closest('[data-pm]'); if (pm) { st.readerPageMode = pm.getAttribute('data-pm'); IOT.data.saveSettings(); rebuildPages(); renderReaderStage(0); renderDrawer(); return; }
      var fr = e.target.closest('[data-rframe]'); if (fr) { st.readerFrame = fr.getAttribute('data-rframe'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var rfx = e.target.closest('[data-rfx]'); if (rfx) { st.readerFx = rfx.getAttribute('data-rfx'); IOT.data.saveSettings(); startOrStopFxLoop(); renderDrawer(); return; }
      var fxcm = e.target.closest('[data-fxcm]'); if (fxcm) { st.rdFxColorMode = fxcm.getAttribute('data-fxcm'); IOT.data.saveSettings(); startOrStopFxLoop(); renderDrawer(); return; }
      var dWp = e.target.closest('[data-del-wp]');
      if (dWp) {
        e.stopPropagation();
        var wid = dWp.getAttribute('data-del-wp');
        var nextWps = IOT.data.getWallpapers().filter(function (w) { return w.id !== wid; });
        await IOT.data.saveWallpapersAsync(nextWps);
        if (st.activeWallpaperId === wid) { st.activeWallpaperId = ''; IOT.data.saveSettings(); }
        renderReaderStage(); renderDrawer(); return;
      }
      var pWp = e.target.closest('[data-pick-wp]');
      if (pWp) { st.activeWallpaperId = pWp.getAttribute('data-pick-wp'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var ttsm = e.target.closest('[data-ttsm]'); if (ttsm) { st.ttsMode = ttsm.getAttribute('data-ttsm'); IOT.data.saveSettings(); renderDrawer(); return; }
      var ns = e.target.closest('[data-noise]'); if (ns) { IOT.data.toggleAmbientNoise(ns.getAttribute('data-noise')); renderDrawer(); return; }
      var ps = e.target.closest('[data-play-search]');
      if (ps) {
        var tr = state.searchTracks[Number(ps.getAttribute('data-play-search'))];
        var pl0 = IOT.data.getPlaylist(); pl0.unshift(tr); await IOT.data.savePlaylistAsync(pl0);
        playPlaylistTrack(0); return;
      }
      var apl = e.target.closest('[data-add-pl]');
      if (apl) {
        var tr2 = state.searchTracks[Number(apl.getAttribute('data-add-pl'))];
        var pl1 = IOT.data.getPlaylist(); pl1.push(tr2); await IOT.data.savePlaylistAsync(pl1);
        renderDrawer(); IOT.toast('已加入常驻歌单'); return;
      }
      var ppl = e.target.closest('[data-play-pl]'); if (ppl) { playPlaylistTrack(Number(ppl.getAttribute('data-play-pl'))); return; }
      var dpl = e.target.closest('[data-del-pl]');
      if (dpl) {
        var pl2 = IOT.data.getPlaylist(); pl2.splice(Number(dpl.getAttribute('data-del-pl')), 1);
        await IOT.data.savePlaylistAsync(pl2); renderDrawer(); return;
      }
      if (e.target.closest('[data-src-chat]')) {
        state.sourceType = 'chat'; loadChaptersFromSource();
        state.chapIdx = Math.max(0, state.chapters.length - 1); rebuildPages();
        renderReaderStage(0); renderDrawer(); saveReadingProgress(); return;
      }
      var bk = e.target.closest('[data-src-book]');
      if (bk) {
        state.sourceType = 'book'; state.sourceKey = bk.getAttribute('data-src-book'); state.chapIdx = 0;
        loadChaptersFromSource(); renderReaderStage(0); renderDrawer(); saveReadingProgress();
      }
    };
  }

  /* 7. 外壳挂载：双指同时轻点呼出菜单 + 单指顺畅左右划动/点边翻页 */
  function applyPipGeometry(ov) {
    if (state.pip) {
      ov.style.cssText = 'position:fixed;right:12px;top:72px;left:auto;bottom:auto;width:305px;height:420px;border-radius:14px;border:1.5px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);overflow:hidden;display:flex;flex-direction:column;pointer-events:auto;z-index:2000015;';
    } else {
      ov.style.cssText = '';
    }
    var pipHandle = document.getElementById('iot-rd-pip-resize');
    if (pipHandle) pipHandle.style.display = state.pip ? 'block' : 'none';
    var topbar = document.getElementById('iot-rd-topbar');
    if (topbar) topbar.style.display = (state.chrome || state.pip) ? 'flex' : 'none';
    startOrStopFxLoop();
  }

  function toggleMenuByTwoFingers() {
    var topbar = document.getElementById('iot-rd-topbar');
    if (state.drawer) {
      state.drawer = ''; state.chrome = false;
      if (topbar && !state.pip) topbar.style.display = 'none';
      renderDrawer();
    } else {
      state.chrome = true;
      if (topbar) topbar.style.display = 'flex';
      state.drawer = 'settings';
      renderDrawer();
    }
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
          '<button type="button" class="iot-btn" data-rtop="toc" style="height:26px;padding:0 8px;">' + IOT.svg('list', 13) + '<span>目录/搜词</span></button>' +
          '<span id="iot-rd-top-title" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.85;"></span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:4px;">' +
          '<button type="button" class="iot-btn" id="iot-rd-css-btn" data-rtop="rawcss" style="height:26px;padding:0 8px;"></button>' +
          '<button type="button" class="iot-ic-btn" data-rtop="pip" title="悬浮小窗">' + IOT.svg('pip', 15) + '</button>' +
          '<button type="button" class="iot-ic-btn" data-rtop="cot" title="展开思维链">' + IOT.svg('more', 15) + '</button>' +
        '</div>' +
      '</div>' +
      '<div id="iot-rd-content"></div>' +
      '<div id="iot-rd-drawer" style="display:none;position:absolute;left:0;right:0;bottom:0;z-index:10;background:var(--iot-panel);color:var(--iot-text);border-top:1.5px solid var(--iot-border-strong);border-radius:18px 18px 0 0;padding:14px;flex-direction:column;gap:9px;box-shadow:0 -10px 32px rgba(0,0,0,0.58);max-height:76vh;overflow-y:auto;"></div>' +
      '<div id="iot-rd-pip-resize" style="display:none;position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;z-index:12;background:linear-gradient(135deg,transparent 50%,var(--iot-accent) 50%);opacity:0.75;"></div>' +
      '<input type="file" id="iot-rd-txt-file" accept=".txt,.md" style="display:none;"/>' +
      '<input type="file" id="iot-rd-wp-file" accept="image/*" style="display:none;"/>';

    root.appendChild(ov);

    var topbar = ov.querySelector('#iot-rd-topbar');
    topbar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rtop]');
      if (!b) return;
      var act = b.getAttribute('data-rtop');
      if (act === 'close') { saveReadingProgress(); stopTts(); state.open = false; state.pip = false; ov.classList.remove('is-open'); startOrStopFxLoop(); }
      else if (act === 'toc') { state.drawer = state.drawer === 'toc' ? '' : 'toc'; renderDrawer(); }
      else if (act === 'rawcss') { state.rawCssMode = !state.rawCssMode; renderReaderStage(0); }
      else if (act === 'pip') { state.pip = !state.pip; state.drawer = ''; renderDrawer(); applyPipGeometry(ov); renderReaderStage(); }
      else if (act === 'cot') { state.showCot = !state.showCot; renderReaderStage(); IOT.toast(state.showCot ? '已展开思维链' : '已收起思维链'); }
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

    var content = ov.querySelector('#iot-rd-content');
    content.addEventListener('scroll', function () {
      if (state.open && !state.pip) {
        IOT.settings.rdLastScroll = Math.round(content.scrollTop);
      }
    }, { passive: true });

    /* ★ 双指同时轻点呼出菜单（同时保留桌面鼠标右键呼出兼容） */
    var twoFingerTime = 0, twoFingerMoved = false;
    content.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length === 2) {
        twoFingerTime = Date.now();
        twoFingerMoved = false;
      }
    }, { passive: true });
    content.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length === 2) twoFingerMoved = true;
    }, { passive: true });
    content.addEventListener('touchend', function (e) {
      if (twoFingerTime > 0 && (!e.touches || e.touches.length === 0)) {
        if (!twoFingerMoved && Date.now() - twoFingerTime < 380) {
          toggleMenuByTwoFingers();
        }
        twoFingerTime = 0;
      }
    });
    content.addEventListener('contextmenu', function (e) {
      if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
      e.preventDefault();
      toggleMenuByTwoFingers();
    });

    /* ★ 左右滑动翻页手势 + 单指点击左右边缘翻页（不拦截原 CSS 内部交互按钮） */
    var swipeX = 0, swipeY = 0, swipeT = 0, isSingleTouch = false;
    content.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' && !e.isPrimary) { isSingleTouch = false; return; }
      isSingleTouch = true;
      swipeX = e.clientX; swipeY = e.clientY; swipeT = Date.now();
    });
    content.addEventListener('pointerup', function (e) {
      if (!isSingleTouch) return;
      var dx = e.clientX - swipeX, dy = e.clientY - swipeY, dt = Date.now() - swipeT;
      if (IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && !state.pip && dt < 550) {
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          stepPageOrChapter(dx < 0 ? 1 : -1);
          return;
        }
      }
    });

    content.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-nav]');
      if (nav) { stepPageOrChapter(Number(nav.getAttribute('data-nav'))); return; }
      if (state.drawer) { state.drawer = ''; if (!state.pip) { state.chrome = false; topbar.style.display = 'none'; } renderDrawer(); return; }
      if (window.getSelection && !window.getSelection().isCollapsed) return;
      /* 若点击的是原 CSS 里的交互元素（details/summary/button/a），完全放行不翻页！ */
      if (e.target.closest('button, a, summary, details, input, textarea, select')) return;

      var r = ov.getBoundingClientRect();
      var rx = (e.clientX - r.left) / Math.max(1, r.width);
      var ry = (e.clientY - r.top) / Math.max(1, r.height);

      if (ry > 0.91 && state.sourceType === 'chat' && !state.pip) {
        state.drawer = 'reply'; renderDrawer();
      } else if (IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && !state.pip) {
        if (rx < 0.30) stepPageOrChapter(-1);
        else if (rx > 0.70) stepPageOrChapter(1);
      }
    });

    /* 导入本地书籍与永久壁纸入库 */
    ov.querySelector('#iot-rd-txt-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      var reader = new FileReader();
      reader.onload = async function () {
        var lines = String(reader.result || '').split(/\r?\n/);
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
        state.sourceType = 'book'; state.sourceKey = bk.id; state.chapIdx = 0;
        loadChaptersFromSource(); renderReaderStage(0); renderDrawer(); saveReadingProgress();
        IOT.toast('已导入《' + bk.title + '》共 ' + chaps.length + ' 章');
      };
      reader.readAsText(f);
    });

    ov.querySelector('#iot-rd-wp-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      var url = await IOT.data.compressVisualFileToDataUrl(f, 1280, 0.90);
      var wps = IOT.data.getWallpapers();
      var item = { id: 'wp_' + Date.now(), url: url };
      wps.unshift(item);
      await IOT.data.saveWallpapersAsync(wps);
      IOT.settings.activeWallpaperId = item.id;
      IOT.data.saveSettings();
      renderReaderStage(); renderDrawer();
      IOT.toast('壁纸已永久存入壁纸库！');
    });

    try {
      var ctx = IOT.getCtx(), evSrc = (ctx && ctx.eventSource) || window.eventSource, evTypes = (ctx && ctx.event_types) || window.event_types;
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
    state.open = true; state.drawer = ''; state.chrome = false;
    var curLiveKey = 'chat_' + (IOT.getChatId() || 'live');
    var restoreScroll = 0;

    if (jumpFloorMid !== undefined) {
      state.sourceType = 'chat';
      loadChaptersFromSource();
      var found = state.chapters.find(function (c) { return String(c.mid) === String(jumpFloorMid); });
      if (found) state.chapIdx = found.idx;
    } else if (IOT.settings.rdLastKey === curLiveKey || (state.sourceType === 'book' && IOT.settings.rdLastKey === state.sourceKey)) {
      /* ★ 自动恢复上次退出阅读时的章节与滚动位置！ */
      loadChaptersFromSource();
      state.chapIdx = IOT.clamp(Number(IOT.settings.rdLastChap) || 0, 0, state.chapters.length - 1);
      restoreScroll = Number(IOT.settings.rdLastScroll) || 0;
    } else {
      state.sourceType = 'chat';
      loadChaptersFromSource();
      state.chapIdx = Math.max(0, state.chapters.length - 1);
    }

    rebuildPages();
    var ov = document.getElementById('iot-rd-overlay');
    ov.classList.add('is-open');
    applyPipGeometry(ov);
    renderReaderStage(restoreScroll);
    IOT.toast('双指同时轻点屏幕可呼出阅读菜单');
  }

  IOT.reader = {
    init: mountReaderShell,
    openReader: openReader
  };

})();
