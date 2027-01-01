// Browser-only adapter used exclusively by the downloadable preview.
import { defaultContent } from '../public/site-content.js';

const originalFetch = window.fetch.bind(window);
let memory = {orders:{}, invitations:{}, replies:{}};
try { memory = JSON.parse(localStorage.getItem('vivahlipi-offline-demo') || 'null') || memory; } catch {}
const persist = () => { try { localStorage.setItem('vivahlipi-offline-demo',JSON.stringify(memory)); } catch {} };
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('').slice(0,16);
const response = (body, status=200) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json'}});
const failure = (message, status=400) => response({error:message},status);
window.fetch = async (input, options={}) => {
  const url = new URL(String(input), location.href);
  if (!url.pathname.startsWith('/api/')) return originalFetch(input,options);
  const path = url.pathname, method = options.method || 'GET';
  const headers = new Headers(options.headers || {});
  const body = typeof options.body === 'string' ? JSON.parse(options.body || '{}') : {};
  if (path === '/api/site') return response({content:defaultContent, contact:{}, inboxEnabled:false,
    studioCatalog:[], preview:true, checkout:{required:true,available:true,preview:true,testMode:true,manual:false,amount:49900,currency:'INR'}});
  if (path === '/api/contact' && method === 'POST') return response({ok:true,delivery:'preview',reference:randomId().slice(0,8).toUpperCase()},201);
  if (path === '/api/checkout/preview' && method === 'POST') {
    const token = randomId() + randomId() + randomId().slice(0,8) + 'abc';
    memory.orders[token] = {status:'paid',orderId:'preview_' + randomId()};
    persist();
    return response({token,preview:true},201);
  }
  const purchase = memory.orders[headers.get('X-Purchase-Token')];
  if (path === '/api/checkout/status') return purchase ? response(purchase) : failure('Preview purchase not found.',404);
  if (path === '/api/invitations' && method === 'POST') {
    if (!purchase || purchase.invitationId) return failure('A fresh preview purchase is required.',402);
    const id = randomId(), ownerToken = randomId() + randomId();
    const invitation = {...body,id,photos:[],music:''};
    memory.invitations[id] = {invitation,ownerToken};
    purchase.invitationId = id; purchase.ownerToken = ownerToken;
    persist();
    return response({invitation,ownerToken},201);
  }
  const match = path.match(/^\/api\/invitations\/([A-Za-z0-9_-]+)(\/replies|\/media)?$/);
  if (match) {
    const item = memory.invitations[match[1]];
    if (!item) return failure('This test invitation is unavailable. Preview data lasts for this session.',404);
    const authorized = headers.get('Authorization') === 'Bearer ' + item.ownerToken;
    if (match[2] === '/replies') {
      if (method === 'POST') {
        (memory.replies[match[1]] ||= []).push(body); persist(); return response({ok:true},201);
      }
      return authorized ? response({replies:memory.replies[match[1]] || []}) : failure('Owner access required.',403);
    }
    if (match[2] === '/media') {
      if (!authorized || method !== 'POST' || !(options.body instanceof Blob)) return failure('Owner access required.',403);
      const data = await new Promise((resolve,reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(reader.result);
        reader.onerror = reject; reader.readAsDataURL(options.body);
      });
      if (url.searchParams.get('kind') === 'photo') item.invitation.photos.push(data);
      else item.invitation.music = data;
      persist(); return response({invitation:item.invitation});
    }
    if (method === 'GET') return response({invitation:item.invitation});
    if (!authorized) return failure('Owner access required.',403);
    if (method === 'PUT') { Object.assign(item.invitation,body); persist(); return response({invitation:item.invitation}); }
    if (method === 'DELETE') { delete memory.invitations[match[1]]; persist(); return response({ok:true}); }
  }
  return failure('This feature requires the local server.',404);
};
