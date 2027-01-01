import { featureIcons } from './site-content.js';

export function initStudio({showModal, api, esc, toast, loadContact, dialog}) {
  let token = '';
  let catalog = [];
  const auth = () => ({Authorization:'Bearer ' + token});
  const field = (label, name, value, max, type = 'text', required = false) =>
    '<label class="field">' + esc(label) + '<input name="' + name + '" type="' + type + '" maxlength="' + max + '" value="' + esc(value || '') + '"' + (required ? ' required' : '') + '></label>';
  const studioButton = (action, label) => '<button type="button" class="button button-outline" data-studio-action="' + action + '">' + label + '</button>';
  function featureRow(f = {}) {
    const actions = [['','No link'],['create','Create invite'],['collection','Design collection'],['contact','Contact form'],['external','External HTTPS link']];
    return '<div class="studio-row feature-edit"><div class="studio-row-head"><strong>Feature</strong><div>' +
      studioButton('up','↑') + studioButton('down','↓') + studioButton('remove','Remove') + '</div></div>' +
      '<div class="form-grid"><label class="field">Title<input class="feature-title" maxlength="70" required value="' + esc(f.title || '') + '"></label>' +
      '<label class="field">Icon<select class="feature-icon">' + Object.entries(featureIcons).map(([key,icon]) =>
        '<option value="' + key + '"' + (key === (f.icon || 'sparkle') ? ' selected' : '') + '>' + esc(icon + ' ' + key) + '</option>').join('') + '</select></label>' +
      '<label class="field full">Description<textarea class="feature-description" maxlength="240" required>' + esc(f.description || '') + '</textarea></label>' +
      '<label class="field">Action<select class="feature-select">' + actions.map(([key,label]) =>
        '<option value="' + key + '"' + (key === (f.action || '') ? ' selected' : '') + '>' + label + '</option>').join('') + '</select></label>' +
      '<label class="field feature-url"' + (f.action === 'external' ? '' : ' hidden') + '>HTTPS URL<input type="url" class="feature-address" maxlength="500" value="' + esc(f.url || '') + '"' + (f.action === 'external' ? ' required' : ' disabled') + '></label></div></div>';
  }
  function linkRow(l = {}) {
    return '<div class="studio-row link-edit"><div class="studio-row-head"><strong>Footer link</strong>' + studioButton('remove','Remove') + '</div>' +
      '<div class="form-grid"><label class="field">Label<input class="link-label" maxlength="60" required value="' + esc(l.label || '') + '"></label>' +
      '<label class="field">HTTPS URL<input class="link-address" type="url" maxlength="500" required value="' + esc(l.url || '') + '"></label></div></div>';
  }
  function open() {
    token = '';
    showModal('studio-login', '<div class="dialog-pad"><div class="eyebrow">Studio workspace</div><h2 id="dialog-title">Studio settings</h2>' +
      '<p>Manage your website content, contact links and invitation designs.</p>' +
      '<p>Enter your studio access key. For a local installation, find it in <strong>data/studio-access.key</strong>. If you configured CONTACT_ADMIN_TOKEN, use that value.</p>' +
      '<form id="studio-login"><label class="field">Access key<input name="token" type="password" autocomplete="off" required></label>' +
      '<p class="form-error" role="alert"></p><div class="modal-actions"><button class="button button-dark" type="submit">Open settings →</button></div></form></div>');
  }
  function catalogRows() {
    return catalog.length ? catalog.map(item => '<div class="studio-row-head"><span>' + esc(item.name) +
      (item.archived ? ' · Archived' : '') + '</span><button type="button" class="button button-outline" data-studio-action="archive" data-id="' +
      esc(item.id) + '">' + (item.archived ? 'Restore' : 'Archive') + '</button></div>').join('') :
      '<p>No studio uploads yet.</p>';
  }
  function editor(s, items) {
    catalog = items || [];
    showModal('studio-editor', '<div class="dialog-pad studio-editor"><div class="eyebrow">Studio workspace</div><h2 id="dialog-title">Website settings</h2>' +
      '<p>Changes are published when you save. Contact environment variables take precedence over these fields.</p>' +
      '<form id="studio-settings"><details class="studio-section" open><summary>Brand &amp; hero</summary><div class="form-grid">' +
      field('Studio name','brand',s.brand,60,'text',true) + field('Hero eyebrow','heroEyebrow',s.heroEyebrow,90,'text',true) +
      field('Headline','heroTitle',s.heroTitle,65,'text',true) + field('Italic headline','heroAccent',s.heroAccent,65,'text',true) +
      '<label class="field full">Introduction<textarea name="heroDescription" maxlength="350" required>' + esc(s.heroDescription) + '</textarea></label></div></details>' +
      '<details class="studio-section"><summary>Contact details</summary><div class="form-grid">' +
      field('Email','email',s.email,180,'email') + field('WhatsApp with country code','whatsapp',s.whatsapp,30,'tel') +
      field('Instagram profile URL','instagram',s.instagram,180,'url') + field('Location','location',s.location,120) + '</div></details>' +
      '<details class="studio-section"><summary>Feature cards</summary><div id="feature-editor">' + s.features.map(featureRow).join('') + '</div>' +
      studioButton('add-feature','+ Add feature') + '</details>' +
      '<details class="studio-section"><summary>Additional footer links</summary><div id="link-editor">' + s.links.map(linkRow).join('') + '</div>' +
      studioButton('add-link','+ Add link') + '</details>' +
      '<p class="form-error" role="alert"></p><div class="modal-actions"><button class="button button-dark" type="submit">Save website changes</button></div></form>' +
      '<details class="studio-section"><summary>Upload an invitation design</summary><p>Add a cover to the public collection. Use a JPEG, PNG or WebP up to 1.5 MB.</p>' +
      '<form id="studio-design"><div class="form-grid">' + field('Design name','name','',60,'text',true) +
      field('Style','style','',60,'text',true) +
      '<label class="field">Occasion<select name="category"><option>Hindu</option><option>Nikah</option><option>Engagement</option><option>Reception</option></select></label>' +
      '<label class="field">Cover image<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label>' +
      '<label class="field full">Description<textarea name="description" maxlength="180" required></textarea></label></div>' +
      '<p class="form-error" role="alert"></p><div class="modal-actions"><button class="button button-dark" type="submit">Add design to collection</button></div></form></details>' +
      '<details class="studio-section"><summary>Manage uploaded designs</summary><p>Archived designs remain available in existing invitations.</p><div id="studio-catalog">' + catalogRows() + '</div></details></div>');
  }
  function readFile(file) {
    if (!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 1500000)
      throw new Error('Choose a JPEG, PNG or WebP image up to 1.5 MB.');
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read the image.'));
      reader.readAsDataURL(file);
    });
  }
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-studio-action]');
    if (!button) return;
    const action = button.dataset.studioAction, row = button.closest('.studio-row');
    if (action === 'add-feature') {
      const list = document.querySelector('#feature-editor');
      if (list.children.length >= 18) return toast('You can add up to 18 features.');
      list.insertAdjacentHTML('beforeend', featureRow());
      list.lastElementChild.querySelector('input').focus();
    } else if (action === 'add-link') {
      const list = document.querySelector('#link-editor');
      if (list.children.length >= 8) return toast('You can add up to 8 links.');
      list.insertAdjacentHTML('beforeend', linkRow());
      list.lastElementChild.querySelector('input').focus();
    } else if (action === 'archive') {
      const item = catalog.find(entry => entry.id === button.dataset.id);
      if (!item) return;
      button.disabled = true;
      try {
        await api('/api/studio/designs/' + item.id, {method:'PUT', headers:auth(), body:JSON.stringify({archived:!item.archived})});
        item.archived = !item.archived;
        document.querySelector('#studio-catalog').innerHTML = catalogRows();
        await loadContact(); toast(item.archived ? 'Design archived' : 'Design restored');
      } catch (e) { toast(e.message); button.disabled = false; }
    } else if (action === 'remove' && row) row.remove();
    else if (action === 'up' && row?.previousElementSibling) row.parentElement.insertBefore(row,row.previousElementSibling);
    else if (action === 'down' && row?.nextElementSibling) row.parentElement.insertBefore(row.nextElementSibling,row);
  });
  document.addEventListener('change', event => {
    if (!event.target.matches('.feature-select')) return;
    const row = event.target.closest('.feature-edit'), external = event.target.value === 'external';
    row.querySelector('.feature-url').hidden = !external;
    row.querySelector('.feature-address').required = external;
    row.querySelector('.feature-address').disabled = !external;
  });
  document.addEventListener('invalid', event => {
    if (!event.target.closest('.studio-editor')) return;
    for (let parent = event.target.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
  }, true);
  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!['studio-login','studio-settings','studio-design'].includes(form.id)) return;
    event.preventDefault();
    const error = form.querySelector('.form-error'), submit = form.querySelector('[type=submit]');
    error.textContent = ''; submit.disabled = true;
    try {
      if (form.id === 'studio-login') {
        token = new FormData(form).get('token');
        const result = await api('/api/studio/settings', {headers:auth()});
        if (dialog.open) editor(result.settings, result.studioCatalog);
      } else if (form.id === 'studio-settings') {
        const data = Object.fromEntries(new FormData(form));
        data.features = [...form.querySelectorAll('.feature-edit')].map(row => ({
          title:row.querySelector('.feature-title').value, description:row.querySelector('.feature-description').value,
          icon:row.querySelector('.feature-icon').value, action:row.querySelector('.feature-select').value,
          url:row.querySelector('.feature-address').value
        }));
        data.links = [...form.querySelectorAll('.link-edit')].map(row => ({
          label:row.querySelector('.link-label').value, url:row.querySelector('.link-address').value
        }));
        await api('/api/studio/settings', {method:'PUT', headers:auth(), body:JSON.stringify(data)});
        await loadContact();
        dialog.close(); toast('Website changes published');
      } else {
        const data = Object.fromEntries(new FormData(form));
        data.image = await readFile(data.image);
        const {item} = await api('/api/studio/designs', {method:'POST', headers:auth(), body:JSON.stringify(data)});
        catalog.push(item);
        document.querySelector('#studio-catalog').innerHTML = catalogRows();
        await loadContact(); form.reset(); toast('Design added to the collection');
      }
    } catch (e) { error.textContent = e.message; }
    finally { if (submit.isConnected) submit.disabled = false; }
  });
  dialog.addEventListener('close', () => { token = ''; });
  return {open};
}
