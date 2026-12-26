/**
 * i18n — طبقة اللغات
 *
 * العربية هي الأصل: كل نصّ مكتوب في الترميز عربياً. فإن أخفقت جافاسكربت
 * أو عُطّلت بقي الموقع عربياً كاملاً وصحيحاً — لا صفحة نصفها مفاتيح.
 *
 * الإنجليزية لغة المحور: نصوص الواجهة تحمل نسختها الإنجليزية في السمة
 * data-en بجانب العربية، وقاموس كل لغة أخرى (i18n/<lang>.json) مفهرس
 * بالنصّ الإنجليزي نفسه. فكل نصّ واجهة له مفتاح واحد في كل اللغات.
 *
 * السمات التي تقرؤها هذه الطبقة:
 *   data-en / data-en-label / data-en-content   نصّ واجهة / aria-label / content
 *   data-tr="<id>:<field>" [data-tr-fmt]         حقل محتوى (عنوان، ملخّص)
 *   data-k                                       كتلة من متن مقال أو مشروع
 *   data-rt [data-rt-short]                      زمن القراءة بالدقائق
 *   data-date (على <time datetime>)              تاريخ
 *   data-num                                     عدد
 *   data-counts="<مقالات>,<مشاريع>"              عدّاد صفحة الموضوع
 *
 * القيمتان الخاصّتان في القاموس:
 *   "@ar"  يبقى النصّ العربي الأصلي (الاسم في الأردية مثلاً)
 *   "@en"  يبقى النصّ الإنجليزي بخطّه اللاتيني (الاسم في الصينية مثلاً)
 *
 * الملفات:  i18n/<lang>.json       { ui: {English: نصّ}, items: {id: {title, summary, description}} }
 *           i18n/<lang>/<id>.json  { بصمة الكتلة: ترميزها مترجماً } — انظر .github/scripts/lib/i18n-keys.js
 */
(function () {
    'use strict';

    const KEY = 'alzobaidi:lang';
    const CACHE = 'alzobaidi:i18n:';
    const HINTED = 'alzobaidi:lang-hint';

    /* الترتيب ترتيب القائمة: العربية ثم الإنجليزية ثم البقية بحجم قرّائها.
       html: قيمة السمة lang · locale: للتواريخ والأعداد · hint: عرض اللغة
       على زائر متصفّحه بها، في أول زيارة. */
    const LANGS = [
        { code: 'ar', name: 'العربية', html: 'ar', dir: 'rtl', locale: 'ar-SA-u-ca-gregory', hint: 'اقرأ بالعربية' },
        { code: 'en', name: 'English', html: 'en', dir: 'ltr', locale: 'en-GB', hint: 'Read in English' },
        { code: 'fr', name: 'Français', html: 'fr', dir: 'ltr', locale: 'fr-FR', hint: 'Lire en français' },
        { code: 'es', name: 'Español', html: 'es', dir: 'ltr', locale: 'es-ES', hint: 'Leer en español' },
        { code: 'de', name: 'Deutsch', html: 'de', dir: 'ltr', locale: 'de-DE', hint: 'Auf Deutsch lesen' },
        { code: 'pt', name: 'Português', html: 'pt', dir: 'ltr', locale: 'pt-BR', hint: 'Ler em português' },
        { code: 'tr', name: 'Türkçe', html: 'tr', dir: 'ltr', locale: 'tr-TR', hint: 'Türkçe oku' },
        { code: 'ru', name: 'Русский', html: 'ru', dir: 'ltr', locale: 'ru-RU', hint: 'Читать на русском' },
        { code: 'zh', name: '中文', html: 'zh-Hans', dir: 'ltr', locale: 'zh-CN', hint: '用中文阅读' },
        { code: 'ja', name: '日本語', html: 'ja', dir: 'ltr', locale: 'ja-JP', hint: '日本語で読む' },
        { code: 'hi', name: 'हिन्दी', html: 'hi', dir: 'ltr', locale: 'hi-IN', hint: 'हिन्दी में पढ़ें' },
        { code: 'bn', name: 'বাংলা', html: 'bn', dir: 'ltr', locale: 'bn-BD', hint: 'বাংলায় পড়ুন' },
        { code: 'ur', name: 'اردو', html: 'ur', dir: 'rtl', locale: 'ur-PK', hint: 'اردو میں پڑھیں' },
        { code: 'id', name: 'Bahasa Indonesia', html: 'id', dir: 'ltr', locale: 'id-ID', hint: 'Baca dalam Bahasa Indonesia' }
    ];
    const BY = Object.fromEntries(LANGS.map((l) => [l.code, l]));
    const de = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

    /* باعث التحديث من رابط هذا الملف نفسه (‎?v=rNN): القاموس يتجدّد معه */
    const VER = (() => {
        const src = (document.currentScript && document.currentScript.src) || '';
        const m = src.match(/[?&]v=([^&#]+)/);
        return m ? m[1] : 'dev';
    })();

    /* ── الحالة ─────────────────────────────────────────────────────────── */
    const codeOf = (htmlLang) => {
        const base = String(htmlLang || 'ar').toLowerCase().split('-')[0];
        return BY[base] ? base : 'ar';
    };
    let lang = codeOf(de.lang);
    let dict = { ui: {}, items: {} };
    const dicts = {};                      // code → قاموس محمَّل

    const store = {
        get(k) { try { return localStorage.getItem(k); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch { /* وضع خاص أو امتلاء — تجاهل */ } }
    };

    /* ── القاموس: من الذاكرة المحلّية فوراً، ومن الشبكة إن تقادم ────────── */
    function cached(code) {
        const raw = store.get(CACHE + code);
        if (!raw) return null;
        try { return JSON.parse(raw); } catch { return null; }
    }

    async function fetchJson(url) {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
    }

    /** يُرجع القاموس فوراً إن وُجد بنسخته الحالية، وإلا يجلبه */
    async function loadDict(code) {
        if (code === 'ar') return { ui: {}, items: {} };
        if (dicts[code]) return dicts[code];
        const c = cached(code);
        if (c && c.v === VER && c.d) return (dicts[code] = c.d);
        try {
            const d = await fetchJson(`/i18n/${code}.json?v=${VER}`);
            dicts[code] = { ui: d.ui || {}, items: d.items || {} };
            store.set(CACHE + code, JSON.stringify({ v: VER, d: dicts[code] }));
            return dicts[code];
        } catch (e) {
            // قاموس قديم خير من لا شيء؛ ولا شيء يعني الإنجليزية احتياطاً
            return (dicts[code] = (c && c.d) || { ui: {}, items: {} });
        }
    }

    /* ── الدوالّ ───────────────────────────────────────────────────────── */
    const meta = () => BY[lang];
    const plural = (n) => {
        try { return new Intl.PluralRules(meta().locale).select(Number(n)); } catch { return 'other'; }
    };

    /* الأرقام بأشكال اللغة حيث هي المعتادة في كتابتها (والتاريخ من Intl يتبعها):
       العربية بالهندية، والبنغالية بأرقامها. البقية باللاتينية. */
    const DIGITS = { ar: '٠١٢٣٤٥٦٧٨٩', bn: '০১২৩৪৫৬৭৮৯' };
    function num(value) {
        const s = String(value);
        const set = DIGITS[lang];
        return set ? s.replace(/\d/g, (d) => set[d]) : s;
    }

    /** نصّ واجهة: العربية كما هي، والإنجليزية كما هي، والبقية من القاموس */
    function t(ar, en) {
        if (lang === 'ar') return ar;
        if (lang === 'en' || en == null) return en == null ? ar : en;
        const v = dict.ui[en];
        if (v === '@ar') return ar;
        if (v == null || v === '@en') return en;
        return typeof v === 'string' ? v : (v.other || en);
    }

    /**
     * قالب بمتغيّرات {n} {name}…، والجمع حسب قواعد اللغة (Intl.PluralRules).
     * en: نصّ أو {one, other}؛ مفتاح القاموس هو en.other.
     */
    function f(ar, en, vars = {}) {
        let tpl;
        if (lang === 'ar' && ar != null) {
            tpl = ar;
        } else {
            const key = typeof en === 'string' ? en : en.other;
            const v = lang === 'en' ? en : (dict.ui[key] != null && dict.ui[key] !== '@en' ? dict.ui[key] : en);
            tpl = typeof v === 'string' ? v : (v[plural(vars.n)] || v.other);
        }
        return tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars
            ? (typeof vars[k] === 'number' ? num(vars[k]) : vars[k]) : ''));
    }

    function list(parts) {
        if (lang === 'ar') return parts.join(' و');
        try { return new Intl.ListFormat(meta().locale, { type: 'conjunction' }).format(parts); }
        catch { return parts.join(', '); }
    }

    function readTime(minutes, withWord = true) {
        const n = Number(minutes) || 5;
        if (lang === 'ar') {
            const ar = num(n);
            const tail = withWord ? ' قراءة' : '';
            if (n === 1) return 'دقيقة' + tail;
            if (n === 2) return 'دقيقتان' + tail;
            if (n <= 10) return `${ar} دقائق${tail}`;
            return `${ar} دقيقة${tail}`;
        }
        return f(null, withWord ? '{n} min read' : '{n} min', { n });
    }

    /* التقويم ميلادي في كل اللغات: المصدر تواريخ ISO ميلادية، وar-SA وحدها
       تتخلّف إلى الهجري إن لم يُطلب الميلادي صراحة. */
    function date(dateString) {
        if (!dateString) return '';
        const d = new Date(dateString);
        if (isNaN(d)) return '';
        const opts = { year: 'numeric', month: 'long', day: 'numeric' };
        try { return d.toLocaleDateString(meta().locale, opts); }
        catch { return d.toLocaleDateString(meta().html); }
    }

    /** حقل محتوى مترجم، أو الأصل */
    function item(id, field, fallback) {
        if (lang === 'ar') return fallback;
        const it = dict.items[id];
        return (it && it[field]) || fallback;
    }

    /* ── التبديل في الصفحة ─────────────────────────────────────────────── */
    /* الأصل يُلتقط مرّة واحدة عند أول تبديل، ترميزاً لا نصّاً: بعض العناصر
       تحمل ترميزاً له معنى — الاسم في الهيرو فيه <span class="swash">. */
    const original = new WeakMap();
    function keep(el) {
        if (!original.has(el)) {
            original.set(el, {
                html: el.innerHTML,
                lang: el.getAttribute('lang'),
                dir: el.getAttribute('dir')
            });
        }
        return original.get(el);
    }
    function setAttr(el, name, value) {
        if (value == null) el.removeAttribute(name);
        else el.setAttribute(name, value);
    }
    function restore(el) {
        const o = keep(el);
        if (el.innerHTML !== o.html) el.innerHTML = o.html;
        setAttr(el, 'lang', o.lang);
        setAttr(el, 'dir', o.dir);
    }
    /** نصّ بلغة غير لغة الصفحة يُعلَّم بلغته: خطّه وتتبّعه وقراءته الصوتية */
    function write(el, text, islandLang) {
        const o = keep(el);
        el.textContent = text;
        setAttr(el, 'lang', islandLang || o.lang);
        setAttr(el, 'dir', o.dir);
    }

    /* data-en-fmt: قالب ثابت يُصبّ فيه النصّ المترجم («{} | الاسم» في العناوين) */
    function swapText(el) {
        if (lang === 'ar') return restore(el);
        const en = el.dataset.en;
        const fmt = el.dataset.enFmt;
        const put = (text, island) => write(el, fmt ? fmt.replace('{}', text) : text, fmt ? undefined : island);
        if (lang === 'en') return put(en);
        const v = dict.ui[en];
        if (v === '@ar') { restore(el); el.setAttribute('lang', 'ar'); return; }
        // نصّ بلا حروف (أرقام الخطوات «01») لا يحتاج ترجمة ولا جزيرة لغوية
        if (v == null && !/\p{L}/u.test(en)) return put(en);
        if (v == null || v === '@en') return put(en, 'en');
        put(typeof v === 'string' ? v : (v.other || en));
    }

    function swapAttr(el, attr, data, store) {
        if (el.dataset[store] === undefined) el.dataset[store] = el.getAttribute(attr) || '';
        const ar = el.dataset[store];
        const en = el.dataset[data];
        el.setAttribute(attr, t(ar, en));
    }

    function swapItem(el) {
        const [id, field] = el.dataset.tr.split(':');
        const o = keep(el);
        const v = lang === 'ar' ? null : (dict.items[id] && dict.items[id][field]);
        if (!v) {
            restore(el);
            // عنوان لم يُترجَم بعدُ يبقى عربياً، بخطّه العربي
            if (lang !== 'ar') el.setAttribute('lang', 'ar');
        } else {
            write(el, el.dataset.trFmt ? el.dataset.trFmt.replace('{}', v) : v);
        }
        return o;
    }

    function swapFormats(root) {
        root.querySelectorAll('[data-rt]').forEach((el) => {
            el.textContent = readTime(el.dataset.rt, !('rtShort' in el.dataset));
        });
        root.querySelectorAll('time[data-date]').forEach((el) => {
            el.textContent = date(el.getAttribute('datetime'));
        });
        root.querySelectorAll('[data-num]').forEach((el) => {
            el.textContent = num(el.dataset.num);
        });
        root.querySelectorAll('[data-counts]').forEach((el) => {
            if (lang === 'ar') return restore(el);
            keep(el);
            const [a, p] = el.dataset.counts.split(',').map(Number);
            const parts = [];
            if (a) parts.push(f(null, { one: '{n} article', other: '{n} articles' }, { n: a }));
            if (p) parts.push(f(null, { one: '{n} project', other: '{n} projects' }, { n: p }));
            el.textContent = f(null, '{list} in this topic', { list: list(parts) });
        });
    }

    function swap(root = document) {
        root.querySelectorAll('[data-en]').forEach(swapText);
        root.querySelectorAll('[data-en-label]').forEach((el) => swapAttr(el, 'aria-label', 'enLabel', 'arLabel'));
        root.querySelectorAll('[data-en-content]').forEach((el) => swapAttr(el, 'content', 'enContent', 'arContent'));
        root.querySelectorAll('[data-tr]').forEach(swapItem);
        swapFormats(root);
    }

    /* ── المتن: كتل المقال والمشروع ─────────────────────────────────────
       المتن ثقيل فيُجلب لصفحته وحدها. الكتلة التي لا ترجمة لها (عُدّلت
       في Notion بعد آخر ترجمة) تبقى عربيةً باتجاهها، وبقية المتن مترجمة. */
    const bodies = {};
    function clean(html) {
        const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
        doc.querySelectorAll('script, style, iframe, object, embed').forEach((n) => n.remove());
        doc.querySelectorAll('*').forEach((el) => {
            [...el.attributes].forEach((a) => {
                const n = a.name.toLowerCase();
                if (n.startsWith('on') || ((n === 'href' || n === 'src')
                    && /^\s*(javascript|data:text\/html|vbscript):/i.test(a.value))) el.removeAttribute(a.name);
            });
        });
        return doc.body.innerHTML;
    }

    async function swapBody() {
        const shell = document.querySelector('article[data-static="1"][data-id]');
        if (!shell) return;
        const id = shell.dataset.id;
        const blocks = [...shell.querySelectorAll('[data-k]')];
        /* من الهيكل تُحفظ سمتا اللغة والاتجاه وحدهما — لا ترميزه: لقطة
           innerHTML كانت تُرجع العنوان بلغة سابقة وتُبطل مراجع العناصر */
        if (!('baseLang' in shell.dataset)) {
            shell.dataset.baseLang = shell.getAttribute('lang') || '';
            shell.dataset.baseDir = shell.getAttribute('dir') || '';
        }
        const base = { lang: shell.dataset.baseLang || null, dir: shell.dataset.baseDir || null };
        const note = shell.querySelector('.i18n-note');
        const L = lang;

        if (L === 'ar') {
            blocks.forEach(restore);
            setAttr(shell, 'lang', base.lang);
            setAttr(shell, 'dir', base.dir);
            if (note) note.remove();
            return;
        }

        let map = bodies[L + id];
        if (map === undefined) {
            try { map = await fetchJson(`/i18n/${L}/${encodeURIComponent(id)}.json?v=${VER}`); }
            catch { map = null; }
            bodies[L + id] = map;
        }
        if (L !== lang) return;                 // تبدّلت اللغة أثناء الجلب

        const m = BY[L];
        if (!map) {
            // لا ترجمة لهذا المتن بعدُ: يبقى عربياً كاملاً، ويُقال ذلك بلغة القارئ
            blocks.forEach(restore);
            setAttr(shell, 'lang', base.lang);
            setAttr(shell, 'dir', base.dir);
            const text = t('', 'This piece is available in Arabic only for now.');
            if (note) {
                note.textContent = text;
                note.setAttribute('lang', m.html);
            } else {
                const p = document.createElement('p');
                p.className = 'i18n-note';
                p.setAttribute('lang', m.html);
                p.setAttribute('dir', m.dir);
                p.textContent = text;
                const body = shell.querySelector('.article-body');
                if (body) body.prepend(p);
            }
            return;
        }

        if (note) note.remove();
        shell.setAttribute('lang', m.html);
        shell.setAttribute('dir', m.dir);
        blocks.forEach((b) => {
            const o = keep(b);
            const v = map[b.dataset.k];
            // "@ar": الكتلة تبقى بأصلها العربي عمداً (بيت شعر في الأردية مثلاً)
            if (v && v !== '@ar') {
                b.innerHTML = clean(v);
                setAttr(b, 'lang', o.lang);
                setAttr(b, 'dir', o.dir);
            } else {
                b.innerHTML = o.html;
                b.setAttribute('lang', 'ar');
                b.setAttribute('dir', 'rtl');
            }
        });
    }

    /* ── التطبيق ───────────────────────────────────────────────────────── */
    function setRoot(code) {
        const m = BY[code];
        de.lang = m.html;
        de.dir = m.dir;
    }

    function announce() {
        document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
    }

    /* صورة الواجهة بزيّ أهل اللغة (الرئيسية وحدها). كلّها في إطارٍ واحد
       (760×1104) بشفافية نظيفة، فلا تتغيّر إلا الصورة. العربية بمقاسيها كما في
       index.html، والأردية تشارك البنغالية صورتها. */
    const PORTRAITS = { en: 'en', fr: 'fr', es: 'es', de: 'de', pt: 'pt', tr: 'tr', ru: 'ru', zh: 'zh',
        ja: 'ja', hi: 'hi', bn: 'bn', ur: 'bn', id: 'id' };
    const AR_PORTRAIT = {
        srcset: 'assets/images/hero/portrait/ar-640.webp 640w, assets/images/hero/portrait/ar.webp 760w',
        sizes: '(min-width: 64rem) clamp(256px, 25.4vw, 366px), (min-width: 37.5rem) min(276px, calc(50.4vw - 11px)), min(197px, calc(49.3vw - 9px))',
        src: 'assets/images/hero/portrait/ar.jpg'
    };
    function portraitFor(code) {
        if (!PORTRAITS[code]) return AR_PORTRAIT;
        const u = `assets/images/hero/portrait/${PORTRAITS[code]}.webp`;
        return { srcset: u, sizes: '', src: u };
    }
    function setPortrait(code) {
        const pic = document.querySelector('.hero-bust picture');
        if (!pic) return;
        const p = portraitFor(code), source = pic.querySelector('source'), img = pic.querySelector('img');
        if (source.getAttribute('srcset') === p.srcset) return;
        if (p.sizes) source.setAttribute('sizes', p.sizes); else source.removeAttribute('sizes');
        source.srcset = p.srcset;
        img.src = p.src;
    }
    /** تُجلب الصورة وتُفكّ قبل التبديل، فلا تظهر فارغةً لحظة الانتقال */
    function preloadPortrait(code) {
        if (!document.querySelector('.hero-bust picture')) return Promise.resolve();
        const p = portraitFor(code), im = new Image();
        if (p.sizes) { im.sizes = p.sizes; im.srcset = p.srcset; }   // يختار المقاس كما ستختاره الصفحة
        im.src = p.src;
        return im.decode().catch(() => {});
    }

    function apply(code) {
        lang = code;
        setPortrait(code);
        dict = code === 'ar' ? { ui: {}, items: {} } : (dicts[code] || { ui: {}, items: {} });
        setRoot(code);
        swap(document);
        syncMenu();
    }

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const withTimeout = (p, ms) => Promise.race([p, wait(ms)]);
    let switching = 0;

    /** اختيار القارئ: تلاشٍ قصير يستر إعادة تدفّق النصّ، ثم اللغة الجديدة */
    async function choose(code) {
        if (!BY[code] || code === lang) return;
        const ticket = ++switching;
        store.set(KEY, code);
        if (btn) btn.classList.add('is-busy');
        await Promise.all([loadDict(code), withTimeout(preloadPortrait(code), 1500)]);
        if (btn) btn.classList.remove('is-busy');
        if (ticket !== switching) return;

        const animate = !reduce.matches;
        if (animate) {
            de.classList.add('i18n-fade');
            await wait(170);
        }
        apply(code);
        // شارة اللغة على الكرة تُطلّ من جديد بحرف اللغة المختارة ولونها
        if (btn && animate) {
            btn.classList.remove('is-new');
            void btn.offsetWidth;
            btn.classList.add('is-new');
        }
        await withTimeout(swapBody(), 1800);
        announce();
        if (animate) requestAnimationFrame(() => requestAnimationFrame(() => de.classList.remove('i18n-fade')));
    }

    /* ── القائمة ───────────────────────────────────────────────────────── */
    let btn = null, menu = null, open = false;

    /* مدارات كل لغة: صدى الشعار لا الشعار نفسه — كوكبٌ صغير يحمل حرفاً من
       أبجدية اللغة، تدور خلفه ثلاثة مدارات مائلة: الأقرب متصل، والأوسعان
       منقطعان، وقمرٌ صغير عند الأبعد. المدارات كلها خلف القرص فلا تعبر الحرف. الألوان من CSS (--o1/--o2/--o3) لكل لغة. */
    const GLYPH = { ar: 'ع', en: 'En', fr: 'Fr', es: 'Es', de: 'De', pt: 'Pt', tr: 'Tr',
        ru: 'Ру', zh: '中', ja: 'あ', hi: 'हि', bn: 'বা', ur: 'ار', id: 'Id' };
    const ORB = '<svg class="orb" viewBox="-26 -22 52 44" aria-hidden="true" focusable="false"><g class="orb-rings">'
        + '<ellipse class="orb-r3" rx="25" ry="13.5" transform="rotate(-24)" pathLength="100"/>'
        + '<ellipse class="orb-r2" rx="22" ry="10.5" transform="rotate(-24)" pathLength="100"/>'
        + '<ellipse class="orb-r1" rx="18.5" ry="7.8" transform="rotate(-24)"/>'
        + '<circle class="orb-moon" cx="10.7" cy="-16" r="1.4"/></g>'
        + '<circle class="orb-disc" r="12.5"/></svg>';
    const orb = (l) => `<span class="lang-orb" data-orb="${l.code}" aria-hidden="true">${ORB}`
        + `<span class="lang-orb-glyph" lang="${l.html}" dir="${l.dir}">${GLYPH[l.code]}</span></span>`;

    function displayName(code) {
        try {
            const names = new Intl.DisplayNames([meta().locale], { type: 'language' });
            const n = names.of(BY[code].html === 'zh-Hans' ? 'zh-Hans' : code);
            return n && n !== code ? n : '';
        } catch { return ''; }
    }

    function buildMenu() {
        btn = document.querySelector('[data-lang-menu]');
        if (!btn) return;

        // الزرّ والقائمة في غلاف واحد: القائمة تتموضع نسبةً إليه
        const wrap = document.createElement('div');
        wrap.className = 'lang-switch';
        btn.parentNode.insertBefore(wrap, btn);
        wrap.appendChild(btn);

        menu = document.createElement('div');
        menu.className = 'lang-menu';
        menu.id = 'langMenu';
        menu.setAttribute('role', 'menu');
        menu.tabIndex = -1;
        menu.innerHTML = `<p class="lang-menu-title" aria-hidden="true"></p><div class="lang-menu-grid">${
            LANGS.map((l) => `<button type="button" class="lang-opt" role="menuitemradio" aria-checked="false"
                data-lang="${l.code}" data-orb="${l.code}" tabindex="-1">${orb(l)}<span class="lang-opt-text"><span class="lang-opt-name" lang="${l.html}" dir="${l.dir}">${l.name}</span><span class="lang-opt-sub"></span></span></button>`).join('')
        }</div>`;
        wrap.appendChild(menu);
        btn.setAttribute('aria-controls', 'langMenu');

        btn.addEventListener('click', (e) => {
            e.preventDefault();
            // على الجوال ورقة من أسفل الشاشة؛ على الحاسوب القائمة المنسدلة
            if (PHONE.matches) return openSheet();
            toggleMenu(!open, { focus: e.detail === 0 ? 'current' : 'menu' });
        });
        btn.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                if (PHONE.matches) return openSheet();
                toggleMenu(true, { focus: 'current' });
            }
        });
        menu.addEventListener('click', (e) => {
            const opt = e.target.closest('.lang-opt');
            if (!opt) return;
            toggleMenu(false, { restore: true });
            choose(opt.dataset.lang);
        });
        menu.addEventListener('keydown', onMenuKey);
        document.addEventListener('pointerdown', (e) => {
            if (open && !wrap.contains(e.target)) toggleMenu(false);
        }, true);
        document.addEventListener('keydown', (e) => {
            if (open && e.key === 'Escape') { e.preventDefault(); toggleMenu(false, { restore: true }); }
        });
        window.addEventListener('pageshow', () => toggleMenu(false));
        syncMenu();
    }

    function options() { return menu ? [...menu.querySelectorAll('.lang-opt')] : []; }

    function toggleMenu(next, { focus, restore: back } = {}) {
        if (!menu || next === open) return;
        open = next;
        hideHint();
        menu.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', String(open));
        if (open) {
            const opts = options();
            const current = opts.find((o) => o.dataset.lang === lang) || opts[0];
            // بالفأرة يُركَّز على القائمة نفسها بلا حلقة؛ بلوحة المفاتيح على اللغة الحالية
            requestAnimationFrame(() => (focus === 'current' ? current : menu).focus({ preventScroll: true }));
        } else if (back) {
            btn.focus({ preventScroll: true });
        }
    }

    /* الشبكة عمودان: أعلى/أسفل صفّاً، ويمين/يسار خانةً بحسب اتجاه الصفحة */
    function onMenuKey(e) {
        const opts = options();
        let i = opts.indexOf(document.activeElement);
        const rtl = de.dir === 'rtl';
        const step = { ArrowDown: 2, ArrowUp: -2, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
        if (step) {
            e.preventDefault();
            i = i < 0 ? 0 : Math.min(opts.length - 1, Math.max(0, i + step));
            opts[i].focus();
        } else if (e.key === 'Home' || e.key === 'End') {
            e.preventDefault();
            opts[e.key === 'Home' ? 0 : opts.length - 1].focus();
        } else if (e.key === 'Tab') {
            toggleMenu(false);
        }
    }

    function syncMenu() {
        if (!btn) return;
        syncSheet();
        const label = t('اللغة', 'Language');
        const full = lang === 'en' ? label : `${label} · Language`;
        btn.setAttribute('aria-label', full);
        btn.setAttribute('title', full);
        if (!menu) return;
        menu.setAttribute('aria-label', full);
        const title = menu.querySelector('.lang-menu-title');
        title.textContent = label;
        title.setAttribute('lang', meta().html);
        options().forEach((o) => {
            const on = o.dataset.lang === lang;
            o.setAttribute('aria-checked', String(on));
            const sub = o.querySelector('.lang-opt-sub');
            const name = on ? '' : displayName(o.dataset.lang);
            sub.textContent = name;
            sub.setAttribute('lang', meta().html);
            sub.hidden = !name;
        });
    }


    /* ── ورقة الجوال ───────────────────────────────────────────────────────
       على شاشة الهاتف تصعد ورقة من أسفل الشاشة فوق خلفية معتمة ضبابية:
       كل لغة في سطر بارتفاع 60px، باسمها بخطّها وكتابتها، وعلامة بحرف من
       أبجديتها، والحالية باللازورد. تُغلق بالسحب للأسفل أو بلمس الخلفية أو
       Esc أو زرّ الإغلاق. التركيز محبوس داخلها، والصفحة خلفها لا تتمرّر
       ولا تُقرأ (inert). تُبنى عند أول فتح وتُلحق بـ body: داخل النافبار
       كان backdrop-filter يقصّ ما هو fixed في سفاري. */
    const PHONE = window.matchMedia('(max-width: 48rem)');
    const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    let sheet = null, sheetOpen = false, sheetReturn = null, sheetTimer = 0;

    function buildSheet() {
        sheet = document.createElement('div');
        sheet.className = 'lang-sheet';
        sheet.hidden = true;
        sheet.innerHTML = `<div class="lang-sheet-backdrop"></div>
            <div class="lang-sheet-panel" role="dialog" aria-modal="true" aria-labelledby="langSheetTitle">
                <div class="lang-sheet-head">
                    <span class="lang-sheet-grip" aria-hidden="true"></span>
                    <img class="lang-sheet-mark" src="/assets/logos/mark-20.webp" alt="" width="132" height="107" decoding="async">
                    <div class="lang-sheet-heading">
                        <h2 class="lang-sheet-title" id="langSheetTitle"></h2>
                        <p class="lang-sheet-sub" lang="en" dir="ltr">Language</p>
                    </div>
                    <button type="button" class="lang-sheet-close">${CLOSE_ICON}</button>
                </div>
                <div class="lang-sheet-list" role="radiogroup" aria-labelledby="langSheetTitle">${
                    LANGS.map((l, i) => `<button type="button" class="lang-row" role="radio" aria-checked="false" tabindex="-1" data-lang="${l.code}" data-orb="${l.code}" style="--i:${i}">
                        ${orb(l)}
                        <span class="lang-row-text">
                            <span class="lang-row-name" lang="${l.html}" dir="${l.dir}">${l.name}</span>
                            <span class="lang-row-sub"></span>
                        </span>
                        <svg class="lang-row-check" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7.2 12.4l3.2 3.2 6.4-6.9"/></svg>
                    </button>`).join('')
                }</div>
            </div>`;
        document.body.appendChild(sheet);

        const panel = sheet.querySelector('.lang-sheet-panel');
        sheet.querySelector('.lang-sheet-backdrop').addEventListener('click', () => closeSheet());
        sheet.querySelector('.lang-sheet-close').addEventListener('click', () => closeSheet());
        sheet.querySelector('.lang-sheet-list').addEventListener('click', (e) => {
            const row = e.target.closest('.lang-row');
            if (!row) return;
            pickRow(row.dataset.lang);
        });
        sheet.addEventListener('keydown', onSheetKey);
        dragToClose(panel, sheet.querySelector('.lang-sheet-head'));
        PHONE.addEventListener('change', () => { if (!PHONE.matches && sheetOpen) closeSheet({ instant: true }); });
        window.addEventListener('pageshow', () => { if (sheetOpen) closeSheet({ instant: true }); });
        syncSheet();
    }

    function rows() { return sheet ? [...sheet.querySelectorAll('.lang-row')] : []; }

    function syncSheet() {
        if (!sheet) return;
        const label = t('اللغة', 'Language');
        const title = sheet.querySelector('.lang-sheet-title');
        title.textContent = label;
        title.setAttribute('lang', meta().html);
        sheet.querySelector('.lang-sheet-sub').hidden = lang === 'en';
        const close = sheet.querySelector('.lang-sheet-close');
        close.setAttribute('aria-label', t('إغلاق', 'Close'));
        sheet.querySelector('.lang-sheet-panel').setAttribute('dir', meta().dir);
        rows().forEach((r) => {
            const on = r.dataset.lang === lang;
            r.setAttribute('aria-checked', String(on));
            r.tabIndex = on ? 0 : -1;
            const sub = r.querySelector('.lang-row-sub');
            const name = displayName(r.dataset.lang);
            sub.textContent = on ? t('اللغة الحالية', 'Current language') : name;
            sub.setAttribute('lang', meta().html);
        });
    }

    /* قفل التمرير بـ overflow لا بـ position:fixed: قائمة الجوال في main.js
       تستعمل الثاني وتُرجع التمرير عند إغلاقها، فلا يتنازعان على body */
    function lockScroll(on) {
        de.classList.toggle('lang-sheet-open', on);
        [...document.body.children].forEach((el) => {
            if (el === sheet || el.tagName === 'SCRIPT') return;
            el.inert = on;
        });
    }

    function openSheet() {
        if (!sheet) buildSheet();
        if (sheetOpen) return;
        hideHint();
        clearTimeout(sheetTimer);
        sheetOpen = true;
        sheetReturn = document.activeElement;
        syncSheet();
        sheet.hidden = false;
        lockScroll(true);
        btn.setAttribute('aria-expanded', 'true');
        // إطاران: يُرسم الوضع المغلق أولاً ثم يُفتح، فتعمل الحركة
        requestAnimationFrame(() => requestAnimationFrame(() => {
            sheet.classList.add('is-open');
            const current = rows().find((r) => r.dataset.lang === lang);
            if (current) {
                current.focus({ preventScroll: true });
                current.scrollIntoView({ block: 'nearest' });
            }
        }));
    }

    function closeSheet({ instant = false } = {}) {
        if (!sheet || !sheetOpen) return;
        sheetOpen = false;
        const panel = sheet.querySelector('.lang-sheet-panel');
        panel.style.transform = '';
        sheet.style.removeProperty('--drag');
        sheet.classList.remove('is-open', 'is-dragging');
        btn.setAttribute('aria-expanded', 'false');
        const done = () => {
            if (sheetOpen) return;
            sheet.hidden = true;
            lockScroll(false);
            if (sheetReturn && sheetReturn.focus) sheetReturn.focus({ preventScroll: true });
        };
        clearTimeout(sheetTimer);
        if (instant || reduce.matches) done();
        else sheetTimer = setTimeout(done, 320);
    }

    function pickRow(code) {
        // العلامة تنتقل فوراً تحت الإصبع، ثم تنزل الورقة ويتبدّل النصّ خلفها
        rows().forEach((r) => r.setAttribute('aria-checked', String(r.dataset.lang === code)));
        if (code === lang) return closeSheet();
        setTimeout(() => closeSheet(), reduce.matches ? 0 : 140);
        setTimeout(() => choose(code), reduce.matches ? 0 : 220);
    }

    function onSheetKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); return closeSheet(); }
        const list = rows();
        const i = list.indexOf(document.activeElement);
        if (i >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
            e.preventDefault();
            const n = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
                : Math.min(list.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)));
            list.forEach((r, k) => { r.tabIndex = k === n ? 0 : -1; });
            list[n].focus();
            return;
        }
        if (e.key === 'Tab') {
            // حبس التركيز: زرّ الإغلاق والسطر المركَّز وحدهما في دورة Tab
            const focusables = [sheet.querySelector('.lang-sheet-close'), list.find((r) => r.tabIndex === 0)].filter(Boolean);
            const k = focusables.indexOf(document.activeElement);
            e.preventDefault();
            focusables[(k + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length].focus();
        }
    }

    /* السحب للإغلاق من الرأس: الورقة تتبع الإصبع، والخلفية تصفو معها.
       الإفلات بعد ثلث الارتفاع أو بسرعة كافية يُغلق؛ وإلا ترتدّ بنابض.
       السحب للأعلى يُقاوَم (ربع المسافة) كمطّاط. */
    function dragToClose(panel, handle) {
        let y0 = 0, t0 = 0, dy = 0, lastY = 0, lastT = 0, v = 0, dragging = false;
        handle.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.lang-sheet-close') || e.button) return;
            dragging = true;
            y0 = lastY = e.clientY; t0 = lastT = performance.now(); dy = 0; v = 0;
            handle.setPointerCapture(e.pointerId);
            sheet.classList.add('is-dragging');
        });
        handle.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const now = performance.now();
            const raw = e.clientY - y0;
            dy = raw > 0 ? raw : raw * 0.25;
            v = (e.clientY - lastY) / Math.max(1, now - lastT);
            lastY = e.clientY; lastT = now;
            panel.style.transform = `translate3d(0, ${dy}px, 0)`;
            sheet.style.setProperty('--drag', String(Math.max(0, Math.min(1, dy / panel.offsetHeight))));
        });
        const end = () => {
            if (!dragging) return;
            dragging = false;
            sheet.classList.remove('is-dragging');
            const far = dy > panel.offsetHeight * 0.3;
            const flick = v > 0.55 && dy > 12;
            if (far || flick) return closeSheet();
            panel.style.transform = '';
            sheet.style.removeProperty('--drag');
        };
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
    }

    /* ── اقتراح أول زيارة ───────────────────────────────────────────────
       زائر متصفّحه بلغة نعرفها ولا عربية فيه: تظهر تحت الكرة لحظةً دعوةٌ
       بلغته هو. لا تبديل تلقائياً — محرّك البحث وقارئ عربيّ هاتفه
       بالإنجليزية يجب أن يريا الأصل. مرّة واحدة فقط. */
    let hint = null;
    function suggest() {
        if (!btn || store.get(KEY) || store.get(HINTED)) return;
        if (navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|headless/i.test(navigator.userAgent)) return;
        const prefs = (navigator.languages || [navigator.language || '']).map((l) => String(l).toLowerCase());
        if (prefs.some((l) => l.split('-')[0] === 'ar')) return;
        const code = prefs.map((l) => l.split('-')[0]).find((c) => BY[c] && c !== 'ar');
        if (!code) return;

        setTimeout(() => {
            if (open || store.get(KEY)) return;
            store.set(HINTED, '1');
            const m = BY[code];
            hint = document.createElement('div');
            hint.className = 'lang-hint';
            hint.setAttribute('role', 'status');
            hint.innerHTML = `<button type="button" class="lang-hint-go" lang="${m.html}" dir="${m.dir}"></button>`
                + '<button type="button" class="lang-hint-x" aria-label="Close"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>';
            hint.querySelector('.lang-hint-go').textContent = m.hint;
            hint.querySelector('.lang-hint-go').addEventListener('click', () => { hideHint(); choose(code); });
            hint.querySelector('.lang-hint-x').addEventListener('click', hideHint);
            btn.parentNode.appendChild(hint);
            requestAnimationFrame(() => requestAnimationFrame(() => hint && hint.classList.add('is-in')));
            setTimeout(hideHint, 12000);
        }, 1400);
    }
    function hideHint() {
        if (!hint) return;
        const h = hint;
        hint = null;
        h.classList.remove('is-in');
        setTimeout(() => h.remove(), 300);
    }

    /* ── الإقلاع ───────────────────────────────────────────────────────
       السكربت السطري في <head> ضبط lang/dir قبل الرسم. هنا: القاموس من
       الذاكرة إن وُجد فيُبدَّل النصّ قبل أول رسم، وإلا يُجلب ثم يُبدَّل
       ويُعلَن التبديل كي تعيد المولّدات بناء ما بنته. */
    let resolveReady;
    const ready = new Promise((r) => { resolveReady = r; });

    function init() {
        buildMenu();
        const code = lang;
        if (code === 'ar') {
            resolveReady();
            suggest();
            return;
        }
        const c = cached(code);
        if (c && c.d) {
            dicts[code] = c.d;
            apply(code);
        } else {
            apply(code);                    // نصوص data-en الإنجليزية فوراً
        }
        const body = swapBody();
        const fresh = !(c && c.v === VER);
        (fresh ? (delete dicts[code], loadDict(code)) : Promise.resolve(dicts[code]))
            .then(() => { if (lang === code) apply(code); })
            .then(() => withTimeout(body.then(swapBody), 1800))
            .finally(() => {
                de.classList.remove('i18n-wait');
                resolveReady();
                if (fresh) announce();
            });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    /* ── الواجهة البرمجية للملفات الأخرى ────────────────────────────────── */
    window.I18N = {
        get lang() { return lang; },
        get dir() { return BY[lang].dir; },
        get locale() { return BY[lang].locale; },
        LANGS,
        ready,
        t, f, num, list, readTime, date, item,
        set: choose,
        /** تُستدعى من المولّدات كي تُعيد البناء عند تبديل اللغة */
        onChange(fn) { document.addEventListener('langchange', fn); }
    };
})();
