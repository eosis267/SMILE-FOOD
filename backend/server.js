import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { loadStore, saveStore } from './store.js';
import {
  VALID_TRANSITIONS,
  mapStepToStatus,
  calculateSplitPayout,
  createLedgerEntry,
  buildLifecycleNotifications,
} from './ledger.js';

const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET || 'smile_food_dev_secret_key_change_in_prod';
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

const ALLOWED_ROLES = new Set(['customer', 'vendor', 'rider', 'courier', 'admin']);
const VENDOR_TARGET_STEPS = new Set(['Pending_Confirmation', 'Accepted', 'Preparing', 'Ready_For_Pickup']);
const RIDER_TARGET_STEPS = new Set(['Dispatched', 'Delivered']);

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash: _pw, ...safe } = u;
  return safe;
}

function buildAuthPayload(userRecord) {
  const safe = sanitizeUser(userRecord);
  const profile = {
    id: safe.id,
    email: safe.email,
    full_name: safe.full_name,
    phone: safe.phone || '',
    avatar_url: safe.avatar_url || '',
    business_name: safe.business_name || '',
    role: safe.role,
    wallet_balance: Number(safe.wallet_balance || 0),
    created_at: safe.created_at,
  };
  const user = {
    id: safe.id,
    email: safe.email,
    user_metadata: {
      full_name: safe.full_name,
      role: safe.role,
    },
    profile,
  };
  return { user, profile };
}

function signToken(userRecord) {
  return jwt.sign(
    {
      sub: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
      fullName: userRecord.full_name,
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

function emitNotifications(notifications) {
  if (!Array.isArray(notifications) || notifications.length === 0) return;
  for (const notif of notifications) {
    if (notif.recipient_id) {
      io.to(`user:${notif.recipient_id}`).emit('notification:new', { notifications: [notif] });
    }
    if (notif.recipient_role) {
      io.to(`role:${notif.recipient_role}`).emit('notification:new', { notifications: [notif] });
    }
  }
}

// ─── Socket.IO Auth & Room Joining ───────────────────────────────────────────
io.use((socket, next) => {
  const token = socket.handshake.auth?.token || '';
  if (!token) return next(new Error('Unauthorized'));
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = decoded;
    return next();
  } catch {
    return next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  const role = socket.user?.role === 'courier' ? 'rider' : socket.user?.role;
  const userId = socket.user?.sub;
  if (userId) socket.join(`user:${userId}`);
  if (role) {
    socket.join(`role:${role}`);
    if (role === 'vendor' && userId) socket.join(`role:vendor:${userId}`);
    if (role === 'rider' && userId) socket.join(`role:rider:${userId}`);
  }
});

// ─── Health Check ────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'smile-food-backend', timestamp: new Date().toISOString() });
});

// ─── Auth Routes ─────────────────────────────────────────────────────────────
app.post('/api/auth/signup', (req, res) => {
  const { email, password, fullName, role = 'customer', phone = '', businessName = '' } = req.body || {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    return res.status(400).json({ error: 'Full name is required.' });
  }

  const normalizedRole = ALLOWED_ROLES.has(role) ? (role === 'courier' ? 'rider' : role) : 'customer';
  const cleanEmail = email.trim().toLowerCase();

  const store = loadStore();
  if (store.users.some(u => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const newUser = {
    id: `usr_${crypto.randomUUID()}`,
    email: cleanEmail,
    passwordHash: bcrypt.hashSync(password, 10),
    full_name: fullName.trim(),
    phone: typeof phone === 'string' ? phone.trim() : '',
    business_name: typeof businessName === 'string' ? businessName.trim() : '',
    avatar_url: '',
    role: normalizedRole,
    wallet_balance: 0, // Always starts at 0
    created_at: new Date().toISOString(),
  };

  store.users.push(newUser);
  saveStore(store);

  const token = signToken(newUser);
  return res.status(201).json({ token, ...buildAuthPayload(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const cleanEmail = String(email).trim().toLowerCase();
  const store = loadStore();
  const found = store.users.find(u => u.email === cleanEmail);

  if (!found || !bcrypt.compareSync(String(password), found.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signToken(found);
  return res.json({ token, ...buildAuthPayload(found) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const store = loadStore();
  const found = store.users.find(u => u.id === req.user.sub);
  if (!found) {
    return res.status(404).json({ error: 'User account not found.' });
  }
  return res.json(buildAuthPayload(found));
});

app.patch('/api/auth/profile', requireAuth, (req, res) => {
  const body = req.body || {};
  // Mass-assignment guard
  if ('role' in body || 'wallet_balance' in body || 'id' in body) {
    return res.status(403).json({ error: 'Prohibited field in profile update.' });
  }

  const store = loadStore();
  const idx = store.users.findIndex(u => u.id === req.user.sub);
  if (idx === -1) {
    return res.status(404).json({ error: 'User account not found.' });
  }

  const user = store.users[idx];
  if (body.full_name !== undefined || body.fullName !== undefined) {
    const val = String(body.full_name ?? body.fullName).trim();
    if (val.length < 2) return res.status(400).json({ error: 'Full name is too short.' });
    user.full_name = val;
  }
  if (body.phone !== undefined) {
    user.phone = String(body.phone || '').trim();
  }
  if (body.business_name !== undefined || body.businessName !== undefined) {
    user.business_name = String(body.business_name ?? body.businessName ?? '').trim();
  }
  if (body.avatar_url !== undefined || body.avatarUrl !== undefined) {
    user.avatar_url = String(body.avatar_url ?? body.avatarUrl ?? '').trim();
  }
  user.updated_at = new Date().toISOString();

  store.users[idx] = user;
  saveStore(store);

  return res.json(buildAuthPayload(user));
});

// ─── Orders API (Backend-Approved Mutations) ─────────────────────────────────
app.get('/api/orders', requireAuth, (req, res) => {
  const store = loadStore();
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  const userId = req.user.sub;

  let visibleOrders = store.orders;
  if (role === 'customer') {
    visibleOrders = store.orders.filter(o => o.customer_id === userId);
  } else if (role === 'vendor') {
    visibleOrders = store.orders.filter(o => !o.vendor_id || o.vendor_id === userId);
  } else if (role === 'rider') {
    visibleOrders = store.orders.filter(
      o =>
        o.stateMachineStep === 'Ready_For_Pickup' ||
        ((o.stateMachineStep === 'Dispatched' || o.stateMachineStep === 'Delivered' || o.stateMachineStep === 'Cancelled') &&
          (!o.rider_id || o.rider_id === userId))
    );
  }

  return res.json({ orders: visibleOrders });
});

app.post('/api/orders', requireAuth, (req, res) => {
  const { items, restaurant, customer, deliveryFee = 6.0, serviceFee = 2.0, paymentMethod = 'Wallet', idempotencyKey, region = 'Central area' } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must contain at least one item.' });
  }

  const store = loadStore();
  const userIdx = store.users.findIndex(u => u.id === req.user.sub);
  if (userIdx === -1) {
    return res.status(404).json({ error: 'User account not found.' });
  }
  const currentUser = store.users[userIdx];

  const key = idempotencyKey || `ord-${req.user.sub}-${Date.now()}`;
  if (store.idempotencyKeys.includes(key)) {
    return res.status(409).json({ error: 'Duplicate order submission detected.', duplicate: true });
  }

  // Server-authoritative calculation
  let foodSubtotal = 0;
  const cleanItems = [];
  for (const item of items) {
    const qty = Number(item.qty || item.quantity || 1);
    const price = Number(item.price || 0);
    if (qty <= 0 || price < 0) {
      return res.status(400).json({ error: 'Invalid item quantity or price.' });
    }
    foodSubtotal += price * qty;
    cleanItems.push({
      id: item.id || null,
      name: String(item.name || 'Item'),
      qty,
      price,
    });
  }

  const split = calculateSplitPayout(foodSubtotal, deliveryFee, serviceFee);

  // If paying with Wallet, verify & debit wallet on the backend
  if (String(paymentMethod).toLowerCase().includes('wallet')) {
    if (Number(currentUser.wallet_balance || 0) < split.total) {
      return res.status(400).json({ error: 'Insufficient wallet balance. Please top up your wallet first.' });
    }
    currentUser.wallet_balance = Number((Number(currentUser.wallet_balance || 0) - split.total).toFixed(2));
    store.users[userIdx] = currentUser;
  }

  const orderId = `SF-${Math.floor(10000 + Math.random() * 90000)}`;
  const orderNumber = `#${orderId}`;

  const newOrder = {
    id: orderId,
    orderNumber,
    customer_id: currentUser.id,
    vendor_id: restaurant?.vendor_id || null,
    rider_id: null,
    customer: {
      name: customer?.name || currentUser.full_name,
      phone: customer?.phone || currentUser.phone || '',
      address: customer?.address || 'Delivery address provided at checkout',
    },
    restaurant: {
      name: restaurant?.name || 'Partner Restaurant',
      address: restaurant?.address || '',
    },
    items: cleanItems,
    foodSubtotal: Number(foodSubtotal.toFixed(2)),
    deliveryFee: Number(deliveryFee),
    serviceFee: Number(serviceFee),
    totalAmount: split.total,
    split: {
      vendor: split.vendor,
      rider: split.rider,
      platform: split.platform,
    },
    status: 'Pending',
    stateMachineStep: 'Created',
    escrowStatus: 'LOCKED',
    region,
    timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
    created_at: new Date().toISOString(),
    paymentMethod,
    paymentRef: `tx_${crypto.randomBytes(6).toString('hex')}`,
  };

  const ledgerEntries = createLedgerEntry(newOrder, 'PAYMENT_VERIFIED');
  const orderTx = {
    id: `wt-ord-${newOrder.id}`,
    user_id: currentUser.id,
    type: 'debit',
    description: `Meal Order ${orderNumber} — ${newOrder.restaurant.name}`,
    amount: split.total,
    date: newOrder.timestamp,
    ref: `ORD-${orderId}`,
    balance: currentUser.wallet_balance,
  };

  const newNotifs = buildLifecycleNotifications('Placed', newOrder);

  store.idempotencyKeys.push(key);
  store.orders.unshift(newOrder);
  store.ledger.unshift(...ledgerEntries);
  store.transactions.unshift(orderTx);
  store.notifications.unshift(...newNotifs);
  saveStore(store);

  io.emit('order:created', { order: newOrder });
  emitNotifications(newNotifs);

  return res.status(201).json({
    order: newOrder,
    ledgerEntries,
    transaction: orderTx,
    walletBalance: currentUser.wallet_balance,
    notifications: newNotifs,
  });
});

app.patch('/api/orders/:id/state', requireAuth, (req, res) => {
  const { id } = req.params;
  const { targetState, cancelReason = '' } = req.body || {};

  const store = loadStore();
  const orderIdx = store.orders.findIndex(o => o.id === id);
  if (orderIdx === -1) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  const order = store.orders[orderIdx];
  const currentStep = order.stateMachineStep;
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  const userId = req.user.sub;

  // Authoritative Role Gating
  if (role !== 'admin') {
    if (VENDOR_TARGET_STEPS.has(targetState) && role !== 'vendor') {
      return res.status(403).json({ error: 'Only the assigned vendor can advance this order stage.' });
    }
    if (RIDER_TARGET_STEPS.has(targetState) && role !== 'rider') {
      return res.status(403).json({ error: 'Only the assigned rider can advance this delivery stage.' });
    }
    if (targetState === 'Cancelled') {
      const isRiderFail = currentStep === 'Dispatched' && role === 'rider';
      const isVendorReject = (VENDOR_TARGET_STEPS.has(currentStep) || currentStep === 'Created') && role === 'vendor';
      const isCustomerCancel = currentStep !== 'Dispatched' && currentStep !== 'Delivered' && role === 'customer' && order.customer_id === userId;
      if (!isRiderFail && !isVendorReject && !isCustomerCancel) {
        return res.status(403).json({ error: 'You are not authorized to cancel this order at its current stage.' });
      }
    }
    if (role === 'vendor' && order.vendor_id && order.vendor_id !== userId) {
      return res.status(403).json({ error: 'You can only manage orders assigned to your restaurant.' });
    }
    if (role === 'rider' && order.rider_id && order.rider_id !== userId) {
      return res.status(403).json({ error: 'You can only manage deliveries assigned to you.' });
    }
  }

  const validNext = VALID_TRANSITIONS[currentStep] || [];
  if (!validNext.includes(targetState)) {
    return res.status(400).json({ error: `Invalid transition from ${currentStep} to ${targetState}.` });
  }

  const updatedStatus = mapStepToStatus(targetState);
  let updatedEscrow = order.escrowStatus;
  let newLedger = [];
  let newTx = null;

  if (targetState === 'Delivered') {
    updatedEscrow = 'RELEASED';
    newLedger = createLedgerEntry(order, 'DELIVERED');

    // Credit vendor & rider wallets if linked to registered users
    if (order.vendor_id) {
      const vIdx = store.users.findIndex(u => u.id === order.vendor_id);
      if (vIdx !== -1) {
        store.users[vIdx].wallet_balance = Number((Number(store.users[vIdx].wallet_balance || 0) + Number(order.split?.vendor || 0)).toFixed(2));
      }
    }
    const rId = order.rider_id || (role === 'rider' ? userId : null);
    if (rId) {
      const rIdx = store.users.findIndex(u => u.id === rId);
      if (rIdx !== -1) {
        store.users[rIdx].wallet_balance = Number((Number(store.users[rIdx].wallet_balance || 0) + Number(order.split?.rider || 0)).toFixed(2));
      }
    }

    newTx = {
      id: `wt-esc-${order.id}-${Date.now()}`,
      user_id: order.customer_id,
      type: 'credit',
      description: `Escrow release payout — Order ${order.orderNumber}`,
      amount: Number(order.totalAmount || 0),
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      ref: `ESC-${order.id}`,
      balance: 0,
    };
  } else if (targetState === 'Cancelled') {
    updatedEscrow = 'REFUNDED';
    newLedger = createLedgerEntry(order, 'CANCELLED');

    // Refund customer wallet
    if (order.customer_id) {
      const cIdx = store.users.findIndex(u => u.id === order.customer_id);
      if (cIdx !== -1) {
        store.users[cIdx].wallet_balance = Number((Number(store.users[cIdx].wallet_balance || 0) + Number(order.totalAmount || 0)).toFixed(2));
      }
    }

    newTx = {
      id: `wt-ref-${order.id}-${Date.now()}`,
      user_id: order.customer_id,
      type: 'credit',
      description: `Escrow refund — Order ${order.orderNumber} cancelled`,
      amount: Number(order.totalAmount || 0),
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      ref: `REF-${order.id}`,
      balance: 0,
    };
  }

  const actingUser = store.users.find(u => u.id === userId);
  const updatedOrder = {
    ...order,
    stateMachineStep: targetState,
    status: updatedStatus,
    escrowStatus: updatedEscrow,
    rider_id: targetState === 'Dispatched' ? (order.rider_id || (role === 'rider' ? userId : null)) : order.rider_id,
    riderName: targetState === 'Dispatched' ? (order.riderName || actingUser?.full_name || 'Assigned Rider') : order.riderName,
    cancelReason: targetState === 'Cancelled' ? (cancelReason || 'Operational reason') : order.cancelReason,
  };

  store.orders[orderIdx] = updatedOrder;
  if (newLedger.length > 0) store.ledger.unshift(...newLedger);
  if (newTx) store.transactions.unshift(newTx);

  const newNotifs = buildLifecycleNotifications(targetState, updatedOrder, {
    riderName: updatedOrder.riderName,
    cancelReason: updatedOrder.cancelReason,
  });
  store.notifications.unshift(...newNotifs);
  saveStore(store);

  io.emit('order:status_updated', { order: updatedOrder });
  emitNotifications(newNotifs);

  const refreshedUser = store.users.find(u => u.id === userId);
  return res.json({
    order: updatedOrder,
    ledgerEntries: newLedger,
    transaction: newTx,
    walletBalance: Number(refreshedUser?.wallet_balance || 0),
    notifications: newNotifs,
  });
});

// ─── Wallet & Transactions API ───────────────────────────────────────────────
app.get('/api/wallet', requireAuth, (req, res) => {
  const store = loadStore();
  const user = store.users.find(u => u.id === req.user.sub);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  const userTxs =
    req.user.role === 'admin'
      ? store.transactions
      : store.transactions.filter(t => t.user_id === req.user.sub);

  return res.json({
    balance: Number(user.wallet_balance || 0),
    transactions: userTxs,
  });
});

app.post('/api/wallet/topup', requireAuth, (req, res) => {
  const amount = Number(req.body?.amount || 0);
  const method = String(req.body?.method || 'Card Top-Up');
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Please enter a valid positive amount.' });
  }

  const store = loadStore();
  const idx = store.users.findIndex(u => u.id === req.user.sub);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });

  const newBalance = Number((Number(store.users[idx].wallet_balance || 0) + amount).toFixed(2));
  store.users[idx].wallet_balance = newBalance;

  const tx = {
    id: `wt-tpu-${Date.now()}`,
    user_id: req.user.sub,
    type: 'credit',
    description: `Wallet top-up via ${method}`,
    amount,
    date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    ref: `TPU-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    balance: newBalance,
  };

  store.transactions.unshift(tx);
  saveStore(store);

  return res.status(201).json({ balance: newBalance, transaction: tx });
});

app.post('/api/wallet/withdraw', requireAuth, (req, res) => {
  const amount = Number(req.body?.amount || 0);
  const destination = String(req.body?.destination || 'Bank Account');
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Please enter a valid positive amount.' });
  }

  const store = loadStore();
  const idx = store.users.findIndex(u => u.id === req.user.sub);
  if (idx === -1) return res.status(404).json({ error: 'User not found.' });

  const currentBal = Number(store.users[idx].wallet_balance || 0);
  if (amount > currentBal) {
    return res.status(400).json({ error: 'Insufficient wallet balance for withdrawal.' });
  }

  const newBalance = Number((currentBal - amount).toFixed(2));
  store.users[idx].wallet_balance = newBalance;

  const tx = {
    id: `wt-wdr-${Date.now()}`,
    user_id: req.user.sub,
    type: 'debit',
    description: `Withdrawal to ${destination}`,
    amount,
    date: new Date().toISOString().slice(0, 16).replace('T', ' '),
    ref: `WDR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    balance: newBalance,
  };

  store.transactions.unshift(tx);
  saveStore(store);

  return res.status(201).json({ balance: newBalance, transaction: tx });
});

// ─── Notifications API ───────────────────────────────────────────────────────
app.get('/api/notifications', requireAuth, (req, res) => {
  const store = loadStore();
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  const filtered = store.notifications.filter(
    n => n.recipient_role === role || (n.recipient_id && n.recipient_id === req.user.sub)
  );
  return res.json({ notifications: filtered });
});

app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
  const store = loadStore();
  const idx = store.notifications.findIndex(n => n.id === req.params.id);
  if (idx !== -1) {
    store.notifications[idx].is_read = true;
    saveStore(store);
  }
  return res.json({ success: true });
});

app.patch('/api/notifications/read-all', requireAuth, (req, res) => {
  const store = loadStore();
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  store.notifications = store.notifications.map(n =>
    n.recipient_role === role || n.recipient_id === req.user.sub ? { ...n, is_read: true } : n
  );
  saveStore(store);
  return res.json({ success: true });
});

// ─── Live Computed Stats, Admin & Chats API (Zero Mock Data) ─────────────────
app.get('/api/stats', requireAuth, (_req, res) => {
  const store = loadStore();
  const orders = store.orders;
  const totalOrders = orders.length;
  const completedOrders = orders.filter(o => o.stateMachineStep === 'Delivered');
  const earnedFunds = completedOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const activeOrders = orders.filter(o => o.stateMachineStep !== 'Delivered' && o.stateMachineStep !== 'Cancelled').length;

  const regions = ['Central area', 'South-Western area', 'Eastern area'];
  const colors = { 'Central area': '#079B48', 'South-Western area': '#D5F28A', 'Eastern area': '#F28C00' };
  const regionalStats = regions.map(name => {
    const count = orders.filter(o => (o.region || 'Central area') === name).length;
    const pct = totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0;
    return { name, value: pct, orders: count, color: colors[name] };
  });

  return res.json({
    kpis: {
      monthlyDelivery: { value: `${totalOrders} order${totalOrders !== 1 ? 's' : ''}`, rawCount: totalOrders, trend: '0%', isPositive: true, subtitle: 'live orders' },
      monthlyWorkHours: { value: '0 hours', rawHours: 0, trend: '0%', isPositive: true, subtitle: 'tracked hours' },
      earnedFunds: { value: `₦${earnedFunds.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, rawAmount: earnedFunds, trend: '0%', isPositive: true, subtitle: 'net settled funds' },
      activeOrders: { value: activeOrders, label: 'Active Orders', trend: '', isPositive: true, subtitle: 'in progress' },
    },
    regionalStats,
    hourlyTrend: [],
  });
});

app.get('/api/admin/ledger', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin clearance required.' });
  const store = loadStore();
  return res.json({ ledger: store.ledger });
});

app.get('/api/admin/users', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin clearance required.' });
  const store = loadStore();
  return res.json({ users: store.users.map(sanitizeUser) });
});

app.get('/api/admin/moderation', requireAuth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin clearance required.' });
  const store = loadStore();
  return res.json({ reviews: store.reviews, disputes: store.disputes });
});

app.get('/api/chats', requireAuth, (_req, res) => {
  const store = loadStore();
  return res.json({ chats: store.chats });
});

server.listen(PORT, () => {
  console.log(`SMILE FOOD Backend listening on http://localhost:${PORT}`);
});
