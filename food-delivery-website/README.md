# QuickBite — Simple Food Delivery Website (with SQLite Database)

A lightweight full-stack food delivery web application with a Node.js + SQLite database backend (using Node's built-in `node:sqlite`) and a responsive HTML/CSS/JS frontend.

## Project Structure

```text
food-delivery-website/
├── package.json
├── README.md
├── backend/
│   ├── server.js          # HTTP server, REST API & static file server
│   ├── db.js              # SQLite database connection, seeding & queries
│   ├── schema.sql         # Relational tables: menu_items, orders, order_items
│   └── data/
│       ├── menu.json      # Initial menu seed data imported into SQLite on first run
│       └── quickbite.db   # SQLite database file (auto-created on startup)
└── frontend/
    ├── index.html         # Storefront: menu browsing, cart drawer & checkout
    ├── orders.html        # Order tracking, DB health badge & status progression page
    ├── styles.css         # Responsive styling
    ├── app.js             # Storefront & cart logic
    └── orders.js          # Order tracking & status update logic
```

## How to Run

1. Make sure **Node.js 22.5+** is installed (uses built-in `node:sqlite`, zero `npm install` required).
2. Open a terminal in `food-delivery-website/` and run:

```bash
npm start
```

3. Open **http://127.0.0.1:3000** in your browser. On startup, `backend/data/quickbite.db` is created automatically from `backend/schema.sql` and seeded from `backend/data/menu.json`.

## Database Schema

- `menu_items` — Stores all dishes, categories, prices, ratings, and descriptions.
- `orders` — Stores customer delivery details, status, timestamps, and order totals.
- `order_items` — Stores line items linked to `orders(id)` and `menu_items(id)` with foreign keys.

## API Endpoints

- `GET /api/health` — Server and SQLite database status (`menuCount`, `orderCount`)
- `GET /api/menu` — Query menu items from SQLite (optional `?category=` and `?q=` filters)
- `GET /api/orders` — List all orders with their line items
- `GET /api/orders/:id` — Fetch a single order by ID
- `POST /api/orders` — Validate cart & customer details, calculate totals server-side, and save order in a SQLite transaction
- `PATCH /api/orders/:id/status` — Update order status (`Preparing`, `Out for Delivery`, `Delivered`, `Cancelled`)
