/* Cost per lead calculator for /cost-per-lead-calculator.
   Figures match the tables in /blog/uk-cost-per-lead-benchmarks:
   meta, google: market average cost per lead (WordStream by LocaliQ 2026, converted at about 77p to the dollar)
   built: typical cost per lead for well built Meta campaigns (Upscale client campaigns, 2026)
   services: [name, cost per lead low, high, typical customer value low, high] */
(function () {
    var calc = document.getElementById('calc');
    if (!calc) return;

    var SECTORS = {
        plumbing: { name: 'Plumbing and heating', meta: 33, google: 70, built: [8, 40], all: 'All plumbing and heating work', services: [
            ['Boiler service and gas safety', 6, 14], ['Emergency call out', 8, 18], ['Boiler installation', 15, 35],
            ['Bathroom installation', 20, 40], ['Air source heat pump', 25, 60], ['Commercial and landlord contracts', 40, 120]] },
        roofing: { name: 'Roofing', meta: 33, google: 70, built: [30, 100] },
        solar: { name: 'Solar and battery', meta: 33, google: 70, built: [15, 40], all: 'All solar and battery work', services: [
            ['EV charger install', 10, 25, 700, 1500], ['Residential solar (3.5 to 6 kW)', 15, 35, 5000, 10000],
            ['Solar and battery bundle', 20, 45, 9000, 15000], ['Battery storage on its own', 25, 50, 3500, 8000],
            ['In roof solar', 30, 60, 8000, 14000], ['Air source heat pump', 40, 90, 8000, 15000], ['Commercial solar', 60, 180, 15000, 150000]] },
        aesthetics: { name: 'Aesthetics clinic', meta: 39, google: 30, built: [10, 15] },
        dentists: { name: 'Dental practice', meta: 47, google: 56, built: [8, 150], all: 'All treatments', services: [
            ['Teeth whitening', 8, 25, 300, 700], ['New patient exam (private)', 10, 25, 95, 180], ['Composite bonding', 15, 40, 800, 2500],
            ['Invisalign and clear aligners', 25, 60, 3500, 5000], ['Single dental implant', 40, 100, 2500, 4500],
            ['Cosmetic smile makeover', 50, 120, 8000, 20000], ['Full arch implants', 60, 150, 12000, 25000]] },
        accountants: { name: 'Accountancy', meta: null, google: 72, built: [30, 150] },
        solicitors: { name: 'Law firm', meta: null, google: 101, built: [40, 150] },
        motor: { name: 'Motor dealer', meta: 27, google: 34, built: null },
        other: { name: 'Something else', meta: 21, google: 51, built: null }
    };

    var $ = function (id) { return document.getElementById(id); };
    var serviceRow = $('calc-service-row'), serviceSel = $('calc-service'), budgetIn = $('calc-budget'), budgetOut = $('calc-budget-out'),
        rateIn = $('calc-rate'), rateOut = $('calc-rate-out'), valueIn = $('calc-value'), valueHelp = $('calc-value-help');
    var valueAuto = false, used = false, liveTimer;

    function money(n) {
        if (n >= 10) return '£' + Math.round(n).toLocaleString('en-GB');
        return '£' + (n % 1 ? n.toFixed(2) : String(n));
    }
    function perPound(n) {
        return n >= 100 ? money(n) : '£' + n.toFixed(2);
    }
    function num(n) {
        if (n < 0.95) return 'under 1';
        return n < 10 ? String(Math.round(n * 10) / 10) : Math.round(n).toLocaleString('en-GB');
    }
    function span(lo, hi, f) {
        var a = f(lo), b = f(hi);
        return a === b ? a : a + ' to ' + b;
    }
    function sectorKey() { var c = calc.querySelector('input[name="calc_sector"]:checked'); return c ? c.value : 'plumbing'; }

    function fillServices() {
        var s = SECTORS[sectorKey()];
        serviceSel.innerHTML = '';
        if (!s.services) { serviceRow.hidden = true; return; }
        serviceRow.hidden = false;
        serviceSel.add(new Option(s.all, ''));
        s.services.forEach(function (sv, i) { serviceSel.add(new Option(sv[0], String(i))); });
    }

    function currentService() {
        var s = SECTORS[sectorKey()];
        return s.services && serviceSel.value !== '' ? s.services[+serviceSel.value] : null;
    }

    // Suggest a customer value when the service has a published typical value (we use the low end),
    // but never overwrite a value the visitor has typed themselves.
    function suggestValue() {
        if (valueIn.value && !valueAuto) return;
        var sv = currentService();
        if (sv && sv[3]) {
            valueIn.value = sv[3];
            valueAuto = true;
            valueHelp.textContent = 'We have filled in the lower end of the typical value for this service. Change it to your own figure.';
        } else {
            if (valueAuto) valueIn.value = '';
            valueAuto = false;
            valueHelp.textContent = 'What a typical new customer spends with you. Leave it blank if you only want lead numbers.';
        }
    }

    function update() {
        var s = SECTORS[sectorKey()], sv = currentService();
        var budget = +budgetIn.value, rate = +rateIn.value / 100, value = parseFloat(String(valueIn.value).replace(/[^0-9.]/g, '')) || 0;
        var built = sv ? [sv[1], sv[2]] : s.built;
        budgetOut.textContent = money(budget);
        budgetIn.setAttribute('aria-valuetext', money(budget) + ' a month');
        rateOut.textContent = Math.round(rate * 100) + '%';
        rateIn.setAttribute('aria-valuetext', Math.round(rate * 100) + ' percent');

        // Headline scenario: a well built Meta campaign where we publish a range, otherwise the market average
        var lo, hi, label, kicker;
        if (built) {
            lo = built[0]; hi = built[1];
            kicker = 'Well built Meta campaign';
            label = 'leads a month at ' + span(lo, hi, money) + ' per lead' + (sv ? ' for ' + sv[0].toLowerCase() : '');
        } else {
            lo = hi = s.meta || s.google;
            kicker = s.meta ? 'Meta ads, market average' : 'Google ads, market average';
            label = 'leads a month at the market average of about ' + money(lo) + ' per lead';
        }
        var leadsLo = budget / hi, leadsHi = budget / lo;
        $('calc-kicker').textContent = kicker;
        $('calc-big').textContent = span(leadsLo, leadsHi, num);
        $('calc-big-sub').textContent = label;
        $('calc-customers').textContent = span(leadsLo * rate, leadsHi * rate, num);
        $('calc-cpc').textContent = span(lo / rate, hi / rate, money);
        var rev = $('calc-revenue'), ret = $('calc-return');
        if (value > 0) {
            rev.textContent = span(leadsLo * rate * value, leadsHi * rate * value, money);
            rev.className = '';
            ret.textContent = span(leadsLo * rate * value / budget, leadsHi * rate * value / budget, perPound);
            ret.className = '';
        } else {
            rev.textContent = 'Add a customer value';
            rev.className = 'is-muted';
            ret.textContent = 'Add a customer value';
            ret.className = 'is-muted';
        }

        // Same budget at each cost per lead
        var rows = [];
        if (built) rows.push({ name: 'Well built Meta campaign', lo: budget / built[1], hi: budget / built[0] });
        if (s.meta) rows.push({ name: 'Meta ads, market average', lo: budget / s.meta, hi: budget / s.meta });
        rows.push({ name: 'Google ads, market average', lo: budget / s.google, hi: budget / s.google });
        if (!s.meta) rows.push({ name: 'Meta ads, market average', none: true });
        var max = Math.max.apply(null, rows.map(function (r) { return r.hi || 0; }));
        $('calc-bars').innerHTML = rows.map(function (r) {
            if (r.none) return '<div class="calc-bar"><span>' + r.name + '</span><b>No public figure</b><div class="calc-track"></div></div>';
            var range = r.lo !== r.hi;
            return '<div class="calc-bar"><span>' + r.name + '</span><b>' + span(r.lo, r.hi, num) + ' leads</b><div class="calc-track">' +
                (range ? '<div class="calc-fill is-hi" style="width:' + (r.hi / max * 100).toFixed(1) + '%"></div><div class="calc-fill is-lo" style="width:' + (r.lo / max * 100).toFixed(1) + '%"></div>'
                       : '<div class="calc-fill" style="width:' + (r.hi / max * 100).toFixed(1) + '%"></div>') + '</div></div>';
        }).join('');
        $('calc-motor').hidden = sectorKey() !== 'motor';

        // Copy the estimate into the enquiry form so we can see what the visitor saw
        var summary = span(leadsLo, leadsHi, num) + ' ' + label + '; new customers a month: ' + span(leadsLo * rate, leadsHi * rate, num) + ' at ' + Math.round(rate * 100) + '% conversion';
        var preBench = $('calc-pre-bench');
        if (preBench) {
            var pb = [];
            if (s.meta) pb.push('Meta ' + money(s.meta));
            if (s.google) pb.push('Google ' + money(s.google));
            preBench.innerHTML = pb.length
                ? '<strong>' + s.name + ' market average:</strong> ' + pb.join(', ')
                  + ' per lead. <span>WordStream by LocaliQ, 2026.</span>'
                : '';
        }
        $('f-sector').value = s.name;
        $('f-service').value = sv ? sv[0] : (s.all || s.name);
        $('f-budget').value = money(budget) + ' a month';
        $('f-rate').value = Math.round(rate * 100) + '%';
        $('f-value').value = value > 0 ? money(value) : '';
        $('f-estimate').value = summary;

        clearTimeout(liveTimer);
        liveTimer = setTimeout(function () { $('calc-live').textContent = 'Estimate: ' + summary + '.'; }, 900);
    }

    function track() {
        if (used) return;
        used = true;
        try { window.gtag('event', 'calculator_use', { sector: SECTORS[sectorKey()].name }); } catch (e) { /* noop */ }
    }

    calc.addEventListener('change', function (e) {
        if (e.target.name === 'calc_sector') { fillServices(); suggestValue(); }
        if (e.target === serviceSel) suggestValue();
        track(); update();
    });
    calc.addEventListener('input', function (e) {
        if (e.target === valueIn) { valueAuto = false; }
        track(); update();
    });

    // Link straight to a sector, e.g. /cost-per-lead-calculator?sector=dentists
    var qs = new URLSearchParams(location.search), pre = qs.get('sector');
    if (pre && SECTORS[pre]) { var r = calc.querySelector('input[name="calc_sector"][value="' + pre + '"]'); if (r) r.checked = true; }
    fillServices(); suggestValue(); update();
    $('calc-out').removeAttribute('data-loading');

    // Formspree sends people back here with ?sent=1
    if (qs.get('sent') === '1') {
        var ok = $('calc-success');
        ok.style.display = 'block';
        setTimeout(function () { ok.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
    }
})();


/* ---------------------------------------------------------------------------
   Two step calculator with a modal unlock. Added November 2026.

   Step 1  The visitor sets sector, budget and conversion rate. The result panel
           holds a short prompt and a Calculate button, nothing else.
   Step 2  Calculate opens a dialog asking where to send the figure.
   Step 3  On submit the dialog closes and the full result appears in its normal
           place, exactly as the open calculator used to show it.

   Closing the dialog without sending leaves the visitor on step 1, free to
   change their inputs and try again. Everything below is additive: delete this
   block and the calculator goes back to live, open and ungated.
   --------------------------------------------------------------------------- */
(function () {
    var out = document.getElementById('calc-out');
    var form = document.getElementById('calc-form');
    if (!out || !form) return;

    var STORE = 'upscale-calc-unlocked';
    var seen = false;
    try { seen = localStorage.getItem(STORE) === '1'; } catch (e) { /* private mode */ }

    // Where the form normally lives, so it goes back after unlocking and the
    // enquiry section lower down the page keeps working.
    var formHome = form.parentNode, formNext = form.nextSibling;
    var checkSection = document.getElementById('check');
    // The enquiry section below the calculator is retired: the dialog is now the
    // only place the form appears, and the page already closes with its own
    // "Book a free discovery call". The section stays in the DOM because it is
    // the form's home, just never shown.
    if (checkSection) checkSection.hidden = true;
    var checkLink = out.querySelector('a[href="#check"]');
    if (checkLink) checkLink.hidden = true;
    var lastFocus = null;

    // gtag is always present. fbq only exists once the visitor consents, so the
    // site's own guard applies and nothing reaches Meta without consent.
    function ev(name, params) {
        try { window.gtag('event', name, params || {}); } catch (e) { /* noop */ }
        try { if (window.fbq) window.fbq('trackCustom', name, params || {}); } catch (e) { /* noop */ }
    }
    // Standard Meta events, the ones campaigns can optimise towards. The custom
    // events above stay for funnel reporting; these are for delivery.
    function evStd(name, params) {
        try { if (window.fbq) window.fbq('track', name, params || {}); } catch (e) { /* noop */ }
    }
    function sectorName() {
        var f = document.getElementById('f-sector');
        return f && f.value ? f.value : '';
    }

    var css = document.createElement('style');
    css.textContent = [
        /* Step 1: the result panel holds the prompt and nothing else. */
        '#calc-out.is-precalc > *:not(.calc-pre){display:none}',
        /* [hidden] has to beat the button's own display rule, same trap as
           the dialog overlay below. */
        '#calc-out [hidden]{display:none !important}',
        '.calc-pre{display:flex;flex-direction:column;justify-content:center;min-height:320px;gap:14px}',
        '.calc-pre h3{margin:0;font-family:Poppins,sans-serif;font-weight:500;letter-spacing:-.04em;font-size:1.9rem;line-height:1.15}',
        '.calc-pre p{margin:0;font-size:.98rem;opacity:.8;max-width:34em}',
        '.calc-pre-bench{margin:10px 0 2px;padding:9px 12px;border-radius:12px;background:#F8F5FF;border:1px solid #ECE7F3;font-size:.9rem;line-height:1.4;color:#4B4553}',
        '.calc-pre-bench:empty{display:none}',
        '.calc-pre-bench strong{color:#0F0B14}',
        '.calc-go-inline{margin-top:18px;width:100%;justify-content:center}',
        '.calc-pre-bench span{color:#8A8391}',
        /* Step 2: the dialog. */
        /* [hidden] must beat display:flex, or the invisible overlay keeps covering
           the page and swallowing every click. */
        '.calc-modal[hidden]{display:none}',
        '.calc-modal{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,11,20,.72);opacity:0;transition:opacity .18s ease}',
        '.calc-modal.is-open{opacity:1}',
        '.calc-modal-card{position:relative;width:100%;max-width:560px;max-height:92vh;overflow:auto;padding:30px;border-radius:20px;background:#fff;color:#0F0B14;box-shadow:0 30px 70px rgba(0,0,0,.45);transform:translateY(10px);transition:transform .18s ease}',
        '.calc-modal.is-open .calc-modal-card{transform:none}',
        '.calc-modal-card h3{margin:0 0 8px;color:#0F0B14;font-family:Poppins,sans-serif;font-weight:500;letter-spacing:-.035em;font-size:1.6rem}',
        '.calc-modal-card>p{margin:0 0 20px;color:#4B4553;font-size:.95rem}',
        /* The form was built for a light surface, so the card stays light. */
        '.calc-modal-card label,.calc-modal-card .calc-label{color:#4B4553}',
        '.calc-modal-card .opt,.calc-modal-card .form-note{color:#8A8391}',
        '.calc-modal-foot{margin:16px 0 0;padding-top:14px;border-top:1px solid #ECE7F3;color:#8A8391;font-size:.8rem}',
        '.calc-modal-card form{margin:0}',
        '.calc-modal-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border:0;border-radius:10px;background:#F1EBFF;color:#4B4553;font-size:20px;line-height:1;cursor:pointer}',
        '.calc-modal-x:hover{background:#ECE7F3}',
        'body.calc-modal-open{overflow:hidden}',
        '@media (prefers-reduced-motion:reduce){.calc-modal,.calc-modal-card{transition:none}}',
        /* Mobile: get the sector picker into the first screen. Added December 2026. */
        '@media (max-width:640px){',
        '  .hero{padding-top:16px;padding-bottom:4px}',
        '  .hero .h1{font-size:2.05rem;line-height:1.08;margin-bottom:8px}',
        '  .hero .pill{margin-bottom:10px}',
        '  .hero-sub{font-size:1rem;line-height:1.45}',
        '  .calc-in>fieldset:first-child{margin-top:0}',
        '}'
    ].join('');
    document.head.appendChild(css);

    /* ---------- Step 1 ---------- */

    var pre = document.createElement('div');
    pre.className = 'calc-pre';
    pre.innerHTML =
        '<h3>Set your numbers, then calculate</h3>' +
        '<p>Pick your trade, your monthly ad budget and how many enquiries turn into customers. We will work out what that should look like against the published cost per lead for your sector.</p>';
    var goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'btn';
    goBtn.id = 'calc-go';
    goBtn.textContent = 'Calculate my numbers';
    // The button belongs with the inputs, not under the results panel: on a phone
    // that saved about a screen and a half of scrolling. December 2026.
    var inCard = calc.querySelector('.calc-in');
    if (inCard) { goBtn.classList.add('calc-go-inline'); inCard.appendChild(goBtn); }
    else { pre.appendChild(goBtn); }

    out.classList.add('is-precalc');
    out.appendChild(pre);

    /* ---------- Step 2: the dialog ---------- */

    var modal = document.createElement('div');
    modal.className = 'calc-modal';
    modal.id = 'calc-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'calc-modal-title');
    modal.hidden = true;
    modal.innerHTML =
        '<div class="calc-modal-card">' +
        '<button type="button" class="calc-modal-x" id="calc-modal-x" aria-label="Close">&times;</button>' +
        '<h3 id="calc-modal-title">Your number is ready</h3>' +
        '<p>The calculator is free. Tell us where to send it and your figure appears on screen straight away.</p>' +
        '<p class="calc-modal-foot">We will email you the full range for your trade. No call unless you ask for one.</p>' +
        '</div>';
    document.body.appendChild(modal);
    var card = modal.querySelector('.calc-modal-card');

    function openModal() {
        lastFocus = document.activeElement;
        card.insertBefore(form, card.querySelector('.calc-modal-foot'));
        modal.hidden = false;
        document.body.classList.add('calc-modal-open');
        requestAnimationFrame(function () { modal.classList.add('is-open'); });
        var first = form.querySelector('input:not([type="hidden"]):not([tabindex="-1"])');
        if (first) setTimeout(function () { first.focus(); }, 120);
        ev('gate_view', { sector: sectorName() });
    }

    function closeModal() {
        modal.classList.remove('is-open');
        document.body.classList.remove('calc-modal-open');
        setTimeout(function () { modal.hidden = true; }, 180);
        if (form.parentNode === card && formHome) formHome.insertBefore(form, formNext);
        if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    // Keep tabbing inside the dialog while it is open.
    modal.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeModal(); return; }
        if (e.key !== 'Tab') return;
        var f = card.querySelectorAll('button,input:not([type="hidden"]),select,textarea,a[href]');
        var list = [];
        for (var i = 0; i < f.length; i++) { if (f[i].offsetParent !== null && !f[i].disabled) list.push(f[i]); }
        if (!list.length) return;
        var first = list[0], last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
    document.getElementById('calc-modal-x').addEventListener('click', closeModal);

    /* ---------- Step 3: the result ---------- */

    function reveal() {
        out.classList.remove('is-precalc');
        if (pre.parentNode) pre.parentNode.removeChild(pre);
        try { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* noop */ }
    }

    var counted = false;
    goBtn.addEventListener('click', function () {
        // Once per visit, so the funnel counts people rather than clicks.
        if (!counted) {
            counted = true;
            ev('calculator_complete', { sector: sectorName() });
            evStd('ViewContent', {
                content_name: 'Cost per lead calculator result',
                content_category: sectorName()
            });
        }
        if (seen) { reveal(); return; }
        openModal();
    });

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!form.reportValidity()) return;
        var btn = form.querySelector('button[type="submit"],input[type="submit"]');
        var label = btn ? btn.textContent : null;
        if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }

        // The CRM copy goes to our own endpoint, which holds the webhook URL
        // server side. It runs alongside Formspree rather than in front of it,
        // so a CRM problem never blocks the visitor.
        try {
            var payload = {};
            new FormData(form).forEach(function (v, k) { payload[k] = v; });
            payload.page_url = location.href;
            fetch('/api/lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).catch(function () { /* logged server side, nothing to show */ });
        } catch (e2) { /* noop */ }

        fetch(form.action, {
            method: 'POST',
            body: new FormData(form),
            headers: { Accept: 'application/json' }
        }).then(function (r) {
            if (!r.ok) throw new Error('formspree ' + r.status);
            ev('gate_submit', { sector: sectorName() });
            evStd('Lead', {
                content_name: 'Cost per lead calculator',
                content_category: sectorName()
            });
            // GA4's own recommended name for the same thing.
            try { window.gtag('event', 'generate_lead', { sector: sectorName() }); } catch (e3) { /* noop */ }
            seen = true;
            try { localStorage.setItem(STORE, '1'); } catch (e2) { /* noop */ }
            if (btn) { btn.disabled = false; if (label) btn.textContent = label; }
            closeModal();
            // The result appearing is the confirmation, so the banner from the
            // retired section stays retired.
            reveal();
        }).catch(function () {
            // Never trap anyone behind a broken form: fall back to the normal
            // POST, which still reaches Formspree and returns with ?sent=1.
            if (btn) { btn.disabled = false; if (label) btn.textContent = label; }
            form.submit();
        });
    });

    // Anyone arriving back from Formspree's own redirect goes straight to the
    // finished result.
    if (new URLSearchParams(location.search).get('sent') === '1') {
        seen = true;
        try { localStorage.setItem(STORE, '1'); } catch (e) { /* noop */ }
        reveal();
    }
})();
