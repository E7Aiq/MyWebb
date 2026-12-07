/**
 * مدار الهيرو — النقاط الثلاث روابط تسير على مدارات الشعار.
 *
 * الحركة نفسها SMIL (‏<animateMotion>‏ في الترميز)، فهذا الملف لا يحرّك
 * شيئاً. عمله:
 *   ١. ‎--k‎: وحدات الرسم لكل بكسل شاشة، فتبقى النقاط 10px والخطوط بسمكها
 *      مهما صغُر الرسم.
 *   ٢. التفعيل: لا اسم على أيّ نقطة حتى تُفعَّل. بالفأرة: التحويم يُظهر
 *      الاسم والنقر يفتح. باللمس: اللمسة الأولى تُظهر الاسم، والثانية على
 *      النقطة نفسها تفتح الصفحة، ولمسةٌ خارجها تُخفيه. ولوحة المفاتيح:
 *      التركيز يُظهره وEnter يفتح.
 *   ٣. الإيقاف: النقطة المفعّلة توقف المدارات كلها، وكذلك تقليل الحركة،
 *      وخروج الهيرو من الشاشة، وإخفاء الصفحة.
 *   ٤. البطاقة: فوق نقطتها، محبوسةً داخل الشاشة.
 */
(function () {
    'use strict';

    const stage = document.querySelector('.orbit-stage');
    const svg = stage && stage.querySelector('.orbit-svg');
    if (!svg) return;

    const VIEW_W = 730;
    const EDGE = 8;           // أقرب ما تقترب البطاقة من حافّة الشاشة
    const LIFT = 16 + 6;      // الهالة مكبّرة (10px × 1.6) ثم فراغ 6px
    const links = [...svg.querySelectorAll('.orbit-link')];
    const labels = [...stage.querySelectorAll('.orbit-label')];
    const fixes = links.map((a) => a.querySelector('.orbit-fix'));
    const cores = links.map((a) => a.querySelector('.orbit-core'));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canPause = typeof svg.pauseAnimations === 'function';

    let hovered = null;       // تحت الفأرة
    let focused = null;       // تركيز لوحة المفاتيح
    let armed = null;         // لُمست مرّة واحدة
    let active = null;
    let onscreen = true;
    let input = 'mouse';      // آخر وسيلة إدخال: mouse | touch | pen | keyboard

    const paused = () => reduce.matches || !!active || !onscreen || document.hidden;

    /* ١. المقياس */
    function measure() {
        const w = stage.getBoundingClientRect().width;
        if (!w) return;
        const k = (VIEW_W / w).toFixed(4);
        stage.style.setProperty('--k', k);
        fixes.forEach((g) => g.setAttribute('transform', `scale(${k})`));
        place();
    }

    /* ٤. البطاقة */
    function place() {
        links.forEach((a, i) => labels[i] && labels[i].classList.toggle('is-shown', a === active));
        if (active) {
            const i = links.indexOf(active);
            const label = labels[i];
            const sr = stage.getBoundingClientRect();
            const vw = document.documentElement.clientWidth;
            const r = cores[i].getBoundingClientRect();
            const cx = r.left + r.width / 2 - sr.left;
            const cy = r.top + r.height / 2 - sr.top;
            const w = label.offsetWidth;
            const h = label.offsetHeight;
            const min = EDGE - sr.left;
            const max = vw - EDGE - sr.left - w;
            const x = Math.min(Math.max(cx - w / 2, min), Math.max(min, max));
            label.style.transform = `translate(${x.toFixed(1)}px, ${(cy - LIFT - h).toFixed(1)}px)`;
        }
        stage.classList.add('is-placed');
    }

    /* ٣. الإيقاف */
    function sync() {
        if (!canPause) return;
        if (paused()) svg.pauseAnimations();
        else svg.unpauseAnimations();
    }

    /* ٢. التفعيل */
    function engage() {
        const next = hovered || focused || armed;
        if (next !== active) {
            if (active) active.classList.remove('is-active');
            active = next;
            if (active) active.classList.add('is-active');
            stage.classList.toggle('is-engaged', !!active);
        }
        sync();          // يوقف أولاً، ثم تُقرأ النقطة في موضعها الثابت
        place();
    }

    links.forEach((a) => {
        // التحويم للفأرة وحدها: اللمس يُطلق pointerenter/leave مع كل لمسة
        a.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'mouse') return;
            hovered = a; engage();
        });
        a.addEventListener('pointerleave', (e) => {
            if (e.pointerType !== 'mouse') return;
            if (hovered === a) hovered = null;
            engage();
        });
        a.addEventListener('focus', () => { focused = a; engage(); });
        a.addEventListener('blur', () => { if (focused === a) focused = null; engage(); });
    });

    document.addEventListener('keydown', () => { input = 'keyboard'; }, true);
    document.addEventListener('pointerdown', (e) => {
        input = e.pointerType || 'mouse';
        // لمسةٌ خارج النقاط تُخفي الاسم وتُعيد الدوران
        if (armed && !links.some((a) => a.contains(e.target))) {
            armed = null;
            engage();
        }
    }, true);

    // اللمسة الأولى تُظهر الاسم فقط. الالتقاط على الـ svg يسبق مستمعات الرابط
    // نفسه (ومنها انزلاق «/#about» في main.js)، فتُلغى النقرة قبل أن تصلها.
    svg.addEventListener('click', (e) => {
        if (input !== 'touch' && input !== 'pen') return;
        const a = e.target.closest && e.target.closest('.orbit-link');
        if (!a || a === armed) return;          // الثانية: تفتح الصفحة
        e.preventDefault();
        e.stopPropagation();
        armed = a;
        engage();
    }, true);

    // العودة بزرّ الرجوع من صفحة فُتحت بنقرة: لا تبقى النقطة مفعّلة
    window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        hovered = focused = armed = null;
        engage();
    });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            onscreen = entry.isIntersecting;
            sync();
        }).observe(stage);
    }
    document.addEventListener('visibilitychange', sync);
    if (reduce.addEventListener) reduce.addEventListener('change', sync);

    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
    else window.addEventListener('resize', measure);

    // عرض البطاقة يتغيّر مع الخط ومع لغة الواجهة
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    if ('MutationObserver' in window) {
        const mo = new MutationObserver(() => place());
        labels.forEach((l) => mo.observe(l, { childList: true, characterData: true, subtree: true }));
    }

    // تقليل الحركة: النقاط ساكنة في مواضع بدئها
    if (reduce.matches && canPause && svg.setCurrentTime) svg.setCurrentTime(0);
    measure();
    sync();
})();
