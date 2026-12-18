const { createClient } = require('@supabase/supabase-js');
const { user, respond, canAccessFamilyRequest } = require('./_lib');
const crypto = require('node:crypto');
const fields = 'id,title,description,category,goal_cents,support_method,fundraiser_url,venmo_group_name';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeFundraiser(input) {
  if (typeof input !== 'string' || input.length > 2048) return null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    const path = u.pathname.replace(/\/$/, '');
    if (['gofundme.com','www.gofundme.com'].includes(u.hostname) && /^\/f\/[A-Za-z0-9_-]+$/.test(path)) {
      const v = 'https://www.gofundme.com' + path;
      return v.length <= 512 ? v : null;
    }
    if (u.hostname === 'gofund.me' && /^\/[A-Za-z0-9]+$/.test(path)) {
      const v = 'https://gofund.me' + path;
      return v.length <= 512 ? v : null;
    }
  } catch {}
  return null;
}
function supportFields(x) {
  if (x.support_method === 'venmo') {
    const name = typeof x.venmo_group_name === 'string' ? x.venmo_group_name.trim() : '';
    if (name.length < 3 || name.length > 80 || x.shared_expenses_confirmed !== true || x.fundraiser_url) return null;
    return { support_method: 'venmo', venmo_group_name: name, fundraiser_url: null };
  }
  if (x.support_method === 'gofundme') {
    const url = normalizeFundraiser(x.fundraiser_url);
    if (!url || x.venmo_group_name) return null;
    return { support_method: 'gofundme', fundraiser_url: url, venmo_group_name: null };
  }
  return null;
}
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return respond(res, 405, { error: 'Method not allowed' });
  try {
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const u = await user(req, db);
    if (!u.email_confirmed_at || !u.email || u.is_anonymous) return respond(res, 403, { error: 'Verify your email first' });
    const x = req.body || {};
    if (x.action === 'view') {
      if (typeof x.id !== 'string' || !uuid.test(x.id) || typeof x.code !== 'string' || !/^[a-f0-9]{32}$/.test(x.code))
        return respond(res, 404, { error: 'Request unavailable' });
      const { data, error } = await db.from('dolenc_family_requests')
        .select(fields + ',invite_emails,access_hash,access_mode').eq('id', x.id).maybeSingle();
      if (error || !canAccessFamilyRequest(data, u, x.code)) return respond(res, 404, { error: 'Request unavailable' });
      const { title, description, category, goal_cents, support_method, fundraiser_url, venmo_group_name } = data;
      return respond(res, 200, { title, description, category, goal_cents, support_method, fundraiser_url, venmo_group_name });
    }
    if (x.action === 'list') {
      const { data, error } = await db.from('dolenc_family_requests')
        .select('id,title,category,goal_cents,support_method,fundraiser_url,venmo_group_name,created_at')
        .eq('owner_id', u.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return respond(res, 200, { requests: data || [] });
    }
    if (x.action === 'update_support') {
      const support = supportFields(x);
      if (!support || typeof x.id !== 'string' || !uuid.test(x.id))
        return respond(res, 400, { error: 'Choose a support method and enter valid details' });
      const { data, error } = await db.from('dolenc_family_requests').update(support)
        .eq('id', x.id).eq('owner_id', u.id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) return respond(res, 404, { error: 'Request unavailable' });
      return respond(res, 200, { saved: true });
    }
    if (x.action !== undefined && x.action !== 'create') return respond(res, 400, { error: 'Invalid action' });
    const support = supportFields(x);
    if (!support) return respond(res, 400, { error: 'Choose Venmo Groups for agreed shared expenses or enter a valid GoFundMe fundraiser link' });
    const accessMode = x.access_mode === undefined ? 'email' : x.access_mode;
    if (!['email','hashtag'].includes(accessMode)) return respond(res, 400, { error: 'Choose an invitation method' });
    const emails = Array.isArray(x.emails)
      ? [...new Set(x.emails.filter(e => typeof e === 'string').map(e => e.trim().toLowerCase()))] : [];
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
      access_hash: crypto.createHash('sha256').update(code).digest('hex'), ...support
    }).select('id').single();
    if (error) throw error;
    return respond(res, 201, { id: data.id, code });
  } catch {
    return respond(res, 400, { error: 'Sign in or check request details, then retry' });
  }
};
