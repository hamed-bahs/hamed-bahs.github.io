/* ============================================================
   organizer.js — محرك التنظيم
   بياخد مقاطع الكلام (نص + وقت) ويطلّع:
   عنوان، خلاصة، محاور بنقاطها، وكلمات مفتاحية.

   كل الحساب هنا محلي وبسيط ومفهوم:
   - تكرار الكلمات وثنائياتها (bigrams) = الموضوعات اللي بتتكرر.
   - فواصل الكلام (سكتات) = نهاية محور غالبًا.
   - عبارات الانتقال («المهم»، «المثال»، «الخلاصة»…) = محور جديد.
   ============================================================ */
(function (global) {
  'use strict';

  /* كلمات وظيفية مش بتدّي معنى للمحور */
  var STOP = toSet(
    'من في علي على الي إلى عن ان أن إن لا ما هذا هذه ذلك تلك التي الذي الذين اللي هو هي هم هما انا أنا احنا إحنا انت أنت انتم كان كانت يكون تكون فيه فيها فيه بي بيه بيها ليه كده كدا بس لكن عشان علشان لان لأن يعني بقى بقي كمان تاني تانيين جدا جداً اوي أوي شوية حاجة حاجات ازاي إزاي ايه إيه ليه فين مين امتى إمتى قد كل بعض ثم او أو يا مع عند بين بعد قبل خلال حول نحو منذ غير حيث اذا إذا لو حتى كما أيضا ايضا هنقول نقول اقول أقول بتاع بتاعة بتوع دول دي ده دا طيب خلاص ماشي تمام صح اه أيوه نعم كدة واحنا وانت وانا لسه لسا برضه برضو يعنى يبقي يبقى كانو كانوا هيكون هتكون بتقول بقول بيقول هنعمل بنعمل نعمل اعمل اعملوا خلي خلوا شوف شوفوا اسمع اسمعوا حاضر تحت فوق قدام ورا جوه بره ولا وانتو انتو انتم احنا اللي هما دلوقتي دلوقت بكرة بكره امبارح النهارده النهاردة كدا كدە علي انا هوما فقط ايضا كذلك بينما عندما لذلك ولذلك هكذا حوالي تقريبا اكثر أكثر اقل أقل جميع معظم عدة مثل منها عليها اليها إليها بها له لها لهم نفس ذات ضمن داخل خارج احيانا أحيانا اساسا أساسا فعلا فعلاً بالفعل حاليا حالياً اصلا أصلاً خصوصا خصوصاً عامة عموما عموماً مثلا مثلاً يعني'
  );

  /* بدايات كلام بتقول إن في محور جديد بادي */
  var MARKERS = toSet(
    'اولا ثانيا ثالثا رابعا خامسا سادسا اخيرا نبدا نبتدي هنتكلم هنتعلم الدرس النقطه نقطه المهم المثال مثال الخلاصه خلاصه النتيجه نتيجه تعريف ملاحظه سؤال السؤال المشكله الحل التطبيق التمرين نرجع نكمل ندخل القاعده قاعده اخر آخر'
  );

  var OPENERS = toSet('و ف ثم بس لكن لان عشان علشان يعني كمان غير');

  /* ---------- أدوات نصية ---------- */

  function toSet(s) {
    var o = Object.create(null);
    String(s).split(/\s+/).forEach(function (w) { if (w) o[w] = 1; });
    return o;
  }

  function stripDiacritics(s) {
    return String(s)
      .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
      .replace(/\u200f|\u200e/g, '');
  }

  /* توحيد للحساب فقط — النص المعروض بيفضل زي ما هو */
  function norm(s) {
    return stripDiacritics(s)
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function words(s) {
    var t = norm(s);
    return t ? t.split(' ') : [];
  }

  function clean(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  function stem(w) { return w.replace(/^ال/, ''); }

  /* كلمات المحتوى مع شكلها الأصلي للعرض */
  function tokenize(text) {
    var raw = stripDiacritics(text).split(/[^\u0621-\u064Aa-zA-Z0-9]+/);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var w = raw[i];
      if (!w) continue;
      var k = norm(w);
      if (!k) continue;
      var st = stem(k);
      if (st.length < 3 || STOP[st] || STOP[k]) continue;
      // «وفيها»، «ومنها»… بتتشال زي «فيها»، «منها»
      if ((st.charAt(0) === 'و' || st.charAt(0) === 'ف') && STOP[st.slice(1)]) continue;
      out.push({ k: st, s: w });
    }
    return out;
  }

  /* قطع النص لمقاطع قصيرة لو المقطع طويل أوي */
  function chunk(text, maxWords) {
    var ws = clean(text).split(' ');
    if (ws.length <= maxWords) return [clean(text)];
    var out = [], cur = [];
    for (var i = 0; i < ws.length; i++) {
      cur.push(ws[i]);
      var w = norm(ws[i]);
      if (cur.length >= maxWords || (cur.length >= 7 && OPENERS[w] === 1)) {
        out.push(cur.join(' '));
        cur = [];
      }
    }
    if (cur.length) out.push(cur.join(' '));
    return out.filter(function (x) { return x.length > 1; });
  }

  /* المقاطع بتتحول لوحدات صغيرة، ومعاها السكتة اللي قبلها بالثواني */
  function toUnits(segments) {
    var units = [];
    var prevEnd = null;

    (segments || []).forEach(function (seg) {
      var text = clean(seg.text || '');
      if (!text) return;

      var parts = chunk(text, 18);
      var gap = 0;
      if (prevEnd != null && typeof seg.t === 'number') {
        gap = Math.max(0, seg.t - prevEnd);
      }

      parts.forEach(function (p, i) {
        units.push({
          id: units.length,
          text: p,
          t: typeof seg.t === 'number' ? seg.t : 0,
          gap: i === 0 ? gap : 0
        });
      });

      // نهاية المقطع التقديرية: زمن بدايته + مدة كلامه (~2.4 كلمة/ثانية)
      prevEnd = (typeof seg.t === 'number' ? seg.t : 0) + words(text).length / 2.4;
    });

    return units;
  }

  function startsWithMarker(text) {
    var ws = words(text);
    if (!ws.length) return false;
    return MARKERS[stem(ws[0])] === 1 || MARKERS[ws[0]] === 1;
  }

  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    var inter = 0;
    a.forEach(function (x) { if (b.has(x)) inter++; });
    return inter / (a.size + b.size - inter);
  }

  /* ---------- التقسيم لمحاور ---------- */

  function buildSections(units) {
    var sections = [];
    var cur = null;

    units.forEach(function (u) {
      var set = new Set(u.tok.map(function (t) { return t.k; }));
      var needNew = false;

      if (!cur) {
        needNew = true;
      } else {
        var len = cur.units.length;
        var prev = cur.units[len - 1];
        var prevSet = new Set(prev.tok.map(function (t) { return t.k; }));
        var simPrev = jaccard(set, prevSet);
        var inSection = 0;
        set.forEach(function (k) { if (cur.set.has(k)) inSection++; });
        var simSec = set.size ? inSection / set.size : 0;

        if (len >= 5) needNew = true;                                  // محور طويل
        else if (len >= 2 && u.gap >= 3.5) needNew = true;             // سكتة واضحة
        else if (len >= 3 && startsWithMarker(u.text)) needNew = true; // «المهم»، «المثال»…
        else if (len >= 3 && simPrev === 0 && simSec < 0.2) needNew = true; // كلام مالوش علاقة
      }

      if (needNew) {
        cur = { units: [], set: new Set(), t: u.t };
        sections.push(cur);
      }
      cur.units.push(u);
      set.forEach(function (k) { cur.set.add(k); });
    });

    return sections.filter(function (s) { return s.units.length > 0; });
  }

  /* ---------- العناوين ---------- */

  function bigramsOf(u) {
    var out = [];
    for (var i = 0; i < u.tok.length - 1; i++) {
      out.push(u.tok[i].k + ' ' + u.tok[i + 1].k);
    }
    return out;
  }

  function headingFor(section, freq, surf, used) {
    used = used || Object.create(null);
    var secBi = Object.create(null);
    var secUni = Object.create(null);
    var uniOrder = Object.create(null), n = 0;

    section.units.forEach(function (u) {
      bigramsOf(u).forEach(function (b) { secBi[b] = (secBi[b] || 0) + 1; });
      u.tok.forEach(function (t) {
        secUni[t.k] = (secUni[t.k] || 0) + 1;
        if (!(t.k in uniOrder)) uniOrder[t.k] = n++;
      });
    });

    var bestBi = null, bestBiScore = 0, fallbackBi = null, fallbackScore = 0;
    Object.keys(secBi).forEach(function (b) {
      var p = b.split(' ');
      var label = stripWaw(surf[p[0]] || p[0]) + ' ' + stripWaw(surf[p[1]] || p[1]);
      var score = secBi[b] * 3 + (freq[p[0]] || 0) + (freq[p[1]] || 0);
      var taken = used[label] || used[p[0]] || used[p[1]];
      if (!taken && score > bestBiScore) { bestBiScore = score; bestBi = b; }
      if (score > fallbackScore) { fallbackScore = score; fallbackBi = b; }
    });

    var longEnough = section.units.length >= 5;
    if (bestBi && (!longEnough || secBi[bestBi] >= 2)) {
      var parts = bestBi.split(' ');
      var head = stripWaw(surf[parts[0]] || parts[0]) + ' ' + stripWaw(surf[parts[1]] || parts[1]);
      used[head] = 1; used[parts[0]] = 1; used[parts[1]] = 1;
      return head;
    }

    var bestUni = null, bestUniScore = 0, fallbackUni = null, fallbackUniScore = 0;
    Object.keys(secUni).forEach(function (k) {
      var label = surf[k] || k;
      var score = secUni[k] * 2 + (freq[k] || 0);
      if (!used[label] && !used[k] && (score > bestUniScore ||
          (score === bestUniScore && bestUni && uniOrder[k] < uniOrder[bestUni]))) {
        bestUniScore = score; bestUni = k;
      }
      if (score > fallbackUniScore) { fallbackUniScore = score; fallbackUni = k; }
    });

    if (bestUni) { used[bestUni] = 1; used[surf[bestUni] || bestUni] = 1; return surf[bestUni] || bestUni; }

    // كل الكلمات ااستعملت قبل كده: نستخدم أقرب عنوان متاح حتى لو متكرر
    if (fallbackBi) {
      var fp = fallbackBi.split(' ');
      return stripWaw(surf[fp[0]] || fp[0]) + ' ' + stripWaw(surf[fp[1]] || fp[1]);
    }
    if (fallbackUni) return surf[fallbackUni] || fallbackUni;
    return clean(section.units[0].text).split(' ').slice(0, 4).join(' ') || 'محور';
  }

  /* «والفرق» → «الفرق» (بس لو الواو زيادة على «ال»، مش جوه الكلمة) */
  function stripWaw(w) {
    if (!w) return w;
    if ((w.slice(0, 3) === 'وال' || w.slice(0, 3) === 'فال') && w.length > 4) return w.slice(1);
    return w;
  }

  function autoTitle(freq, order, surf, globalBi) {
    var bis = Object.keys(globalBi).sort(function (a, b) { return globalBi[b] - globalBi[a]; });
    var picked = [];

    if (bis.length && globalBi[bis[0]] >= 2) {
      var p = bis[0].split(' ');
      picked.push((surf[p[0]] || p[0]) + ' ' + (surf[p[1]] || p[1]));
      for (var i = 1; i < bis.length && picked.length < 2; i++) {
        if (globalBi[bis[i]] < 3) break;
        var q = bis[i].split(' ');
        var overlap = picked.some(function (x) {
          return x.indexOf(surf[q[0]] || q[0]) !== -1 || x.indexOf(surf[q[1]] || q[1]) !== -1;
        });
        if (!overlap) picked.push((surf[q[0]] || q[0]) + ' ' + (surf[q[1]] || q[1]));
      }
      return picked.join(' · ');
    }

    var keys = Object.keys(freq).sort(function (a, b) {
      if (freq[b] !== freq[a]) return freq[b] - freq[a];
      return (order[a] || 0) - (order[b] || 0);
    });
    return keys.slice(0, 3).map(function (k) { return surf[k] || k; }).join(' · ') || 'محاضرة';
  }

  /* ---------- النقاط والخلاصة ---------- */

  function scoreUnit(u, freq) {
    var s = 0;
    u.tok.forEach(function (t) { s += (freq[t.k] || 1); });
    s = s / Math.sqrt(Math.max(6, u.tok.length * 1.6));
    if (/\d/.test(u.text)) s += 0.9;
    if (/[؟?]/.test(u.text)) s += 0.4;
    return s;
  }

  function trim(text, max) {
    var t = clean(text);
    if (t.length <= max) return t;
    return t.slice(0, max).replace(/\s+\S*$/, '') + '…';
  }

  function pointsFor(section, freq) {
    var scored = section.units.map(function (u, i) {
      return { u: u, i: i, score: scoreUnit(u, freq) };
    });
    scored.sort(function (a, b) { return b.score - a.score; });

    var take = section.units.length <= 2 ? section.units.length : (section.units.length <= 5 ? 2 : 3);
    return scored.slice(0, take)
      .sort(function (a, b) { return a.i - b.i; })
      .map(function (s) {
        return { id: s.u.id, text: trim(s.u.text, 150), t: s.u.t };
      });
  }

  /* الخلاصة: أقوى الجمل، وبتفضّل اللي مش مكررة في نقاط المحاور */
  function summaryFor(units, freq, used) {
    used = used || Object.create(null);
    var all = units.map(function (u, i) { return { u: u, i: i, score: scoreUnit(u, freq) }; });
    all.sort(function (a, b) { return b.score - a.score; });
    if (!all.length) return [];

    var best = all[0].score || 1;
    var picks = all.filter(function (s) {
      return !used[s.u.id] && s.score >= best * 0.85;
    }).slice(0, 3);

    if (picks.length < 2) picks = all.slice(0, Math.min(3, all.length));

    return picks.sort(function (a, b) { return a.i - b.i; })
      .map(function (s) { return trim(s.u.text, 175); });
  }

  /* ---------- الواجهة الرئيسية ---------- */

  function analyze(segments, givenTitle) {
    var units = toUnits(segments);

    var freq = Object.create(null);
    var surf = Object.create(null);
    var order = Object.create(null);
    var globalBi = Object.create(null);
    var n = 0;

    units.forEach(function (u) {
      u.tok = tokenize(u.text);
      u.tok.forEach(function (t) {
        freq[t.k] = (freq[t.k] || 0) + 1;
        if (!surf[t.k]) surf[t.k] = t.s;
        if (!(t.k in order)) order[t.k] = n++;
      });
      bigramsOf(u).forEach(function (b) { globalBi[b] = (globalBi[b] || 0) + 1; });
    });

    var usedHeadings = Object.create(null);
    var sections = buildSections(units).map(function (s) {
      var heading = headingFor(s, freq, surf, usedHeadings);
      usedHeadings[heading] = 1;
      return {
        heading: heading,
        t: s.t,
        count: s.units.length,
        points: pointsFor(s, freq)
      };
    });

    var usedPoints = Object.create(null);
    sections.forEach(function (sec) {
      sec.points.forEach(function (pt) { usedPoints[pt.id] = 1; });
    });

    var totalWords = 0;
    (segments || []).forEach(function (s) { totalWords += words(s.text).length; });

    var keywords = Object.keys(freq)
      .map(function (k) { return { w: surf[k] || k, n: freq[k] }; })
      .sort(function (a, b) { return b.n - a.n; })
      .slice(0, 10);

    return {
      title: clean(givenTitle || '') || autoTitle(freq, order, surf, globalBi),
      summary: summaryFor(units, freq, usedPoints),
      sections: sections,
      keywords: keywords,
      words: totalWords,
      units: units.length
    };
  }

  var api = { analyze: analyze, _norm: norm, _tokenize: tokenize, _chunk: chunk, _toUnits: toUnits };

  global.Organizer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
