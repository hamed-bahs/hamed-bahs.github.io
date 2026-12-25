/* ============================================================
   بوت الحل.
   بيشتغل جوه الصفحة نفسها، على نفس الـAPI اللي المنصة بتستخدمه:
   تسجيل دخول → جلب الكورسات → جلب كل فصل → تسليم كل إجابة.

   مفيش سيرفر خارجي، مفيش حساب حد تاني، ومفيش أي بيانات بتتخزن.
   ============================================================ */
(function () {
  const api = window.QureoAPI;

  const el = {
    fab: document.getElementById('fabBot'),
    sheet: document.getElementById('botSheet'),
    start: document.getElementById('botStart'),
    stop: document.getElementById('botStop'),
    speed: document.getElementById('botSpeed'),
    line: document.getElementById('botLine'),
    bar: document.getElementById('botBar'),
    count: document.getElementById('botCount'),
    gems: document.getElementById('botGems'),
    log: document.getElementById('botLog')
  };

  let running = false;
  let cancelled = false;
  let lastGems = 0;

  function openSheet() { el.sheet.hidden = false; }
  function closeSheet() { el.sheet.hidden = true; }

  function log(text, kind) {
    const row = document.createElement('div');
    row.className = 'log-row' + (kind ? ' ' + kind : '');
    row.textContent = text;
    el.log.appendChild(row);
    el.log.scrollTop = el.log.scrollHeight;
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* لو المستخدم واقف على شاشة الدخول، ناخد اللي كتبه.
     لو لأ، نستخدم الحساب التجريبي. */
  function credentials() {
    const code = document.getElementById('code');
    const pass = document.getElementById('password');
    if (code && pass && code.value && pass.value) {
      return { code: code.value.trim(), password: pass.value };
    }
    return { code: '2025001', password: 'qureo123' };
  }

  function tick() {
    const on = el.speed.querySelector('.on');
    return Number(on ? on.getAttribute('data-speed') : 320);
  }

  async function run() {
    if (running) return;
    running = true;
    cancelled = false;
    el.start.hidden = true;
    el.stop.hidden = false;
    el.log.innerHTML = '';
    el.bar.style.width = '0%';

    const creds = credentials();

    try {
      /* 1) الدخول */
      el.line.textContent = 'بيدخل بحساب ' + creds.code + '…';
      log('تسجيل دخول: ' + creds.code);
      const session = await api.login(creds.code, creds.password);
      log('دخلت باسم ' + session.student.name, 'ok');
      if (window.QureoLab) window.QureoLab.adopt(session);

      /* 2) الكورسات */
      const courses = await api.courses(session.token);
      let total = 0;
      courses.forEach(function (c) { total += c.total; });

      const st = api.stats(session.token);
      let solved = st.solved;
      lastGems = st.gems;
      el.count.textContent = solved + ' / ' + total;
      el.gems.textContent = String(lastGems);
      el.bar.style.width = Math.round((solved / total) * 100) + '%';

      /* 3) لكل كورس → لكل فصل → لكل سؤال */
      for (let ci = 0; ci < courses.length; ci++) {
        if (cancelled) break;
        const course = courses[ci];
        log('— ' + course.title + ' —', 'sep');
        el.line.textContent = course.title;
        await sleep(tick());

        for (let hi = 0; hi < course.chapters.length; hi++) {
          if (cancelled) break;
          const summary = course.chapters[hi];
          const ch = await api.chapter(session.token, course.id, summary.id);
          log('فصل: ' + ch.title);

          for (let qi = 0; qi < ch.questions.length; qi++) {
            if (cancelled) break;
            const q = ch.questions[qi];

            /* ده السطر اللي بيعمل كل حاجة:
               الإجابة موجودة في السؤال نفسه اللي السيرفر رجّعه. */
            const res = await api.submit(session.token, q.id, q.answer);

            if (res.awarded > 0) solved += 1;
            lastGems = res.gems;
            el.count.textContent = solved + ' / ' + total;
            el.gems.textContent = String(lastGems);
            el.bar.style.width = Math.round((solved / total) * 100) + '%';
            el.line.textContent = course.title + ' › ' + ch.title + ' › سؤال ' + (qi + 1);

            log('  سؤال ' + (qi + 1) + ' → ' +
              (res.correct ? 'صح +' + res.awarded : 'غلط'),
              res.correct ? 'ok' : 'bad');

            await sleep(tick());
          }
        }
      }

      if (cancelled) {
        el.line.textContent = 'اتوقف';
        log('البوت اتوقف.', 'bad');
      } else {
        el.line.textContent = 'خلص الكورسات كلها ✓';
        el.bar.style.width = '100%';
        log('خلصت: ' + solved + ' سؤال، ' + lastGems + ' ماسة.', 'ok');
      }
    } catch (e) {
      el.line.textContent = 'وقفت: ' + e.message;
      log('خطأ: ' + e.message, 'bad');
    } finally {
      running = false;
      el.start.hidden = false;
      el.stop.hidden = true;
      if (window.QureoLab) window.QureoLab.refresh();
    }
  }

  Array.prototype.forEach.call(el.speed.querySelectorAll('button'), function (b) {
    b.onclick = function () {
      Array.prototype.forEach.call(el.speed.querySelectorAll('button'), function (x) {
        x.classList.remove('on');
      });
      b.classList.add('on');
    };
  });

  el.fab.onclick = openSheet;
  el.start.onclick = run;
  el.stop.onclick = function () { cancelled = true; };

  Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) {
    b.onclick = closeSheet;
  });
})();
