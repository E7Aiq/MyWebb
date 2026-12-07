/**
 * مدار الهيرو «الورق» — النقاط الثلاث روابط تسير على مدارات الشعار.
 *
 * الحركة CSS (offset-path + animation في css/hero.css). عمل هذا الملف:
 *   ١. المسار: يحسب لكل نقطة path() بالبكسل من إهليلج مدارها وحجم المسرح
 *      الحالي، ويعيده كلّما تغيّر الحجم (بين المقاسات).
 *   ٢. التفعيل: لا اسم على أيّ نقطة حتى تُفعَّل. بالفأرة: التحويم يُظهر
 *      الاسم والنقر يفتح. باللمس: اللمسة الأولى تُظهر الاسم وتوقف المدار،
 *      والثانية على النقطة نفسها تفتح، ولمسةٌ خارجها تُخفيه. لوحة المفاتيح:
 *      التركيز يُظهره وEnter يفتح.
 *   ٣. البطاقة: تُحبس داخل الشاشة (‎--shift‎).
 *   ٤. الإيقاف خارج الشاشة.
 *   ٥. العمق: النقطة في النصف الخلفي من مدارها تمرّ وراء الصورة. التبديل عند
 *      طرفي المحور الأكبر، بعيداً عن الصورة، فلا قفزة تُرى.
 *   ٦. الانطلاق: النقر يُطلق نبضةً بلون النقطة، ثم تنتقل الصفحة وتكبر النقطة
 *      إلى شعار القسم (js/view-transitions.js).
 */
(function () {
    'use strict';

    const stage = document.querySelector('.orbit-stage');
    if (!stage) return;
    const dots = [...stage.querySelectorAll('.orbit-dot')];
    if (!dots.length) return;

    // بوحدات الرسم: viewBox ‏(-360 -280 700 540)، الدوران −24°
    const VB = { x: -360, y: -280, w: 700 };
    const ROT = -24;
    const RINGS = {
        inner: [-4, 3, 233, 154],
        mid:   [-9, -6, 294, 186],
        out:   [-16, -12, 343, 224]
    };
    const EDGE = 8;
    const cos = Math.cos(ROT * Math.PI / 180);
    const sin = Math.sin(ROT * Math.PI / 180);

    /* ١. المسار بالبكسل: يبدأ من طرف المحور الأكبر الأيمن ويسير مع عقارب الساعة */
    function ringPath([cx, cy, rx, ry], s) {
        const X = (x) => ((x - VB.x) * s).toFixed(2);
        const Y = (y) => ((y - VB.y) * s).toFixed(2);
        const ax = cx + rx * cos, ay = cy + rx * sin;
        const bx = cx - rx * cos, by = cy - rx * sin;
        const RX = (rx * s).toFixed(2), RY = (ry * s).toFixed(2);
        return `M${X(ax)} ${Y(ay)}A${RX} ${RY} ${ROT} 1 1 ${X(bx)} ${Y(by)}A${RX} ${RY} ${ROT} 1 1 ${X(ax)} ${Y(ay)}`;
    }

    let lastW = 0;
    function measure() {
        const w = stage.getBoundingClientRect().width;
        if (!w || Math.abs(w - lastW) < 0.5) return;
        lastW = w;
        const s = w / VB.w;
        dots.forEach((d) => {
            const ring = RINGS[d.dataset.ring];
            if (ring) d.style.offsetPath = `path("${ringPath(ring, s)}")`;
        });
        stage.classList.add('is-ready');
        if (active) clampLabel(active);
    }

    /* ٣. البطاقة داخل الشاشة */
    function clampLabel(dot) {
        const label = dot.querySelector('.orbit-label');
        if (!label) return;
        label.style.setProperty('--shift', '0px');
        const r = label.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        let shift = 0;
        if (r.left < EDGE) shift = EDGE - r.left;
        else if (r.right > vw - EDGE) shift = vw - EDGE - r.right;
        label.style.setProperty('--shift', `${shift.toFixed(1)}px`);
    }

    /* ٢. التفعيل */
    let hovered = null, focused = null, armed = null, active = null;
    let input = 'mouse';

    function engage() {
        const next = hovered || focused || armed;
        stage.classList.toggle('is-armed', !!armed);
        if (next === active) return;
        if (active) active.classList.remove('is-active');
        active = next;
        if (active) {
            active.classList.add('is-active');
            // الإيقاف بالتحويم/التركيز في CSS يسبق القراءة بإطار
            requestAnimationFrame(() => active && clampLabel(active));
        }
    }

    dots.forEach((d) => {
        // التحويم للفأرة وحدها: اللمس يُطلق pointerenter/leave مع كل لمسة
        d.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovered = d; engage(); } });
        d.addEventListener('pointerleave', (e) => {
            if (e.pointerType !== 'mouse') return;
            if (hovered === d) hovered = null;
            engage();
        });
        d.addEventListener('focus', () => { focused = d; engage(); });
        d.addEventListener('blur', () => { if (focused === d) focused = null; engage(); });
    });

    document.addEventListener('keydown', () => { input = 'keyboard'; }, true);
    document.addEventListener('pointerdown', (e) => {
        input = e.pointerType || 'mouse';
        if (armed && !dots.some((d) => d.contains(e.target))) { armed = null; engage(); }
    }, true);

    // اللمسة الأولى تُظهر الاسم فقط. الالتقاط على المسرح يسبق مستمعات الرابط
    // نفسه (ومنها انزلاق «#about» في main.js)، فتُلغى النقرة قبل أن تصلها.
    stage.addEventListener('click', (e) => {
        if (input !== 'touch' && input !== 'pen') return;
        const d = e.target.closest && e.target.closest('.orbit-dot');
        if (!d || d === armed) return;           // الثانية: تفتح الصفحة
        e.preventDefault();
        e.stopPropagation();
        armed = d;
        engage();
    }, true);

    /* ٦. الانطلاق — بعد منطق اللمسة الأولى (الالتقاط أعلاه يوقف الأولى) */
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const LAUNCH_MS = 320;
    function launch(d) {
        d.classList.add('is-launching');
        stage.classList.add('is-launching');
        setTimeout(() => {
            d.classList.remove('is-launching');
            stage.classList.remove('is-launching');
        }, 900);
    }
    stage.addEventListener('click', (e) => {
        const d = e.target.closest && e.target.closest('.orbit-dot');
        if (!d || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        launch(d);
        const href = d.getAttribute('href') || '';
        // «#about» ينزلق من main.js (منع الافتراضي قبلنا)؛ والصفحات تنتظر النبضة
        if (href.startsWith('#') || e.defaultPrevented || reduce.matches) return;
        e.preventDefault();
        setTimeout(() => { window.location.href = href; }, LAUNCH_MS);
    });

    window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        hovered = focused = armed = null;
        stage.classList.remove('is-launching');
        dots.forEach((d) => d.classList.remove('is-launching'));
        engage();
    });

    /* ٥. العمق: موضع النقطة من مسارها يبدأ من الطرف الأيمن مع عقارب الساعة،
       فالنصف الأوّل (0–0.5) أسفل المحور — أمام — والثاني خلف الصورة. */
    function depth() {
        dots.forEach((d) => {
            const a = d.getAnimations ? d.getAnimations()[0] : null;
            let p = a && a.effect ? a.effect.getComputedTiming().progress : null;
            if (p == null) p = parseFloat(getComputedStyle(d).getPropertyValue('--start')) || 0;
            d.classList.toggle('is-behind', p > 0.5);
        });
    }
    let depthTimer = 0;
    function depthLoop(on) {
        clearInterval(depthTimer);
        depth();
        if (on && !reduce.matches) depthTimer = setInterval(depth, 200);
    }

    /* ٤. خارج الشاشة */
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            stage.classList.toggle('is-offscreen', !entry.isIntersecting);
            depthLoop(entry.isIntersecting);
        }).observe(stage);
    }

    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
    else window.addEventListener('resize', measure);
    measure();
    depthLoop(true);
})();
