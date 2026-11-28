const CART_STORAGE_KEY = "quickbite_cart_v1";
const FREE_DELIVERY_THRESHOLD = 25;
const STANDARD_DELIVERY_FEE = 3.99;

const state = {
  menu: [],
  activeCategory: "All",
  searchQuery: "",
  cart: loadCart()
};

const els = {
  menuGrid: document.getElementById("menuGrid"),
  categoryFilters: document.getElementById("categoryFilters"),
  resultsCount: document.getElementById("resultsCount"),
  searchInput: document.getElementById("searchInput"),
  cartCount: document.getElementById("cartCount"),
  openCartBtn: document.getElementById("openCartBtn"),
  closeCartBtn: document.getElementById("closeCartBtn"),
  cartDrawer: document.getElementById("cartDrawer"),
  drawerBackdrop: document.getElementById("drawerBackdrop"),
  drawerTitle: document.getElementById("drawerTitle"),
  cartView: document.getElementById("cartView"),
  confirmationView: document.getElementById("confirmationView"),
  cartItems: document.getElementById("cartItems"),
  cartSummary: document.getElementById("cartSummary"),
  subtotalAmount: document.getElementById("subtotalAmount"),
  deliveryAmount: document.getElementById("deliveryAmount"),
  freeDeliveryHint: document.getElementById("freeDeliveryHint"),
  totalAmount: document.getElementById("totalAmount"),
  checkoutForm: document.getElementById("checkoutForm"),
  checkoutError: document.getElementById("checkoutError"),
  placeOrderBtn: document.getElementById("placeOrderBtn"),
  confirmedOrderId: document.getElementById("confirmedOrderId"),
  confirmedTotal: document.getElementById("confirmedTotal"),
  trackOrderLink: document.getElementById("trackOrderLink"),
  orderMoreBtn: document.getElementById("orderMoreBtn"),
  toast: document.getElementById("toast")
};

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state.cart));
}

function formatMoney(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2200);
}

function categoryIllustration(category, accent) {
  const color = accent || "#e85d04";
  switch (category) {
    case "Burgers":
      return `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <path d="M18 42c0-15 13-24 30-24s30 9 30 24H18z" fill="#f4a261"/>
        <rect x="14" y="45" width="68" height="8" rx="4" fill="#2a9d8f"/>
        <rect x="16" y="54" width="64" height="11" rx="5" fill="${color}"/>
        <path d="M18 68h60v4c0 6-6 10-12 10H30c-6 0-12-4-12-10v-4z" fill="#e9c46a"/>
      </svg>`;
    case "Pizza":
      return `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <polygon points="48,14 82,76 14,76" fill="#f4a261" stroke="#e76f51" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="48" cy="44" r="6" fill="${color}"/>
        <circle cx="37" cy="62" r="5" fill="${color}"/>
        <circle cx="59" cy="63" r="5" fill="${color}"/>
      </svg>`;
    case "Bowls":
      return `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="38" cy="40" r="12" fill="#e9c46a"/>
        <circle cx="58" cy="40" r="12" fill="${color}"/>
        <path d="M16 46h64c0 19-13 32-32 32S16 65 16 46z" fill="#264653"/>
      </svg>`;
    case "Drinks":
      return `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <path d="M56 14l10 4-6 18" stroke="#264653" stroke-width="4" fill="none" stroke-linecap="round"/>
        <polygon points="30,30 66,30 60,80 36,80" fill="${color}" opacity="0.88"/>
        <rect x="27" y="26" width="42" height="7" rx="3.5" fill="#fff"/>
      </svg>`;
    default:
      return `<svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <rect x="22" y="34" width="52" height="36" rx="10" fill="${color}"/>
        <path d="M22 44c8 6 18 6 26 0s18-6 26 0v-6c0-5-4-9-9-9H31c-5 0-9 4-9 9v6z" fill="#e9c46a"/>
      </svg>`;
  }
}

function getFilteredMenu() {
  return state.menu.filter((item) => {
    const matchesCategory =
      state.activeCategory === "All" || item.category === state.activeCategory;
    const q = state.searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });
}

function renderCategories() {
  const categories = ["All", ...new Set(state.menu.map((item) => item.category))];
  els.categoryFilters.innerHTML = categories
    .map(
      (cat) => `
      <button
        type="button"
        class="pill ${state.activeCategory === cat ? "active" : ""}"
        data-category="${escapeHtml(cat)}"
      >${escapeHtml(cat)}</button>`
    )
    .join("");
}

function renderMenu() {
  const items = getFilteredMenu();
  els.resultsCount.textContent = `${items.length} dish${items.length === 1 ? "" : "es"} available`;

  if (items.length === 0) {
    els.menuGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>No dishes match your filter</h3>
        <p>Try clearing your search or choosing another category.</p>
      </div>`;
    return;
  }

  els.menuGrid.innerHTML = items
    .map((item) => {
      const qty = state.cart[item.id] || 0;
      return `
      <article class="menu-card">
        <div class="card-art" style="background: ${item.accent}15;">
          <span class="card-tag">${escapeHtml(item.tag)}</span>
          ${categoryIllustration(item.category, item.accent)}
        </div>
        <div class="card-body">
          <div class="card-meta">
            <span>${escapeHtml(item.category)}</span>
            <span>★ ${item.rating} • ${escapeHtml(item.prepTime)}</span>
          </div>
          <h3 class="card-title">${escapeHtml(item.name)}</h3>
          <p class="card-desc">${escapeHtml(item.description)}</p>
          <div class="card-footer">
            <span class="price">${formatMoney(item.price)}</span>
            ${
              qty > 0
                ? `<div class="qty-stepper" data-id="${escapeHtml(item.id)}">
                     <button type="button" data-action="dec" aria-label="Decrease quantity">-</button>
                     <span>${qty}</span>
                     <button type="button" data-action="inc" aria-label="Increase quantity">+</button>
                   </div>`
                : `<button type="button" class="primary-btn" data-add-id="${escapeHtml(item.id)}">+ Add</button>`
            }
          </div>
        </div>
      </article>`;
    })
    .join("");
}

function getCartEntries() {
  const menuById = new Map(state.menu.map((item) => [item.id, item]));
  return Object.entries(state.cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, quantity]) => {
      const item = menuById.get(id);
      return item ? { ...item, quantity } : null;
    })
    .filter(Boolean);
}

function renderCart() {
  const entries = getCartEntries();
  const totalItems = entries.reduce((sum, item) => sum + item.quantity, 0);
  els.cartCount.textContent = String(totalItems);

  if (entries.length === 0) {
    els.cartItems.innerHTML = `
      <div class="empty-state">
        <h3>Your cart is empty</h3>
        <p>Add dishes from the menu to start your order.</p>
      </div>`;
    els.cartSummary.classList.add("hidden");
    return;
  }

  els.cartItems.innerHTML = entries
    .map(
      (item) => `
      <div class="cart-item">
        <div class="cart-item-info">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${formatMoney(item.price)} each</span>
        </div>
        <div class="qty-stepper" data-id="${escapeHtml(item.id)}">
          <button type="button" data-action="dec" aria-label="Decrease quantity">-</button>
          <span>${item.quantity}</span>
          <button type="button" data-action="inc" aria-label="Increase quantity">+</button>
        </div>
      </div>`
    )
    .join("");

  const subtotal = entries.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  els.subtotalAmount.textContent = formatMoney(subtotal);
  els.deliveryAmount.textContent = deliveryFee === 0 ? "FREE" : formatMoney(deliveryFee);
  els.totalAmount.textContent = formatMoney(total);

  if (deliveryFee === 0) {
    els.freeDeliveryHint.textContent = "You unlocked free delivery!";
  } else {
    const remaining = FREE_DELIVERY_THRESHOLD - subtotal;
    els.freeDeliveryHint.textContent = `Add ${formatMoney(remaining)} more for free delivery.`;
  }

  els.cartSummary.classList.remove("hidden");
}

function updateQuantity(itemId, delta) {
  const next = (state.cart[itemId] || 0) + delta;
  if (next <= 0) {
    delete state.cart[itemId];
  } else {
    state.cart[itemId] = next;
  }
  saveCart();
  renderMenu();
  renderCart();
}

function openDrawer() {
  els.drawerTitle.textContent = "Your Order";
  els.cartView.classList.remove("hidden");
  els.confirmationView.classList.add("hidden");
  els.drawerBackdrop.classList.remove("hidden");
  els.cartDrawer.classList.add("open");
  els.cartDrawer.setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  els.drawerBackdrop.classList.add("hidden");
  els.cartDrawer.classList.remove("open");
  els.cartDrawer.setAttribute("aria-hidden", "true");
}

async function handleCheckout(event) {
  event.preventDefault();
  els.checkoutError.classList.add("hidden");

  const entries = getCartEntries();
  if (entries.length === 0) return;

  const payload = {
    customer: {
      name: document.getElementById("customerName").value,
      phone: document.getElementById("customerPhone").value,
      address: document.getElementById("customerAddress").value,
      paymentMethod: document.getElementById("paymentMethod").value,
      notes: document.getElementById("orderNotes").value
    },
    items: entries.map((item) => ({ id: item.id, quantity: item.quantity }))
  };

  els.placeOrderBtn.disabled = true;
  els.placeOrderBtn.textContent = "Placing order...";

  try {
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Could not place order");
    }

    state.cart = {};
    saveCart();
    renderMenu();
    renderCart();
    els.checkoutForm.reset();

    els.drawerTitle.textContent = "Order Placed";
    els.cartView.classList.add("hidden");
    els.confirmationView.classList.remove("hidden");
    els.confirmedOrderId.textContent = data.order.id;
    els.confirmedTotal.textContent = `Total charged (${data.order.customer.paymentMethod}): ${formatMoney(data.order.total)}`;
    els.trackOrderLink.href = `/orders.html?id=${encodeURIComponent(data.order.id)}`;
  } catch (err) {
    els.checkoutError.textContent = err.message;
    els.checkoutError.classList.remove("hidden");
  } finally {
    els.placeOrderBtn.disabled = false;
    els.placeOrderBtn.textContent = "Place Order";
  }
}

async function init() {
  try {
    const res = await fetch("/api/menu");
    if (!res.ok) throw new Error("Failed to load menu");
    const data = await res.json();
    state.menu = data.items || [];
    renderCategories();
    renderMenu();
    renderCart();
  } catch {
    els.menuGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>Unable to reach server</h3>
        <p>Make sure the QuickBite backend server is running and refresh the page.</p>
      </div>`;
  }
}

els.categoryFilters.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-category]");
  if (!btn) return;
  state.activeCategory = btn.dataset.category;
  renderCategories();
  renderMenu();
});

els.searchInput.addEventListener("input", (event) => {
  state.searchQuery = event.target.value;
  renderMenu();
});

els.menuGrid.addEventListener("click", (event) => {
  const addBtn = event.target.closest("[data-add-id]");
  if (addBtn) {
    const id = addBtn.dataset.addId;
    updateQuantity(id, 1);
    const dish = state.menu.find((m) => m.id === id);
    if (dish) showToast(`Added ${dish.name}`);
    return;
  }

  const stepperBtn = event.target.closest("[data-action]");
  if (stepperBtn) {
    const id = stepperBtn.closest("[data-id]").dataset.id;
    updateQuantity(id, stepperBtn.dataset.action === "inc" ? 1 : -1);
  }
});

els.cartItems.addEventListener("click", (event) => {
  const stepperBtn = event.target.closest("[data-action]");
  if (!stepperBtn) return;
  const id = stepperBtn.closest("[data-id]").dataset.id;
  updateQuantity(id, stepperBtn.dataset.action === "inc" ? 1 : -1);
});

els.openCartBtn.addEventListener("click", openDrawer);
els.closeCartBtn.addEventListener("click", closeDrawer);
els.drawerBackdrop.addEventListener("click", closeDrawer);
els.orderMoreBtn.addEventListener("click", closeDrawer);
els.checkoutForm.addEventListener("submit", handleCheckout);

init();
