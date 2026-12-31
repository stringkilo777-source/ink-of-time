(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var state = {
    open: false, pip: false, chrome: false, drawer: '', setTab: 'color',
    tocDetail: true, rawCssMode: false, showCot: false, pageAnimDir: 0,
    sourceType: 'chat', sourceKey: '', branchMeta: null, branchMsgs: [],
    chapters: [], chapIdx: 0, pages: [[]], pageIdx: 0, customPal: null,
    searchTracks: [], currentTrack: null, playingAlbumId: 'alb_fav',
    curTrackIdx: -1, playingMusic: false, lrcLines: [], speakingTts: false,
    allCharsCache: [], pickedCharObj: null, pickedCharChats: [], charSearchKw: ''
  };

  var musicAudio = null, ttsAudioEl = null;
  var TITLE_TAG_RE = new RegExp('\\[(?:' + ['Title', 'Time', 'Loc'].join('\\Vert{}') + ')\\Vert{}([^\\]]+)\\]', 'i');

  function getPal() {
    var st = IOT.settings || {};
    if (st.readerStyle === 'jjwxc' && st.readerPalette === 'warm_book') {
      return { id: 'jj_green', short: '晋江豆沙绿', paper: '#e6f1e8', bg: '#d5e6d8', text: '#202e24', sub: '#5c7563', accent: '#2f855a', border: 'rgba(47,133,90,0.25)', mark: 'rgba(47,133,90,0.14)', dark: false };
    }
    var pid = st.readerPalette || 'warm_book';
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
    var ids = ['bg_custom', 'bg1', 'bg2'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (!el) continue;
      var bg = window.getComputedStyle(el).backgroundImage;
      if (bg && bg !== 'none') return bg;
    }
    return '';
  }

  function parseFloorMessage(rawStr) {
    var s = String(rawStr || ''), cots = [];
    s = s.replace(/<(think|thinking|reasoning|thought)>([\s\S]*?)<\/\1>/gi, function (_, _t, inner) {
      if (inner && inner.trim()) cots.push(inner.trim());
      return '';
    });
    var tm = s.match(TITLE_TAG_RE);
    var titleHint = (tm && tm[1]) ? tm[1].split('|').join(' · ').trim() : '';
    s = IOT.data.cleanTextByStripTags(s);
    s = s.replace(/<details[\s\S]*?<\/details>/gi, function (m) {
      var dm = m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (dm) cots.push(dm);
      return '';
    });
    s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '');
    var paras = s.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
    if (!titleHint && paras.length) titleHint = paras[0].slice(0, 26);
    return { title: titleHint || '无题章节', paras: paras, cot: cots.join('\n---\n') };
  }

  function formatParagraphWithDialogue(escapedPara) {
    if (!IOT.settings || !IOT.settings.rdQuoteOn) return escapedPara;
    return escapedPara.replace(/(“[^”]+”|「[^」]+」|『[^』]+』|&quot;[^&]+&quot;)/g, '<span class="iot-dialogue-span">$1</span>');
  }

  function syncRawChatCssMirror() {
    var sid = 'iot-rd-css-mirror', st = document.getElementById(sid);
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

  /* 重写克隆楼层内部 id/for 防冲突，固化状态栏 iframe 高度与内容 */
  function buildFullMesHtmlForChatFloor(m, mid, defaultAvatar) {
    var domMes = document.querySelector('#chat .mes[mesid="' + mid + '"]');
    if (domMes) {
      var cloneMes = domMes.cloneNode(true);
      Array.prototype.forEach.call(cloneMes.querySelectorAll('.iot-floor-canvas,.iot-washi-layer,.iot-fnote-layer,.mes_buttons'), function (n) { n.remove(); });
      var idMap = {}, pfx = 'iot_rdm_' + mid + '_';
      Array.prototype.forEach.call(cloneMes.querySelectorAll('[id]'), function (el) {
        var oldId = el.getAttribute('id');
        if (oldId) { idMap[oldId] = pfx + oldId; el.setAttribute('id', idMap[oldId]); }
      });
      Array.prototype.forEach.call(cloneMes.querySelectorAll('label[for]'), function (lb) {
        var f = lb.getAttribute('for');
        if (f && idMap[f]) lb.setAttribute('for', idMap[f]);
      });
      var liveFrames = domMes.querySelectorAll('iframe'), cloneFrames = cloneMes.querySelectorAll('iframe');
      for (var fi = 0; fi < Math.min(liveFrames.length, cloneFrames.length); fi++) {
        var lf = liveFrames[fi], cf = cloneFrames[fi];
        var lh = Math.max(120, Math.round(lf.getBoundingClientRect().height || lf.clientHeight || 220));
        cf.style.width = '100%'; cf.style.minHeight = lh + 'px'; cf.style.border = '0';
        try {
          var doc = lf.contentDocument;
          if (doc && doc.documentElement && doc.body && doc.body.innerHTML.trim()) {
            cf.removeAttribute('src');
            cf.setAttribute('srcdoc', doc.documentElement.outerHTML);
          }
        } catch (_) {}
      }
      return cloneMes.outerHTML;
    }
    var raw = String(m.mes || m.content || ''), formatted = raw;
    if (typeof window.messageFormatting === 'function') {
      try { formatted = window.messageFormatting(raw, m.name, false, !!m.is_user, mid); } catch (_) {}
    }
    var avSrc = m.is_user ? '/User Avatars/user-default.png' : (defaultAvatar ? ('/characters/' + encodeURIComponent(defaultAvatar)) : IOT.data.getActiveAvatarUrl());
    return '<div class="mes" mesid="' + mid + '" is_user="' + (m.is_user ? 'true' : 'false') + '" style="display:flex;gap:10px;align-items:flex-start;">' +
      (avSrc ? '<div class="avatar" style="width:42px;height:42px;border-radius:50%;overflow:hidden;flex-shrink:0;"><img src="' + IOT.esc(avSrc) + '" style="width:100%;height:100%;object-fit:cover;"/></div>' : '') +
      '<div class="mes_block" style="flex:1;min-width:0;"><div class="ch_name" style="font-weight:700;margin-bottom:4px;">' + IOT.esc(m.name || '') + '</div><div class="mes_text">' + formatted + '</div></div></div>';
  }

  function activateClonedInteractiveNodes(rootEl) {
    if (!rootEl) return;
    Array.prototype.forEach.call(rootEl.querySelectorAll('script'), function (oldS) {
      try {
        var ns = document.createElement('script');
        for (var a = 0; a < oldS.attributes.length; a++) ns.setAttribute(oldS.attributes[a].name, oldS.attributes[a].value);
        ns.textContent = oldS.textContent;
        oldS.parentNode.replaceChild(ns, oldS);
      } catch (_) {}
    });
    Array.prototype.forEach.call(rootEl.querySelectorAll('iframe'), function (ifr) {
      ifr.addEventListener('load', function () {
        try {
          var h = ifr.contentDocument && ifr.contentDocument.documentElement && ifr.contentDocument.documentElement.scrollHeight;
          if (h && h > 40) ifr.style.height = (h + 12) + 'px';
        } catch (_) {}
      });
    });
  }

  function saveReadingProgress() {
    if (!IOT.settings || !state.open) return;
    var body = document.getElementById('iot-rd-content');
    IOT.settings.rdLastKey = state.sourceKey;
    IOT.settings.rdLastChap = state.chapIdx;
    IOT.settings.rdLastScroll = body ? Math.round(body.scrollTop) : 0;
    IOT.data.saveSettings();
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
        var raw = String(m.mes || m.content || ''), parsed = parseFloorMessage(raw);
        if (!parsed.paras.length && !raw.trim()) return;
        if (m.extra && m.extra.reasoning && !parsed.cot) parsed.cot = String(m.extra.reasoning);
        state.chapters.push({ idx: state.chapters.length, mid: idx, isUser: !!m.is_user, speaker: m.name || (m.is_user ? '我' : (bMeta.charName || '角色')), title: parsed.title, paras: parsed.paras.length ? parsed.paras : ['（富文本楼层）'], cot: parsed.cot, fullMesHtml: buildFullMesHtmlForChatFloor(m, idx, bMeta.avatar) });
      });
    } else {
      state.sourceType = 'chat';
      state.sourceKey = 'chat_' + (IOT.getChatId() || 'live');
      var ctx = IOT.getCtx(), chat = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
      chat.forEach(function (m, mid) {
        if (!m || m.is_system) return;
        var raw = String(m.mes || m.content || ''), parsed = parseFloorMessage(raw);
        if (m.extra && m.extra.reasoning && !parsed.cot) parsed.cot = String(m.extra.reasoning);
        state.chapters.push({ idx: state.chapters.length, mid: mid, isUser: !!m.is_user, speaker: m.name || (m.is_user ? '我' : IOT.getCharName()), title: parsed.title, paras: parsed.paras.length ? parsed.paras : ['（富文本楼层）'], cot: parsed.cot, fullMesHtml: buildFullMesHtmlForChatFloor(m, mid, '') });
      });
    }
    if (!state.chapters.length) {
      state.chapters = [{ idx: 0, mid: 0, speaker: IOT.getCharName(), title: '暂无章节内容', paras: ['当前会话暂无楼层，双指轻点屏幕可在「跨卡书源」切换其他角色分支或导入书籍。'], cot: '', fullMesHtml: '' }];
    }
    state.chapIdx = IOT.clamp(state.chapIdx, 0, state.chapters.length - 1);
    rebuildPages();
  }

  function rebuildPages() {
    var ch = state.chapters[state.chapIdx], allParas = (ch && ch.paras) || [];
    var limit = 540, pages = [], cur = [], w = 0;
    allParas.forEach(function (p, idx) {
      var pw = Math.max(52, String(p || '').length);
      if (w + pw > limit && cur.length >= 2) { pages.push(cur); cur = []; w = 0; }
      cur.push(p); w += pw;
      if (idx === allParas.length - 1 && cur.length) pages.push(cur);
    });
    state.pages = pages.length ? pages : [allParas];
    state.pageIdx = IOT.clamp(state.pageIdx, 0, state.pages.length - 1);
  }

  function refreshAmbientFx() {
    var cv = document.getElementById('iot-rd-fx-cv');
    var fx = (IOT.settings && IOT.settings.readerFx) || 'none';
    if (!cv || !state.open || state.pip || fx === 'none') { IOT.data.SmoothAmbientFx.stop(); return; }
    var pal = getPal(), mode = (IOT.settings && IOT.settings.rdFxColorMode) || 'default';
    var col = mode === 'accent' ? pal.accent : (mode === 'custom' && IOT.settings.rdFxCustomColor ? IOT.settings.rdFxCustomColor : (fx === 'sakura' ? '#f49db2' : (fx === 'snow' ? '#ffffff' : pal.accent)));
    IOT.data.SmoothAmbientFx.start(cv, fx, col, state.rawCssMode ? true : !!pal.dark);
  }

  function stopTts() {
    state.speakingTts = false;
    if (ttsAudioEl) { try { ttsAudioEl.pause(); } catch (_) {} ttsAudioEl = null; }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (_) {} }
  }

  async function toggleTtsReadCurrent() {
    if (state.speakingTts) { stopTts(); renderDrawer(); IOT.toast('已停止朗读'); return; }
    var ch = state.chapters[state.chapIdx];
    if (!ch) return;

    if (state.sourceType === 'chat' && ch.mid !== undefined) {
      var domAudio = document.querySelector('#chat .mes[mesid="' + ch.mid + '"] audio[src]');
      if (domAudio && domAudio.src) {
        ttsAudioEl = new Audio(domAudio.src);
        ttsAudioEl.playbackRate = Number(IOT.settings.ttsRate) || 1.0;
        state.speakingTts = true;
        ttsAudioEl.onended = function () { state.speakingTts = false; renderDrawer(); };
        ttsAudioEl.play().catch(function () { state.speakingTts = false; });
        renderDrawer(); IOT.toast('正在播放酒馆本楼原生语音');
        return;
      }
    }

    var fullText = ch.paras.join('\n'), toRead = fullText;
    if (IOT.settings.ttsMode === 'quote') {
      var matches = fullText.match(/“[^”]+”|「[^」]+」|『[^』]+』|"[^"]+"/g);
      if (matches && matches.length) toRead = matches.map(function (q) { return q.slice(1, -1); }).join('。 ');
      else IOT.toast('本层无双引号台词，自动朗读全文');
    }

    if (IOT.settings.ttsProvider === 'openai') {
      try {
        IOT.toast('正在请求真人语音合成...');
        state.speakingTts = true; renderDrawer();
        var blobUrl = await IOT.data.fetchOpenAiTtsBlobUrl(toRead);
        ttsAudioEl = new Audio(blobUrl);
        ttsAudioEl.onended = function () { state.speakingTts = false; renderDrawer(); };
        await ttsAudioEl.play();
        return;
      } catch (err) {
        state.speakingTts = false;
        IOT.toast('真人 TTS 未就绪，已回退系统音色');
      }
    }

    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      IOT.toast('当前设备未开启系统语音，可在总馆「设置」配置真人 TTS');
      return;
    }
    var utter = new SpeechSynthesisUtterance(toRead);
    utter.lang = 'zh-CN'; utter.rate = Number(IOT.settings.ttsRate) || 1.0;
    if (IOT.settings.ttsSystemVoice) {
      var vf = IOT.data.getSystemVoices().find(function (v) { return v.name === IOT.settings.ttsSystemVoice; });
      if (vf) utter.voice = vf;
    }
    state.speakingTts = true;
    utter.onend = function () { state.speakingTts = false; renderDrawer(); };
    utter.onerror = function () { state.speakingTts = false; renderDrawer(); };
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(utter);
    renderDrawer();
  }

  function syncFloatingLyricsVisibility() {
    var box = document.getElementById('iot-floating-lyrics');
    if (box) box.classList.toggle('is-show', !!(IOT.settings && IOT.settings.floatingLyrics));
  }

  function updateFloatingLyricsByTime(curSec) {
    var curEl = document.getElementById('iot-lrc-cur'), nxtEl = document.getElementById('iot-lrc-nxt');
    if (!curEl || !nxtEl) return;
    if (!state.lrcLines.length) {
      curEl.textContent = state.currentTrack ? (state.currentTrack.title + ' - ' + state.currentTrack.artist) : '暂无播放曲目';
      nxtEl.textContent = '纯音乐或暂未匹配到时间轴歌词';
      return;
    }
    var idx = 0;
    for (var i = 0; i < state.lrcLines.length; i++) { if (curSec >= state.lrcLines[i].time - 0.15) idx = i; else break; }
    curEl.textContent = state.lrcLines[idx] ? state.lrcLines[idx].text : '';
    nxtEl.textContent = state.lrcLines[idx + 1] ? state.lrcLines[idx + 1].text : '···';
  }

  function ensureMusicEngine() {
    if (musicAudio) return musicAudio;
    musicAudio = new Audio();
    musicAudio.addEventListener('timeupdate', function () {
      if (IOT.settings && IOT.settings.floatingLyrics) updateFloatingLyricsByTime(musicAudio.currentTime || 0);
    });
    musicAudio.addEventListener('ended', function () { stepAlbumTrack(1); });
    musicAudio.addEventListener('error', function () {
      IOT.toast('当前音源受限，自动切换下一首');
      if (state.curTrackIdx >= 0) stepAlbumTrack(1);
    });
    return musicAudio;
  }

  async function playSingleTrackObject(track, albumId, idxInAlbum) {
    if (!track || !track.url) return;
    var aud = ensureMusicEngine();
    state.currentTrack = track;
    if (albumId) { state.playingAlbumId = albumId; state.curTrackIdx = idxInAlbum; }
    state.lrcLines = []; updateFloatingLyricsByTime(0);
    aud.src = track.url;
    aud.play().then(function () {
      state.playingMusic = true;
      if (state.drawer === 'settings' && state.setTab === 'audio') renderDrawer();
    }).catch(function () { state.playingMusic = false; IOT.toast('请再点一次播放键启动音频'); });
    var lines = await IOT.data.fetchTrackLrc(track);
    if (state.currentTrack && state.currentTrack.id === track.id) {
      state.lrcLines = lines; updateFloatingLyricsByTime(aud.currentTime || 0);
    }
  }

  function stepAlbumTrack(dir) {
    var albums = IOT.data.getMusicAlbums();
    var alb = albums.find(function (a) { return a.id === (state.playingAlbumId || IOT.settings.activeAlbumId); }) || albums[0];
    if (!alb || !alb.tracks.length) return;
    var next = ((state.curTrackIdx + dir) % alb.tracks.length + alb.tracks.length) % alb.tracks.length;
    playSingleTrackObject(alb.tracks[next], alb.id, next);
  }

  function buildReedenMetaSlot(slotType, ch, isPaged) {
    if (slotType === 'none') return '';
    if (slotType === 'chapter') return IOT.esc(ch.title.slice(0, 18));
    if (slotType === 'floor') return ch.mid !== undefined ? ('#' + ch.mid + ' 楼') : ('第 ' + (state.chapIdx + 1) + ' 节');
    if (slotType === 'char') return IOT.esc((state.branchMeta && state.branchMeta.charName) || ch.speaker || IOT.getCharName());
    if (slotType === 'progress') {
      var pct = Math.round(((state.chapIdx + 1) / Math.max(1, state.chapters.length)) * 100);
      return (isPaged ? ('页 ' + (state.pageIdx + 1) + '/' + state.pages.length + ' · ') : '') + pct + '%';
    }
    return '';
  }

  function renderReaderStage(restoreScrollPos) {
    var box = document.getElementById('iot-rd-overlay'), body = document.getElementById('iot-rd-content');
    if (!box || !body) return;
    var pal = getPal(), st = IOT.settings;
    var fObj = IOT.data.getFontById(st.readerFont || 'chuxia'), qfObj = IOT.data.getFontById(st.rdQuoteFont || 'kaiti');
    IOT.data.ensureCloudFontLoaded(fObj.id);
    if (st.rdQuoteOn) IOT.data.ensureCloudFontLoaded(qfObj.id);

    var ch = state.chapters[state.chapIdx] || state.chapters[0];
    var topTitle = document.getElementById('iot-rd-top-title');
    if (topTitle) topTitle.textContent = (ch.mid !== undefined ? ('#' + ch.mid + ' · ') : '') + ch.title;
    var modeBtn = document.getElementById('iot-rd-css-btn');
    if (modeBtn) modeBtn.innerHTML = IOT.svg(state.rawCssMode ? 'layers' : 'reader', 13) + '<span>' + (state.rawCssMode ? '酒馆原CSS' : '书页精排') + '</span>';

    var isPaged = st.readerPageMode === 'paged' && !state.pip && !state.rawCssMode;
    Array.prototype.forEach.call(box.querySelectorAll('.iot-edge-turn-btn'), function (b) {
      b.style.display = (isPaged && st.rdEdgeBtns !== false) ? 'flex' : 'none';
    });

    var wpLayer = document.getElementById('iot-rd-wp'), dimLayer = document.getElementById('iot-rd-dim');

    if (state.rawCssMode && ch.fullMesHtml) {
      syncRawChatCssMirror();
      var stBg = detectTavernBgCss();
      box.style.background = '#141418'; box.style.color = 'var(--SmartThemeBodyColor, #eee)';
      if (wpLayer) wpLayer.style.cssText = stBg ? ('position:absolute;inset:0;background-image:' + stBg + ';background-size:cover;background-position:center;opacity:0.52;filter:blur(6px);transform:scale(1.03);pointer-events:none;z-index:0;') : 'display:none;';
      if (dimLayer) dimLayer.style.cssText = 'position:absolute;inset:0;background:rgba(12,12,16,0.38);pointer-events:none;z-index:1;';
      body.className = 'iot-rd-raw-mirror';
      body.style.cssText = 'flex:1;overflow-y:auto;padding:18px ' + (st.readerMargin || 16) + 'px 56px;position:relative;z-index:2;-webkit-overflow-scrolling:touch;';
      var rawCotHtml = (state.showCot && ch.cot) ? ('<div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:rgba(0,0,0,0.55);border:1px dashed rgba(255,255,255,0.28);font-size:12px;color:#ddd;white-space:pre-wrap;">【思维链 / 折叠注记】\n' + IOT.esc(ch.cot) + '</div>') : '';
      body.innerHTML = rawCotHtml + ch.fullMesHtml +
        '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:22px;"><button type="button" class="iot-btn" data-nav="-1" style="flex:1;">上一楼</button><button type="button" class="iot-btn" data-nav="1" style="flex:1;">下一楼</button></div>';
      activateClonedInteractiveNodes(body);
      if (state.showCot) Array.prototype.forEach.call(body.querySelectorAll('details'), function (d) { d.setAttribute('open', 'open'); });
      body.scrollTop = restoreScrollPos || 0;
      return;
    }

    box.style.background = pal.paper; box.style.color = pal.text;
    var userWp = getActiveWallpaperUrl();
    if (wpLayer) {
      var op = (st.wpOpacity === undefined ? 32 : st.wpOpacity) / 100;
      var blr = st.wpBlur ? ('filter:blur(' + st.wpBlur + 'px);transform:scale(1.03);') : '';
      wpLayer.style.cssText = userWp ? ('position:absolute;inset:0;background:url("' + IOT.esc(userWp) + '") center/cover no-repeat;opacity:' + op + ';' + blr + 'pointer-events:none;z-index:0;') : 'display:none;';
    }
    if (dimLayer) {
      var dm = (st.wpDim || 0) / 100;
      dimLayer.style.cssText = dm > 0 ? ('position:absolute;inset:0;background:rgba(0,0,0,' + dm + ');pointer-events:none;z-index:1;') : 'display:none;';
    }

    var qCol = st.rdQuoteOn ? (st.rdQuoteColor || pal.accent) : pal.text;
    var animCls = state.pageAnimDir > 0 ? ' iot-page-anim-next' : (state.pageAnimDir < 0 ? ' iot-page-anim-prev' : '');
    state.pageAnimDir = 0;

    body.className = 'iot-stage-wrap';
    body.style.cssText = 'flex:1;overflow-x:hidden;overflow-y:' + (isPaged ? 'hidden' : 'auto') + ';padding:16px ' + (st.readerMargin || 22) + 'px 20px;position:relative;z-index:2;display:flex;flex-direction:column;--iot-ff:' + fObj.stack + ';--iot-title-ff:' + fObj.stack + ';--iot-quote-ff:' + qfObj.stack + ';--iot-quote-col:' + qCol + ';--iot-page-border:' + pal.border + ';-webkit-overflow-scrolling:touch;';

    var parasToRender = isPaged ? (state.pages[state.pageIdx] || []) : ch.paras;
    var styleCls = st.readerStyle === 'reeden' ? ' iot-rd-style-reeden' : (st.readerStyle === 'classic' ? ' iot-rd-style-classic' : (st.readerStyle === 'jjwxc' ? ' iot-rd-style-jjwxc' : ''));
    var cotHtml = '';
    if (ch.cot && (state.showCot || st.readerStyle === 'jjwxc')) {
      cotHtml = st.readerStyle === 'jjwxc'
        ? ('<div style="margin-top:18px;padding:10px 12px;border-radius:8px;background:rgba(47,133,90,0.09);border-left:3px solid #3c996b;font-size:12.5px;color:' + pal.sub + ';white-space:pre-wrap;"><b>作者有话说 / 幕后小剧场：</b>\n' + IOT.esc(ch.cot) + '</div>')
        : ('<div style="margin-bottom:14px;padding:10px 12px;border-radius:8px;background:' + pal.mark + ';border:1px dashed ' + pal.border + ';font-size:12px;color:' + pal.sub + ';white-space:pre-wrap;">' + IOT.esc(ch.cot) + '</div>');
    }

    body.innerHTML =
      '<div class="iot-chrome-lock" style="max-width:680px;width:100%;margin:0 auto 10px;display:flex;justify-content:space-between;color:' + pal.sub + ';"><span>' + buildReedenMetaSlot(st.rdHeaderLeft || 'chapter', ch, isPaged) + '</span><span>' + buildReedenMetaSlot(st.rdHeaderRight || 'floor', ch, isPaged) + '</span></div>' +
      '<div class="iot-prose-zone' + styleCls + animCls + '" style="max-width:680px;width:100%;margin:0 auto;flex:1;overflow-y:' + (isPaged ? 'auto' : 'visible') + ';">' +
        ((!isPaged || state.pageIdx === 0) ? ('<div class="iot-prose-title" style="font-size:' + ((st.readerSize || 16) + 4) + 'px;color:' + pal.accent + ';font-weight:' + fObj.titleWeight + ';margin-bottom:16px;">' + IOT.esc(ch.title) + '</div>') : '') +
        (st.readerStyle !== 'jjwxc' ? cotHtml : '') +
        '<div style="font-size:' + (st.readerSize || 16) + 'px;line-height:' + (st.readerLineHeight || 1.9) + ';text-align:justify;">' +
          parasToRender.map(function (p) { return '<p style="margin:0 0 0.88em 0;text-indent:2em;">' + formatParagraphWithDialogue(IOT.esc(p)) + '</p>'; }).join('') +
        '</div>' +
        (st.readerStyle === 'jjwxc' && (!isPaged || state.pageIdx === state.pages.length - 1) ? cotHtml : '') +
        (!isPaged ? ('<div style="display:flex;justify-content:space-between;gap:10px;margin-top:24px;padding-top:14px;border-top:1px solid ' + pal.border + ';"><button type="button" class="iot-btn" data-nav="-1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">上一章</button><button type="button" class="iot-btn" data-nav="1" style="flex:1;background:transparent;color:' + pal.text + ';border-color:' + pal.border + ';">下一章</button></div>') : '') +
      '</div>' +
      '<div class="iot-chrome-lock" style="max-width:680px;width:100%;margin:10px auto 0;display:flex;justify-content:space-between;color:' + pal.sub + ';"><span>' + buildReedenMetaSlot(st.rdFooterLeft || 'char', ch, isPaged) + '</span><span>' + (isPaged ? '横滑或点两侧翻页 · ' : '双指轻点呼出菜单 · ') + buildReedenMetaSlot(st.rdFooterRight || 'progress', ch, isPaged) + '</span></div>';

    body.scrollTop = restoreScrollPos || 0;
  }

  function stepPageOrChapter(dir) {
    var isPaged = IOT.settings.readerPageMode === 'paged' && !state.pip && !state.rawCssMode;
    state.pageAnimDir = dir;
    if (isPaged) {
      if (dir > 0 && state.pageIdx < state.pages.length - 1) { state.pageIdx++; renderReaderStage(0); saveReadingProgress(); return; }
      if (dir < 0 && state.pageIdx > 0) { state.pageIdx--; renderReaderStage(0); saveReadingProgress(); return; }
    }
    var nextChap = state.chapIdx + dir;
    if (nextChap < 0 || nextChap >= state.chapters.length) {
      state.pageAnimDir = 0;
      IOT.toast(dir < 0 ? '已是第一章' : '已读至末尾（双指呼出菜单可直发消息推进剧情）');
      return;
    }
    state.chapIdx = nextChap; rebuildPages();
    state.pageIdx = (dir < 0 && isPaged) ? Math.max(0, state.pages.length - 1) : 0;
    renderReaderStage(0); saveReadingProgress();
  }

  function buildKeywordSnippetHtml(fullText, keyword) {
    if (!keyword) return IOT.esc(fullText.slice(0, 78)) + (fullText.length > 78 ? '...' : '');
    var idx = fullText.toLowerCase().indexOf(keyword.toLowerCase());
    if (idx < 0) return IOT.esc(fullText.slice(0, 78));
    var s = Math.max(0, idx - 32), e = Math.min(fullText.length, idx + keyword.length + 44);
    return (s > 0 ? '...' : '') + IOT.esc(fullText.slice(s, idx)) +
      '<mark style="background:var(--iot-accent);color:var(--iot-accent-text);padding:0 3px;border-radius:3px;font-weight:700;">' + IOT.esc(fullText.slice(idx, idx + keyword.length)) + '</mark>' +
      IOT.esc(fullText.slice(idx + keyword.length, e)) + (e < fullText.length ? '...' : '');
  }

  function renderDrawer() {
    var dr = document.getElementById('iot-rd-drawer');
    if (!dr) return;
    if (!state.drawer) { dr.style.display = 'none'; return; }
    dr.style.display = 'flex';
    var st = IOT.settings, pal = getPal();

    if (state.drawer === 'toc') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">章节目录与记录搜索器 (' + state.chapters.length + ')</span>' +
          '<div style="display:flex;gap:5px;align-items:center;"><button type="button" class="iot-btn' + (!state.tocDetail ? ' is-primary' : '') + '" id="iot-toc-m1" style="height:24px;font-size:11px;">简略</button><button type="button" class="iot-btn' + (state.tocDetail ? ' is-primary' : '') + '" id="iot-toc-m2" style="height:24px;font-size:11px;">缩览上下文</button><button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button></div></div>' +
        '<div style="display:flex;gap:6px;"><input type="text" class="iot-input" id="iot-toc-q" style="flex:1;" placeholder="搜剧情关键词看周边段落，或输 #楼层号..."/><button type="button" class="iot-btn" id="iot-toc-cur">定位当前</button></div>' +
        '<div id="iot-toc-list" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:6px;max-height:50vh;"></div>';

      var listEl = dr.querySelector('#iot-toc-list'), inpQ = dr.querySelector('#iot-toc-q');
      function paintToc(kw) {
        var q = String(kw || '').trim(), qLow = q.toLowerCase();
        var floorNum = q.indexOf('#') === 0 ? Number(q.slice(1)) : NaN;
        var arr = state.chapters.filter(function (c) {
          if (!isNaN(floorNum)) return Number(c.mid) === floorNum;
          return !qLow || (c.title + '\n' + c.paras.join('\n')).toLowerCase().indexOf(qLow) >= 0;
        });
        listEl.innerHTML = arr.map(function (c) {
          var on = c.idx === state.chapIdx;
          return '<div data-toc-row="' + c.idx + '" style="padding:8px 10px;border-radius:9px;background:' + (on ? 'var(--iot-accent-soft)' : 'var(--iot-card)') + ';border:1px solid ' + (on ? 'var(--iot-accent)' : 'var(--iot-border)') + ';display:flex;flex-direction:column;gap:5px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><div style="min-width:0;flex:1;"><span style="font-size:11px;color:var(--iot-accent);font-weight:700;">' + (c.mid !== undefined ? ('#' + c.mid + '楼') : ('第' + (c.idx + 1) + '章')) + ' · ' + IOT.esc(c.speaker || '') + '</span><div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc(c.title) + '</div></div>' +
              '<div style="display:flex;gap:4px;flex-shrink:0;"><button type="button" class="iot-btn is-primary" data-jump-idx="' + c.idx + '" style="height:24px;padding:0 8px;font-size:11px;">进入阅读</button>' +
              (c.mid !== undefined && state.sourceType === 'chat' ? '<button type="button" class="iot-ic-btn" data-star-mid="' + c.mid + '" style="width:24px;height:24px;">' + IOT.svg('bookmark', 13) + '</button>' : '') + '</div></div>' +
            ((state.tocDetail || q) ? ('<div style="font-size:11.5px;line-height:1.55;color:var(--iot-text-sub);background:var(--iot-input-bg);padding:6px 8px;border-radius:6px;">' + buildKeywordSnippetHtml(c.paras.join(' '), q.indexOf('#') === 0 ? '' : q) + '</div>') : '') + '</div>';
        }).join('');
      }
      paintToc('');
      var scrollToCur = function () { var r = listEl.querySelector('[data-toc-row="' + state.chapIdx + '"]'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' }); };
      requestAnimationFrame(scrollToCur);
      dr.querySelector('#iot-toc-cur').onclick = scrollToCur;
      dr.querySelector('#iot-toc-m1').onclick = function () { state.tocDetail = false; renderDrawer(); };
      dr.querySelector('#iot-toc-m2').onclick = function () { state.tocDetail = true; renderDrawer(); };
      inpQ.oninput = function () { paintToc(inpQ.value); };
      listEl.onclick = function (e) {
        var stBtn = e.target.closest('[data-star-mid]');
        if (stBtn && IOT.vault) { IOT.vault.openFloorCutter(stBtn.getAttribute('data-star-mid'), false); return; }
        var jp = e.target.closest('[data-jump-idx]');
        if (jp) { state.chapIdx = Number(jp.getAttribute('data-jump-idx')); rebuildPages(); state.pageIdx = 0; state.drawer = ''; renderDrawer(); renderReaderStage(0); saveReadingProgress(); }
      };

    } else if (state.drawer === 'reply') {
      dr.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12.5px;font-weight:700;color:var(--iot-accent);">免退出阅读 · 直发消息推进剧情</span><button type="button" class="iot-ic-btn" data-close-dr="1">' + IOT.svg('close', 15) + '</button></div>' +
        '<div style="display:flex;gap:6px;"><input type="text" class="iot-input" id="iot-rd-direct-inp" style="flex:1;height:34px;" placeholder="写下回复发送给酒馆..."/><button type="button" class="iot-btn is-primary" id="iot-rd-direct-send" style="height:34px;">' + IOT.svg('send', 13) + '<span>发送</span></button></div>';
      dr.querySelector('#iot-rd-direct-send').onclick = function () {
        var txt = dr.querySelector('#iot-rd-direct-inp').value.trim();
        var stTa = document.getElementById('send_textarea'), stBtn = document.getElementById('send_but');
        if (!txt || !stTa || !stBtn) { IOT.toast('未找到酒馆输入框或内容为空'); return; }
        stTa.value = txt; stTa.dispatchEvent(new Event('input', { bubbles: true })); stBtn.click();
        state.drawer = ''; renderDrawer(); IOT.toast('已发送！新回复生成后将自动同步至阅读器');
      };

    } else if (state.drawer === 'settings') {
      var tabs = [['color', '色彩/样式'], ['typo', '排版/翻页'], ['bg', '壁纸/动效'], ['audio', '歌单/听书'], ['source', '跨卡书源']];
      var subHtml = '';

      if (state.setTab === 'color') {
        var rStyles = [['tomato', '番茄极简'], ['jjwxc', '晋江言情'], ['reeden', 'Reeden书卷'], ['classic', '古典线装']];
        subHtml =
          '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;">' + rStyles.map(function (rs) { return '<button type="button" class="iot-btn' + ((st.readerStyle || 'tomato') === rs[0] ? ' is-primary' : '') + '" data-rsty="' + rs[0] + '" style="padding:0 4px;font-size:11.5px;">' + rs[1] + '</button>'; }).join('') + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;">' +
            IOT.data.PAPER_PALETTES.slice(0, 6).concat([IOT.data.PAPER_PALETTES[6], IOT.data.PAPER_PALETTES[8], IOT.data.PAPER_PALETTES[10]]).map(function (p) {
              var on = st.readerPalette === p.id;
              return '<button type="button" data-rpal="' + p.id + '" style="padding:8px;border-radius:9px;background:' + p.paper + ';color:' + p.text + ';border:' + (on ? ('2px solid ' + p.accent) : ('1px solid ' + p.border)) + ';text-align:left;cursor:pointer;"><div style="font-size:15px;font-weight:700;">Aa</div><div style="font-size:11px;opacity:0.82;">' + IOT.esc(p.short) + '</div></button>';
            }).join('') + '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12px;color:var(--iot-text-sub);">三通道自定纸底 / 正文 / 强调色</span><button type="button" class="iot-btn" id="iot-rd-cwheel" data-open-cwheel="1">' + IOT.svg('palette', 13) + '<span>打开大色环</span></button></div>';

      } else if (state.setTab === 'typo') {
        subHtml =
          '<div style="display:flex;gap:6px;"><button type="button" class="iot-btn' + (st.readerPageMode !== 'paged' ? ' is-primary' : '') + '" data-pm="scroll" style="flex:1;">上下长卷滚动</button><button type="button" class="iot-btn' + (st.readerPageMode === 'paged' ? ' is-primary' : '') + '" data-pm="paged" style="flex:1;">左右仿真滑页</button></div>' +
          (st.readerPageMode === 'paged' ? ('<label style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:6px 9px;border-radius:7px;background:var(--iot-card);cursor:pointer;"><span>显示屏幕左右两侧独立翻页按钮</span><input type="checkbox" id="iot-rd-edgechk" ' + (st.rdEdgeBtns !== false ? 'checked' : '') + '/></label>') : '') +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;">字号</span><div style="display:flex;align-items:center;gap:5px;"><button type="button" class="iot-btn" data-fs="-1">-</button><span>' + st.readerSize + '</span><button type="button" class="iot-btn" data-fs="1">+</button></div></div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-size:12px;">行距</span><div style="display:flex;align-items:center;gap:5px;"><button type="button" class="iot-btn" data-lh="-0.1">-</button><span>' + Number(st.readerLineHeight).toFixed(1) + '</span><button type="button" class="iot-btn" data-lh="0.1">+</button></div></div></div>' +
          '<div style="display:flex;align-items:center;gap:8px;"><span style="font-size:12px;">页边距</span><input type="range" class="iot-slim-range" id="iot-rd-mg" style="flex:1;" min="10" max="44" value="' + (st.readerMargin || 22) + '"/></div>' +
          '<div style="display:flex;align-items:center;gap:8px;"><span style="font-size:12px;">正文字库</span><div id="iot-rd-font-slot" style="flex:1;"></div></div>' +
          '<div style="padding:8px 10px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<label style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;cursor:pointer;"><span>双引号 “台词” 独立字体与颜色</span><input type="checkbox" id="iot-rd-qon" ' + (st.rdQuoteOn ? 'checked' : '') + '/></label>' +
            (st.rdQuoteOn ? ('<div style="display:flex;gap:6px;align-items:center;"><div id="iot-rd-qfont-slot" style="flex:1;"></div><button type="button" class="iot-btn" id="iot-rd-qcol" data-open-cwheel="1"><span style="width:12px;height:12px;border-radius:50%;background:' + (st.rdQuoteColor || pal.accent) + ';"></span><span>台词色</span></button></div>') : '') + '</div>';

      } else if (state.setTab === 'bg') {
        var fxs = [['none', '无动效'], ['sakura', '精绘落樱'], ['snow', '鹅毛柔雪'], ['rain', '微雨听风'], ['dust', '浮光微尘']];
        var wps = IOT.data.getWallpapers();
        subHtml =
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' + fxs.map(function (f) { return '<button type="button" class="iot-btn' + ((st.readerFx || 'none') === f[0] ? ' is-primary' : '') + '" data-rfx="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">' +
            [['default', '默认色'], ['accent', '随当前色卡'], ['custom', '自选动效色']].map(function (cm) { return '<button type="button" class="iot-btn' + ((st.rdFxColorMode || 'default') === cm[0] ? ' is-primary' : '') + '" data-fxcm="' + cm[0] + '" style="height:24px;font-size:11px;">' + cm[1] + '</button>'; }).join('') +
            (st.rdFxColorMode === 'custom' ? '<button type="button" class="iot-btn" id="iot-fx-cpick" data-open-cwheel="1" style="height:24px;"><span style="width:12px;height:12px;border-radius:50%;background:' + (st.rdFxCustomColor || '#ff9ebb') + ';"></span><span>选色</span></button>' : '') + '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--iot-border);"><span style="font-size:11.5px;color:var(--iot-text-sub);">永久壁纸库 (' + wps.length + ' 张)</span><div style="display:flex;gap:5px;"><button type="button" class="iot-btn is-primary" id="iot-rd-up-wp" style="height:25px;">+ 传壁纸</button>' + (st.activeWallpaperId ? '<button type="button" class="iot-btn" id="iot-rd-off-wp" style="height:25px;">切回纯色</button>' : '') + '</div></div>' +
          (st.activeWallpaperId ? ('<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11px;"><div><div>浓度</div><input type="range" class="iot-slim-range" id="iot-wp-op" style="width:100%;" min="8" max="95" value="' + (st.wpOpacity === undefined ? 32 : st.wpOpacity) + '"/></div><div><div>压暗护眼</div><input type="range" class="iot-slim-range" id="iot-wp-dim" style="width:100%;" min="0" max="75" value="' + (st.wpDim || 0) + '"/></div><div><div>柔焦模糊</div><input type="range" class="iot-slim-range" id="iot-wp-blr" style="width:100%;" min="0" max="14" value="' + (st.wpBlur || 0) + '"/></div></div>') : '') +
          (wps.length ? ('<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">' + wps.map(function (w) { var on = st.activeWallpaperId === w.id; return '<div style="position:relative;height:50px;border-radius:7px;overflow:hidden;border:' + (on ? '2px solid var(--iot-accent)' : '1px solid var(--iot-border)') + ';cursor:pointer;" data-pick-wp="' + IOT.esc(w.id) + '"><img src="' + w.url + '" style="width:100%;height:100%;object-fit:cover;"/><span data-del-wp="' + IOT.esc(w.id) + '" style="position:absolute;right:2px;top:2px;background:rgba(0,0,0,0.65);color:#fff;font-size:10px;padding:1px 5px;border-radius:4px;">✕</span></div>'; }).join('') + '</div>') : '');

      } else if (state.setTab === 'audio') {
        var albums = IOT.data.getMusicAlbums();
        var curAlb = albums.find(function (a) { return a.id === st.activeAlbumId; }) || albums[0];
        var savedIds = {}; curAlb.tracks.forEach(function (t) { savedIds[t.url] = true; });
        var activeNoise = IOT.data.getActiveNoise();

        subHtml =
          '<div style="padding:8px 10px;border-radius:9px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12px;font-weight:700;color:var(--iot-accent);">TTS 听书 (' + (st.ttsProvider === 'openai' ? '真人语音API' : '系统音色·可在设置配真人API') + ')</span><button type="button" class="iot-btn is-primary" id="iot-tts-play" style="height:25px;">' + IOT.svg('volume', 13) + '<span>' + (state.speakingTts ? '停止' : '朗读本章') + '</span></button></div>' +
            '<div style="display:flex;gap:5px;align-items:center;"><button type="button" class="iot-btn' + (st.ttsMode === 'quote' ? ' is-primary' : '') + '" data-ttsm="quote" style="height:23px;font-size:11px;">只读双引号</button><button type="button" class="iot-btn' + (st.ttsMode !== 'quote' ? ' is-primary' : '') + '" data-ttsm="full" style="height:23px;font-size:11px;">读全文</button><span style="font-size:11px;margin-left:auto;">语速</span><input type="range" class="iot-slim-range" id="iot-tts-rate" style="width:60px;" min="0.7" max="1.6" step="0.1" value="' + (st.ttsRate || 1.0) + '"/></div></div>' +

          '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;"><span style="font-size:11.5px;color:var(--iot-text-sub);">柔音：</span>' +
            [['rain', '深林柔雨'], ['fire', '暖炉微火'], ['ocean', '远海慢潮']].map(function (ns) { return '<button type="button" class="iot-btn' + (activeNoise === ns[0] ? ' is-primary' : '') + '" data-noise="' + ns[0] + '" style="height:23px;font-size:11px;">' + ns[1] + '</button>'; }).join('') +
            (st.customNoiseUrl ? ('<button type="button" class="iot-btn' + (activeNoise === 'custom' ? ' is-primary' : '') + '" data-noise="custom" style="height:23px;font-size:11px;">自定环境音</button>') : '') + '</div>' +

          '<div style="padding:9px 10px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:7px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span style="font-size:12px;font-weight:700;color:var(--iot-accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (state.currentTrack ? ('♪ ' + IOT.esc(state.currentTrack.title + ' - ' + state.currentTrack.artist)) : '点选歌单合集播放或搜歌收藏') + '</span>' +
              '<div style="display:flex;gap:4px;flex-shrink:0;"><button type="button" class="iot-btn' + (st.floatingLyrics ? ' is-primary' : '') + '" id="iot-m-lrc" style="height:24px;padding:0 7px;font-size:11px;" title="桌面悬浮同步歌词">词</button><button type="button" class="iot-btn" id="iot-m-prev" style="height:24px;padding:0 6px;">|◀</button><button type="button" class="iot-btn is-primary" id="iot-m-toggle" style="height:24px;padding:0 8px;">' + (state.playingMusic ? '暂停' : '播放') + '</button><button type="button" class="iot-btn" id="iot-m-next" style="height:24px;padding:0 6px;">▶|</button></div></div>' +
            '<div style="display:flex;gap:5px;align-items:center;"><input type="text" class="iot-input" id="iot-m-kw" style="flex:1;height:28px;" placeholder="搜歌名/歌手，或贴网易云歌单链接存入合集..."/><button type="button" class="iot-btn is-primary" id="iot-m-search" style="height:28px;">搜索</button>' + (state.searchTracks.length ? '<button type="button" class="iot-btn" id="iot-m-closesearch" style="height:28px;padding:0 7px;">收起✕</button>' : '') + '</div>' +
            (state.searchTracks.length ? ('<div style="max-height:125px;overflow-y:auto;padding:5px;border-radius:7px;background:var(--iot-input-bg);display:flex;flex-direction:column;gap:4px;"><div style="font-size:10.5px;color:var(--iot-text-sub);">点左侧歌名仅试听，点右侧☆静默收藏至《' + IOT.esc(curAlb.name) + '》：</div>' +
              state.searchTracks.slice(0, 16).map(function (t, idx) { var isSaved = !!savedIds[t.url]; return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px;padding:3px 4px;"><span data-preview-s="' + idx + '" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;">▶ ' + IOT.esc(t.title + ' · ' + t.artist) + '</span><button type="button" class="iot-btn' + (isSaved ? ' is-primary' : '') + '" data-fav-s="' + idx + '" style="height:22px;padding:0 7px;font-size:11px;">' + (isSaved ? '✓已藏' : '☆收藏') + '</button></div>'; }).join('') + '</div>') : '') +
            '<div style="display:flex;gap:5px;align-items:center;padding-top:3px;border-top:1px solid var(--iot-border);"><span style="font-size:11px;color:var(--iot-text-sub);">歌单合集：</span><div id="iot-m-alb-dd" style="flex:1;"></div><button type="button" class="iot-btn" id="iot-m-newalb" style="height:26px;font-size:11px;">+新歌单</button></div>' +
            (curAlb.tracks.length ? ('<div style="max-height:110px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;">' + curAlb.tracks.map(function (t, idx) { var playingThis = state.currentTrack && state.currentTrack.url === t.url; return '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 5px;border-radius:5px;background:' + (playingThis ? 'var(--iot-accent-soft)' : 'transparent') + ';color:' + (playingThis ? 'var(--iot-accent)' : 'var(--iot-text)') + ';"><span data-play-alb="' + idx + '" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;">' + (idx + 1) + '. ' + IOT.esc(t.title + ' - ' + t.artist) + '</span><span data-del-alb="' + idx + '" style="cursor:pointer;opacity:0.65;padding:0 5px;">✕</span></div>'; }).join('') + '</div>') : '<div style="font-size:11px;color:var(--iot-text-sub);text-align:center;padding:6px;">当前合集《' + IOT.esc(curAlb.name) + '》暂无收藏曲目</div>') + '</div>';

      } else {
        var books = IOT.data.getBooks();
        subHtml =
          '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="iot-btn' + (state.sourceType === 'chat' ? ' is-primary' : '') + '" data-src-chat="1">当前活跃窗口</button><button type="button" class="iot-btn" id="iot-rd-imp-txt">' + IOT.svg('upload', 13) + '<span>导入 TXT/MD</span></button></div>' +
          '<div style="padding:8px 10px;border-radius:9px;background:var(--iot-card);border:1px solid var(--iot-border);display:flex;flex-direction:column;gap:7px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:12px;font-weight:700;color:var(--iot-accent);">' + (state.pickedCharObj ? ('角色：' + IOT.esc(state.pickedCharObj.name) + ' 的聊天分支') : '跨窗口读取其他角色 & 分支章节') + '</span>' + (state.pickedCharObj ? '<button type="button" class="iot-btn" id="iot-br-back" style="height:23px;font-size:11px;">← 换角色</button>' : '') + '</div>' +
            '<input type="text" class="iot-input" id="iot-br-search" style="height:28px;" placeholder="' + (state.pickedCharObj ? '搜索分支聊天文件名...' : '搜索角色名称...') + '" value="' + IOT.esc(state.charSearchKw) + '"/>' +
            '<div id="iot-branch-browser" style="max-height:165px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;"></div></div>' +
          (books.length ? ('<div style="display:flex;flex-wrap:wrap;gap:6px;">' + books.map(function (b) { return '<button type="button" class="iot-btn' + (state.sourceType === 'book' && state.sourceKey === b.id ? ' is-primary' : '') + '" data-src-book="' + IOT.esc(b.id) + '">' + IOT.esc(b.title) + '</button>'; }).join('') + '</div>') : '');
      }

      dr.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;font-size:11px;color:var(--iot-text-sub);"><span>进度 ' + (state.chapIdx + 1) + '/' + state.chapters.length + '</span><input type="range" class="iot-slim-range" id="iot-rd-prog" style="flex:1;" min="0" max="' + Math.max(0, state.chapters.length - 1) + '" value="' + state.chapIdx + '"/>' + (state.sourceType === 'chat' ? '<button type="button" class="iot-btn" id="iot-rd-open-reply" style="height:23px;font-size:11px;">回消息</button>' : '') + '<button type="button" class="iot-ic-btn" data-close-dr="1" style="width:24px;height:24px;">' + IOT.svg('close', 14) + '</button></div>' +
        '<div style="display:flex;gap:3px;background:var(--iot-input-bg);padding:3px;border-radius:8px;overflow-x:auto;scrollbar-width:none;">' + tabs.map(function (t) { return '<button type="button" class="iot-btn' + (state.setTab === t[0] ? ' is-primary' : '') + '" data-stab="' + t[0] + '" style="flex:1;height:25px;border:0;font-size:11.5px;padding:0 6px;">' + t[1] + '</button>'; }).join('') + '</div>' + subHtml;

      dr.querySelector('#iot-rd-prog').onchange = function (e) { state.chapIdx = Number(e.target.value); rebuildPages(); state.pageIdx = 0; renderReaderStage(0); saveReadingProgress(); renderDrawer(); };
      var repBtn = dr.querySelector('#iot-rd-open-reply'); if (repBtn) repBtn.onclick = function () { state.drawer = 'reply'; renderDrawer(); };
      var fSlot = dr.querySelector('#iot-rd-font-slot');
      if (fSlot) fSlot.appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: f.short, fontStack: f.stack }; }), st.readerFont, function (v) { st.readerFont = v; IOT.data.saveSettings(); renderReaderStage(); }, '正文'));
      var mg = dr.querySelector('#iot-rd-mg'); if (mg) mg.oninput = function (e) { st.readerMargin = Number(e.target.value); IOT.data.saveSettings(); renderReaderStage(); };
      var edgeChk = dr.querySelector('#iot-rd-edgechk'); if (edgeChk) edgeChk.onchange = function () { st.rdEdgeBtns = !!edgeChk.checked; IOT.data.saveSettings(); renderReaderStage(); };
      var qOn = dr.querySelector('#iot-rd-qon'); if (qOn) qOn.onchange = function () { st.rdQuoteOn = !!qOn.checked; IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); };
      var qfSlot = dr.querySelector('#iot-rd-qfont-slot');
      if (qfSlot) qfSlot.appendChild(IOT.data.createSearchDropdown(IOT.data.getAllFonts().map(function (f) { return { value: f.id, label: f.name, short: '台词:' + f.short, fontStack: f.stack }; }), st.rdQuoteFont || 'kaiti', function (v) { st.rdQuoteFont = v; IOT.data.saveSettings(); renderReaderStage(); }, '台词字体'));
      var qColBtn = dr.querySelector('#iot-rd-qcol');
      if (qColBtn) qColBtn.onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(qColBtn, st.rdQuoteColor || pal.accent, function (hx) { st.rdQuoteColor = hx; IOT.data.saveSettings(); renderReaderStage(); }); };

      var cw = dr.querySelector('#iot-rd-cwheel');
      if (cw) cw.onclick = function (e) {
        e.stopPropagation();
        IOT.brush.openColorWheel(cw, pal.paper, function (hx, chKey) {
          st.readerPalette = 'custom_live'; state.customPal = IOT.data.buildSmartPaletteFromPaperHex(pal.paper, state.customPal || pal, chKey || 'paper', hx);
          IOT.data.saveSettings(); renderReaderStage();
        }, [{ key: 'paper', label: '纸底色', hex: pal.paper }, { key: 'text', label: '正文色', hex: pal.text }, { key: 'accent', label: '强调色', hex: pal.accent }]);
      };

      var fxPick = dr.querySelector('#iot-fx-cpick'); if (fxPick) fxPick.onclick = function (e) { e.stopPropagation(); IOT.brush.openColorWheel(fxPick, st.rdFxCustomColor || '#ff9ebb', function (hx) { st.rdFxCustomColor = hx; IOT.data.saveSettings(); refreshAmbientFx(); }); };
      var wpUp = dr.querySelector('#iot-rd-up-wp'); if (wpUp) wpUp.onclick = function () { document.getElementById('iot-rd-wp-file').click(); };
      var wpOff = dr.querySelector('#iot-rd-off-wp'); if (wpOff) wpOff.onclick = function () { st.activeWallpaperId = ''; IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); };
      var wpOp = dr.querySelector('#iot-wp-op'); if (wpOp) wpOp.oninput = function (e) { st.wpOpacity = Number(e.target.value); IOT.data.saveSettings(); renderReaderStage(); };
      var wpDim = dr.querySelector('#iot-wp-dim'); if (wpDim) wpDim.oninput = function (e) { st.wpDim = Number(e.target.value); IOT.data.saveSettings(); renderReaderStage(); };
      var wpBlr = dr.querySelector('#iot-wp-blr'); if (wpBlr) wpBlr.oninput = function (e) { st.wpBlur = Number(e.target.value); IOT.data.saveSettings(); renderReaderStage(); };

      var ttsBtn = dr.querySelector('#iot-tts-play'); if (ttsBtn) ttsBtn.onclick = toggleTtsReadCurrent;
      var ttsRate = dr.querySelector('#iot-tts-rate'); if (ttsRate) ttsRate.oninput = function (e) { st.ttsRate = Number(e.target.value); IOT.data.saveSettings(); };

      var albDd = dr.querySelector('#iot-m-alb-dd');
      if (albDd) {
        var albs = IOT.data.getMusicAlbums();
        albDd.appendChild(IOT.data.createSearchDropdown(albs.map(function (a) { return { value: a.id, label: a.name + ' (' + a.tracks.length + '首)', short: a.name + ' (' + a.tracks.length + ')' }; }), st.activeAlbumId, function (v) { st.activeAlbumId = v; IOT.data.saveSettings(); renderDrawer(); }, '歌单合集'));
      }
      var newAlbBtn = dr.querySelector('#iot-m-newalb');
      if (newAlbBtn) newAlbBtn.onclick = function () {
        var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:5px;';
        row.innerHTML = '<input type="text" class="iot-input" style="flex:1;height:26px;" placeholder="新歌单合集名称..."/><button type="button" class="iot-btn is-primary" style="height:26px;">创建</button>';
        newAlbBtn.parentNode.after(row);
        row.querySelector('button').onclick = async function () {
          var nm = row.querySelector('input').value.trim(); if (!nm) return;
          var albs2 = IOT.data.getMusicAlbums(), nid = 'alb_' + Date.now();
          albs2.push({ id: nid, name: nm, tracks: [] }); await IOT.data.saveMusicAlbumsAsync(albs2);
          st.activeAlbumId = nid; IOT.data.saveSettings(); renderDrawer();
        };
      };
      var lrcBtn = dr.querySelector('#iot-m-lrc');
      if (lrcBtn) lrcBtn.onclick = function () {
        st.floatingLyrics = !st.floatingLyrics; IOT.data.saveSettings(); syncFloatingLyricsVisibility(); renderDrawer();
        IOT.toast(st.floatingLyrics ? '已开启悬浮歌词（可拖动或点小锁触摸穿透）' : '已关闭悬浮歌词');
      };
      var mCloseS = dr.querySelector('#iot-m-closesearch'); if (mCloseS) mCloseS.onclick = function () { state.searchTracks = []; renderDrawer(); };

      var mSearch = dr.querySelector('#iot-m-search');
      if (mSearch) mSearch.onclick = async function () {
        var kw = dr.querySelector('#iot-m-kw').value.trim(); if (!kw) return;
        IOT.toast('正在多线路检索音乐...');
        var isLink = /playlist|song|http|^\d{6,}$/i.test(kw);
        var tracks = isLink ? await IOT.data.parseMusicLinkOrPlaylist(kw) : await IOT.data.searchMusicOnline(kw);
        if (!tracks.length) { IOT.toast('未搜到可播音源，可换个关键词试试'); return; }
        if (isLink && tracks.length > 1) {
          var albs3 = IOT.data.getMusicAlbums(), targetA = albs3.find(function (a) { return a.id === st.activeAlbumId; }) || albs3[0];
          targetA.tracks = tracks.concat(targetA.tracks); await IOT.data.saveMusicAlbumsAsync(albs3);
          IOT.toast('已整单收藏 ' + tracks.length + ' 首歌至《' + targetA.name + '》！'); renderDrawer();
        } else { state.searchTracks = tracks; renderDrawer(); }
      };
      var mToggle = dr.querySelector('#iot-m-toggle');
      if (mToggle) mToggle.onclick = function () {
        if (!musicAudio || !state.currentTrack) {
          var albs0 = IOT.data.getMusicAlbums(), a0 = albs0.find(function (x) { return x.id === st.activeAlbumId; }) || albs0[0];
          if (a0 && a0.tracks.length) playSingleTrackObject(a0.tracks[0], a0.id, 0);
          else IOT.toast('当前合集为空，请先搜歌试听或收藏');
          return;
        }
        if (state.playingMusic) { musicAudio.pause(); state.playingMusic = false; } else { musicAudio.play(); state.playingMusic = true; }
        renderDrawer();
      };
      var mPrev = dr.querySelector('#iot-m-prev'); if (mPrev) mPrev.onclick = function () { stepAlbumTrack(-1); };
      var mNext = dr.querySelector('#iot-m-next'); if (mNext) mNext.onclick = function () { stepAlbumTrack(1); };

      var impTxt = dr.querySelector('#iot-rd-imp-txt'); if (impTxt) impTxt.onclick = function () { document.getElementById('iot-rd-txt-file').click(); };
      var bBrowser = dr.querySelector('#iot-branch-browser');
      if (bBrowser) {
        var paintBranchBox = async function () {
          if (!state.allCharsCache.length) state.allCharsCache = await IOT.data.fetchStCharactersList();
          var q = String(state.charSearchKw || '').toLowerCase();
          if (!state.pickedCharObj) {
            var fc = state.allCharsCache.filter(function (c) { return !q || String(c.name).toLowerCase().indexOf(q) >= 0; });
            bBrowser.innerHTML = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">' + fc.map(function (c) { return '<button type="button" class="iot-btn" data-bchar="' + IOT.esc(c.avatar) + '" style="justify-content:flex-start;overflow:hidden;text-overflow:ellipsis;">' + IOT.svg('user', 12) + '<span>' + IOT.esc(c.name) + '</span></button>'; }).join('') + '</div>';
          } else {
            var fch = state.pickedCharChats.filter(function (cf) { return !q || cf.fileName.toLowerCase().indexOf(q) >= 0; });
            bBrowser.innerHTML = fch.length ? fch.map(function (cf) { return '<button type="button" class="iot-btn" data-bfile="' + IOT.esc(cf.fileName) + '" style="justify-content:space-between;text-align:left;"><span style="overflow:hidden;text-overflow:ellipsis;">' + IOT.esc(cf.fileName) + '</span><span style="font-size:10.5px;color:var(--iot-accent);">打开 →</span></button>'; }).join('') : '<div style="font-size:11.5px;color:var(--iot-text-sub);padding:6px;">无匹配的分支记录</div>';
          }
        };
        paintBranchBox();
        var brSearch = dr.querySelector('#iot-br-search'); brSearch.oninput = function () { state.charSearchKw = brSearch.value; paintBranchBox(); };
        var brBack = dr.querySelector('#iot-br-back'); if (brBack) brBack.onclick = function () { state.pickedCharObj = null; state.charSearchKw = ''; renderDrawer(); };
        bBrowser.onclick = async function (ev) {
          var cb = ev.target.closest('[data-bchar]');
          if (cb) {
            var av = cb.getAttribute('data-bchar');
            state.pickedCharObj = state.allCharsCache.find(function (x) { return x.avatar === av; }) || { name: av, avatar: av };
            state.charSearchKw = ''; bBrowser.innerHTML = '<span style="font-size:11.5px;color:var(--iot-accent);">正在读取分支列表...</span>';
            state.pickedCharChats = await IOT.data.fetchStCharacterChats(av); renderDrawer(); return;
          }
          var fb = ev.target.closest('[data-bfile]');
          if (fb && state.pickedCharObj) {
            var fn = fb.getAttribute('data-bfile'); IOT.toast('正在载入《' + fn + '》...');
            var msgs = await IOT.data.fetchStBranchMessages(state.pickedCharObj.name, state.pickedCharObj.avatar, fn);
            if (!msgs.length) { IOT.toast('该分支暂无可读正文'); return; }
            state.sourceType = 'branch'; state.sourceKey = 'br_' + state.pickedCharObj.avatar + '_' + fn;
            state.branchMeta = { charName: state.pickedCharObj.name, avatar: state.pickedCharObj.avatar, chatFile: fn };
            state.branchMsgs = msgs; loadChaptersFromSource(); state.chapIdx = Math.max(0, state.chapters.length - 1);
            rebuildPages(); state.drawer = ''; renderDrawer(); renderReaderStage(0); saveReadingProgress();
          }
        };
      }
    }

    dr.onclick = async function (e) {
      if (e.target.closest('[data-close-dr]')) { state.drawer = ''; renderDrawer(); return; }
      var sb = e.target.closest('[data-stab]'); if (sb) { state.setTab = sb.getAttribute('data-stab'); renderDrawer(); return; }
      var rsty = e.target.closest('[data-rsty]'); if (rsty) { st.readerStyle = rsty.getAttribute('data-rsty'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var rp = e.target.closest('[data-rpal]'); if (rp) { st.readerPalette = rp.getAttribute('data-rpal'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var fs = e.target.closest('[data-fs]'); if (fs) { st.readerSize = IOT.clamp((st.readerSize || 16) + Number(fs.getAttribute('data-fs')), 12, 28); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var lh = e.target.closest('[data-lh]'); if (lh) { st.readerLineHeight = IOT.clamp(Number(((st.readerLineHeight || 1.9) + Number(lh.getAttribute('data-lh'))).toFixed(1)), 1.4, 2.6); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var pm = e.target.closest('[data-pm]'); if (pm) { st.readerPageMode = pm.getAttribute('data-pm'); IOT.data.saveSettings(); rebuildPages(); renderReaderStage(0); renderDrawer(); return; }
      var rfx = e.target.closest('[data-rfx]'); if (rfx) { st.readerFx = rfx.getAttribute('data-rfx'); IOT.data.saveSettings(); refreshAmbientFx(); renderDrawer(); return; }
      var fxcm = e.target.closest('[data-fxcm]'); if (fxcm) { st.rdFxColorMode = fxcm.getAttribute('data-fxcm'); IOT.data.saveSettings(); refreshAmbientFx(); renderDrawer(); return; }
      var dWp = e.target.closest('[data-del-wp]');
      if (dWp) {
        e.stopPropagation(); var wid = dWp.getAttribute('data-del-wp');
        await IOT.data.saveWallpapersAsync(IOT.data.getWallpapers().filter(function (w) { return w.id !== wid; }));
        if (st.activeWallpaperId === wid) { st.activeWallpaperId = ''; IOT.data.saveSettings(); }
        renderReaderStage(); renderDrawer(); return;
      }
      var pWp = e.target.closest('[data-pick-wp]'); if (pWp) { st.activeWallpaperId = pWp.getAttribute('data-pick-wp'); IOT.data.saveSettings(); renderReaderStage(); renderDrawer(); return; }
      var ttsm = e.target.closest('[data-ttsm]'); if (ttsm) { st.ttsMode = ttsm.getAttribute('data-ttsm'); IOT.data.saveSettings(); renderDrawer(); return; }
      var ns = e.target.closest('[data-noise]'); if (ns) { IOT.data.toggleAmbientNoise(ns.getAttribute('data-noise')); renderDrawer(); return; }
      var prevS = e.target.closest('[data-preview-s]');
      if (prevS) { playSingleTrackObject(state.searchTracks[Number(prevS.getAttribute('data-preview-s'))], '', -1); return; }
      var favS = e.target.closest('[data-fav-s]');
      if (favS) {
        var tr = state.searchTracks[Number(favS.getAttribute('data-fav-s'))], albs = IOT.data.getMusicAlbums();
        var curA = albs.find(function (a) { return a.id === st.activeAlbumId; }) || albs[0];
        if (!curA.tracks.some(function (x) { return x.url === tr.url; })) {
          curA.tracks.unshift(tr); await IOT.data.saveMusicAlbumsAsync(albs);
          IOT.toast('已收藏至歌单《' + curA.name + '》'); renderDrawer();
        }
        return;
      }
      var pAlb = e.target.closest('[data-play-alb]');
      if (pAlb) {
        var idx = Number(pAlb.getAttribute('data-play-alb')), curA2 = IOT.data.getMusicAlbums().find(function (a) { return a.id === st.activeAlbumId; });
        if (curA2 && curA2.tracks[idx]) playSingleTrackObject(curA2.tracks[idx], curA2.id, idx);
        return;
      }
      var dAlb = e.target.closest('[data-del-alb]');
      if (dAlb) {
        var albsD = IOT.data.getMusicAlbums(), curAD = albsD.find(function (a) { return a.id === st.activeAlbumId; });
        if (curAD) { curAD.tracks.splice(Number(dAlb.getAttribute('data-del-alb')), 1); await IOT.data.saveMusicAlbumsAsync(albsD); renderDrawer(); }
        return;
      }
      if (e.target.closest('[data-src-chat]')) {
        state.sourceType = 'chat'; loadChaptersFromSource(); state.chapIdx = Math.max(0, state.chapters.length - 1); rebuildPages();
        renderReaderStage(0); renderDrawer(); saveReadingProgress(); return;
      }
      var bk = e.target.closest('[data-src-book]');
      if (bk) { state.sourceType = 'book'; state.sourceKey = bk.getAttribute('data-src-book'); state.chapIdx = 0; loadChaptersFromSource(); renderReaderStage(0); renderDrawer(); saveReadingProgress(); }
    };
  }

  function applyPipGeometry(ov) {
    if (state.pip) {
      IOT.setFocusShield('reader', false);
      ov.style.cssText = 'position:fixed;right:12px;top:72px;left:auto;bottom:auto;width:305px;height:420px;border-radius:14px;border:1.5px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);overflow:hidden;display:flex;flex-direction:column;pointer-events:auto;z-index:2147483015;';
    } else {
      IOT.setFocusShield('reader', state.open);
      ov.style.cssText = '';
    }
    var pipHandle = document.getElementById('iot-rd-pip-resize'); if (pipHandle) pipHandle.style.display = state.pip ? 'block' : 'none';
    var topbar = document.getElementById('iot-rd-topbar'); if (topbar) topbar.style.display = (state.chrome || state.pip) ? 'flex' : 'none';
    refreshAmbientFx();
  }

  function toggleMenuByTwoFingers() {
    var topbar = document.getElementById('iot-rd-topbar');
    if (state.drawer) {
      state.drawer = ''; state.chrome = false;
      if (topbar && !state.pip) topbar.style.display = 'none';
      renderDrawer();
    } else {
      state.chrome = true; if (topbar) topbar.style.display = 'flex';
      state.drawer = 'settings'; renderDrawer();
    }
  }

  function mountReaderShell() {
    var root = document.getElementById('iot-root');
    if (!root || document.getElementById('iot-rd-overlay')) return;
    var ov = document.createElement('div');
    ov.id = 'iot-rd-overlay'; ov.className = 'iot-fullscreen-overlay';
    ov.innerHTML =
      '<div id="iot-rd-wp"></div><div id="iot-rd-dim"></div>' +
      '<div class="iot-topbar-38" id="iot-rd-topbar" style="display:none;position:relative;z-index:8;touch-action:none;">' +
        '<div style="display:flex;align-items:center;gap:4px;min-width:0;flex:1;"><button type="button" class="iot-ic-btn" data-rtop="close">' + IOT.svg('back', 17) + '</button><button type="button" class="iot-btn" data-rtop="toc" style="height:26px;padding:0 8px;">' + IOT.svg('list', 13) + '<span>目录/搜词</span></button><span id="iot-rd-top-title" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0.85;"></span></div>' +
        '<div style="display:flex;align-items:center;gap:4px;"><button type="button" class="iot-btn" id="iot-rd-css-btn" data-rtop="rawcss" style="height:26px;padding:0 8px;"></button><button type="button" class="iot-ic-btn" data-rtop="pip" title="悬浮小窗">' + IOT.svg('pip', 15) + '</button><button type="button" class="iot-ic-btn" data-rtop="cot" title="展开思维链/小剧场">' + IOT.svg('more', 15) + '</button></div></div>' +
      '<div id="iot-rd-content"></div>' +
      '<canvas id="iot-rd-fx-cv" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6;display:none;"></canvas>' +
      '<button type="button" class="iot-edge-turn-btn" data-edge-dir="-1" style="left:6px;display:none;" title="上一页">' + IOT.svg('back', 16) + '</button>' +
      '<button type="button" class="iot-edge-turn-btn" data-edge-dir="1" style="right:6px;display:none;" title="下一页">' + IOT.svg('next', 16) + '</button>' +
      '<div id="iot-rd-drawer" style="display:none;position:absolute;left:0;right:0;bottom:0;z-index:10;background:var(--iot-panel);color:var(--iot-text);border-top:1.5px solid var(--iot-border-strong);border-radius:18px 18px 0 0;padding:13px;flex-direction:column;gap:8px;box-shadow:0 -10px 32px rgba(0,0,0,0.62);max-height:78vh;overflow-y:auto;"></div>' +
      '<div id="iot-rd-pip-resize" style="display:none;position:absolute;right:0;bottom:0;width:22px;height:22px;cursor:nwse-resize;z-index:12;background:linear-gradient(135deg,transparent 50%,var(--iot-accent) 50%);opacity:0.75;"></div>' +
      '<input type="file" id="iot-rd-txt-file" accept=".txt,.md" style="display:none;"/>' +
      '<input type="file" id="iot-rd-wp-file" accept="image/*" style="display:none;"/>';

    root.appendChild(ov);
    syncFloatingLyricsVisibility();

    Array.prototype.forEach.call(ov.querySelectorAll('[data-edge-dir]'), function (btn) {
      btn.addEventListener('click', function (e) { e.stopPropagation(); stepPageOrChapter(Number(btn.getAttribute('data-edge-dir'))); });
    });

    var topbar = ov.querySelector('#iot-rd-topbar');
    topbar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rtop]'); if (!b) return;
      var act = b.getAttribute('data-rtop');
      if (act === 'close') {
        saveReadingProgress(); stopTts(); state.open = false; state.pip = false;
        IOT.setFocusShield('reader', false); ov.classList.remove('is-open'); IOT.data.SmoothAmbientFx.stop();
      } else if (act === 'toc') { state.drawer = state.drawer === 'toc' ? '' : 'toc'; renderDrawer(); }
      else if (act === 'rawcss') { state.rawCssMode = !state.rawCssMode; renderReaderStage(0); refreshAmbientFx(); }
      else if (act === 'pip') { state.pip = !state.pip; state.drawer = ''; renderDrawer(); applyPipGeometry(ov); renderReaderStage(); }
      else if (act === 'cot') { state.showCot = !state.showCot; renderReaderStage(); IOT.toast(state.showCot ? '已展开思维链与折叠小剧场' : '已收起思维链'); }
    });

    topbar.addEventListener('pointerdown', function (e) {
      if (!state.pip || e.target.closest('button')) return;
      var r = ov.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      try { topbar.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) { ov.style.right = 'auto'; ov.style.left = IOT.clamp(r.left + ev.clientX - sx, 4, window.innerWidth - 160) + 'px'; ov.style.top = IOT.clamp(r.top + ev.clientY - sy, 4, window.innerHeight - 100) + 'px'; }
      function up() { topbar.removeEventListener('pointermove', mv); topbar.removeEventListener('pointerup', up); }
      topbar.addEventListener('pointermove', mv); topbar.addEventListener('pointerup', up);
    });

    var rz = ov.querySelector('#iot-rd-pip-resize');
    rz.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      var r = ov.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
      try { rz.setPointerCapture(e.pointerId); } catch (_) {}
      function mv(ev) { ov.style.width = IOT.clamp(r.width + ev.clientX - sx, 230, window.innerWidth - 16) + 'px'; ov.style.height = IOT.clamp(r.height + ev.clientY - sy, 240, window.innerHeight - 24) + 'px'; }
      function up() { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); }
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up);
    });

    var content = ov.querySelector('#iot-rd-content');
    content.addEventListener('scroll', function () { if (state.open && !state.pip) IOT.settings.rdLastScroll = Math.round(content.scrollTop); }, { passive: true });

    var tfActive = false, tfT0 = 0, tfX0 = 0, tfY0 = 0, tfMaxDist = 0;
    var swActive = false, swX0 = 0, swY0 = 0, swLastX = 0, swLastY = 0, swT0 = 0;
    content.addEventListener('touchstart', function (e) {
      if (!e.touches) return;
      if (e.touches.length >= 2) {
        swActive = false; tfActive = true; tfT0 = Date.now(); tfMaxDist = 0;
        tfX0 = (e.touches[0].clientX + e.touches[1].clientX) / 2; tfY0 = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      } else if (e.touches.length === 1 && !tfActive) {
        swActive = true; swT0 = Date.now(); swX0 = swLastX = e.touches[0].clientX; swY0 = swLastY = e.touches[0].clientY;
      }
    }, { passive: true });
    content.addEventListener('touchmove', function (e) {
      if (tfActive && e.touches && e.touches.length >= 2) {
        tfMaxDist = Math.max(tfMaxDist, Math.hypot((e.touches[0].clientX + e.touches[1].clientX) / 2 - tfX0, (e.touches[0].clientY + e.touches[1].clientY) / 2 - tfY0));
        return;
      }
      if (swActive && e.touches && e.touches.length === 1) {
        swLastX = e.touches[0].clientX; swLastY = e.touches[0].clientY;
        var isPaged = IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && !state.pip;
        if (isPaged && Math.abs(swLastX - swX0) > Math.abs(swLastY - swY0) * 1.2 && e.cancelable) e.preventDefault();
      }
    }, { passive: false });
    content.addEventListener('touchend', function (e) {
      if (tfActive) {
        if (!e.touches || e.touches.length === 0) {
          if (tfMaxDist < 26 && (Date.now() - tfT0) < 520) toggleMenuByTwoFingers();
          tfActive = false;
        }
        return;
      }
      if (swActive && (!e.touches || e.touches.length === 0)) {
        swActive = false;
        var isPaged = IOT.settings.readerPageMode === 'paged' && !state.rawCssMode && !state.pip;
        var dx = swLastX - swX0, dy = swLastY - swY0, dt = Date.now() - swT0;
        if (isPaged && dt < 650 && Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.15) stepPageOrChapter(dx < 0 ? 1 : -1);
      }
    });
    content.addEventListener('contextmenu', function (e) {
      if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); toggleMenuByTwoFingers(); }
    });

    content.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-nav]'); if (nav) { stepPageOrChapter(Number(nav.getAttribute('data-nav'))); return; }
      if (state.drawer) { state.drawer = ''; if (!state.pip) { state.chrome = false; topbar.style.display = 'none'; } renderDrawer(); return; }
      if (window.getSelection && !window.getSelection().isCollapsed) return;
      if (e.target.closest('button, a, summary, details, label, input, textarea, select, iframe')) return;
      var r = ov.getBoundingClientRect(), ry = (e.clientY - r.top) / Math.max(1, r.height);
      if (ry > 0.92 && state.sourceType === 'chat' && !state.pip) { state.drawer = 'reply'; renderDrawer(); }
    });

    ov.querySelector('#iot-rd-txt-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      var reader = new FileReader();
      reader.onload = async function () {
        var lines = String(reader.result || '').split(/\r?\n/), chaps = [], cur = { idx: 0, title: f.name.replace(/\.[^.]+$/, ''), paras: [] };
        lines.forEach(function (ln) {
          var t = ln.trim(); if (!t) return;
          if (/^(第[零一二三四五六七八九十百千万0-9]+[章节回卷]|#{1,3}\s+)/.test(t) && cur.paras.length >= 2) {
            chaps.push(cur); cur = { idx: chaps.length, title: t.replace(/^#+\s*/, '').slice(0, 32), paras: [] };
          } else cur.paras.push(t);
        });
        if (cur.paras.length) chaps.push(cur);
        var bk = { id: 'bk_' + Date.now(), title: f.name.replace(/\.[^.]+$/, ''), chapters: chaps };
        var books = IOT.data.getBooks(); books.unshift(bk); await IOT.data.saveBooksAsync(books);
        state.sourceType = 'book'; state.sourceKey = bk.id; state.chapIdx = 0;
        loadChaptersFromSource(); renderReaderStage(0); renderDrawer(); saveReadingProgress();
        IOT.toast('已导入《' + bk.title + '》共 ' + chaps.length + ' 章');
      };
      reader.readAsText(f);
    });

    ov.querySelector('#iot-rd-wp-file').addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      var url = await IOT.data.compressVisualFileToDataUrl(f, 1280, 0.90);
      var wps = IOT.data.getWallpapers(), item = { id: 'wp_' + Date.now(), url: url };
      wps.unshift(item); await IOT.data.saveWallpapersAsync(wps);
      IOT.settings.activeWallpaperId = item.id; IOT.data.saveSettings();
      renderReaderStage(); renderDrawer(); IOT.toast('壁纸已永久存入壁纸库！');
    });

    try {
      var ctx = IOT.getCtx(), evSrc = (ctx && ctx.eventSource) || window.eventSource, evTypes = (ctx && ctx.event_types) || window.event_types;
      var msgEvt = evTypes && (evTypes.MESSAGE_RECEIVED || evTypes.CHARACTER_MESSAGE_RENDERED);
      if (evSrc && msgEvt) evSrc.on(msgEvt, function () {
        if (state.open && state.sourceType === 'chat') {
          var atEnd = state.chapIdx >= state.chapters.length - 1;
          loadChaptersFromSource();
          if (atEnd) { state.chapIdx = state.chapters.length - 1; rebuildPages(); }
          renderReaderStage();
        }
      });
    } catch (_) {}
  }

  function openReader(jumpFloorMid) {
    mountReaderShell();
    state.open = true; state.drawer = ''; state.chrome = false;
    var curLiveKey = 'chat_' + (IOT.getChatId() || 'live'), restoreScroll = 0;
    if (jumpFloorMid !== undefined) {
      state.sourceType = 'chat'; loadChaptersFromSource();
      var found = state.chapters.find(function (c) { return String(c.mid) === String(jumpFloorMid); });
      if (found) state.chapIdx = found.idx;
    } else if (IOT.settings.rdLastKey === curLiveKey || (state.sourceType === 'book' && IOT.settings.rdLastKey === state.sourceKey)) {
      loadChaptersFromSource();
      state.chapIdx = IOT.clamp(Number(IOT.settings.rdLastChap) || 0, 0, state.chapters.length - 1);
      restoreScroll = Number(IOT.settings.rdLastScroll) || 0;
    } else {
      state.sourceType = 'chat'; loadChaptersFromSource(); state.chapIdx = Math.max(0, state.chapters.length - 1);
    }
    rebuildPages();
    var ov = document.getElementById('iot-rd-overlay');
    ov.classList.add('is-open'); applyPipGeometry(ov); renderReaderStage(restoreScroll);
    IOT.toast('双指轻点屏幕呼出菜单');
  }

  IOT.reader = { init: mountReaderShell, openReader: openReader };

})();
