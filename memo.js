/* ====== ميمو — المساعد الذكي جوه موقع بحوث المشروع ======
   كل الكلام بيتكلم مع الـWorker بتاعنا (المفتاح هناك على السيرفر، مش هنا).
   البحث بيتطبع بنفس ورقة الموقع (.gpage) وبيتنزّل PDF من غير أي مكتبة خارجية. */
(function () {
    'use strict';

    if (window.__memoLoaded) return;
    window.__memoLoaded = true;

    var API = 'https://memo-api.saraelsheikh935.workers.dev/';
    var PW = 794, PH = 1123, CH = 958;
    var ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة'];
    var DATA = window.DATA || {};
    var SUBJECTS = DATA.subjects || [];
    var SCHOOL = DATA.school_default || '';
    var GRADE = DATA.grade || '';

    var S = {
        open: false,
        busy: false,
        hist: [],
        research: null,
        form: { student: '', teacher: '', subject: '', topic: '', point: '', question: '', school: SCHOOL }
    };

    /* ---------- أدوات صغيرة ---------- */
    function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[Number(d)]; }); }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
    function words(s) {
        var t = trim(String(s || '').replace(/[«»ـ]/g, ' '));
        if (!t) return 0;
        return t.split(/[\s\u00a0]+/).filter(function (x) { return x.replace(/[^\p{L}\p{N}]/gu, '').length > 0; }).length;
    }
    function $(sel, root) { return (root || document).querySelector(sel); }

    /* ---------- شكل الشات ---------- */
    var CSS = [
        '#memo-fab{position:fixed;inset-inline-end:16px;bottom:16px;z-index:9998;display:flex;align-items:center;gap:8px;',
        'border:0;border-radius:999px;padding:11px 16px 11px 14px;cursor:pointer;font:inherit;font-size:15px;font-weight:700;',
        'color:#fff;background:linear-gradient(160deg,#5c9c8c,#3d7265);box-shadow:0 10px 26px rgba(20,40,35,.35),0 2px 6px rgba(0,0,0,.2);',
        'font-family:"Cairo","Segoe UI",system-ui,-apple-system,"Noto Naskh Arabic",Tahoma,Arial,sans-serif}',
        '#memo-fab .mf-ava{width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.22);display:grid;place-items:center;font-size:14px;font-weight:800}',
        '#memo-fab .mf-dot{width:8px;height:8px;border-radius:50%;background:#8ef0c8;box-shadow:0 0 0 2px rgba(255,255,255,.35)}',
        '#memo-fab:active{transform:scale(.97)}',
        '.memo-panel{position:fixed;inset-inline-end:16px;bottom:80px;z-index:9999;width:390px;max-width:calc(100vw - 24px);',
        'height:min(74vh,620px);display:flex;flex-direction:column;background:#fff;border-radius:20px;overflow:hidden;',
        'box-shadow:0 24px 60px rgba(15,20,18,.30),0 2px 8px rgba(0,0,0,.12);',
        'font-family:"Cairo","Segoe UI",system-ui,-apple-system,"Noto Naskh Arabic",Tahoma,Arial,sans-serif;color:#251f21}',
        '.memo-panel[hidden]{display:none}',
        '.memo-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(160deg,#4f8a7c,#3d7265);color:#fff}',
        '.memo-head .mh-ava{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.18);display:grid;place-items:center;font-weight:800;font-size:17px}',
        '.memo-head .mh-t{font-weight:800;font-size:16px;line-height:1.2}',
        '.memo-head .mh-s{font-size:11.5px;opacity:.9;margin-top:2px}',
        '.memo-head .mh-x{margin-inline-start:auto;border:0;background:rgba(255,255,255,.16);color:#fff;width:32px;height:32px;border-radius:50%;font-size:17px;cursor:pointer;line-height:1}',
        '.memo-body{flex:1;overflow:auto;padding:14px 12px 6px;background:#f7f5f3;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch}',
        '.mm{max-width:88%;padding:10px 12px;border-radius:14px;font-size:14px;line-height:1.75;white-space:pre-wrap;word-wrap:break-word}',
        '.mm.bot{align-self:flex-start;background:#fff;border:1px solid #eae9ea;border-end-start-radius:6px}',
        '.mm.user{align-self:flex-end;background:#4f8a7c;color:#fff;border-end-end-radius:6px}',
        '.mm.err{align-self:flex-start;background:#fff7f6;border:1px solid #f0d9d6;color:#8c2b23}',
        '.mm-chips{display:flex;flex-wrap:wrap;gap:7px;padding:0 12px 10px;background:#f7f5f3}',
        '.mm-chip{border:1px solid #dfe7e4;background:#fff;color:#2b5a50;border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}',
        '.mm-chip:active{background:#eaf2ef}',
        '.mm-composer{display:flex;gap:8px;padding:10px 12px 12px;border-top:1px solid #eae9ea;background:#fff;align-items:flex-end}',
        '.mm-in{flex:1;min-height:44px;max-height:120px;resize:none;border:1px solid #e2e0e1;border-radius:12px;padding:10px 12px;font:inherit;font-size:14px;line-height:1.6;color:#251f21;background:#fff}',
        '.mm-in:focus{outline:2px solid #4f8a7c;outline-offset:1px;border-color:transparent}',
        '.mm-send{border:0;border-radius:12px;background:#4f8a7c;color:#fff;font:inherit;font-weight:700;font-size:14px;padding:0 16px;height:44px;cursor:pointer}',
        '.mm-send[disabled]{opacity:.5;cursor:default}',
        '.mm-form{padding:12px;background:#fff;border-top:1px solid #eae9ea;max-height:64%;overflow:auto}',
        '.mm-form h4{margin:0 0 10px;font-size:14.5px;color:#2b5a50}',
        '.mm-f{margin-bottom:9px}',
        '.mm-f label{display:block;font-size:11.5px;color:#585254;margin-bottom:4px}',
        '.mm-f input,.mm-f select,.mm-f textarea{width:100%;box-sizing:border-box;min-height:40px;padding:8px 10px;border:1px solid #e2e0e1;border-radius:10px;font:inherit;font-size:13.5px;background:#fff;color:#251f21}',
        '.mm-f textarea{resize:vertical;min-height:64px;line-height:1.6}',
        '.mm-f input:focus,.mm-f select:focus,.mm-f textarea:focus{outline:2px solid #4f8a7c;outline-offset:1px;border-color:transparent}',
        '.mm-row{display:flex;gap:8px;margin-top:4px}',
        '.mm-btn{flex:1;border:0;border-radius:11px;padding:11px 12px;font:inherit;font-weight:700;font-size:13.5px;cursor:pointer}',
        '.mm-btn.p{background:#4f8a7c;color:#fff}',
        '.mm-btn.g{background:#f1efee;color:#3a3436;border:1px solid #e6e4e5}',
        '.mm-btn[disabled]{opacity:.55;cursor:default}',
        '.mm-prog{display:flex;align-items:center;gap:10px;align-self:flex-start;background:#fff;border:1px solid #eae9ea;border-radius:14px;padding:11px 13px;font-size:13px;color:#585254;max-width:92%}',
        '.mm-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid rgba(79,138,124,.2);border-top-color:#4f8a7c;animation:mmspin .8s linear infinite;flex:0 0 auto}',
        '@keyframes mmspin{to{transform:rotate(360deg)}}',
        '.mm-res{align-self:stretch;background:#fff;border:1px solid #eae9ea;border-radius:14px;padding:12px;max-width:100%}',
        '.mm-res .rt{font-weight:800;font-size:15px;line-height:1.5;color:#1b1819}',
        '.mm-res .rm{font-size:11.5px;color:#585254;margin-top:5px}',
        '.mm-res .rw{display:inline-block;margin-top:7px;font-size:11px;font-weight:700;color:#2b5a50;background:#eaf2ef;border-radius:999px;padding:3px 9px}',
        '.mm-res .rw.warn{color:#8c2b23;background:#fff1ef}',
        '.mm-res .racts{display:flex;gap:7px;margin-top:10px;flex-wrap:wrap}',
        '.mm-res .racts button{flex:1 1 auto;border:0;border-radius:10px;padding:10px 12px;font:inherit;font-weight:700;font-size:12.5px;cursor:pointer}',
        '.mm-res .racts .pdf{background:#4f8a7c;color:#fff}',
        '.mm-res .racts .cp{background:#f1efee;color:#3a3436;border:1px solid #e6e4e5}',
        '.mm-prev{margin-top:10px;max-height:210px;overflow:auto;border-top:1px dashed #eae9ea;padding-top:9px;font-size:12.5px;line-height:1.85;color:#332d2f;text-align:justify}',
        '.mm-prev h5{margin:10px 0 4px;font-size:13px;color:#2b5a50}',
        '.mm-prev h5:first-child{margin-top:0}',
        '.mm-prev p{margin:0 0 7px}',
        '.mm-note{font-size:11px;color:#7b7476;margin-top:8px;line-height:1.6}',
        '@media (max-width:640px){.memo-panel{inset:0;width:auto;max-width:none;height:100%;max-height:none;border-radius:0;bottom:0}.mm{max-width:92%}}',
        '@media print{.memo-panel,#memo-fab{display:none !important}}'
    ].join('');

    /* ---------- بناء الواجهة ---------- */
    var fab, panel, bodyEl, inputEl, sendEl, chipsEl, formEl;

    function build() {
        var st = document.createElement('style');
        st.textContent = CSS;
        document.head.appendChild(st);

        fab = document.createElement('button');
        fab.id = 'memo-fab';
        fab.type = 'button';
        fab.setAttribute('aria-label', 'افتح ميمو');
        fab.innerHTML = '<span class="mf-ava">م</span><span>ميمو</span><span class="mf-dot"></span>';
        document.body.appendChild(fab);

        panel = document.createElement('div');
        panel.className = 'memo-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'ميمو — المساعد الذكي');
        panel.hidden = true;
        panel.innerHTML = [
            '<div class="memo-head">',
            '<div class="mh-ava">م</div>',
            '<div><div class="mh-t">ميمو</div><div class="mh-s">مساعدك في البحوث وأي سؤال</div></div>',
            '<button class="mh-x" type="button" aria-label="اقفل">×</button>',
            '</div>',
            '<div class="memo-body" id="memo-body"></div>',
            '<div class="mm-chips" id="memo-chips"></div>',
            '<div class="mm-composer">',
            '<textarea class="mm-in" id="memo-in" rows="1" placeholder="اكتب اللي انت عايزه…"></textarea>',
            '<button class="mm-send" id="memo-send" type="button">ابعت</button>',
            '</div>',
            '<div class="mm-form" id="memo-form" hidden></div>'
        ].join('');
        document.body.appendChild(panel);

        bodyEl = $('#memo-body', panel);
        inputEl = $('#memo-in', panel);
        sendEl = $('#memo-send', panel);
        chipsEl = $('#memo-chips', panel);
        formEl = $('#memo-form', panel);

        fab.addEventListener('click', function () { toggle(true); });
        $('.mh-x', panel).addEventListener('click', function () { toggle(false); });
        sendEl.addEventListener('click', onSend);
        inputEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
        });
        inputEl.addEventListener('input', function () {
            inputEl.style.height = 'auto';
            inputEl.style.height = Math.min(120, inputEl.scrollHeight) + 'px';
        });

        renderChips();
    }

    function toggle(open) {
        S.open = open;
        panel.hidden = !open;
        fab.style.display = open ? 'none' : '';
        if (open) {
            if (!bodyEl.children.length) {
                bot('أهلًا بيك 👋 أنا ميمو، مساعدك هنا في الموقع.\nاسألني أي سؤال عادي، أو اضغط «اكتب بحث كامل» وأنا أكتب البحث بنفس تنسيق الموقع وأنزّله لك PDF.');
            }
            setTimeout(function () { try { inputEl.focus(); } catch (e) {} }, 120);
        }
    }

    function renderChips() {
        chipsEl.innerHTML = '';
        if (S.busy) return;
        [
            ['📄 اكتب بحث كامل', function () { openForm(); }],
            ['💬 سؤال عادي', function () { inputEl.focus(); }]
        ].forEach(function (c) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'mm-chip';
            b.textContent = c[0];
            b.addEventListener('click', c[1]);
            chipsEl.appendChild(b);
        });
    }

    function clearChips() { chipsEl.innerHTML = ''; }

    /* ---------- رسايل ---------- */
    function bubble(text, kind) {
        var d = document.createElement('div');
        d.className = 'mm ' + kind;
        d.textContent = text;
        bodyEl.appendChild(d);
        bodyEl.scrollTop = bodyEl.scrollHeight;
        return d;
    }
    function bot(t) { return bubble(t, 'bot'); }
    function user(t) { return bubble(t, 'user'); }
    function err(t) { return bubble(t, 'err'); }

    function progress(text) {
        var d = document.createElement('div');
        d.className = 'mm-prog';
        d.innerHTML = '<span class="mm-spin"></span><span class="mm-pt"></span>';
        $('.mm-pt', d).textContent = text;
        bodyEl.appendChild(d);
        bodyEl.scrollTop = bodyEl.scrollHeight;
        return {
            set: function (t) { var p = $('.mm-pt', d); if (p) p.textContent = t; bodyEl.scrollTop = bodyEl.scrollHeight; },
            remove: function () { if (d.parentNode) d.parentNode.removeChild(d); }
        };
    }

    /* ---------- استدعاء الـWorker (ستريم) ---------- */
    function streamCall(payload, onText) {
        return fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload)
        }).then(function (res) {
            if (!res.ok) {
                return res.json().catch(function () { return {}; }).then(function (j) {
                    var e = new Error(j.message || ('مشكلة في السيرفر (' + res.status + ')'));
                    e.code = j.error || String(res.status);
                    e.status = res.status;
                    throw e;
                });
            }
            if (!res.body || !res.body.getReader) {
                return res.text().then(function (t) { onText(parseAll(t)); });
            }
            var reader = res.body.getReader();
            var dec = new TextDecoder();
            var buf = '';
            function pump() {
                return reader.read().then(function (r) {
                    if (r.done) { if (buf) onText(parseAll(buf)); return; }
                    buf += dec.decode(r.value, { stream: true });
                    var parts = buf.split('\n\n');
                    buf = parts.pop();
                    var add = '';
                    parts.forEach(function (p) {
                        var line = trim(p);
                        if (line.indexOf('data:') !== 0) return;
                        add += parseChunk(line.slice(5));
                    });
                    if (add) onText(add);
                    return pump();
                });
            }
            return pump();
        });
    }

    function parseChunk(js) {
        js = trim(js);
        if (!js || js === '[DONE]') return '';
        try {
            var o = JSON.parse(js);
            if (o.error) throw new Error(o.error.message || 'error');
            var c = o.candidates && o.candidates[0];
            if (!c || !c.content || !c.content.parts) return '';
            return c.content.parts.map(function (p) { return p.text || ''; }).join('');
        } catch (e) { return ''; }
    }
    function parseAll(txt) {
        var out = '';
        txt.split('\n').forEach(function (l) {
            l = trim(l);
            if (l.indexOf('data:') === 0) out += parseChunk(l.slice(5));
        });
        return out;
    }

    function friendly(e) {
        if (e && e.code === 'quota') return 'الكوتة خلصت مؤقتًا — استنى دقيقة كده وجرب تاني 🙏';
        if (e && e.status === 429) return 'الكوتة خلصت مؤقتًا — استنى دقيقة كده وجرب تاني 🙏';
        if (e && e.message) return e.message;
        return 'حصلت مشكلة في الاتصال. اتأكد من النت وجرب تاني.';
    }

    /* ---------- الشات العادي ---------- */
    function onSend() {
        var t = trim(inputEl.value);
        if (!t || S.busy) return;
        inputEl.value = '';
        inputEl.style.height = 'auto';
        user(t);
        clearChips();
        S.busy = true;
        sendEl.disabled = true;
        var pr = progress('ميمو بيكتب…');
        var hist = S.hist.slice(-10).concat([{ role: 'user', text: t }]);
        var acc = '';
        var bubbleEl = null;
        streamCall({ mode: 'chat', messages: hist }, function (add) {
            acc += add;
            if (!bubbleEl) { pr.remove(); bubbleEl = bot(''); }
            bubbleEl.textContent = acc;
            bodyEl.scrollTop = bodyEl.scrollHeight;
        }).then(function () {
            pr.remove();
            if (!bubbleEl) bot('(مفيش رد)');
            S.hist = hist.concat([{ role: 'model', text: acc }]).slice(-12);
        }).catch(function (e) {
            pr.remove();
            if (bubbleEl) { bubbleEl.className = 'mm err'; bubbleEl.textContent = friendly(e); }
            else err(friendly(e));
        }).then(function () {
            S.busy = false;
            sendEl.disabled = false;
            renderChips();
        });
    }

    /* ---------- فورم البحث ---------- */
    function openForm() {
        if (S.busy) return;
        clearChips();
        formEl.hidden = false;
        var subjOpts = SUBJECTS.map(function (s) {
            return '<option value="' + esc(s.key) + '">' + esc(s.name) + '</option>';
        }).join('');
        formEl.innerHTML = [
            '<h4>بحث جديد ✍️</h4>',
            '<div class="mm-f"><label for="mf-student">اسم الطالب</label><input id="mf-student" value="' + esc(S.form.student) + '" placeholder="اسمك الثلاثي" autocomplete="off"></div>',
            '<div class="mm-f"><label for="mf-teacher">اسم المدرس (اختياري)</label><input id="mf-teacher" value="' + esc(S.form.teacher) + '" placeholder="مثال: أ. محمود راشد" autocomplete="off"></div>',
            '<div class="mm-f"><label for="mf-subject">المادة</label><select id="mf-subject">' + subjOpts + '</select></div>',
            '<div class="mm-f"><label for="mf-topic">الموضوع / المشروع (اختياري)</label><select id="mf-topic"><option value="">— اختار أو اكتب النقطة تحت —</option></select></div>',
            '<div class="mm-f"><label for="mf-point">النقطة المطلوبة</label><textarea id="mf-point" placeholder="مثال: أثر الذكاء الاصطناعي على مهارات الكتابة">' + esc(S.form.point) + '</textarea></div>',
            '<div class="mm-f"><label for="mf-q">سؤال البحث (اختياري)</label><input id="mf-q" value="' + esc(S.form.question) + '" placeholder="لو سيبته فاضي هيتكتب لوحده"></div>',
            '<div class="mm-row"><button class="mm-btn g" type="button" id="mf-cancel">إلغاء</button><button class="mm-btn p" type="button" id="mf-go">اكتب البحث</button></div>'
        ].join('');

        var subjSel = $('#mf-subject', formEl);
        var topicSel = $('#mf-topic', formEl);
        var qEl = $('#mf-q', formEl);
        if (S.form.subject) subjSel.value = S.form.subject;

        function fillTopics() {
            var s = SUBJECTS.filter(function (x) { return x.key === subjSel.value; })[0];
            var opts = ['<option value="">— اختار أو اكتب النقطة تحت —</option>'];
            (s ? s.topics : []).forEach(function (t) {
                opts.push('<option value="' + t.n + '">' + ar(t.n) + ' — ' + esc(t.title) + '</option>');
            });
            topicSel.innerHTML = opts.join('');
        }
        fillTopics();
        subjSel.addEventListener('change', fillTopics);
        topicSel.addEventListener('change', function () {
            var s = SUBJECTS.filter(function (x) { return x.key === subjSel.value; })[0];
            var t = s && s.topics.filter(function (x) { return String(x.n) === topicSel.value; })[0];
            if (t) {
                if (!trim($('#mf-point', formEl).value)) $('#mf-point', formEl).value = t.angles && t.angles[0] ? t.angles[0].text : t.title;
                if (t.question) qEl.value = t.question;
            }
        });

        $('#mf-cancel', formEl).addEventListener('click', function () { formEl.hidden = true; renderChips(); });
        $('#mf-go', formEl).addEventListener('click', startResearch);
    }

    function startResearch() {
        var student = trim($('#mf-student', formEl).value);
        var point = trim($('#mf-point', formEl).value);
        if (!student) { alert('اكتب اسم الطالب الأول'); return; }
        if (!point) { alert('اكتب النقطة المطلوبة'); return; }
        var subjSel = $('#mf-subject', formEl);
        var s = SUBJECTS.filter(function (x) { return x.key === subjSel.value; })[0];
        var topicSel = $('#mf-topic', formEl);
        var topicObj = s && s.topics.filter(function (x) { return String(x.n) === topicSel.value; })[0];

        S.form = {
            student: student,
            teacher: trim($('#mf-teacher', formEl).value),
            subject: s ? s.name : '',
            topic: topicObj ? topicObj.title : '',
            point: point,
            question: trim($('#mf-q', formEl).value),
            school: SCHOOL
        };
        formEl.hidden = true;
        clearChips();
        user('اكتب بحث: ' + point + (S.form.teacher ? ' — الطالب ' + student + ' / ' + S.form.teacher : ' — ' + student));
        runResearch();
    }

    function runResearch() {
        S.busy = true;
        sendEl.disabled = true;
        var pr = progress('ميمو بيبدأ يكتب البحث… (بياخد من دقيقة لتلاتة)');
        var acc = '';
        var started = Date.now();
        var timer = setInterval(function () {
            var secs = Math.round((Date.now() - started) / 1000);
            var w = Math.round(words(acc) * 0.8);
            pr.set('بيكتب… ' + ar(secs) + ' ثانية' + (w > 60 ? ' — حوالي ' + ar(w) + ' كلمة' : ''));
        }, 1000);

        streamCall({
            mode: 'research',
            form: {
                student: S.form.student,
                teacher: S.form.teacher,
                subject: S.form.subject,
                grade: GRADE,
                topic: S.form.topic,
                point: S.form.point,
                question: S.form.question
            }
        }, function (add) { acc += add; }).then(function () {
            clearInterval(timer);
            pr.remove();
            var r = parseResearch(acc);
            if (!r) { err('الرد جه مش مكتمل. جرّب تاني — لو اتكرر استنى دقيقة.'); return; }
            if (researchWords(r) < 3000) return expandResearch(r);
            S.research = r;
            showResult(r);
        }).catch(function (e) {
            clearInterval(timer);
            pr.remove();
            err(friendly(e));
        }).then(function () {
            S.busy = false;
            sendEl.disabled = false;
            renderChips();
        });
    }

    function expandResearch(r) {
        var pr = progress('البحث طلع أقصر من ٣٠٠٠ كلمة — ميمو بيطوّله…');
        var acc = '';
        var started = Date.now();
        var timer = setInterval(function () {
            pr.set('بيطوّل البحث… ' + ar(Math.round((Date.now() - started) / 1000)) + ' ثانية');
        }, 1000);
        return streamCall({
            mode: 'expand',
            research: { title: r.title, question: r.question, sections: r.sections, sources: r.sources }
        }, function (add) { acc += add; }).then(function () {
            clearInterval(timer);
            pr.remove();
            var r2 = parseResearch(acc);
            if (r2 && researchWords(r2) >= researchWords(r)) { S.research = r2; showResult(r2); }
            else { S.research = r; showResult(r); }
        }).catch(function () {
            clearInterval(timer);
            pr.remove();
            S.research = r;
            showResult(r);
        });
    }

    function parseResearch(txt) {
        var t = trim(txt);
        if (!t) return null;
        var a = t.indexOf('{'), b = t.lastIndexOf('}');
        if (a < 0 || b < a) return null;
        var raw = t.slice(a, b + 1);
        var obj = null;
        try { obj = JSON.parse(raw); } catch (e) {
            try { obj = JSON.parse(raw.replace(/,\s*([}\]])/g, '$1')); } catch (e2) { return null; }
        }
        if (!obj || !obj.title || !obj.sections) return null;
        var secs = (obj.sections || []).filter(function (s) { return s && (s.h || (s.ps && s.ps.length)); });
        if (!secs.length) return null;
        return {
            title: String(obj.title || ''),
            question: String(obj.question || S.form.question || ''),
            sections: secs.map(function (s) {
                return { h: String(s.h || ''), ps: (s.ps || []).map(String).filter(function (x) { return trim(x); }) };
            }),
            sources: (obj.sources || []).filter(function (x) { return x && x.title; }).map(function (x) {
                return { title: String(x.title || ''), publisher: String(x.publisher || ''), url: String(x.url || '') };
            }),
            student: S.form.student,
            teacher: S.form.teacher,
            subject: S.form.subject,
            point: S.form.point,
            school: SCHOOL
        };
    }

    function researchWords(r) {
        var n = words(r.title) + words(r.question);
        r.sections.forEach(function (s) { n += words(s.h); s.ps.forEach(function (p) { n += words(p); }); });
        return n;
    }

    function showResult(r) {
        var w = researchWords(r);
        var d = document.createElement('div');
        d.className = 'mm-res';
        var prev = r.sections.map(function (s) {
            return '<h5>' + esc(s.h) + '</h5>' + s.ps.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
        }).join('');
        d.innerHTML = [
            '<div class="rt">' + esc(r.title) + '</div>',
            '<div class="rm">الطالب: ' + esc(r.student) + (r.teacher ? ' | ' + esc(r.teacher) : '') + ' — مادة ' + esc(r.subject) + '</div>',
            '<span class="rw' + (w < 2600 ? ' warn' : '') + '">' + ar(w) + ' كلمة' + (w < 2600 ? ' — أقصر من المطلوب' : ' ✓') + ' — ' + ar(r.sections.length) + ' فصل</span>',
            '<div class="racts">',
            '<button class="pdf" type="button">⬇ تحميل PDF</button>',
            '<button class="cp" type="button">نسخ النص</button>',
            '<button class="cp" type="button">بحث تاني</button>',
            '</div>',
            '<div class="mm-prev">' + prev + '</div>',
            '<div class="mm-note">الملف بينزل بنفس شكل ورق البحث في الموقع: العنوان، الطالب/المدرس، المادة، النقطة وسؤالها، والبحث كامل، وصفحة مصادر لوحدها.</div>'
        ].join('');
        bodyEl.appendChild(d);
        bodyEl.scrollTop = bodyEl.scrollHeight;

        var btns = d.querySelectorAll('.racts button');
        btns[0].addEventListener('click', function () { makePdf(r, btns[0]); });
        btns[1].addEventListener('click', function () {
            var txt = r.title + '\n\nالطالب: ' + r.student + (r.teacher ? ' | ' + r.teacher : '') + '\nمادة ' + r.subject + '\nالنقطة: ' + r.point + '\n\n' +
                r.sections.map(function (s) { return s.h + '\n' + s.ps.join('\n'); }).join('\n\n') +
                '\n\nالمصادر والمراجع\n' + r.sources.map(function (s, i) { return ar(i + 1) + '. ' + s.title + ' — ' + s.publisher + ' ' + s.url; }).join('\n');
            var ok = false;
            try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt); ok = true; } } catch (e) {}
            if (!ok) {
                var ta = document.createElement('textarea');
                ta.value = txt; document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); } catch (e) {}
                document.body.removeChild(ta);
            }
            btns[1].textContent = 'اتنسخ ✓';
            setTimeout(function () { btns[1].textContent = 'نسخ النص'; }, 2200);
        });
        btns[2].addEventListener('click', function () { openForm(); });
    }

    /* ---------- ورقة البحث: نفس بلوكات الموقع ---------- */
    function bodyBlocks(r) {
        var b = [];
        b.push({ k: 't', v: r.title });
        var teacher = trim(r.teacher);
        b.push({ k: 'm', v: '<b>الطالب:</b> ' + esc(trim(r.student) || '…………………') + (teacher ? ' <span class="sep">|</span> ' + esc(teacher) : '') });
        b.push({ k: 'm', v: '<b>مادة</b> ' + esc(r.subject) });
        if (r.point) b.push({ k: 'p', v: 'النقطة: ' + r.point });
        if (r.question) b.push({ k: 'q', v: r.question });
        r.sections.forEach(function (s) {
            if (s.h) b.push({ k: 'h2', v: s.h });
            s.ps.forEach(function (p) { b.push({ k: 'p', v: p }); });
        });
        return b;
    }

    function sourceBlocks(r) {
        var b = [{ k: 'h2', v: 'المصادر والمراجع' }];
        r.sources.forEach(function (s, i) { b.push({ k: 'src', v: { i: i, s: s } }); });
        return b;
    }

    function blockNode(bl) {
        var el;
        if (bl.k === 't') { el = document.createElement('div'); el.className = 'gt'; el.textContent = bl.v; }
        else if (bl.k === 'm') { el = document.createElement('div'); el.className = 'gm'; el.innerHTML = bl.v; }
        else if (bl.k === 'p') { el = document.createElement('div'); el.className = 'gp'; el.textContent = bl.v; }
        else if (bl.k === 'q') {
            el = document.createElement('div'); el.className = 'gq';
            el.innerHTML = '<span class="k">السؤال الرئيسي</span>' + esc(bl.v);
        }
        else if (bl.k === 'h2') { el = document.createElement('div'); el.className = 'h2'; el.textContent = bl.v; }
        else if (bl.k === 'src') {
            el = document.createElement('div'); el.className = 'src';
            var s = bl.v.s;
            el.innerHTML = '<span class="rn">' + ar(bl.v.i + 1) + '.</span>' +
                '<span class="rt">' + esc(s.title) + '</span> ' +
                '<span class="rp">— ' + esc(s.publisher) + '</span>' +
                '<span class="ru">' + esc(s.url) + '</span>';
        }
        else { el = document.createElement('p'); el.textContent = bl.v; }
        return el;
    }

    function paginate(blocks) {
        var shell = document.createElement('div');
        shell.className = 'gpage';
        shell.style.cssText = 'position:fixed;top:-60000px;left:0;width:' + PW + 'px;visibility:hidden;box-shadow:none;margin:0;';
        var holder = document.createElement('div');
        holder.className = 'gbody';
        shell.appendChild(holder);
        document.body.appendChild(shell);
        var heights = blocks.map(function (b) {
            var el = blockNode(b);
            holder.appendChild(el);
            var h = el.offsetHeight;
            var cs = window.getComputedStyle(el);
            h += parseFloat(cs.marginTop || 0) + parseFloat(cs.marginBottom || 0);
            return h;
        });
        document.body.removeChild(shell);

        var pages = [], cur = [], used = 0;
        blocks.forEach(function (b, i) {
            var h = heights[i];
            var need = h + (b.k === 'h2' ? 90 : 0);
            if (cur.length && used + need > CH) { pages.push(cur); cur = []; used = 0; }
            cur.push(b);
            used += h;
        });
        if (cur.length) pages.push(cur);
        for (var i = 0; i < pages.length - 1; i++) {
            while (pages[i].length > 1 && pages[i][pages[i].length - 1].k === 'h2') {
                pages[i + 1].unshift(pages[i].pop());
            }
        }
        return pages;
    }

    function pageHtml(inner, title, student, idx, total) {
        var school = trim(SCHOOL);
        var head = idx === 1 ? '' :
            '<div class="ghead"><span>' + esc(title) + '</span><span>' + esc(trim(student)) + '</span></div>';
        return '<div class="gpage">' + head +
            '<div class="gbody">' + inner + '</div>' +
            '<div class="gfoot"><span>' + esc(school) + '</span><span>صفحة ' + ar(idx) + ' من ' + ar(total) + '</span></div>' +
            '</div>';
    }

    function buildPages(r) {
        var bp = paginate(bodyBlocks(r));
        var sp = paginate(sourceBlocks(r));
        var all = bp.concat(sp);
        return all.map(function (pg, i) {
            return pageHtml(pg.map(function (b) { return blockNode(b).outerHTML; }).join(''), r.title, r.student, i + 1, all.length);
        });
    }

    /* ---------- PDF (نفس طريقة الموقع: صور الصفحات جوه ملف PDF) ---------- */
    var A4W = 595.28, A4H = 841.89;

    function cssAll() {
        var css = '';
        for (var i = 0; i < document.styleSheets.length; i++) {
            var rules;
            try { rules = document.styleSheets[i].cssRules; } catch (e) { continue; }
            if (!rules) continue;
            for (var j = 0; j < rules.length; j++) {
                if (rules[j].type === 3) continue;
                css += rules[j].cssText + '\n';
            }
        }
        return css;
    }
    function strBytes(s) {
        var n = s.length, out = new Uint8Array(n);
        for (var i = 0; i < n; i++) out[i] = s.charCodeAt(i) & 0xff;
        return out;
    }
    function b64ToBytes(b64) {
        var bin = atob(b64), n = bin.length, out = new Uint8Array(n);
        for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i);
        return out;
    }

    function renderJpeg(node, w, h, scale) {
        return new Promise(function (resolve, reject) {
            var css = cssAll();
            var html = '<div xmlns="http://www.w3.org/1999/xhtml"><style>' + css + '</style>' +
                '<style>.gpage{box-shadow:none !important;margin:0 !important}</style>' + node.outerHTML + '</div>';
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
                '<foreignObject width="100%" height="100%">' + html + '</foreignObject></svg>';
            var img = new Image();
            img.onload = function () {
                var c = document.createElement('canvas');
                c.width = Math.round(w * scale);
                c.height = Math.round(h * scale);
                var ctx = c.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, c.width, c.height);
                ctx.drawImage(img, 0, 0, c.width, c.height);
                var url = c.toDataURL('image/jpeg', 0.9);
                resolve({ w: c.width, h: c.height, data: b64ToBytes(url.split(',')[1]) });
            };
            img.onerror = function () { reject(new Error('render failed')); };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        });
    }

    function pdfFromImages(images) {
        var parts = [], pos = 0, offsets = [];
        function put(x) {
            var b = (typeof x === 'string') ? strBytes(x) : x;
            parts.push(b);
            pos += b.length;
        }
        function obj(num, body) { offsets[num] = pos; put(num + ' 0 obj\n' + body + '\nendobj\n'); }
        function objStream(num, dict, bytes) {
            offsets[num] = pos;
            put(num + ' 0 obj\n' + dict + '\nstream\n');
            put(bytes);
            put('\nendstream\nendobj\n');
        }
        put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
        var n = images.length, kids = [], i;
        for (i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        obj(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>');
        for (i = 0; i < n; i++) {
            var im = images[i], pnum = 3 + i * 3, cnum = pnum + 1, inum = pnum + 2;
            obj(pnum, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + A4W + ' ' + A4H + '] ' +
                '/Resources << /XObject << /Im0 ' + inum + ' 0 R >> >> /Contents ' + cnum + ' 0 R >>');
            var content = 'q ' + A4W + ' 0 0 ' + A4H + ' 0 0 cm /Im0 Do Q';
            objStream(cnum, '<< /Length ' + content.length + ' >>', strBytes(content));
            objStream(inum, '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
                ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.data.length + ' >>', im.data);
        }
        var total = 3 + n * 3, xrefPos = pos;
        var xref = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
        for (i = 1; i < total; i++) xref += ('0000000000' + (offsets[i] || 0)).slice(-10) + ' 00000 n \n';
        put(xref);
        put('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');
        var out = new Uint8Array(pos), at = 0;
        parts.forEach(function (b) { out.set(b, at); at += b.length; });
        return out;
    }

    function makePdf(r, btn) {
        var old = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = 'بجهز الـPDF…'; }
        var pr = progress('بيتجهز ملف PDF…');
        var pages = buildPages(r);
        var holder = document.createElement('div');
        holder.style.cssText = 'position:fixed;top:-60000px;left:0;width:' + PW + 'px;visibility:hidden;';
        holder.innerHTML = pages.join('');
        document.body.appendChild(holder);
        var nodes = Array.prototype.slice.call(holder.children);
        var imgs = [];
        var chain = Promise.resolve();
        nodes.forEach(function (node, i) {
            chain = chain.then(function () {
                pr.set('بيتجهز ملف PDF — صفحة ' + ar(i + 1) + ' من ' + ar(nodes.length) + '…');
                return renderJpeg(node, PW, PH, 2).then(function (im) { imgs.push(im); });
            });
        });
        chain.then(function () {
            var bytes = pdfFromImages(imgs);
            var name = ('بحث-' + (trim(r.student) || 'طالب') + '-' + (trim(r.point) || '').slice(0, 24)).replace(/[\\/:*?"<>|\s]+/g, '-') + '.pdf';
            var blob = new Blob([bytes], { type: 'application/pdf' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; a.download = name; a.rel = 'noopener';
            document.body.appendChild(a);
            a.click();
            setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 5000);
            pr.remove();
            if (btn) { btn.disabled = false; btn.textContent = 'اتحمّل ✓'; setTimeout(function () { btn.textContent = old; }, 2600); }
            bot('الملف اتحمّل ✓ لو مش لاقيه، بص في مجلد التنزيلات على التليفون.');
        }).catch(function () {
            pr.remove();
            if (btn) { btn.disabled = false; btn.textContent = old; }
            err('حصلت مشكلة في توليد الـPDF. جرّب تاني، أو استخدم «نسخ النص».');
        }).then(function () {
            if (holder.parentNode) holder.parentNode.removeChild(holder);
        });
    }

    /* ---------- ابدأ ---------- */
    function boot() { build(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();

    window.Memo = { open: function () { toggle(true); }, form: openForm, api: API };
})();
