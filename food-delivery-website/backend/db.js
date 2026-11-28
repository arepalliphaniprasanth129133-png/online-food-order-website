const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const DEFAULT_DB_PATH = path.join(__dirname, "data", "quickbite.db");
const SCHEMA_PATH = path.join(__dirname, "schema.sql");
const SEED_MENU_PATH = path.join(__dirname, "data", "menu.json");

function mapMenuRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: row.price,
    prepTime: row.prep_time,
    rating: row.rating,
    tag: row.tag,
    description: row.description,
    accent: row.accent
  };
}

function mapOrderRow(row, itemRows) {
  return {
    id: row.id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at || undefined,
    estimatedDelivery: row.estimated_delivery,
    customer: {
      name: row.customer_name,
      phone: row.customer_phone,
      address: row.customer_address,
      notes: row.customer_notes,
      paymentMethod: row.payment_method
    },
    items: itemRows.map((item) => ({
      id: item.menu_item_id,
      name: item.item_name,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      lineTotal: item.line_total
    })),
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    total: row.total
  };
}

function initDatabase(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");

  const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
  db.exec(schemaSql);

  const countRow = db.prepare("SELECT COUNT(*) AS count FROM menu_items").get();
  if (countRow.count === 0 && fs.existsSync(SEED_MENU_PATH)) {
    const seedItems = JSON.parse(fs.readFileSync(SEED_MENU_PATH, "utf8"));
    const insertMenu = db.prepare(`
      INSERT INTO menu_items (id, name, category, price, prep_time, rating, tag, description, accent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec("BEGIN");
    try {
      for (const item of seedItems) {
        insertMenu.run(
          item.id,
          item.name,
          item.category,
          item.price,
          item.prepTime,
          item.rating,
          item.tag,
          item.description,
          item.accent
        );
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  return {
    dbPath,

    getMenu({ category, q } = {}) {
      const conditions = [];
      const params = [];

      if (category && category !== "All") {
        conditions.push("LOWER(category) = LOWER(?)");
        params.push(category);
      }
      if (q) {
        const pattern = `%${q.toLowerCase()}%`;
        conditions.push(
          "(LOWER(name) LIKE ? OR LOWER(description) LIKE ? OR LOWER(category) LIKE ?)"
        );
        params.push(pattern, pattern, pattern);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const rows = db
        .prepare(`SELECT * FROM menu_items ${where} ORDER BY rowid ASC`)
        .all(...params);
      return rows.map(mapMenuRow);
    },

    getAllMenuItems() {
      return db.prepare("SELECT * FROM menu_items ORDER BY rowid ASC").all().map(mapMenuRow);
    },

    createOrder(order) {
      const insertOrder = db.prepare(`
        INSERT INTO orders (
          id, status, created_at, estimated_delivery,
          customer_name, customer_phone, customer_address, customer_notes, payment_method,
          subtotal, delivery_fee, total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (
          order_id, menu_item_id, item_name, unit_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?)
      `);

      db.exec("BEGIN");
      try {
        insertOrder.run(
          order.id,
          order.status,
          order.createdAt,
          order.estimatedDelivery,
          order.customer.name,
          order.customer.phone,
          order.customer.address,
          order.customer.notes,
          order.customer.paymentMethod,
          order.subtotal,
          order.deliveryFee,
          order.total
        );
        for (const item of order.items) {
          insertOrderItem.run(
            order.id,
            item.id,
            item.name,
            item.unitPrice,
            item.quantity,
            item.lineTotal
          );
        }
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }

      return this.getOrderById(order.id);
    },

    listOrders() {
      const orderRows = db
        .prepare("SELECT * FROM orders ORDER BY created_at DESC, rowid DESC")
        .all();
      if (orderRows.length === 0) return [];

      const itemRows = db
        .prepare("SELECT * FROM order_items ORDER BY id ASC")
        .all();
      const itemsByOrder = new Map();
      for (const row of itemRows) {
        const list = itemsByOrder.get(row.order_id) || [];
        list.push(row);
        itemsByOrder.set(row.order_id, list);
      }

      return orderRows.map((row) => mapOrderRow(row, itemsByOrder.get(row.id) || []));
    },

    getOrderById(id) {
      const orderRow = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
      if (!orderRow) return null;
      const itemRows = db
        .prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC")
        .all(id);
      return mapOrderRow(orderRow, itemRows);
    },

    updateOrderStatus(id, status) {
      const updatedAt = new Date().toISOString();
      const result = db
        .prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?")
        .run(status, updatedAt, id);
      if (result.changes === 0) return null;
      return this.getOrderById(id);
    },

    getStats() {
      const menuCount = db.prepare("SELECT COUNT(*) AS count FROM menu_items").get().count;
      const orderCount = db.prepare("SELECT COUNT(*) AS count FROM orders").get().count;
      return {
        engine: "sqlite",
        menuCount,
        orderCount
      };
    },

    close() {
      db.close();
    }
  };
}

module.exports = { initDatabase };
