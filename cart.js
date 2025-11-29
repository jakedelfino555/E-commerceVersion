// js/cart.js
// Shared cart implementation for index.html + cart.html
const CART_KEY = 'crucial_cart';

function safeParse(v){ try { return JSON.parse(v); } catch(e) { return null; } }
function money(n){ return '₱ ' + Number(n||0).toLocaleString(undefined, { minimumFractionDigits:2, maximumFractionDigits:2 }); }
function clampInt(v,min=0){ const n = parseInt(String(v).replace(/[^\d-]/g,''),10); return Number.isFinite(n) ? Math.max(min,n) : min; }

const Cart = {
  getCart() {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = safeParse(raw);
    return Array.isArray(parsed) ? parsed : [];
  },

  saveCart(cart){
    localStorage.setItem(CART_KEY, JSON.stringify(cart || []));
    dispatchCartUpdated();
  },

  addItem(item){
    if(!item || !item.id) return;
    const cart = this.getCart();
    const i = cart.findIndex(x => x.id === item.id);
    if(i >= 0) cart[i].qty = (cart[i].qty || 1) + 1;
    else cart.push({ id: String(item.id), title: String(item.title||'Product'), price: Number(item.price||0), image: item.image||'', qty: 1 });
    this.saveCart(cart);
    return cart;
  },

  updateQty(id, qty){
    const cart = this.getCart();
    const idx = cart.findIndex(x => x.id === id);
    if(idx === -1) return cart;
    cart[idx].qty = clampInt(qty, 0);
    if(cart[idx].qty <= 0) cart.splice(idx,1);
    this.saveCart(cart);
    return cart;
  },

  removeItem(id){
    const cart = this.getCart().filter(x => x.id !== id);
    this.saveCart(cart);
    return cart;
  },

  clearCart(){
    localStorage.removeItem(CART_KEY);
    dispatchCartUpdated();
  },

  getTotals(){
    const cart = this.getCart();
    let count = 0, subtotal = 0;
    for(const it of cart){ const q = Number(it.qty||0), p = Number(it.price||0); count += q; subtotal += q*p; }
    return { count, subtotal };
  }
};

window.Cart = Cart;

function dispatchCartUpdated(){
  const totals = Cart.getTotals();
  window.dispatchEvent(new CustomEvent('cart:updated', { detail: totals }));
  refreshCartCounter(totals);
}

function refreshCartCounter(totals){
  const els = document.querySelectorAll('[data-cart-counter]');
  const text = (totals && totals.count) ? totals.count : Cart.getTotals().count || 0;
  els.forEach(el => el.textContent = text);
}

// Add-to-cart button handling (delegated)
document.addEventListener('click', (ev) => {
  const btn = ev.target.closest && ev.target.closest('[data-add-to-cart]');
  if(!btn) return;
  ev.preventDefault();
  const id = btn.getAttribute('data-id') || btn.dataset.id;
  const title = btn.getAttribute('data-title') || btn.dataset.title || btn.getAttribute('aria-label') || 'Product';
  const price = Number(btn.getAttribute('data-price') || btn.dataset.price || 0) || 0;
  const image = btn.getAttribute('data-image') || btn.dataset.image || '';
  Cart.addItem({ id, title, price, image });

  const toastEl = document.getElementById('toast');
  if(toastEl){
    toastEl.textContent = `${title} added to cart`;
    toastEl.classList.add('show');
    clearTimeout(toastEl._hideTimer);
    toastEl._hideTimer = setTimeout(()=> toastEl.classList.remove('show'), 1300);
  }
});

// When storage changes in another tab
window.addEventListener('storage', (ev) => { if(ev.key === CART_KEY) dispatchCartUpdated(); });

// When cart updated event happens
window.addEventListener('cart:updated', () => { renderCartTable(); });

// Render cart table on cart.html
function renderCartTable(){
  const tbody = document.getElementById('cart-items');
  const emptyBox = document.getElementById('cart-empty');
  const subtotalEl = document.getElementById('cart-subtotal');
  if(!tbody) return;

  const cart = Cart.getCart();
  if(!cart.length){
    tbody.innerHTML = '';
    if(emptyBox) emptyBox.style.display = '';
    if(subtotalEl) subtotalEl.textContent = money(0);
    refreshCartCounter({ count:0 });
    return;
  }
  if(emptyBox) emptyBox.style.display = 'none';

  tbody.innerHTML = cart.map(item => {
    const subtotal = Number(item.price||0) * Number(item.qty||0);
    return `
      <tr data-id="${item.id}">
        <td style="width:90px;">
          <img src="${item.image || 'https://via.placeholder.com/120x90?text=Product'}" alt="${escapeHtml(item.title)}" style="width:90px;height:70px;object-fit:contain;border-radius:6px;">
        </td>
        <td><strong>${escapeHtml(item.title)}</strong></td>
        <td>${money(item.price)}</td>
        <td style="width:140px;">
          <div class="input-group input-group-sm" style="max-width:140px">
            <button class="btn btn-outline-secondary btn-decr" data-decr="${item.id}" type="button">−</button>
            <input type="text" class="form-control text-center qty-input" data-id="${item.id}" value="${item.qty}" style="max-width:56px">
            <button class="btn btn-outline-secondary btn-incr" data-incr="${item.id}" type="button">+</button>
          </div>
        </td>
        <td class="align-middle">${money(subtotal)}</td>
        <td><button class="btn btn-sm btn-outline-danger btn-remove" data-remove="${item.id}" type="button">Remove</button></td>
      </tr>
    `;
  }).join('');

  // attach handlers
  tbody.querySelectorAll('.btn-decr').forEach(btn => btn.addEventListener('click', ()=>{
    const id = btn.getAttribute('data-decr');
    const current = (Cart.getCart().find(i => i.id === id) || {}).qty || 0;
    Cart.updateQty(id, Math.max(0, current-1));
    renderCartTable();
  }));
  tbody.querySelectorAll('.btn-incr').forEach(btn => btn.addEventListener('click', ()=>{
    const id = btn.getAttribute('data-incr');
    const current = (Cart.getCart().find(i => i.id === id) || {}).qty || 0;
    Cart.updateQty(id, current+1);
    renderCartTable();
  }));
  tbody.querySelectorAll('.btn-remove').forEach(btn => btn.addEventListener('click', ()=>{
    const id = btn.getAttribute('data-remove');
    if(!confirm('Remove this item?')) return;
    Cart.removeItem(id);
    renderCartTable();
  }));
  tbody.querySelectorAll('.qty-input').forEach(inp => {
    inp.addEventListener('input', ()=> inp.value = inp.value.replace(/[^\d]/g,''));
    inp.addEventListener('change', ()=> {
      const id = inp.getAttribute('data-id');
      const v = clampInt(inp.value,0);
      Cart.updateQty(id, v);
      renderCartTable();
    });
  });

  const totals = Cart.getTotals();
  if(subtotalEl) subtotalEl.textContent = money(totals.subtotal);
  refreshCartCounter(totals);
}

function escapeHtml(str){ return String(str||'').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])); }

// Checkout and UI helpers
function attachCheckoutBehavior(){
  const btn = document.getElementById('checkoutBtn');
  if(!btn) return;
  btn.addEventListener('click', (e)=>{
    e.preventDefault();
    const totals = Cart.getTotals();
    if(!totals.count){ alert('Your cart is empty.'); return; }
    btn.disabled = true;
    btn.textContent = 'Processing...';
    setTimeout(()=>{
      showSuccessBanner(`Delivery successful. Order total: ${money(totals.subtotal)}`);
      Cart.clearCart();
      renderCartTable();
      btn.disabled = false;
      btn.textContent = 'Proceed to Checkout';
    }, 700);
  });
}

function showSuccessBanner(text){
  const container = document.querySelector('section.container') || document.body;
  const old = document.getElementById('cart-success-banner'); if(old) old.remove();
  const el = document.createElement('div');
  el.id = 'cart-success-banner';
  el.className = 'alert alert-success mt-3';
  el.role = 'status';
  el.innerHTML = `<strong>Success</strong> — ${escapeHtml(text)} <button type="button" class="btn-close float-end" aria-label="Close"></button>`;
  container.prepend(el);
  el.querySelector('.btn-close').addEventListener('click', ()=> el.remove());
  setTimeout(()=> el.remove(), 4500);
}

// wire clear-cart on cart page if present
function attachClearCart(){
  const btn = document.getElementById('clearCartBtn');
  if(!btn) return;
  btn.addEventListener('click', (e)=>{
    e.preventDefault();
    if(!confirm('Clear your cart?')) return;
    Cart.clearCart();
  });
}

// init on DOM ready
document.addEventListener('DOMContentLoaded', ()=>{
  renderCartTable();
  attachCheckoutBehavior();
  attachClearCart();
  refreshCartCounter();
});
