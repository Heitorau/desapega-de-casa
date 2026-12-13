const API_URL = 'https://script.google.com/macros/s/AKfycbwUSqAKpGL7zQ3-aXWU4QxMQHe7CwG-Xj8HmHOpabHrjjOwvpQPoHJbt8i-5W3MP_m0WA/exec';
const OWNER_KEY = 'desapega-owner-codes-v1';
const PHOTO_LIMIT = 10;
let listings = [];
let photos = [];
let category = 'Todos';
let busy = false;

function readOwnerCodes() {
  try { return JSON.parse(localStorage.getItem(OWNER_KEY) || '{}'); }
  catch { return {}; }
}
function saveOwnerCodes(codes) {
  localStorage.setItem(OWNER_KEY, JSON.stringify(codes));
}
function safe(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function money(n) {
  return Number(n).toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
}
function isAvailable(item) { return item.status ? item.status === 'disponível' : !item.sold && item.active !== false; }
function isPaused(item) { return item.status ? item.status === 'pausado' : item.active === false && !item.sold; }
function isSold(item) { return item.status ? item.status === 'esgotado' : !!item.sold; }
function normalize(item) {
  return {
    id: String(item.id || ''),
    title: String(item.nome ?? item.title ?? ''),
    description: String(item.descricao ?? item.description ?? ''),
    price: Number(item.preco ?? item.price ?? 0),
    contact: String(item.whatsapp ?? item.contact ?? ''),
    photos: Array.isArray(item.fotos) ? item.fotos : (Array.isArray(item.photos) ? item.photos : []),
    category: String(item.categoria ?? item.category ?? 'Outros'),
    status: String(item.status || 'disponível'),
    createdAt: item.criadoEm || item.createdAt || ''
  };
}
async function apiGet() {
  const response = await fetch(API_URL, {cache:'no-store'});
  if (!response.ok) throw new Error('O Apps Script respondeu com erro HTTP ' + response.status);
  const data = await response.json();
  if (!data.ok) throw new Error(data.erro || 'Não foi possível carregar os anúncios.');
  return (data.anuncios || []).map(normalize);
}
async function apiPost(data) {
  const response = await fetch(API_URL, {
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify(data)
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.erro || 'Não foi possível salvar a alteração.');
  return result;
}
async function refreshListings() {
  const empty = document.querySelector('#empty-state');
  empty.hidden = true;
  try {
    listings = await apiGet();
    render();
  } catch (error) {
    empty.hidden = false;
    empty.querySelector('h3').textContent = 'Não foi possível carregar os anúncios.';
    empty.querySelector('p').textContent = error.message + ' Atualize a página ou confira a publicação do Apps Script.';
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
function render() {
  const available = listings.filter(isAvailable);
  const shown = available.filter(x => category === 'Todos' || x.category === category);
  document.querySelector('#item-count').textContent = available.length + ' ' + (available.length === 1 ? 'item' : 'itens');
  document.querySelector('#empty-state').hidden = shown.length > 0;
  document.querySelector('#items-grid').innerHTML = shown.map(x => {
    const photo = x.photos[0];
    const image = photo ? '<img src="' + safe(photo) + '" alt="' + safe(x.title) + '">' : '<div class="card-placeholder">⌂</div>';
    return '<article class="card"><div class="card-image">' + image + '<span class="category-pill">' + safe(x.category) + '</span>' +
      (x.photos.length > 1 ? '<span class="category-pill" style="left:auto;right:12px">' + x.photos.length + ' fotos</span>' : '') +
      '</div><div class="card-body"><h3 class="card-title">' + safe(x.title) + '</h3><p class="card-description">' + safe(x.description) +
      '</p><div class="card-bottom"><span class="price">' + money(x.price) + '</span><a class="contact" target="_blank" rel="noopener" href="' +
      contactLink(x.contact, x) + '">Tenho interesse ↗</a></div></div></article>';
  }).join('');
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
    const action = sold ? 'available' : paused ? 'available' : 'paused';
    const label = sold ? 'Reativar anúncio' : paused ? 'Colocar no ar' : 'Tirar do ar';
    return '<article class="seller-item"><div class="seller-item-info"><h3>' + safe(item.title) + '</h3><span class="seller-status ' +
      (sold ? 'sold' : paused ? 'paused' : 'for-sale') + '">' + status + '</span><strong>' + money(item.price) +
      '</strong></div><div class="seller-actions"><button type="button" data-action="' + action + '" data-id="' + safe(item.id) + '">' + label +
      '</button>' + (!sold ? '<button type="button" data-action="sold" data-id="' + safe(item.id) + '">Marcar como esgotado</button>' : '') +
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
  b.classList.add('active');
  category = b.dataset.category;
  render();
}));
document.querySelector('#seller-items').addEventListener('click', async e => {
  const button = e.target.closest('[data-action]');
  if (!button || busy) return;
  const item = listings.find(x => x.id === button.dataset.id);
  if (!item) return;
  const action = button.dataset.action;
  if (action === 'remove' && !confirm('Excluir permanentemente o anúncio de "' + item.title + '"?')) return;
  const codes = readOwnerCodes();
  busy = true; button.disabled = true;
  try {
    if (action === 'remove') {
      await apiPost({acao:'remover', id:item.id, segredo:codes[item.id]});
      delete codes[item.id]; saveOwnerCodes(codes);
    } else {
      const status = action === 'sold' ? 'esgotado' : action === 'paused' ? 'pausado' : 'disponível';
      await apiPost({acao:'alterarStatus', id:item.id, status, segredo:codes[item.id]});
    }
    await refreshListings();
  } catch (error) {
    alert(error.message);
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
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(image,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL('image/jpeg',0.72));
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
    '<div class="preview-wrap"><img src="' + src + '" alt="Foto ' + (i+1) + '"><button type="button" data-remove="' + i + '" aria-label="Remover foto">×</button></div>'
  ).join('');
}
document.querySelector('#photo-preview').addEventListener('click', e => {
  const b = e.target.closest('[data-remove]');
  if (!b) return;
  photos.splice(Number(b.dataset.remove),1); preview();
});
document.querySelector('#listing-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  if (photos.length > PHOTO_LIMIT) return alert('O limite é 10 fotos.');
  const form = e.currentTarget, data = new FormData(form);
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2,'0')).join('');
  const submit = form.querySelector('[type=submit]');
  busy = true; submit.disabled = true; submit.textContent = 'Publicando…';
  try {
    const result = await apiPost({
      acao:'publicar',
      nome:String(data.get('title')).trim(),
      descricao:String(data.get('description')).trim(),
      preco:Number(data.get('price')),
      whatsapp:String(data.get('contact')).replace(/\D/g,''),
      fotos:photos,
      categoria:String(data.get('category')),
      segredo:secret
    });
    const codes = readOwnerCodes(); codes[result.id] = secret; saveOwnerCodes(codes);
    form.reset(); photos = []; preview(); category = 'Todos';
    document.querySelector('.filter.active')?.classList.remove('active');
    document.querySelector('[data-category="Todos"]').classList.add('active');
    await refreshListings();
    switchTab('vendas');
    document.querySelector('#meus-anuncios').scrollIntoView({behavior:'smooth'});
    alert('Anúncio publicado! Guarde um backup do navegador: o código de gerenciamento fica salvo apenas neste aparelho.');
  } catch (error) {
    alert('Não foi possível publicar: ' + error.message);
  } finally {
    busy = false; submit.disabled = false; submit.innerHTML = 'Publicar anúncio <span>↗</span>';
  }
});
render();
refreshListings();
