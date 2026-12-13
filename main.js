/**
 * Shared chrome: mobile nav, active link, smooth scroll, nav scroll state.
 * لا منطق بيانات هنا إطلاقاً.
 */

(function () {
    'use strict';

    // ارتفاع النافبار من مصدر واحد (--nav-h) بدل 80px مكرّرة في JS وCSS
    function navHeight() {
        const v = getComputedStyle(document.documentElement).getPropertyValue('--nav-h');
        const px = parseFloat(v);
        if (!px) return 64;
        return v.trim().endsWith('rem')
            ? px * parseFloat(getComputedStyle(document.documentElement).fontSize)
            : px;
    }

    // ── قائمة الجوال ──────────────────────────────────────────────────────
    const mobileToggle = document.getElementById('mobileToggle');
    const navLinks = document.getElementById('navLinks');
    const MOBILE_NAV_MQ = window.matchMedia('(max-width: 48rem)');

    if (mobileToggle && navLinks) {
        let navLinksHome = null;
        let navLinksBefore = null;
        let lockedScrollY = 0;

        // fixed داخل navbar + backdrop-filter يُقصّ اللوح في Safari الحقيقي
        const mountNavOverlay = () => {
            if (!MOBILE_NAV_MQ.matches || navLinks.parentElement === document.body) return;
            navLinksHome = navLinks.parentElement;
            navLinksBefore = navLinks.nextElementSibling;
            document.body.appendChild(navLinks);
        };

        const unmountNavOverlay = () => {
            if (!navLinksHome || navLinks.parentElement !== document.body) return;
            /* الجار المحفوظ قد يكون انتقل منذئذٍ داخل غلاف (زرّ اللغة يُلفّ في
               ‎.lang-switch‎ بعد التحميل) — فيُصعَد منه إلى ابن البيت المباشر */
            let ref = navLinksBefore;
            while (ref && ref.parentNode !== navLinksHome) ref = ref.parentNode;
            navLinksHome.insertBefore(navLinks, ref || null);
        };

        const lockPageScroll = () => {
            lockedScrollY = window.scrollY;
            document.body.style.position = 'fixed';
            document.body.style.top = `-${lockedScrollY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
        };

        const unlockPageScroll = () => {
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.left = '';
            document.body.style.right = '';
            document.body.style.width = '';
            window.scrollTo(0, lockedScrollY);
        };

        const setOpen = (open) => {
            mobileToggle.classList.toggle('active', open);
            navLinks.classList.toggle('active', open);
            document.documentElement.classList.toggle('nav-open', open);
            mobileToggle.setAttribute('aria-expanded', String(open));
            if (open) {
                mountNavOverlay();
                navLinks.scrollTop = 0;
                lockPageScroll();
            } else {
                unlockPageScroll();
            }
            /* حبس التركيز داخل اللوح. inert يُخرج بقيّة الصفحة من شجرة
               الوصول ومن ترتيب Tab معاً — فلا يتسرّب التركيز إلى محتوى
               مخفيّ خلف الطبقة الضبابية. يُحسَب بعد mountNavOverlay لأن
               اللوح ينتقل إلى body فيغيّر قائمة الأشقّاء.

               والنافبار مستثنى: زرّ الإغلاق يسكن داخله. كان يشمله الحبس
               فيصير الزرّ ظاهراً وميتاً، ولا Escape على اللمس، واللوح
               يغطّي الشاشة فلا «خارج» يُنقر — فلا مخرج من القائمة إلا
               الانتقال إلى صفحة أخرى. القاعدة: العنصر الذي يحوي أداة
               إغلاق الطبقة لا يُخمَد معها أبداً. ويبقى ما عداه مُخمَداً:
               المحتوى والتذييل ورابط التخطّي. */
            const chrome = mobileToggle.closest('.navbar');
            [...document.body.children].forEach((el) => {
                if (el === navLinks || el === chrome || el.tagName === 'SCRIPT') return;
                el.inert = open;
            });
            /* اللوح ينتقل من visibility:hidden، و.focus() على عنصر مخفيّ
               لا يفعل شيئاً. الإطار التالي يكفي ليصير مرئياً. */
            if (open) {
                requestAnimationFrame(() => {
                    if (navLinks.classList.contains('active')) {
                        navLinks.querySelector('.nav-link')?.focus();
                    }
                });
            }
        };

        const syncNavOverlay = () => {
            if (MOBILE_NAV_MQ.matches) mountNavOverlay();
            else {
                if (navLinks.classList.contains('active')) setOpen(false);
                unmountNavOverlay();
            }
        };

        mobileToggle.setAttribute('aria-expanded', 'false');
        mobileToggle.setAttribute('aria-controls', 'navLinks');

        mobileToggle.addEventListener('click', () => {
            setOpen(!navLinks.classList.contains('active'));
        });

        navLinks.querySelectorAll('.nav-link').forEach((link) => {
            link.addEventListener('click', () => setOpen(false));
        });

        /* الحارس شرط لا تحسين: بدونه كانت كل نقرة في المستند تنادي setOpen(false)
           فينفَّذ unlockPageScroll ومعه scrollTo(0, lockedScrollY) — وهي صفر ما لم
           تُفتح القائمة قط. فكان كل رابط مرساة يُلغى بعد تنفيذه مباشرة: معالج
           الرابط يمرّر نحو #contact، ثم تصل الفقاعة إلى المستند فتُعيد التمرير
           إلى الصفر. «تواصل معي» وروابط التخطّي كانت معطّلة بهذا. */
        document.addEventListener('click', (e) => {
            if (!navLinks.classList.contains('active')) return;
            if (!mobileToggle.contains(e.target) && !navLinks.contains(e.target)) setOpen(false);
        });

        // Esc يغلق القائمة — سلوك متوقّع لأي overlay
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && navLinks.classList.contains('active')) {
                setOpen(false);
                mobileToggle.focus();
            }
        });

        syncNavOverlay();
        MOBILE_NAV_MQ.addEventListener('change', syncNavOverlay);
    }

    // ── إبراز الرابط النشط ────────────────────────────────────────────────
    // صفحات التفاصيل تنتمي إلى قسمها: article.html تحت «المقالات»،
    // و project-details.html تحت «المشاريع». المطابقة بالاسم وحدها كانت
    // تترك هاتين الصفحتين بلا رابط نشط إطلاقاً.
    /* المطابقة بالقسم لا بالملفّ: المسارات صارت أدلّة (/articles/<slug>/)
       فلم يعد آخر جزء من المسار اسم صفحة يُقارَن. الأسماء القديمة
       (article.html …) تبقى في النمط لأن جسور التحويل ما زالت تُقدَّم.
       المجهول يعيد null فلا يُضيء شيئاً — صفحة موضوع لا تنتمي إلى قسم. */
    function sectionOf(pathname) {
        if (/^\/(articles(\/|$)|article\.html)/.test(pathname)) return 'articles';
        if (/^\/(projects(\/|$)|project-details\.html)/.test(pathname)) return 'projects';
        if (pathname === '/' || pathname === '/index.html') return 'home';
        return null;
    }

    function setActiveNavLink() {
        const current = sectionOf(window.location.pathname);

        document.querySelectorAll('.nav-link').forEach((link) => {
            const raw = link.getAttribute('href') || '';
            // رابط مرساة داخل الصفحة ليس وجهةَ قسم — «تواصل» لا يُضيء أبداً
            let isActive = false;
            if (current && !raw.includes('#')) {
                let target = null;
                try { target = sectionOf(new URL(raw, window.location.href).pathname); }
                catch { target = null; }
                isActive = target !== null && target === current;
            }
            link.classList.toggle('active', isActive);
            if (isActive) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
    }

    /* ── انزلاق مُليَّن ────────────────────────────────────────────────────
       behavior:'smooth' يختلف من متصفّح لآخر: يندفع في بعضها ويقفز في Safari
       على المسافات الطويلة — و«تواصل معي» في الهيرو يقطع الصفحة كلّها. هنا
       منحنى واحد (يبدأ هادئاً ويهدأ عند الوصول) وزمنٌ يتبع المسافة بين
       ٥٠٠ و١١٠٠ms. أي تمرير من القارئ نفسه يوقفه فوراً ولا يصارعه. */
    let glide = 0;
    function glideTo(top) {
        const start = window.scrollY;
        const distance = top - start;
        if (Math.abs(distance) < 2) return;
        const duration = Math.min(1100, Math.max(500, Math.abs(distance) * 0.3));
        const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        const root = document.documentElement;
        const id = ++glide;
        let t0 = null;

        // scroll-behavior:smooth في CSS يحوّل كل خطوة إلى انزلاق مستقلّ
        root.style.scrollBehavior = 'auto';
        const stop = () => { glide++; };
        const events = ['wheel', 'touchstart', 'keydown'];
        events.forEach((ev) => window.addEventListener(ev, stop, { passive: true, once: true }));
        const done = () => {
            root.style.scrollBehavior = '';
            events.forEach((ev) => window.removeEventListener(ev, stop));
        };

        requestAnimationFrame(function step(now) {
            if (id !== glide) return done();
            if (t0 === null) t0 = now;
            const p = Math.min(1, (now - t0) / duration);
            window.scrollTo(0, start + distance * ease(p));
            if (p < 1) requestAnimationFrame(step);
            else done();
        });
    }

    // ── تمرير سلس للمراسي ─────────────────────────────────────────────────
    /* «/#contact» و«/#about» (زرّ الهيرو ونقطة «عني» في المدار) مراسٍ في
       الصفحة نفسها حين نكون في الرئيسية، فتنزلق مثل «#contact» لا تقفز.
       ‏a يطابق روابط SVG أيضاً. */
    const onHome = sectionOf(window.location.pathname) === 'home';
    document.querySelectorAll(onHome ? 'a[href^="#"], a[href^="/#"]' : 'a[href^="#"]').forEach((anchor) => {
        anchor.addEventListener('click', function (e) {
            const raw = this.getAttribute('href') || '';
            const href = raw.slice(raw.indexOf('#'));
            if (!href || href === '#') return;

            const target = document.querySelector(href);
            if (!target) return;

            e.preventDefault();
            const top = target.getBoundingClientRect().top + window.scrollY - navHeight();
            const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (reduced) window.scrollTo(0, top);
            else glideTo(top);

            /* preventDefault يلغي نقل التركيز الذي كان المتصفّح سيقوم به،
               فكان مستخدم لوحة المفاتيح يرى الصفحة تنتقل وتركيزه لم يبرح
               مكانه. tabindex="-1" يجعل الهدف قابلاً للتركيز برمجياً فقط. */
            if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
            target.focus({ preventScroll: true });

            /* والعنوان يتبع الموضع، فيعمل زرّ الرجوع ويصحّ نسخ الرابط */
            history.replaceState(null, '', href);
        });
    });

    // ── حالة النافبار عند التمرير ─────────────────────────────────────────
    // فئة تُبدَّل مع rAF ومستمع passive — بدل ضبط box-shadow سطرياً في كل
    // حدث تمرير (كان يتجاوز الـ CSS ويعمل بلا تقييد).
    const navbar = document.getElementById('navbar');
    if (navbar) {
        let ticking = false;
        const update = () => {
            ticking = false;
            navbar.classList.toggle('is-scrolled', window.scrollY > 8);
        };
        window.addEventListener('scroll', () => {
            if (!ticking) { ticking = true; requestAnimationFrame(update); }
        }, { passive: true });
        update();
    }

    // ── روابط خارجية آمنة ─────────────────────────────────────────────────
    document.querySelectorAll('a[target="_blank"]').forEach((link) => {
        if (!link.hasAttribute('rel')) link.setAttribute('rel', 'noopener noreferrer');
    });

    /* ── نسخ البريد ────────────────────────────────────────────────────────
       ‏mailto: يفتح برنامجاً غير مهيّأ — أو لا شيء — عند من يستعمل بريد الويب
       على الحاسوب، وهم الأكثرية. زرّ النسخ مخرج لا يعتمد على إعدادات النظام. */
    document.querySelectorAll('[data-copy]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const value = btn.dataset.copy;
            try {
                await navigator.clipboard.writeText(value);
            } catch {
                const input = document.createElement('input');
                input.value = value;
                document.body.appendChild(input);
                input.select();
                try { document.execCommand('copy'); } catch { /* لا شيء */ }
                input.remove();
            }
            const original = btn.textContent;
            btn.textContent = window.I18N ? window.I18N.t('نُسخ ✓', 'Copied ✓') : 'نُسخ ✓';
            setTimeout(() => { btn.textContent = original; }, 1800);
        });
    });

    /* ── فيديو «عني» ───────────────────────────────────────────────────────
       لا يدخل الصفحة إلا وهو يعمل فعلاً، ويخرج منها إن توقّف؛ وبين ذلك تبقى
       الصورة الثابتة. فـSafari يرسم زرّ تشغيل فوق الفيديو حين يمنع التشغيل
       التلقائي (توفير الطاقة وحرارة الجهاز)، وما ليس في الصفحة لا يرسم شيئاً،
       ولذلك لا تُستعمل سمة autoplay ولا يُكتفى بتغطيته.
       ويتوقّف خارج الشاشة وفي التبويب المخفي، ولا يعمل مع تقليل الحركة. */
    const reelFrame = document.querySelector('.about-reel[data-video]');
    if (reelFrame) {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let reel = null;
        let onScreen = false;

        const reveal = () => {
            if (!reel.paused) reelFrame.classList.add('is-playing');
        };
        const hide = () => {
            reelFrame.classList.remove('is-playing');
            reel.remove();
        };
        const createReel = () => {
            const video = document.createElement('video');
            // Safari يشترط السمة والخاصية معاً ليسمح بالتشغيل بلا نقرة.
            video.setAttribute('muted', '');
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.disablePictureInPicture = true;
            video.disableRemotePlayback = true;
            video.setAttribute('aria-hidden', 'true');
            video.addEventListener('playing', () => {
                if (!video.isConnected) reelFrame.append(video);
                // تتلاشى الصورة بعد ظهور أول إطار، لا قبله.
                if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
                else requestAnimationFrame(reveal);
            });
            video.addEventListener('pause', hide);
            video.addEventListener('error', hide);
            // لا يُنزَّل الملف إلا إذا قُبل التشغيل، فلا يُهدر حين يُمنع.
            video.preload = 'none';
            video.src = reelFrame.dataset.video;
            return video;
        };
        const sync = () => {
            if (onScreen && !document.hidden && !motion.matches) {
                if (!reel) reel = createReel();
                reel.play().catch(() => { /* مُنع التشغيل: تبقى الصورة الثابتة */ });
            } else if (reel) {
                reel.pause();
            }
        };

        motion.addEventListener('change', sync);
        document.addEventListener('visibilitychange', sync);
        window.addEventListener('pageshow', sync);
        new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            sync();
        }, { rootMargin: '200px 0px' }).observe(reelFrame);
    }

    document.addEventListener('DOMContentLoaded', setActiveNavLink);
})();
