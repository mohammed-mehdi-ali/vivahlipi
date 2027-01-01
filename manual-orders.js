import { createHash, randomBytes } from 'node:crypto';
import { findTemplate } from './public/catalog.js';
import { checkoutConfig } from './commerce.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const fail = (status,message) => Object.assign(new Error(message),{status});
const clean = (value,n) => typeof value === 'string' ? value.trim().slice(0,n) : '';
const validId = /^[A-Za-z0-9_-]{16}$/;

export async function handleManualOrders(req,res,path,env,send,jsonBody,studioAuthorize,notify) {
  const db = env.DB;
  if (path === '/api/manual/orders' && req.method === 'POST') {
    if (checkoutConfig(env).available) throw fail(409,'Online checkout is available. Please use the invitation builder.');
    const body = await jsonBody(req);
    const name=clean(body.name,100), email=clean(body.email,180), phone=clean(body.phone,40);
    const template=clean(body.template,50), message=clean(body.message,1000);
    const design=findTemplate(template);
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !design || design.archived)
      throw fail(400,'Choose an available design and enter your name and valid email.');
    const id=randomBytes(12).toString('base64url'), now=Date.now();
    await db.prepare('INSERT INTO manual_orders (id,name,email,phone,template,message,status,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id,name,email,phone,template,message,'pending',now).run();
    const enquiry = {id:randomBytes(16).toString('hex'),name,email,phone,topic:'Invitation order',
      message:['Order reference: ' + id,'Design: ' + design.name,'',message || 'No additional notes.'].join('\n'),
      receivedAt:new Date(now).toISOString()};
    const delivery = await notify(enquiry);
    return send(res,201,{reference:id,delivery});
  }
  if (path === '/api/manual/claim' && req.method === 'POST') {
    const token=req.headers['x-purchase-token'];
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw fail(403,'Invalid invitation access link.');
    const row=await db.prepare(`SELECT m.template,p.status,p.invitation_id FROM manual_orders m
      JOIN purchases p ON p.token_hash=m.token_hash WHERE m.token_hash=? AND m.status='paid'`).bind(hash(token)).first();
    if (!row || row.status !== 'paid') throw fail(403,'This invitation access link is invalid.');
    return send(res,200,{template:row.template,used:Boolean(row.invitation_id)});
  }
  studioAuthorize(req);
  if (path === '/api/manual/orders' && req.method === 'GET') {
    const rows=await db.prepare(`SELECT m.id,m.name,m.email,m.phone,m.template,m.message,m.status,m.created_at,
      p.invitation_id FROM manual_orders m LEFT JOIN purchases p ON p.token_hash=m.token_hash
      ORDER BY m.created_at DESC LIMIT 200`).all();
    return send(res,200,{orders:rows.results});
  }
  const match=path.match(/^\/api\/manual\/orders\/([A-Za-z0-9_-]{16})\/approve$/);
  if (match && validId.test(match[1]) && req.method === 'POST') {
    const id=match[1], token=randomBytes(32).toString('base64url'), digest=hash(token), now=Date.now();
    const orderId='manual_' + id;
    // Both statements run atomically. Reissuing invalidates the previous unused link.
    const result=await db.batch([
      db.prepare(`INSERT INTO purchases (token_hash,order_id,status,created_at)
        SELECT ?,?,'paid',? FROM manual_orders WHERE id=? AND status='pending'`).bind(digest,orderId,now,id),
      db.prepare(`UPDATE purchases SET token_hash=? WHERE order_id=? AND status='paid' AND invitation_id IS NULL
        AND token_hash<>? AND EXISTS (SELECT 1 FROM manual_orders WHERE id=? AND status='paid')`).bind(digest,orderId,digest,id),
      db.prepare(`UPDATE manual_orders SET status='paid',token_hash=?,paid_at=COALESCE(paid_at,?)
        WHERE id=? AND EXISTS (SELECT 1 FROM purchases WHERE order_id=? AND token_hash=?)`).bind(digest,now,id,orderId,digest)
    ]);
    if (!result[2].meta.changes) throw fail(409,'Order not found or the invitation has already been published.');
    return send(res,200,{token});
  }
  throw fail(404,'Order endpoint not found.');
}
