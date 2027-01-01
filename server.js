import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { createStorage } from './vercel-storage.js';
import { findTemplate, registerTemplates } from './public/catalog.js';
import { defaultContent, featureIcons } from './public/site-content.js';
import { checkoutConfig, handleCommerce, claimPurchase, releasePurchase, purchaseOwnerToken } from './commerce.js';
import { handleManualOrders } from './manual-orders.js';

const cloudflare = Boolean(globalThis[Symbol.for('vivahlipi.cloudflare')]);
const root = cloudflare ? '/app' : path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, 'data');
const vercel = process.env.VERCEL === '1';
if (vercel && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) throw new Error('Vercel requires a private Blob store.');
const {fs, cloud, databaseLimit} = await createStorage(dataDir);
await fs.mkdir(path.join(dataDir, 'invitations'), { recursive: true });
let siteConfig = {};
try { siteConfig = JSON.parse(await fs.readFile(path.join(root, 'site-config.json'), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') console.error('Could not read site-config.json:', error.message); }
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const production = process.env.NODE_ENV === 'production';
const configuredAdminToken = process.env.CONTACT_ADMIN_TOKEN ||
  (process.env.CONTACT_ADMIN_TOKEN_FILE ? (await fs.readFile(process.env.CONTACT_ADMIN_TOKEN_FILE, 'utf8')).trim() : '');
let publicOrigin = '';
if (process.env.PUBLIC_ORIGIN) {
  const origin = new URL(process.env.PUBLIC_ORIGIN);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash)
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin without a path.');
  publicOrigin = origin.origin;
}
if ((production || cloudflare) && ((!publicOrigin && !vercel && !cloudflare) || configuredAdminToken.length < 32))
  throw new Error('Production requires PUBLIC_ORIGIN and a studio token of at least 32 characters.');
const trustedProxy = process.env.TRUST_PROXY === '1';
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.mp3':'audio/mpeg', '.wav':'audio/wav', '.ogg':'audio/ogg', '.ttf':'font/ttf', '.txt':'text/plain; charset=utf-8' };
const hash = value => createHash('sha256').update(value).digest('hex');
const keyFile = path.join(dataDir, 'studio-access.key');
let inboxToken = configuredAdminToken;
if (inboxToken && inboxToken.length < 24) throw new Error('CONTACT_ADMIN_TOKEN must have at least 24 characters.');
if (!inboxToken) {
  try { inboxToken = (await fs.readFile(keyFile, 'utf8')).trim(); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const generated = randomBytes(32).toString('base64url');
    try { await fs.writeFile(keyFile, generated, { flag:'wx', mode:0o600 }); inboxToken = generated; }
    catch (writeError) {
      if (writeError.code !== 'EEXIST') throw writeError;
      inboxToken = (await fs.readFile(keyFile, 'utf8')).trim();
    }
  }
  if (inboxToken.length < 24) throw new Error('The studio access key is invalid.');
}
const inboxEnabled = true;
const tokenMatches = (token, expected) => {
  if (typeof token !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(hash(token)), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
const clean = (value, limit = 160) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const validDate = value => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const fail = (status, message) => Object.assign(new Error(message), { status });
const settingsFile = path.join(dataDir, 'site-settings.json');
const catalogFile = path.join(dataDir, 'studio-catalog.json');
async function readOptional(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function writeAtomic(file, value) {
  if (cloud) return fs.writeFile(file, JSON.stringify(value, null, 2));
  const temp = file + '.' + randomBytes(6).toString('hex') + '.tmp';
  await fs.writeFile(temp, JSON.stringify(value, null, 2), {mode:0o600});
  await fs.rename(temp, file);
}
const baseSettings = { ...defaultContent, email:clean(siteConfig.email,180), whatsapp:clean(siteConfig.whatsapp,30),
  instagram:clean(siteConfig.instagram,180), location:clean(siteConfig.location,120) };
let settings = cloudflare ? {...baseSettings} : { ...baseSettings, ...await readOptional(settingsFile, {}) };
let studioCatalog = cloudflare ? [] : await readOptional(catalogFile, []);
registerTemplates(studioCatalog);
async function refreshCloudContent() {
  if (!cloud) return;
  const [storedSettings, storedCatalog] = await Promise.all([readOptional(settingsFile, {}), readOptional(catalogFile, [])]);
  settings = {...baseSettings, ...storedSettings};
  studioCatalog = storedCatalog;
  registerTemplates(studioCatalog);
}
async function changeCatalog(change) {
  const next = cloud ? await fs.updateJson(catalogFile, change, []) : change(studioCatalog);
  if (!cloud) await writeAtomic(catalogFile, next);
  studioCatalog = next;
  registerTemplates(next);
}
function studioAuthorize(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!tokenMatches(token, hash(inboxToken))) throw fail(403, 'Studio access is required.');
}
function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
function validateSettings(body) {
  const result = {};
  const lengths = {brand:60, heroEyebrow:90, heroTitle:65, heroAccent:65, heroDescription:350};
  for (const [key, limit] of Object.entries(lengths)) {
    result[key] = clean(body[key], limit);
    if (!result[key]) throw fail(400, 'Complete the brand and hero text fields.');
  }
  result.email = clean(body.email, 180);
  result.whatsapp = clean(body.whatsapp, 30).replace(/[\s()+-]/g, '');
  result.instagram = clean(body.instagram, 180);
  result.location = clean(body.location, 120);
  if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)) throw fail(400, 'Enter a valid email address.');
  if (result.whatsapp && !/^\d{8,15}$/.test(result.whatsapp)) throw fail(400, 'Enter a WhatsApp number with country code.');
  if (result.instagram && !/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/.test(result.instagram)) throw fail(400, 'Enter a valid Instagram profile URL.');
  if (!Array.isArray(body.features) || body.features.length > 18 || !Array.isArray(body.links) || body.links.length > 8) throw fail(400, 'Use up to 18 features and 8 links.');
  result.features = body.features.map(f => {
    if (!f || typeof f !== 'object') throw fail(400, 'Invalid feature.');
    const title = clean(f.title, 70), description = clean(f.description, 240);
    const icon = Object.hasOwn(featureIcons, f.icon) ? f.icon : 'sparkle';
    const action = ['','create','collection','contact','external'].includes(f.action) ? f.action : '';
    const url = action === 'external' ? httpsUrl(clean(f.url, 500)) : '';
    if (!title || !description || (action === 'external' && !url)) throw fail(400, 'Complete each feature and use HTTPS for external links.');
    return {title, description, icon, action, url};
  });
  result.links = body.links.map(l => {
    if (!l || typeof l !== 'object') throw fail(400, 'Invalid link.');
    const label = clean(l.label, 60), url = httpsUrl(clean(l.url, 500));
    if (!label || !url) throw fail(400, 'Complete each link with a label and HTTPS address.');
    return {label, url};
  });
  return result;
}
const invitationFile = id => path.join(dataDir, 'invitations', id + '.json');
const repliesFile = id => path.join(dataDir, 'invitations', id + '.jsonl');
const publicFields = record => ({ id:record.id, template:record.template, name1:record.name1, name2:record.name2, date:record.date, timezone:record.timezone || 'Asia/Kolkata', venue:record.venue, message:record.message, events:record.events, photos:record.photos || [], music:record.music || '', createdAt:record.createdAt });
function publicContact() {
  const email = clean(process.env.CONTACT_EMAIL || settings.email, 180);
  const whatsapp = clean(process.env.CONTACT_WHATSAPP || settings.whatsapp, 30).replace(/[^\d]/g, '');
  const instagram = clean(process.env.CONTACT_INSTAGRAM || settings.instagram, 180);
  return {
    email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      email.toLowerCase() !== (process.env.ENQUIRY_EMAIL || '').trim().toLowerCase() ? email : '',
    whatsapp:/^\d{8,15}$/.test(whatsapp) ? whatsapp : '',
    instagram:/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_.]+\/?$/.test(instagram) ? instagram : '',
    location:clean(process.env.CONTACT_LOCATION || settings.location, 120)
  };
}
const messagesFile = path.join(dataDir, 'messages.jsonl');
const deliveryFile = path.join(dataDir, 'enquiry-delivery.jsonl');
async function readLines(file) {
  try { return (await fs.readFile(file, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line)); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
async function deliverEnquiry(message) {
  const recipient = (process.env.ENQUIRY_EMAIL || '').trim();
  const apiKey = process.env.RESEND_API_KEY;
  const from = (process.env.ENQUIRY_FROM || '').trim();
  const formId = (process.env.FORMSPREE_FORM_ID || '').trim();
  const nativeEmail = globalThis[Symbol.for('vivahlipi.cloudflare')]?.EMAIL;
  const cloudflareFrom = globalThis[Symbol.for('vivahlipi.cloudflare')]?.CLOUDFLARE_EMAIL_FROM;
  let status = 'unconfigured';
  let providerMessageId = '';
  if (nativeEmail && cloudflareFrom && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    try {
      const result = await nativeEmail.send({to:recipient, from:cloudflareFrom, replyTo:message.email,
        subject:settings.brand + ' enquiry · ' + message.topic,
        text:['New website enquiry', '', 'Type: ' + message.topic, 'Name: ' + message.name,
          'Email: ' + message.email, 'Phone: ' + (message.phone || 'Not provided'), '', message.message].join('\n')});
      providerMessageId = clean(result?.messageId, 200);
      status = 'sent';
    } catch (error) {
      status = 'failed';
      console.error('Cloudflare enquiry delivery failed:', String(error?.code || error?.name || 'unknown'));
    }
  } else if (/^[a-z0-9]{6,32}$/.test(formId) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    try {
      const response = await fetch('https://formspree.io/f/' + formId, {
        method:'POST', signal:AbortSignal.timeout(10000),
        headers:{'Content-Type':'application/json', Accept:'application/json'},
        body:JSON.stringify({name:message.name, email:message.email, _replyto:message.email,
          topic:message.topic, phone:message.phone || '', message:message.message})
      });
      status = response.ok ? 'sent' : 'failed';
    } catch { status = 'failed'; }
  } else if (apiKey && from && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method:'POST', signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer ' + apiKey, 'Content-Type':'application/json', 'Idempotency-Key':'enquiry/' + message.id},
        body:JSON.stringify({from, to:[recipient], reply_to:message.email,
          subject:settings.brand + ' enquiry · ' + message.topic,
          text:['New website enquiry', '', 'Type: ' + message.topic, 'Name: ' + message.name,
            'Email: ' + message.email, 'Phone: ' + (message.phone || 'Not provided'), '', message.message].join('\n')})
      });
      status = response.ok ? 'sent' : 'failed';
    } catch { status = 'failed'; }
  }
  try {
    await fs.appendFile(deliveryFile, JSON.stringify({id:message.id, status, providerMessageId, at:new Date().toISOString()}) + '\n', {mode:0o600});
  } catch { console.error('Could not record enquiry delivery status.'); }
  return status;
}
export async function retryPendingEnquiries() {
  const messages = await readLines(messagesFile);
  const deliveries = await readLines(deliveryFile);
  const attempts = new Map(), latest = new Map();
  for (const item of deliveries) {
    attempts.set(item.id, (attempts.get(item.id) || 0) + 1);
    latest.set(item.id, item.status);
  }
  const pending = messages.filter(message =>
    ['failed','unconfigured'].includes(latest.get(message.id)) &&
    (attempts.get(message.id) || 0) < 3 &&
    Date.now() - Date.parse(message.receivedAt) < 86400000
  ).slice(-10);
  for (const message of pending) await deliverEnquiry(message);
}
function decodeUpload(value, kind) {
  if (typeof value !== 'string') throw fail(400, 'Invalid media file.');
  const match = value.match(/^data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw fail(400, 'Invalid media file.');
  const mime = match[1], bytes = Buffer.from(match[2], 'base64');
  const hex = bytes.subarray(0, 12).toString('hex');
  let ext = '';
  if (kind === 'photo' && bytes.length <= 1500000) {
    if (mime === 'image/jpeg' && hex.startsWith('ffd8ff')) ext = 'jpg';
    if (mime === 'image/png' && hex.startsWith('89504e470d0a1a0a')) ext = 'png';
    if (mime === 'image/webp' && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') ext = 'webp';
  }
  if (kind === 'music' && bytes.length <= 4000000) {
    if (mime === 'audio/mpeg' && (bytes.toString('ascii',0,3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224))) ext = 'mp3';
    if (['audio/wav','audio/x-wav','audio/wave'].includes(mime) && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WAVE') ext = 'wav';
    if (mime === 'audio/ogg' && bytes.toString('ascii',0,4) === 'OggS') ext = 'ogg';
  }
  if (!ext) throw fail(400, kind === 'photo' ? 'Use JPEG, PNG or WebP photos up to 1.5 MB each.' : 'Use an MP3, WAV or OGG file up to 4 MB.');
  return {bytes, ext};
}
let catalogWrite = Promise.resolve();
function addStudioDesign(body) {
  const task = catalogWrite.then(async () => {
    if (studioCatalog.length >= 60) throw fail(400, 'The studio collection can hold up to 60 designs.');
    const name = clean(body.name, 60), style = clean(body.style, 60), description = clean(body.description, 180);
    const category = clean(body.category, 30);
    if (!name || !style || !description || !['Hindu','Nikah','Engagement','Reception'].includes(category)) throw fail(400, 'Complete the design details.');
    const upload = decodeUpload(body.image, 'photo');
    const id = 'studio-' + randomBytes(8).toString('hex');
    const dir = path.join(dataDir, 'design-art');
    await fs.mkdir(dir, {recursive:true});
    const filename = id + '.' + upload.ext;
    await fs.writeFile(path.join(dir, filename), upload.bytes, {mode:0o600});
    const item = {id, name, style, description, category, tags:[category], color:'#a67942',
      names:['Ananya','Siddharth'], venue:'Your celebration venue', image:'/design-art/' + filename};
    await changeCatalog(current => {
      if (current.length >= 60) throw fail(400, 'The studio collection can hold up to 60 designs.');
      return [...current, item];
    });
    return item;
  });
  catalogWrite = task.catch(() => {});
  return task;
}
function archiveStudioDesign(id, archived) {
  const task = catalogWrite.then(async () => {
    if (typeof archived !== 'boolean' || !studioCatalog.some(item => item.id === id)) throw fail(400, 'Design not found.');
    await changeCatalog(current => {
      if (!current.some(item => item.id === id)) throw fail(400, 'Design not found.');
      return current.map(item => item.id === id ? {...item, archived} : item);
    });
  });
  catalogWrite = task.catch(() => {});
  return task;
}
async function saveMedia(id, body, previous = {}) {
  const oldPhotos = Array.isArray(previous.photos) ? previous.photos : [];
  const photos = Array.isArray(body.keepPhotos) ? body.keepPhotos.filter(p => oldPhotos.includes(p)) : [];
  const incoming = Array.isArray(body.newPhotos) ? body.newPhotos : [];
  if (photos.length + incoming.length > 4) throw fail(400, 'Add up to four photos.');
  const uploads = incoming.map(value => decodeUpload(value, 'photo'));
  const audio = body.newMusic ? decodeUpload(body.newMusic, 'music') : null;
  let music = body.keepMusic && previous.music ? previous.music : '';
  const dir = path.join(dataDir, 'media', id);
  async function save(upload) {
    await fs.mkdir(dir, {recursive:true});
    const file = randomBytes(12).toString('hex') + '.' + upload.ext;
    await fs.writeFile(path.join(dir, file), upload.bytes, {mode:0o600});
    return '/media/' + id + '/' + file;
  }
  for (const upload of uploads) photos.push(await save(upload));
  if (audio) music = await save(audio);
  return {photos, music};
}
function validateInvitation(body) {
  const template = clean(body.template, 50), name1 = clean(body.name1, 60), name2 = clean(body.name2, 60);
  const date = clean(body.date, 30), venue = clean(body.venue, 180), message = clean(body.message, 700);
  const timezone = clean(body.timezone, 80) || 'Asia/Kolkata';
  try { new Intl.DateTimeFormat('en', {timeZone:timezone}).format(); }
  catch { throw fail(400, 'Choose a valid time zone.'); }
  if (!findTemplate(template) || !name1 || !name2 || !validDate(date) || !venue) throw fail(400, 'Add a valid design, both names, date and venue.');
  const events = Array.isArray(body.events) ? body.events.slice(0, 12).map(e => ({
    name:clean(e?.name, 60), date:clean(e?.date, 30), venue:clean(e?.venue, 180)
  })) : [];
  if (events.some(e => !e.name || !validDate(e.date) || !e.venue)) throw fail(400, 'Complete the name, date and venue for each event.');
  return { template, name1, name2, date, timezone, venue, message, events };
}
async function readRecord(id) {
  try { return JSON.parse(await fs.readFile(invitationFile(id), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') throw fail(404, 'Invitation not found.'); throw error; }
}
async function writeRecord(record) {
  if (cloud) return fs.writeFile(invitationFile(record.id), JSON.stringify(record, null, 2));
  const target = invitationFile(record.id), temp = target + '.' + randomBytes(6).toString('hex') + '.tmp';
  await fs.writeFile(temp, JSON.stringify(record, null, 2), { mode:0o600 });
  await fs.rename(temp, target);
}
function authorize(req, record) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!tokenMatches(token, record.ownerHash)) throw fail(403, 'Owner access is required.');
}
let largeBodies = 0;
async function jsonBody(req, maxSize = 32768) {
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw fail(415, 'JSON is required.');
  if (Number(req.headers['content-length'] || 0) > maxSize) throw fail(413, 'Request is too large.');
  const large = maxSize > 1000000;
  if (large && largeBodies >= 4) throw fail(503, 'Upload capacity reached. Please try again later.');
  if (large) largeBodies++;
  try {
    if (vercel && req.body !== undefined) {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body) || Buffer.byteLength(JSON.stringify(body)) > maxSize)
        throw fail(400, 'Invalid JSON.');
      return body;
    }
    let size = 0, chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxSize) throw fail(413, 'Request is too large.');
      chunks.push(chunk);
    }
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
      return body;
    } catch { throw fail(400, 'Invalid JSON.'); }
  } finally { if (large) largeBodies--; }
}
async function mediaBody(req, maxSize = 4000000) {
  const mime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!['image/jpeg','image/png','image/webp','audio/mpeg','audio/wav','audio/x-wav','audio/wave','audio/ogg'].includes(mime))
    throw fail(415, 'Unsupported media type.');
  if (Number(req.headers['content-length'] || 0) > maxSize) throw fail(413, 'File is too large.');
  let bytes;
  if (vercel && Buffer.isBuffer(req.body)) bytes = req.body;
  else {
    let size = 0, chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > maxSize) throw fail(413, 'File is too large.');
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks);
  }
  if (bytes.length > maxSize) throw fail(413, 'File is too large.');
  return 'data:' + mime + ';base64,' + bytes.toString('base64');
}
const rate = new Map();
const ratePolicies = {auth:[12,900000], owner:[60,900000], publish:[12,3600000], contact:[5,3600000], reply:[30,3600000], write:[90,60000], checkout:[40,900000], order:[8,3600000]};
function clientAddress(req) {
  if (cloudflare) return req.socket.remoteAddress || 'unknown';
  if (trustedProxy || vercel) {
    const forwarded = String(req.headers[vercel ? 'x-vercel-forwarded-for' : 'x-forwarded-for'] || '').split(',').at(-1).trim();
    if (isIP(forwarded)) return forwarded;
  }
  return req.socket.remoteAddress || 'unknown';
}
async function limitWrite(req, scope = 'write') {
  const [maximum, duration] = ratePolicies[scope];
  const key = scope + ':' + clientAddress(req), now = Date.now();
  if (databaseLimit) {
    if (!await databaseLimit(key, maximum, duration)) throw fail(429, 'Too many requests. Please try again later.');
    return;
  }
  let bucket = rate.get(key);
  if (!bucket || now >= bucket.expires) {
    if (!bucket && rate.size >= 20000) throw fail(429, 'Please try again later.');
    bucket = {expires:now + duration, count:0}; rate.set(key, bucket);
  }
  if (++bucket.count > maximum) throw fail(429, 'Too many requests. Please try again later.');
}
if (!cloudflare) setInterval(() => { for (const [key, bucket] of rate) if (Date.now() >= bucket.expires) rate.delete(key); }, 60000).unref();
function send(res, status, body) {
  res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
  res.end(JSON.stringify(body));
}
export async function handleRequest(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' https://*.razorpay.com https://*.razorpay.in https://*.razorpaycdn.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.razorpay.com https://*.razorpay.in https://*.razorpaycdn.com; media-src 'self' data: blob:; font-src 'self' https://*.razorpay.com; connect-src 'self' https://*.razorpay.com https://*.razorpay.in https://*.razorpaycdn.com; frame-src https://*.razorpay.com https://*.razorpay.in; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://*.razorpay.com");
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (publicOrigin || vercel || cloudflare) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    await refreshCloudContent();
    if (publicOrigin && String(req.headers.host || '').toLowerCase() !== new URL(publicOrigin).host.toLowerCase())
      throw fail(421, 'Unrecognized host.');
    if (['POST','PUT','PATCH','DELETE'].includes(req.method)) {
      if (['cross-site','same-site'].includes(req.headers['sec-fetch-site'])) throw fail(403, 'Cross-origin requests are not allowed.');
      if (req.headers.origin) {
        const scheme = cloudflare ? (req.protocol || 'https:') + '//' : vercel ? 'https://' : 'http://';
        const expected = publicOrigin || scheme + (req.headers.host || '');
        if (req.headers.origin !== expected) throw fail(403, 'Cross-origin requests are not allowed.');
      }
    }
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/api/')) {
      const cf = globalThis[Symbol.for('vivahlipi.cloudflare')];
      // The isolated local preview can exercise the paid publishing flow without a gateway.
      const localPreview = cloudflare && cf?.LOCAL_PREVIEW === '1' &&
        /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || '') && req.protocol === 'http:';
      const paymentConfig = localPreview && cf.LOCAL_PREVIEW_MANUAL !== '1'
        ? {required:true,available:true,amount:49900,currency:'INR',testMode:true,preview:true}
        : cloudflare ? checkoutConfig(cf) : {required:false,available:false,amount:49900,currency:'INR'};
      if (cloudflare && pathname.startsWith('/api/manual/')) {
        if (pathname === '/api/manual/orders' && req.method === 'POST') await limitWrite(req,'contact');
        else if (pathname === '/api/manual/claim') await limitWrite(req,'checkout');
        else await limitWrite(req,'auth');
        return await handleManualOrders(req,res,pathname,cf,send,jsonBody,studioAuthorize,async enquiry => {
          await fs.appendFile(messagesFile, JSON.stringify(enquiry) + '\n', {mode:0o600});
          return await deliverEnquiry(enquiry);
        });
      }
      if (localPreview && pathname === '/api/checkout/preview' && req.method === 'POST') {
        await limitWrite(req, 'order');
        const token = randomBytes(32).toString('base64url');
        const digest = createHash('sha256').update(token).digest('hex');
        const orderId = 'preview_' + randomBytes(12).toString('hex');
        await cf.DB.prepare('INSERT INTO purchases (token_hash,order_id,status,created_at) VALUES (?,?,?,?)')
          .bind(digest,orderId,'paid',Date.now()).run();
        return send(res,201,{token,orderId,preview:true});
      }
      if (cloudflare && pathname.startsWith('/api/checkout/')) {
        if (req.method === 'POST' && pathname !== '/api/checkout/webhook')
          await limitWrite(req, pathname === '/api/checkout/order' ? 'order' : 'checkout');
        return await handleCommerce(req, res, pathname, cf, send, jsonBody, inboxToken, readRecord);
      }
      if (cloudflare && pathname === '/api/studio/orders' && req.method === 'GET') {
        await limitWrite(req, 'auth'); studioAuthorize(req);
        const result = await cf.DB.prepare('SELECT order_id,payment_id,status,invitation_id,created_at FROM purchases ORDER BY created_at DESC LIMIT 100').all();
        return send(res,200,{orders:result.results});
      }
      if (['POST','PUT'].includes(req.method)) {
        const scope = pathname.startsWith('/api/studio/') ? 'auth' :
          pathname === '/api/invitations' ? 'publish' : pathname === '/api/contact' ? 'contact' :
          pathname.endsWith('/replies') ? 'reply' : pathname.endsWith('/media') ? 'owner' :
          req.method === 'PUT' && pathname.startsWith('/api/invitations/') ? 'owner' : 'write';
        await limitWrite(req, scope);
      }
      if (pathname === '/api/site' && req.method === 'GET') {
        const {brand, heroEyebrow, heroTitle, heroAccent, heroDescription, features, links} = settings;
        return send(res, 200, {content:{brand, heroEyebrow, heroTitle, heroAccent, heroDescription, features, links},
          contact:publicContact(), inboxEnabled, studioCatalog,
          preview:Boolean(localPreview),
          checkout:{...paymentConfig, manual:!paymentConfig.available}});
      }
      if (pathname === '/api/studio/settings' && ['GET','PUT'].includes(req.method)) {
        if (req.method === 'GET') await limitWrite(req, 'auth');
        studioAuthorize(req);
        if (req.method === 'GET') return send(res, 200, {settings, studioCatalog});
        const next = validateSettings(await jsonBody(req, 65536));
        await writeAtomic(settingsFile, next);
        settings = next;
        return send(res, 200, {ok:true});
      }
      if (pathname === '/api/studio/designs' && req.method === 'POST') {
        studioAuthorize(req);
        const item = await addStudioDesign(await jsonBody(req, 2200000));
        return send(res, 201, {item});
      }
      const studioDesignMatch = pathname.match(/^\/api\/studio\/designs\/(studio-[a-f0-9]{16})$/);
      if (studioDesignMatch && req.method === 'PUT') {
        studioAuthorize(req);
        const body = await jsonBody(req);
        await archiveStudioDesign(studioDesignMatch[1], body.archived);
        return send(res, 200, {ok:true});
      }
      if (pathname === '/api/contact' && req.method === 'GET') {
        await limitWrite(req, 'auth');
        const token = (req.headers.authorization || '').replace(/^Bearer /, '');
        if (!inboxEnabled || !tokenMatches(token, hash(inboxToken))) throw fail(403, 'Studio access is required.');
        const [all, deliveries] = await Promise.all([readLines(messagesFile), readLines(deliveryFile)]);
        const statuses = new Map(deliveries.map(item => [item.id, item]));
        const messages = all.slice(-200).reverse().map(item => ({...item, delivery:statuses.get(item.id)?.status || 'unconfigured',
          providerMessageId:statuses.get(item.id)?.providerMessageId || ''}));
        return send(res, 200, {messages});
      }
      const retryMatch = pathname.match(/^\/api\/contact\/([a-f0-9]{32})\/retry$/);
      if (retryMatch && req.method === 'POST') {
        await limitWrite(req, 'auth');
        studioAuthorize(req);
        const [messages, deliveries] = await Promise.all([readLines(messagesFile), readLines(deliveryFile)]);
        const message = messages.find(item => item.id === retryMatch[1]);
        if (!message) throw fail(404, 'Enquiry not found.');
        if (deliveries.some(item => item.id === message.id && item.status === 'sent'))
          return send(res, 200, {status:'sent'});
        const status = await deliverEnquiry(message);
        return send(res, 200, {status});
      }
      if (pathname === '/api/invitations' && req.method === 'POST') {
        const body = await jsonBody(req, 15000000);
        const fields = validateInvitation(body);
        if (findTemplate(fields.template)?.archived) throw fail(400, 'This design is archived. Choose another design.');
        const id = randomBytes(12).toString('base64url');
        const paid = cloudflare && paymentConfig.available;
        if (!paid) studioAuthorize(req);
        const purchase = paid ? await claimPurchase(cf.DB, req, id) : null;
        const ownerToken = paid ? purchaseOwnerToken(req.headers['x-purchase-token'], id, inboxToken) : randomBytes(32).toString('base64url');
        let record;
        try {
          const media = await saveMedia(id, body);
          record = { id, ...fields, ...media, ownerHash:hash(ownerToken), createdAt:new Date().toISOString() };
          await writeRecord(record);
        } catch (error) {
          if (purchase) await releasePurchase(cf.DB, purchase, id);
          throw error;
        }
        return send(res, 201, { invitation:publicFields(record), ownerToken });
      }
      const uploadMatch = pathname.match(/^\/api\/invitations\/([A-Za-z0-9_-]{16})\/media$/);
      if (uploadMatch && req.method === 'POST') {
        const record = await readRecord(uploadMatch[1]);
        authorize(req, record);
        const kind = url.searchParams.get('kind');
        if (!['photo','music'].includes(kind)) throw fail(400, 'Invalid media kind.');
        const data = await mediaBody(req);
        const media = await saveMedia(record.id, {keepPhotos:record.photos || [], keepMusic:true,
          newPhotos:kind === 'photo' ? [data] : [], newMusic:kind === 'music' ? data : ''}, record);
        Object.assign(record, media, {updatedAt:new Date().toISOString()});
        await writeRecord(record);
        return send(res, 200, {invitation:publicFields(record)});
      }
      const match = pathname.match(/^\/api\/invitations\/([A-Za-z0-9_-]{16})(\/replies)?$/);
      if (match) {
        const record = await readRecord(match[1]);
        if (!match[2] && req.method === 'DELETE') {
          await limitWrite(req, 'owner');
          authorize(req, record);
          const remove = async file => {
            try { await fs.unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
          };
          for (const media of [...(record.photos || []), record.music || '']) {
            const file = media.match(/^\/media\/([A-Za-z0-9_-]{16})\/([a-f0-9]{24}\.(?:jpg|png|webp|mp3|wav|ogg))$/);
            if (file && file[1] === record.id) await remove(path.join(dataDir, 'media', record.id, file[2]));
          }
          await remove(repliesFile(record.id));
          await remove(invitationFile(record.id));
          return send(res, 200, {ok:true});
        }
        if (!match[2] && req.method === 'GET') return send(res, 200, { invitation:publicFields(record) });
        if (!match[2] && req.method === 'PUT') {
          authorize(req, record);
          const body = await jsonBody(req, 15000000);
          const fields = validateInvitation(body);
          const media = await saveMedia(record.id, body, record);
          Object.assign(record, fields, media, { updatedAt:new Date().toISOString() });
          await writeRecord(record);
          return send(res, 200, { invitation:publicFields(record) });
        }
        if (match[2] && req.method === 'GET') {
          await limitWrite(req, 'owner');
          authorize(req, record);
          let content = '';
          try { content = await fs.readFile(repliesFile(record.id), 'utf8'); }
          catch (error) { if (error.code !== 'ENOENT') throw error; }
          return send(res, 200, { replies:content.split('\n').filter(Boolean).map(line => JSON.parse(line)).reverse() });
        }
        if (match[2] && req.method === 'POST') {
          const body = await jsonBody(req);
          const name = clean(body.name, 100), attendance = clean(body.attendance, 10), partySize = Number(body.partySize), note = clean(body.note, 500);
          if (!name || !['yes','no'].includes(attendance) || !Number.isInteger(partySize) || partySize < 1 || partySize > 20) throw fail(400, 'Add your name, response and a valid party size.');
          const reply = { name, attendance, partySize:attendance === 'yes' ? partySize : 0, note, receivedAt:new Date().toISOString() };
          await fs.appendFile(repliesFile(record.id), JSON.stringify(reply) + '\n', { mode:0o600 });
          return send(res, 201, { ok:true });
        }
      }
      if (pathname === '/api/contact' && req.method === 'POST') {
        const body = await jsonBody(req);
        const name = clean(body.name, 100), email = clean(body.email, 180), message = clean(body.message, 2000);
        const topic = ['Custom design','Invitation support','General enquiry','Invitation order'].includes(body.topic) ? body.topic : 'General enquiry';
        const phone = clean(body.phone, 40);
        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) throw fail(400, 'Add your name, email and message.');
        const enquiry = {id:randomBytes(16).toString('hex'), name, email, phone, topic, message, receivedAt:new Date().toISOString()};
        await fs.appendFile(messagesFile, JSON.stringify(enquiry) + '\n', { mode:0o600 });
        const delivery = await deliverEnquiry(enquiry);
        return send(res, delivery === 'sent' ? 201 : 202, {
          ok:true, delivery:cf?.LOCAL_PREVIEW === '1' ? 'preview' : delivery,
          reference:enquiry.id.slice(0, 8).toUpperCase()
        });
      }
      return send(res, 404, { error:'Endpoint not found.' });
    }
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    const designMatch = pathname.match(/^\/design-art\/(studio-[a-f0-9]{16}\.(?:jpg|png|webp))$/);
    if (designMatch) {
      if (!studioCatalog.some(item => item.image === pathname)) throw fail(404, 'Design not found.');
      let bytes;
      try { bytes = await fs.readFile(path.join(dataDir, 'design-art', designMatch[1])); }
      catch (error) { if (error.code === 'ENOENT') throw fail(404, 'Design not found.'); throw error; }
      res.writeHead(200, {'Content-Type':types[path.extname(designMatch[1])], 'Cache-Control':'public, max-age=3600'});
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    }
    const mediaMatch = pathname.match(/^\/media\/([A-Za-z0-9_-]{16})\/([a-f0-9]{24}\.(?:jpg|png|webp|mp3|wav|ogg))$/);
    if (mediaMatch) {
      const record = await readRecord(mediaMatch[1]);
      if (![...(record.photos || []), record.music].includes(pathname)) throw fail(404, 'Media not found.');
      let bytes;
      try { bytes = await fs.readFile(path.join(dataDir, 'media', mediaMatch[1], mediaMatch[2])); }
      catch (error) { if (error.code === 'ENOENT') throw fail(404, 'Media not found.'); throw error; }
      res.writeHead(200, {'Content-Type':types[path.extname(mediaMatch[2])], 'Cache-Control':'private, max-age=3600'});
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    }
    const route = pathname === '/' || /^\/i\/[A-Za-z0-9_-]{16}\/?$/.test(pathname) || /^\/design\/[a-z0-9-]{1,60}\/?$/.test(pathname) ? '/index.html' : pathname;
    const target = path.resolve(publicDir, '.' + route);
    if (!target.startsWith(publicDir + path.sep)) throw fail(404, 'Page not found.');
    let content;
    try { content = await fs.readFile(target); }
    catch (error) { if (['ENOENT','EISDIR','ENOTDIR'].includes(error.code)) throw fail(404, 'Page not found.'); throw error; }
    res.writeHead(200, { 'Content-Type':types[path.extname(target)] || 'application/octet-stream', 'Cache-Control':['.html','.js','.css'].includes(path.extname(target)) ? 'no-cache' : 'public, max-age=3600' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    const status = error.status || 500;
    if (status === 500) console.error(error);
    send(res, status, { error:status === 500 ? 'Something went wrong. Please try again.' : error.message });
  }
}
const server = http.createServer(handleRequest);
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 100;
if (!cloudflare && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  server.listen(port, host, () => console.log(`${settings.brand} is available at http://localhost:${port}`));
