/**
 * SMILE FOOD - Authoritative Platform Commission & Split Configuration
 * Single source of truth for all earning calculations across the application.
 *
 * Rules:
 * - Vendor earns 85% of food subtotal
 * - Rider earns 85% of delivery fee
 * - Platform earns 15% of food subtotal + 15% of delivery fee + 100% of service fee
 *
 * All financial splits MUST be computed using integer kobo (1 Naira = 100 kobo).
 */

export const COMMISSION_CONFIG = {
  VENDOR_FOOD_PERCENTAGE: 85,
  PLATFORM_FOOD_PERCENTAGE: 15,
  RIDER_DELIVERY_PERCENTAGE: 85,
  PLATFORM_DELIVERY_PERCENTAGE: 15,
  PLATFORM_SERVICE_FEE_PERCENTAGE: 100,
};

/**
 * Calculates exact split earnings using integer kobo arithmetic.
 * Ensures vendor_earning_kobo + rider_earning_kobo + platform_earning_kobo === total_amount_kobo.
 * Rejects the calculation if any discrepancy occurs.
 *
 * @param {number} foodSubtotalKobo - integer kobo
 * @param {number} deliveryFeeKobo - integer kobo
 * @param {number} serviceFeeKobo - integer kobo
 * @returns {{ vendor_earning_kobo: number, rider_earning_kobo: number, platform_earning_kobo: number, total_amount_kobo: number, vendor_earning: number, rider_earning: number, platform_earning: number, totalAmount: number }}
 */
export function calculateAuthoritativeSplit(foodSubtotalKobo, deliveryFeeKobo, serviceFeeKobo) {
  const foodKobo = Math.round(Number(foodSubtotalKobo) || 0);
  const deliveryKobo = Math.round(Number(deliveryFeeKobo) || 0);
  const serviceKobo = Math.round(Number(serviceFeeKobo) || 0);

  if (foodKobo < 0 || deliveryKobo < 0 || serviceKobo < 0) {
    throw new Error('Negative monetary amounts are strictly prohibited.');
  }

  const totalKobo = foodKobo + deliveryKobo + serviceKobo;

  // Split calculations in integer kobo
  const vendorKobo = Math.round((foodKobo * COMMISSION_CONFIG.VENDOR_FOOD_PERCENTAGE) / 100);
  const riderKobo = Math.round((deliveryKobo * COMMISSION_CONFIG.RIDER_DELIVERY_PERCENTAGE) / 100);

  // Platform earns the exact remainder to prevent any floating-point or kobo leak
  const platformKobo = totalKobo - vendorKobo - riderKobo;

  // Safety check: The three amounts must add up exactly to what the customer paid.
  if (vendorKobo + riderKobo + platformKobo !== totalKobo) {
    throw new Error(`Split sum mismatch: vendor(${vendorKobo}) + rider(${riderKobo}) + platform(${platformKobo}) !== total(${totalKobo})`);
  }

  if (vendorKobo < 0 || riderKobo < 0 || platformKobo < 0) {
    throw new Error(`Invalid negative split resulting from inputs: vendor=${vendorKobo}, rider=${riderKobo}, platform=${platformKobo}`);
  }

  return {
    vendor_earning_kobo: vendorKobo,
    rider_earning_kobo: riderKobo,
    platform_earning_kobo: platformKobo,
    total_amount_kobo: totalKobo,
    // Formatted fixed-precision decimal values for UI/APIs
    vendor_earning: Number((vendorKobo / 100).toFixed(2)),
    rider_earning: Number((riderKobo / 100).toFixed(2)),
    platform_earning: Number((platformKobo / 100).toFixed(2)),
    totalAmount: Number((totalKobo / 100).toFixed(2)),
    // Backwards-compatible split object
    split: {
      vendor: Number((vendorKobo / 100).toFixed(2)),
      rider: Number((riderKobo / 100).toFixed(2)),
      platform: Number((platformKobo / 100).toFixed(2)),
    },
  };
}
