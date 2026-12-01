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
        var summary = span(leadsLo, leadsHi, num) + ' ' + label + '; new customers a month: ' + span(leadsLo * rate, leadsHi * rate, num) + ' at ' + Math.round(rate * 100) + '% conversion; cost per new customer: ' + span(lo / rate, hi / rate, money);
        $('f-sector').value = s.name;
        $('f-service').value = sv ? sv[0] : (s.services ? s.all : '');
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

    // The headline estimate is free. The full breakdown (cost per customer, revenue, platform comparison)
    // unlocks once the visitor leaves a name and email. Formspree sends them back here with ?sent=1, so the
    // calculator inputs are kept in sessionStorage across that round trip, and the unlock is remembered in
    // localStorage for return visits. Storage can be unavailable, so every access is guarded.
    var STATE_KEY = 'upscale-calc-state', UNLOCK_KEY = 'upscale-calc-unlocked';
    function getItem(store, k) { try { return window[store].getItem(k); } catch (e) { return null; } }
    function setItem(store, k, v) { try { window[store].setItem(k, v); } catch (e) { /* private mode */ } }
    var out = $('calc-out'), gated = $('calc-gated'), form = $('calc-form');

    function unlock(justSent) {
        out.classList.add('is-unlocked');
        gated.removeAttribute('aria-hidden');
        if (form) form.hidden = true;
        // Straight back from the form: confirm it. On a later visit there is nothing left to fill in, so hide that section.
        if (justSent) $('calc-success').style.display = 'block';
        else if ($('check')) $('check').hidden = true;
    }

    var qs = new URLSearchParams(location.search), pre = qs.get('sector'), sent = qs.get('sent') === '1', saved = null;
    if (sent) { try { saved = JSON.parse(getItem('sessionStorage', STATE_KEY) || 'null'); } catch (e) { saved = null; } }
    if (saved && SECTORS[saved.sector]) pre = saved.sector;
    // Link straight to a sector, e.g. /cost-per-lead-calculator?sector=dentists
    if (pre && SECTORS[pre]) { var r = calc.querySelector('input[name="calc_sector"][value="' + pre + '"]'); if (r) r.checked = true; }
    fillServices();
    if (saved) {
        serviceSel.value = saved.service || '';
        budgetIn.value = saved.budget || budgetIn.value;
        rateIn.value = saved.rate || rateIn.value;
        valueIn.value = saved.value || '';
        valueAuto = !!saved.valueAuto;
    } else {
        suggestValue();
    }
    update();
    out.removeAttribute('data-loading');

    if (sent) setItem('localStorage', UNLOCK_KEY, '1');
    if (sent || getItem('localStorage', UNLOCK_KEY) === '1') unlock(sent);
    else gated.setAttribute('aria-hidden', 'true');

    if (form) form.addEventListener('submit', function () {
        setItem('sessionStorage', STATE_KEY, JSON.stringify({ sector: sectorKey(), service: serviceSel.value, budget: budgetIn.value,
            rate: rateIn.value, value: valueIn.value, valueAuto: valueAuto }));
    });

    // Back from Formspree: show the unlocked results
    if (sent) setTimeout(function () { window.scrollTo({ top: out.getBoundingClientRect().top + window.scrollY - 96, behavior: 'smooth' }); }, 150);
})();
