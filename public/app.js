import { createGlassViewer } from './viewer.js';

const $=selector=>document.querySelector(selector);
const icon=name=>`<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={categories:[],products:[],services:[],types:[],category:'',type:'',search:'',expanded:false,request:0};
const productDialog=$('#product-dialog'), inquiryDialog=$('#inquiry-dialog');
const originalInquiry=$('#inquiry-content').innerHTML;
const viewer=createGlassViewer($('#product-viewer'));
async function get(url) {
  const response=await fetch(url);
  if(!response.ok)throw new Error('Could not load the catalog. Please try again.');
  return response.json();
}
function renderCategories() {
  $('#category-grid').innerHTML=state.categories.map((c,i)=>`
    <a class="category-card" href="#catalog" data-category="${escape(c.id)}">
      <div class="category-image"><img src="/assets/${escape(c.image)}" alt="" loading="lazy"><span class="category-number">0${i+1}</span></div>
      <div class="category-info"><div><h3>${escape(c.name)}</h3><p>${state.products.filter(p=>p.category===c.id).length} products</p></div><span class="round-arrow">${icon('arrow-right')}</span></div>
    </a>`).join('');
}
function renderFilters() {
  const filters=[{id:'',name:'All products'},...state.categories];
  $('#category-filters').innerHTML=filters.map(c=>`<button type="button" class="filter-chip${state.category===c.id?' selected':''}" data-filter="${escape(c.id)}" aria-pressed="${state.category===c.id}">${escape(c.name)}</button>`).join('');
}
function renderServices() {
  $('#service-grid').innerHTML=state.services.map(s=>`<article class="service-card">
    <div class="service-icon">${icon(s.icon)}</div><h3>${escape(s.name)}</h3><p>${escape(s.description)}</p>
    <button class="plain-action" type="button" data-service="${escape(s.id)}">Discuss this service ${icon('arrow-right')}</button>
  </article>`).join('');
}
function renderProducts(products) {
  const filtering=Boolean(state.category||state.type||state.search);
  const featured=['clear-float','solar-control','fluted','bronze-mirror'];
  const ordered=filtering?products:[...products].sort((a,b)=>{
    const rank=id=>featured.includes(id)?featured.indexOf(id):featured.length;
    return rank(a.id)-rank(b.id);
  });
  const visible=(!state.expanded&&!filtering)?ordered.slice(0,4):ordered;
  $('#result-count').textContent=`${products.length} ${products.length===1?'product':'products'}${filtering?' found':''}`;
  $('#product-grid').innerHTML=visible.length?visible.map(p=>{
    const cat=state.categories.find(c=>c.id===p.category);
    return `<article class="product-card"><button class="product-card-button" type="button" data-product="${escape(p.id)}" aria-label="View ${escape(p.name)} in 3D">
      <div class="product-image"><img src="/assets/${escape(p.image)}" alt="" loading="lazy"><span class="view-badge">${icon('cube')} 3D view</span></div>
      <div class="product-card-info"><p class="product-category">${escape(cat?.name||'Glass')}</p><h3>${escape(p.name)}</h3><span class="details-link">View details ${icon('arrow-right')}</span></div>
    </button></article>`;
  }).join(''):`<p class="empty-state">No products match these filters. Try another search or category.</p>`;
  const more=$('#show-more');
  more.hidden=filtering||products.length<=4;
  more.innerHTML=state.expanded?`Show fewer products ${icon('arrow-right')}`:`Show all products ${icon('arrow-right')}`;
}
async function refreshProducts() {
  const id=++state.request, params=new URLSearchParams();
  if(state.category)params.set('category',state.category);
  if(state.type)params.set('type',state.type);
  if(state.search)params.set('q',state.search);
  try {
    const result=await get('/api/catalog'+(params.size?'?'+params:''));
    if(id===state.request)renderProducts(result.products);
  } catch(error) {
    if(id===state.request)$('#product-grid').innerHTML=`<p class="empty-state">${escape(error.message)}</p>`;
  }
}
function selectCategory(id) {
  state.category=id;state.type='';state.search='';state.expanded=false;
  $('#type-filter').value='';$('#search').value='';renderFilters();refreshProducts();
}
async function openProduct(id) {
  let p;
  try {p=await get('/api/products/'+encodeURIComponent(id));}catch {return;}
  const category=state.categories.find(c=>c.id===p.category);
  $('#product-info').innerHTML=`<p class="eyebrow section-kicker"><span></span> ${escape(category?.name||'GLASS')}</p>
    <h2 id="product-dialog-title">${escape(p.name)}</h2><p>${escape(p.description)}</p>
    <dl class="spec-list"><div><dt>Type</dt><dd>${escape(p.type)}</dd></div><div><dt>Thickness</dt><dd>${escape(p.thickness)}</dd></div><div><dt>Finish</dt><dd>${escape(p.finish)}</dd></div></dl>
    <p class="product-category">Applications</p><div class="application-list">${p.applications.map(a=>`<span>${escape(a)}</span>`).join('')}</div>
    <button type="button" class="button button-dark" data-product-inquiry="${escape(p.id)}">${icon('whatsapp')} Enquire about this</button>`;
  viewer.setProduct(p.appearance);
  if(!productDialog.open)productDialog.showModal();
  requestAnimationFrame(()=>viewer.draw());
}
function openInquiry(product='',service='') {
  if(productDialog.open)productDialog.close();
  $('#inquiry-content').innerHTML=originalInquiry;
  const productSelect=$('#inquiry-product'), serviceSelect=$('#inquiry-service');
  for(const p of state.products)productSelect.add(new Option(p.name,p.id));
  for(const s of state.services)serviceSelect.add(new Option(s.name,s.id));
  productSelect.value=product;serviceSelect.value=service;
  if(!inquiryDialog.open)inquiryDialog.showModal();
}
async function submitInquiry(form) {
  const data=Object.fromEntries(new FormData(form)), submit=form.querySelector('[type=submit]'), error=$('#form-error');
  error.hidden=true;submit.disabled=true;submit.textContent='Preparing enquiry…';
  try {
    const response=await fetch('/api/inquiries',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Please try again.');
    $('#inquiry-content').innerHTML=`<div class="success-panel"><p class="eyebrow section-kicker"><span></span> ENQUIRY READY</p>
      <h2 id="inquiry-title">Your message is ready.</h2><p class="dialog-intro">Reference ${escape(result.reference)}. ${result.configured?'Open WhatsApp to review and send your message.':'Open WhatsApp and choose the Deora Glass contact to send your message.'}</p>
      <a class="button button-dark" id="whatsapp-link" target="_blank" rel="noopener noreferrer">${icon('whatsapp')} Open WhatsApp</a>
      <button type="button" class="button button-outline" data-close>Done</button></div>`;
    $('#whatsapp-link').href=result.whatsappUrl;
  } catch(e) {
    error.textContent=e.message||'Could not save your enquiry. Please try again.';error.hidden=false;
    submit.disabled=false;submit.innerHTML=`${icon('whatsapp')} Continue to WhatsApp`;
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button,a');if(!button)return;
  if(button.hasAttribute('data-close')){button.closest('dialog').close();return;}
  if(button.hasAttribute('data-category')){selectCategory(button.dataset.category);return;}
  if(button.hasAttribute('data-filter')){selectCategory(button.dataset.filter);return;}
  if(button.hasAttribute('data-product')){openProduct(button.dataset.product);return;}
  if(button.hasAttribute('data-product-inquiry')){openInquiry(button.dataset.productInquiry);return;}
  if(button.hasAttribute('data-service')){openInquiry('',button.dataset.service);return;}
  if(button.hasAttribute('data-inquire')){openInquiry();return;}
});
for(const dialog of [productDialog,inquiryDialog]) {
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
}
inquiryDialog.addEventListener('submit',e=>{if(e.target.id==='inquiry-form'){e.preventDefault();submitInquiry(e.target);}});
$('#hero-3d').addEventListener('click',()=>{if(state.products.length)openProduct(state.products[0].id);});
$('#zoom-in').addEventListener('click',viewer.zoomIn);
$('#zoom-out').addEventListener('click',viewer.zoomOut);
$('#reset-view').addEventListener('click',viewer.reset);
$('#type-filter').addEventListener('change',e=>{state.type=e.target.value;state.expanded=false;refreshProducts();});
let searchTimer;
$('#search').addEventListener('input',e=>{
  state.search=e.target.value.trim();state.expanded=false;clearTimeout(searchTimer);searchTimer=setTimeout(refreshProducts,140);
});
$('#show-more').addEventListener('click',()=>{state.expanded=!state.expanded;refreshProducts();});
$('#all-catalog').addEventListener('click',()=>{state.expanded=true;state.category='';state.type='';state.search='';$('#search').value='';$('#type-filter').value='';renderFilters();refreshProducts();});

const menu=$('.menu-toggle'), nav=$('#main-nav');
function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open navigation');}
menu.addEventListener('click',()=>{
  const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Close navigation':'Open navigation');
});
nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});
window.addEventListener('resize',()=>{if(window.innerWidth>800)closeMenu();});
function updateNav() {
  let current='home';
  for(const id of ['catalog','services','about'])if($('#'+id).getBoundingClientRect().top<=120)current=id;
  for(const link of nav.querySelectorAll('a')) {
    const active=link.getAttribute('href')==='#'+current;
    link.classList.toggle('active',active);
    if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll',updateNav,{passive:true});
$('#year').textContent=new Date().getFullYear();
try {
  const [catalog,services,config]=await Promise.all([get('/api/catalog'),get('/api/services'),get('/api/config')]);
  Object.assign(state,{categories:catalog.categories,products:catalog.products,types:catalog.types,services});
  $('#business-location').textContent=config.location;
  for(const type of state.types)$('#type-filter').add(new Option(type,type));
  renderCategories();renderFilters();renderServices();renderProducts(state.products);updateNav();
} catch(error) {
  $('#category-grid').innerHTML=`<p class="empty-state">${escape(error.message)}</p>`;
  $('#product-grid').innerHTML=`<p class="empty-state">${escape(error.message)}</p>`;
}
