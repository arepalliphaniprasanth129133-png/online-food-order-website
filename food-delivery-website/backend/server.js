const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { initDatabase } = require("./db");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";

const ROOT_DIR = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

const FREE_DELIVERY_THRESHOLD = 25;
const STANDARD_DELIVERY_FEE = 3.99;
const VALID_STATUSES = ["Preparing", "Out for Delivery", "Delivered", "Cancelled"];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}

function parseJsonBody(req, maxBytes = 1024 * 64) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error("Request body too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }));
      }
    });

    req.on("error", (err) => reject(err));
  });
}

function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}

function buildOrderFromPayload(payload, menuItems) {
  const customer = payload?.customer || {};
  const name = typeof customer.name === "string" ? customer.name.trim() : "";
  const phone = typeof customer.phone === "string" ? customer.phone.trim() : "";
  const address = typeof customer.address === "string" ? customer.address.trim() : "";
  const notes = typeof customer.notes === "string" ? customer.notes.trim().slice(0, 300) : "";
  const paymentMethod = customer.paymentMethod === "Card" ? "Card" : "Cash on Delivery";

  if (name.length < 2) {
    return { error: "Please enter a valid customer name (at least 2 characters)." };
  }
  if (phone.length < 7) {
    return { error: "Please enter a valid phone number." };
  }
  if (address.length < 5) {
    return { error: "Please enter a complete delivery address." };
  }
  if (!Array.isArray(payload?.items) || payload.items.length === 0) {
    return { error: "Your cart is empty. Add at least one item before ordering." };
  }

  const menuById = new Map(menuItems.map((item) => [item.id, item]));
  const normalizedItems = [];

  for (const entry of payload.items) {
    const menuItem = menuById.get(entry?.id);
    const quantity = Number(entry?.quantity);
    if (!menuItem || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return { error: `Invalid menu item or quantity for "${entry?.id || "unknown"}".` };
    }
    normalizedItems.push({
      id: menuItem.id,
      name: menuItem.name,
      unitPrice: menuItem.price,
      quantity,
      lineTotal: roundCurrency(menuItem.price * quantity)
    });
  }

  const subtotal = roundCurrency(
    normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
  const total = roundCurrency(subtotal + deliveryFee);

  const idSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const order = {
    id: `QB-${Date.now().toString().slice(-5)}-${idSuffix}`,
    status: "Preparing",
    createdAt: new Date().toISOString(),
    estimatedDelivery: "25-35 mins",
    customer: { name, phone, address, notes, paymentMethod },
    items: normalizedItems,
    subtotal,
    deliveryFee,
    total
  };

  return { order };
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === "/" ? "/index.html" : reqPath === "/orders" ? "/orders.html" : reqPath;
  const resolvedPath = path.resolve(FRONTEND_DIR, `.${cleanPath}`);

  if (!resolvedPath.startsWith(FRONTEND_DIR + path.sep) && resolvedPath !== FRONTEND_DIR) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  fs.readFile(resolvedPath, (err, content) => {
    if (err) {
      if (err.code === "ENOENT") {
        sendJson(res, 404, { error: "File not found" });
      } else {
        sendJson(res, 500, { error: "Failed to read static file" });
      }
      return;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Content-Length": content.length
    });
    res.end(content);
  });
}

async function handleApiRequest(req, res, url, db) {
  const pathname = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
    return;
  }

  if (req.method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, {
      status: "ok",
      database: db.getStats(),
      timestamp: new Date().toISOString()
    });
    return;
  }

  if (req.method === "GET" && pathname === "/api/menu") {
    const category = url.searchParams.get("category") || undefined;
    const q = (url.searchParams.get("q") || "").trim() || undefined;
    const items = db.getMenu({ category, q });
    sendJson(res, 200, { items });
    return;
  }

  if (req.method === "GET" && pathname === "/api/orders") {
    const orders = db.listOrders();
    sendJson(res, 200, { orders });
    return;
  }

  if (req.method === "GET" && pathname.startsWith("/api/orders/")) {
    const orderId = decodeURIComponent(pathname.slice("/api/orders/".length));
    const order = db.getOrderById(orderId);
    if (!order) {
      sendJson(res, 404, { error: "Order not found" });
      return;
    }
    sendJson(res, 200, { order });
    return;
  }

  if (req.method === "POST" && pathname === "/api/orders") {
    const payload = await parseJsonBody(req);
    const menuItems = db.getAllMenuItems();
    const { order, error } = buildOrderFromPayload(payload, menuItems);
    if (error) {
      sendJson(res, 400, { error });
      return;
    }

    const savedOrder = db.createOrder(order);
    sendJson(res, 201, { order: savedOrder });
    return;
  }

  if (req.method === "PATCH" && pathname.startsWith("/api/orders/") && pathname.endsWith("/status")) {
    const orderId = decodeURIComponent(
      pathname.slice("/api/orders/".length, -"/status".length)
    );
    const payload = await parseJsonBody(req);
    if (!VALID_STATUSES.includes(payload?.status)) {
      sendJson(res, 400, { error: `Status must be one of: ${VALID_STATUSES.join(", ")}` });
      return;
    }

    const updatedOrder = db.updateOrderStatus(orderId, payload.status);
    if (!updatedOrder) {
      sendJson(res, 404, { error: "Order not found" });
      return;
    }

    sendJson(res, 200, { order: updatedOrder });
    return;
  }

  sendJson(res, 404, { error: "API route not found" });
}

function createServer({ dbPath } = {}) {
  const db = initDatabase(dbPath);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (url.pathname.startsWith("/api/")) {
        await handleApiRequest(req, res, url, db);
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      serveStaticFile(url.pathname, res);
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || "Internal server error" });
    }
  });

  server.db = db;
  server.on("close", () => {
    try {
      db.close();
    } catch {
      // ignore close errors if already closed
    }
  });

  return server;
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`QuickBite server running at http://${HOST}:${PORT}`);
    console.log(`Connected to SQLite database at ${server.db.dbPath}`);
  });
}

module.exports = { createServer };
