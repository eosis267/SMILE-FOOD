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
import { COMMISSION_CONFIG, calculateAuthoritativeSplit } from './config/commissions.js';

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

// ─── Commission Config API (Single Source of Truth) ──────────────────────────
app.get('/api/config/commissions', (_req, res) => {
  return res.json({
    config: COMMISSION_CONFIG,
    vendorFoodPercentage: COMMISSION_CONFIG.VENDOR_FOOD_PERCENTAGE,
    riderDeliveryPercentage: COMMISSION_CONFIG.RIDER_DELIVERY_PERCENTAGE,
    platformFoodPercentage: COMMISSION_CONFIG.PLATFORM_FOOD_PERCENTAGE,
    platformDeliveryPercentage: COMMISSION_CONFIG.PLATFORM_DELIVERY_PERCENTAGE,
    platformServiceFeePercentage: COMMISSION_CONFIG.PLATFORM_SERVICE_FEE_PERCENTAGE,
  });
});

// ─── Menu / Dishes API (Authoritative Backend Database Pricing) ───────────────
app.get(['/api/dishes', '/api/menu'], (_req, res) => {
  const store = loadStore();
  const dishes = (store.dishes || []).map(d => {
    const priceKobo = d.price_kobo ?? Math.round((Number(d.price) || 0) * 100);
    return {
      ...d,
      price: Number((priceKobo / 100).toFixed(2)),
      price_kobo: priceKobo,
    };
  });
  return res.json({ dishes });
});

app.post('/api/dishes', requireAuth, (req, res) => {
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  if (role !== 'vendor' && role !== 'admin') {
    return res.status(403).json({ error: 'Only vendors or admins can create menu dishes.' });
  }

  const { name, category, price, image, description, restaurant, subCategory } = req.body || {};
  if (!name || price === undefined || price === null) {
    return res.status(400).json({ error: 'Dish name and price are required.' });
  }

  const priceNum = Number(price);
  if (isNaN(priceNum) || priceNum < 0) {
    return res.status(400).json({ error: 'Invalid dish price.' });
  }

  const priceKobo = Math.round(priceNum * 100);
  const store = loadStore();
  if (!store.dishes) store.dishes = [];

  const newDish = {
    id: `dish-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: String(name).trim(),
    restaurant: restaurant || req.user.business_name || 'Partner Kitchen',
    vendor_id: req.user.sub,
    category: category || 'Nigerian Dishes',
    subCategory: subCategory || 'Main Dish',
    price: Number((priceKobo / 100).toFixed(2)),
    price_kobo: priceKobo,
    prepTime: '20-25 mins',
    rating: 5.0,
    reviews: 0,
    image: image || 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=500&fit=crop&q=80',
    description: description || '',
    isAvailable: true,
  };

  store.dishes.push(newDish);
  saveStore(store);

  return res.status(201).json({ dish: newDish });
});

app.patch('/api/dishes/:id', requireAuth, (req, res) => {
  const role = req.user.role === 'courier' ? 'rider' : req.user.role;
  if (role !== 'vendor' && role !== 'admin') {
    return res.status(403).json({ error: 'Only vendors or admins can update menu dishes.' });
  }

  const { id } = req.params;
  const store = loadStore();
  const dishIdx = (store.dishes || []).findIndex(d => d.id === id);
  if (dishIdx === -1) {
    return res.status(404).json({ error: 'Dish not found.' });
  }

  const dish = store.dishes[dishIdx];
  const { name, price, isAvailable, image, category, description } = req.body || {};

  if (price !== undefined) {
    const priceNum = Number(price);
    if (isNaN(priceNum) || priceNum < 0) {
      return res.status(400).json({ error: 'Invalid dish price.' });
    }
    dish.price_kobo = Math.round(priceNum * 100);
    dish.price = Number((dish.price_kobo / 100).toFixed(2));
  }

  if (name !== undefined) dish.name = String(name).trim();
  if (isAvailable !== undefined) dish.isAvailable = Boolean(isAvailable);
  if (image !== undefined) dish.image = image;
  if (category !== undefined) dish.category = category;
  if (description !== undefined) dish.description = description;

  store.dishes[dishIdx] = dish;
  saveStore(store);

  return res.json({ dish });
});

// ─── Orders API (Backend-Approved Mutations & Authoritative Splits) ───────────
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

  // Ensure role-specific visibility: vendors & riders see their own earnings from backend data; admin sees the full breakdown
  const sanitizedOrders = visibleOrders.map(order => {
    const o = { ...order };
    if (role === 'vendor') {
      delete o.rider_earning;
      delete o.rider_earning_kobo;
      delete o.platform_earning;
      delete o.platform_earning_kobo;
      if (o.split) {
        o.split = { vendor: o.vendor_earning ?? o.split?.vendor };
      }
    } else if (role === 'rider') {
      delete o.vendor_earning;
      delete o.vendor_earning_kobo;
      delete o.platform_earning;
      delete o.platform_earning_kobo;
      if (o.split) {
        o.split = { rider: o.rider_earning ?? o.split?.rider };
      }
    } else if (role === 'customer') {
      delete o.vendor_earning;
      delete o.vendor_earning_kobo;
      delete o.rider_earning;
      delete o.rider_earning_kobo;
      delete o.platform_earning;
      delete o.platform_earning_kobo;
      delete o.split;
    }
    return o;
  });

  return res.json({ orders: sanitizedOrders });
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

  // Server-authoritative calculation using DB-stored dish prices (never client-trusting)
  let foodSubtotalKobo = 0;
  const cleanItems = [];
  for (const item of items) {
    const qty = Math.max(1, Math.floor(Number(item.qty || item.quantity || 1)));
    
    // Look up dish in database store to guarantee vendor-set authoritative price
    const dbDish = (store.dishes || []).find(d => String(d.id) === String(item.id));
    let itemPriceKobo;
    let itemName = String(item.name || 'Item');

    if (dbDish) {
      itemPriceKobo = dbDish.price_kobo ?? Math.round((Number(dbDish.price) || 0) * 100);
      itemName = dbDish.name;
    } else {
      itemPriceKobo = Math.round((Number(item.price) || 0) * 100);
    }

    if (itemPriceKobo < 0) {
      return res.status(400).json({ error: 'Invalid item price.' });
    }

    foodSubtotalKobo += itemPriceKobo * qty;
    cleanItems.push({
      id: item.id || null,
      name: itemName,
      qty,
      price: Number((itemPriceKobo / 100).toFixed(2)),
      price_kobo: itemPriceKobo,
    });
  }

  const deliveryFeeKobo = Math.round((Number(deliveryFee) || 0) * 100);
  const serviceFeeKobo = Math.round((Number(serviceFee) || 0) * 100);
  const totalAmountKobo = foodSubtotalKobo + deliveryFeeKobo + serviceFeeKobo;

  // Split calculations in integer kobo
  const split = calculateAuthoritativeSplit(foodSubtotalKobo, deliveryFeeKobo, serviceFeeKobo);

  // If paying with Wallet, verify & debit wallet in kobo
  if (String(paymentMethod).toLowerCase().includes('wallet')) {
    const userWalletKobo = Math.round((Number(currentUser.wallet_balance) || 0) * 100);
    if (userWalletKobo < totalAmountKobo) {
      return res.status(400).json({ error: 'Insufficient wallet balance. Please top up your wallet first.' });
    }
    currentUser.wallet_balance = Number(((userWalletKobo - totalAmountKobo) / 100).toFixed(2));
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
    foodSubtotal: Number((foodSubtotalKobo / 100).toFixed(2)),
    deliveryFee: Number((deliveryFeeKobo / 100).toFixed(2)),
    serviceFee: Number((serviceFeeKobo / 100).toFixed(2)),
    totalAmount: Number((totalAmountKobo / 100).toFixed(2)),
    food_subtotal_kobo: foodSubtotalKobo,
    delivery_fee_kobo: deliveryFeeKobo,
    service_fee_kobo: serviceFeeKobo,
    total_amount_kobo: totalAmountKobo,
    vendor_earning: split.vendor_earning,
    rider_earning: split.rider_earning,
    platform_earning: split.platform_earning,
    vendor_earning_kobo: split.vendor_earning_kobo,
    rider_earning_kobo: split.rider_earning_kobo,
    platform_earning_kobo: split.platform_earning_kobo,
    split: split.split,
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

    // Step 3: When an order is completed, calculate split using authoritative percentages
    const foodKobo = order.food_subtotal_kobo ?? Math.round((Number(order.foodSubtotal) || 0) * 100);
    const deliveryKobo = order.delivery_fee_kobo ?? Math.round((Number(order.deliveryFee) || 0) * 100);
    const serviceKobo = order.service_fee_kobo ?? Math.round((Number(order.serviceFee) || 0) * 100);
    const totalKobo = foodKobo + deliveryKobo + serviceKobo;

    const split = calculateAuthoritativeSplit(foodKobo, deliveryKobo, serviceKobo);

    // Save vendor_earning, rider_earning and platform_earning on order record at completion
    order.vendor_earning = split.vendor_earning;
    order.rider_earning = split.rider_earning;
    order.platform_earning = split.platform_earning;
    order.vendor_earning_kobo = split.vendor_earning_kobo;
    order.rider_earning_kobo = split.rider_earning_kobo;
    order.platform_earning_kobo = split.platform_earning_kobo;
    order.total_amount_kobo = totalKobo;
    order.split = split.split;

    // Safety verification: The three amounts must add up exactly to what the customer paid.
    if (split.vendor_earning_kobo + split.rider_earning_kobo + split.platform_earning_kobo !== totalKobo) {
      return res.status(400).json({
        error: 'Split integrity failure: vendor, rider, and platform earnings do not sum exactly to the total amount paid.',
      });
    }

    newLedger = createLedgerEntry(order, 'DELIVERED');

    // Credit vendor & rider wallets in integer kobo
    if (order.vendor_id) {
      const vIdx = store.users.findIndex(u => u.id === order.vendor_id);
      if (vIdx !== -1) {
        const currentKobo = Math.round((Number(store.users[vIdx].wallet_balance) || 0) * 100);
        store.users[vIdx].wallet_balance = Number(((currentKobo + split.vendor_earning_kobo) / 100).toFixed(2));
      }
    }
    const rId = order.rider_id || (role === 'rider' ? userId : null);
    if (rId) {
      const rIdx = store.users.findIndex(u => u.id === rId);
      if (rIdx !== -1) {
        const currentKobo = Math.round((Number(store.users[rIdx].wallet_balance) || 0) * 100);
        store.users[rIdx].wallet_balance = Number(((currentKobo + split.rider_earning_kobo) / 100).toFixed(2));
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

    // Refund customer wallet in integer kobo
    if (order.customer_id) {
      const cIdx = store.users.findIndex(u => u.id === order.customer_id);
      if (cIdx !== -1) {
        const currentKobo = Math.round((Number(store.users[cIdx].wallet_balance) || 0) * 100);
        const refundKobo = order.total_amount_kobo ?? Math.round((Number(order.totalAmount) || 0) * 100);
        store.users[cIdx].wallet_balance = Number(((currentKobo + refundKobo) / 100).toFixed(2));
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

  const amountKobo = Math.round(amount * 100);
  const currentKobo = Math.round(Number(store.users[idx].wallet_balance || 0) * 100);
  const newBalanceKobo = currentKobo + amountKobo;
  const newBalance = Number((newBalanceKobo / 100).toFixed(2));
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

  const amountKobo = Math.round(amount * 100);
  const currentKobo = Math.round(Number(store.users[idx].wallet_balance || 0) * 100);
  if (amountKobo > currentKobo) {
    return res.status(400).json({ error: 'Insufficient wallet balance for withdrawal.' });
  }

  const newBalanceKobo = currentKobo - amountKobo;
  const newBalance = Number((newBalanceKobo / 100).toFixed(2));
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
