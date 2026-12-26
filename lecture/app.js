/* ============================================================
   app.js — محاضرة
   تسجيل + تفريغ لايف + ذكاء اصطناعي (worker) + سبورة + حفظ + PDF
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var SESS_KEY = 'lecture.sessions.v2';
  var DRAFT_KEY = 'lecture.draft.v2';
  var MAX_SESSIONS = 40;
  var AI_EVERY_MS = 18000;
  var AI_EVERY_SEGS = 4;
  var AUDIO = Object.create(null);

  var S = {
    mode: 'idle', engine: null, title: '',
    t0: 0, offset: 0, pausedMs: 0, pauseAt: 0,
    segs: [], interim: '', words: 0,
    sr: null, srFatal: false, restarts: 0, restartTimer: 0,
    stream: null, mr: null, chunks: [], audioBlob: null,
    tick: 0, session: null, view: 'setup',
    ai: null, aiBusy: false, aiAt: 0, aiSegs: 0, aiTimer: 0,
    shapes: [], shapeIndex: 0, aiSource: ''
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }
  function fmtDate(iso) {
    try { return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso)); }
    catch (e) { return ''; }
  }
  function fmtTime(iso) {
    try { return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
    catch (e) { return ''; }
  }
  function plural(n, one, two, many) {
    if (n === 1) return one; if (n === 2) return two; if (n >= 3 && n <= 10) return many; return one;
  }
  function elapsed() {
    var live = (Date.now() - S.t0 - S.pausedMs) / 1000;
    return Math.max(0, (S.offset || 0) + Math.max(0, live));
  }
  function countWords() {
    var n = 0;
    S.segs.forEach(function (s) { n += String(s.text).trim().split(/\s+/).filter(Boolean).length; });
    return n;
  }
  function transcriptText(limit) {
    var t = S.segs.map(function (s) { return s.text; }).join(' ');
    return limit ? t.slice(-limit) : t;
  }

  /* ---------- تنبيه وشرائح ---------- */
  function notice(msg) {
    $('#notice').hidden = false;
    $('#noticeText').textContent = msg;
  }
  function clearNotice() { $('#notice').hidden = true; }

  function setAI(state) {
    var chip = $('#aiChip');
    var t = $('#aiChipText');
    if (state === 'on') { chip.className = 'chip ai on'; t.textContent = 'AI شغال'; }
    else if (state === 'off') { chip.className = 'chip ai off'; t.textContent = 'محلي'; }
    else if (state === 'busy') { chip.className = 'chip ai on'; t.textContent = 'بيفكر…'; }
    else { chip.className = 'chip ai'; t.textContent = 'AI'; }
  }

  function setBoardState(txt, cls) {
    var el = $('#boardState');
    el.textContent = txt;
    el.className = 'board-state' + (cls ? ' ' + cls : '');
  }

  /* ---------- النص اللايف ---------- */
  var lastCount = -1, interimEl = null;

  function renderTranscript() {
    var box = $('#transcript');
    var near = (box.scrollHeight - box.scrollTop - box.clientHeight) < 80;

    if (S.segs.length !== lastCount) {
      if (lastCount >= 0 && S.segs.length === lastCount + 1) {
        var empty = box.querySelector('.empty'); if (empty) empty.remove();
        var last = S.segs[S.segs.length - 1];
        var node = document.createElement('div');
        node.className = 'seg';
        node.innerHTML = '<b>' + fmtDur(last.t) + '</b>' + esc(last.text);
        if (interimEl) box.insertBefore(node, interimEl); else box.appendChild(node);
      } else {
        interimEl = null;
        box.innerHTML = S.segs.length
          ? S.segs.map(function (s) {
              return '<div class="seg"><b>' + fmtDur(s.t) + '</b>' + esc(s.text) + '</div>';
            }).join('')
          : '<p class="empty">اتكلم عادي وأنا بكتب وراك.</p>';
      }
      lastCount = S.segs.length;
      if (S.interim && !interimEl) {
        interimEl = document.createElement('div');
        interimEl.className = 'seg interim';
        box.appendChild(interimEl);
      }
    }
    if (interimEl) interimEl.textContent = S.interim;
    if (near) box.scrollTop = box.scrollHeight;
  }

  function addSegment(text, silent) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    S.segs.push({ t: Math.round(elapsed()), text: text });
    S.interim = '';
    renderTranscript();
    S.words = countWords();
    saveDraft();
    if (!silent) maybeAI();
  }

  /* ---------- الكلام ---------- */
  function startSpeech() {
    if (!SR) {
      S.engine = 'rec';
      notice('المتصفح ده مابيدعمش التفريغ اللايف. بنسجّل الصوت وتقدر تكتب أو تلصق النص.');
      startRecorder();
      return;
    }
    var rec;
    try { rec = new SR(); } catch (e) { S.engine = 'rec'; startRecorder(); return; }

    S.engine = 'speech';
    rec.lang = 'ar-EG'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;

    rec.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) {
          var t = (r[0] && r[0].transcript || '').trim();
          if (t) addSegment(t);
        } else interim += (r[0] && r[0].transcript) || '';
      }
      S.interim = interim;
      renderTranscript();
    };

    rec.onerror = function (ev) {
      var e = ev.error || '';
      if (e === 'no-speech' || e === 'aborted') return;
      if (e === 'not-allowed' || e === 'service-not-allowed') {
        S.srFatal = true; stopSpeech();
        notice('المايك مقفول. اسمح بالمايك من إعدادات المتصفح، أو كمّل بالكتابة من زرار «اكتب».');
        showTyping(true);
        return;
      }
      if (e === 'audio-capture') {
        S.srFatal = true; stopSpeech();
        notice('خدمة التفريغ مش لاقية مايك. بنسجّل الصوت، وتقدر تكتب كمان.');
        startRecorder();
        return;
      }
      if (e === 'network') {
        S.srFatal = true; stopSpeech();
        notice('التفريغ اللايف محتاج إنترنت ومش واصل. بنسجّل الصوت وتقدر تكتب.');
        startRecorder();
        return;
      }
      S.srFatal = true; stopSpeech();
      notice('التفريغ وقف (' + e + '). بنسجّل الصوت بدل منه.');
      startRecorder();
    };

    rec.onend = function () {
      if (S.mode !== 'live' || S.srFatal || S.restarts > 300) return;
      S.restarts++;
      S.restartTimer = setTimeout(function () {
        if (S.mode !== 'live' || S.srFatal) return;
        try { rec.start(); } catch (e) {}
      }, 320);
    };

    try { rec.start(); S.sr = rec; } catch (e) { S.engine = 'rec'; startRecorder(); }
  }

  function stopSpeech() {
    clearTimeout(S.restartTimer);
    var r = S.sr; S.sr = null;
    if (!r) return;
    r.onend = null; r.onerror = null; r.onresult = null;
    try { r.abort ? r.abort() : r.stop(); } catch (e) {}
  }

  function startRecorder() {
    if (S.stream || S.mr) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      notice('المتصفح مش سامح بالمايك هنا. تقدر تكتب أو تلصق النص.');
      showTyping(true); S.engine = 'type'; return;
    }
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (stream) {
        S.stream = stream;
        var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].filter(function (m) {
          return window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m);
        })[0];
        try {
          S.mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
          S.mr.ondataavailable = function (e) { if (e.data && e.data.size) S.chunks.push(e.data); };
          S.mr.start(1000);
          showTyping(true);
          if (S.engine !== 'type') S.engine = 'rec';
        } catch (e) { showTyping(true); S.engine = 'type'; }
      })
      .catch(function (err) {
        var n = (err && err.name) || '';
        notice(n === 'NotAllowedError' || n === 'SecurityError'
          ? 'المايك مقفول. اسمح بيه من إعدادات المتصفح، أو كمّل بالكتابة.'
          : 'مفيش مايك متاح. تقدر تكتب أو تلصق النص.');
        showTyping(true); S.engine = 'type';
      });
  }

  function stopRecorder() {
    return new Promise(function (resolve) {
      if (!S.mr || S.mr.state === 'inactive') {
        if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; }
        S.mr = null; return resolve();
      }
      var mr = S.mr;
      mr.onstop = function () {
        try { if (S.chunks.length) S.audioBlob = new Blob(S.chunks, { type: mr.mimeType || 'audio/webm' }); } catch (e) {}
        if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; }
        S.mr = null; resolve();
      };
      try { mr.stop(); } catch (e) { resolve(); }
    });
  }

  function showTyping(on) {
    var row = $('#typingRow');
    if (!row) return;
    row.hidden = !on;
    if (on) setTimeout(function () { $('#typeInput').focus(); }, 60);
  }

  function typeSubmit() {
    var i = $('#typeInput');
    if (!i.value.trim()) return;
    addSegment(i.value);
    i.value = '';
  }

  /* ---------- الذكاء الاصطناعي ---------- */
  function maybeAI() {
    if (S.mode !== 'live') return;
    var enough = Date.now() - S.aiAt > AI_EVERY_MS;
    var segs = S.segs.length - S.aiSegs >= AI_EVERY_SEGS;
    if ((enough || segs) && S.segs.length >= 2 && !S.aiBusy) runAI('live');
  }

  function runAI(mode) {
    if (!S.segs.length) return;
    S.aiBusy = true;
    S.aiAt = Date.now();
    S.aiSegs = S.segs.length;
    if (mode === 'live') { setAI('busy'); setBoardState('بيفكر…', 'working'); }

    AI.analyze(transcriptText(9000), { mode: mode }).then(function (res) {
      S.aiBusy = false;
      if (!res.ok) {
        // الـworker وقع: نكمّل محليًا
        var loc = AI.local(transcriptText(9000), S.title, S.segs);
        applyAI(loc.data, 'local');
        setAI('off');
        notice('الذكاء الاصطناعي مش متاح دلوقتي — شغال بالنسخة المحلية.');
        return;
      }
      applyAI(res.data, 'ai');
      setAI('on');
      clearNotice();
    });
  }

  function applyAI(data, source) {
    S.ai = data;
    S.aiSource = source;
    var shapes = (data.board || []).slice(0, 4);
    if (!shapes.length && data.sections && data.sections.length) {
      shapes = [{ type: 'text', params: { text: data.sections.map(function (s) { return s.heading; }).join(' · ') }, caption: 'محاور المحاضرة' }];
    }
    S.shapes = shapes;
    if (S.shapeIndex >= shapes.length) S.shapeIndex = 0;
    renderBoard();
    if (S.mode === 'live') {
      setBoardState(source === 'ai' ? 'AI بيرسم' : 'نسخة محلية');
      if (!shapes.length) setBoardState('بيسمع');
    }
  }

  function renderBoard() {
    var wrap = $('#figureWrap');
    var empty = $('#boardEmpty');
    var cap = $('#boardCaption');
    var dots = $('#boardDots');
    var sh = S.shapes[S.shapeIndex];

    if (!sh) {
      wrap.innerHTML = '';
      empty.hidden = false;
      cap.textContent = '';
      dots.hidden = true;
      return;
    }
    empty.hidden = true;
    wrap.innerHTML = Board.render(sh);
    cap.textContent = sh.caption || '';
    if (S.shapes.length > 1) {
      dots.hidden = false;
      dots.innerHTML = S.shapes.map(function (_, i) {
        return '<button class="' + (i === S.shapeIndex ? 'on' : '') + '" data-i="' + i + '" aria-label="شكل ' + (i + 1) + '"></button>';
      }).join('');
    } else dots.hidden = true;
  }

  /* ---------- الجلسة ---------- */
  function showView(name) {
    S.view = name;
    $('#setup').hidden = name !== 'setup';
    $('#live').hidden = name !== 'live';
    $('#summary').hidden = name !== 'summary';
    $('#log').hidden = name !== 'log';
    $('#tabRec').classList.toggle('active', name !== 'log');
    $('#tabLog').classList.toggle('active', name === 'log');
    if (name === 'log') renderLog();
    if (name === 'setup') renderRecent();
    window.scrollTo(0, 0);
  }

  function start(keep) {
    if (S.mode === 'live' || S.mode === 'paused') return;
    S.title = ($('#titleInput').value || '').trim();
    if (!keep) { S.segs = []; S.offset = 0; }
    S.interim = ''; S.pausedMs = 0; S.pauseAt = 0;
    S.srFatal = false; S.restarts = 0; S.audioBlob = null; S.chunks = [];
    S.ai = null; S.shapes = []; S.shapeIndex = 0; S.aiBusy = false; S.aiAt = 0; S.aiSegs = 0;
    S.t0 = Date.now();
    S.words = countWords();
    lastCount = -1;
    clearNotice(); showTyping(false);
    S.mode = 'live';

    $('#recChip').hidden = false;
    $('#pauseBtn').textContent = 'إيقاف مؤقت';
    $('#timer').textContent = '00:00';
    setBoardState('بيسمع');
    setAI('idle');
    renderBoard();
    showView('live');
    renderTranscript();
    startTimer();
    startSpeech();
  }

  function startTimer() {
    clearInterval(S.tick);
    S.tick = setInterval(function () { $('#timer').textContent = fmtDur(elapsed()); }, 500);
  }

  function pauseOrResume() {
    if (S.mode === 'live') {
      S.mode = 'paused'; S.pauseAt = Date.now();
      stopSpeech();
      if (S.mr && S.mr.state === 'recording') { try { S.mr.pause(); } catch (e) {} }
      $('#pauseBtn').textContent = 'كمّل';
      $('#recChip').hidden = true;
      setBoardState('واقف');
      saveDraft();
      return;
    }
    if (S.mode === 'paused') {
      S.pausedMs += Date.now() - S.pauseAt;
      S.mode = 'live'; S.srFatal = false; S.restarts = 0;
      if (S.mr && S.mr.state === 'paused') { try { S.mr.resume(); } catch (e) {} }
      else if (S.engine === 'speech' || !S.engine) startSpeech();
      $('#pauseBtn').textContent = 'إيقاف مؤقت';
      $('#recChip').hidden = false;
      setBoardState('بيسمع');
    }
  }

  function finish() {
    if (S.mode !== 'live' && S.mode !== 'paused') return;
    var dur = Math.round(elapsed());
    S.mode = 'finishing';
    stopSpeech();
    clearInterval(S.tick);
    $('#recChip').hidden = true;
    setBoardState('بيجهّز الملخص…', 'working');

    stopRecorder().then(function () {
      var segs = S.segs.slice();
      if (!segs.length) {
        S.mode = 'idle';
        showView('setup');
        notice('مفيش كلام اتسجل في الجلسة دي.');
        clearDraft();
        return;
      }
      setAI('busy');
      AI.analyze(transcriptText(11000), { mode: 'final' }).then(function (res) {
        var data, source;
        if (res.ok) { data = res.data; source = 'ai'; setAI('on'); }
        else {
          data = AI.local(transcriptText(11000), S.title, segs).data;
          source = 'local'; setAI('off');
          notice('الذكاء الاصطناعي مش متاح دلوقتي — الملخص ده اتعمل بالنسخة المحلية.');
        }
        var analysis = Organizer ? Organizer.analyze(segs, S.title) : null;
        var session = {
          id: 's' + Date.now().toString(36),
          title: S.title || (data.title || (analysis && analysis.title) || 'محاضرة'),
          createdAt: new Date().toISOString(),
          duration: dur,
          source: S.engine === 'type' ? 'type' : 'mic',
          aiSource: source,
          segments: segs,
          ai: data,
          analysis: analysis
        };
        if (S.audioBlob) { try { AUDIO[session.id] = URL.createObjectURL(S.audioBlob); } catch (e) {} }
        saveSession(session);
        clearDraft();
        S.mode = 'idle';
        S.session = session;
        showSummary(session);
      });
    });
  }

  /* ---------- الملخص ---------- */
  function showSummary(session) {
    var data = session.ai || {};
    S.session = session;
    S.mode = 'summary';

    $('#sumTitle').textContent = session.title;
    var bits = [];
    if (session.createdAt) bits.push(fmtDate(session.createdAt) + ' — ' + fmtTime(session.createdAt));
    if (session.duration) bits.push('المدة ' + fmtDur(session.duration));
    bits.push(session.segments.length + ' ' + plural(session.segments.length, 'مقطع', 'مقطعين', 'مقاطع'));
    bits.push(session.aiSource === 'ai' ? 'AI' : 'نسخة محلية');
    $('#sumMeta').textContent = bits.join(' · ');

    $('#sumList').innerHTML = (data.summary || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('')
      || '<li class="muted">مفيش خلاصة.</li>';

    $('#sections').innerHTML = (data.sections || []).map(function (sec, i) {
      return '<div class="sec"><div class="sec-h"><span class="sec-n">' + (i + 1) + '</span><b>' + esc(sec.heading) + '</b></div>' +
        '<ul>' + (sec.points || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }).join('') || '<p class="muted small">مفيش محاور.</p>';

    var shapes = data.board || [];
    $('#finalBoard').innerHTML = shapes.length
      ? shapes.map(function (sh) {
          return '<figure class="fig">' + Board.render(sh) +
            (sh.caption ? '<figcaption class="cap">' + esc(sh.caption) + '</figcaption>' : '') + '</figure>';
        }).join('')
      : '<p class="empty">مفيش رسم على السبورة في المحاضرة دي.</p>';

    $('#fullText').innerHTML = session.segments.map(function (s) {
      return '<div class="seg"><b>' + fmtDur(s.t) + '</b> ' + esc(s.text) + '</div>';
    }).join('');
    $('#fullCount').textContent = '(' + session.segments.length + ')';

    showView('summary');
  }

  /* ---------- الحفظ ---------- */
  function loadSessions() {
    try {
      var raw = localStorage.getItem(SESS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function writeSessions(list) {
    try { localStorage.setItem(SESS_KEY, JSON.stringify(list)); }
    catch (e) {
      try { localStorage.setItem(SESS_KEY, JSON.stringify(list.slice(0, Math.max(1, Math.floor(list.length / 2))))); }
      catch (e2) { notice('مساحة المتصفح مليانة — مقدرتش أحفظ.'); }
    }
  }
  function saveSession(session) {
    var list = loadSessions().filter(function (s) { return s.id !== session.id; });
    list.unshift(session);
    writeSessions(list.slice(0, MAX_SESSIONS));
  }
  function saveDraft() {
    if (!S.segs.length) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        title: S.title, segs: S.segs.slice(), ai: S.ai, savedAt: Date.now()
      }));
    } catch (e) {}
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} }

  function renderRecent() {
    var box = $('#recentBox');
    if (!box) return;
    var list = loadSessions().slice(0, 3);
    box.hidden = !list.length;
    if (!list.length) return;
    $('#recentList').innerHTML = list.map(function (s) {
      return '<button class="recent-row" data-id="' + esc(s.id) + '">' +
        '<span><span class="rt">' + esc(s.title) + '</span><span class="rm">' +
        esc(fmtDate(s.createdAt) + ' · ' + (s.segments || []).length + ' مقطع') + '</span></span>' +
        '<span class="arrow">‹</span></button>';
    }).join('');
  }

  function renderLog() {
    var list = loadSessions();
    $('#logEmpty').hidden = list.length > 0;
    $('#logStat').textContent = list.length
      ? list.length + ' ' + plural(list.length, 'محاضرة', 'محاضرتين', 'محاضرات')
      : 'مفيش حاجة محفوظة';
    $('#logList').innerHTML = list.map(function (s) {
      var bits = [fmtDate(s.createdAt)];
      if (s.duration) bits.push(fmtDur(s.duration));
      bits.push((s.segments || []).length + ' مقطع');
      return '<div class="logitem" data-id="' + esc(s.id) + '">' +
        '<h3>' + esc(s.title) + '</h3><p class="meta">' + esc(bits.join(' · ')) + '</p>' +
        '<div class="row"><button class="btn open" data-act="open">افتح</button>' +
        '<button class="btn" data-act="pdf">PDF</button>' +
        '<button class="btn ghost" data-act="del">حذف</button></div></div>';
    }).join('');
  }

  function openSession(id) {
    var s = loadSessions().filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (!s.ai) s.ai = AI.local('', s.title, s.segments).data;
    showSummary(s);
  }

  function deleteSession(id) {
    if (!confirm('تحذف المحاضرة دي؟')) return;
    writeSessions(loadSessions().filter(function (x) { return x.id !== id; }));
    if (S.session && S.session.id === id) { S.session = null; showView('log'); }
    renderLog();
  }

  /* ---------- الطباعة ---------- */
  function printSession(session) {
    var data = session.ai || {};
    var meta = [fmtDate(session.createdAt), session.duration ? 'المدة ' + fmtDur(session.duration) : '',
      (session.segments || []).length + ' مقطع'].filter(Boolean).join('  ·  ');

    var h = '<div class="p-head"><p class="p-kicker">ملخص محاضرة</p><h1>' + esc(session.title) + '</h1>' +
      '<p class="p-meta">' + esc(meta) + '</p></div>';

    if ((data.summary || []).length) {
      h += '<div class="p-block"><h2>الخلاصة</h2><ul class="p-sum">' +
        data.summary.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }
    if ((data.sections || []).length) {
      h += '<div class="p-block"><h2>المحاور والنقاط</h2>';
      data.sections.forEach(function (sec, i) {
        h += '<div class="p-sec"><h3><span class="p-n">' + (i + 1) + '</span> ' + esc(sec.heading) + '</h3><ul>' +
          (sec.points || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
      });
      h += '</div>';
    }
    if ((data.board || []).length) {
      h += '<div class="p-block"><h2>السبورة</h2>' +
        data.board.map(function (sh) {
          return '<div class="p-fig">' + Board.render(sh) +
            (sh.caption ? '<div class="cap">' + esc(sh.caption) + '</div>' : '') + '</div>';
        }).join('') + '</div>';
    }
    h += '<div class="p-foot"><span>محاضرة — سبورة بتسمع وترسم</span><span>' + esc(fmtDate(session.createdAt || new Date().toISOString())) + '</span></div>';

    $('#printSheet').innerHTML = h;
    setTimeout(function () { window.print(); }, 90);
  }

  /* ---------- النص الجاهز ---------- */
  function pasteGo() {
    var parts = ($('#pasteArea').value || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 1; });
    if (!parts.length) { $('#pasteArea').focus(); return; }
    $('#pasteModal').hidden = true;
    var segs = parts.map(function (p, i) { return { t: i * 20, text: p }; });
    var title = ($('#titleInput').value || '').trim();

    setAI('busy');
    AI.analyze(parts.join(' ').slice(0, 11000), { mode: 'final' }).then(function (res) {
      var data, source;
      if (res.ok) { data = res.data; source = 'ai'; setAI('on'); }
      else { data = AI.local(parts.join(' '), title, segs).data; source = 'local'; setAI('off'); notice('الذكاء الاصطناعي مش متاح — النسخة المحلية.'); }
      var session = {
        id: 's' + Date.now().toString(36),
        title: title || data.title || 'محاضرة',
        createdAt: new Date().toISOString(),
        duration: 0, source: 'paste', aiSource: source,
        segments: segs, ai: data, analysis: Organizer ? Organizer.analyze(segs, title) : null
      };
      saveSession(session);
      S.mode = 'idle';
      showSummary(session);
    });
  }

  /* ---------- التشغيل ---------- */
  function init() {
    $('#startBtn').addEventListener('click', function () { start(false); });
    $('#stopBtn').addEventListener('click', finish);
    $('#pauseBtn').addEventListener('click', pauseOrResume);
    $('#typeToggle').addEventListener('click', function () { showTyping($('#typingRow').hidden); });
    $('#typeSend').addEventListener('click', typeSubmit);
    $('#typeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); typeSubmit(); } });
    $('#noticeX').addEventListener('click', clearNotice);

    $('#boardDots').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-i]');
      if (!b) return;
      S.shapeIndex = parseInt(b.getAttribute('data-i'), 10) || 0;
      renderBoard();
    });

    $('#pdfBtn').addEventListener('click', function () { if (S.session) printSession(S.session); });
    $('#newBtn').addEventListener('click', function () {
      S.session = null; S.mode = 'idle'; $('#titleInput').value = '';
      showView('setup'); setAI('idle'); clearNotice();
    });
    $('#delBtn').addEventListener('click', function () { if (S.session) deleteSession(S.session.id); });

    $('#tabRec').addEventListener('click', function () { showView(S.mode === 'summary' && S.session ? 'summary' : 'setup'); });
    $('#tabLog').addEventListener('click', function () { showView('log'); });
    $('#logGoRec').addEventListener('click', function () { showView('setup'); });

    $('#recentList').addEventListener('click', function (e) {
      var row = e.target.closest('.recent-row');
      if (row) openSession(row.getAttribute('data-id'));
    });
    $('#recentAll').addEventListener('click', function () { showView('log'); });

    $('#logList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      var item = e.target.closest('.logitem');
      if (!btn || !item) return;
      var id = item.getAttribute('data-id');
      var act = btn.getAttribute('data-act');
      if (act === 'open') openSession(id);
      else if (act === 'pdf') {
        var s = loadSessions().filter(function (x) { return x.id === id; })[0];
        if (s) { if (!s.ai) s.ai = AI.local('', s.title, s.segments).data; printSession(s); }
      } else if (act === 'del') deleteSession(id);
    });

    $('#pasteBtn').addEventListener('click', function () {
      $('#pasteArea').value = ''; $('#pasteModal').hidden = false;
      setTimeout(function () { $('#pasteArea').focus(); }, 60);
    });
    $('#pasteCancel').addEventListener('click', function () { $('#pasteModal').hidden = true; });
    $('#pasteGo').addEventListener('click', pasteGo);
    $('#pasteModal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });

    $('#howBtn').addEventListener('click', function () { $('#howModal').hidden = false; });
    $('#howClose').addEventListener('click', function () { $('#howModal').hidden = true; });
    $('#howModal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });

    window.addEventListener('beforeunload', function (e) {
      if (S.mode === 'live' || S.mode === 'paused') { saveDraft(); e.preventDefault(); e.returnValue = ''; }
    });

    // استكمال محاضرة اتقفلت بالغلط
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (d && d.segs && d.segs.length) {
        notice('فيه محاضرة لسه ما كملتش (' + d.segs.length + ' مقطع). هتفتح في «محاضراتي» لما تحفظها، أو ابدأ واحدة جديدة.');
      }
    } catch (e) {}

    setAI('idle');
    showView('setup');
    renderRecent();

    // للاختبار
    window.Lecture = { state: S, board: Board, ai: AI };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
