import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { handleCommerce, claimPurchase, releasePurchase, PRICE } from '../commerce.js';

const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../cloudflare/migrations/0002_commerce.sql', import.meta.url),'utf8'));
const db = {prepare(query) { const statement=sql.prepare(query); return {bind(...args) {return {
  first:async () => statement.get(...args), run:async () => ({meta:{changes:Number(statement.run(...args).changes)}}),
  all:async () => ({results:statement.all(...args)})
}; }}; }};
const env={DB:db,RAZORPAY_KEY_ID:'rzp_test_example',RAZORPAY_KEY_SECRET:'test-key-secret',RAZORPAY_WEBHOOK_SECRET:'test-webhook-secret'};
const payment={id:'pay_Test123',order_id:'order_Test123',status:'captured',amount:PRICE,currency:'INR',amount_refunded:0};
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,options) => {
  assert.match(options.headers.Authorization,/^Basic /);
  if (String(url).endsWith('/orders')) return Response.json({id:payment.order_id,amount:PRICE,currency:'INR'});
  if (String(url).endsWith('/payments/' + payment.id)) return Response.json(payment);
  throw new Error('Unexpected request');
};
const sign=(secret,value) => createHmac('sha256',secret).update(value).digest('hex');
const send=(_res,status,body) => ({status,body});
async function call(path,body={},headers={}) {
  const req={method:'POST',headers,body,async *[Symbol.asyncIterator]() {yield Buffer.from(body.raw || '');}};
  return handleCommerce(req,{},'/api/checkout/' + path,env,send,async r=>r.body,'admin-secret',async()=>({}));
}
try {
  const order=(await call('order')).body; assert.equal(order.amount,49900);
  const headers={'x-purchase-token':order.token};
  await assert.rejects(call('verify',{razorpay_order_id:order.orderId,razorpay_payment_id:payment.id,razorpay_signature:'0'.repeat(64)},headers),{status:403});
  await assert.rejects(claimPurchase(db,{headers},'unpaid'),{status:409});
  const verified=await call('verify',{razorpay_order_id:order.orderId,razorpay_payment_id:payment.id,
    razorpay_signature:sign(env.RAZORPAY_KEY_SECRET,order.orderId + '|' + payment.id)},headers);
  assert.equal(verified.body.status,'paid');
  const digest=await claimPurchase(db,{headers},'invite123');
  await assert.rejects(claimPurchase(db,{headers},'invite456'),{status:409});
  const restored=await call('status',{},headers);assert.equal(restored.body.invitationId,'invite123');assert.ok(restored.body.ownerToken);
  await releasePurchase(db,digest,'invite123');
  const raw=JSON.stringify({event:'payment.refunded',payload:{payment:{entity:{id:payment.id}}}});
  await assert.rejects(call('webhook',{raw},{'x-razorpay-signature':'0'.repeat(64)}),{status:403});
  await call('webhook',{raw},{'x-razorpay-signature':sign(env.RAZORPAY_WEBHOOK_SECRET,raw)});
  await assert.rejects(claimPurchase(db,{headers},'invite789'),{status:409});
  console.log('PASS: order creation, signature checks, captured payment, single-use entitlement, recovery and refund');
} finally {globalThis.fetch=originalFetch;sql.close();}
