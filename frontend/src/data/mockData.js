/**
 * SMILE FOOD - System Mock Data
 * Seed data cleared — all order-related arrays reset to empty.
 * REGIONAL_STATISTICS, HOURLY_ORDER_TREND, FAQS, and CONTACT_CHATS are retained
 * for charts and static UI sections.
 */

export const INITIAL_KPIS = {
  monthlyDelivery: {
    value: "0 orders",
    rawCount: 0,
    trend: "0%",
    isPositive: true,
    subtitle: "vs last month"
  },
  monthlyWorkHours: {
    value: "0 hours",
    rawHours: 0,
    trend: "0%",
    isPositive: true,
    subtitle: "vs last month"
  },
  earnedFunds: {
    value: "₦0.00",
    rawAmount: 0,
    trend: "0%",
    isPositive: true,
    subtitle: "net platform profit"
  }
};

// Cleared — no seed orders
export const INITIAL_WALLET_TRANSACTIONS = [];

export const REGIONAL_STATISTICS = [
  { name: "Central area", value: 52, orders: 445, color: "#079B48" },
  { name: "South-Western area", value: 15, orders: 129, color: "#D5F28A" },
  { name: "Eastern area", value: 33, orders: 283, color: "#F28C00" }
];

// Cleared — no seed orders
export const INITIAL_ORDERS = [];

// Cleared — no seed notifications
export const INITIAL_NOTIFICATIONS = [];

export const CONTACT_CHATS = [
  {
    id: "chat-1",
    name: "Rider Support",
    role: "Active Rider",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces",
    online: false,
    lastMessage: "No active deliveries.",
    lastTime: "",
    unread: 0,
    orderId: null,
    messages: []
  }
];

export const HOURLY_ORDER_TREND = [
  { time: "12 PM", orders: 42, revenue: 1420 },
  { time: "2 PM", orders: 28, revenue: 980 },
  { time: "4 PM", orders: 35, revenue: 1190 },
  { time: "6 PM", orders: 94, revenue: 3290 },
  { time: "7 PM", orders: 142, revenue: 4970 },
  { time: "8 PM", orders: 178, revenue: 6230 },
  { time: "9 PM", orders: 135, revenue: 4725 },
  { time: "10 PM", orders: 86, revenue: 3010 }
];

export const FAQS = [
  {
    q: "How does the SMILE FOOD split-payout escrow work?",
    a: "When a customer initiates an order, payment is secured in an ACID-compliant ESCROW_HOLDING ledger account. Upon successful delivery confirmed by the rider and customer, the funds are automatically split: Vendor receives 85% of food total, Rider receives 85% of delivery fee + tips, and the remaining balances settle into SMILE FOOD Platform Revenue."
  },
  {
    q: "What is the complete Order State Machine cycle?",
    a: "Orders transition sequentially through: Created → Pending_Confirmation → Accepted → Preparing → Ready_For_Pickup → Dispatched → Delivered. If an issue occurs, the order is cancelled and funds are immediately reversed through the escrow ledger."
  },
  {
    q: "How do I trigger an emergency refund or cancel an order?",
    a: "From the Orders tab or Overview table, click 'View Details' on any order and select 'Cancel & Refund Escrow'. You must specify an operational reason (e.g. kitchen outage, rider puncture). The double-entry ledger will post balanced debit/credit reversals."
  },
  {
    q: "Can I export real-time accounting and delivery reports?",
    a: "Yes! Use the 'Export PDF' button on the dashboard toolbar. It generates a high-definition PDF summary incorporating current period KPIs, regional distribution, and the complete transaction ledger."
  }
];
