/* ============================================================
   واجهة الموقع: تسجيل الدخول، الكورسات، الفصول، والأسئلة.
   ============================================================ */
(function () {
  const api = window.QureoAPI;
  const $ = (sel, root) => (root || document).querySelector(sel);

  const screen = $('#screen');
  const topbar = $('#topbar');
  const backBtn = $('#backBtn');
  const topbarTitle = $('#topbarTitle');
  const topbarGems = $('#topbarGems');

  const ICON = {
    gem: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 2.6 9.4 12 22l9.4-12.6z" fill="currentColor"/></svg>',
    check: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor" opacity=".16"/><path d="M7.4 12.4l3.1 3.1 6.2-6.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.95 5.98 6.6.96-4.78 4.66 1.13 6.58L12 17.47l-5.9 3.11 1.13-6.58L2.45 9.34l6.6-.96z" fill="currentColor"/></svg>'
  };

  const app = {
    session: null,
    courses: [],
    active: null,
    selected: null,
    creds: { code: '2025001', password: 'qureo123' }
  };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function level(gems) { return Math.floor(gems / 30) + 1; }

  function showTopbar(title, opts) {
    opts = opts || {};
    topbar.hidden = false;
    topbarTitle.textContent = title;
    backBtn.hidden = !opts.back;
    backBtn.textContent = '→';
    backBtn.onclick = opts.back || null;
    if (typeof opts.gems === 'number') topbarGems.textContent = opts.gems;
  }

  /* ---------------- تسجيل الدخول ---------------- */
  function renderLogin() {
    topbar.hidden = true;
    screen.innerHTML = [
      '<section class="login">',
      '  <div class="brand">',
      '    <div class="brand-mark">Q</div>',
      '    <h1>كيريو لاب</h1>',
      '    <p>تمارين البرمجة — نسخة تجريبية</p>',
      '  </div>',
      '  <form class="card login-card" id="loginForm" novalidate>',
      '    <label for="code">كود الطالب</label>',
      '    <input id="code" name="code" inputmode="numeric" autocomplete="username" placeholder="2025001" value="' + esc(app.creds.code) + '">',
      '    <label for="password">كلمة السر</label>',
      '    <input id="password" name="password" type="password" autocomplete="current-password" placeholder="••••••••" value="' + esc(app.creds.password) + '">',
      '    <div class="form-error" id="formError" hidden></div>',
      '    <button class="btn primary" type="submit" id="loginBtn">دخول</button>',
      '    <p class="hint">حساب تجريبي: <b>2025001</b> — كلمة السر <b>qureo123</b></p>',
      '  </form>',
      '</section>'
    ].join('');

    $('#loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      const code = $('#code').value.trim();
      const password = $('#password').value;
      const err = $('#formError');
      const btn = $('#loginBtn');
      err.hidden = true;
      if (!code || !password) {
        err.textContent = 'اكتب كود الطالب وكلمة السر';
        err.hidden = false;
        return;
      }
      btn.disabled = true;
      btn.textContent = 'بيدخل…';
      try {
        const res = await api.login(code, password);
        app.session = res;
        app.creds = { code: code, password: '' };
        await renderDashboard();
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        btn.disabled = false;
        btn.textContent = 'دخول';
      }
    });
  }

  /* ---------------- الداشبورد ---------------- */
  async function renderDashboard() {
    app.courses = await api.courses(app.session.token);
    const st = api.stats(app.session.token);
    showTopbar('كيريو لاب', { gems: st.gems });

    const cards = app.courses.map(function (c) {
      const pct = c.total ? Math.round((c.solved / c.total) * 100) : 0;
      return [
        '<button class="course" data-course="' + c.id + '" style="--accent:' + c.color + '">',
        '  <span class="course-emoji">' + esc(c.badge) + '</span>',
        '  <span class="course-body">',
        '    <b>' + esc(c.title) + '</b>',
        '    <small>' + c.solved + ' من ' + c.total + ' سؤال</small>',
        '    <span class="bar"><i style="width:' + pct + '%"></i></span>',
        '  </span>',
        '  <span class="course-pct">' + pct + '%</span>',
        '</button>'
      ].join('');
    }).join('');

    screen.innerHTML = [
      '<section class="dash">',
      '  <div class="hello">',
      '    <div><small>أهلًا بيك</small><h2>' + esc(app.session.student.name) + '</h2></div>',
      '    <div class="avatar">' + esc(app.session.student.name.slice(0, 1)) + '</div>',
      '  </div>',
      '  <div class="stats">',
      '    <div class="stat"><span class="s-ico gem">' + ICON.gem + '</span><b>' + st.gems + '</b><small>ماسة</small></div>',
      '    <div class="stat"><span class="s-ico ok">' + ICON.check + '</span><b>' + st.solved + '/' + st.total + '</b><small>سؤال</small></div>',
      '    <div class="stat"><span class="s-ico star">' + ICON.star + '</span><b>' + level(st.gems) + '</b><small>المستوى</small></div>',
      '  </div>',
      '  <div class="row-head"><h3>كورساتك</h3><button class="link" id="openCode">الكود</button></div>',
      '  <div class="courses">' + cards + '</div>',
      '</section>'
    ].join('');

    Array.prototype.forEach.call(screen.querySelectorAll('[data-course]'), function (el) {
      el.onclick = function () { renderCourse(el.getAttribute('data-course')); };
    });
    $('#openCode').onclick = renderCode;
    window.scrollTo(0, 0);
  }

  /* ---------------- صفحة الكورس ---------------- */
  async function renderCourse(courseId) {
    app.courses = await api.courses(app.session.token);
    const st = api.stats(app.session.token);
    const c = app.courses.filter(function (x) { return x.id === courseId; })[0];
    if (!c) return renderDashboard();

    showTopbar(c.title, { back: renderDashboard, gems: st.gems });
    const pct = c.total ? Math.round((c.solved / c.total) * 100) : 0;

    const chapters = c.chapters.map(function (ch, i) {
      return [
        '<button class="chapter' + (ch.done ? ' done' : '') + '" data-chapter="' + ch.id + '">',
        '  <span class="chapter-num">' + (ch.done ? '✓' : (i + 1)) + '</span>',
        '  <span class="chapter-body"><b>' + esc(ch.title) + '</b><small>' + ch.solved + ' من ' + ch.total + '</small></span>',
        '  <span class="chev">‹</span>',
        '</button>'
      ].join('');
    }).join('');

    screen.innerHTML = [
      '<section class="course-view">',
      '  <div class="course-hero" style="--accent:' + c.color + '">',
      '    <span class="hero-emoji">' + esc(c.badge) + '</span>',
      '    <div><h2>' + esc(c.title) + '</h2><small>' + esc(c.subtitle) + '</small></div>',
      '    <div class="hero-pct">' + pct + '%</div>',
      '  </div>',
      '  <div class="chapters">' + chapters + '</div>',
      '</section>'
    ].join('');

    Array.prototype.forEach.call(screen.querySelectorAll('[data-chapter]'), function (el) {
      el.onclick = function () { openChapter(courseId, el.getAttribute('data-chapter')); };
    });
    window.scrollTo(0, 0);
  }

  /* ---------------- الأسئلة ---------------- */
  async function openChapter(courseId, chapterId, index) {
    const ch = await api.chapter(app.session.token, courseId, chapterId);
    app.active = { ch: ch, courseId: courseId, index: index || 0 };
    app.selected = null;
    drawQuestion();
  }

  function drawQuestion() {
    const ch = app.active.ch;
    const courseId = app.active.courseId;
    const index = app.active.index;
    const q = ch.questions[index];
    const st = api.stats(app.session.token);

    showTopbar(ch.title, {
      back: function () { renderCourse(courseId); },
      gems: st.gems
    });

    const dots = ch.questions.map(function (x, i) {
      let cls = '';
      if (x.status === true) cls += 'on ';
      else if (x.status === false) cls += 'bad ';
      if (i === index) cls += 'now';
      return '<i class="' + cls + '"></i>';
    }).join('');

    const typeLabel = q.type === 'mcq' ? 'اختيار من متعدد'
      : q.type === 'fill' ? 'أكمل الكود' : 'إيه الناتج؟';

    let answerArea;
    if (q.type === 'mcq') {
      answerArea = '<div class="options">' + q.options.map(function (opt, i) {
        return '<button class="option" data-opt="' + i + '"><span class="key">' +
          ['أ', 'ب', 'ج', 'د'][i] + '</span><span>' + esc(opt) + '</span></button>';
      }).join('') + '</div>';
    } else {
      answerArea = '<input class="answer-input" id="answerInput" placeholder="اكتب إجابتك هنا" autocomplete="off" spellcheck="false">';
    }

    screen.innerHTML = [
      '<section class="quiz">',
      '  <div class="dots">' + dots + '</div>',
      '  <div class="qcard">',
      '    <div class="qhead"><span class="qtype">' + typeLabel + '</span>',
      '      <span class="qcount">السؤال ' + (index + 1) + ' من ' + ch.questions.length + '</span></div>',
      '    <p class="qprompt">' + esc(q.prompt) + '</p>',
      q.code ? '    <pre class="code">' + esc(q.code) + '</pre>' : '',
      '    ' + answerArea,
      '    <div class="feedback" id="feedback" hidden></div>',
      '    <button class="btn primary" id="submitBtn">تحقّق</button>',
      '    <button class="btn primary" id="nextBtn" hidden>' +
        (index + 1 < ch.questions.length ? 'السؤال اللي بعده' : 'خلّصت الفصل') + '</button>',
      '  </div>',
      '</section>'
    ].join('');

    app.selected = null;

    if (q.type === 'mcq') {
      Array.prototype.forEach.call(screen.querySelectorAll('.option'), function (el) {
        el.onclick = function () {
          if ($('#feedback').hidden === false) return;
          Array.prototype.forEach.call(screen.querySelectorAll('.option'), function (x) {
            x.classList.remove('sel');
          });
          el.classList.add('sel');
          app.selected = Number(el.getAttribute('data-opt'));
        };
      });
    } else {
      const input = $('#answerInput');
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); handleSubmit(); }
      });
    }

    $('#submitBtn').onclick = handleSubmit;
    $('#nextBtn').onclick = function () {
      if (app.active.index + 1 < ch.questions.length) {
        app.active.index += 1;
        drawQuestion();
      } else {
        renderCourse(courseId);
      }
    };
    window.scrollTo(0, 0);
  }

  async function handleSubmit() {
    const ch = app.active.ch;
    const index = app.active.index;
    const q = ch.questions[index];
    const fb = $('#feedback');

    let value;
    if (q.type === 'mcq') {
      if (app.selected === null) {
        fb.hidden = false;
        fb.className = 'feedback bad';
        fb.textContent = 'اختار إجابة الأول';
        return;
      }
      value = app.selected;
    } else {
      value = $('#answerInput').value;
      if (!String(value).trim()) {
        fb.hidden = false;
        fb.className = 'feedback bad';
        fb.textContent = 'اكتب إجابتك الأول';
        return;
      }
    }

    const btn = $('#submitBtn');
    btn.disabled = true;
    btn.textContent = 'بيتحقق…';

    const res = await api.submit(app.session.token, q.id, value);
    if (res.correct) ch.questions[index].status = true;
    else if (ch.questions[index].status !== true) ch.questions[index].status = false;

    fb.hidden = false;
    if (res.correct) {
      fb.className = 'feedback ok';
      fb.innerHTML = 'صح ✓ <small>+' + (res.awarded || 0) + ' ماسة · رصيدك ' + res.gems + '</small>';
    } else {
      fb.className = 'feedback bad';
      const right = q.type === 'mcq' ? q.options[q.answer] : q.answer;
      fb.innerHTML = 'غلط × <small>الإجابة الصح: <b>' + esc(right) + '</b></small>';
    }

    topbarGems.textContent = res.gems;
    btn.hidden = true;
    $('#nextBtn').hidden = false;

    if (q.type === 'mcq') {
      Array.prototype.forEach.call(screen.querySelectorAll('.option'), function (el, i) {
        if (i === Number(q.answer)) el.classList.add('right');
        else if (i === Number(value) && !res.correct) el.classList.add('wrong');
      });
    } else {
      $('#answerInput').disabled = true;
    }
  }

  /* ---------------- صفحة الكود ---------------- */
  async function renderCode() {
    const st = api.stats(app.session.token);
    showTopbar('كود البوت', { back: renderDashboard, gems: st.gems });
    screen.innerHTML = '<section class="codepage"><p class="loading">بيحمّل الكود…</p></section>';

    let botSrc = '';
    let apiSrc = '';
    try {
      const results = await Promise.all([
        fetch('bot.js').then(function (r) { return r.text(); }),
        fetch('api.js').then(function (r) { return r.text(); })
      ]);
      botSrc = results[0];
      apiSrc = results[1];
    } catch (e) {
      botSrc = '// مقدرتش أحمل الملف';
      apiSrc = '';
    }

    screen.innerHTML = [
      '<section class="codepage">',
      '  <h2>البوت بيشتغل إزاي</h2>',
      '  <ol class="steps">',
      '    <li>بيدخل بحساب الطالب عن طريق <code>login()</code>.</li>',
      '    <li>بيجيب كل الكورسات بـ <code>courses()</code>.</li>',
      '    <li>لكل كورس بيجيب فصوله بـ <code>chapter()</code>.</li>',
      '    <li>لكل سؤال بيبعت الإجابة بـ <code>submit()</code>.</li>',
      '  </ol>',
      '  <div class="note">المنصة التجريبية دي بتبعت الإجابة الصح مع السؤال، لأنها بتصحح في المتصفح. ',
      '  البوت مش بيفهم جافا سكريبت ولا بايثون — هو بس بيقرا الإجابة اللي الـAPI رجّعها. ',
      '  أي منصة متبنية صح مش بتبعت الإجابة دي، والبوت بيفشل عليها. ده الفرق بين تمرين برمجة والتحايل.</div>',
      '  <h3>bot.js</h3>',
      '  <pre class="code big">' + esc(botSrc) + '</pre>',
      '  <h3>api.js</h3>',
      '  <pre class="code big">' + esc(apiSrc) + '</pre>',
      '</section>'
    ].join('');
    window.scrollTo(0, 0);
  }

  /* ---------------- جسر للبوت ---------------- */
  window.QureoLab = {
    adopt: function (session) {
      const wasLoggedOut = !app.session;
      app.session = session;
      if (wasLoggedOut) renderDashboard();
    },
    refresh: function () {
      if (app.session) renderDashboard();
      else renderLogin();
    }
  };

  renderLogin();
})();
