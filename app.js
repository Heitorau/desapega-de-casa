const OWNER_KEY = 'desapega-supabase-owner-codes-v1';
const BUCKET = 'listing-photos';
const PHOTO_LIMIT = 10;
let listings = [];
let photos = [];
let photoIndexes = Object.create(null);
let category = 'Todos';
let busy = false;
let db = null;

function readOwnerCodes() {
  try { return JSON.parse(localStorage.getItem(OWNER_KEY) || '{}'); }
  catch { return {}; }
}
function saveOwnerCodes(codes) { localStorage.setItem(OWNER_KEY, JSON.stringify(codes)); }
function safe(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function money(n) { return Number(n).toLocaleString('pt-BR', {style:'currency', currency:'BRL'}); }
function isAvailable(item) { return item.status === 'disponível'; }
function isPaused(item) { return item.status === 'pausado'; }
function isSold(item) { return item.status === 'esgotado'; }
function getClient() {
  if (db) return db;
  if (!window.supabase || !window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    throw new Error('Falta configurar a chave anon/public do Supabase em supabase-config.js.');
  }
  db = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  return db;
}
async function refreshListings() {
  const empty = document.querySelector('#empty-state');
  empty.hidden = true;
  try {
    const client = getClient();
    const {data, error} = await client.from('listings')
      .select('id,name,description,price,whatsapp,category,photos,status,created_at')
      .order('created_at', {ascending:false});
    if (error) throw error;
    listings = (data || []).map(row => ({
      id:String(row.id), title:String(row.name), description:String(row.description),
      price:Number(row.price), contact:String(row.whatsapp), category:String(row.category || 'Outros'),
      photos:Array.isArray(row.photos) ? row.photos : [], status:String(row.status), createdAt:row.created_at
    }));
    render();
  } catch (error) {
    empty.hidden = false;
    empty.querySelector('h3').textContent = 'Não foi possível carregar os anúncios.';
    empty.querySelector('p').textContent = error.message || 'Confira a configuração do Supabase.';
    document.querySelector('#items-grid').innerHTML = '';
    document.querySelector('#item-count').textContent = '—';
  }
}
function contactLink(value, item) {
  const n = String(value).replace(/\D/g,'');
  if (n.length >= 10 && n.length <= 15) {
    const phone = n.startsWith('55') ? n : '55' + n;
    const message = 'Olá! Tenho interesse no produto "' + item.title + '", anunciado por ' + money(item.price) + '. Ainda está disponível?';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
  }
  return '#';
}
function photoGalleryMarkup(item, extraClass) {
  const count = item.photos.length;
  const index = count ? ((photoIndexes[item.id] || 0) % count) : 0;
  const image = count
    ? '<img src="' + safe(item.photos[index]) + '" alt="' + safe(item.title) + ' — foto ' + (index + 1) + '">'
    : '<div class="card-placeholder">⌂</div>';
  const controls = count > 1
    ? '<button class="photo-nav photo-prev" type="button" data-photo-id="' + safe(item.id) + '" data-photo-step="-1" aria-label="Foto anterior de ' + safe(item.title) + '">‹</button>' +
      '<button class="photo-nav photo-next" type="button" data-photo-id="' + safe(item.id) + '" data-photo-step="1" aria-label="Próxima foto de ' + safe(item.title) + '">›</button>'
    : '';
  const counter = count
    ? '<span class="photo-count">' + (index + 1) + ' / ' + count + '</span>'
    : '';
  const category = extraClass === 'seller-card-image' ? '' : '<span class="category-pill">' + safe(item.category) + '</span>';
  return '<div class="card-image ' + (extraClass || '') + '">' + image + category + controls + counter + '</div>';
}
function render() {
  const available = listings.filter(isAvailable);
  const shown = available.filter(x => category === 'Todos' || x.category === category);
  document.querySelector('#item-count').textContent = available.length + ' ' + (available.length === 1 ? 'item' : 'itens');
  document.querySelector('#empty-state').hidden = shown.length > 0;
  document.querySelector('#items-grid').innerHTML = shown.map(x =>
    '<article class="card">' + photoGalleryMarkup(x, '') +
      '<div class="card-body"><h3 class="card-title">' + safe(x.title) + '</h3><p class="card-description">' +
      safe(x.description) + '</p><div class="card-bottom"><span class="price">' + money(x.price) +
      '</span><a class="contact" target="_blank" rel="noopener" href="' + contactLink(x.contact, x) +
      '">Tenho interesse ↗</a></div></div></article>'
  ).join('');
  renderSellerListings();
}
function renderSellerListings() {
  const codes = readOwnerCodes();
  const mine = listings.filter(item => codes[item.id]);
  const list = document.querySelector('#seller-items');
  document.querySelector('#seller-count').textContent = mine.length + ' ' + (mine.length === 1 ? 'item' : 'itens');
  document.querySelector('#seller-empty').hidden = mine.length > 0;
  list.innerHTML = mine.map(item => {
    const sold = isSold(item), paused = isPaused(item);
    const status = sold ? 'Esgotado' : paused ? 'Pausado' : 'À venda';
    const action = paused || sold ? 'available' : 'paused';
    const label = paused || sold ? 'Colocar no ar' : 'Tirar do ar';
    return '<article class="seller-item"><div class="seller-gallery">' + photoGalleryMarkup(item, 'seller-card-image') +
      '</div><div class="seller-item-info"><h3>' + safe(item.title) +
      '</h3><span class="seller-status ' + (sold ? 'sold' : paused ? 'paused' : 'for-sale') + '">' + status +
      '</span><strong>' + money(item.price) + '</strong></div><div class="seller-actions"><button type="button" data-action="' +
      action + '" data-id="' + safe(item.id) + '">' + label + '</button>' +
      (!sold ? '<button type="button" data-action="sold" data-id="' + safe(item.id) + '">Marcar como esgotado</button>' : '') +
      '<button class="remove-listing" type="button" data-action="remove" data-id="' + safe(item.id) + '">Excluir</button></div></article>';
  }).join('');
}
function switchTab(name) {
  document.querySelectorAll('.tab-button').forEach(b => {
    const selected = b.dataset.tab === name;
    b.setAttribute('aria-selected', String(selected));
    b.tabIndex = selected ? 0 : -1;
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.hidden = p.id !== ('panel-' + (name === 'compras' ? 'compras' : 'vendas'));
  });
}
document.querySelectorAll('.tab-button').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
document.querySelectorAll('[data-open-tab]').forEach(b => b.addEventListener('click', () => {
  switchTab(b.dataset.openTab);
  document.querySelector('#anunciar').scrollIntoView({behavior:'smooth', block:'start'});
}));
document.querySelectorAll('.filter').forEach(b => b.addEventListener('click', () => {
  document.querySelector('.filter.active')?.classList.remove('active');
  b.classList.add('active'); category = b.dataset.category; render();
}));
function stepPhoto(e) {
  const button = e.target.closest('[data-photo-step]');
  if (!button) return;
  const item = listings.find(x => x.id === button.dataset.photoId);
  if (!item || item.photos.length < 2) return;
  const current = photoIndexes[item.id] || 0;
  photoIndexes[item.id] = (current + Number(button.dataset.photoStep) + item.photos.length) % item.photos.length;
  render();
}
document.querySelector('#items-grid').addEventListener('click', stepPhoto);
document.querySelector('#seller-items').addEventListener('click', stepPhoto);
document.querySelector('#seller-items').addEventListener('click', async e => {
  const button = e.target.closest('[data-action]');
  if (!button || busy) return;
  const item = listings.find(x => x.id === button.dataset.id);
  if (!item) return;
  const action = button.dataset.action;
  if (action === 'remove' && !confirm('Excluir permanentemente o anúncio de "' + item.title + '"?')) return;
  const token = readOwnerCodes()[item.id];
  busy = true; button.disabled = true;
  try {
    const {error} = await getClient().rpc('manage_listing', {
      p_id:item.id, p_token:token, p_action:action === 'remove' ? 'remover' : 'status',
      p_status:action === 'sold' ? 'esgotado' : action === 'paused' ? 'pausado' : 'disponível'
    });
    if (error) throw error;
    if (action === 'remove') {
      const codes = readOwnerCodes(); delete codes[item.id]; saveOwnerCodes(codes);
    }
    await refreshListings();
  } catch (error) {
    alert('Não foi possível alterar o anúncio: ' + (error.message || error));
    button.disabled = false;
  } finally { busy = false; }
});
function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('Imagem inválida'));
      image.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(image,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL('image/jpeg',0.68));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
document.querySelector('#photos').addEventListener('change', async e => {
  const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/')).slice(0, PHOTO_LIMIT - photos.length);
  for (const file of files) {
    try { photos.push(await compressPhoto(file)); }
    catch { alert('Uma das fotos não pôde ser carregada. Tente outro arquivo.'); }
  }
  e.target.value = ''; preview();
});
function preview() {
  document.querySelector('#photo-preview').innerHTML = photos.map((src,i) =>
    '<div class="preview-wrap"><img src="' + src + '" alt="Foto ' + (i+1) +
    '"><button type="button" data-remove="' + i + '" aria-label="Remover foto">×</button></div>'
  ).join('');
  const count = document.querySelector('#photo-selection-count');
  if (count) count.textContent = photos.length
    ? photos.length + (photos.length === 1 ? ' foto selecionada' : ' fotos selecionadas') + ' — até 10'
    : 'Nenhuma foto selecionada';
}
document.querySelector('#photo-preview').addEventListener('click', e => {
  const b = e.target.closest('[data-remove]');
  if (!b) return;
  photos.splice(Number(b.dataset.remove),1); preview();
});
async function uploadPhoto(dataUrl) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const path = crypto.randomUUID() + '.jpg';
  const {error} = await getClient().storage.from(BUCKET).upload(path, blob, {
    contentType:'image/jpeg', cacheControl:'3600', upsert:false
  });
  if (error) throw error;
  const {data} = getClient().storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
document.querySelector('#listing-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const form = e.currentTarget, data = new FormData(form);
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2,'0')).join('');
  const submit = form.querySelector('[type=submit]');
  busy = true; submit.disabled = true; submit.textContent = 'Enviando fotos…';
  try {
    const photoUrls = [];
    for (const photo of photos) photoUrls.push(await uploadPhoto(photo));
    submit.textContent = 'Publicando anúncio…';
    const {data: id, error} = await getClient().rpc('create_listing', {
      p_name:String(data.get('title')).trim(),
      p_description:String(data.get('description')).trim(),
      p_price:Number(data.get('price')),
      p_whatsapp:String(data.get('contact')).replace(/\D/g,''),
      p_category:String(data.get('category')),
      p_photos:photoUrls,
      p_token:secret
    });
    if (error) throw error;
    const codes = readOwnerCodes(); codes[id] = secret;
    try { saveOwnerCodes(codes); }
    catch {
      alert('Anúncio publicado. Anote este código para poder gerenciá-lo: ' + secret);
    }
    form.reset(); photos = []; preview(); category = 'Todos';
    document.querySelector('.filter.active')?.classList.remove('active');
    document.querySelector('[data-category="Todos"]').classList.add('active');
    await refreshListings();
    switchTab('vendas');
    document.querySelector('#meus-anuncios').scrollIntoView({behavior:'smooth'});
    alert('Anúncio publicado para todos!');
  } catch (error) {
    alert('Não foi possível publicar: ' + (error.message || error));
  } finally {
    busy = false; submit.disabled = false; submit.innerHTML = 'Publicar anúncio <span>↗</span>';
  }
});
render();
refreshListings();
