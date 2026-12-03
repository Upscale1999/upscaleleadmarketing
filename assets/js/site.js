/* Upscale site behaviour, shared by the main site pages.
 * Every feature checks its elements exist first, so pages only get what they use. */
(function () {
    'use strict';
    var hasIO = 'IntersectionObserver' in window;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Sticky nav gets a hairline once the page scrolls
    var nav = document.getElementById('nav');
    if (nav) window.addEventListener('scroll', function () { nav.classList.toggle('scrolled', window.scrollY > 10); }, { passive: true });

    // Calendly loads only when the booking section gets close (or a CTA is tapped),
    // so the ~500KB widget doesn't slow the first screen.
    var cal = document.getElementById('cal-embed'), calLoaded = false;
    function loadCalendly() {
        if (!cal || calLoaded) return;
        calLoaded = true;
        var p = new URLSearchParams(window.location.search), utm = {};
        [['utm_source', 'utmSource'], ['utm_medium', 'utmMedium'], ['utm_campaign', 'utmCampaign'], ['utm_content', 'utmContent'], ['utm_term', 'utmTerm']].forEach(function (k) {
            if (p.get(k[0])) utm[k[1]] = p.get(k[0]);
        });
        // Calendly's stylesheet only loads alongside the widget, so it never delays the first paint.
        var css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'https://assets.calendly.com/assets/external/widget.css';
        document.head.appendChild(css);
        var s = document.createElement('script');
        s.src = 'https://assets.calendly.com/assets/external/widget.js';
        s.async = true;
        s.onload = function () { window.Calendly.initInlineWidget({ url: cal.getAttribute('data-url'), parentElement: cal, utm: utm }); };
        document.head.appendChild(s);
    }
    if (cal) {
        document.querySelectorAll('a[href="#book"]').forEach(function (a) { a.addEventListener('click', loadCalendly); });
        if (hasIO) new IntersectionObserver(function (en, obs) { if (en[0].isIntersecting) { loadCalendly(); obs.disconnect(); } }, { rootMargin: '1200px 0px' }).observe(cal);
        else loadCalendly();
    }

    // Phone mockup shows today's date
    var lockDate = document.getElementById('lock-date');
    if (lockDate) lockDate.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');

    // Client spotlight: tap a client to switch stories. Rotates every 8s while on screen, until someone picks one.
    var spotTabs = document.querySelector('.spot-tabs');
    if (spotTabs) {
        var tabBtns = [].slice.call(spotTabs.querySelectorAll('.spot-tab')), spotStack = document.querySelector('.spot-stack'), spotIdx = 0;
        var spotPanels = tabBtns.map(function (b) { return document.getElementById(b.getAttribute('aria-controls')); });
        var showSpot = function (i, manual) {
            spotIdx = (i + tabBtns.length) % tabBtns.length;
            tabBtns.forEach(function (b, k) {
                var on = k === spotIdx;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-selected', on ? 'true' : 'false');
                b.tabIndex = on ? 0 : -1;
                spotPanels[k].classList.toggle('is-active', on);
                spotPanels[k].setAttribute('aria-hidden', on ? 'false' : 'true');
            });
            if (manual) spotTabs.classList.remove('auto');
        };
        tabBtns.forEach(function (b, k) {
            b.addEventListener('click', function () { showSpot(k, true); });
            b.querySelector('i').addEventListener('animationend', function () { if (spotTabs.classList.contains('auto')) showSpot(spotIdx + 1); });
        });
        spotTabs.addEventListener('keydown', function (e) {
            var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (d) { e.preventDefault(); showSpot(spotIdx + d, true); tabBtns[spotIdx].focus(); }
        });
        var touchX = null;
        spotStack.addEventListener('touchstart', function (e) { touchX = e.touches[0].clientX; }, { passive: true });
        spotStack.addEventListener('touchend', function (e) {
            if (touchX === null) return;
            var dx = e.changedTouches[0].clientX - touchX; touchX = null;
            if (Math.abs(dx) > 50) showSpot(spotIdx + (dx < 0 ? 1 : -1), true);
        }, { passive: true });
        spotStack.addEventListener('mouseenter', function () { spotTabs.classList.add('hover'); });
        spotStack.addEventListener('mouseleave', function () { spotTabs.classList.remove('hover'); });
        if (!reduce && hasIO) {
            spotTabs.classList.add('auto', 'offscreen');
            new IntersectionObserver(function (en) { spotTabs.classList.toggle('offscreen', !en[0].isIntersecting); }, { threshold: 0.35 }).observe(spotStack);
        }
        showSpot(0);
    }

    // Swipe carousels (mobile only via CSS): dots follow the card in view.
    document.querySelectorAll('[data-carousel]').forEach(function (c) {
        var items = c.children, dots = document.createElement('div');
        dots.className = 'dots';
        dots.setAttribute('aria-hidden', 'true');
        for (var i = 0; i < items.length; i++) dots.appendChild(document.createElement('i'));
        c.parentNode.insertBefore(dots, c.nextSibling);
        function sync() {
            var step = items[0].offsetWidth + (parseFloat(getComputedStyle(c).columnGap) || 0);
            var k = c.scrollLeft + c.clientWidth >= c.scrollWidth - 4 ? items.length - 1 : Math.round(c.scrollLeft / step);
            for (var j = 0; j < dots.children.length; j++) dots.children[j].classList.toggle('on', j === k);
        }
        c.addEventListener('scroll', sync, { passive: true });
        sync();
    });

    if (!hasIO) {
        document.querySelectorAll('.reveal').forEach(function (r) { r.classList.add('in'); });
        return;
    }

    // Reveal on scroll
    var rio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach(function (r) { rio.observe(r); });

    // Count up stats: numbers sit at zero, then count up as each one scrolls into view.
    // The HTML keeps the real figures, so without JS (or with reduced motion) they simply show as final.
    var counters = document.querySelectorAll('[data-count]');
    if (counters.length && !reduce) {
        var fmt = function (node, v) {
            var dec = parseInt(node.getAttribute('data-decimals') || '0', 10);
            return (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-GB')) + (node.getAttribute('data-suffix') || '');
        };
        counters.forEach(function (n) { n.textContent = fmt(n, 0); });
        var cio = new IntersectionObserver(function (entries) {
            var batch = 0;
            entries.forEach(function (e) {
                if (!e.isIntersecting) return;
                cio.unobserve(e.target);
                var node = e.target, target = parseFloat(node.getAttribute('data-count')), delay = batch++ * 90, t0 = null;
                (function step(ts) {
                    if (ts !== undefined) {
                        if (t0 === null) t0 = ts + delay;
                        var k = Math.max(0, Math.min((ts - t0) / 1600, 1));
                        node.textContent = fmt(node, target * (1 - Math.pow(1 - k, 3)));
                        if (k >= 1) return;
                    }
                    requestAnimationFrame(step);
                })();
            });
        }, { rootMargin: '0px 0px -12% 0px' });
        counters.forEach(function (n) { cio.observe(n); });
    }

    // Floating mobile CTA: show after the hero button leaves the screen, hide over the booking section.
    var fl = document.getElementById('float-cta'), heroCta = document.getElementById('hero-cta'), book = document.getElementById('book');
    if (fl && heroCta) {
        var heroVisible = true, bookVisible = false;
        var update = function () { fl.classList.toggle('show', !heroVisible && !bookVisible); };
        new IntersectionObserver(function (e) { heroVisible = e[0].isIntersecting; update(); }).observe(heroCta);
        if (book) new IntersectionObserver(function (e) { bookVisible = e[0].isIntersecting; update(); }, { threshold: 0.05 }).observe(book);
    }
})();

/* How it works panel: the full steps sit in a panel, opened by any [data-how-open] (a step number opens it at that step).
 * A booking button inside the panel closes it first, then works as normal. */
(function () {
    'use strict';
    var modal = document.getElementById('how-modal');
    if (!modal) return;
    var card = modal.querySelector('.how-card'), top = modal.querySelector('.how-top'), title = document.getElementById('how-title');
    var root = document.documentElement, opener = null;
    function open(btn, n) {
        opener = btn;
        modal.hidden = false;
        root.classList.add('how-open');
        var step = n ? document.getElementById('how-step-' + n) : null;
        card.scrollTop = step ? step.offsetTop + parseFloat(getComputedStyle(step).paddingTop) - top.offsetHeight - 16 : 0;
        title.focus({ preventScroll: true });
        try { window.gtag('event', 'how_open', { step: n || 'all' }); } catch (e) { /* analytics not loaded */ }
    }
    function close(restore) {
        if (modal.hidden) return;
        modal.hidden = true;
        root.classList.remove('how-open');
        if (restore !== false && opener) opener.focus({ preventScroll: true });
    }
    document.querySelectorAll('[data-how-open]').forEach(function (b) {
        b.addEventListener('click', function (e) { e.preventDefault(); open(b, b.getAttribute('data-how-open')); });
    });
    modal.querySelectorAll('[data-how-close]').forEach(function (b) { b.addEventListener('click', function () { close(); }); });
    modal.addEventListener('click', function (e) { if (e.target.closest('a[href="#book"]')) close(false); }, true);
    modal.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { close(); return; }
        if (e.key !== 'Tab') return;
        var f = [].filter.call(card.querySelectorAll('button, a[href]'), function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
})();

/* Footer link groups: open on desktop, tap to open on phones. Without JavaScript every group stays open. */
(function () {
    'use strict';
    var groups = document.querySelectorAll('details.foot-col');
    if (!groups.length || !window.matchMedia) return;
    var phone = window.matchMedia('(max-width: 760px)');
    function sync() {
        for (var i = 0; i < groups.length; i++) {
            groups[i].open = !phone.matches;
            groups[i].querySelector('summary').tabIndex = phone.matches ? 0 : -1;
        }
    }
    for (var i = 0; i < groups.length; i++) {
        groups[i].querySelector('summary').addEventListener('click', function (e) { if (!phone.matches) e.preventDefault(); });
    }
    sync();
    if (phone.addEventListener) phone.addEventListener('change', sync); else if (phone.addListener) phone.addListener(sync);
})();
