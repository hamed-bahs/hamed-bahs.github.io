/* ============================================================
   app.js — واجهة «محاضرة»
   التسجيل والتفريغ اللايف + الملخص + الخريطة + الحفظ + الطباعة.
   كل حاجة جوه المتصفح: مفيش سيرفر ومفيش API مدفوع.
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var SESS_KEY = 'lecture.sessions.v1';
  var DRAFT_KEY = 'lecture.draft.v1';
  var MAX_SESSIONS = 40;
  var AUDIO = Object.create(null); // بلوبات الصوت في الذاكرة للجلسة الحالية

  var S = {
    mode: 'idle',            // idle | live | paused | summary
    engine: null,            // speech | rec | type | paste
    title: '',
    t0: 0, offset: 0, pausedMs: 0, pauseAt: 0,
    segs: [], interim: '', words: 0,
    sr: null, srFatal: false, restarts: 0, restartTimer: 0,
    stream: null, mr: null, chunks: [], audioBlob: null,
    tick: 0, session: null, mapTimer: 0, lastDraft: 0, view: 'rec'
  };

  /* ---------------- أدوات صغيرة ---------------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }

  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
    } catch (e) { return ''; }
  }

  function fmtTime(iso) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
    } catch (e) { return ''; }
  }

  /* جمع عربي بسيط */
  function plural(n, one, two, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return many;
    return one;
  }

  function elapsed() {
    var live = (Date.now() - S.t0 - S.pausedMs) / 1000;
    return Math.max(0, (S.offset || 0) + Math.max(0, live));
  }

  function countWords() {
    var n = 0;
    S.segs.forEach(function (s) { n += (String(s.text).trim().split(/\s+/).filter(Boolean).length); });
    return n;
  }

  /* ---------------- تنبيهات ---------------- */

  function setBanner(kind, msg) {
    var b = $('#banner');
    b.hidden = false;
    b.className = 'banner ' + (kind || '');
    $('#bannerText').textContent = msg;
  }
  function clearBanner() { $('#banner').hidden = true; }

  /* ---------------- الحالة العلوية ---------------- */

  function updateBadge() {
    var b = $('#netBadge');
    if (S.mode === 'live') { b.textContent = 'بيسمع'; b.className = 'badge live'; }
    else if (S.mode === 'paused') { b.textContent = 'واقف'; b.className = 'badge warn'; }
    else if (navigator.onLine === false) { b.textContent = 'مفيش نت'; b.className = 'badge warn'; }
    else { b.textContent = 'جاهز'; b.className = 'badge'; }
  }

  function setLiveState(text, warn) {
    $('#liveState').textContent = text;
    var st = $('#liveState').parentNode;
    st.className = 'live-state' + (warn ? ' paused' : '');
    $('#pulse').className = 'pulse' + (warn ? ' paused' : '');
  }

  /* ---------------- التفريغ اللايف ---------------- */

  var lastSegCount = -1;
  var interimEl = null;

  function renderTranscript() {
    var box = $('#transcript');
    if (!box) return;
    var near = (box.scrollHeight - box.scrollTop - box.clientHeight) < 90;

    if (S.segs.length !== lastSegCount) {
      // مقطع جديد واحد: نضيفه لوحده بدل ما نعيد بناء النص كله
      if (lastSegCount >= 0 && S.segs.length === lastSegCount + 1) {
        var empty = box.querySelector('.empty');
        if (empty) empty.remove();
        var last = S.segs[S.segs.length - 1];
        var node = document.createElement('div');
        node.className = 'seg';
        node.innerHTML = '<span class="t">' + fmtDur(last.t) + '</span><span class="txt">' + esc(last.text) + '</span>';
        if (interimEl) box.insertBefore(node, interimEl); else box.appendChild(node);
      } else {
        interimEl = null;
        if (!S.segs.length) {
          box.innerHTML = '<p class="empty">لسه مفيش كلام… اتكلم عادي وأنا بكتب وراك.</p>';
        } else {
          box.innerHTML = S.segs.map(function (s) {
            return '<div class="seg"><span class="t">' + fmtDur(s.t) + '</span><span class="txt">' + esc(s.text) + '</span></div>';
          }).join('');
        }
      }
      lastSegCount = S.segs.length;
      if (S.interim && !interimEl) {
        interimEl = document.createElement('div');
        interimEl.className = 'seg interim';
        box.appendChild(interimEl);
      }
    }

    if (interimEl) {
      interimEl.innerHTML = '<span class="t">' + fmtDur(elapsed()) + '</span><span class="txt">' + esc(S.interim) + '</span>';
    }

    if (near) box.scrollTop = box.scrollHeight;
  }

  function addSegment(text, silent) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    S.segs.push({ t: Math.round(elapsed()), text: text });
    S.interim = '';
    renderTranscript();
    S.words = countWords();
    $('#wordCount').textContent = S.words + ' كلمة';
    if (!silent) scheduleMap();
    saveDraft();
  }

  function startSpeech() {
    if (!SR) {
      S.engine = 'rec';
      setBanner('warn', 'المتصفح ده مابيدعمش التفريغ اللايف. بنسجّل الصوت، وتقدر تكتب أو تلصق النص — والملخص والخريطة هيطلعوا عادي.');
      startRecorder();
      return;
    }
    var rec;
    try { rec = new SR(); } catch (e) {
      S.engine = 'rec';
      startRecorder();
      return;
    }

    S.engine = 'speech';
    rec.lang = 'ar-EG';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () { setLiveState('بيسمع…'); };

    rec.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) {
          var t = (r[0] && r[0].transcript || '').trim();
          if (t) addSegment(t);
        } else {
          interim += (r[0] && r[0].transcript) || '';
        }
      }
      S.interim = interim;
      renderTranscript();
    };

    rec.onerror = function (ev) {
      var e = ev.error || '';
      if (e === 'no-speech' || e === 'aborted') return;

      if (e === 'not-allowed' || e === 'service-not-allowed') {
        S.srFatal = true;
        stopSpeechHard();
        setLiveState('مستني إذن المايك', true);
        setBanner('bad', 'المايك مقفول أو التفريغ مش مسموح في المتصفح. من إعدادات المتصفح (علامة القفل جنب اللينك) اسمح بالمايك وجرّب تاني — أو كمّل بالكتابة من زرار «اكتب بدل المايك».');
        showTyping(true);
        return;
      }

      if (e === 'audio-capture') {
        // التفريغ مش لاقي مايك — بس ممكن التسجيل الصوتي العادي يشتغل، فبنجرّب
        S.srFatal = true;
        stopSpeechHard();
        setBanner('warn', 'خدمة التفريغ اللايف مش لاقية مايك. بنسجّل الصوت، وتقدر تكتب أو تلصق النص كمان.');
        startRecorder();
        return;
      }

      if (e === 'network') {
        S.srFatal = true;
        stopSpeechHard();
        setBanner('warn', 'خدمة التفريغ اللايف محتاجة إنترنت ومش واصلة دلوقتي. بنسجّل الصوت، وتقدر تكتب أو تلصق النص — الملخص والخريطة هيطلعوا عادي.');
        startRecorder();
        return;
      }

      S.srFatal = true;
      stopSpeechHard();
      setBanner('warn', 'التفريغ اللايف وقف (' + e + '). بنسجّل الصوت بدل منه.');
      startRecorder();
    };

    rec.onend = function () {
      if (S.mode !== 'live' || S.srFatal) return;
      if (S.restarts > 300) return;
      S.restarts++;
      S.restartTimer = setTimeout(function () {
        if (S.mode !== 'live' || S.srFatal) return;
        try { rec.start(); } catch (e) { /* شغال خلاص */ }
      }, 320);
    };

    try {
      rec.start();
      S.sr = rec;
      setLiveState('بيسمع…');
    } catch (e) {
      S.engine = 'rec';
      startRecorder();
    }
  }

  function stopSpeechHard() {
    clearTimeout(S.restartTimer);
    var r = S.sr;
    S.sr = null;
    if (!r) return;
    r.onend = null; r.onerror = null; r.onresult = null; r.onstart = null;
    try { r.abort ? r.abort() : r.stop(); } catch (e) { /* تجاهل */ }
  }

  /* ---------------- التسجيل الصوتي (البديل) ---------------- */

  function startRecorder() {
    S.engine = S.engine === 'speech' ? 'rec' : (S.engine || 'rec');
    if (S.stream || S.mr) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setBanner('bad', 'المتصفح مش سامح بالمايك هنا (لازم الصفحة تكون HTTPS). تقدر تكتب أو تلصق النص وأنا هنظّمه.');
      showTyping(true);
      setLiveState('تسجيل بالكتابة', true);
      S.engine = 'type';
      return;
    }

    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true }
    }).then(function (stream) {
      S.stream = stream;
      var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].filter(function (m) {
        return window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m);
      })[0];

      try {
        S.mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        S.mr.ondataavailable = function (e) { if (e.data && e.data.size) S.chunks.push(e.data); };
        S.mr.start(1000);
        setLiveState('بيسجّل الصوت', true);
        showTyping(true);
        if (S.engine !== 'type') S.engine = 'rec';
      } catch (e) {
        setBanner('bad', 'التسجيل الصوتي مش متاح هنا. اكتب النص وأنا هنظّمه.');
        showTyping(true);
        S.engine = 'type';
      }
    }).catch(function (err) {
      var name = (err && err.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setBanner('bad', 'المايك مقفول. من إعدادات المتصفح (علامة القفل جنب اللينك) اسمح بالمايك، أو كمّل بالكتابة — «اكتب بدل المايك».');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setBanner('bad', 'مفيش مايك متاح على الجهاز ده. تقدر تكتب أو تلصق النص وأنا هنظّمه.');
      } else {
        setBanner('bad', 'مقدرتش أفتح المايك' + (name ? ' (' + name + ')' : '') + '. تقدر تكتب النص بدل الصوت.');
      }
      showTyping(true);
      setLiveState('تسجيل بالكتابة', true);
      S.engine = 'type';
    });
  }

  function stopRecorder() {
    return new Promise(function (resolve) {
      if (!S.mr || S.mr.state === 'inactive') {
        if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; }
        S.mr = null;
        return resolve();
      }
      var mr = S.mr;
      mr.onstop = function () {
        try {
          if (S.chunks.length) S.audioBlob = new Blob(S.chunks, { type: mr.mimeType || 'audio/webm' });
        } catch (e) { /* تجاهل */ }
        if (S.stream) { S.stream.getTracks().forEach(function (t) { t.stop(); }); S.stream = null; }
        S.mr = null;
        resolve();
      };
      try { mr.stop(); } catch (e) { resolve(); }
    });
  }

  /* ---------------- الكتابة اليدوية ---------------- */

  function showTyping(on) {
    var row = $('#typingRow');
    if (!row) return;
    row.hidden = !on;
    if (on) setTimeout(function () { $('#typeInput').focus(); }, 60);
  }

  function typeSubmit() {
    var input = $('#typeInput');
    var v = input.value;
    if (!v.trim()) return;
    addSegment(v);
    input.value = '';
  }

  /* ---------------- التحكم في الجلسة ---------------- */

  function showView(name) {
    S.view = name;
    $('#viewRec').hidden = name !== 'rec';
    $('#viewSum').hidden = name !== 'sum';
    $('#viewLog').hidden = name !== 'log';
    $('#tabRec').classList.toggle('active', name !== 'log');
    $('#tabLog').classList.toggle('active', name === 'log');
    if (name === 'log') renderLog();
    if (name === 'rec') renderRecent();
    window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
  }

  function start(keepSegs) {
    if (S.mode === 'live' || S.mode === 'paused') return;
    S.title = ($('#titleInput').value || '').trim();
    if (!keepSegs) { S.segs = []; S.offset = 0; }
    S.interim = '';
    S.pausedMs = 0; S.pauseAt = 0;
    S.srFatal = false; S.restarts = 0;
    S.audioBlob = null; S.chunks = [];
    S.t0 = Date.now();
    S.words = countWords();
    lastSegCount = -1;
    clearBanner();
    showTyping(false);

    S.mode = 'live';
    $('#idleCard').hidden = true;
    $('#draftCard').hidden = true;
    $('#liveCard').hidden = false;
    $('#pauseBtn').textContent = 'إيقاف مؤقت';
    $('#wordCount').textContent = S.words + ' كلمة';
    $('#minimapBody').innerHTML = '';
    $('#minimapToggle').setAttribute('aria-expanded', 'false');
    $('#minimapBody').hidden = true;
    updateBadge();
    showView('rec');
    renderTranscript();
    startTimer();
    startSpeech();
  }

  function startTimer() {
    clearInterval(S.tick);
    $('#timer').textContent = fmtDur(elapsed());
    S.tick = setInterval(function () {
      $('#timer').textContent = fmtDur(elapsed());
    }, 500);
  }

  function pauseOrResume() {
    if (S.mode === 'live') {
      S.mode = 'paused';
      S.pauseAt = Date.now();
      stopSpeechHard();
      if (S.mr && S.mr.state === 'recording') { try { S.mr.pause(); } catch (e) {} }
      setLiveState('واقف مؤقتًا', true);
      $('#pauseBtn').textContent = 'كمّل';
      updateBadge();
      saveDraft();
      return;
    }
    if (S.mode === 'paused') {
      S.pausedMs += Date.now() - S.pauseAt;
      S.mode = 'live';
      S.srFatal = false;
      S.restarts = 0;
      if (S.mr && S.mr.state === 'paused') { try { S.mr.resume(); } catch (e) {} }
      else if (S.engine === 'speech' || S.engine === null) startSpeech();
      setLiveState('بيسمع…');
      $('#pauseBtn').textContent = 'إيقاف مؤقت';
      updateBadge();
    }
  }

  function finish() {
    if (S.mode !== 'live' && S.mode !== 'paused') return;
    var dur = Math.round(elapsed());
    S.mode = 'finishing';
    stopSpeechHard();
    clearInterval(S.tick);
    updateBadge();

    stopRecorder().then(function () {
      var segs = S.segs.slice();
      if (!segs.length) {
        S.mode = 'idle';
        $('#liveCard').hidden = true;
        $('#idleCard').hidden = false;
        setBanner('warn', 'مفيش كلام اتسجل في الجلسة دي، فمفيش ملخص أعمله.');
        clearDraft();
        return;
      }

      var analysis = Organizer.analyze(segs, S.title);
      var session = {
        id: 's' + Date.now().toString(36),
        title: S.title || analysis.title,
        createdAt: new Date().toISOString(),
        duration: dur,
        source: S.engine === 'type' ? 'type' : 'mic',
        segments: segs,
        analysis: analysis
      };

      if (S.audioBlob) {
        try { AUDIO[session.id] = URL.createObjectURL(S.audioBlob); } catch (e) {}
      }

      saveSession(session);
      clearDraft();
      S.mode = 'idle';
      S.session = session;
      showSummary(session);
    });
  }

  /* ---------------- الحفظ ---------------- */

  function loadSessions() {
    try {
      var raw = localStorage.getItem(SESS_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function saveSession(session) {
    var list = loadSessions().filter(function (s) { return s.id !== session.id; });
    list.unshift(session);
    if (list.length > MAX_SESSIONS) list = list.slice(0, MAX_SESSIONS);
    writeSessions(list);
  }

  function writeSessions(list) {
    try {
      localStorage.setItem(SESS_KEY, JSON.stringify(list));
    } catch (e) {
      // المساحة اتملت: نشيل الأقدم ونحاول تاني
      try {
        localStorage.setItem(SESS_KEY, JSON.stringify(list.slice(0, Math.max(1, Math.floor(list.length / 2)))));
        setBanner('warn', 'مساحة المتصفح قربت تتملي، فمسحت المحاضرات الأقدم. حمّل اللي محتاجه PDF.');
      } catch (e2) {
        setBanner('bad', 'مقدرتش أحفظ المحاضرة — مساحة المتصفح مليانة.');
      }
    }
  }

  function saveDraft() {
    if (!S.segs.length) return;
    if (Date.now() - S.lastDraft < 4000) return;
    S.lastDraft = Date.now();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        title: S.title || ($('#titleInput').value || ''),
        segs: S.segs.slice(),
        savedAt: Date.now()
      }));
    } catch (e) { /* تجاهل */ }
  }

  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
    $('#draftCard').hidden = true;
  }

  function checkDraft() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
    if (!d || !d.segs || !d.segs.length) return;
    var n = 0;
    d.segs.forEach(function (s) { n += String(s.text).split(/\s+/).filter(Boolean).length; });
    $('#draftTitle').textContent = d.title || 'محاضرة لم تنته';
    $('#draftMeta').textContent = n + ' كلمة · آخر حفظ ' + fmtTime(new Date(d.savedAt).toISOString());
    $('#draftCard').hidden = false;
  }

  /* ---------------- الملخص ---------------- */

  function showSummary(session) {
    var a = session.analysis || Organizer.analyze(session.segments, session.title);
    S.session = session;
    S.mode = 'summary';

    $('#sumTitle').textContent = session.title;
    var bits = [];
    if (session.createdAt) bits.push(fmtDate(session.createdAt) + ' — ' + fmtTime(session.createdAt));
    if (session.duration) bits.push('المدة ' + fmtDur(session.duration));
    bits.push((a.words || 0) + ' ' + plural(a.words || 0, 'كلمة', 'كلمتين', 'كلمات'));
    bits.push(a.sections.length + ' ' + plural(a.sections.length, 'محور', 'محورين', 'محاور'));
    $('#sumMeta').textContent = bits.join(' · ');

    $('#sumPoints').innerHTML = (a.summary || []).map(function (p) {
      return '<li>' + esc(p) + '</li>';
    }).join('') || '<li class="muted">مفيش نقاط كفاية في المحاضرة دي.</li>';

    $('#sections').innerHTML = (a.sections || []).map(function (sec, i) {
      return '<div class="sec">' +
        '<div class="sec-h"><span class="sec-n">' + (i + 1) + '</span><b>' + esc(sec.heading) + '</b>' +
        '<span class="sec-t">' + (session.source === 'paste' ? '' : fmtDur(sec.t)) + '</span></div>' +
        '<ul>' + (sec.points || []).map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('') + '</ul>' +
        '</div>';
    }).join('');

    $('#mapWrap').innerHTML = buildMap(session.title, a.sections, { max: 8 });

    $('#fullText').innerHTML = session.segments.map(function (s) {
      return '<div class="seg"><span class="t">' + (session.source === 'paste' ? '' : fmtDur(s.t)) + '</span>' +
        '<span class="txt">' + esc(s.text) + '</span></div>';
    }).join('');
    $('#fullCount').textContent = '(' + session.segments.length + ' ' +
      plural(session.segments.length, 'مقطع', 'مقطعين', 'مقاطع') + ')';

    var url = AUDIO[session.id];
    if (url) {
      $('#audioCard').hidden = false;
      $('#audioEl').src = url;
      $('#audioDl').href = url;
    } else {
      $('#audioCard').hidden = true;
      $('#audioEl').removeAttribute('src');
    }

    updateBadge();
    showView('sum');
  }

  /* ---------------- الخريطة الذهنية ---------------- */

  var MAP_COLORS = ['#0e7c6b', '#c2703f', '#5b6bb5', '#a0506b', '#4b7f52', '#8a6a2f', '#3f7f96', '#7a5aa8'];

  function wrapText(text, max) {
    var ws = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], cur = '';
    ws.forEach(function (w) {
      if (!cur) { cur = w; return; }
      if ((cur + ' ' + w).length <= max) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }

  function buildMap(title, sections, opts) {
    opts = opts || {};
    var W = 360;
    var secs = (sections || []).slice(0, opts.max || 8);
    var rootLines = wrapText(title || 'المحاضرة', 22).slice(0, 2);
    var rootW = 210;
    var rootH = 22 + rootLines.length * 16;
    var rootX = (W - rootW) / 2;
    var rootY = 10;

    var y = rootY + rootH + 22;
    var blocks = [];

    secs.forEach(function (sec, i) {
      var side = i % 2 === 0 ? 'r' : 'l';
      var boxW = 150;
      var x = side === 'r' ? (W - 8 - boxW) : 8;
      var headLines = wrapText(sec.heading, 16).slice(0, 2);
      var hh = 13 + headLines.length * 13;
      var lines = [];
      (sec.points || []).slice(0, 3).forEach(function (p) {
        wrapText(p.text, 24).slice(0, 2).forEach(function (l) { lines.push(l); });
      });
      var bh = lines.length ? (7 + lines.length * 11.5) : 0;
      var blockH = hh + bh + 6;

      blocks.push({
        i: i, side: side, x: x, y: y, boxW: boxW, hh: hh,
        headLines: headLines, lines: lines,
        color: MAP_COLORS[i % MAP_COLORS.length], sec: sec
      });
      y += blockH + 7;
    });

    var H = Math.max(y + 6, rootY + rootH + 90);
    var spineX = W / 2;
    var out = [];

    out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + Math.round(H) + '" ' +
      'xmlns="http://www.w3.org/2000/svg" direction="rtl" ' +
      'font-family="Cairo, Segoe UI, Tahoma, sans-serif" role="img" aria-label="خريطة ذهنية للمحاضرة">');

    // خطوط الربط
    if (blocks.length) {
      var lastCy = blocks[blocks.length - 1].y + blocks[blocks.length - 1].hh / 2;
      out.push('<line x1="' + spineX + '" y1="' + (rootY + rootH) + '" x2="' + spineX + '" y2="' + lastCy +
        '" stroke="#d8d3c8" stroke-width="1.5" stroke-dasharray="3 4" />');
    }
    blocks.forEach(function (b) {
      var cy = b.y + b.hh / 2;
      var edgeX = b.side === 'r' ? b.x : (b.x + b.boxW);
      out.push('<path d="M' + spineX + ' ' + cy + ' H' + edgeX + '" stroke="' + b.color + '" stroke-opacity=".45" ' +
        'stroke-width="1.6" fill="none" />');
      out.push('<circle cx="' + spineX + '" cy="' + cy + '" r="2.6" fill="' + b.color + '" />');
    });

    // العقدة المركزية
    out.push('<rect x="' + rootX + '" y="' + rootY + '" width="' + rootW + '" height="' + rootH + '" rx="11" ' +
      'fill="#0e7c6b" />');
    rootLines.forEach(function (l, i) {
      out.push('<text x="' + (W / 2) + '" y="' + (rootY + 17 + i * 16) + '" text-anchor="middle" ' +
        'font-size="12.5" font-weight="700" fill="#ffffff">' + esc(l) + '</text>');
    });

    // الفروع
    blocks.forEach(function (b) {
      var textX = b.x + b.boxW - 10;
      out.push('<rect x="' + b.x + '" y="' + b.y + '" width="' + b.boxW + '" height="' + b.hh + '" rx="9" ' +
        'fill="' + b.color + '" fill-opacity=".10" stroke="' + b.color + '" stroke-opacity=".28" stroke-width="1" />');
      out.push('<rect x="' + (b.side === 'r' ? (b.x + b.boxW - 3) : b.x) + '" y="' + b.y + '" width="3" height="' + b.hh +
        '" rx="1.5" fill="' + b.color + '" />');
      b.headLines.forEach(function (l, i) {
        out.push('<text x="' + textX + '" y="' + (b.y + 14 + i * 13) + '" text-anchor="start" direction="rtl" ' +
          'font-size="11" font-weight="700" fill="#18211f">' + esc(l) + '</text>');
      });

      var ly = b.y + b.hh + 8;
      b.lines.forEach(function (l) {
        out.push('<circle cx="' + (b.x + b.boxW - 5) + '" cy="' + (ly - 3.2) + '" r="1.8" fill="' + b.color + '" fill-opacity=".65" />');
        out.push('<text x="' + (b.x + b.boxW - 13) + '" y="' + ly + '" text-anchor="start" direction="rtl" ' +
          'font-size="9.5" fill="#5d6b66">' + esc(l) + '</text>');
        ly += 11.5;
      });
    });

    if (!blocks.length) {
      out.push('<text x="' + (W / 2) + '" y="' + (rootY + rootH + 34) + '" text-anchor="middle" font-size="11" fill="#8b968f">' +
        'لسه مفيش محاور كفاية لرسم الخريطة</text>');
    }

    out.push('</svg>');
    return out.join('');
  }

  function scheduleMap() {
    clearTimeout(S.mapTimer);
    S.mapTimer = setTimeout(function () {
      var body = $('#minimapBody');
      if (!body || body.hidden || !S.segs.length) return;
      var a = Organizer.analyze(S.segs, S.title);
      body.innerHTML = buildMap(S.title || a.title, a.sections, { max: 6 });
    }, 2500);
  }

  /* ---------------- الطباعة / PDF ---------------- */

  function printSession(session) {
    var a = session.analysis || Organizer.analyze(session.segments, session.title);
    var meta = [];
    if (session.createdAt) meta.push(fmtDate(session.createdAt));
    if (session.duration) meta.push('المدة ' + fmtDur(session.duration));
    meta.push((a.words || 0) + ' ' + plural(a.words || 0, 'كلمة', 'كلمتين', 'كلمات'));
    meta.push(a.sections.length + ' ' + plural(a.sections.length, 'محور', 'محورين', 'محاور'));

    var html = '';
    html += '<div class="p-head">';
    html += '<p class="p-kicker">ملخص محاضرة</p>';
    html += '<h1>' + esc(session.title) + '</h1>';
    html += '<p class="p-meta">' + esc(meta.join('  ·  ')) + '</p>';
    html += '</div>';

    if ((a.summary || []).length) {
      html += '<div class="p-block"><h2>الخلاصة</h2><ul class="p-sum">' +
        a.summary.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul></div>';
    }

    html += '<div class="p-block"><h2>المحاور والنقاط</h2>';
    a.sections.forEach(function (sec, i) {
      html += '<div class="p-sec"><h3><span class="p-n">' + (i + 1) + '</span> ' + esc(sec.heading) + '</h3><ul>' +
        (sec.points || []).map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('') +
        '</ul></div>';
    });
    html += '</div>';

    html += '<div class="p-block p-map"><h2>الخريطة الذهنية</h2>' + buildMap(session.title, a.sections, { max: 8 }) + '</div>';
    html += '<div class="p-foot"><span>محاضرة — تفريغ وملخص</span><span>' + esc(fmtDate(session.createdAt || new Date().toISOString())) + '</span></div>';

    $('#printSheet').innerHTML = html;
    setTimeout(function () { window.print(); }, 80);
  }

  /* ---------------- السجل ---------------- */

  function renderLog() {
    var list = loadSessions();
    var box = $('#logList');
    $('#logEmpty').hidden = list.length > 0;
    $('#logStat').textContent = list.length
      ? (list.length + ' ' + plural(list.length, 'محاضرة محفوظة', 'محاضرتين محفوظتين', 'محاضرات محفوظة'))
      : 'مفيش حاجة محفوظة لسه';

    box.innerHTML = list.map(function (s) {
      var a = s.analysis || { words: 0, sections: [] };
      var bits = [];
      if (s.createdAt) bits.push(fmtDate(s.createdAt) + ' — ' + fmtTime(s.createdAt));
      if (s.duration) bits.push(fmtDur(s.duration));
      bits.push((a.words || 0) + ' ' + plural(a.words || 0, 'كلمة', 'كلمتين', 'كلمات'));
      return '<div class="logitem" data-id="' + esc(s.id) + '">' +
        '<h3>' + esc(s.title) + '</h3>' +
        '<p class="meta">' + esc(bits.join(' · ')) + '</p>' +
        '<div class="row">' +
        '<button class="btn ghost small open" data-act="open">افتح</button>' +
        '<button class="btn ghost small" data-act="pdf">PDF</button>' +
        '<button class="btn ghost small danger" data-act="del">حذف</button>' +
        '</div></div>';
    }).join('');
  }

  function renderRecent() {
    var box = $('#recentBox');
    if (!box) return;
    if (S.mode === 'live' || S.mode === 'paused') { box.hidden = true; return; }
    var list = loadSessions().slice(0, 3);
    box.hidden = !list.length;
    if (!list.length) return;
    $('#recentList').innerHTML = list.map(function (s) {
      var a = s.analysis || { words: 0 };
      var bits = [];
      if (s.createdAt) bits.push(fmtDate(s.createdAt));
      bits.push((a.words || 0) + ' ' + plural(a.words || 0, 'كلمة', 'كلمتين', 'كلمات'));
      return '<button class="recent-row" data-id="' + esc(s.id) + '">' +
        '<span class="rt">' + esc(s.title) + '<span class="rm">' + esc(bits.join(' · ')) + '</span></span>' +
        '<span class="arrow" aria-hidden="true">‹</span></button>';
    }).join('');
  }

  function openSession(id) {
    var s = loadSessions().filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (!s.analysis) s.analysis = Organizer.analyze(s.segments, s.title);
    showSummary(s);
  }

  function deleteSession(id) {
    if (!window.confirm('تحذف المحاضرة دي؟ مش هينفع ترجعها.')) return;
    writeSessions(loadSessions().filter(function (x) { return x.id !== id; }));
    if (S.session && S.session.id === id) {
      S.session = null;
      showView('log');
    }
    renderLog();
  }

  /* ---------------- النص الجاهز ---------------- */

  function pasteOpen() {
    $('#pasteArea').value = '';
    $('#pasteModal').hidden = false;
    setTimeout(function () { $('#pasteArea').focus(); }, 60);
  }

  function pasteGo() {
    var raw = $('#pasteArea').value || '';
    var parts = raw.split(/\n{1,}/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 1; });
    if (!parts.length) { $('#pasteArea').focus(); return; }

    // كل فقرة بتاخد زمن تقديري عشان تتقسم محاور لوحدها (التوقيت مخفي في وضع النص الملصوق)
    var segs = parts.map(function (p, i) { return { t: i * 20, text: p }; });
    var title = ($('#titleInput').value || '').trim();
    var analysis = Organizer.analyze(segs, title);
    var session = {
      id: 's' + Date.now().toString(36),
      title: title || analysis.title,
      createdAt: new Date().toISOString(),
      duration: 0,
      source: 'paste',
      segments: segs,
      analysis: analysis
    };
    saveSession(session);
    $('#pasteModal').hidden = true;
    S.mode = 'idle';
    showSummary(session);
  }

  /* ---------------- الربط ---------------- */

  function init() {
    $('#startBtn').addEventListener('click', function () { start(false); });
    $('#stopBtn').addEventListener('click', finish);
    $('#pauseBtn').addEventListener('click', pauseOrResume);
    $('#typeToggle').addEventListener('click', function () { showTyping($('#typingRow').hidden); });
    $('#typeSend').addEventListener('click', typeSubmit);
    $('#typeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); typeSubmit(); } });

    $('#bannerClose').addEventListener('click', clearBanner);

    $('#minimapToggle').addEventListener('click', function () {
      var body = $('#minimapBody');
      var open = body.hidden;
      body.hidden = !open;
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var a = Organizer.analyze(S.segs, S.title);
        body.innerHTML = buildMap(S.title || a.title, a.sections, { max: 6 });
      }
    });

    $('#pdfBtn').addEventListener('click', function () {
      if (S.session) printSession(S.session);
    });
    $('#newBtn').addEventListener('click', function () {
      S.session = null;
      S.mode = 'idle';
      $('#titleInput').value = '';
      $('#liveCard').hidden = true;
      $('#idleCard').hidden = false;
      clearBanner();
      showView('rec');
      updateBadge();
    });
    $('#delBtn').addEventListener('click', function () {
      if (S.session) deleteSession(S.session.id);
    });

    $('#tabRec').addEventListener('click', function () {
      showView(S.mode === 'summary' && S.session ? 'sum' : 'rec');
    });
    $('#tabLog').addEventListener('click', function () { showView('log'); });
    $('#logGoRec').addEventListener('click', function () { showView('rec'); });

    $('#logList').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-act]');
      if (!btn) return;
      var item = e.target.closest('.logitem');
      var id = item && item.getAttribute('data-id');
      if (!id) return;
      var act = btn.getAttribute('data-act');
      if (act === 'open') openSession(id);
      else if (act === 'pdf') {
        var s = loadSessions().filter(function (x) { return x.id === id; })[0];
        if (s) { if (!s.analysis) s.analysis = Organizer.analyze(s.segments, s.title); printSession(s); }
      } else if (act === 'del') deleteSession(id);
    });

    $('#pasteBtn').addEventListener('click', pasteOpen);
    $('#pasteCancel').addEventListener('click', function () { $('#pasteModal').hidden = true; });
    $('#pasteGo').addEventListener('click', pasteGo);
    $('#pasteModal').addEventListener('click', function (e) {
      if (e.target === this) this.hidden = true;
    });

    $('#howBtn').addEventListener('click', function () { $('#howModal').hidden = false; });
    $('#howClose').addEventListener('click', function () { $('#howModal').hidden = true; });
    $('#howModal').addEventListener('click', function (e) {
      if (e.target === this) this.hidden = true;
    });

    $('#draftOpen').addEventListener('click', function () {
      var d = null;
      try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) {}
      if (!d || !d.segs || !d.segs.length) return;
      var analysis = Organizer.analyze(d.segs, d.title || '');
      var session = {
        id: 's' + Date.now().toString(36),
        title: d.title || analysis.title,
        createdAt: new Date(d.savedAt || Date.now()).toISOString(),
        duration: d.segs.length ? d.segs[d.segs.length - 1].t : 0,
        source: 'mic',
        segments: d.segs,
        analysis: analysis
      };
      saveSession(session);
      clearDraft();
      S.mode = 'idle';
      showSummary(session);
    });
    $('#recentList').addEventListener('click', function (e) {
      var row = e.target.closest('.recent-row');
      if (row) openSession(row.getAttribute('data-id'));
    });
    $('#recentAll').addEventListener('click', function () { showView('log'); });

    $('#draftDrop').addEventListener('click', function () {
      clearDraft();
      setBanner('good', 'مسحت المحاضرة اللي ما كملتش.');
    });

    window.addEventListener('online', updateBadge);
    window.addEventListener('offline', updateBadge);

    window.addEventListener('beforeunload', function (e) {
      if (S.mode === 'live' || S.mode === 'paused') {
        saveDraft();
        e.preventDefault();
        e.returnValue = '';
      }
    });

    checkDraft();
    renderLog();
    renderRecent();
    updateBadge();
    showView('rec');

    // للتجربة من الكونسول أو أي اختبار
    window.Lecture = {
      state: S,
      analyze: Organizer.analyze,
      map: buildMap,
      print: function () { if (S.session) printSession(S.session); }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
