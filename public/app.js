import { templates, findTemplate, templateImage, registerTemplates } from './catalog.js?v=studio-2';
import { defaultContent, featureIcons } from './site-content.js?v=atelier-6';
import { initStudio as initStudioEditor } from './studio.js';

const $ = selector => document.querySelector(selector);
const dialog = $('#dialog'), content = $('#dialog-content');
const categories = ['All designs','Hindu','Nikah','Engagement','Reception'];
const storage = {
  memory: {},
  read(key, fallback) { try { return JSON.parse(localStorage.getItem('vv-' + key)) ?? fallback; } catch { return this.memory[key] ?? fallback; } },
  write(key, value) { this.memory[key] = value; try { localStorage.setItem('vv-' + key, JSON.stringify(value)); return true; } catch { return false; } }
};
let saved = storage.read('saved', []);
let owned = storage.read('owned', []);
if (!Array.isArray(saved)) saved = [];
if (!Array.isArray(owned)) owned = [];
let category = 'All designs', query = '', sort = 'featured', featured = 0;
let modalKind = '', draft = null, editingId = null, currentInvitation = null, toastTimer;
let keptPhotos = [], pendingPhotos = [], keptMusic = '', pendingMusic = null;
let currentReplies = [];
let inboxAccess = '';
let claimedToken = '';
let checkout = {required:false, manual:true, amount:49900, currency:'INR'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const heart = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.7c0 4.1-4.1 7.4-8.8 11-4.7-3.6-8.8-6.9-8.8-11a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6Z"/></svg>';
function toast(message) {
  const box = $('#toast'); box.textContent = message; box.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), 3000);
}
function showModal(kind, html) {
  modalKind = kind; content.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  document.body.style.overflow = 'hidden';
}
function closeModal() { if (dialog.open) dialog.close(); }
dialog.addEventListener('close', () => {
  document.body.style.overflow = ''; modalKind = ''; inboxAccess = '';
  if (location.hash === '#studio-inbox') history.replaceState(null, '', location.pathname + location.search);
});
dialog.addEventListener('click', event => { if (event.target === dialog) closeModal(); });
function updateSavedCount() {
  const count = $('.saved-count'); if (count) { count.textContent = saved.length; count.hidden = !saved.length; }
}
function toggleSaved(id) {
  if (!findTemplate(id)) return;
  const has = saved.includes(id);
  saved = has ? saved.filter(x => x !== id) : [...saved, id];
  storage.write('saved', saved); updateSavedCount(); renderGrid();
  if (modalKind === 'saved') renderSaved();
  toast(has ? 'Removed from saved designs' : 'Design saved');
}
function renderFeatured() {
  if (featured >= templates.length) featured = 0;
  const t = templates[featured];
  $('#featured-image').src = templateImage(t);
  $('#featured-image').alt = 'Illustrated ' + t.name + ' invitation artwork';
  $('#featured-name').textContent = t.name;
  $('#featured-link').href = '/design/' + t.id;
  $('#featured-art-link').href = '/design/' + t.id;
  $('#featured-art-link').setAttribute('aria-label', 'Preview ' + t.name);
  $('#featured-index').textContent = String(featured + 1).padStart(2,'0') + ' / ' + String(templates.length).padStart(2,'0');
}
function renderFilters() {
  $('.filters').innerHTML = categories.map(c => '<button class="filter" data-action="filter" data-value="' + esc(c) + '" aria-pressed="' + (category === c) + '">' + esc(c) + '</button>').join('');
}
function card(t) {
  return `<article class="design-card">
    <div class="card-art"><a data-design-link href="/design/${t.id}" aria-label="Preview ${esc(t.name)}"><img src="${esc(templateImage(t))}" alt="${esc(t.description)}" loading="lazy" width="720" height="520"></a></div>
    <div class="card-body"><div class="card-kicker">${esc(t.style)}</div><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p>
    <div class="card-actions"><a data-design-link href="/design/${t.id}">View design →</a><button data-action="create" data-id="${t.id}">${checkout.manual ? 'Request' : 'Personalize'}</button></div></div></article>`;
}
function renderGrid() {
  let list = templates.filter(t => (category === 'All designs' || t.tags.includes(category)) &&
    (t.name + ' ' + t.style + ' ' + t.tags.join(' ') + ' ' + t.description).toLowerCase().includes(query.toLowerCase()));
  if (sort === 'az') list.sort((a,b) => a.name.localeCompare(b.name));
  if (sort === 'za') list.sort((a,b) => b.name.localeCompare(a.name));
  $('#results-line').textContent = list.length + (list.length === 1 ? ' design' : ' designs');
  $('#design-grid').innerHTML = list.length ? list.map(card).join('') :
    '<div class="empty-state">No designs match your search. <button class="button button-outline" data-action="reset-filters">Clear filters</button></div>';
}
function renderSaved() {
  const list = saved.map(findTemplate).filter(Boolean);
  showModal('saved', `<div class="dialog-pad"><div class="eyebrow">Your collection</div><h2 id="dialog-title">Saved designs</h2>
  <p>Keep your favourite designs together on this browser.</p>${list.length ?
    '<div class="dashboard-list">' + list.map(t => `<div class="dashboard-item"><h3>${esc(t.name)}</h3><p>${esc(t.description)}</p><div class="modal-actions"><button class="button button-outline" data-action="preview" data-id="${t.id}">Preview</button><button class="button button-outline" data-action="save" data-id="${t.id}">Remove</button></div></div>`).join('') + '</div>' :
    '<div class="empty-state">No saved designs yet. Use the heart on any design to save it.</div>'}
  <div class="modal-actions"><button class="button button-dark" data-action="browse">Browse designs</button></div></div>`);
}
const localDateTime = date => {
  const d = new Date(date);
  return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
function zonedDate(value, zone = browserZone) {
  const parts = value.split(/[-T:]/).map(Number);
  const wanted = Date.UTC(parts[0],parts[1]-1,parts[2],parts[3],parts[4]);
  const formatter = new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let time = wanted;
  for (let i=0;i<3;i++) {
    const p = Object.fromEntries(formatter.formatToParts(new Date(time)).map(x => [x.type,x.value]));
    const represented = Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);
    const delta = wanted - represented; time += delta;
    if (!delta) break;
  }
  return new Date(time);
}
function zoneOptions(selected) {
  return [...new Set([selected, browserZone, 'Asia/Kolkata','Asia/Dubai','Asia/Kathmandu','Europe/London','America/New_York','America/Chicago','America/Los_Angeles','Australia/Sydney','UTC'])]
    .map(z => `<option value="${esc(z)}" ${z === selected ? 'selected' : ''}>${esc(z.replaceAll('_',' '))}</option>`).join('');
}
function sample(t) {
  const d = new Date(); d.setDate(d.getDate()+90); d.setHours(17,0,0,0);
  const next = new Date(d); next.setDate(next.getDate()+1); next.setHours(19);
  return { template:t.id, name1:t.names[0], name2:t.names[1], date:localDateTime(d), timezone:browserZone, venue:t.venue,
    message:'Together with our families, we invite you to celebrate this special occasion with us.',
    events:[{name:t.category === 'Nikah' ? 'Nikah' : 'Wedding ceremony', date:localDateTime(d), venue:t.venue},
      {name:'Reception', date:localDateTime(next), venue:t.venue}] };
}
function dateText(value, zone = browserZone) {
  const d = zonedDate(value, zone);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined,{timeZone:zone,weekday:'short',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'});
}
function mapLink(venue) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(venue); }
function calendarLink(e, zone) {
  const start = zonedDate(e.date, zone), end = new Date(start.getTime() + 2 * 3600000);
  const stamp = d => d.toISOString().replace(/[-:]|\.\d{3}/g,'');
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action:'TEMPLATE', text:e.name, dates:stamp(start) + '/' + stamp(end), location:e.venue
  });
}
function downloadCalendar(index) {
  if (!currentInvitation) return;
  const inv = currentInvitation;
  const events = inv.events?.length ? inv.events : [{name:'Celebration',date:inv.date,venue:inv.venue}];
  const event = events[index];
  if (!event) return;
  const start = zonedDate(event.date, inv.timezone || browserZone);
  const end = new Date(start.getTime() + 2 * 3600000);
  const stamp = d => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escapeCalendar = text => String(text).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Wedding Invitation Studio//EN','BEGIN:VEVENT',
    'UID:' + (inv.id || inv.template) + '-' + index + '@invitation-studio',
    'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(start), 'DTEND:' + stamp(end),
    'SUMMARY:' + escapeCalendar(event.name), 'LOCATION:' + escapeCalendar(event.venue), 'END:VEVENT','END:VCALENDAR',''];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], {type:'text/calendar;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = 'celebration-' + (index + 1) + '.ics';
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function invitationMarkup(inv, mode) {
  const t = findTemplate(inv.template) || templates[0];
  const zone = inv.timezone || browserZone;
  const events = inv.events?.length ? inv.events : [{name:'Celebration',date:inv.date,venue:inv.venue}];
  return `<div class="invite-scene"><button class="invite-opening" data-action="open-invitation" aria-expanded="false">
    <img src="${esc(templateImage(t))}" alt="${esc(t.name)} artwork"><span class="open-prompt">Open invitation ↓</span></button></div>
    <div class="invite-details" hidden><div class="eyebrow">You are invited</div>
    <h2>${esc(inv.name1)} <em>&amp;</em> ${esc(inv.name2)}</h2><p>${esc(inv.message || 'Join us for our celebration.')}</p>
    <h3>Save the date</h3><p>${esc(dateText(inv.date,zone))} · ${esc(zone)}</p>
    <div class="countdown" data-date="${esc(inv.date)}" data-zone="${esc(zone)}" aria-label="Time until celebration"></div>
    ${inv.music ? `<div class="invitation-audio"><span>Invitation audio</span><audio controls preload="none" src="${esc(inv.music)}"></audio></div>` : ''}
    <h3>Celebrations</h3><div class="event-list">${events.map((e,i) => `<article class="event-item"><h4>${esc(e.name)}</h4><p>${esc(dateText(e.date,zone))}</p><p>${esc(e.venue)}</p><div class="event-links"><a href="${esc(mapLink(e.venue))}" target="_blank" rel="noopener noreferrer">Get directions ↗</a><a href="${esc(calendarLink(e,zone))}" target="_blank" rel="noopener noreferrer">Google Calendar ↗</a><button type="button" data-action="calendar-file" data-index="${i}">Download calendar file ↓</button></div></article>`).join('')}</div>
    ${inv.photos?.length ? `<h3>Photo gallery</h3><div class="invitation-gallery">${inv.photos.map((src,i) => `<a href="${esc(src)}" target="_blank" rel="noopener noreferrer" aria-label="View photo ${i+1}"><img src="${esc(src)}" alt="Celebration photo ${i+1}" loading="lazy"></a>`).join('')}</div>` : ''}
    <h3>Will you join us?</h3>
    <form class="rsvp-form" data-mode="${mode}" data-id="${esc(inv.id || '')}">
      <div class="form-grid"><label class="field full">Your name<input name="name" required maxlength="100" autocomplete="name"></label>
      <label class="field">Attendance<select name="attendance"><option value="yes">Joyfully attending</option><option value="no">Regretfully declining</option></select></label>
      <label class="field">Party size<input type="number" name="partySize" value="1" min="1" max="20" required></label>
      <label class="field full">Message (optional)<textarea name="note" maxlength="500" rows="2"></textarea></label></div>
      <button class="button button-dark" type="submit">Send RSVP</button><p class="form-error" role="alert"></p>
      ${mode === 'demo' ? '<p class="form-note">Preview only. This response will not be sent.</p>' : ''}
    </form></div>`;
}
function preview(id, custom = null, fromBuilder = false) {
  const t = findTemplate(id); if (!t) return;
  const inv = custom || sample(t);
  currentInvitation = inv;
  showModal('preview', `<div class="preview-head"><div class="eyebrow">Live preview</div><h2 id="dialog-title">${esc(t.name)}</h2><p>Open the invitation to explore the guest experience.</p></div>
    ${invitationMarkup(inv,'demo')}
    <div class="preview-foot"><span class="small-label">Interactive preview</span>
    <button class="button button-dark" data-action="${fromBuilder ? 'back-builder' : 'create'}" data-id="${t.id}">${fromBuilder ? 'Back to editing' : checkout.manual ? 'Order invitation' : 'Personalize & pay'} →</button></div>`);
}
function designFromPath() {
  return location.pathname.match(/^\/design\/([a-z0-9-]{1,60})\/?$/)?.[1];
}
function openDesign(id) {
  if (!findTemplate(id)) return;
  if (designFromPath() !== id) {
    const origin = designFromPath() ? (history.state?.designOrigin || '/#collection') : location.pathname + location.search + location.hash;
    history.pushState({designOrigin:origin}, '', '/design/' + id);
  }
  preview(id);
}
function showLinkedDesign() {
  const id = designFromPath();
  if (!id) return;
  if (findTemplate(id)) preview(id);
  else showModal('missing-design', '<div class="dialog-pad"><h2 id="dialog-title">Design unavailable</h2><p>This design could not be found. Browse the collection for available designs.</p><button class="button button-dark" data-action="close">Back to collection</button></div>');
}
dialog.addEventListener('close', () => {
  if (designFromPath()) history.replaceState(null, '', history.state?.designOrigin || '/#collection');
});
window.addEventListener('popstate', () => {
  if (designFromPath()) showLinkedDesign();
  else if (dialog.open && ['preview','missing-design','order'].includes(modalKind)) closeModal();
});
document.addEventListener('click', event => {
  const link = event.target.closest('a[data-design-link]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || location.protocol === 'file:') return;
  event.preventDefault();
  openDesign(new URL(link.href).pathname.split('/').filter(Boolean).pop());
});
function openInvitation(button) {
  const details = button.closest('.invite-scene')?.nextElementSibling;
  if (!details || button.getAttribute('aria-expanded') === 'true') return;
  button.style.setProperty('--cover', 'url("' + button.querySelector('img').src + '")');
  button.setAttribute('aria-expanded','true');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) button.classList.add('opening');
  details.hidden = false; updateCountdowns();
  setTimeout(() => {
    button.classList.remove('opening');
    details.scrollIntoView({behavior:reduced ? 'auto' : 'smooth',block:'start'});
  }, reduced ? 0 : 650);
}
function updateCountdowns() {
  document.querySelectorAll('.countdown[data-date]').forEach(el => {
    const diff = Math.max(0, zonedDate(el.dataset.date,el.dataset.zone || browserZone).getTime() - Date.now());
    if (!Number.isFinite(diff)) return;
    const values = [Math.floor(diff/86400000),Math.floor(diff/3600000)%24,Math.floor(diff/60000)%60,Math.floor(diff/1000)%60];
    el.innerHTML = values.map((v,i) => `<span><b>${String(v).padStart(2,'0')}</b>${['Days','Hours','Minutes','Seconds'][i]}</span>`).join('');
  });
}
setInterval(updateCountdowns,1000);
async function api(url, options = {}) {
  const res = await fetch(url, {...options, headers:{'Content-Type':'application/json', ...(options.headers || {})}});
  const body = await res.json();
  if (!res.ok) throw Object.assign(new Error(body.error || 'Something went wrong.'), {status:res.status});
  return body;
}
let checkoutScript;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScript) checkoutScript = new Promise((resolve,reject) => {
    const script = document.createElement('script'); script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => window.Razorpay ? resolve() : reject(new Error('Checkout could not load.'));
    script.onerror = () => { checkoutScript = null; script.remove(); reject(new Error('Checkout could not load. Please try again.')); };
    document.head.append(script);
  });
  return checkoutScript;
}
const purchaseApi = (path, token, body={}) => api('/api/checkout/' + path, {method:'POST',
  headers:{'X-Purchase-Token':token}, body:JSON.stringify(body)});
async function ensurePurchase() {
  let token = claimedToken || storage.read('purchase',null), order;
  if (token) {
    try { order = await purchaseApi('status',token); }
    catch (error) { if (error.status !== 404) throw error; token = null; storage.write('purchase',null); }
    if (order?.status === 'refunded') { storage.write('purchase',null); throw new Error('This payment was refunded. Please contact the studio.'); }
    if (order?.invitationId) return {token,recovered:order};
    if (order?.status === 'paid') return {token};
    if (order?.paymentPending) throw new Error('Payment is being confirmed. Please try again shortly.');
  }
  if (checkout.preview) {
    const simulated = await api('/api/checkout/preview',{method:'POST',body:'{}'});
    storage.write('purchase',simulated.token);
    return {token:simulated.token};
  }
  await loadRazorpay();
  if (!token) {
    order = await api('/api/checkout/order',{method:'POST',body:'{}'});
    token = order.token; storage.write('purchase',token);
  }
  await new Promise((resolve,reject) => {
    const modal = new window.Razorpay({key:order.keyId,amount:order.amount,currency:order.currency,
      order_id:order.orderId,name:currentBrand,description:'One digital wedding invitation',
      handler:async response => {
        try {
          let result = await purchaseApi('verify',token,response);
          for (let i=0; result.status === 'pending' && i<8; i++) {
            await new Promise(r => setTimeout(r,1500)); result = await purchaseApi('status',token);
          }
          if (result.status !== 'paid') throw new Error('Payment is being confirmed. Please try again shortly.');
          resolve();
        } catch (error) { reject(error); }
      }, modal:{ondismiss:() => reject(new Error('Checkout closed. You can resume it here.'))}});
    modal.open();
  });
  return {token};
}
function priceLabel() { return '₹' + (checkout.amount / 100).toLocaleString('en-IN'); }
function eventRow(e = {}) {
  return `<div class="event-row">
  <input class="event-name" aria-label="Event name" placeholder="Event name" maxlength="60" required value="${esc(e.name || '')}">
  <input class="event-date" aria-label="Event date and time" type="datetime-local" required value="${esc(e.date || '')}">
  <input class="event-venue" aria-label="Event venue" placeholder="Venue" maxlength="180" required value="${esc(e.venue || '')}">
  <button type="button" class="remove-event" data-action="remove-event" aria-label="Remove event">×</button></div>`;
}
function builder(id = 'palace-ivory', existing = null, editId = null, preserveMedia = false) {
  if (!findTemplate(id)) id = templates[0].id;
  editingId = editId;
  draft = existing || {template:id,name1:'',name2:'',date:'',venue:'',message:'',events:[]};
  const d = draft;
  if (!preserveMedia) {
    keptPhotos = [...(d.photos || [])]; pendingPhotos = [];
    keptMusic = d.music || ''; pendingMusic = null;
  }
  showModal('builder', `<div class="dialog-pad"><div class="eyebrow">Invitation studio</div>
    <h2 id="dialog-title">${editId ? 'Edit invitation' : 'Personalize your invite'}</h2>
    <p>Add your celebration details and preview your design before publishing a shareable link.</p>
    ${!editId && checkout.manual ? '<p class="form-note">Studio use only. Publish after confirming payment directly with the customer.</p>' : ''}
    ${!editId && checkout.preview ? '<p class="form-note">Local demo. Publishing simulates a ₹499 payment and creates a test invitation.</p>' : ''}
    ${!editId && checkout.claimed ? '<p class="form-note">Payment confirmed by the studio. Your private link publishes one invitation.</p>' : ''}
    ${!editId && !checkout.manual && checkout.required && !checkout.preview && !checkout.claimed ? '<p class="form-note">₹499 per invitation. Payment is verified before your shareable link is created.</p>' : ''}
    <form id="builder-form">
      <div class="form-grid">
       <label class="field full">Design<select name="template">${[...templates, ...(findTemplate(d.template)?.archived ? [findTemplate(d.template)] : [])].map(t => `<option value="${t.id}" ${d.template === t.id ? 'selected' : ''}>${esc(t.name)}${t.archived ? ' (archived)' : ''}</option>`).join('')}</select></label>
       <label class="field">First name<input name="name1" required maxlength="60" value="${esc(d.name1)}" placeholder="Ananya"></label>
       <label class="field">Second name<input name="name2" required maxlength="60" value="${esc(d.name2)}" placeholder="Siddharth"></label>
       <label class="field full">Main date and time<input name="date" type="datetime-local" required value="${esc(d.date)}"></label>
       <label class="field full">Event time zone<select name="timezone">${zoneOptions(d.timezone || browserZone)}</select></label>
       <label class="field full">Main venue<input name="venue" required maxlength="180" value="${esc(d.venue)}" placeholder="Venue and city"></label>
       <label class="field full">Welcome message<textarea name="message" maxlength="700" placeholder="Write a note to your guests">${esc(d.message)}</textarea></label>
      </div>
      <div class="form-section"><h3>Event schedule</h3><div id="event-rows">${(d.events || []).map(eventRow).join('')}</div>
       <button type="button" class="button button-outline" data-action="add-event">+ Add event</button></div>
      <div class="form-section"><h3>Photos &amp; music</h3>
       <div class="form-grid">
        <label class="field full">Gallery photos<input id="photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
        <label class="field full">Optional audio<input id="music-file" type="file" accept="audio/mpeg,audio/wav,audio/ogg"></label>
       </div>
       <div id="media-status" class="media-status"></div>
       <p class="form-note">Up to four JPEG, PNG or WebP photos, 1.5 MB each. MP3, WAV or OGG audio up to 4 MB. Upload only media you have permission to share.</p>
      </div>
      <p class="form-note">Publishing makes these details visible to anyone with the invitation link. Share only information you want guests to see.</p>
      <p class="form-error" role="alert"></p>
      <div class="modal-actions"><button type="button" class="button button-outline" data-action="draft-preview">Preview</button>
       <button type="submit" class="button button-dark">${editId ? 'Save changes' : checkout.claimed ? 'Publish invitation' : checkout.preview ? 'Simulate payment & publish' : checkout.manual ? 'Publish invitation' : 'Pay & publish · ₹499'} →</button></div>
    </form></div>`);
  renderMediaStatus();
}
function renderMediaStatus() {
  const target = $('#media-status'); if (!target) return;
  const photos = [...keptPhotos.map((_,i) => ({label:'Saved photo ' + (i+1), index:i, kind:'kept-photo'})),
    ...pendingPhotos.map((f,i) => ({label:f.name, index:i, kind:'new-photo'}))];
  if (keptMusic || pendingMusic) photos.push({label:pendingMusic?.name || 'Saved audio', index:0, kind:'music'});
  target.innerHTML = photos.map(p => `<div><span>${esc(p.label)}</span><button type="button" data-action="remove-media" data-kind="${p.kind}" data-index="${p.index}">Remove</button></div>`).join('');
}
function fileData(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}
async function mediaPayload() {
  const newPhotos = await Promise.all(pendingPhotos.map(fileData));
  const newMusic = pendingMusic ? await fileData(pendingMusic) : '';
  return {keepPhotos:keptPhotos, newPhotos, keepMusic:!!keptMusic, newMusic};
}
async function uploadInvitationMedia(id, token) {
  const files = [...pendingPhotos.map(file => ({file,kind:'photo'})), ...(pendingMusic ? [{file:pendingMusic,kind:'music'}] : [])];
  for (const {file,kind} of files) {
    const response = await fetch('/api/invitations/' + id + '/media?kind=' + kind, {
      method:'POST', headers:{Authorization:'Bearer ' + token, 'Content-Type':file.type}, body:file
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || 'Media upload failed.');
  }
}
function readDraft() {
  const form = $('#builder-form'), data = new FormData(form);
  return {template:data.get('template'),name1:data.get('name1').trim(),name2:data.get('name2').trim(),date:data.get('date'),timezone:data.get('timezone'),
    venue:data.get('venue').trim(),message:data.get('message').trim(),
    events:[...form.querySelectorAll('.event-row')].map(row => ({name:row.querySelector('.event-name').value.trim(),date:row.querySelector('.event-date').value,venue:row.querySelector('.event-venue').value.trim()}))};
}
function ownerFor(id) { return owned.find(x => x.id === id); }
function inviteUrl(id) {
  if (location.protocol === 'file:') return location.href.split('#')[0] + '#invite-' + id;
  return location.origin + '/i/' + id;
}
async function copyLink(id) {
  const url = inviteUrl(id);
  try { await navigator.clipboard.writeText(url); toast('Invitation link copied'); }
  catch {
    const input = document.createElement('textarea'); input.value = url; input.style.position = 'fixed'; input.style.opacity = '0';
    (dialog.open ? dialog : document.body).append(input); input.select();
    const copied = document.execCommand('copy'); input.remove();
    if (copied) toast('Invitation link copied'); else showShare(id);
  }
}
function showShare(id) {
  const url = inviteUrl(id);
  showModal('share', `<div class="dialog-pad"><div class="eyebrow">Ready to share</div><h2 id="dialog-title">Your invitation link</h2>
   <p>${location.protocol === 'file:' ? 'This offline test link works on this computer when browser storage is available.' : 'Anyone with this link can open the invitation. Guests need access to this website’s address.'}</p>
   <label class="field">Invitation URL<input readonly value="${esc(url)}" id="share-url"></label>
   <div class="modal-actions"><button class="button button-dark" data-action="copy" data-id="${id}">Copy link</button>
   ${location.protocol === 'file:' ? '' : '<a class="button button-outline" href="https://wa.me/?text=' + encodeURIComponent('You are invited! ' + url) + '" target="_blank" rel="noopener noreferrer">Share on WhatsApp ↗</a>'}
   <a class="button button-outline" href="${esc(inviteUrl(id))}" target="_blank" rel="noopener">Open invitation ↗</a>
   <button class="button button-outline" data-action="dashboard">My invites</button></div>
   ${location.protocol === 'file:' || ['localhost','127.0.0.1'].includes(location.hostname) ? '<p class="form-note">Preview links work locally. Publish on the live site before sharing with guests.</p>' : ''}</div>`);
}
function dashboard() {
  showModal('dashboard', `<div class="dialog-pad"><div class="eyebrow">Invitation management</div><h2 id="dialog-title">Published invitations</h2>
    <p>Edit invitations and view guest replies from the browser where you published them.</p>
    ${owned.length ? '<div class="dashboard-list">' + owned.map(o => `<article class="dashboard-item">
     <h3>${esc(o.name1)} &amp; ${esc(o.name2)}</h3><p>${esc(findTemplate(o.template)?.name || 'Invitation')}</p>
     <div class="modal-actions"><button class="button button-outline" data-action="share" data-id="${esc(o.id)}">Share</button>
     <button class="button button-outline" data-action="replies" data-id="${esc(o.id)}">RSVPs</button>
     <button class="button button-outline" data-action="edit" data-id="${esc(o.id)}">Edit</button>
     <button class="button button-outline" data-action="delete-invite" data-id="${esc(o.id)}">Delete</button></div></article>`).join('') + '</div>' :
    '<div class="empty-state">No published invitations are saved in this browser.</div>'}
    <div class="modal-actions"><button class="button button-dark" data-action="browse">Browse designs →</button>
      ${owned.length ? '<button class="button button-outline" data-action="backup">Back up access</button>' : ''}</div>
    <details class="access-help"><summary>Restore access from a backup</summary>
      <p>Use a previously downloaded access file. It contains private owner keys, so keep it secure.</p>
      <button class="button button-outline" data-action="restore">Choose backup file</button>
      <input id="restore-file" type="file" accept=".json,application/json" hidden></details>
    ${owned.length ? '<p class="form-note">Keep access backups private. They contain invitation owner keys.</p>' : ''}</div>`);
}
function confirmDelete(id) {
  const owner = ownerFor(id);
  if (!owner) return toast('Owner access is unavailable in this browser.');
  showModal('delete-invite', `<div class="dialog-pad"><div class="eyebrow">Invitation settings</div><h2 id="dialog-title">Delete invitation?</h2>
    <p>This permanently removes the invitation, its media and guest responses.</p>
    <div class="modal-actions"><button class="button button-outline" data-action="dashboard">Cancel</button>
    <button class="button button-dark" data-action="confirm-delete" data-id="${esc(id)}">Delete permanently</button></div></div>`);
}
async function deleteInvitation(id) {
  const owner = ownerFor(id);
  if (!owner) return toast('Owner access is unavailable in this browser.');
  try {
    await api('/api/invitations/' + id, {method:'DELETE', headers:{Authorization:'Bearer ' + owner.token}});
    owned = owned.filter(item => item.id !== id);
    storage.write('owned', owned); dashboard(); toast('Invitation deleted');
  } catch (e) { toast(e.message); }
}
function backupAccess() {
  const blob = new Blob([JSON.stringify({version:1, invitations:owned},null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = 'vivahlipi-access.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function restoreAccess(file) {
  if (!file) return;
  try {
    if (file.size > 100000) throw new Error('This backup is too large.');
    const data = JSON.parse(await file.text());
    if (data.version !== 1 || !Array.isArray(data.invitations) || data.invitations.length > 200) throw new Error('Invalid access backup.');
    const verified = [];
    for (const item of data.invitations) {
      if (!/^[A-Za-z0-9_-]{16}$/.test(item.id || '') || !/^[A-Za-z0-9_-]{43}$/.test(item.token || '')) throw new Error('Invalid access backup.');
      await api('/api/invitations/' + item.id + '/replies', {headers:{Authorization:'Bearer ' + item.token}});
      const {invitation} = await api('/api/invitations/' + item.id);
      verified.push({id:item.id, token:item.token, name1:invitation.name1, name2:invitation.name2, template:invitation.template});
    }
    const ids = new Set(verified.map(item => item.id));
    owned = [...verified, ...owned.filter(item => !ids.has(item.id))];
    const persisted = storage.write('owned',owned);
    dashboard(); toast(persisted ? 'Owner access restored' : 'Restored for this session only');
  } catch (e) { toast(e.message || 'Unable to restore access.'); }
}
async function replies(id) {
  const owner = ownerFor(id); if (!owner) return toast('Owner access is unavailable in this browser');
  showModal('replies','<div class="dialog-pad"><h2 id="dialog-title">Guest RSVPs</h2><p>Loading replies…</p></div>');
  try {
    const {replies:list} = await api('/api/invitations/' + id + '/replies',{headers:{Authorization:'Bearer ' + owner.token}});
    if (modalKind !== 'replies') return;
    currentReplies = list;
    const attending = list.filter(r => r.attendance === 'yes').reduce((n,r) => n+r.partySize,0);
    showModal('replies', `<div class="dialog-pad"><div class="eyebrow">Guest responses</div><h2 id="dialog-title">Guest RSVPs</h2>
      <p>${list.length} replies · ${attending} guests attending</p>
      ${list.length ? '<ul class="reply-list">' + list.map(r => `<li><strong>${esc(r.name)}</strong> · ${r.attendance === 'yes' ? 'Attending (' + r.partySize + ')' : 'Declined'}${r.note ? '<p>' + esc(r.note) + '</p>' : ''}</li>`).join('') + '</ul>' : '<div class="empty-state">No replies yet.</div>'}
      <div class="modal-actions"><button class="button button-outline" data-action="dashboard">Back to my invites</button>
      <button class="button button-dark" data-action="export-replies" ${list.length ? '' : 'disabled'}>Download CSV</button></div></div>`);
  } catch (e) { toast(e.message); dashboard(); }
}
function exportReplies() {
  const cell = value => {
    let text = String(value ?? '');
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  };
  const rows = [['Name','Attendance','Party size','Message','Received'], ...currentReplies.map(r =>
    [r.name,r.attendance,r.partySize,r.note,r.receivedAt])];
  const blob = new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href=url; a.download='guest-rsvps.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
async function edit(id) {
  const owner = ownerFor(id); if (!owner) return;
  try { const {invitation} = await api('/api/invitations/' + id); builder(invitation.template, invitation, id); }
  catch(e) { toast(e.message); }
}
function contact(topic = 'General enquiry', designId = '') {
  showModal('contact', `<div class="dialog-pad"><div class="eyebrow">Get in touch</div><h2 id="dialog-title">Contact us</h2>
    <p>${topic === 'Invitation order' ? 'Digital invitations are ₹499 each. Send your details and the studio will contact you to arrange payment.' : 'Send your enquiry to the studio.'}</p><form id="contact-form"><div class="form-grid">
    <label class="field full">What can we help with?<select name="topic">${['General enquiry','Invitation order','Custom design','Invitation support'].map(t => `<option ${t === topic ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field">Your name<input name="name" required maxlength="100" autocomplete="name"></label>
    <label class="field">Email<input name="email" type="email" required maxlength="180" autocomplete="email"></label>
    <label class="field full">Phone or WhatsApp (optional)<input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>
    <label class="field full">Message<textarea name="message" required maxlength="2000">${designId && findTemplate(designId) ? 'I would like to order ' + esc(findTemplate(designId).name) + '.' : ''}</textarea></label></div>
    <p class="form-error" role="alert"></p><div class="modal-actions"><button class="button button-dark" type="submit">Send message →</button></div></form></div>`);
}
function orderRequest(designId) {
  const selected = findTemplate(designId)?.id || templates[featured].id;
  showModal('order', `<div class="dialog-pad"><div class="eyebrow">Invitation order</div>
    <h2 id="dialog-title">Order your invitation</h2>
    <p>₹499 per invitation. The studio will contact you to arrange payment and send your private personalization link after confirmation.</p>
    <form id="order-form"><div class="form-grid">
      <label class="field full">Design<select name="template">${templates.map(t => `<option value="${t.id}" ${t.id === selected ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      <label class="field">Your name<input name="name" required maxlength="100" autocomplete="name"></label>
      <label class="field">Email<input name="email" type="email" required maxlength="180" autocomplete="email"></label>
      <label class="field full">Phone or WhatsApp (optional)<input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>
      <label class="field full">Notes (optional)<textarea name="message" maxlength="1000"></textarea></label>
    </div><p class="form-error" role="alert"></p>
    <div class="modal-actions"><button class="button button-dark" type="submit">Request order →</button></div></form></div>`);
}
async function openClaim(token) {
  try {
    const result = await api('/api/manual/claim',{method:'POST',headers:{'X-Purchase-Token':token},body:'{}'});
    if (result.used) throw new Error('This link has already been used. Open My invites in the browser used to publish.');
    storage.write('purchase',token);
    claimedToken = token;
    checkout = {...checkout,manual:false,required:true,claimed:true};
    history.replaceState(null,'',location.pathname);
    builder(result.template);
  } catch (error) {
    showModal('claim-error',`<div class="dialog-pad"><h2 id="dialog-title">Invitation access</h2><p>${esc(error.message)}</p>
      <button class="button button-dark" data-action="close">Close</button></div>`);
  }
}
let currentBrand = defaultContent.brand;
function applySite(data) {
  checkout = data.checkout || {required:false};
  if (data.preview) {
    const banner = document.createElement('div');
    banner.className = 'preview-banner';
    banner.textContent = 'Local preview · Payments and email are simulated. No real charges or emails.';
    document.body.prepend(banner);
  }
  if (checkout.manual) {
    const note = $('#checkout-note'); note.hidden = false; note.textContent = 'Request an order. The studio will arrange payment and send your private setup link.';
  }
  if (!checkout.manual) {
    document.querySelectorAll('[data-action="create"]').forEach(el => { el.textContent = 'Personalize & pay ↗'; });
    $('#checkout-note').hidden = false; $('#checkout-note').textContent = checkout.preview
      ? 'Try the complete publishing flow with a simulated payment.'
      : 'Pay securely with Razorpay to publish your invitation.';
    $('#process-payment-title').textContent = 'Personalize & pay';
    $('#process-payment-description').textContent = 'Add your celebration details and pay ₹499 securely to publish.';
    $('#process-share-description').textContent = 'Copy your invitation link and share it with your guests.';
  }
  const c = data.content || defaultContent;
  currentBrand = c.brand;
  const brand = esc(c.brand).replace(/ &amp; /g, ' <i>&amp;</i> ');
  document.querySelectorAll('[data-brand]').forEach(el => { el.innerHTML = brand; });
  $('.brand').setAttribute('aria-label', c.brand + ' home');
  if (!location.pathname.startsWith('/i/')) document.title = c.brand + ' — Wedding invitations';
  $('#hero-eyebrow').textContent = c.heroEyebrow;
  $('#hero-title').textContent = c.heroTitle;
  $('#hero-accent').textContent = c.heroAccent;
  $('#hero-description').textContent = c.heroDescription;
  $('#feature-grid').innerHTML = c.features.map(f => {
    let action = '';
    if (f.action === 'create') action = '<button data-action="create">' + (checkout.manual ? 'Order invitation' : 'Personalize & pay') + ' ↗</button>';
    if (f.action === 'collection') action = '<a href="#collection">Explore designs ↗</a>';
    if (f.action === 'contact') action = '<button data-action="contact">Get in touch ↗</button>';
    if (f.action === 'external' && f.url) action = `<a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Learn more ↗</a>`;
    return `<article><span class="feature-symbol" aria-hidden="true">${esc(featureIcons[f.icon] || featureIcons.sparkle)}</span><h3>${esc(f.title)}</h3><p>${esc(f.description)}</p>${action ? '<div class="feature-action">' + action + '</div>' : ''}</article>`;
  }).join('');
  $('#studio-links').innerHTML = (c.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('');
  registerTemplates(data.studioCatalog);
  renderFeatured(); renderGrid();
}
async function loadContact() {
  try {
    const data = await api('/api/site');
    applySite(data);
    const {contact:c, inboxEnabled} = data;
    $('#inbox-link').hidden = !inboxEnabled;
    const links = [];
    if (c.email) links.push(`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
    if (c.whatsapp) links.push(`<a href="https://wa.me/${esc(c.whatsapp)}" target="_blank" rel="noopener noreferrer">WhatsApp +${esc(c.whatsapp)} ↗</a>`,`<a href="tel:+${esc(c.whatsapp)}">Call +${esc(c.whatsapp)}</a>`);
    if (c.instagram) links.push(`<a href="${esc(c.instagram)}" target="_blank" rel="noopener noreferrer">Instagram ↗</a>`);
    if (c.location) links.push(`<span>${esc(c.location)}</span>`);
    $('#contact-details').innerHTML = links.join('');
  } catch { /* The contact form remains available if details cannot be loaded. */ }
}
function inbox() {
  inboxAccess = '';
  showModal('inbox', `<div class="dialog-pad"><div class="eyebrow">Studio access</div><h2 id="dialog-title">Enquiry inbox</h2>
    <p>Enter the studio access token configured on the server.</p>
    <form id="inbox-form"><label class="field">Access token<input type="password" name="token" autocomplete="current-password" required></label>
    <p class="form-error" role="alert"></p><div class="modal-actions"><button type="submit" class="button button-dark">Open inbox</button></div></form></div>`);
}
async function openInbox(form) {
  inboxAccess = new FormData(form).get('token');
  await loadInbox();
}
async function loadInbox() {
  const {messages} = await api('/api/contact',{headers:{Authorization:'Bearer ' + inboxAccess}});
  if (modalKind !== 'inbox') return;
  showModal('inbox', `<div class="dialog-pad"><div class="eyebrow">Studio access</div><h2 id="dialog-title">Enquiry inbox</h2>
    <p>Latest ${messages.length} enquiries. Messages are saved here even if an email notification is filtered.</p><div class="modal-actions"><button class="button button-dark" data-action="manual-orders">Manage orders</button><button class="button button-outline" data-action="reload-inbox">Refresh</button></div><div class="dashboard-list">${messages.length ? messages.map(m =>
      `<article class="dashboard-item"><h3>${esc(m.name)}</h3><p>${esc(m.topic)} · ${esc(m.email)}</p>
       ${m.phone ? '<p>' + esc(m.phone) + '</p>' : ''}<p>${esc(m.message)}</p><p>${esc(new Date(m.receivedAt).toLocaleString())}</p>
       <p>Email notification · ${esc(m.delivery === 'sent' ? 'Accepted by email provider' : m.delivery)}</p>
       ${m.providerMessageId ? '<p class="form-note">Provider reference: ' + esc(m.providerMessageId) + '</p>' : ''}
       <div class="modal-actions"><a class="button button-outline" href="mailto:${esc(encodeURIComponent(m.email))}?subject=${encodeURIComponent('Re: VivahLipi enquiry')}">Reply by email ↗</a></div>
       ${m.id && m.delivery !== 'sent' ? '<button class="button button-outline" data-action="retry-email" data-id="' + esc(m.id) + '">Retry email</button>' : ''}</article>`
    ).join('') : '<div class="empty-state">No enquiries yet.</div>'}</div></div>`);
}
async function manualOrders() {
  try {
    const {orders} = await api('/api/manual/orders',{headers:{Authorization:'Bearer ' + inboxAccess}});
    showModal('manual-orders',`<div class="dialog-pad"><div class="eyebrow">Studio access</div><h2 id="dialog-title">Invitation orders</h2>
      <p>Confirm payment yourself before issuing a private personalization link.</p>
      <div class="dashboard-list">${orders.length ? orders.map(o => `<article class="dashboard-item">
      <h3>${esc(o.name)}</h3><p>${esc(o.email)} · ${esc(o.phone || 'No phone')}</p>
      <p>${esc(findTemplate(o.template)?.name || o.template)} · ${esc(o.status)} · ₹499</p>
      <p>${esc(o.message)}</p><p>Reference ${esc(o.id)}</p>
      ${o.invitation_id ? '<p>Invitation published</p>' : `<button class="button button-outline" data-action="approve-order" data-id="${esc(o.id)}">${o.status === 'paid' ? 'Reissue unused link' : 'Confirm payment'}</button>`}
      </article>`).join('') : '<div class="empty-state">No orders yet.</div>'}</div>
      <div class="modal-actions"><button class="button button-outline" data-action="reload-inbox">Back to inbox</button></div></div>`);
  } catch (error) { toast(error.message); }
}
function confirmOrder(id) {
  showModal('confirm-order',`<div class="dialog-pad"><h2 id="dialog-title">Confirm payment</h2>
    <p>Only continue after confirming the customer has paid ₹499. A new private link will replace any previous unused link.</p>
    <div class="modal-actions"><button class="button button-dark" data-action="issue-order-link" data-id="${esc(id)}">Confirm and issue link</button>
    <button class="button button-outline" data-action="manual-orders">Cancel</button></div></div>`);
}
async function issueOrderLink(id) {
  try {
    const {token} = await api('/api/manual/orders/' + id + '/approve',{method:'POST',headers:{Authorization:'Bearer ' + inboxAccess},body:'{}'});
    const url = location.origin + '/#claim=' + token;
    showModal('order-link',`<div class="dialog-pad"><h2 id="dialog-title">Private setup link</h2>
      <p>Copy this link and send it directly to the customer. Anyone with it can publish one invitation.</p>
      <label class="field">Customer link<input id="manual-link" readonly value="${esc(url)}"></label>
      <div class="modal-actions"><button class="button button-dark" data-action="copy-order-link">Copy link</button>
      <button class="button button-outline" data-action="manual-orders">Back to orders</button></div></div>`);
  } catch (error) { toast(error.message); }
}
function privacy() {
  showModal('privacy', `<div class="dialog-pad"><div class="eyebrow">Site information</div><h2 id="dialog-title">Privacy</h2>
   <p>Published invitation details are available to anyone with the link. RSVP names, attendance and messages are stored on the website server and are available to the invitation owner.</p>
   <p>Saved designs and invitation owner access are stored in your browser. Clearing browser storage removes this local access. Contact messages are stored on the server for the site team.</p>
   <div class="modal-actions"><button class="button button-outline" data-action="close">Close</button></div></div>`);
}
function closeMenu() {
  $('.mobile-nav').hidden = true; $('.menu-toggle').setAttribute('aria-expanded','false'); $('.menu-toggle').setAttribute('aria-label','Open menu');
}
document.addEventListener('click', async event => {
  const action = event.target.closest('[data-action]');
  if (!action) { if (event.target.closest('.mobile-nav a')) closeMenu(); return; }
  const {action:kind,id,value} = action.dataset;
  if (kind !== 'menu') closeMenu();
  switch(kind) {
    case 'menu': { const nav = $('.mobile-nav'), opening = nav.hidden; nav.hidden = !opening; action.setAttribute('aria-expanded',String(opening)); action.setAttribute('aria-label',opening ? 'Close menu' : 'Open menu'); break; }
    case 'close': closeModal(); break;
    case 'previous': featured = (featured+templates.length-1)%templates.length; renderFeatured(); break;
    case 'next': featured = (featured+1)%templates.length; renderFeatured(); break;
    case 'featured-preview': openDesign(templates[featured].id); break;
    case 'filter': category = value; renderFilters(); renderGrid(); break;
    case 'reset-filters': category='All designs'; query=''; $('#search').value=''; renderFilters(); renderGrid(); break;
    case 'save': toggleSaved(id); break;
    case 'saved': renderSaved(); break;
    case 'browse': closeModal(); if (location.pathname.startsWith('/i/')) location.href='/#collection'; else $('#collection').scrollIntoView(); break;
    case 'preview': preview(id); break;
    case 'create': if (checkout.manual) orderRequest(id); else builder(id || templates[featured].id); break;
    case 'studio-create': builder(templates[featured].id); break;
    case 'back-builder': builder(draft.template,draft,editingId,true); break;
    case 'open-invitation': openInvitation(action); break;
    case 'calendar-file': downloadCalendar(Number(action.dataset.index)); break;
    case 'add-event': { const rows = $('#event-rows'); if (rows.children.length >= 12) return toast('You can add up to 12 events'); rows.insertAdjacentHTML('beforeend',eventRow()); rows.lastElementChild.querySelector('input').focus(); break; }
    case 'remove-event': action.closest('.event-row').remove(); break;
    case 'draft-preview': {
      const form = $('#builder-form'); if (!form.reportValidity()) break;
      try {
        draft = readDraft(); const media = await mediaPayload();
        preview(draft.template,{...draft,photos:[...keptPhotos,...media.newPhotos],music:media.newMusic || keptMusic},true);
      } catch (e) { toast(e.message); }
      break;
    }
    case 'remove-media': {
      const index = Number(action.dataset.index), kind = action.dataset.kind;
      if (kind === 'kept-photo') keptPhotos.splice(index,1);
      if (kind === 'new-photo') pendingPhotos.splice(index,1);
      if (kind === 'music') { keptMusic=''; pendingMusic=null; }
      renderMediaStatus(); break;
    }
    case 'dashboard': dashboard(); break;
    case 'backup': backupAccess(); break;
    case 'restore': $('#restore-file').click(); break;
    case 'share': showShare(id); break;
    case 'copy': await copyLink(id); break;
    case 'replies': await replies(id); break;
    case 'export-replies': exportReplies(); break;
    case 'edit': await edit(id); break;
    case 'delete-invite': confirmDelete(id); break;
    case 'confirm-delete': action.disabled = true; await deleteInvitation(id); if (action.isConnected) action.disabled = false; break;
    case 'contact': contact(); break;
    case 'custom': contact('Custom design'); break;
    case 'inbox': inbox(); break;
    case 'manual-orders': await manualOrders(); break;
    case 'approve-order': confirmOrder(id); break;
    case 'issue-order-link': action.disabled=true; await issueOrderLink(id); if (action.isConnected) action.disabled=false; break;
    case 'copy-order-link': {
      const field=$('#manual-link');
      try { await navigator.clipboard.writeText(field.value); toast('Private link copied'); }
      catch { field.focus(); field.select(); toast('Select and copy the private link.'); }
      break;
    }
    case 'reload-inbox': showModal('inbox','<div class="dialog-pad"><h2 id="dialog-title">Enquiry inbox</h2><p>Loading enquiries…</p></div>'); await loadInbox(); break;
    case 'retry-email': {
      try {
        action.disabled = true;
        const {status} = await api('/api/contact/' + id + '/retry', {method:'POST', headers:{Authorization:'Bearer ' + inboxAccess}});
        await loadInbox(); toast(status === 'sent' ? 'Email sent' : 'Email delivery ' + status);
      } catch (e) { toast(e.message); }
      finally { if (action.isConnected) action.disabled = false; }
      break;
    }
    case 'studio': initStudio.open(); break;
    case 'privacy': privacy(); break;
  }
});
$('#search').addEventListener('input', event => { query=event.target.value.trim(); renderGrid(); });
$('#sort').addEventListener('change', event => { sort=event.target.value; renderGrid(); });
document.addEventListener('change', event => {
  if (event.target.id === 'restore-file') restoreAccess(event.target.files[0]);
  if (event.target.id === 'photo-files') {
    const files = [...event.target.files];
    if (keptPhotos.length + pendingPhotos.length + files.length > 4 ||
      files.some(f => !['image/jpeg','image/png','image/webp'].includes(f.type) || f.size > 1500000)) {
      toast('Choose up to four JPEG, PNG or WebP photos, 1.5 MB each.');
    } else pendingPhotos.push(...files);
    event.target.value=''; renderMediaStatus();
  }
  if (event.target.id === 'music-file') {
    const file = event.target.files[0];
    if (file && (file.size > 4000000 || !['audio/mpeg','audio/wav','audio/x-wav','audio/wave','audio/ogg'].includes(file.type))) {
      toast('Choose an MP3, WAV or OGG file up to 4 MB.');
    } else if (file) { pendingMusic=file; keptMusic=''; }
    event.target.value=''; renderMediaStatus();
  }
});
document.addEventListener('submit', async event => {
  const form = event.target;
  if (!form.matches('#builder-form, .rsvp-form, #contact-form, #order-form, #inbox-form')) return;
  event.preventDefault();
  const error = form.querySelector('.form-error'), submit = form.querySelector('[type=submit]');
  if (error) error.textContent='';
  submit.disabled=true;
  try {
    if (form.id === 'builder-form') {
      draft = readDraft();
      const owner = editingId ? ownerFor(editingId) : null;
      if (editingId && !owner) throw new Error('Owner access is unavailable in this browser.');
      const purchase = !editingId && !checkout.manual ? await ensurePurchase() : {};
      if (purchase.recovered) {
        const {invitation} = await api('/api/invitations/' + purchase.recovered.invitationId);
        owned.unshift({id:invitation.id,token:purchase.recovered.ownerToken,name1:invitation.name1,name2:invitation.name2,template:invitation.template});
        storage.write('owned',owned); storage.write('purchase',null); showShare(invitation.id); return;
      }
      if (!editingId && checkout.manual && !inboxAccess) throw new Error('Studio access is required.');
      const result = await api('/api/invitations' + (editingId ? '/' + editingId : ''), {
        method:editingId ? 'PUT' : 'POST', headers:owner ? {Authorization:'Bearer ' + owner.token} : checkout.manual ? {Authorization:'Bearer ' + inboxAccess} : purchase.token ? {'X-Purchase-Token':purchase.token} : {},
        body:JSON.stringify({...draft,keepPhotos:keptPhotos,keepMusic:Boolean(keptMusic)})
      });
      const inv = result.invitation;
      if (editingId) owned = owned.map(o => o.id === editingId ? {...o,name1:inv.name1,name2:inv.name2,template:inv.template} : o);
      else owned.unshift({id:inv.id,token:result.ownerToken,name1:inv.name1,name2:inv.name2,template:inv.template});
      const persisted = storage.write('owned',owned);
      if (!editingId && purchase.token && persisted) storage.write('purchase',null);
      if (checkout.claimed) { checkout = {...checkout,manual:true,claimed:false}; claimedToken = ''; }
      try { await uploadInvitationMedia(inv.id, owner?.token || result.ownerToken); }
      catch (e) { toast('Invitation saved. Some media could not be uploaded. Edit the invitation to retry.'); }
      showShare(inv.id);
      if (!persisted) toast('Browser storage is unavailable. Owner access may be lost.');
    } else if (form.matches('.rsvp-form')) {
      const d = Object.fromEntries(new FormData(form));
      if (form.dataset.mode !== 'demo') await api('/api/invitations/' + form.dataset.id + '/replies',{method:'POST',body:JSON.stringify(d)});
      form.innerHTML = '<div class="empty-state">' + (form.dataset.mode === 'demo' ? 'Preview complete. No RSVP was sent.' : 'Thank you. Your RSVP has been received.') + '</div>';
    } else if (form.id === 'inbox-form') {
      await openInbox(form);
    } else if (form.id === 'order-form') {
      const result = await api('/api/manual/orders',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      showModal('order-done',`<div class="dialog-pad"><div class="eyebrow">Order received</div>
        <h2 id="dialog-title">Thank you</h2><p>The studio will contact you to arrange payment and provide your private setup link.</p>
        <p class="form-note">Reference: ${esc(result.reference)}</p><button class="button button-dark" data-action="close">Close</button></div>`);
    } else {
      const result = await api('/api/contact',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});
      const detail = result.delivery === 'preview' ? 'Local test enquiry saved. No email was sent.' : result.delivery === 'sent'
        ? 'Your enquiry was saved and the studio email notification was submitted.'
        : 'Your enquiry was saved for the studio. Email notification is pending.';
      showModal('contact-done','<div class="dialog-pad"><div class="eyebrow">Enquiry received</div><h2 id="dialog-title">Thank you</h2><p>' + detail +
        '</p><p class="form-note">Reference: ' + esc(result.reference) + '</p><button class="button button-dark" data-action="close">Close</button></div>');
    }
  } catch(e) { if (error) error.textContent=e.message; else toast(e.message); }
  finally { if (submit.isConnected) submit.disabled=false; }
});
async function loadPublicInvitation(id) {
  document.body.classList.add('public-view'); $('#home').hidden=true;
  const root = $('#public-invitation'); root.hidden=false;
  root.innerHTML='<div class="dialog-pad"><p>Loading invitation…</p></div>';
  try {
    const {invitation} = await api('/api/invitations/' + id);
    currentInvitation = invitation;
    document.title = invitation.name1 + ' & ' + invitation.name2 + ' — Invitation';
    root.innerHTML = `<div class="public-masthead"><span>${esc(currentBrand)}</span><span>Wedding invitation</span></div>` + invitationMarkup(invitation,'public');
  } catch(e) {
    root.innerHTML = `<div class="dialog-pad"><h2>Invitation unavailable</h2><p>${esc(e.message)}</p><a class="button button-dark" href="/">Visit home</a></div>`;
  }
}
const initStudio = initStudioEditor({showModal, api, esc, toast, loadContact, dialog});
updateSavedCount(); renderFeatured(); renderFilters(); renderGrid();
const publicMatch = location.pathname.match(/^\/i\/([A-Za-z0-9_-]{16})\/?$/) ||
  (location.protocol === 'file:' ? location.hash.match(/^#invite-([A-Za-z0-9_-]{16})$/) : null);
const claimMatch = location.hash.match(/^#claim=([A-Za-z0-9_-]{43})$/);
loadContact().then(() => {
  if (publicMatch) loadPublicInvitation(publicMatch[1]);
  else if (claimMatch) openClaim(claimMatch[1]);
  else if (designFromPath()) showLinkedDesign();
  else if (location.hash === '#studio-inbox') inbox();
});
window.addEventListener('hashchange', () => {
  if (location.hash === '#studio-inbox') inbox();
});
