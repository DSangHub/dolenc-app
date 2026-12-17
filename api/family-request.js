const { createClient } = require('@supabase/supabase-js');
const { user, respond, canAccessFamilyRequest } = require('./_lib');
const crypto = require('node:crypto');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return respond(res, 405, { error: 'Method not allowed' });
  try {
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false }
    });
    const u = await user(req, db);
    if (!u.email_confirmed_at || !u.email || u.is_anonymous) return respond(res, 403, { error: 'Verify your email first' });
    const x = req.body || {};
    if (x.action === 'view') {
      if (typeof x.id !== 'string' || typeof x.code !== 'string' || !/^[a-f0-9]{32}$/.test(x.code))
        return respond(res, 404, { error: 'Request unavailable' });
      const { data } = await db.from('dolenc_family_requests')
        .select('title,description,category,goal_cents,invite_emails,access_hash,access_mode')
        .eq('id', x.id).maybeSingle();
      if (!canAccessFamilyRequest(data, u, x.code)) return respond(res, 404, { error: 'Request unavailable' });
      return respond(res, 200, { title: data.title, description: data.description, category: data.category, goal_cents: data.goal_cents });
    }
    const accessMode = x.access_mode === undefined ? 'email' : x.access_mode;
    if (!['email','hashtag'].includes(accessMode)) return respond(res, 400, { error: 'Choose an invitation method' });
    const emails = Array.isArray(x.emails)
      ? [...new Set(x.emails.filter(e => typeof e === 'string').map(e => e.trim().toLowerCase()))]
      : [];
    const validInvites = accessMode === 'email'
      ? emails.length >= 1 && emails.length <= 50 && !emails.some(e => e.length > 254 || !/^\S+@\S+\.\S+$/.test(e))
      : (x.emails === undefined || (Array.isArray(x.emails) && x.emails.length === 0));
    if (!validInvites || !['pet','illness','accident','funeral'].includes(x.category) ||
        typeof x.title !== 'string' || !x.title.trim() || x.title.length > 120 ||
        typeof x.description !== 'string' || !x.description.trim() || x.description.length > 2000 ||
        !Number.isInteger(x.goal_cents) || x.goal_cents < 1500 || x.goal_cents > 5000000)
      return respond(res, 400, { error: 'Check request details and invitation method' });
    const code = crypto.randomBytes(16).toString('hex');
    const { data, error } = await db.from('dolenc_family_requests').insert({
      owner_id: u.id, category: x.category, title: x.title.trim(), description: x.description.trim(),
      goal_cents: x.goal_cents, access_mode: accessMode, invite_emails: emails,
      access_hash: crypto.createHash('sha256').update(code).digest('hex')
    }).select('id').single();
    if (error) throw error;
    return respond(res, 201, { id: data.id, code });
  } catch (e) {
    return respond(res, 400, { error: 'Sign in or check request details' });
  }
};
