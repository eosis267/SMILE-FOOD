/**
 * SMILE FOOD — Multi-Role Order Lifecycle Notification Generator
 * Produces persistent, role-targeted notification payloads for every stage
 * of the order lifecycle.
 */

export function buildLifecycleNotifications(stage, order, extra = {}) {
  const orderNum = String(order?.orderNumber || order?.id || 'SF-0000').replace(/^#/, '');
  const orderId = order?.id || `#${orderNum}`;
  const customerName = order?.customer?.name || order?.customerName || 'Customer';
  const riderName = extra.riderName || order?.riderName || 'Courier';
  const reason = extra.cancelReason || order?.cancelReason || 'Operational reason';
  const now = new Date().toISOString();
  const baseTs = Date.now();

  const makeNotif = (recipientRole, title, message, statusTag = 'info', type = 'order') => ({
    id: `notif-${baseTs}-${recipientRole}-${Math.random().toString(36).slice(2, 7)}`,
    recipient_id: null,
    recipient_role: recipientRole,
    order_id: orderId,
    type,
    title,
    message,
    description: message,
    status_tag: statusTag,
    is_read: false,
    read: false,
    time: 'Just now',
    created_at: now,
  });

  switch (stage) {
    case 'Placed':
    case 'Created':
    case 'Pending_Confirmation':
      return [
        makeNotif('customer', `Order #${orderNum} Placed`, `Order #${orderNum} placed successfully.`, 'success'),
        makeNotif('vendor', `New Order #${orderNum}`, `New order #${orderNum} received from ${customerName}.`, 'info'),
        makeNotif('admin', `New Order #${orderNum}`, `New order #${orderNum} received from ${customerName}.`, 'info'),
      ];

    case 'Accepted':
      return [
        makeNotif('customer', `Order #${orderNum} Confirmed`, `Restaurant has received and confirmed order #${orderNum}.`, 'info'),
        makeNotif('admin', `Order #${orderNum} Received`, `Restaurant has received and confirmed order #${orderNum}.`, 'info'),
      ];

    case 'Preparing':
      return [
        makeNotif('customer', `Preparing Order #${orderNum}`, `Restaurant is preparing your order #${orderNum}.`, 'info'),
        makeNotif('admin', `Order #${orderNum} Preparing`, `Vendor started preparing order #${orderNum}.`, 'info'),
      ];

    case 'Ready_For_Pickup':
      return [
        makeNotif('customer', `Order #${orderNum} Ready`, `Your order #${orderNum} is processed and ready for dispatch.`, 'warning'),
        makeNotif('rider', `Pickup Available #${orderNum}`, `New delivery pickup available for order #${orderNum}.`, 'warning'),
        makeNotif('admin', `Order #${orderNum} Processed`, `Your order #${orderNum} is processed and ready for dispatch.`, 'warning'),
      ];

    case 'Dispatched':
      return [
        makeNotif('customer', `Order #${orderNum} Out for Delivery`, `Rider ${riderName} is on the way with order #${orderNum}.`, 'info'),
        makeNotif('vendor', `Order #${orderNum} Picked Up`, `Rider ${riderName} is on the way with order #${orderNum}.`, 'info'),
        makeNotif('admin', `Order #${orderNum} In Transit`, `Rider ${riderName} is on the way with order #${orderNum}.`, 'info'),
      ];

    case 'Delivered':
      return [
        makeNotif('customer', `Order #${orderNum} Delivered`, `Order #${orderNum} has been delivered successfully.`, 'success'),
        makeNotif('vendor', `Order #${orderNum} Delivered`, `Order #${orderNum} has been delivered successfully.`, 'success'),
        makeNotif('admin', `Order #${orderNum} Delivered`, `Order #${orderNum} has been delivered successfully.`, 'success'),
      ];

    case 'Cancelled':
      return [
        makeNotif('customer', `Delivery Failed #${orderNum}`, `Delivery failed for order #${orderNum}: ${reason}.`, 'error'),
        makeNotif('vendor', `Delivery Failed #${orderNum}`, `Delivery failed for order #${orderNum}: ${reason}.`, 'error'),
        makeNotif('admin', `Delivery Failed #${orderNum}`, `Delivery failed for order #${orderNum}: ${reason}.`, 'error'),
      ];

    default:
      return [];
  }
}
