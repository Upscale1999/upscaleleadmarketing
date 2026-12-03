/* Lead forwarder for the cost per lead calculator.
   The browser posts here; this forwards to the osenovo workflow webhook so the
   URL never appears in page source. The webhook lives in OSENOVO_WEBHOOK_URL,
   set as a secret in Vercel.

   This is also where the Meta Conversions API call will go once the dataset id
   and access token exist, which is the reason it is a function and not a second
   fetch from the page. */

const FIELDS = [
    'name', 'company', 'email', 'phone',
    'sector', 'service', 'monthly_budget', 'close_rate', 'customer_value', 'estimate',
    'source', 'page_url'
];

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ ok: false, error: 'method_not_allowed' });
    }

    const body = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});

    // Honeypot. Bots fill it, people never see it. Answer normally so whatever
    // filled it does not learn that it was caught.
    if (body._gotcha) return res.status(200).json({ ok: true });

    const email = String(body.email || '').trim();
    const name = String(body.name || '').trim();
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return res.status(400).json({ ok: false, error: 'missing_fields' });
    }

    const lead = {};
    for (const key of FIELDS) {
        const v = body[key];
        if (v !== undefined && v !== null && String(v).trim() !== '') {
            lead[key] = String(v).slice(0, 500);
        }
    }
    lead.submitted_at = new Date().toISOString();

    const hook = process.env.OSENOVO_WEBHOOK_URL;
    if (!hook) {
        console.error('[lead] OSENOVO_WEBHOOK_URL is not set');
        return res.status(200).json({ ok: true, crm: false, reason: 'not_configured' });
    }

    try {
        // Give up rather than hold the visitor's submit open.
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(hook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(lead),
            signal: ctrl.signal
        });
        clearTimeout(timer);

        if (!r.ok) {
            const text = await r.text().catch(() => '');
            console.error('[lead] webhook rejected', r.status, text.slice(0, 300));
            return res.status(200).json({ ok: true, crm: false, status: r.status });
        }
        return res.status(200).json({ ok: true, crm: true });
    } catch (e) {
        // The visitor already gave their details and Formspree has a copy, so a
        // CRM failure is logged, not shown.
        console.error('[lead] webhook failed', e && e.message);
        return res.status(200).json({ ok: true, crm: false, error: 'webhook_failed' });
    }
};

function safeParse(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
