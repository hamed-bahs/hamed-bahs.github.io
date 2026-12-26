/* ============================================================
   board.js — راسم السبورة
   بيحوّل الأشكال اللي الـAI بيرجّعها (JSON) لـSVG.
   الأنواع: triangle, circle, axes, curve, wave, fraction,
            ray, vector, table, equation, rectangle, text
   ============================================================ */
(function (global) {
  'use strict';

  var W = 400, H = 300;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function num(v, d) {
    var n = parseFloat(v);
    return isFinite(n) ? n : d;
  }

  function wrap(text, max) {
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

  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" direction="rtl" ' +
      'text-anchor="' + (o.anchor || 'middle') + '" ' +
      'font-size="' + (o.size || 15) + '" ' +
      'font-weight="' + (o.weight || 600) + '" ' +
      'fill="' + (o.fill || '#1f2937') + '" ' +
      'class="' + (o.cls || 'fade') + '">' + esc(s) + '</text>';
  }

  function svg(inner, cls) {
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" ' +
      'xmlns="http://www.w3.org/2000/svg" class="figure ' + (cls || '') + '" ' +
      'font-family="Cairo, Segoe UI, Tahoma, sans-serif">' +
      '<defs>' +
      '<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="#1f2937"/></marker>' +
      '<marker id="arrowC" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="#0e7c6b"/></marker>' +
      '</defs>' + inner + '</svg>';
  }

  /* ---------- الأشكال ---------- */

  function triangle(p) {
    var labels = Array.isArray(p.labels) ? p.labels : ['أ', 'ب', 'ج'];
    var A = [338, 245], B = [68, 245], C = [203, 62];
    var s = '';
    s += '<polygon points="' + A + ' ' + B + ' ' + C + '" fill="#ecfdf5" stroke="#0e7c6b" stroke-width="3" ' +
      'class="draw" stroke-linejoin="round"/>';
    s += txt(A[0] + 14, A[1] + 20, labels[0] || 'أ', { size: 16, weight: 700, fill: '#0e7c6b' });
    s += txt(B[0] - 14, B[1] + 20, labels[1] || 'ب', { size: 16, weight: 700, fill: '#0e7c6b' });
    s += txt(C[0], C[1] - 12, labels[2] || 'ج', { size: 16, weight: 700, fill: '#0e7c6b' });
    if (p.right) {
      s += '<path d="M' + (A[0] - 22) + ' ' + A[1] + ' L' + (A[0] - 22) + ' ' + (A[1] - 22) + ' L' + A[0] + ' ' + (A[1] - 22) + '" ' +
        'fill="none" stroke="#94a3b8" stroke-width="2" class="fade"/>';
    }
    return svg(s, 'tri');
  }

  function circle(p) {
    var cx = 200, cy = 150, r = 96;
    var s = '';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#eff6ff" stroke="#2563eb" stroke-width="3" class="draw"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="4" fill="#1f2937" class="fade"/>';
    if (p.showRadius !== false) {
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + r) + '" y2="' + cy + '" stroke="#2563eb" stroke-width="2.5" ' +
        'stroke-dasharray="6 5" class="draw"/>';
      s += txt(cx + r / 2, cy - 12, p.radiusLabel || 'نق', { size: 14, fill: '#2563eb' });
    }
    if (p.label) s += txt(cx, cy + r + 32, p.label, { size: 15 });
    return svg(s, 'circ');
  }

  function axes(p) {
    var x0 = 60, y0 = 240, x1 = 360, y1 = 40;
    var s = '';
    s += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y0 + '" stroke="#1f2937" stroke-width="2.5" marker-end="url(#arrow)" class="draw"/>';
    s += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + y1 + '" stroke="#1f2937" stroke-width="2.5" marker-end="url(#arrow)" class="draw"/>';
    s += txt(x1 - 8, y0 + 26, p.xLabel || 'س', { size: 15, anchor: 'start' });
    s += txt(x0 + 10, y1 + 4, p.yLabel || 'ص', { size: 15, anchor: 'start' });

    var pts = Array.isArray(p.points) ? p.points.filter(function (q) {
      return Array.isArray(q) && q.length >= 2;
    }) : [];

    if (pts.length) {
      var xs = pts.map(function (q) { return num(q[0], 0); });
      var ys = pts.map(function (q) { return num(q[1], 0); });
      var minX = Math.min.apply(null, xs.concat([0])), maxX = Math.max.apply(null, xs.concat([1]));
      var minY = Math.min.apply(null, ys.concat([0])), maxY = Math.max.apply(null, ys.concat([1]));
      var spanX = (maxX - minX) || 1, spanY = (maxY - minY) || 1;

      var poly = pts.map(function (q) {
        var px = x0 + ((num(q[0], 0) - minX) / spanX) * (x1 - x0 - 26);
        var py = y0 - ((num(q[1], 0) - minY) / spanY) * (y0 - y1 - 26);
        return [Math.round(px), Math.round(py)];
      });

      s += '<polyline points="' + poly.map(function (q) { return q.join(','); }).join(' ') + '" ' +
        'fill="none" stroke="#0e7c6b" stroke-width="3" stroke-linejoin="round" class="draw"/>';
      poly.forEach(function (q) {
        s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4.5" fill="#0e7c6b" class="fade"/>';
      });
    }
    return svg(s, 'ax');
  }

  var FNS = {
    line: function (x, p) { return num(p.a, 1) * x + num(p.b, 0); },
    quad: function (x, p) { return num(p.a, 1) * x * x + num(p.b, 0) * x + num(p.c, 0); },
    cubic: function (x, p) { return num(p.a, 1) * x * x * x + num(p.b, 0) * x * x + num(p.c, 0) * x; },
    sin: function (x, p) { return num(p.a, 1) * Math.sin(num(p.b, 1) * x); },
    cos: function (x, p) { return num(p.a, 1) * Math.cos(num(p.b, 1) * x); },
    sqrt: function (x) { return x >= 0 ? Math.sqrt(x) : NaN; },
    exp: function (x) { return Math.exp(x); },
    log: function (x) { return x > 0 ? Math.log(x) : NaN; }
  };

  function curve(p) {
    var fn = FNS[String(p.fn || 'quad')] || FNS.quad;
    var xMin = num(p.xMin, -3), xMax = num(p.xMax, 3);
    if (xMax <= xMin) xMax = xMin + 1;

    var x0 = 60, y0 = 240, x1 = 360, y1 = 40;
    var N = 140;
    var raw = [];
    for (var i = 0; i <= N; i++) {
      var x = xMin + (i / N) * (xMax - xMin);
      var y = fn(x, p);
      if (isFinite(y)) raw.push([x, y]);
    }
    if (!raw.length) return equation({ text: p.label || 'دالة' });

    var ys = raw.map(function (q) { return q[1]; });
    var lo = Math.min.apply(null, ys.concat([0])), hi = Math.max.apply(null, ys.concat([0]));
    var span = (hi - lo) || 1;

    var pts = raw.map(function (q) {
      var px = x0 + ((q[0] - xMin) / (xMax - xMin)) * (x1 - x0 - 20);
      var py = y0 - ((q[1] - lo) / span) * (y0 - y1 - 20);
      return Math.round(px) + ',' + Math.round(py);
    });

    var s = '';
    s += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x1 + '" y2="' + y0 + '" stroke="#cbd5e1" stroke-width="2" marker-end="url(#arrow)" class="draw"/>';
    s += '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + y1 + '" stroke="#cbd5e1" stroke-width="2" marker-end="url(#arrow)" class="draw"/>';
    if (lo < 0 && hi > 0) {
      var zero = y0 - ((0 - lo) / span) * (y0 - y1 - 20);
      s += '<line x1="' + x0 + '" y1="' + zero + '" x2="' + x1 + '" y2="' + zero + '" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="4 5" class="fade"/>';
    }
    s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#7c3aed" stroke-width="3.2" ' +
      'stroke-linejoin="round" stroke-linecap="round" class="draw slow"/>';
    if (p.label) s += txt(200, 34, p.label, { size: 15, fill: '#7c3aed' });
    return svg(s, 'cv');
  }

  function wave(p) {
    var amp = Math.min(110, Math.max(10, num(p.amp, 1) * 60));
    var cycles = Math.min(6, Math.max(0.5, num(p.cycles, 2)));
    var midY = 150, x0 = 40, x1 = 360;
    var pts = [];
    for (var i = 0; i <= 160; i++) {
      var t = i / 160;
      var x = x0 + t * (x1 - x0);
      var y = midY - Math.sin(t * cycles * Math.PI * 2) * amp;
      pts.push(Math.round(x) + ',' + Math.round(y));
    }
    var s = '';
    s += '<line x1="' + x0 + '" y1="' + midY + '" x2="' + x1 + '" y2="' + midY + '" stroke="#e2e8f0" stroke-width="1.5" stroke-dasharray="4 5" class="fade"/>';
    s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#0891b2" stroke-width="3.4" ' +
      'stroke-linecap="round" class="draw slow"/>';
    s += '<line x1="' + x0 + '" y1="' + (midY - amp) + '" x2="' + (x0 + 34) + '" y2="' + (midY - amp) + '" stroke="#0891b2" stroke-width="2" marker-end="url(#arrowC)" class="fade"/>';
    s += txt(x0 + 104, midY - amp - 8, p.ampLabel || 'السعة', { size: 13, anchor: 'start', fill: '#0891b2' });
    if (p.label) s += txt(200, 40, p.label, { size: 15, fill: '#0891b2' });
    return svg(s, 'wv');
  }

  function fraction(p) {
    var s = '';
    s += txt(200, 110, p.num == null ? '1' : p.num, { size: 44, weight: 800, fill: '#111827' });
    s += '<line x1="140" y1="150" x2="260" y2="150" stroke="#111827" stroke-width="4" class="draw"/>';
    s += txt(200, 215, p.den == null ? '2' : p.den, { size: 44, weight: 800, fill: '#111827' });
    if (p.label) s += txt(200, 262, p.label, { size: 15, fill: '#64748b' });
    return svg(s, 'fr');
  }

  function ray(p) {
    var ox = 90, oy = 230;
    var deg = num(p.angleDeg, 45);
    var rad = (deg * Math.PI) / 180;
    var len = 230;
    var ex = ox + Math.cos(rad) * len;
    var ey = oy - Math.sin(rad) * len;
    var s = '';
    s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + len) + '" y2="' + oy + '" stroke="#cbd5e1" stroke-width="2" class="draw"/>';
    s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + Math.round(ex) + '" y2="' + Math.round(ey) + '" stroke="#ea580c" stroke-width="3" marker-end="url(#arrow)" class="draw"/>';
    s += '<path d="M' + (ox + 46) + ' ' + oy + ' A 46 46 0 0 0 ' +
      Math.round(ox + Math.cos(rad) * 46) + ' ' + Math.round(oy - Math.sin(rad) * 46) +
      '" fill="none" stroke="#ea580c" stroke-width="2" class="fade"/>';
    s += txt(ox + 62, oy - 18, deg + '°', { size: 14, anchor: 'start', fill: '#ea580c' });
    s += '<circle cx="' + ox + '" cy="' + oy + '" r="4.5" fill="#1f2937" class="fade"/>';
    if (p.label) s += txt(200, 60, p.label, { size: 15, fill: '#ea580c' });
    return svg(s, 'ry');
  }

  function vector(p) {
    var ox = 110, oy = 220;
    var vx = num(p.x, 3) * 32, vy = num(p.y, 2) * 32;
    var ex = ox + vx, ey = oy - vy;
    var s = '';
    s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + 260) + '" y2="' + oy + '" stroke="#e2e8f0" stroke-width="1.5" class="fade"/>';
    s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + ox + '" y2="' + (oy - 190) + '" stroke="#e2e8f0" stroke-width="1.5" class="fade"/>';
    s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + ex + '" y2="' + ey + '" stroke="#dc2626" stroke-width="3.2" marker-end="url(#arrow)" class="draw"/>';
    s += '<line x1="' + ex + '" y1="' + ey + '" x2="' + ex + '" y2="' + oy + '" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 4" class="fade"/>';
    s += '<line x1="' + ex + '" y1="' + oy + '" x2="' + ox + '" y2="' + oy + '" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="4 4" class="fade"/>';
    s += txt(ex + 26, ey - 6, p.label || 'أ', { size: 15, anchor: 'start', fill: '#dc2626' });
    return svg(s, 'vc');
  }

  function table(p) {
    var headers = (Array.isArray(p.headers) ? p.headers : ['—']).slice(0, 4);
    var rows = (Array.isArray(p.rows) ? p.rows : []).slice(0, 5);
    var cols = Math.max(1, headers.length);
    var x0 = 40, y0 = 70, w = 320, rowH = 42, headH = 42;
    var colW = w / cols;
    var s = '';
    s += '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + (headH + rows.length * rowH) + '" ' +
      'rx="10" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" class="fade"/>';
    s += '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + headH + '" rx="10" fill="#ecfdf5" class="fade"/>';
    headers.forEach(function (h, i) {
      s += txt(x0 + w - (i + 0.5) * colW, y0 + 27, h, { size: 13.5, weight: 700, fill: '#0e7c6b' });
    });
    rows.forEach(function (r, ri) {
      var y = y0 + headH + ri * rowH;
      s += '<line x1="' + x0 + '" y1="' + y + '" x2="' + (x0 + w) + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1.5" class="fade"/>';
      (Array.isArray(r) ? r : []).slice(0, cols).forEach(function (c, ci) {
        s += txt(x0 + w - (ci + 0.5) * colW, y + 27, c, { size: 13, weight: 500, fill: '#334155' });
      });
    });
    return svg(s, 'tb');
  }

  function rectangle(p) {
    var w = Math.min(280, Math.max(60, num(p.w, 3) * 60));
    var h = Math.min(180, Math.max(50, num(p.h, 2) * 60));
    var x = 200 - w / 2, y = 150 - h / 2;
    var s = '';
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" fill="#fef3c7" stroke="#d97706" stroke-width="3" class="draw"/>';
    s += txt(200, y - 12, p.label || '', { size: 15, fill: '#b45309' });
    return svg(s, 'rc');
  }

  function equation(p) {
    var text = String(p.text || p.label || '').slice(0, 160);
    var lines = wrap(text, 22).slice(0, 5);
    var s = '';
    var startY = 150 - (lines.length - 1) * 26;
    lines.forEach(function (l, i) {
      s += txt(200, startY + i * 52, l, { size: 30, weight: 800, fill: '#0f172a', cls: 'fade up' });
    });
    if (p.label) s += txt(200, 258, p.label, { size: 14, fill: '#64748b' });
    return svg(s, 'eq');
  }

  function textShape(p) {
    var lines = wrap(String(p.text || p.label || ''), 30).slice(0, 7);
    var s = '';
    lines.forEach(function (l, i) {
      s += '<circle cx="378" cy="' + (66 + i * 34) + '" r="4" fill="#0e7c6b" class="fade"/>';
      s += txt(366, 72 + i * 34, l, { size: 16, anchor: 'start', weight: 600, fill: '#1f2937', cls: 'fade up' });
    });
    return svg(s, 'tx');
  }

  var RENDERERS = {
    triangle: triangle,
    circle: circle,
    axes: axes,
    curve: curve,
    wave: wave,
    fraction: fraction,
    ray: ray,
    vector: vector,
    table: table,
    rectangle: rectangle,
    equation: equation,
    text: textShape
  };

  function render(shape) {
    if (!shape || !shape.type) return '';
    var fn = RENDERERS[shape.type] || equation;
    try {
      return fn(shape.params || {});
    } catch (e) {
      return equation({ text: shape.caption || shape.type });
    }
  }

  global.Board = { render: render, types: Object.keys(RENDERERS) };
})(typeof window !== 'undefined' ? window : globalThis);
