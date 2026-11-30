# 🍔 SMILE FOOD — Full-Stack Food Delivery Platform

A production-grade food delivery system with **tab-isolated multi-role authentication**, **real-time order lifecycle notifications**, and a **backend-authoritative mutation pattern** — the frontend only updates state after the backend approves it.

---

## 📁 Project Structure

```
SMILE-FOOD/
├── backend/          ← Express + Socket.IO API server
│   ├── server.js     ← Main server (REST endpoints + Socket.IO)
│   ├── ledger.js     ← ACID double-entry ledger & escrow logic
│   ├── store.js      ← JSON file-based persistent data store
│   ├── data/         ← store.json (auto-created on first run)
│   ├── .env          ← Environment variables (see .env.example)
│   └── package.json
│
└── frontend/         ← React + Vite + Tailwind CSS
    ├── src/
    │   ├── context/  ← AuthContext (sessionStorage JWT) + AppContext
    │   ├── lib/      ← apiClient, realtimeService, supabaseService
    │   ├── pages/    ← Customer / Vendor / Rider / Admin dashboards
    │   └── components/
    ├── .env          ← Vite env vars (see .env.example)
    └── package.json
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ 
- npm 9+

### 1. Set Up Environment Variables

**Backend** (`backend/.env`):
```env
PORT=5000
JWT_SECRET=your_secret_key_minimum_32_characters
FRONTEND_ORIGIN=http://localhost:5173
```

**Frontend** (`frontend/.env`):
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

> Both `.env` files are already created for local development.

### 2. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Start Both Servers

Open **two terminal windows**:

```bash
# Terminal 1 — Backend (port 5000)
cd backend
node server.js
# Output: SMILE FOOD Backend listening on http://localhost:5000

# Terminal 2 — Frontend (port 5173)
cd frontend
npm run dev
# Output: Local: http://localhost:5173/
```

---

## 🔐 Authentication & Session Isolation

| Storage | Key | Purpose |
|---------|-----|---------|
| `sessionStorage` | `smilefood_auth_token` | JWT from backend (tab-isolated) |
| `sessionStorage` | `smilefood_auth_user` | Cached user object |
| `localStorage` | `smilefood_dark_mode` | UI preference (persists across tabs) |
| `localStorage` | `smilefood_cart` | Shopping cart (persists) |

**Multi-tab testing:** Open 4 tabs, sign in as different roles simultaneously:
- Tab 1 → Customer
- Tab 2 → Vendor
- Tab 3 → Rider  
- Tab 4 → Admin

Each tab maintains its own independent session — no cross-tab session hijacking.

---

## 📦 Backend API Reference

All endpoints require `Authorization: Bearer <JWT>` except `/api/auth/signup` and `/api/auth/login`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/signup` | Register new user (wallet starts at ₦0) |
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/auth/me` | Verify token, return profile |
| PATCH | `/api/auth/profile` | Update profile (role/wallet blocked) |
| GET | `/api/orders` | Role-filtered orders |
| POST | `/api/orders` | Place order (backend price calc, wallet debit) |
| PATCH | `/api/orders/:id/state` | Advance order state (role-gated) |
| GET | `/api/wallet` | Balance + transaction history |
| POST | `/api/wallet/topup` | Top up wallet |
| POST | `/api/wallet/withdraw` | Withdraw from wallet |
| GET | `/api/notifications` | Role-filtered notifications |
| PATCH | `/api/notifications/:id/read` | Mark notification read |
| PATCH | `/api/notifications/read-all` | Mark all notifications read |
| GET | `/api/stats` | Live KPI dashboard (zeros when empty) |
| GET | `/api/admin/ledger` | Admin: ACID double-entry ledger |
| GET | `/api/admin/users` | Admin: all registered users |
| GET | `/api/admin/moderation` | Admin: reviews & disputes |
| GET | `/api/chats` | Conversations list |

---

## 🔄 Order Lifecycle (Manual, No Auto-Progress)

```
Customer places order
      ↓
  [Pending]
      ↓  Vendor: Accept
  [Accepted]
      ↓  Vendor: Start Preparing
  [Preparing]
      ↓  Vendor: Mark Ready
  [Ready for Pickup]
      ↓  Rider: Accept & Pick Up
  [Dispatched / In Transit]
      ↓  Rider: Confirm Delivery
  [Delivered ✅]
      
  — OR —  Any party: Cancel/Reject → [Cancelled ❌]
```

**Role enforcement:**
- Only the order's vendor can move: Pending → Accepted → Preparing → Ready
- Only the assigned rider can move: Ready → Dispatched → Delivered
- Vendor or Admin can cancel at Pending/Accepted/Preparing
- Rider can cancel at Dispatched

---

## 💰 Escrow & Payout Split

When an order is delivered, escrow auto-splits:
| Party | Cut | Account |
|-------|-----|---------|
| Vendor | 85% | `VENDOR_PAYABLE` |
| Rider | 10% | `COURIER_PAYABLE` |
| Platform | 5% | `PLATFORM_REVENUE` |

If cancelled after acceptance, 95% is refunded to the customer wallet.

---

## 📡 Real-Time Architecture

- **Socket.IO** — `order:status_updated`, `notification:new`, `order:created`
- **BroadcastChannel** — cross-tab sync within same browser
- **Room-based targeting** — `role:admin`, `role:vendor:{id}`, `user:{id}`

---

## 🧪 Build & Lint

```bash
cd frontend

# Lint (must be 0 errors)
npx oxlint src

# Production build
npm run build
```

Expected: **0 errors** (≤21 warnings OK), build passes in ~5s.

---

## 📋 Roles

| Role | Access |
|------|--------|
| `customer` | Browse restaurants, place orders, track deliveries, wallet |
| `vendor` | Manage menu, accept/prepare orders, view earnings |
| `rider` | Accept deliveries, update delivery status, view earnings |
| `admin` | Full platform view: orders, users, ledger, moderation, stats |

---

## ⚙️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite 8, Tailwind CSS 4 |
| State | Context API + `sessionStorage` JWT |
| Backend | Node.js, Express 4, Socket.IO 4 |
| Persistence | JSON file store (`backend/data/store.json`) |
| Auth | bcryptjs + jsonwebtoken |
| Real-time | Socket.IO + BroadcastChannel API |
| Linting | oxlint |
