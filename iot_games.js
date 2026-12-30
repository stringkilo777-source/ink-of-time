(function () {
  'use strict';

  var IOT = window.IOT;
  if (!IOT) return;

  var WORD_BANK = ['猫咪打伞', '深夜泡面', '流星雨', '旋转木马', '草莓蛋糕', '雪人围巾', '情书信封', '月亮船', '冒泡汽水', '魔法扫帚', '打瞌睡的兔子', '烟花大会'];

  var petIdleTimer = null;
  var petFadeTimer = null;
  var pictionaryScore = { user: 0, char: 0 };

  function ensureGameModal() {
    var m = document.getElementById('iot-game-modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'iot-game-modal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.82);display:none;align-items:center;justify-content:center;padding:10px;pointer-events:auto;z-index:2000065;';
      document.getElementById('iot-root').appendChild(m);
    }
    return m;
  }

  function closeGameModal() {
    var m = document.getElementById('iot-game-modal');
    if (m) { m.style.display = 'none'; m.innerHTML = ''; }
  }

  function bindMiniSketchPad(canvas, getColorFn) {
    var drawing = false, strokes = [], curPts = [];
    var dpr = Math.min(window.devicePixelRatio || 1.5, 2);
    var rect = canvas.getBoundingClientRect();
    canvas.width = Math.round((rect.width || 300) * dpr);
    canvas.height = Math.round((rect.height || 210) * dpr);
    var ctx = canvas.getContext('2d');

    function redrawAll() {
      ctx.fillStyle = '#faf6f0';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      strokes.forEach(function (st) {
        ctx.save();
        ctx.strokeStyle = st.color; ctx.lineWidth = st.size * dpr;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        st.pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x * canvas.width, p.y * canvas.height); else ctx.lineTo(p.x * canvas.width, p.y * canvas.height); });
        ctx.stroke(); ctx.restore();
      });
    }
    redrawAll();

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault(); drawing = true;
      var r = canvas.getBoundingClientRect();
      curPts = [{ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }];
      strokes.push({ color: getColorFn ? getColorFn() : '#2b2523', size: 3.2, pts: curPts });
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      e.preventDefault();
      var r = canvas.getBoundingClientRect();
      curPts.push({ x: IOT.clamp((e.clientX - r.left) / r.width, 0, 1), y: IOT.clamp((e.clientY - r.top) / r.height, 0, 1) });
      redrawAll();
    });
    canvas.addEventListener('pointerup', function () { drawing = false; });

    return {
      clear: function () { strokes = []; redrawAll(); },
      undo: function () { strokes.pop(); redrawAll(); },
      toDataUrl: function () { return canvas.toDataURL('image/jpeg', 0.88); },
      getCtx: function () { return ctx; },
      getSize: function () { return { w: canvas.width, h: canvas.height }; },
      hasInk: function () { return strokes.length > 0; }
    };
  }

  /* 1. 你画我猜对决台（支持 User画Char猜 & Char画SVG简笔画User猜 + 计分计时器） */
  function openPictionary() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var charName = IOT.getCharName();
    var role = 'user_draw'; // user_draw | char_draw
    var penCol = '#2b2523', secretWord = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
    var timerSec = 60, timerIv = null, pad = null;

    function stopTimer() { if (timerIv) { clearInterval(timerIv); timerIv = null; } }

    m.innerHTML =
      '<div id="iot-pic-box" style="width:100%;max-width:540px;max-height:92vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;">' +
        '<div class="iot-topbar-38">' +
          '<div style="display:flex;align-items:center;gap:6px;">' +
            '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);">你画我猜 · 对决台</span>' +
            '<span id="iot-pic-score" style="font-size:11px;padding:1px 7px;border-radius:99px;background:var(--iot-accent-soft);color:var(--iot-accent);">我 ' + pictionaryScore.user + ' : ' + pictionaryScore.char + ' ' + IOT.esc(charName) + '</span>' +
          '</div>' +
          '<div style="display:flex;gap:4px;align-items:center;">' +
            '<span id="iot-pic-timer" style="font-size:12px;font-family:monospace;color:var(--iot-text-sub);margin-right:4px;">60s</span>' +
            '<button type="button" class="iot-btn" id="iot-pic-switch" style="height:25px;font-size:11px;">切:TA画我猜</button>' +
            '<button type="button" class="iot-ic-btn" id="iot-pic-fs">' + IOT.svg('expand', 14) + '</button>' +
            '<button type="button" class="iot-ic-btn" id="iot-pic-x">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
          '<div id="iot-pic-wordbar" style="display:flex;gap:6px;align-items:center;">' +
            '<input type="text" class="iot-input" id="iot-pic-word" style="flex:1;" value="' + IOT.esc(secretWord) + '" placeholder="输入题目答案..."/>' +
            '<button type="button" class="iot-btn" id="iot-pic-rand">换词</button>' +
            '<input type="text" class="iot-input" id="iot-pic-hint" style="width:110px;" placeholder="给TA的提示(如:两个字)"/>' +
          '</div>' +
          '<div style="position:relative;border-radius:10px;overflow:hidden;border:1.5px solid var(--iot-border-strong);background:#faf6f0;">' +
            '<canvas id="iot-pic-cv" style="width:100%;height:220px;display:block;touch-action:none;"></canvas>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">' +
            '<div style="display:flex;gap:5px;align-items:center;" id="iot-pic-cols">' +
              ['#2b2523', '#d94e4e', '#e69d35', '#3c9d6b', '#4178c4', '#9c59b6'].map(function (c) {
                return '<button type="button" data-pcol="' + c + '" style="width:20px;height:20px;border-radius:50%;background:' + c + ';border:2px solid #fff;cursor:pointer;padding:0;"></button>';
              }).join('') +
              '<button type="button" class="iot-btn" id="iot-pic-undo" style="height:24px;">撤回</button>' +
              '<button type="button" class="iot-btn" id="iot-pic-clr" style="height:24px;">清空</button>' +
            '</div>' +
            '<button type="button" class="iot-btn is-primary" id="iot-pic-submit">画完了 · 让TA猜</button>' +
          '</div>' +
          '<div id="iot-pic-guessbar" style="display:none;gap:6px;">' +
            '<input type="text" class="iot-input" id="iot-pic-myguess" style="flex:1;" placeholder="输入你猜的答案..."/>' +
            '<button type="button" class="iot-btn is-primary" id="iot-pic-check">提交答案</button>' +
          '</div>' +
          '<div id="iot-pic-chat" style="background:var(--iot-card);border:1px solid var(--iot-border);border-radius:10px;padding:9px;min-height:84px;max-height:130px;overflow-y:auto;font-size:12.5px;display:flex;flex-direction:column;gap:5px;">' +
            '<div style="color:var(--iot-text-sub);">对决聊天室：画好后点击「画完了」，或切换到「TA画我猜」让 ' + IOT.esc(charName) + ' 动笔！</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    setTimeout(function () { pad = bindMiniSketchPad(m.querySelector('#iot-pic-cv'), function () { return penCol; }); }, 30);

    function appendLog(who, msg, badge) {
      var box = m.querySelector('#iot-pic-chat');
      var row = document.createElement('div');
      row.innerHTML = '<b style="color:var(--iot-accent);">' + IOT.esc(who) + '：</b>' + IOT.esc(msg) +
        (badge ? (' <span style="padding:1px 6px;border-radius:4px;background:var(--iot-accent-soft);color:var(--iot-accent);font-size:11px;">' + IOT.esc(badge) + '</span>') : '');
      box.appendChild(row);
      box.scrollTop = box.scrollHeight;
    }

    function startCountdown() {
      stopTimer(); timerSec = 60;
      var el = m.querySelector('#iot-pic-timer');
      timerIv = setInterval(function () {
        timerSec--;
        if (el) el.textContent = Math.max(0, timerSec) + 's';
        if (timerSec <= 0) stopTimer();
      }, 1000);
    }
    startCountdown();

    m.querySelector('#iot-pic-x').onclick = function () { stopTimer(); closeGameModal(); };
    m.querySelector('#iot-pic-fs').onclick = function () {
      var b = m.querySelector('#iot-pic-box');
      var full = b.style.maxWidth === '100vw';
      b.style.maxWidth = full ? '540px' : '100vw';
      b.style.height = full ? '' : '100vh';
    };
    m.querySelector('#iot-pic-rand').onclick = function () {
      secretWord = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
      m.querySelector('#iot-pic-word').value = secretWord;
      startCountdown();
    };
    m.querySelector('#iot-pic-cols').onclick = function (e) {
      var cb = e.target.closest('[data-pcol]');
      if (cb) penCol = cb.getAttribute('data-pcol');
    };
    m.querySelector('#iot-pic-undo').onclick = function () { if (pad) pad.undo(); };
    m.querySelector('#iot-pic-clr').onclick = function () { if (pad) pad.clear(); };

    m.querySelector('#iot-pic-switch').onclick = async function () {
      if (role === 'user_draw') {
        role = 'char_draw';
        m.querySelector('#iot-pic-switch').textContent = '切:我画TA猜';
        m.querySelector('#iot-pic-wordbar').style.display = 'none';
        m.querySelector('#iot-pic-submit').textContent = '让TA重新画一题';
        m.querySelector('#iot-pic-guessbar').style.display = 'flex';
        triggerCharDrawRound();
      } else {
        role = 'user_draw';
        m.querySelector('#iot-pic-switch').textContent = '切:TA画我猜';
        m.querySelector('#iot-pic-wordbar').style.display = 'flex';
        m.querySelector('#iot-pic-submit').textContent = '画完了 · 让TA猜';
        m.querySelector('#iot-pic-guessbar').style.display = 'none';
        if (pad) pad.clear();
        startCountdown();
      }
    };

    async function triggerCharDrawRound() {
      if (pad) pad.clear();
      startCountdown();
      appendLog('系统', charName + ' 正在构思题目并作画...');
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var sys = '你是 ' + charName + '，正和用户玩你画我猜（轮到你画、用户猜）。请想一个简单好猜的日常名词，严格只输出一段 JSON（不要多余代码块）：{"word":"答案词","hint":"给用户的趣味口吻提示(不漏答案)","lines":[{"color":"#2b2523","pts":[[0.2,0.5],[0.5,0.2],[0.8,0.5]]}]}。坐标范围 0.08~0.92，用 5~10 条折线勾勒出该物体的简笔画特征。\n' + roleCtx;
      var raw = await IOT.data.askLLM(sys, '请开始画一题新的简笔画让我猜！');
      if (!raw) return;
      try {
        var jm = raw.match(/\{[\s\S]*\}/);
        var obj = JSON.parse(jm ? jm[0] : raw);
        secretWord = String(obj.word || '小猫').trim();
        appendLog(charName, obj.hint || '画好啦，猜猜看这是什么？');
        var ctx2 = pad.getCtx(), sz = pad.getSize();
        var lines = Array.isArray(obj.lines) ? obj.lines : [];
        lines.forEach(function (ln, idx) {
          setTimeout(function () {
            if (!ln.pts || ln.pts.length < 2) return;
            ctx2.save(); ctx2.strokeStyle = ln.color || '#2b2523'; ctx2.lineWidth = 5; ctx2.lineCap = 'round'; ctx2.lineJoin = 'round';
            ctx2.beginPath();
            ln.pts.forEach(function (pt, i) { if (i === 0) ctx2.moveTo(pt[0] * sz.w, pt[1] * sz.h); else ctx2.lineTo(pt[0] * sz.w, pt[1] * sz.h); });
            ctx2.stroke(); ctx2.restore();
          }, idx * 260);
        });
      } catch (_) {
        appendLog('系统', '简笔画解析出了点小差错，点按钮让TA重画一次吧');
      }
    }

    m.querySelector('#iot-pic-submit').onclick = async function () {
      if (role === 'char_draw') { triggerCharDrawRound(); return; }
      if (!pad || !pad.hasInk()) { IOT.toast('先在画板上画几笔再让TA猜吧'); return; }
      stopTimer();
      var ans = m.querySelector('#iot-pic-word').value.trim() || secretWord;
      var hint = m.querySelector('#iot-pic-hint').value.trim();
      appendLog('我', '画好啦！（提示：' + (hint || ans.length + '个字') + '）');
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var sys = '你是 ' + charName + '，正在看用户画的涂鸦猜词。请根据图片内容（若未启用视觉则结合提示推理），以你的人设性格给出幽默生动的猜测，并把你最终猜的一个词包在 <guess>词</guess> 标签里。\n' + roleCtx;
      var reply = await IOT.data.askLLM(sys, '提示信息：' + (hint || ('共' + ans.length + '个字')), pad.toDataUrl());
      if (!reply) return;
      var gm = reply.match(/<guess>([^<]+)<\/guess>/i);
      var guessed = gm ? gm[1].trim() : '';
      var cleanReply = IOT.data.cleanTextByStripTags(reply.replace(/<guess>[\s\S]*?<\/guess>/gi, ''));
      var win = guessed && (ans.indexOf(guessed) >= 0 || guessed.indexOf(ans) >= 0);
      if (win) pictionaryScore.char++;
      m.querySelector('#iot-pic-score').textContent = '我 ' + pictionaryScore.user + ' : ' + pictionaryScore.char + ' ' + charName;
      appendLog(charName, cleanReply + (guessed ? (' 我猜是【' + guessed + '】！') : ''), win ? '猜对啦 +1' : '未猜中(答案:' + ans + ')');
    };

    m.querySelector('#iot-pic-check').onclick = function () {
      var g = m.querySelector('#iot-pic-myguess').value.trim();
      if (!g) return;
      m.querySelector('#iot-pic-myguess').value = '';
      var ok = g === secretWord || secretWord.indexOf(g) >= 0;
      if (ok) {
        pictionaryScore.user++;
        m.querySelector('#iot-pic-score').textContent = '我 ' + pictionaryScore.user + ' : ' + pictionaryScore.char + ' ' + charName;
        appendLog('我', g, '回答正确 +1！');
        stopTimer();
      } else {
        appendLog('我', g, '不对哦，再猜猜');
      }
    };
  }

  /* 2. 共写手账交换台（User图文涂鸦 -> Char输出坐标JSON在画板上盖印章贴纸与手写字） */
  function openCoJournal() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var charName = IOT.getCharName(), pad = null, penCol = '#8f5d60';
    m.innerHTML =
      '<div style="width:100%;max-width:520px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;">' +
        '<div class="iot-topbar-38">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);">共写交换手账 · 与 ' + IOT.esc(charName) + ' 合创</span>' +
          '<button type="button" class="iot-ic-btn" id="iot-cj-x">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
          '<textarea class="iot-input" id="iot-cj-txt" style="height:64px;padding:8px;line-height:1.5;" placeholder="先写几句今天想对TA说的手账随笔，并在下方信笺画几笔小涂鸦..."></textarea>' +
          '<div id="iot-cj-stage" style="position:relative;border-radius:10px;overflow:hidden;border:1.5px solid var(--iot-border-strong);background:#faf6f0;">' +
            '<canvas id="iot-cj-cv" style="width:100%;height:230px;display:block;touch-action:none;"></canvas>' +
            '<div id="iot-cj-char-layer" style="position:absolute;inset:0;pointer-events:none;"></div>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;">' +
            '<button type="button" class="iot-btn" id="iot-cj-clr">清空重画</button>' +
            '<div style="display:flex;gap:6px;">' +
              '<button type="button" class="iot-btn" id="iot-cj-save">收入藏笺馆</button>' +
              '<button type="button" class="iot-btn is-primary" id="iot-cj-send">' + IOT.svg('sparkle', 13) + '<span>递给TA添笔盖章</span></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    setTimeout(function () { pad = bindMiniSketchPad(m.querySelector('#iot-cj-cv'), function () { return penCol; }); }, 30);
    m.querySelector('#iot-cj-x').onclick = closeGameModal;
    m.querySelector('#iot-cj-clr').onclick = function () { if (pad) pad.clear(); m.querySelector('#iot-cj-char-layer').innerHTML = ''; };

    var charAdditionsText = '';
    m.querySelector('#iot-cj-send').onclick = async function () {
      var uTxt = m.querySelector('#iot-cj-txt').value.trim();
      IOT.toast(charName + ' 正在你的手账上添笔盖章...');
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var sys = '你是 ' + charName + '，收到用户递来的半页手账，现在轮到你在上面贴印章并写回批。请严格只输出 JSON 数组（无多余文字）：[{"type":"stamp","label":"印章短词(如:已阅/笨蛋认证/心动)","x":72,"y":18},{"type":"handwriting","text":"你在手账空白处回写的25~50字生动批注","x":12,"y":62}]。\n' + roleCtx;
      var raw = await IOT.data.askLLM(sys, '用户手账文字：' + (uTxt || '（画了一幅小涂鸦递给你）'), pad && pad.hasInk() ? pad.toDataUrl() : '');
      if (!raw) return;
      try {
        var am = raw.match(/\[[\s\S]*\]/);
        var acts = JSON.parse(am ? am[0] : raw);
        var layer = m.querySelector('#iot-cj-char-layer');
        layer.innerHTML = '';
        charAdditionsText = '';
        acts.forEach(function (a) {
          var d = document.createElement('div');
          if (a.type === 'stamp') {
            d.style.cssText = 'position:absolute;left:' + IOT.clamp(a.x || 70, 5, 78) + '%;top:' + IOT.clamp(a.y || 15, 5, 78) + '%;padding:3px 9px;border:2px solid #c44967;border-radius:6px;color:#c44967;font-weight:700;font-size:12px;transform:rotate(-10deg);';
            d.textContent = '★ ' + (a.label || '已阅');
          } else {
            IOT.data.ensureCloudFontLoaded('xieyi');
            d.style.cssText = 'position:absolute;left:' + IOT.clamp(a.x || 10, 4, 40) + '%;top:' + IOT.clamp(a.y || 58, 10, 80) + '%;max-width:78%;padding:6px 10px;background:rgba(255,240,244,0.92);border-left:3px solid #c44967;border-radius:6px;color:#361d23;font-family:\'YShi-Written\',serif;font-size:15px;line-height:1.5;box-shadow:0 3px 10px rgba(0,0,0,0.12);';
            d.textContent = (a.text || '') + ' — ' + charName;
            charAdditionsText += '\n【' + charName + '回批】：' + (a.text || '');
          }
          layer.appendChild(d);
        });
      } catch (_) { IOT.toast('角色回批格式解析失败，请再递一次'); }
    };

    m.querySelector('#iot-cj-save').onclick = async function () {
      var uTxt = m.querySelector('#iot-cj-txt').value.trim();
      var vault = IOT.data.getVault();
      vault.unshift({
        id: 'cj_' + Date.now(), type: 'quote',
        title: '与 ' + charName + ' 的共写手账',
        note: '双人交换手账留念', charName: charName, speaker: '共写',
        chatId: IOT.getChatId() || '', mesId: '', collection: '温柔日常', tags: ['共写手账'],
        text: (uTxt || '（手绘信笺）') + charAdditionsText, createdAt: Date.now()
      });
      await IOT.data.saveVaultAsync(vault);
      if (IOT.vault) IOT.vault.refresh();
      IOT.toast('共写手账已存入藏笺馆！');
    };
  }

  /* 3. TA的手账（秘密日记卡片渲染 + 用户点评与角色实时追评） */
  function openSecretDiary() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var charName = IOT.getCharName(), currentDiaryText = '';
    m.innerHTML =
      '<div style="width:100%;max-width:500px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;">' +
        '<div class="iot-topbar-38">' +
          '<span style="font-size:13px;font-weight:700;color:var(--iot-accent);">偷偷翻看 ' + IOT.esc(charName) + ' 的私密手账</span>' +
          '<button type="button" class="iot-ic-btn" id="iot-sd-x">' + IOT.svg('close', 15) + '</button>' +
        '</div>' +
        '<div style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="display:flex;gap:6px;">' +
            '<input type="text" class="iot-input" id="iot-sd-topic" style="flex:1;" placeholder="输入想偷看的主题（留空由TA按最近剧情自由写）..."/>' +
            '<button type="button" class="iot-btn is-primary" id="iot-sd-gen">翻开日记</button>' +
          '</div>' +
          '<div id="iot-sd-card" style="padding:16px;border-radius:12px;background:var(--iot-card);border:1px solid var(--iot-border);min-height:170px;font-size:13.5px;line-height:1.8;">' +
            '<span style="color:var(--iot-text-sub);">点击右上角「翻开日记」，偷看 ' + IOT.esc(charName) + ' 藏在锁扣里的私密手账...</span>' +
          '</div>' +
          '<div id="iot-sd-comment-box" style="display:none;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;gap:6px;">' +
              '<input type="text" class="iot-input" id="iot-sd-cmt" style="flex:1;" placeholder="在TA的日记底下偷偷留句点评..."/>' +
              '<button type="button" class="iot-btn is-primary" id="iot-sd-reply">留评</button>' +
            '</div>' +
            '<div id="iot-sd-re-out" style="font-size:12.5px;line-height:1.65;color:var(--iot-accent);"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    m.querySelector('#iot-sd-x').onclick = closeGameModal;
    m.querySelector('#iot-sd-gen').onclick = async function () {
      var topic = m.querySelector('#iot-sd-topic').value.trim();
      var card = m.querySelector('#iot-sd-card');
      card.innerHTML = '<span style="color:var(--iot-accent);">正在轻轻撬开 ' + IOT.esc(charName) + ' 的日记本小锁...</span>';
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var sys = '你是 ' + charName + '，正在自己的带锁私密手账本上写日记（以为没人看见）。请严格输出 JSON：{"title":"日记标题","mood":"心情词","content":"200字左右真实细腻的第一人称日记正文","doodle":"在页角随手写的一句傲娇或真心碎碎念"}。\n' + roleCtx;
      var raw = await IOT.data.askLLM(sys, topic ? ('今天想记的主题：' + topic) : '请结合我们最近的相处写一篇今天的私密手账。');
      if (!raw) return;
      try {
        var jm = raw.match(/\{[\s\S]*\}/);
        var d = JSON.parse(jm ? jm[0] : raw);
        currentDiaryText = d.content || '';
        IOT.data.ensureCloudFontLoaded('kaiti');
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px dashed var(--iot-border);padding-bottom:6px;margin-bottom:10px;">' +
            '<b style="font-size:15px;color:var(--iot-accent);">' + IOT.esc(d.title || '无题日记') + '</b>' +
            '<span style="font-size:11px;padding:2px 8px;border-radius:99px;background:var(--iot-accent-soft);color:var(--iot-accent);">心情：' + IOT.esc(d.mood || '秘密') + '</span>' +
          '</div>' +
          '<div style="font-family:\'LXGW WenKai\',serif;white-space:pre-wrap;">' + IOT.esc(d.content || '') + '</div>' +
          (d.doodle ? ('<div style="margin-top:12px;text-align:right;font-size:12px;color:var(--iot-text-sub);font-style:italic;">—— 页角涂鸦：「' + IOT.esc(d.doodle) + '」</div>') : '');
      } catch (_) {
        currentDiaryText = IOT.data.cleanTextByStripTags(raw);
        card.textContent = currentDiaryText;
      }
      m.querySelector('#iot-sd-comment-box').style.display = 'flex';
    };

    m.querySelector('#iot-sd-reply').onclick = async function () {
      var cmt = m.querySelector('#iot-sd-cmt').value.trim();
      if (!cmt) return;
      var out = m.querySelector('#iot-sd-re-out');
      out.textContent = charName + ' 发现你偷看并留了字...';
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var res = await IOT.data.askLLM('你是 ' + charName + '，发现用户居然偷看了你的私密日记还在下面写了批注！请按你的性格写一段80字以内的真实反应追评。\n' + roleCtx, '你的日记：' + currentDiaryText + '\n用户的偷看批注：' + cmt);
      if (res) out.textContent = charName + ' 追评：「' + IOT.data.cleanTextByStripTags(res) + '」';
    };
  }

  /* 4. 陪聊气泡（常驻桌宠挂件设置 + 静态头像/自定义动图二选一 + 发呆/深夜主动气泡） */
  function renderPetWidget() {
    var w = document.getElementById('iot-pet-widget');
    if (!w) {
      w = document.createElement('div');
      w.id = 'iot-pet-widget';
      w.innerHTML = '<div id="iot-pet-bubble"></div><img id="iot-pet-img" style="border-radius:50%;object-fit:cover;cursor:pointer;border:2px solid var(--iot-border-strong);box-shadow:var(--iot-shadow);"/>';
      document.getElementById('iot-root').appendChild(w);
      w.querySelector('#iot-pet-img').onclick = function () { triggerPetSpeak('用户戳了戳你，主动跟TA打个招呼或吐槽一句正在画画/看文的TA吧。'); };
    }
    var st = IOT.settings || {};
    if (!st.petOn) { w.style.display = 'none'; clearInterval(petIdleTimer); return; }
    w.style.display = 'flex';
    var img = w.querySelector('#iot-pet-img');
    var sz = IOT.clamp(Number(st.petScale) || 60, 38, 130);
    img.style.width = sz + 'px'; img.style.height = sz + 'px';
    img.style.borderRadius = st.petMode === 'custom' ? '12px' : '50%';
    img.src = (st.petMode === 'custom' && st.petCustomUrl) ? st.petCustomUrl : (IOT.data.getActiveAvatarUrl() || '');

    clearInterval(petIdleTimer);
    var freqMs = Math.max(45, Number(st.petFreq) || 90) * 1000;
    petIdleTimer = setInterval(function () {
      if (!IOT.settings.petOn || !IOT.settings.apiUrl || !IOT.settings.apiKey) return;
      var hr = (new Date()).getHours();
      var reason = hr >= 23 || hr < 4 ? '现在已经是深夜了，用户还在熬夜看文做手账，心疼或傲娇地提醒一句。' : '用户在屏幕前发呆停顿了一会儿，主动冒个泡搭句话（30字内）。';
      triggerPetSpeak(reason);
    }, freqMs);
  }

  async function triggerPetSpeak(scenePrompt) {
    var bub = document.getElementById('iot-pet-bubble');
    if (!bub) return;
    if (!IOT.settings.apiUrl || !IOT.settings.apiKey) {
      bub.style.display = 'block';
      bub.textContent = IOT.getCharName() + '：配好独立 API 后我就能主动冒泡陪你啦~';
      clearTimeout(petFadeTimer);
      petFadeTimer = setTimeout(function () { bub.style.display = 'none'; }, 4500);
      return;
    }
    var roleCtx = await IOT.data.buildRoleContextBlock();
    var res = await IOT.data.askLLM('你是挂在屏幕角落陪伴用户的 ' + IOT.getCharName() + ' 桌宠。请用贴合人设的语气说一句简短灵动的气泡话（35字以内）。\n' + roleCtx, scenePrompt);
    if (!res) return;
    bub.style.display = 'block';
    bub.textContent = IOT.data.cleanTextByStripTags(res);
    clearTimeout(petFadeTimer);
    petFadeTimer = setTimeout(function () { bub.style.display = 'none'; }, 5500);
  }

  function openBubbleSettings() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var st = IOT.settings;
    m.innerHTML =
      '<div style="width:100%;max-width:460px;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">涂鸦与伴读 · 陪聊桌宠挂件设置</span><button type="button" class="iot-ic-btn" id="iot-pb-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<label style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;padding:8px 10px;border-radius:8px;background:var(--iot-card);">' +
          '<span>开启屏幕常驻陪聊桌宠挂件</span><input type="checkbox" id="iot-pb-on" ' + (st.petOn ? 'checked' : '') + '/>' +
        '</label>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" class="iot-btn' + (st.petMode !== 'custom' ? ' is-primary' : '') + '" id="iot-pb-m1" style="flex:1;">默认角色卡面头像</button>' +
          '<button type="button" class="iot-btn' + (st.petMode === 'custom' ? ' is-primary' : '') + '" id="iot-pb-m2" style="flex:1;">自定义动图桌宠 (GIF/APNG)</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input type="text" class="iot-input" id="iot-pb-url" style="flex:1;" placeholder="动图 URL 或点右侧上传 GIF/WebP/APNG" value="' + IOT.esc(st.petCustomUrl || '') + '"/>' +
          '<button type="button" class="iot-btn" id="iot-pb-up">传动图</button>' +
          '<input type="file" id="iot-pb-file" accept="image/gif,image/webp,image/png,image/*" style="display:none;"/>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:12px;"><span>挂件大小</span><input type="range" class="iot-slim-range" id="iot-pb-sc" style="flex:1;" min="40" max="120" value="' + (st.petScale || 64) + '"/></div>' +
        '<div style="display:flex;align-items:center;gap:8px;font-size:12px;"><span>主动冒泡间隔(秒)</span><input type="range" class="iot-slim-range" id="iot-pb-fq" style="flex:1;" min="45" max="300" step="15" value="' + (st.petFreq || 90) + '"/><span id="iot-pb-fqv">' + (st.petFreq || 90) + 's</span></div>' +
        '<button type="button" class="iot-btn is-primary" id="iot-pb-save">保存并测试戳一戳反应</button>' +
      '</div>';

    m.querySelector('#iot-pb-x').onclick = closeGameModal;
    m.querySelector('#iot-pb-m1').onclick = function () { st.petMode = 'avatar'; IOT.data.saveSettings(); openBubbleSettings(); };
    m.querySelector('#iot-pb-m2').onclick = function () { st.petMode = 'custom'; IOT.data.saveSettings(); openBubbleSettings(); };
    m.querySelector('#iot-pb-up').onclick = function () { m.querySelector('#iot-pb-file').click(); };
    m.querySelector('#iot-pb-file').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      /* 原样读取保留 GIF / APNG 动态帧，不走静态 Canvas 压扁 */
      var rd = new FileReader();
      rd.onload = function () { m.querySelector('#iot-pb-url').value = String(rd.result || ''); st.petMode = 'custom'; };
      rd.readAsDataURL(f);
    };
    m.querySelector('#iot-pb-fq').oninput = function (e) { m.querySelector('#iot-pb-fqv').textContent = e.target.value + 's'; };
    m.querySelector('#iot-pb-save').onclick = function () {
      st.petOn = !!m.querySelector('#iot-pb-on').checked;
      st.petCustomUrl = m.querySelector('#iot-pb-url').value.trim();
      st.petScale = Number(m.querySelector('#iot-pb-sc').value);
      st.petFreq = Number(m.querySelector('#iot-pb-fq').value);
      IOT.data.saveSettings();
      renderPetWidget();
      closeGameModal();
      if (st.petOn) triggerPetSpeak('刚刚被用户召唤到屏幕角落当挂件啦，冒个泡打招呼！');
    };
  }

  /* 5. 有趣瞬间（馆藏作品瀑布流列表 -> 选一件递给角色反应打分） */
  function openMomentsShare() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var charName = IOT.getCharName();
    var allWorks = IOT.data.getStudios().map(function (s) { return { title: '【手账】' + s.title, text: s.bodyText }; })
      .concat(IOT.data.getVault().map(function (v) { return { title: '【藏笺】' + v.title, text: v.text }; }));

    m.innerHTML =
      '<div style="width:100%;max-width:480px;max-height:88vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:13px;font-weight:700;color:var(--iot-accent);">有趣瞬间 · 选一件作品递给 ' + IOT.esc(charName) + ' 看</span><button type="button" class="iot-ic-btn" id="iot-ms-x">' + IOT.svg('close', 15) + '</button></div>' +
        '<div style="max-height:36vh;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">' +
          (allWorks.length ? allWorks.slice(0, 20).map(function (w, idx) {
            return '<div data-widx="' + idx + '" style="padding:8px 10px;border-radius:8px;background:var(--iot-card);border:1px solid var(--iot-border);cursor:pointer;display:flex;justify-content:space-between;align-items:center;">' +
              '<div style="min-width:0;flex:1;"><div style="font-size:12.5px;font-weight:600;">' + IOT.esc(w.title) + '</div><div style="font-size:11px;color:var(--iot-text-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + IOT.esc((w.text || '').slice(0, 48)) + '</div></div>' +
              '<span class="iot-btn is-primary" style="height:24px;font-size:11px;">递给TA</span></div>';
          }).join('') : '<div style="font-size:12px;color:var(--iot-text-sub);text-align:center;padding:18px;">藏笺馆与手账集还是空的，先去收藏一段再来分享吧~</div>') +
        '</div>' +
        '<div id="iot-ms-out" style="padding:12px;border-radius:10px;background:var(--iot-card);border:1px dashed var(--iot-border-strong);font-size:13px;line-height:1.75;min-height:90px;white-space:pre-wrap;">点选上方任意作品，看看 TA 的心动度打分与反应！</div>' +
      '</div>';

    m.querySelector('#iot-ms-x').onclick = closeGameModal;
    m.onclick = async function (e) {
      var row = e.target.closest('[data-widx]');
      if (!row) return;
      var w = allWorks[Number(row.getAttribute('data-widx'))];
      var out = m.querySelector('#iot-ms-out');
      out.textContent = charName + ' 正在认真端详你递过来的《' + w.title + '》...';
      var roleCtx = await IOT.data.buildRoleContextBlock();
      var res = await IOT.data.askLLM('你是 ' + charName + '，用户把珍藏的作品递给你看。请给出【心动度评分：XX/100】以及120字左右贴合你性格的生动点评与反应。\n' + roleCtx, '作品标题：' + w.title + '\n内容：' + (w.text || '').slice(0, 800));
      if (res) out.textContent = IOT.data.cleanTextByStripTags(res);
    };
  }

  /* 6. 幸运占卜屋（轻量双模式：① 随笔涂鸦解梦瞎扯；② 西式塔罗 YES/NO & 中式古风摇签 + 存便签） */
  function openFortuneHouse() {
    var m = ensureGameModal(); m.style.display = 'flex';
    var charName = IOT.getCharName(), fTab = 'divine', pad = null, lastResultText = '';

    function renderFortune() {
      m.innerHTML =
        '<div style="width:100%;max-width:480px;max-height:90vh;background:var(--iot-bg);border:1px solid var(--iot-border-strong);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;">' +
            '<div style="display:flex;gap:5px;">' +
              '<button type="button" class="iot-btn' + (fTab === 'divine' ? ' is-primary' : '') + '" id="iot-ft-1">塔罗 YES/NO · 摇签</button>' +
              '<button type="button" class="iot-btn' + (fTab === 'doodle' ? ' is-primary' : '') + '" id="iot-ft-2">随手一笔涂鸦测运</button>' +
            '</div>' +
            '<button type="button" class="iot-ic-btn" id="iot-ft-x">' + IOT.svg('close', 15) + '</button>' +
          '</div>' +
          (fTab === 'doodle' ? (
            '<div style="border-radius:10px;overflow:hidden;border:1px solid var(--iot-border-strong);"><canvas id="iot-ft-cv" style="width:100%;height:150px;display:block;touch-action:none;"></canvas></div>'
          ) : '') +
          '<div style="display:flex;gap:6px;">' +
            '<input type="text" class="iot-input" id="iot-ft-q" style="flex:1;" placeholder="默念写下你想问的事（留空测今日综合运势）..."/>' +
            (fTab === 'divine'
              ? '<button type="button" class="iot-btn is-primary" id="iot-ft-tarot">翻塔罗</button><button type="button" class="iot-btn" id="iot-ft-lot">摇灵签</button>'
              : '<button type="button" class="iot-btn is-primary" id="iot-ft-read">让TA解笔迹</button>') +
          '</div>' +
          '<div id="iot-ft-out" style="padding:12px;border-radius:10px;background:var(--iot-card);border:1px solid var(--iot-border);font-size:13px;line-height:1.78;min-height:130px;max-height:36vh;overflow-y:auto;white-space:pre-wrap;">结果将由 ' + IOT.esc(charName) + ' 结合牌面/签文与私心为你解读（约 200 字）。</div>' +
          '<button type="button" class="iot-btn" id="iot-ft-pin" style="align-self:flex-end;">+ 把占卜便签收入藏笺馆</button>' +
        '</div>';

      if (fTab === 'doodle') setTimeout(function () { pad = bindMiniSketchPad(m.querySelector('#iot-ft-cv')); }, 30);
      m.querySelector('#iot-ft-x').onclick = closeGameModal;
      m.querySelector('#iot-ft-1').onclick = function () { fTab = 'divine'; renderFortune(); };
      m.querySelector('#iot-ft-2').onclick = function () { fTab = 'doodle'; renderFortune(); };

      async function runDivine(modeStr) {
        var q = m.querySelector('#iot-ft-q').value.trim() || '今日运势与心情';
        var out = m.querySelector('#iot-ft-out');
        out.textContent = charName + ' 正在为你洗牌摇签...';
        var roleCtx = await IOT.data.buildRoleContextBlock();
        var sys = '你是 ' + charName + '。请用【' + modeStr + '】为用户占卜，严格分三段输出：① 牌面/签文吉凶与明确 YES 或 NO 结论；② 签诗或牌面预示；③ 以你的人设性格（带一点私心或温柔/傲娇叮嘱）写出180~240字的深度解读与今日幸运小物。\n' + roleCtx;
        var res = await IOT.data.askLLM(sys, '求问事项：' + q, (fTab === 'doodle' && pad && pad.hasInk()) ? pad.toDataUrl() : '');
        if (res) { lastResultText = IOT.data.cleanTextByStripTags(res); out.textContent = lastResultText; }
      }

      var bTarot = m.querySelector('#iot-ft-tarot'); if (bTarot) bTarot.onclick = function () { runDivine('西式单张正逆位塔罗牌 (YES/NO)'); };
      var bLot = m.querySelector('#iot-ft-lot'); if (bLot) bLot.onclick = function () { runDivine('中式古风御神签筒求签'); };
      var bRead = m.querySelector('#iot-ft-read'); if (bRead) bRead.onclick = function () { runDivine('随手涂鸦笔迹一本正经胡说八道解梦'); };

      m.querySelector('#iot-ft-pin').onclick = async function () {
        if (!lastResultText) { IOT.toast('请先抽一签再收藏'); return; }
        var v = IOT.data.getVault();
        v.unshift({ id: 'ft_' + Date.now(), type: 'quote', title: charName + ' 的幸运占卜签', note: m.querySelector('#iot-ft-q').value.trim(), charName: charName, speaker: charName, chatId: IOT.getChatId() || '', mesId: '', collection: '温柔日常', tags: ['占卜便签'], text: lastResultText, createdAt: Date.now() });
        await IOT.data.saveVaultAsync(v);
        if (IOT.vault) IOT.vault.refresh();
        IOT.toast('占卜便签已存入藏笺馆！');
      };
    }
    renderFortune();
  }

  function openGame(gameId) {
    if (gameId === 'pictionary') openPictionary();
    else if (gameId === 'cojournal') openCoJournal();
    else if (gameId === 'secret') openSecretDiary();
    else if (gameId === 'bubble') openBubbleSettings();
    else if (gameId === 'moment') openMomentsShare();
    else openFortuneHouse();
  }

  IOT.games = {
    init: renderPetWidget,
    openGame: openGame,
    renderPetWidget: renderPetWidget
  };

})();
