/* ============================================================
   ai.js — التواصل مع worker المحاضرة
   الـworker هو اللي بيمسك مفتاح Gemini (secret على Cloudflare).
   لو الـworker وقع أو الكوتا خلصت، بنرجع للنسخة المحلية.
   ============================================================ */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://lecture-board.saraelsheikh935.workers.dev/';
  var TIMEOUT = 22000;

  var state = { online: null, model: '', error: '', calls: 0, fails: 0 };

  function post(body, timeout) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeout || TIMEOUT) : 0;

    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer);
      return r.json().then(function (j) {
        if (!r.ok || !j || j.ok !== true) {
          var err = new Error((j && (j.error || j.detail)) || ('http_' + r.status));
          err.payload = j;
          throw err;
        }
        return j;
      });
    }).catch(function (e) {
      clearTimeout(timer);
      throw e;
    });
  }

  /* رسم تقريبي لما الذكاء الاصطناعي يكون واقف:
     بنصطاد كلمات زي «مثلث/دائرة/محاور» ونرسم الشكل المناسب. */
  var HINTS = [
    { re: /مثلث/, shape: { type: 'triangle', params: { labels: ['أ', 'ب', 'ج'] }, caption: 'مثلث (رسم تقريبي)' } },
    { re: /دائر/, shape: { type: 'circle', params: { label: 'دائرة' }, caption: 'دائرة (رسم تقريبي)' } },
    { re: /(محور|احداثي|إحداثي|تمثيل بياني)/, shape: { type: 'axes', params: { xLabel: 'س', yLabel: 'ص', points: [[0, 0], [1, 2], [2, 4]] }, caption: 'محاور إحداثيات (رسم تقريبي)' } },
    { re: /(موج|تردد|اهتزاز|إهتزاز)/, shape: { type: 'wave', params: { amp: 1, cycles: 2 }, caption: 'موجة (رسم تقريبي)' } },
    { re: /(كسر|بسط|مقام)/, shape: { type: 'fraction', params: { num: '1', den: '2' }, caption: 'كسر (رسم تقريبي)' } },
    { re: /(متجه|اتجاه القوة)/, shape: { type: 'vector', params: { x: 3, y: 2 }, caption: 'متجه (رسم تقريبي)' } },
    { re: /(زاوية|شعاع)/, shape: { type: 'ray', params: { angleDeg: 45 }, caption: 'شعاع وزاوية (رسم تقريبي)' } },
    { re: /(جدول|مقارنة بين)/, shape: { type: 'table', params: { headers: ['البند', 'القيمة'], rows: [['—', '—']] }, caption: 'جدول (رسم تقريبي)' } },
    { re: /(معادل|قانون|نظرية)/, shape: { type: 'equation', params: { text: 'قانون الدرس' }, caption: 'معادلة (رسم تقريبي)' } },
    { re: /(مساحة|مستطيل)/, shape: { type: 'rectangle', params: { w: 3, h: 2 }, caption: 'مستطيل (رسم تقريبي)' } }
  ];

  function localBoard(text) {
    var t = String(text || '');
    var out = [];
    for (var i = 0; i < HINTS.length && out.length < 2; i++) {
      if (HINTS[i].re.test(t)) out.push(HINTS[i].shape);
    }
    if (out.length) return out;
    var words = (t.match(/[\u0621-\u064A]{4,}/g) || []).slice(0, 6);
    return [{
      type: 'text',
      params: { text: words.join(' · ') || 'المحاضرة' },
      caption: 'أهم الكلمات (رسم تقريبي)'
    }];
  }

  function analyze(text, opts) {
    opts = opts || {};
    var mode = opts.mode === 'final' ? 'final' : 'live';
    state.calls++;
    return post({ text: text, mode: mode }).then(function (j) {
      state.online = true;
      state.model = j.model || state.model;
      state.error = '';
      return { ok: true, source: 'ai', data: j.data, model: j.model };
    }).catch(function (e) {
      state.fails++;
      state.error = String((e && (e.message || e.name)) || 'error');
      if (state.fails >= 2) state.online = false;
      return { ok: false, source: 'local', error: state.error };
    });
  }

  /* ---------- النسخة المحلية (بدون موديل) ---------- */

  function local(text, title, segments) {
    var segs = segments && segments.length ? segments : [{ t: 0, text: String(text || '') }];
    var a = global.Organizer ? global.Organizer.analyze(segs, title || '') : { title: 'محاضرة', summary: [], sections: [] };

    var board = localBoard(text);

    return {
      ok: true,
      source: 'local',
      data: {
        title: a.title,
        summary: a.summary || [],
        sections: (a.sections || []).map(function (s) {
          return { heading: s.heading, points: (s.points || []).map(function (p) { return p.text; }) };
        }),
        board: board
      }
    };
  }

  global.AI = {
    analyze: analyze,
    local: local,
    state: state,
    endpoint: ENDPOINT
  };
})(typeof window !== 'undefined' ? window : globalThis);
