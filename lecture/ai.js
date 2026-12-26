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

    var board = [];
    if (a.keywords && a.keywords.length) {
      board.push({
        type: 'text',
        params: { text: a.keywords.slice(0, 5).map(function (k) { return k.w; }).join(' · ') },
        caption: 'أهم الكلمات في المحاضرة'
      });
    }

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
