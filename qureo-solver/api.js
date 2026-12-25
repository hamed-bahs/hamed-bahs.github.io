/* ============================================================
   طبقة الـAPI بتاعة المنصة التجريبية — نسخة السولفر.

   نفس واجهة qureo-lab بالظبط:
     login(code, password) -> { token, student }
     courses(token)        -> كورسات + فصول + تقدم
     chapter(token, cid, chid) -> أسئلة الفصل
     submit(token, qid, answer) -> { correct, awarded, gems }

   وزيادة عليها حاجتين بتخلّي معالجة الأخطاء حقيقية:
   1) الفصول بتفتح بالترتيب، وكورس بايثون مقفول لحد ما جافا سكريبت تخلص.
   2) التوكن بينتهي بعد عدد نداءات، فالسولفر لازم يعمل دخول تاني.

   مفيش أي نداء خارجي. كله جوه الصفحة.
   ============================================================ */
(function () {
  const DATA = window.QUREO_DATA;

  /* نفس مفتاح التخزين بتاع المنصة: التقدم اللي بتحله هنا بيبان هناك */
  const STORE_KEY = 'qureo-lab-state-v1';

  const LATENCY = 70;
  const MAX_CALLS = 28; // بعد ٢٨ نداء التوكن بيبطل

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function fail(code, message) {
    const e = new Error(message);
    e.code = code;
    return e;
  }

  const sessions = Object.create(null); // في الذاكرة بس

  function blank() {
    const progress = {};
    DATA.courses.forEach((c) =>
      c.chapters.forEach((ch) =>
        ch.questions.forEach((q) => { progress[q.id] = null; })
      )
    );
    return { progress: progress, gems: 0, attempts: 0 };
  }

  function read() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blank();
      const parsed = JSON.parse(raw);
      const fresh = blank();
      fresh.gems = Number(parsed.gems) || 0;
      fresh.attempts = Number(parsed.attempts) || 0;
      if (parsed.progress) {
        Object.keys(fresh.progress).forEach((k) => {
          if (parsed.progress[k] === true || parsed.progress[k] === false) {
            fresh.progress[k] = parsed.progress[k];
          }
        });
      }
      return fresh;
    } catch (e) { return blank(); }
  }

  let state = read();

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function requireSession(token) {
    const s = sessions[token];
    if (!s) throw fail('EXPIRED', 'الجلسة انتهت');
    if (s.calls >= MAX_CALLS) {
      delete sessions[token];
      throw fail('EXPIRED', 'الجلسة انتهت');
    }
    s.calls += 1;
    return s;
  }

  function chapterDone(ch) {
    return ch.questions.every((q) => state.progress[q.id] === true);
  }

  function courseLockReason(courseId) {
    const idx = DATA.courses.findIndex((c) => c.id === courseId);
    for (let i = 0; i < idx; i++) {
      const prev = DATA.courses[i];
      if (!prev.chapters.every(chapterDone)) {
        return 'لازم تخلّص كورس «' + prev.title + '» الأول';
      }
    }
    return null;
  }

  function chapterLockReason(courseId, chapterId) {
    const c = DATA.courses.find((x) => x.id === courseId);
    if (!c) return 'الكورس مش موجود';
    const idx = c.chapters.findIndex((ch) => ch.id === chapterId);
    if (idx < 0) return 'الفصل مش موجود';
    for (let i = 0; i < idx; i++) {
      if (!chapterDone(c.chapters[i])) {
        return 'لازم تخلّص فصل «' + c.chapters[i].title + '» الأول';
      }
    }
    return null;
  }

  function findQuestion(qid) {
    for (let i = 0; i < DATA.courses.length; i++) {
      const chs = DATA.courses[i].chapters;
      for (let j = 0; j < chs.length; j++) {
        const qs = chs[j].questions;
        for (let k = 0; k < qs.length; k++) {
          if (qs[k].id === qid) return qs[k];
        }
      }
    }
    throw fail('NOTFOUND', 'السؤال مش موجود');
  }

  function normalize(v) {
    return String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function isCorrect(q, value) {
    if (q.type === 'mcq') return Number(value) === Number(q.answer);
    return normalize(value) === normalize(q.answer);
  }

  function totalQuestions() {
    let n = 0;
    DATA.courses.forEach((c) => c.chapters.forEach((ch) => { n += ch.questions.length; }));
    return n;
  }

  const api = {
    async login(code, password) {
      await wait(LATENCY);
      const c = String(code || '').trim();
      const p = String(password || '');
      if (!c || !p) throw fail('AUTH', 'اكتب كود الطالب وكلمة السر');
      const account = DATA.accounts.find((a) => a.code === c);
      if (!account || account.password !== p) {
        throw fail('AUTH', 'كود الطالب أو كلمة السر غلط');
      }
      const token = 'tk_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessions[token] = { code: account.code, name: account.name, calls: 0 };
      return { token: token, student: { code: account.code, name: account.name } };
    },

    async courses(token) {
      await wait(LATENCY);
      requireSession(token);
      return DATA.courses.map((c) => {
        const chapters = c.chapters.map((ch) => {
          const solved = ch.questions.filter((q) => state.progress[q.id] === true).length;
          return {
            id: ch.id,
            title: ch.title,
            total: ch.questions.length,
            solved: solved,
            done: solved === ch.questions.length,
            locked: !!chapterLockReason(c.id, ch.id),
            lockReason: chapterLockReason(c.id, ch.id)
          };
        });
        const total = chapters.reduce((n, ch) => n + ch.total, 0);
        const solved = chapters.reduce((n, ch) => n + ch.solved, 0);
        return {
          id: c.id, title: c.title, subtitle: c.subtitle,
          badge: c.badge, color: c.color, chapters: chapters,
          total: total, solved: solved,
          locked: !!courseLockReason(c.id),
          lockReason: courseLockReason(c.id)
        };
      });
    },

    async chapter(token, courseId, chapterId) {
      await wait(LATENCY);
      requireSession(token);
      const courseReason = courseLockReason(courseId);
      if (courseReason) throw fail('LOCKED', courseReason);
      const reason = chapterLockReason(courseId, chapterId);
      if (reason) throw fail('LOCKED', reason);

      const c = DATA.courses.find((x) => x.id === courseId);
      const ch = c.chapters.find((x) => x.id === chapterId);
      return {
        id: ch.id,
        title: ch.title,
        courseId: courseId,
        questions: ch.questions.map((q) => Object.assign({}, q, {
          status: state.progress[q.id]
        }))
      };
    },

    async submit(token, questionId, value) {
      await wait(LATENCY);
      requireSession(token);
      const q = findQuestion(questionId);
      const ok = isCorrect(q, value);
      const gems = q.gems || 3;
      let awarded = 0;

      if (state.progress[questionId] !== true) {
        state.progress[questionId] = ok;
        if (ok) { awarded = gems; state.gems += gems; }
      }
      state.attempts += 1;
      persist();

      return { correct: ok, awarded: awarded, gems: state.gems, expected: ok ? null : q.answer };
    },

    stats(token) {
      const s = sessions[token];
      if (!s) throw fail('EXPIRED', 'الجلسة انتهت');
      let solved = 0;
      Object.keys(state.progress).forEach((k) => {
        if (state.progress[k] === true) solved += 1;
      });
      return { gems: state.gems, solved: solved, total: totalQuestions() };
    },

    reset() {
      state = blank();
      persist();
    }
  };

  window.QureoAPI = api;
})();
