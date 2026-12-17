const Stripe=require('stripe');const {createClient}=require('@supabase/supabase-js');
function env(){const mode=process.env.STRIPE_MODE||'test';if(mode!=='test')throw Error('Live payments disabled pending payment data isolation and verification');for(const k of ['STRIPE_SECRET_KEY','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'])if(!process.env[k])throw Error('Missing server configuration: '+k);if(!process.env.STRIPE_SECRET_KEY.startsWith('sk_test_'))throw Error('Sandbox only: Stripe test key required');return {stripe:new Stripe(process.env.STRIPE_SECRET_KEY),db:createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})}}
async function user(req,db){const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');if(!token)throw Error('Sign in required');const {data,error}=await db.auth.getUser(token);if(error||!data.user)throw Error('Invalid session');return data.user}
function respond(res,status,data){res.status(status).json(data)}
function fail(res,e){respond(res,/session|Sign in/.test(e.message)?401:400,{error:e.message||'Request failed'})}
// Read-only live connection; never used by sandbox checkout or webhook.
function liveStripe(){const key=process.env.STRIPE_LIVE_SECRET_KEY;if(!key||!key.startsWith('sk_live_'))throw Error('Live Stripe secret key missing or invalid prefix');return new Stripe(key);}
// The same authorization rule must be used for viewing and checkout.
function canAccessFamilyRequest(request, account, code) {
  if (!request || !account?.email_confirmed_at || !account.email || account.is_anonymous ||
      typeof code !== 'string' || !/^[a-f0-9]{32}$/.test(code) ||
      typeof request.access_hash !== 'string' || !/^[a-f0-9]{64}$/.test(request.access_hash)) return false;
  const crypto = require('node:crypto');
  const digest = crypto.createHash('sha256').update(code).digest();
  if (!crypto.timingSafeEqual(digest, Buffer.from(request.access_hash, 'hex'))) return false;
  if (request.access_mode === 'hashtag') return Array.isArray(request.invite_emails) && request.invite_emails.length === 0;
  return request.access_mode === 'email' && Array.isArray(request.invite_emails) &&
    request.invite_emails.includes(account.email.toLowerCase());
}
module.exports={env,user,respond,fail,liveStripe,canAccessFamilyRequest};