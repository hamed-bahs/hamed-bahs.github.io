/* ============================================================
   طبقة الـAPI بتاعة "المنصة".
   كل حاجة هنا بتحاكي سيرفر حقيقي: تسجيل دخول، جلب الكورسات،
   جلب الفصل، وتسليم الإجابة.

   ملاحظتين مهمين:
   1) الجلسات (التوكن) عايشة في الذاكرة بس. مفيش باسورد بيتكتب
      في localStorage ولا في أي مكان تاني.
   2) التقدم والماسات بيتخزنوا محليًا عشان الديمو يفضل شغال.
   ============================================================ */
(function () {
  const DATA = window.QUREO_DATA;
  const STORE_KEY = 'qureo-lab-state-v1';
  const LATENCY = 80;

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* التوكنات في الذاكرة فقط — مش بتتخزن ومش بتتكتب في أي لوج */
  const sessions = Object.create(null);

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
    } catch (e) {
      return blank();
    }
  }

  let state = read();

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function requireSession(token) {
    const s = sessions[token];
    if (!s) throw new Error('الجلسة انتهت، سجّل الدخول تاني');
    return s;
  }

  function findCourse(id) {
    const c = DATA.courses.find((x) => x.id === id);
    if (!c) throw new Error('الكورس مش موجود');
    return c;
  }

  function findChapter(courseId, chapterId) {
    const ch = findCourse(courseId).chapters.find((x) => x.id === chapterId);
    if (!ch) throw new Error('الفصل مش موجود');
    return ch;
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
    throw new Error('السؤال مش موجود');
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
    /* تسجيل الدخول: بيرجّع توكن + بيانات الطالب */
    async login(code, password) {
      await wait(LATENCY);
      const cleanCode = String(code || '').trim();
      const cleanPass = String(password || '');
      if (!cleanCode || !cleanPass) throw new Error('اكتب كود الطالب وكلمة السر');
      const account = DATA.accounts.find((a) => a.code === cleanCode);
      if (!account || account.password !== cleanPass) {
        throw new Error('كود الطالب أو كلمة السر غلط');
      }
      const token = 'tk_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      sessions[token] = { code: account.code, name: account.name };
      return { token: token, student: { code: account.code, name: account.name } };
    },

    /* كل الكورسات مع ملخص التقدم */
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
            done: solved === ch.questions.length
          };
        });
        const total = chapters.reduce((n, ch) => n + ch.total, 0);
        const solved = chapters.reduce((n, ch) => n + ch.solved, 0);
        return {
          id: c.id, title: c.title, subtitle: c.subtitle,
          badge: c.badge, color: c.color, chapters: chapters,
          total: total, solved: solved
        };
      });
    },

    /* فصل واحد بأسئلته.
       خد بالك: كل سؤال بيرجع معاه حقل answer.
       ده لأن المنصة بتصحح في المتصفح، فبتبعت الإجابة الصح مع السؤال.
       وده بالظبط اللي البوت بيستغله. */
    async chapter(token, courseId, chapterId) {
      await wait(LATENCY);
      requireSession(token);
      const ch = findChapter(courseId, chapterId);
      return {
        id: ch.id,
        title: ch.title,
        courseId: courseId,
        questions: ch.questions.map((q) => Object.assign({}, q, {
          status: state.progress[q.id]
        }))
      };
    },

    /* تسليم إجابة */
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

      return {
        correct: ok,
        awarded: awarded,
        gems: state.gems,
        expected: ok ? null : q.answer
      };
    },

    /* إحصائيات سريعة */
    stats(token) {
      requireSession(token);
      let solved = 0;
      Object.keys(state.progress).forEach((k) => {
        if (state.progress[k] === true) solved += 1;
      });
      return { gems: state.gems, solved: solved, total: totalQuestions() };
    },

    /* تصفير التقدم (زر في صفحة الإعدادات) */
    reset() {
      state = blank();
      persist();
    }
  };

  window.QureoAPI = api;
})();
