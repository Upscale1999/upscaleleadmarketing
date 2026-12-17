/* Upscale cookie consent — Google Consent Mode v2 + Meta Pixel.
 *
 * GA4 (gtag.js) loads on every page view in a "denied" state by default, which
 * sends anonymous cookieless pings to Google. Google uses these to model the
 * unconsented portion of traffic, so GA4 reports stay realistic even when most
 * visitors never touch the banner. On Accept we upgrade consent to "granted"
 * and also fire up Vercel Web Analytics + Speed Insights.
 *
 * Meta Pixel is fully deferred — the fbevents.js script is NOT injected until
 * the visitor accepts. On Reject it never loads at all, so no data reaches Meta
 * and no _fbp cookie is set. This is the strict UK-GDPR / PECR compliant path
 * for third-party marketing tags.
 *
 * Microsoft Clarity (heat maps and session recordings) loads only on pages whose
 * script tag carries a project ID: <script src="/cookie-banner.js" data-clarity="ID" defer>.
 * Like the Meta Pixel it is never injected before Accept. Visitors who accepted before
 * Clarity was added are asked again on those pages, as /legal#cookies promises.
 *
 * On Reject (or no choice) NO cookies are stored — only Google's cookieless
 * modelling pings — which keeps the setup UK-GDPR / PECR compliant.
 */
(function () {
    'use strict';

    var STORAGE_KEY = 'upscale-cookie-consent';
    var GA4_ID = 'G-JEHSHTGVQW';
    var META_PIXEL_ID = '1267081185544536';
    var HEATMAP_KEY = 'upscale-cookie-consent-heatmap';
    var CLARITY_ID = (document.currentScript && document.currentScript.getAttribute('data-clarity') || '').trim();
    if (!/^[a-z0-9]{6,20}$/i.test(CLARITY_ID)) CLARITY_ID = '';

    // -- gtag bootstrap (runs IMMEDIATELY, before consent UI / before any user choice) --
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

    // 1. Set Consent Mode v2 defaults BEFORE loading gtag.js
    //    All denied by default = no cookies stored, only anonymous cookieless pings.
    //    wait_for_update gives the banner ~500ms to update consent before the first hit fires.
    window.gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        functionality_storage: 'granted',  // strictly necessary, no consent needed
        security_storage: 'granted',       // strictly necessary, no consent needed
        wait_for_update: 500
    });

    // 2. If the visitor previously accepted, upgrade consent BEFORE the first ping
    //    so they get fully attributed pageviews on this load too.
    try {
        if (localStorage.getItem(STORAGE_KEY) === 'accept') {
            window.gtag('consent', 'update', {
                ad_storage: 'granted',
                ad_user_data: 'granted',
                ad_personalization: 'granted',
                analytics_storage: 'granted'
            });
        }
    } catch (e) { /* localStorage blocked — stay denied */ }

    // 3. Load gtag.js + fire the page_view (cookieless if denied, full if granted)
    (function loadGtag() {
        if (window.__ga4Loaded) return;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_ID;
        document.head.appendChild(s);
        window.gtag('js', new Date());
        window.gtag('config', GA4_ID, {
            // url_passthrough lets ad-click ids survive even when ad_storage is denied
            url_passthrough: true,
            // anonymized IP, lighter ping in denied state
            ads_data_redaction: true
        });
        window.__ga4Loaded = true;
    })();

    // -- Storage helpers --
    function safeGet() {
        try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    }
    function safeSet(value) {
        try { localStorage.setItem(STORAGE_KEY, value); } catch (e) {}
    }
    function safeRemove() {
        try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(HEATMAP_KEY); } catch (e) {}
    }
    // Clarity's own first party cookies, removed when someone rejects or resets their choice.
    function clearClarityCookies() {
        ['_clck', '_clsk'].forEach(function (n) {
            ['', '; domain=.' + window.location.hostname.replace(/^www\./, '')].forEach(function (d) {
                document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
            });
        });
    }
    // On heat map pages, an Accept only counts if it was given after the heat map was added.
    function safeSetChoice(value) {
        safeSet(value);
        if (value === 'accept' && CLARITY_ID) { try { localStorage.setItem(HEATMAP_KEY, '1'); } catch (e) {} }
    }
    function needsReask() {
        if (!CLARITY_ID) return false;
        try { return localStorage.getItem(STORAGE_KEY) === 'accept' && localStorage.getItem(HEATMAP_KEY) !== '1'; } catch (e) { return false; }
    }

    // -- Consent transitions --
    function grantConsent() {
        window.gtag('consent', 'update', {
            ad_storage: 'granted',
            ad_user_data: 'granted',
            ad_personalization: 'granted',
            analytics_storage: 'granted'
        });

        // Load Vercel Web Analytics (cookieless but still gated to keep the banner promise)
        if (!window.__vercelInsightsLoaded) {
            window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
            var s2 = document.createElement('script');
            s2.defer = true;
            s2.src = '/_vercel/insights/script.js';
            document.head.appendChild(s2);
            window.__vercelInsightsLoaded = true;
        }

        // Load Vercel Speed Insights
        if (!window.__vercelSpeedLoaded) {
            window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
            var s3 = document.createElement('script');
            s3.defer = true;
            s3.src = '/_vercel/speed-insights/script.js';
            document.head.appendChild(s3);
            window.__vercelSpeedLoaded = true;
        }

        // Load Meta Pixel (fbevents.js) and fire the deferred PageView.
        // Only injected after consent — never loads for rejected or first-visit users.
        if (!window.__metaPixelLoaded) {
            !function (f, b, e, v, n, t, s) {
                if (f.fbq) return;
                n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
                if (!f._fbq) f._fbq = n;
                n.push = n;
                n.loaded = !0;
                n.version = '2.0';
                n.queue = [];
                t = b.createElement(e);
                t.async = !0;
                t.src = v;
                s = b.getElementsByTagName(e)[0];
                s.parentNode.insertBefore(t, s);
            }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
            window.fbq('init', META_PIXEL_ID);
            window.fbq('track', 'PageView');
            window.__metaPixelLoaded = true;
        }

        // Load Microsoft Clarity on heat map pages. Analytics only: its advertising storage stays denied.
        if (CLARITY_ID && !window.__clarityLoaded) {
            window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
            window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
            var s4 = document.createElement('script');
            s4.async = true;
            s4.src = 'https://www.clarity.ms/tag/' + CLARITY_ID;
            document.head.appendChild(s4);
            window.__clarityLoaded = true;
        }
    }

    function denyConsent() {
        window.gtag('consent', 'update', {
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied',
            analytics_storage: 'denied'
        });

        // If Meta Pixel already loaded on this page (visitor accepted then revoked
        // via /legal), tell it to stop sending events for the rest of this session.
        // A full reload will then skip loading it entirely.
        if (window.fbq) {
            try { window.fbq('consent', 'revoke'); } catch (e) {}
        }
        if (window.clarity) {
            try { window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); window.clarity('stop'); } catch (e) {}
        }
        clearClarityCookies();
    }

    // -- Banner UI --
    function hideBanner(banner) {
        if (banner) banner.classList.add('hidden');
    }

    function init() {
        var banner = document.getElementById('cookie-banner');
        var consent = needsReask() ? null : safeGet();

        // Already accepted: load Vercel analytics, hide banner.
        // (GA4 consent was already upgraded in the bootstrap above.)
        if (consent === 'accept') {
            grantConsent();
            hideBanner(banner);
            return;
        }

        // Already rejected: hide banner, GA4 stays in denied/cookieless mode.
        if (consent === 'reject') {
            hideBanner(banner);
            return;
        }

        // First visit: show banner.
        if (banner) banner.classList.remove('hidden');

        var acceptBtn = document.getElementById('cookie-accept');
        var rejectBtn = document.getElementById('cookie-reject');

        if (acceptBtn) {
            acceptBtn.addEventListener('click', function () {
                safeSetChoice('accept');
                hideBanner(banner);
                grantConsent();
            });
        }

        if (rejectBtn) {
            rejectBtn.addEventListener('click', function () {
                safeSet('reject');
                hideBanner(banner);
                denyConsent();
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // -- Conversion events (Meta Pixel + GA4) --
    // Only CONFIRMED leads fire Meta "Lead" / GA4 "generate_lead":
    //   - a Calendly booking (any page with the widget: /book-a-call, landing pages)
    //   - a successful contact form submission (/contact?sent=1)
    // Clicks on "Book a call" buttons and email links are tracked as softer
    // intent signals, so Meta optimises on real leads rather than button taps.
    // Meta calls are guarded by `window.fbq` (nothing sent without consent).
    // gtag is always defined (Consent Mode above): full events after Accept,
    // anonymous cookieless pings otherwise. In GA4 (Admin > Events) mark
    // "generate_lead" as a Key event so it counts as a conversion.
    function metaEvent(name, params, custom) {
        if (!window.fbq) return;
        try { window.fbq(custom ? 'trackCustom' : 'track', name, params || {}); } catch (e) { /* noop */ }
    }
    function gaEvent(name, params) {
        try { window.gtag('event', name, params || {}); } catch (e) { /* noop */ }
        // The same event marks the visit in Clarity, so heat maps can be filtered by it.
        if (window.clarity) { try { window.clarity('event', name); } catch (e) { /* noop */ } }
    }
    function trackLead(source) {
        metaEvent('Lead', { content_name: source, content_category: 'discovery-call' });
        gaEvent('generate_lead', { lead_source: source, page_location: window.location.href });
    }

    function bindConversionEvents() {
        // 1. "Book a call" CTA clicks: in-page [data-book-cta] buttons on landing
        //    pages, or links to /book-a-call. Intent signal only, once per page load.
        // 2. Email link clicks: Meta "Contact", once per page load.
        // 3. Phone link clicks (tel:): Meta "Contact", once per page load.
        // 4. Links into the cost per lead calculator: intent signal only, once per page load.
        var ctaTracked = false, emailTracked = false, phoneTracked = false, calcTracked = false;
        document.addEventListener('click', function (evt) {
            var el = evt.target;
            while (el && el !== document.body) {
                if (el.tagName === 'A') {
                    var href = el.getAttribute('href') || '';
                    if (el.hasAttribute('data-book-cta') || href.indexOf('/book-a-call') === 0) {
                        if (ctaTracked) return;
                        ctaTracked = true;
                        metaEvent('BookCallClick', { content_category: 'discovery-call' }, true);
                        gaEvent('book_call_click', { link_url: href, page_location: window.location.href });
                    } else if (href.indexOf('mailto:') === 0) {
                        if (emailTracked) return;
                        emailTracked = true;
                        metaEvent('Contact', { content_name: 'email-click' });
                        gaEvent('email_click', { page_location: window.location.href });
                    } else if (href.indexOf('tel:') === 0) {
                        if (phoneTracked) return;
                        phoneTracked = true;
                        metaEvent('Contact', { content_name: 'phone-click' });
                        gaEvent('phone_click', { page_location: window.location.href });
                    } else if (href.indexOf('/cost-per-lead-calculator') === 0) {
                        if (calcTracked) return;
                        calcTracked = true;
                        metaEvent('CalculatorClick', { content_category: 'cost-calculator' }, true);
                        gaEvent('calculator_click', { link_url: href, page_location: window.location.href });
                    }
                    return;
                }
                el = el.parentNode;
            }
        }, true);

        // 6. Contact form submit: intent signal only. The confirmed Lead fires on
        //    the success page below, so a single enquiry is never counted twice.
        var form = document.getElementById('contact-form');
        if (form) {
            form.addEventListener('submit', function () {
                metaEvent('ContactFormSubmit', { content_category: 'contact-form' }, true);
            });
        }
        var calcForm = document.getElementById('calc-form');
        if (calcForm) {
            calcForm.addEventListener('submit', function () {
                metaEvent('ContactFormSubmit', { content_category: 'cost-calculator' }, true);
            });
        }

        // 7. Contact form success page (Formspree redirects to /contact?sent=1). Confirmed Lead.
        if (window.location.pathname.indexOf('/contact') === 0 &&
            window.location.search.indexOf('sent=1') !== -1) {
            trackLead('contact-form');
        }
        // Cost per lead calculator enquiry (Formspree redirects to /cost-per-lead-calculator?sent=1). Confirmed Lead.
        if (window.location.pathname.indexOf('/cost-per-lead-calculator') === 0 &&
            window.location.search.indexOf('sent=1') !== -1) {
            trackLead('cost-calculator');
        }

        // 8. Calendly confirmed booking (inline widget posts a message on completion).
        //    Meta "Schedule" + "Lead", GA4 "generate_lead" + "book_discovery_call".
        var bookingTracked = false;
        window.addEventListener('message', function (e) {
            if (e.origin !== 'https://calendly.com') return;
            if (!e.data || e.data.event !== 'calendly.event_scheduled') return;
            if (bookingTracked) return;
            bookingTracked = true;
            metaEvent('Schedule', { content_name: 'discovery-call-booked', content_category: 'discovery-call' });
            trackLead('discovery-call-booked');
            gaEvent('book_discovery_call', { page_location: window.location.href });
        }, false);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindConversionEvents);
    } else {
        bindConversionEvents();
    }

    // Public API so /legal#cookies can let users change their mind.
    window.UpscaleCookies = {
        currentConsent: function () { return safeGet(); },
        accept: function () { safeSetChoice('accept'); grantConsent(); },
        reject: function () { safeSet('reject'); denyConsent(); },
        reset: function () { safeRemove(); clearClarityCookies(); window.location.reload(); }
    };
})();
