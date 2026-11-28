const STATUS_FLOW = ["Preparing", "Out for Delivery", "Delivered"];

const ordersListEl = document.getElementById("ordersList");
const lookupInputEl = document.getElementById("lookupInput");
const refreshBtnEl = document.getElementById("refreshOrdersBtn");
const dbStatusEl = document.getElementById("dbStatus");

let cachedOrders = [];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatMoney(amount) {
  return `$${Number(amount).toFixed(2)}`;
}

function getNextStatus(currentStatus) {
  const idx = STATUS_FLOW.indexOf(currentStatus);
  if (idx === -1 || idx >= STATUS_FLOW.length - 1) return null;
  return STATUS_FLOW[idx + 1];
}

function renderOrders() {
  const filter = lookupInputEl.value.trim().toLowerCase();
  const visible = filter
    ? cachedOrders.filter(
        (order) =>
          order.id.toLowerCase().includes(filter) ||
          order.customer.name.toLowerCase().includes(filter)
      )
    : cachedOrders;

  if (visible.length === 0) {
    ordersListEl.innerHTML = `
      <div class="order-card empty-state">
        <h3>No orders found</h3>
        <p>${filter ? "Try clearing the filter or check your Order ID." : "Place an order from the menu to see it here."}</p>
      </div>`;
    return;
  }

  ordersListEl.innerHTML = visible
    .map((order) => {
      const stepIndex = STATUS_FLOW.indexOf(order.status);
      const nextStatus = getNextStatus(order.status);
      const isDelivered = order.status === "Delivered";

      return `
      <article class="order-card">
        <div class="order-card-top">
          <div>
            <strong>${escapeHtml(order.id)}</strong>
            <div style="color: var(--text-muted); font-size: 0.85rem;">
              Placed ${new Date(order.createdAt).toLocaleString()}
            </div>
          </div>
          <span class="status-pill ${isDelivered ? "delivered" : ""}">${escapeHtml(order.status)}</span>
        </div>

        <div class="progress-steps" aria-label="Order progress">
          ${STATUS_FLOW.map(
            (step, idx) => `
            <div class="step-bar ${idx <= stepIndex ? "active" : ""}">
              ${escapeHtml(step)}
            </div>`
          ).join("")}
        </div>

        <div class="order-details-grid">
          <div>
            <strong>Delivery To</strong>
            <div>${escapeHtml(order.customer.name)} (${escapeHtml(order.customer.phone)})</div>
            <div style="color: var(--text-muted);">${escapeHtml(order.customer.address)}</div>
            ${
              order.customer.notes
                ? `<div style="color: var(--text-muted);">Note: ${escapeHtml(order.customer.notes)}</div>`
                : ""
            }
          </div>

          <div>
            <strong>Items (${escapeHtml(order.customer.paymentMethod)})</strong>
            <ul class="order-items-list">
              ${order.items
                .map(
                  (item) =>
                    `<li>${item.quantity}x ${escapeHtml(item.name)} — ${formatMoney(item.lineTotal)}</li>`
                )
                .join("")}
            </ul>
            <div style="margin-top: 8px; font-weight: 800;">Total: ${formatMoney(order.total)}</div>
          </div>
        </div>

        ${
          nextStatus
            ? `<div class="order-actions">
                 <button type="button" class="secondary-btn" data-advance-id="${escapeHtml(order.id)}" data-next-status="${escapeHtml(nextStatus)}">
                   Mark as "${escapeHtml(nextStatus)}"
                 </button>
               </div>`
            : ""
        }
      </article>`;
    })
    .join("");
}

async function loadDbHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (res.ok && data.database) {
      dbStatusEl.textContent = `DB Connected (${data.database.engine.toUpperCase()} • ${data.database.orderCount} orders)`;
      return;
    }
  } catch {
    // handled below
  }
  dbStatusEl.textContent = "DB Offline";
  dbStatusEl.classList.remove("delivered");
}

async function loadOrders() {
  try {
    const res = await fetch("/api/orders");
    if (!res.ok) throw new Error("Failed to fetch orders");
    const data = await res.json();
    cachedOrders = data.orders || [];
    renderOrders();
    loadDbHealth();
  } catch {
    ordersListEl.innerHTML = `
      <div class="order-card empty-state">
        <h3>Unable to load orders</h3>
        <p>Make sure the backend server is running.</p>
      </div>`;
    loadDbHealth();
  }
}

async function advanceOrderStatus(orderId, nextStatus) {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: nextStatus })
  });
  if (res.ok) {
    await loadOrders();
  }
}

ordersListEl.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-advance-id]");
  if (!btn) return;
  btn.disabled = true;
  advanceOrderStatus(btn.dataset.advanceId, btn.dataset.nextStatus);
});

lookupInputEl.addEventListener("input", renderOrders);
refreshBtnEl.addEventListener("click", loadOrders);

const params = new URLSearchParams(window.location.search);
if (params.get("id")) {
  lookupInputEl.value = params.get("id");
}

loadOrders();
