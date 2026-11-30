export const VALID_TRANSITIONS = {
  Created: ['Pending_Confirmation', 'Accepted', 'Cancelled'],
  Pending_Confirmation: ['Accepted', 'Cancelled'],
  Accepted: ['Preparing', 'Cancelled'],
  Preparing: ['Ready_For_Pickup', 'Cancelled'],
  Ready_For_Pickup: ['Dispatched', 'Cancelled'],
  Dispatched: ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

export function mapStepToStatus(step) {
  switch (step) {
    case 'Delivered':
      return 'Completed';
    case 'Cancelled':
      return 'Failed';
    case 'Dispatched':
      return 'In Transit';
    case 'Accepted':
    case 'Preparing':
    case 'Ready_For_Pickup':
      return 'Processing';
    default:
      return 'Pending';
  }
}

export function calculateSplitPayout(foodSubtotal, deliveryFee, serviceFee) {
  const food = Number(foodSubtotal) || 0;
  const delivery = Number(deliveryFee) || 0;
  const service = Number(serviceFee) || 0;
  const vendor = Number((food * 0.85).toFixed(2));
  const rider = Number((delivery * 0.85).toFixed(2));
  const total = Number((food + delivery + service).toFixed(2));
  const platform = Number((total - vendor - rider).toFixed(2));
  return { vendor, rider, platform, total };
}

export function createLedgerEntry(order, eventType) {
  const timestamp = new Date().toISOString();
  const baseId = `LED-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const total = Number(order.totalAmount || 0);
  const split = order.split || calculateSplitPayout(order.foodSubtotal, order.deliveryFee, order.serviceFee);

  if (eventType === 'PAYMENT_VERIFIED') {
    return [
      {
        id: `${baseId}-DR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'CUSTOMER_PAYMENT_GATEWAY',
        type: 'DEBIT',
        amount: total,
        description: `Payment authorized for ${order.orderNumber} (${order.paymentMethod || 'Card'})`,
        timestamp,
      },
      {
        id: `${baseId}-CR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'ESCROW_HOLDING',
        type: 'CREDIT',
        amount: total,
        description: `Funds locked in escrow for ${order.orderNumber}`,
        timestamp,
      },
    ];
  }

  if (eventType === 'DELIVERED') {
    return [
      {
        id: `${baseId}-ESC-DR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'ESCROW_HOLDING',
        type: 'DEBIT',
        amount: total,
        description: `Escrow released for delivered order ${order.orderNumber}`,
        timestamp,
      },
      {
        id: `${baseId}-VND-CR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'VENDOR_PAYABLE',
        type: 'CREDIT',
        amount: split.vendor,
        description: `Vendor 85% settlement for ${order.orderNumber}`,
        timestamp,
      },
      {
        id: `${baseId}-RDR-CR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'RIDER_PAYABLE',
        type: 'CREDIT',
        amount: split.rider,
        description: `Rider 85% delivery settlement for ${order.orderNumber}`,
        timestamp,
      },
      {
        id: `${baseId}-PLT-CR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'PLATFORM_REVENUE',
        type: 'CREDIT',
        amount: split.platform,
        description: `Platform commission for ${order.orderNumber}`,
        timestamp,
      },
    ];
  }

  if (eventType === 'CANCELLED') {
    return [
      {
        id: `${baseId}-REV-DR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'ESCROW_HOLDING',
        type: 'DEBIT',
        amount: total,
        description: `Escrow reversed for cancelled order ${order.orderNumber}`,
        timestamp,
      },
      {
        id: `${baseId}-REV-CR`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        account: 'CUSTOMER_REFUND',
        type: 'CREDIT',
        amount: total,
        description: `Full refund issued for ${order.orderNumber}`,
        timestamp,
      },
    ];
  }

  return [];
}

export function buildLifecycleNotifications(stage, order, extra = {}) {
  const orderNumber = order.orderNumber || `#${order.id}`;
  const customerName = order.customer?.name || 'Customer';
  const riderName = extra.riderName || order.riderName || 'Assigned Rider';
  const reason = extra.cancelReason || order.cancelReason || 'Operational reason';
  const nowIso = new Date().toISOString();
  const baseId = `notif-${order.id}-${stage}-${Date.now()}`;

  switch (stage) {
    case 'Placed':
    case 'Created':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Placed`,
          message: `Order ${orderNumber} placed successfully.`,
          status_tag: 'success',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-vend`,
          recipient_id: order.vendor_id || null,
          recipient_role: 'vendor',
          order_id: order.id,
          type: 'order',
          title: `New Order ${orderNumber}`,
          message: `New order ${orderNumber} received from ${customerName}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'order',
          title: `New Order ${orderNumber}`,
          message: `New order ${orderNumber} received from ${customerName}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Accepted':
    case 'Received':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Confirmed`,
          message: `Restaurant has received and confirmed order ${orderNumber}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Confirmed`,
          message: `Vendor confirmed order ${orderNumber}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Preparing':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Preparing ${orderNumber}`,
          message: `Your order ${orderNumber} is now being prepared.`,
          status_tag: 'warning',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Ready_For_Pickup':
    case 'Processed':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Ready`,
          message: `Your order ${orderNumber} is processed and ready for dispatch.`,
          status_tag: 'warning',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-rdr`,
          recipient_id: order.rider_id || null,
          recipient_role: 'rider',
          order_id: order.id,
          type: 'order',
          title: `Pickup Available: ${orderNumber}`,
          message: `New delivery pickup available for order ${orderNumber}.`,
          status_tag: 'warning',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Ready`,
          message: `Order ${orderNumber} is ready for rider pickup.`,
          status_tag: 'warning',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Dispatched':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Out for Delivery: ${orderNumber}`,
          message: `Rider ${riderName} is on the way with order ${orderNumber}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-vend`,
          recipient_id: order.vendor_id || null,
          recipient_role: 'vendor',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Picked Up`,
          message: `Rider ${riderName} picked up order ${orderNumber}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} In Transit`,
          message: `Rider ${riderName} is en route with order ${orderNumber}.`,
          status_tag: 'info',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Delivered':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'payment',
          title: `Order ${orderNumber} Delivered`,
          message: `Order ${orderNumber} has been delivered successfully.`,
          status_tag: 'success',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-vend`,
          recipient_id: order.vendor_id || null,
          recipient_role: 'vendor',
          order_id: order.id,
          type: 'payment',
          title: `Order ${orderNumber} Delivered`,
          message: `Order ${orderNumber} has been delivered successfully.`,
          status_tag: 'success',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'payment',
          title: `Order ${orderNumber} Delivered`,
          message: `Order ${orderNumber} has been delivered successfully.`,
          status_tag: 'success',
          is_read: false,
          created_at: nowIso,
        },
      ];

    case 'Cancelled':
      return [
        {
          id: `${baseId}-cust`,
          recipient_id: order.customer_id || null,
          recipient_role: 'customer',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Failed/Cancelled`,
          message: `Delivery failed for order ${orderNumber}: ${reason}.`,
          status_tag: 'error',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-vend`,
          recipient_id: order.vendor_id || null,
          recipient_role: 'vendor',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Failed/Cancelled`,
          message: `Delivery failed for order ${orderNumber}: ${reason}.`,
          status_tag: 'error',
          is_read: false,
          created_at: nowIso,
        },
        {
          id: `${baseId}-adm`,
          recipient_id: null,
          recipient_role: 'admin',
          order_id: order.id,
          type: 'order',
          title: `Order ${orderNumber} Failed/Cancelled`,
          message: `Delivery failed for order ${orderNumber}: ${reason}.`,
          status_tag: 'error',
          is_read: false,
          created_at: nowIso,
        },
      ];

    default:
      return [];
  }
}
