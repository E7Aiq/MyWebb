/**
 * هيرو «الشعار» — ثلاث نقاط روابطَ تسير على خطّ المدار الخارجي للشعار.
 *
 * الحركة CSS (offset-path + animation في css/hero.css). عمل هذا الملف:
 *   ١. المسار: TRACK منتصفُ خطّ المدار الخارجي للشعار نفسه (مقيساً من
 *      assets/logos/mark.webp، وفي فتحته موصولٌ على انحنائه)، 120 نقطة متساوية
 *      الأبعاد بوحدات الرسم، تبدأ من أسفل وتسير مع عقارب الساعة. يُحوَّل إلى
 *      path() بالبكسل لكل مقاس، ويُغلق بـ Z. ونقطة الشعار تصل إلى المدار
 *      بمقاس قلب «عنّي» (‎--end-s‎) فيتسلّمها في موضعها.
 *   ٢. التفعيل: لا اسم على أيّ نقطة حتى تُفعَّل. بالفأرة: التحويم يُظهر
 *      الاسم والنقر يفتح. باللمس: اللمسة الأولى تُظهر الاسم، والثانية على
 *      النقطة نفسها تفتح، ولمسةٌ خارجها تُخفيه. لوحة المفاتيح: التركيز يُظهره
 *      وEnter يفتح.
 *   ٣. التباطؤ: ما دامت نقطةٌ مفعّلة يتباطأ السير (playbackRate) حتى يقف، ثم
 *      يعود بنعومة. التحويم على بقية المسرح لا يوقفه.
 *   ٤. الميل: يميل الشعار قليلاً مع المؤشّر (‎--lean‎ و‎--open‎).
 *   ٥. اللغة: عند langchange تطلع الصورة الجديدة من الهلال (900ms).
 *   ٦. البطاقة داخل الشاشة (‎--shift‎)، والإيقاف خارج الشاشة، والانطلاق:
 *      نبضةٌ بلون النقطة ثم تنتقل الصفحة (js/view-transitions.js).
 */
(function () {
    'use strict';

    const stage = document.querySelector('.orbit-stage');
    if (!stage) return;
    const dots = [...stage.querySelectorAll('.orbit-dot')];
    if (!dots.length) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const logoDot = stage.querySelector('.logo-dot');
    const inner = stage.querySelector('.dot--inner');

    // بوحدات الرسم: viewBox ‏(-360 -280 700 540)
    const VB = { x: -360, y: -280, w: 700, h: 540 };
    const TRACK = [
        [-16, 233], [-30.6, 237.2], [-45.3, 240.6], [-60.2, 243.5], [-75.2, 245.5], [-90.4, 246.7],
        [-105.5, 247.7], [-120.6, 247.5], [-135.8, 246.7], [-150.8, 244.9], [-165.8, 242.6], [-180.7, 239.8],
        [-195.3, 235.7], [-209.7, 230.9], [-223.9, 225.5], [-237.5, 218.9], [-250.7, 211.5], [-263.4, 203.1],
        [-275.5, 193.9], [-286.7, 183.7], [-297.3, 172.9], [-306.9, 161.1], [-315.5, 148.6], [-322.8, 135.4],
        [-328.9, 121.5], [-333.5, 107], [-336.6, 92.2], [-338.5, 77.1], [-338.7, 62], [-338, 46.8],
        [-335.7, 31.8], [-332.1, 17.1], [-327.7, 2.6], [-322.5, -11.7], [-316.3, -25.6], [-309.5, -39.1],
        [-302, -52.3], [-294, -65.1], [-285.5, -77.7], [-276.2, -89.7], [-266.8, -101.5], [-256.8, -112.9],
        [-246.2, -123.8], [-235.4, -134.5], [-224.4, -144.8], [-212.9, -154.7], [-201.3, -164.4], [-189.2, -173.7],
        [-177, -182.6], [-164.4, -191], [-151.6, -199.2], [-138.6, -206.9], [-125.3, -214.2], [-111.8, -221.1],
        [-98, -227.5], [-84.2, -233.8], [-70.1, -239.5], [-55.9, -244.8], [-41.5, -249.5], [-27.1, -254],
        [-12.5, -258.2], [2.3, -261.3], [16.5, -264.3], [31.4, -266.8], [46.5, -268.5], [61.1, -270.3],
        [76.2, -270.8], [91.4, -271], [106.6, -270.8], [121.7, -269.3], [136.7, -267.5], [151.7, -265],
        [166.4, -261.6], [180.9, -257.1], [195.2, -251.9], [209.1, -245.9], [222.1, -238.2], [234.5, -229.4],
        [246.2, -219.7], [257.2, -209.2], [267.5, -198.2], [276.6, -186], [284.5, -173], [291.4, -159.6],
        [297, -145.5], [301.2, -130.9], [304.1, -116], [305.9, -101], [306.9, -85.9], [305.9, -70.7],
        [304.4, -55.6], [301.8, -40.7], [298.3, -26], [293.6, -11.5], [288.3, 2.7], [282, 16.5],
        [275.2, 30], [267.6, 43.1], [259.6, 56], [251, 68.5], [241.9, 80.6], [232.2, 92.3],
        [222.1, 103.7], [211.4, 114.4], [200.1, 124.5], [187.8, 133.4], [175.3, 141.9], [162.4, 149.9],
        [149.2, 157.5], [135.9, 164.7], [122.2, 171.4], [108.4, 177.6], [94.4, 183.4], [80.2, 188.9],
        [67.1, 196.4], [53.9, 203.9], [40.3, 210.8], [26.7, 217.3], [12.7, 223.2], [-1.5, 228.5]
    ];
    const EDGE = 8;

    /* ١. المسار بالبكسل (العرض قبل أيّ تحويل: الميل يدير المسرح) */
    let lastW = 0;
    function measure() {
        const w = stage.offsetWidth;
        if (!w || Math.abs(w - lastW) < 0.5) return;
        lastW = w;
        const s = w / VB.w;
        const d = 'M' + TRACK.map(([x, y]) => `${((x - VB.x) * s).toFixed(2)} ${((y - VB.y) * s).toFixed(2)}`).join('L') + 'Z';
        dots.forEach((dot) => { dot.style.offsetPath = `path("${d}")`; });
        // نقطة الشعار تصل بمقاس قلب «عنّي» تماماً (r=10 بوحدات الرسم)
        if (logoDot && inner) {
            const core = parseFloat(getComputedStyle(inner).getPropertyValue('--core-size')) || 9;
            logoDot.style.setProperty('--end-s', (core / 2 / s / 10).toFixed(4));
        }
        stage.classList.add('is-ready');
        if (active) clampLabel(active);
    }

    /* ٦. البطاقة داخل الشاشة */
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

    /* ٣. التباطؤ حتى الوقوف، ثم العودة بنعومة */
    const runs = () => dots.flatMap((d) => d.getAnimations ? d.getAnimations().filter((a) => a.animationName === 'orbit-run') : []);
    let rate = 1, target = 1, rampId = 0, rampT = 0;
    function ramp(now) {
        const dt = now - (rampT || now);          // التضاؤل الأُسّي ثابتٌ مهما تباعدت الإطارات
        rampT = now;
        // نحو الوقوف أسرع قليلاً من العودة
        const k = 1 - Math.exp(-dt / (target < rate ? 170 : 320));
        rate += (target - rate) * k;
        if (Math.abs(target - rate) < 0.004) rate = target;
        runs().forEach((a) => { a.playbackRate = rate; });
        rampId = rate === target ? 0 : requestAnimationFrame(ramp);
    }
    function slowTo(t) {
        target = t;
        if (!rampId && rate !== target) { rampT = 0; rampId = requestAnimationFrame(ramp); }
    }

    /* ٢. التفعيل */
    let hovered = null, focused = null, armed = null, active = null;
    let input = 'mouse';

    function engage() {
        const next = hovered || focused || armed;
        stage.classList.toggle('is-armed', !!armed);
        slowTo(next ? 0 : 1);
        if (next === active) return;
        if (active) active.classList.remove('is-active');
        active = next;
        if (active) {
            active.classList.add('is-active');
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

    /* ٤. الميل مع المؤشّر — للفأرة وحدها، وفي إطار واحد لكل حركة */
    const hero = stage.closest('.hero') || stage;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    let leanId = 0, px = 0, py = 0;
    function lean() {
        leanId = 0;
        const r = stage.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (px - (r.left + r.width / 2)) / (r.width / 2)));
        const ny = Math.max(-1, Math.min(1, (py - (r.top + r.height / 2)) / (r.height / 2)));
        stage.style.setProperty('--lean', (nx * -1.2).toFixed(3));
        stage.style.setProperty('--open', Math.max(0, 1 - Math.hypot(nx, ny)).toFixed(3));
    }
    hero.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || !fine.matches || reduce.matches) return;
        px = e.clientX; py = e.clientY;
        if (!leanId) leanId = requestAnimationFrame(lean);
    });
    hero.addEventListener('pointerleave', () => {
        stage.style.setProperty('--lean', '0');
        stage.style.setProperty('--open', '0');
    });

    /* ٥. الصورة الجديدة تطلع من الهلال (Web Animations: لا تمسّ دخول CSS) */
    const bustImg = stage.querySelector('.hero-bust img');
    let swap = null;
    document.addEventListener('langchange', () => {
        if (!bustImg || reduce.matches || !bustImg.animate) return;
        if (swap) swap.cancel();
        swap = bustImg.animate(
            [{ transform: 'translateY(64%)' }, { transform: 'none' }],
            { duration: 900, easing: 'cubic-bezier(.2, .7, .2, 1)' }
        );
    });

    /* ٦. خارج الشاشة */
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            stage.classList.toggle('is-offscreen', !entry.isIntersecting);
        }).observe(stage);
    }

    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(stage);
    else window.addEventListener('resize', measure);
    measure();
})();
