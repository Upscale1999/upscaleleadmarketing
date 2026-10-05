/* UpScale cookie consent — Google Consent Mode v2 + Meta Pixel.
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
 * On Reject (or no choice) NO cookies are stored — only Google's cookieless
 * modelling pings — which keeps the setup UK-GDPR / PECR compliant.
 */
(function () {
    'use strict';

    var STORAGE_KEY = 'upscale-cookie-consent';
    var GA4_ID = 'G-JEHSHTGVQW';
    var META_PIXEL_ID = '1267081185544536';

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
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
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
    }

    // -- Banner UI --
    function hideBanner(banner) {
        if (banner) banner.classList.add('hidden');
    }

    function init() {
        var banner = document.getElementById('cookie-banner');
        var consent = safeGet();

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
                safeSet('accept');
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

    // -- Meta Pixel conversion events --
    // Standard events: docs.facebook.com/business/help/402791146561655
    // Both fire the "Lead" standard event so Meta Ads can optimise on a single
    // canonical conversion. All calls are guarded by `window.fbq` so nothing
    // happens for visitors who rejected or ignored the banner.
    function trackLead(source) {
        if (!window.fbq) return;
        try {
            window.fbq('track', 'Lead', {
                content_name: source,
                content_category: 'discovery-call'
            });
        } catch (e) { /* noop */ }
    }

    // -- Google Analytics 4 conversion events --
    // gtag is always defined (Consent Mode above), so these send full events after
    // Accept and anonymous cookieless pings otherwise. Mark "generate_lead" as a
    // Key event in GA4 (Admin > Events) so it counts as a conversion.
    function gaEvent(name, params) {
        try { window.gtag('event', name, params || {}); } catch (e) { /* noop */ }
    }

    function bindConversionEvents() {
        // 1. Any "Book a Discovery Call" CTA: links to /book-a-call, or in-page
        //    [data-book-cta] buttons on landing pages. Once per page load so
        //    pages with several CTAs don't inflate the Lead count.
        var ctaLeadTracked = false, ctaGaTracked = false;
        document.addEventListener('click', function (evt) {
            if (ctaLeadTracked) return;
            var el = evt.target;
            while (el && el !== document.body) {
                if (el.tagName === 'A' && (el.hasAttribute('data-book-cta') ||
                    (el.getAttribute('href') || '').indexOf('/book-a-call') === 0)) {
                    if (window.fbq) ctaLeadTracked = true;
                    trackLead('discovery-call-cta');
                    if (!ctaGaTracked) {
                        ctaGaTracked = true;
                        gaEvent('book_call_click', { link_url: el.getAttribute('href') || '', page_location: window.location.href });
                    }
                    return;
                }
                el = el.parentNode;
            }
        }, true);

        // 2. Contact form submission (contact.html only, id="contact-form")
        var form = document.getElementById('contact-form');
        if (form) {
            form.addEventListener('submit', function () {
                trackLead('contact-form');
            });
        }

        // 3. Contact form success page (Formspree redirects to /contact?sent=1)
        //    Fires "Lead" as the confirmed conversion — the raw submit above
        //    is fine as a signal, this one is the confirmed successful submission.
        if (window.location.pathname.indexOf('/contact') === 0 &&
            window.location.search.indexOf('sent=1') !== -1) {
            trackLead('contact-form-success');
            gaEvent('generate_lead', { lead_source: 'contact_form' });
        }

        // 4. Calendly confirmed booking on /book-a-call
        //    Calendly's inline widget posts a message when the visitor completes
        //    the booking flow. We fire the standard Meta Pixel "Schedule" event
        //    (a stronger signal than Lead — actual booked call, not just click).
        //    We also fire Lead so the existing Custom Conversions still count it.
        window.addEventListener('message', function (e) {
            if (e.origin !== 'https://calendly.com') return;
            if (!e.data || typeof e.data !== 'object') return;
            if (typeof e.data.event !== 'string') return;
            if (e.data.event.indexOf('calendly.') !== 0) return;

            if (e.data.event === 'calendly.event_scheduled') {
                gaEvent('generate_lead', { lead_source: 'discovery_call_booking' });
                gaEvent('book_discovery_call', { page_location: window.location.href });
                if (window.fbq) {
                    try {
                        window.fbq('track', 'Schedule', {
                            content_name: 'discovery-call-booked',
                            content_category: 'discovery-call'
                        });
                        // Also fire Lead so it rolls up into the same custom
                        // conversion the visitor's initial click was optimising for.
                        window.fbq('track', 'Lead', {
                            content_name: 'discovery-call-booked',
                            content_category: 'discovery-call'
                        });
                    } catch (err) { /* noop */ }
                }
            }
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
        accept: function () { safeSet('accept'); grantConsent(); },
        reject: function () { safeSet('reject'); denyConsent(); },
        reset: function () { safeRemove(); window.location.reload(); }
    };
})();
