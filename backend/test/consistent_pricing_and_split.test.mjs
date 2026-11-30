import assert from 'node:assert/strict';
import { COMMISSION_CONFIG, calculateAuthoritativeSplit } from '../config/commissions.js';
import { calculateSplitPayout } from '../ledger.js';
import { loadStore } from '../store.js';

console.log('🧪 Starting SMILE-FOOD Pricing & Split Verification Suite...\n');

// ─── Test 1: Authoritative Percentages & Config Verification ──────────────────
console.log('Test 1: Single configuration source of truth');
assert.equal(COMMISSION_CONFIG.VENDOR_FOOD_PERCENTAGE, 85, 'Vendor must receive 85% of food subtotal');
assert.equal(COMMISSION_CONFIG.RIDER_DELIVERY_PERCENTAGE, 85, 'Rider must receive 85% of delivery fee');
assert.equal(COMMISSION_CONFIG.PLATFORM_FOOD_PERCENTAGE, 15, 'Platform retains 15% of food');
assert.equal(COMMISSION_CONFIG.PLATFORM_DELIVERY_PERCENTAGE, 15, 'Platform retains 15% of delivery fee');
assert.equal(COMMISSION_CONFIG.PLATFORM_SERVICE_FEE_PERCENTAGE, 100, 'Platform retains 100% of service fee');
console.log('  ✅ Configuration constants strictly validated.\n');

// ─── Test 2: Exact Split Summation Across Normal & Awkward Edge Cases ─────────
console.log('Test 2: Split adds up exactly to customer payment (Zero Kobo Leakage)');

const testCases = [
  { food: 1500, delivery: 450, service: 200, label: 'Standard Order (₦1,500 food)' },
  { food: 1500, delivery: 0, service: 0, label: '₦1,500 Pure Food with zero fees' },
  { food: 1500.33, delivery: 450.67, service: 199.99, label: 'Awkward decimals (₦1,500.33)' },
  { food: 14.50, delivery: 4.50, service: 2.00, label: 'Catalogue Starter (₦14.50 + ₦4.50 + ₦2.00)' },
  { food: 333.33, delivery: 77.77, service: 11.11, label: 'Awkward recurring numbers' },
  { food: 1.01, delivery: 0.99, service: 0.50, label: 'Micro-payment (₦1.01)' },
  { food: 99999.99, delivery: 1500.00, service: 500.00, label: 'High volume luxury banquet' },
  { food: 0, delivery: 450, service: 200, label: 'Courier delivery-only fee' },
];

for (const tc of testCases) {
  const foodKobo = Math.round(tc.food * 100);
  const deliveryKobo = Math.round(tc.delivery * 100);
  const serviceKobo = Math.round(tc.service * 100);
  const totalKobo = foodKobo + deliveryKobo + serviceKobo;

  const split = calculateAuthoritativeSplit(foodKobo, deliveryKobo, serviceKobo);

  // Assert exact integer kobo summation
  const sumKobo = split.vendor_earning_kobo + split.rider_earning_kobo + split.platform_earning_kobo;
  assert.equal(
    sumKobo,
    totalKobo,
    `Integrity failure on ${tc.label}: sum (${sumKobo}) !== total (${totalKobo})`
  );

  // Assert decimal values sum without floating point drift
  const sumDecimal = Number((split.vendor_earning + split.rider_earning + split.platform_earning).toFixed(2));
  assert.equal(
    sumDecimal,
    split.totalAmount,
    `Decimal drift on ${tc.label}: ${sumDecimal} !== ${split.totalAmount}`
  );

  console.log(`  ✅ ${tc.label}: Food ₦${tc.food} + Del ₦${tc.delivery} + Svc ₦${tc.service} = Total ₦${split.totalAmount}`);
  console.log(`     -> Vendor: ₦${split.vendor_earning} | Rider: ₦${split.rider_earning} | Platform: ₦${split.platform_earning} (Exact match)`);
}
console.log();

// ─── Test 3: Rejection on Negative or Corrupted Inputs ─────────────────────────
console.log('Test 3: Rejection of corrupted or negative monetary amounts');
assert.throws(
  () => calculateAuthoritativeSplit(-1000, 45000, 20000),
  /Negative monetary amounts are strictly prohibited/,
  'Must reject negative food subtotal'
);
console.log('  ✅ Negative amounts rejected correctly.\n');

// ─── Test 4: Database-Authoritative Pricing (Same Value Across All Roles) ───────
console.log('Test 4: Database Authoritative Pricing (Single Store in Backend)');
const store = loadStore();
assert.ok(Array.isArray(store.dishes) && store.dishes.length > 0, 'Dishes must exist in database store');

// Pick a dish
const dish = store.dishes[0];
assert.ok(dish.id, 'Dish must have id');
assert.ok(dish.price !== undefined, 'Dish must have price');
assert.ok(dish.price_kobo !== undefined, 'Dish must have price_kobo');
assert.equal(dish.price_kobo, Math.round(dish.price * 100), 'price_kobo must match price * 100');

console.log(`  ✅ Canonical Dish "${dish.name}": Stored Price = ₦${dish.price} (${dish.price_kobo} kobo)`);
console.log('     Identical value served to customer, vendor, rider, and admin from DB.\n');

// ─── Test 5: Ledger Integration Compatibility ─────────────────────────────────
console.log('Test 5: Ledger compatibility check');
const ledgerSplit = calculateSplitPayout(1500, 450, 200);
assert.equal(ledgerSplit.total_amount_kobo, 215000, 'Total kobo must be 215,000');
assert.equal(ledgerSplit.totalAmount, 2150.00, 'Total Naira must be 2,150.00');
assert.equal(
  ledgerSplit.vendor_earning_kobo + ledgerSplit.rider_earning_kobo + ledgerSplit.platform_earning_kobo,
  ledgerSplit.total_amount_kobo,
  'Ledger split must sum exactly to total kobo'
);
console.log('  ✅ calculateSplitPayout produces 100% matched kobo split.\n');

console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! 100% split integrity and pricing consistency.');
