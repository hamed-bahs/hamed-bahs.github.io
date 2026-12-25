/* ============================================================
   السولفر: بيدخل بحساب الطالب، بيجيب الكورسات، بيلف على الفصول،
   وبيبعت إجابة كل سؤال — كله على الـAPI المحلي جوه الصفحة.
   ============================================================ */
(function () {
  const api = window.QureoAPI;
  const $ = function (s) { return document.querySelector(s); };

  const el = {
    form: $('#solveForm'),
    code: $('#code'),
    password: $('#password'),
    scope: $('#scope'),
    btn: $('#solveBtn'),
    error: $('#formError'),
    result: $('#result'),
    status: $('#status'),
    bar: $('#bar'),
    count: $('#count'),
    gems: $('#gems'),
    level: $('#level'),
    console: $('#console'),
    done: $('#doneCard')
  };

  const SPEED = 110;
  let session = null;
  let creds = null;
  let running = false;
  let total = 0;
  let solved = 0;
  let gems = 0;

  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function log(text, kind) {
    const row = document.createElement('div');
    row.className = 'log' + (kind ? ' ' + kind : '');
    row.textContent = text;
    el.console.appendChild(row);
    el.console.scrollTop = el.console.scrollHeight;
  }

  function setStatus(t) { el.status.textContent = t; }
  function setBar(p) { el.bar.style.width = Math.max(0, Math.min(100, p)) + '%'; }
  function levelOf(g) { return Math.floor(g / 30) + 1; }

  function paint() {
    el.count.textContent = solved + ' من ' + total;
    el.gems.textContent = String(gems);
    el.level.textContent = 'المستوى ' + levelOf(gems);
    setBar(total ? (solved / total) * 100 : 0);
  }

  function showError(msg) { el.error.textContent = msg; el.error.hidden = false; }
  function clearError() { el.error.hidden = true; }

  /* كل نداء للـAPI بيمر من هنا، فلو الجلسة انتهت بيجدّدها مرة ويكمّل */
  async function call(name) {
    const args = Array.prototype.slice.call(arguments, 1);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await api[name].apply(api, [session.token].concat(args));
      } catch (e) {
        if (e.code === 'EXPIRED' && attempt === 0) {
          log('الجلسة انتهت — بعمل دخول تاني…', 'warn');
          setStatus('الجلسة انتهت — بجدد الدخول');
          session = await api.login(creds.code, creds.password);
          log('اتجددت الجلسة', 'ok');
          continue;
        }
        throw e;
      }
    }
  }

  function finish(blocked) {
    el.done.hidden = false;
    if (blocked) {
      el.done.className = 'card done warn';
      el.done.innerHTML = '<b>' + (solved ? 'خلصت اللي متاح' : 'مقدرتش أكمّل') + '</b>' +
        '<p>' + (solved ? solved + ' سؤال، ' + gems + ' ماسة. ' : '') + esc(blocked) + '</p>';
      setStatus(solved ? 'خلص المتاح' : 'مقفول');
      return;
    }
    el.done.className = 'card done ok';
    el.done.innerHTML = '<b>خلصت الحل ✓</b>' +
      '<p>' + solved + ' سؤال، ' + gems + ' ماسة، المستوى ' + levelOf(gems) + '</p>' +
      '<a class="link" href="../qureo-lab/">افتح المنصة وشوف التقدم</a>';
    setStatus('خلص ✓');
  }

  async function run(event) {
    event.preventDefault();
    if (running) return;

    const code = el.code.value.trim();
    const password = el.password.value;
    clearError();

    if (!code || !password) {
      showError('اكتب كود الطالب وكلمة السر');
      return;
    }

    running = true;
    creds = { code: code, password: password };
    el.btn.disabled = true;
    el.btn.textContent = 'بيحل…';
    el.console.innerHTML = '';
    el.done.hidden = true;
    el.result.hidden = false;
    total = 0; solved = 0; gems = 0;
    paint();
    setStatus('بيدخل…');

    try {
      log('تسجيل دخول: ' + code);
      session = await api.login(code, password);
      log('دخلت باسم ' + session.student.name, 'ok');

      setStatus('بيجيب الكورسات');
      let courses = await call('courses');

      const scope = el.scope.value;
      if (scope !== 'all') {
        courses = courses.filter(function (c) { return c.id === scope; });
      }

      total = courses.reduce(function (n, c) { return n + c.total; }, 0);
      solved = courses.reduce(function (n, c) { return n + c.solved; }, 0);
      gems = api.stats(session.token).gems;
      paint();

      let blocked = null;

      for (let ci = 0; ci < courses.length; ci++) {
        const summary = courses[ci];

        /* بنجيب الكورسات تاني عشان حالة القفل تتحدّث بعد كل كورس */
        const all = await call('courses');
        const fresh = all.filter(function (c) { return c.id === summary.id; })[0];

        if (fresh.locked) {
          blocked = fresh.lockReason || 'الكورس مقفول';
          log('كورس «' + fresh.title + '» مقفول — ' + blocked, 'bad');
          continue;
        }

        log('— ' + fresh.title + ' —', 'sep');

        for (let hi = 0; hi < fresh.chapters.length; hi++) {
          const chSummary = fresh.chapters[hi];
          let ch;

          try {
            ch = await call('chapter', fresh.id, chSummary.id);
          } catch (ex) {
            if (ex.code === 'LOCKED') {
              blocked = ex.message;
              log('فصل «' + chSummary.title + '» مقفول — ' + ex.message, 'bad');
              break;
            }
            throw ex;
          }

          log('فصل: ' + ch.title + ' — ' + ch.questions.length + ' أسئلة');

          for (let qi = 0; qi < ch.questions.length; qi++) {
            const q = ch.questions[qi];

            /* الإجابة موجودة في السؤال نفسه اللي الـAPI رجّعه */
            const res = await call('submit', q.id, q.answer);

            if (res.awarded > 0) solved += 1;
            gems = res.gems;
            paint();
            setStatus(fresh.title + ' › ' + ch.title + ' › سؤال ' + (qi + 1));
            log('  سؤال ' + (qi + 1) + ' → ' +
              (res.correct ? 'صح +' + res.awarded : 'غلط'),
              res.correct ? 'ok' : 'bad');

            await sleep(SPEED);
          }
        }
      }

      finish(blocked);
    } catch (e) {
      if (e.code === 'AUTH') {
        showError(e.message);
        el.result.hidden = true;
      }
      setStatus('وقفت: ' + e.message);
      log('خطأ: ' + e.message, 'bad');
    } finally {
      running = false;
      el.btn.disabled = false;
      el.btn.textContent = 'حلّ الكورس';
    }
  }

  el.form.addEventListener('submit', run);
})();
