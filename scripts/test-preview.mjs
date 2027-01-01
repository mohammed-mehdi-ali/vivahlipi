import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const db = new DatabaseSync(':memory:');
for (const name of ['0001_storage.sql','0002_commerce.sql','0003_manual_orders.sql'])
  db.exec(await readFile(new URL('../cloudflare/migrations/' + name,import.meta.url),'utf8'));
function prepare(sql, args=[]) {
  const stmt = db.prepare(sql);
  return {
    bind(...values) { return prepare(sql,values); },
    async first() { return stmt.get(...args) || null; },
    async all() { return {results:stmt.all(...args)}; },
    async run() { return {meta:{changes:Number(stmt.run(...args).changes)}}; }
  };
}
const DB = {prepare, async batch(items) {
  db.exec('BEGIN');
  try { const result = []; for (const item of items) result.push(await item.run()); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}};
let sent = 0;
process.env.CONTACT_ADMIN_TOKEN = randomBytes(32).toString('base64url');
process.env.ENQUIRY_EMAIL = 'preview@example.com';
globalThis[Symbol.for('vivahlipi.cloudflare')] = {DB,LOCAL_PREVIEW:'1',
  CLOUDFLARE_EMAIL_FROM:'sender@example.com', EMAIL:{async send() { sent++; }}};
const {handleRequest} = await import('../server.js');
async function request(method, url, body, extra={}) {
  const headers = {host:'127.0.0.1:8787','content-type':'application/json',...extra};
  const req = {method,url,headers,protocol:'http:',socket:{remoteAddress:'local'},
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)); }};
  let status, result;
  const res = {setHeader() {}, writeHead(code) { status=code; }, end(value) { result=JSON.parse(value); }};
  await handleRequest(req,res);
  return {status,body:result};
}
assert.equal((await request('GET','/api/site')).body.checkout.preview,true);
const order = await request('POST','/api/checkout/preview',{});
assert.equal(order.status,201);
const invitation = {template:'palace-ivory',name1:'Demo',name2:'Couple',date:'2030-01-01T18:00',
  timezone:'Asia/Kolkata',venue:'Demo Hall',message:'Test',events:[]};
assert.equal((await request('POST','/api/invitations',invitation)).status,402);
const auth = {'x-purchase-token':order.body.token};
const published = await request('POST','/api/invitations',invitation,auth);
assert.equal(published.status,201);
assert.equal((await request('POST','/api/invitations',invitation,auth)).status,409);
assert.equal((await request('GET','/api/invitations/' + published.body.invitation.id)).status,200);
const contact = await request('POST','/api/contact',{name:'Demo',email:'preview@example.com',topic:'General enquiry',message:'Test'});
assert.equal(contact.body.delivery,'preview');
assert.equal(sent,1);
const remote = await request('POST','/api/checkout/preview',{}, {host:'example.com'});
assert.equal(remote.status,404);
const orderRequest = await request('POST','/api/manual/orders',{name:'Demo',email:'preview@example.com',template:'palace-ivory'});
assert.equal(orderRequest.status,201);
const orderId = orderRequest.body.reference;
assert.equal((await request('POST','/api/manual/orders/' + orderId + '/approve',{})).status,403);
const studio = {authorization:'Bearer ' + process.env.CONTACT_ADMIN_TOKEN};
const approved = await request('POST','/api/manual/orders/' + orderId + '/approve',{},studio);
assert.equal(approved.status,200);
const claim = {'x-purchase-token':approved.body.token};
assert.equal((await request('POST','/api/manual/claim',{},claim)).body.template,'palace-ivory');
const manualPublish = await request('POST','/api/invitations',invitation,claim);
assert.equal(manualPublish.status,201);
assert.equal((await request('POST','/api/manual/orders/' + orderId + '/approve',{},studio)).status,409);
assert.equal((await request('POST','/api/manual/claim',{},claim)).body.used,true);
console.log('PASS: preview, contact, manual order approval, private claim, single-use publishing and access controls');
