import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildLifecycleNotifications } from '../src/lib/orderNotifications.js';
import { getRoomsForSession } from '../src/lib/realtimeService.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}: ${err.message}`);
    failed++;
  }
}

console.log('\n--- 1. Tab-Isolated Auth Storage Verification ---');
test('supabaseClient configures window.sessionStorage for auth', () => {
  const src = fs.readFileSync('src/lib/supabaseClient.js', 'utf8');
  assert.match(src, /sessionStorage/);
  assert.match(src, /storageKey:\s*'smilefood_supabase_auth'/);
});

test('AuthContext uses sessionStorage (not localStorage) for smilefood_demo_user', () => {
  const src = fs.readFileSync('src/context/AuthContext.jsx', 'utf8');
  assert.equal(src.includes("localStorage.getItem('smilefood_demo_user')"), false);
  assert.equal(src.includes("localStorage.setItem('smilefood_demo_user'"), false);
  assert.equal(src.includes("localStorage.removeItem('smilefood_demo_user')"), false);
  assert.ok(src.includes("sessionStorage.getItem('smilefood_demo_user')"));
});

test('supabaseService uses sessionStorage (not localStorage) for smilefood_demo_user', () => {
  const src = fs.readFileSync('src/lib/supabaseService.js', 'utf8');
  assert.equal(src.includes("localStorage.getItem('smilefood_demo_user')"), false);
  assert.equal(src.includes("localStorage.setItem('smilefood_demo_user'"), false);
  assert.ok(src.includes("sessionStorage.getItem('smilefood_demo_user')"));
});

console.log('\n--- 2. Multi-Role Room & Lifecycle Notification Tests ---');
const sampleOrder = {
  id: 'SF-90001',
  orderNumber: '#SF-90001',
  customer: { name: 'Adeola Williams' },
  riderName: 'Tunde Bakare',
};

test('getRoomsForSession joins role and user rooms', () => {
  const vendorRooms = getRoomsForSession('vendor', 'v-123');
  assert.ok(vendorRooms.has('role:vendor'));
  assert.ok(vendorRooms.has('role:vendor:v-123'));
  assert.ok(vendorRooms.has('user:v-123'));

  const courierRooms = getRoomsForSession('courier', 'r-456');
  assert.ok(courierRooms.has('role:rider'));
  assert.ok(courierRooms.has('role:rider:r-456'));
});

test('Stage 1 (Placed) notifies Customer, Vendor, Admin', () => {
  const notifs = buildLifecycleNotifications('Placed', sampleOrder);
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer', 'vendor']);
  assert.equal(notifs.find(n => n.recipient_role === 'customer').message, 'Order #SF-90001 placed successfully.');
  assert.equal(notifs.find(n => n.recipient_role === 'vendor').message, 'New order #SF-90001 received from Adeola Williams.');
});

test('Stage 2 (Accepted / Received) notifies Customer, Admin', () => {
  const notifs = buildLifecycleNotifications('Accepted', sampleOrder);
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer']);
  assert.equal(notifs.find(n => n.recipient_role === 'customer').message, 'Restaurant has received and confirmed order #SF-90001.');
});

test('Stage 3 (Ready_For_Pickup / Processed) notifies Customer, Rider, Admin', () => {
  const notifs = buildLifecycleNotifications('Ready_For_Pickup', sampleOrder);
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer', 'rider']);
  assert.equal(notifs.find(n => n.recipient_role === 'rider').message, 'New delivery pickup available for order #SF-90001.');
});

test('Stage 4 (Dispatched / Out for Delivery) notifies Customer, Vendor, Admin', () => {
  const notifs = buildLifecycleNotifications('Dispatched', sampleOrder, { riderName: 'Tunde Bakare' });
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer', 'vendor']);
  assert.equal(notifs.find(n => n.recipient_role === 'customer').message, 'Rider Tunde Bakare is on the way with order #SF-90001.');
});

test('Stage 5 (Delivered Success) notifies Customer, Vendor, Admin with success tag', () => {
  const notifs = buildLifecycleNotifications('Delivered', sampleOrder);
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer', 'vendor']);
  notifs.forEach(n => {
    assert.equal(n.status_tag, 'success');
    assert.equal(n.message, 'Order #SF-90001 has been delivered successfully.');
  });
});

test('Stage 6 (Delivered Failure / Cancelled) notifies Customer, Vendor, Admin with error tag', () => {
  const notifs = buildLifecycleNotifications('Cancelled', sampleOrder, { cancelReason: 'Customer unreachable' });
  const roles = notifs.map(n => n.recipient_role).sort();
  assert.deepEqual(roles, ['admin', 'customer', 'vendor']);
  notifs.forEach(n => {
    assert.equal(n.status_tag, 'error');
    assert.equal(n.message, 'Delivery failed for order #SF-90001: Customer unreachable.');
  });
});

console.log(`\n========================================`);
console.log(`Realtime & Auth Tests: ${passed} Passed, ${failed} Failed`);
console.log(`========================================\n`);

if (failed > 0) process.exit(1);
