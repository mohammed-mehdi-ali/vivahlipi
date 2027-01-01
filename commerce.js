import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const PRICE = 49900;
export const CURRENCY = 'INR';
const fail = (status, message) => Object.assign(new Error(message), {status});
const hash = value => createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => createHmac('sha256', key).update(value).digest('hex');
const equal = (a,b) => typeof a === 'string' && typeof b === 'string' && /^[a-f0-9]{64}$/i.test(a) && /^[a-f0-9]{64}$/i.test(b) && timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const tokenHash = req => {
  const token = req.headers['x-purchase-token'];
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw fail(402, 'A verified purchase is required.');
  return hash(token);
};
export const checkoutConfig = env => ({required:true, available:Boolean(env?.RAZORPAY_KEY_ID && env?.RAZORPAY_KEY_SECRET),
  amount:PRICE, currency:CURRENCY, testMode:Boolean(env?.RAZORPAY_KEY_ID?.startsWith('rzp_test_'))});
export const purchaseOwnerToken = (token, id, secret) => createHmac('sha256',secret).update('invitation-owner:' + token + ':' + id).digest('base64url');
async function gateway(env, path, options={}) {
  const auth = Buffer.from(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET).toString('base64');
  let response;
  try { response = await fetch('https://api.razorpay.com/v1/' + path, {...options, signal:AbortSignal.timeout(12000),
    headers:{Authorization:'Basic ' + auth,'Content-Type':'application/json'}}); }
  catch { throw fail(503, 'Payment service is temporarily unavailable.'); }
  if (!response.ok) throw fail(502, 'Payment service could not complete the request.');
  return response.json();
}
function validCaptured(payment, orderId) {
  return payment && /^pay_[A-Za-z0-9]+$/.test(payment.id || '') && payment.order_id === orderId &&
    payment.status === 'captured' && payment.amount === PRICE && payment.currency === CURRENCY && !payment.amount_refunded;
}
async function markPaid(db, orderId, payment) {
  if (!validCaptured(payment, orderId)) return false;
  const result = await db.prepare(`UPDATE purchases SET status='paid', payment_id=?
    WHERE order_id=? AND status IN ('pending','paid') AND (payment_id IS NULL OR payment_id=?)`)
    .bind(payment.id,orderId,payment.id).run();
  return Boolean(result.meta.changes);
}
async function rowFor(db, req) {
  const row = await db.prepare('SELECT * FROM purchases WHERE token_hash=?').bind(tokenHash(req)).first();
  if (!row) throw fail(404, 'Purchase not found in this browser.');
  return row;
}
async function rawBody(req) {
  let size=0; const chunks=[];
  for await (const chunk of req) { size += chunk.length; if (size > 128000) throw fail(413,'Request is too large.'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
export async function handleCommerce(req, res, pathname, env, send, jsonBody, adminToken, readInvitation) {
  const db = env?.DB, config = checkoutConfig(env);
  if (!db) throw fail(503,'Checkout is unavailable.');
  if (pathname === '/api/checkout/webhook' && req.method === 'POST') {
    if (!env.RAZORPAY_WEBHOOK_SECRET) throw fail(503,'Webhook is not configured.');
    const raw = await rawBody(req);
    if (!equal(hmac(env.RAZORPAY_WEBHOOK_SECRET,raw),req.headers['x-razorpay-signature'])) throw fail(403,'Invalid webhook signature.');
    let event; try { event = JSON.parse(raw.toString('utf8')); } catch { throw fail(400,'Invalid webhook.'); }
    if (event.event === 'payment.captured') {
      const p = event.payload?.payment?.entity;
      if (p?.order_id) await markPaid(db,p.order_id,p);
    } else if (event.event === 'payment.refunded') {
      const id = event.payload?.payment?.entity?.id || event.payload?.refund?.entity?.payment_id;
      if (/^pay_[A-Za-z0-9]+$/.test(id || '')) await db.prepare("UPDATE purchases SET status='refunded' WHERE payment_id=?").bind(id).run();
    }
    return send(res,200,{ok:true});
  }
  if (pathname === '/api/checkout/order' && req.method === 'POST') {
    if (!config.available) throw fail(503,'Online payments are being set up. Please contact the studio.');
    const token = randomBytes(32).toString('base64url'), digest = hash(token);
    const order = await gateway(env,'orders',{method:'POST',body:JSON.stringify({amount:PRICE,currency:CURRENCY,receipt:'vl_' + digest.slice(0,30)})});
    if (!/^order_[A-Za-z0-9]+$/.test(order.id || '') || order.amount !== PRICE || order.currency !== CURRENCY) throw fail(502,'Invalid payment order.');
    await db.prepare('INSERT INTO purchases (token_hash,order_id,status,created_at) VALUES (?,?,?,?)')
      .bind(digest,order.id,'pending',Date.now()).run();
    return send(res,201,{token,orderId:order.id,keyId:env.RAZORPAY_KEY_ID,amount:PRICE,currency:CURRENCY,testMode:config.testMode});
  }
  if (pathname === '/api/checkout/verify' && req.method === 'POST') {
    if (!config.available) throw fail(503,'Checkout is unavailable.');
    const row = await rowFor(db,req), body = await jsonBody(req,8000);
    const paymentId = body.razorpay_payment_id;
    if (body.razorpay_order_id !== row.order_id || !/^pay_[A-Za-z0-9]+$/.test(paymentId || '') ||
      !equal(hmac(env.RAZORPAY_KEY_SECRET,row.order_id + '|' + paymentId),body.razorpay_signature)) throw fail(403,'Payment signature could not be verified.');
    const payment = await gateway(env,'payments/' + paymentId);
    if (validCaptured(payment,row.order_id)) await markPaid(db,row.order_id,payment);
    else if (payment.status === 'authorized' && payment.order_id === row.order_id && payment.amount === PRICE && payment.currency === CURRENCY) {
      await db.prepare("UPDATE purchases SET payment_id=? WHERE order_id=? AND status='pending'").bind(paymentId,row.order_id).run();
    } else throw fail(402,'Payment has not been captured.');
  } else if (!(pathname === '/api/checkout/status' && req.method === 'POST')) throw fail(404,'Checkout endpoint not found.');
  let row = await rowFor(db,req);
  if (row.status === 'pending' && config.available) {
    const result = await gateway(env,'orders/' + row.order_id + '/payments');
    const payment = (result.items || []).find(p => validCaptured(p,row.order_id));
    if (payment) { await markPaid(db,row.order_id,payment); row = await rowFor(db,req); }
    else {
      const authorized = (result.items || []).find(p => p.status === 'authorized' && p.order_id === row.order_id && p.amount === PRICE && p.currency === CURRENCY);
      if (authorized && /^pay_[A-Za-z0-9]+$/.test(authorized.id || '')) {
        await db.prepare("UPDATE purchases SET payment_id=? WHERE order_id=? AND status='pending'").bind(authorized.id,row.order_id).run();
        row = await rowFor(db,req);
      }
    }
  }
  let ownerToken;
  if (row.status === 'paid' && row.invitation_id) {
    try { await readInvitation(row.invitation_id); ownerToken = purchaseOwnerToken(req.headers['x-purchase-token'],row.invitation_id,adminToken); }
    catch (error) {
      if (error.status !== 404) throw error;
      if (Date.now() - row.claimed_at > 60000) {
        await releasePurchase(db,row.token_hash,row.invitation_id); row = {...row,invitation_id:null};
      }
    }
  }
  return send(res,200,{status:row.status,orderId:row.order_id,paymentPending:row.status === 'pending' && Boolean(row.payment_id),
    ...(config.available ? {keyId:env.RAZORPAY_KEY_ID,amount:PRICE,currency:CURRENCY,testMode:config.testMode} : {}),
    ...(ownerToken ? {invitationId:row.invitation_id,ownerToken} : {})});
}
export async function claimPurchase(db, req, id) {
  const digest = tokenHash(req);
  const result = await db.prepare(`UPDATE purchases SET invitation_id=?, claimed_at=?
    WHERE token_hash=? AND status='paid' AND invitation_id IS NULL`).bind(id,Date.now(),digest).run();
  if (!result.meta.changes) throw fail(409,'This purchase is unpaid or already used. Check your purchase status.');
  return digest;
}
export async function releasePurchase(db, digest, id) {
  await db.prepare('UPDATE purchases SET invitation_id=NULL, claimed_at=NULL WHERE token_hash=? AND invitation_id=?').bind(digest,id).run();
}
