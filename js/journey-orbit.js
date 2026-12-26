/**
 * مدارات «رحلة بناء الحل».
 *
 * خطٌّ واحد في تكوين القسم لا صورةٌ بجانبه: ضربة حبرٍ يتبدّل سُمكها كضربة
 * الشعار، تدخل من حافة الصفحة عند المشكلة، وترقّ وهي تصعد بالمراحل الأربع إلى
 * الأثر، ثم تلتفّ على نفسها مرّةً واحدة وتذوب. روح الشعار لا نسخةٌ منه.
 *
 *   • الحاسوب (≥60rem): المراحل تُزاح رأسياً لتقع على الخطّ (‎--lift).
 *   • اللوحي: الخطّ نفسه بين العنوان والقائمة، وتجلس عليه نقاط المراحل
 *     (‎--px/--py)؛ ولون كلٍّ منها لون رقمها في القائمة.
 *   • الجوال (<37.5rem): كوكبٌ بنقاط الهافتون يطلّ من حافة البداية، والخطّ
 *     مدارٌ حوله تجلس عليه المراحل، ونصّها ينزاح مع انحنائه (‎--in).
 *
 * الحساب كلّه بإحداثيات «منطقية» كأن الصفحة عربية (البداية يميناً)، وتُعكس
 * السينات عند الرسم في اللغات اليسارية. والقياس بـ offset* لا بالمستطيلات:
 * تلك تتأثّر بإزاحة الكشف المؤقّتة فيُرسم الخطّ بعيداً عن كواكبه.
 *
 * لا يُخفي محتوى: بلا هذا الملف لا خطّ، والقائمة سليمة.
 */
(function () {
    'use strict';

    const sec = document.getElementById('skills');
    const box = sec && sec.querySelector(':scope > .container');
    const svg = box && box.querySelector('.journey-path');
    if (!svg) return;

    const cards = [...sec.querySelectorAll('.stage-card')];
    const planets = cards.map((c) => c.querySelector('.stage-planet'));
    const title = sec.querySelector('.section-title');
    if (cards.length < 2 || planets.some((p) => !p) || !title) return;

    const wide = window.matchMedia('(min-width: 60rem)');
    const phone = window.matchMedia('(max-width: 37.49rem)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { PI, sin, cos, sqrt, min, max, hypot } = Math;
    let TILT = 12 * PI / 180;                  // الجوال أشدّ ميلاً: عرضه أقلّ
    const fx = (n) => n.toFixed(2);

    /* الضربة شكلٌ مملوء (السُّمك المتبدّل لا يقدر عليه stroke)، يكشفها قناعٌ
       هو خطّ منتصفها يُرسم من أوّله. بعد الكشف يُرفع القناع. */
    const NS = 'http://www.w3.org/2000/svg';
    const make = (tag, attrs, parent) => {
        const el = document.createElementNS(NS, tag);
        Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
        return parent.appendChild(el);
    };
    svg.textContent = '';
    let mask = null, wipe = null;
    if (!still) {
        mask = make('mask', { id: 'jpMask', maskUnits: 'userSpaceOnUse' }, svg);
        wipe = make('path', { class: 'jp-wipe', pathLength: 1 }, mask);
    }
    const ink = make('path', { class: 'jp-ink' }, svg);
    if (mask) ink.setAttribute('mask', 'url(#jpMask)');
    const sun = make('g', { class: 'jp-sun' }, svg);

    function at(el) {
        let x = 0, y = 0;
        for (let n = el; n && n !== box; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
        return [x, y];
    }

    // نهاية نصّ العنوان (لا صندوقه) بالإحداثيات المنطقية
    function titleEnd(W, rtl) {
        const r = document.createRange();
        r.selectNodeContents(title);
        const t = r.getBoundingClientRect(), b = box.getBoundingClientRect();
        return rtl ? t.left - b.left : W - (t.right - b.left);
    }

    // نقاط قطعٍ ناقص مائل: t=0 طرف البداية، و(0..π) نصفه الأسفل على الشاشة
    function arc(cx, cy, rx, ry, t0, t1, n) {
        const c = cos(TILT), s = sin(TILT), out = [];
        for (let k = 0; k <= n; k++) {
            const t = t0 + (t1 - t0) * k / n, x = rx * cos(t), y = ry * sin(t);
            out.push([cx + x * c - y * s, cy + x * s + y * c, t]);
        }
        return out;
    }

    function yOn(pts, x) {
        for (let k = 1; k < pts.length; k++) {
            const [x1, y1] = pts[k - 1], [x2, y2] = pts[k];
            if ((x - x1) * (x - x2) <= 0) return y1 + (x2 === x1 ? 0 : (x - x1) / (x2 - x1)) * (y2 - y1);
        }
        return pts[0][1];
    }

    // استيفاء ناعم بين عُقد [موضع، سُمك]
    function ramp(stops) {
        return (v) => {
            if (v <= stops[0][0]) return stops[0][1];
            for (let k = 1; k < stops.length; k++) {
                const [a, wa] = stops[k - 1], [b, wb] = stops[k];
                if (v <= b) { const u = (v - a) / (b - a); return wa + (wb - wa) * u * u * (3 - 2 * u); }
            }
            return stops[stops.length - 1][1];
        };
    }

    /* الخطّ كلّه قطعان ناقصان يلتقيان عند الطرف البعيد (t=π): الكبير يحمل
       المراحل، والصغير هو الالتفاف. نصف قطره الأصغر ry·√room، فيتساوى
       انحناؤهما عند اللقاء ولا تُرى وصلة. room: طول الالتفاف من طول الكبير. */
    function compose(cx, cy, rx, ry, room, scale) {
        const ax = cos(TILT), ay = sin(TILT);
        const T0 = -PI * 0.12, T1 = PI * 2.66, n = 640, pts = [];
        const ease = (u) => { const v = min(1, max(0, u)); return v * v * (3 - 2 * v); };
        const a2 = rx * room, b2 = ry * sqrt(room);
        for (let k = 0; k <= n; k++) {
            const t = T0 + (T1 - T0) * k / n, loop = t > PI;
            const x = loop ? a2 - rx + a2 * cos(t) : rx * cos(t);
            const y = (loop ? b2 * (1 - 0.2 * ease((t - PI) / (PI * 1.2))) : ry) * sin(t);
            pts.push([cx + x * ax - y * ay, cy + x * ay + y * ax, t]);
        }
        const z = (w) => max(w * scale, min(w, 1.3));
        return { pts, w: ramp([[T0, 0], [PI * 0.08, z(14)], [PI * 0.4, z(6)], [PI * 0.74, z(2.4)], [PI * 1.04, z(6)], [PI * 1.55, z(1.8)], [PI * 2.12, z(6)], [T1, 0.8]]) };
    }

    function desktop(W, rtl) {
        TILT = 12 * PI / 180;
        // كوكب كل مرحلة على زاوية بدايتها العليا
        const P = cards.map((c) => {
            const [x, y] = at(c);
            return [rtl ? x + c.offsetWidth : W - x, y - (parseFloat(getComputedStyle(c).marginBlockStart) || 0)];
        });
        const rx = W * 0.62, ry = W * 0.11, cx = W * 0.58;
        const low = arc(cx, 0, rx, ry, 0, PI, 360);
        const ys = P.map((p) => yOn(low, p[0]));
        const top = min(...ys), cy = P[0][1] - top;
        cards.forEach((c, i) => c.style.setProperty('--lift', fx(ys[i] - top) + 'px'));
        const reach = (titleEnd(W, rtl) - 56 - (cx - rx * cos(TILT))) / (2 * rx * cos(TILT));
        return compose(cx, cy, rx, ry, max(0.2, min(0.5, reach)), 1);
    }

    function compact(W, rtl) {
        TILT = 12 * PI / 180;
        const rx = W * 0.62, ry = W * 0.11, cx = W * 0.58;
        // الارتفاع محجوزٌ في CSS نسبةً من العرض (حشوة ‎.journey)
        const cy = at(cards[0].closest('.journey'))[1] + hypot(rx * sin(TILT), ry * cos(TILT)) + 4;
        const low = arc(cx, cy, rx, ry, 0, PI, 360);
        planets.forEach((p, i) => {
            const x = W * [0.97, 0.73, 0.49, 0.25][i], [ox, oy] = at(cards[i]);
            p.style.setProperty('--px', fx((rtl ? x : W - x) - ox) + 'px');
            p.style.setProperty('--py', fx(yOn(low, x) - oy) + 'px');
        });
        return compose(cx, cy, rx, ry, 0.5, 0.85);
    }

    /* الجوال: كوكبٌ يطلّ من حافة البداية، والمراحل تدور حوله. المدار قوسٌ
       يدخل من الحافة فوق المرحلة الأولى ويخرج منها تحت الأخيرة، والنصّ
       ينزاح مع انحنائه (‎--in) فيصير هو نفسه على المدار. */
    function orbiting(W, rtl) {
        const page = document.documentElement.clientWidth, edge = W + (page - W) / 2;
        const bulge = min(100, page * 0.256), rx = 230;
        const line = parseFloat(getComputedStyle(cards[0].querySelector('.stage-title')).lineHeight) || 28;
        // القوس يدخل من الحافة تحت العنوان مباشرةً ولا يلمسه، ومنه نصف قطره
        const enter = at(title)[1] + title.offsetHeight + 14, reach = sqrt(1 - (1 - bulge / rx) ** 2);
        TILT = 0;
        let o;
        // الإزاحة تغيّر التفاف الأسطر، والأسطر تغيّر مواضع المراحل: ثلاث دوراتٍ تكفي
        for (let pass = 0; pass < 3; pass++) {
            const rows = cards.map((c) => at(c.querySelector('.stage-title'))[1] + line / 2);
            const ends = cards.map((c) => at(c)[1] + c.offsetHeight);
            const y = rows[0] * 0.47 + rows[3] * 0.53;
            o = { x: edge - bulge + rx, y, ry: (y - enter) / reach };
            const side = arc(o.x, o.y, rx, o.ry, PI * 0.5, PI * 1.5, 480);
            cards.forEach((c, i) => {
                const on = side.reduce((m, q) => (Math.abs(q[1] - rows[i]) < Math.abs(m[1] - rows[i]) ? q : m));
                const beside = side.filter((q) => q[1] > rows[i] - line / 2 && q[1] < ends[i]).map((q) => q[0]);
                const [ox, oy] = at(c);
                c.style.setProperty('--in', fx(W - min(on[0] - 9, ...beside) + 13) + 'px');
                planets[i].style.setProperty('--px', fx((rtl ? on[0] : W - on[0]) - ox) + 'px');
                planets[i].style.setProperty('--py', fx(on[1] - oy) + 'px');
            });
        }
        halftone((x) => (rtl ? x : W - x), o.x + 25, o.y + 4, rx - 4, edge + 4);
        const T0 = PI * 1.72, T1 = PI * 0.28;
        return {
            pts: arc(o.x, o.y, rx, o.ry, T0, T1, 480),
            w: ramp([[T1, 9], [PI * 0.6, 7.5], [PI * 0.92, 3.6], [PI * 1.25, 1.8], [T0, 1]]),
        };
    }

    /* كرةٌ بنقاط الهافتون على شبكة ٤٥°: النقطة تكبر مع الظلّ وتتلاشى نحو
       الضوء. كل نقطةٍ قطعةُ مسارٍ طولها صفر وطرفها مستدير، والمتساوية في
       مسارٍ واحد: مئات النقاط في بضعة عناصر. */
    function halftone(X, cx, cy, R, edge) {
        const pitch = 4.8, c45 = Math.SQRT1_2, n = Math.ceil(R / pitch * 1.5), sizes = {};
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
            const dx = (i - j) * pitch * c45, dy = (i + j) * pitch * c45, q = hypot(dx, dy) / R;
            if (q > 1 || cx + dx > edge) continue;
            const lit = -0.34 * dx / R - 0.80 * dy / R + 0.50 * sqrt(1 - q * q);
            const u = min(1, max(0, (0.92 - lit) / 1.15)), size = pitch * 0.98 * sqrt(u * u * (3 - 2 * u));
            if (size < 0.6) continue;
            const key = (Math.round(size * 5) / 5).toFixed(1);
            (sizes[key] = sizes[key] || []).push('M' + X(cx + dx).toFixed(1) + ' ' + (cy + dy).toFixed(1) + 'h.01');
        }
        Object.keys(sizes).forEach((k) => make('path', { d: sizes[k].join(''), 'stroke-width': k }, sun));
    }

    function paint({ pts, w }, X) {
        const L = [], R = [];
        let widest = 0;
        for (let k = 0; k < pts.length; k++) {
            const a = pts[max(0, k - 1)], b = pts[min(pts.length - 1, k + 1)];
            const dx = b[0] - a[0], dy = b[1] - a[1], m = hypot(dx, dy) || 1, h = w(pts[k][2]) / 2;
            widest = max(widest, h * 2);
            L.push([pts[k][0] - dy / m * h, pts[k][1] + dx / m * h]);
            R.push([pts[k][0] + dy / m * h, pts[k][1] - dx / m * h]);
        }
        const d = (p) => 'M' + p.map((q) => fx(X(q[0])) + ' ' + fx(q[1])).join('L');
        ink.setAttribute('d', d(L.concat(R.reverse())) + 'Z');
        if (!mask) return;
        wipe.setAttribute('d', d(pts));
        wipe.setAttribute('stroke-width', fx(widest + 6));
        const xs = pts.map((p) => X(p[0])), ys = pts.map((p) => p[1]), g = widest + 8;
        mask.setAttribute('x', fx(min(...xs) - g));
        mask.setAttribute('y', fx(min(...ys) - g));
        mask.setAttribute('width', fx(max(...xs) - min(...xs) + 2 * g));
        mask.setAttribute('height', fx(max(...ys) - min(...ys) + 2 * g));
    }

    let raf = 0, drawn = '';
    function draw() {
        raf = 0;
        const W = box.clientWidth;
        if (!W) return;
        const rtl = getComputedStyle(box).direction === 'rtl';
        sun.textContent = '';
        if (!wide.matches) cards.forEach((c) => c.style.removeProperty('--lift'));
        const lay = wide.matches ? desktop : phone.matches ? orbiting : compact;
        paint(lay(W, rtl), (x) => (rtl ? x : W - x));
        drawn = [box.clientWidth, box.clientHeight].join();
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };

    sec.classList.add('has-orbit');
    draw();
    if ('ResizeObserver' in window) {
        // تغيّر الارتفاع الذي أحدثه الرسم نفسه لا يعيد الرسم
        new ResizeObserver(() => { if ([box.clientWidth, box.clientHeight].join() !== drawn) schedule(); }).observe(box);
    }
    window.addEventListener('resize', schedule);
    [wide, phone].forEach((m) => m.addEventListener('change', schedule));
    document.addEventListener('langchange', () => setTimeout(schedule, 60));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);

    // الكشف مرّةً واحدة، ثم يُرفع القناع فلا يبقى له ثمن
    if (still) return;
    const reveal = () => {
        svg.classList.add('is-drawn');
        setTimeout(() => {
            ink.removeAttribute('mask');
            mask.remove();
            mask = null;
        }, 3000);
    };
    if (!('IntersectionObserver' in window)) { reveal(); return; }
    const io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { io.disconnect(); reveal(); }
    }, { rootMargin: '0px 0px -25% 0px' });
    io.observe(sec.querySelector('.journey'));
})();
