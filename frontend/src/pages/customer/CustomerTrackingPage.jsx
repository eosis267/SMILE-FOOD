import React from 'react';
import { Link } from 'react-router-dom';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { downloadOrderReceipt } from '../../lib/receiptGenerator';

const STATUS_STEPS = [
  { key: 'Created', label: 'Order Placed', desc: 'Payment verified & escrow locked' },
  { key: 'Accepted', label: 'Order Received', desc: 'Restaurant confirmed order' },
  { key: 'Preparing', label: 'Preparing', desc: 'Fresh cooking in progress' },
  { key: 'Ready_For_Pickup', label: 'Processed', desc: 'Ready for rider pickup' },
  { key: 'Dispatched', label: 'Out for Delivery', desc: 'Rider on the way' },
  { key: 'Delivered', label: 'Delivered', desc: 'Escrow released & settled' }
];

const STEP_INDEX_MAP = {
  Created: 0,
  Pending_Confirmation: 0,
  Accepted: 1,
  Preparing: 2,
  Ready_For_Pickup: 3,
  Dispatched: 4,
  Delivered: 5,
  Cancelled: -1,
};

export const CustomerTrackingPage = () => {
  const { orders, advanceOrderState, showToast } = useApp();
  const { user } = useAuth();

  const activeOrder = orders[0] || null;

  if (!activeOrder) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <BackButton fallbackTo="/customer" label="Explore Dishes" />
          </div>
          <h2 className="text-[24px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            Live Order Tracking
          </h2>
        </div>
        <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[32px]">
          <div className="w-16 h-16 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center">
            <IconsaxIcon name="scooter" size={28} color="#079B48" />
          </div>
          <div className="text-center">
            <p className="text-[18px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
              No active order
            </p>
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92] mt-1 max-w-xs">
              Place an order from any restaurant to track its live preparation and delivery status here.
            </p>
          </div>
          <Link
            to="/customer/explore"
            className="mt-2 px-6 py-2.5 rounded-full bg-[#079B48] text-white text-[13px] font-bold hover:bg-[#087F3C] transition-colors"
          >
            Explore Restaurants
          </Link>
        </div>
      </div>
    );
  }

  const currentStepIdx = STEP_INDEX_MAP[activeOrder.stateMachineStep] ?? 0;
  const isCancelled = activeOrder.stateMachineStep === 'Cancelled';

  const cancelActiveOrder = () => {
    if (currentStepIdx >= 4) {
      showToast('Cannot cancel order after dispatch. Please contact live customer support.', 'error');
      return;
    }
    advanceOrderState(activeOrder.id, 'Cancelled', 'Cancelled by customer');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <BackButton fallbackTo="/customer" label="Explore Dishes" />
          </div>
          <h2 className="text-[24px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            Live Order Tracking
          </h2>
          <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">
            Active order {activeOrder.orderNumber} from {activeOrder.restaurant?.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              downloadOrderReceipt(activeOrder, user);
              showToast(`Receipt for ${activeOrder.orderNumber} downloaded!`, 'success');
            }}
            className="px-4 py-2 rounded-full border border-[#EEEEEE] dark:border-[#27332A] text-[#171917] dark:text-[#F0F5F2] hover:bg-[#F5F6F5] dark:hover:bg-[#202922] text-[12px] font-bold shadow-sm transition-all flex items-center gap-1.5"
          >
            <IconsaxIcon name="receipt" size={14} color="#079B48" />
            <span>Receipt</span>
          </button>
          {!isCancelled && currentStepIdx < 4 && (
            <button
              onClick={cancelActiveOrder}
              className="px-4 py-2 rounded-full bg-[#FDECEC] text-[#D95353] text-[12px] font-bold hover:bg-[#FCD8D8]"
            >
              Cancel Order
            </button>
          )}
        </div>
      </div>

      {/* Hero Delivery Status Card */}
      <div className="smile-card p-6 sm:p-7 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[32px] space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#EEEEEE] dark:border-[#27332A]">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#079B48] dark:text-[#D5F28A] block mb-1">
              {isCancelled ? 'Order Status' : 'Estimated Delivery'}
            </span>
            <div className="text-[28px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
              {isCancelled
                ? 'Delivery Failed / Cancelled'
                : currentStepIdx === 5
                ? 'Arrived!'
                : currentStepIdx === 4
                ? '8 – 12 mins'
                : '18 – 25 mins'}
            </div>
            {isCancelled && activeOrder.cancelReason && (
              <p className="text-[13px] font-semibold text-[#D95353] mt-1">{activeOrder.cancelReason}</p>
            )}
          </div>
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
            isCancelled ? 'bg-[#FDECEC] text-[#D95353]' : 'bg-[#EAF8D8] text-[#079B48]'
          }`}>
            <IconsaxIcon
              name={isCancelled ? 'close-circle' : currentStepIdx >= 4 ? 'scooter' : 'shop'}
              size={26}
              color={isCancelled ? '#D95353' : '#079B48'}
            />
          </div>
        </div>

        {/* Multi-step Progression Machine Stepper */}
        <div className="space-y-4">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">
            Lifecycle Progression (Live Sync)
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {STATUS_STEPS.map((step, idx) => {
              const isPast = !isCancelled && idx < currentStepIdx;
              const isCurrent = !isCancelled && idx === currentStepIdx;
              return (
                <div
                  key={step.key}
                  className={`p-3 rounded-2xl border transition-all ${
                    isCurrent
                      ? 'bg-[#EAF8D8] dark:bg-[#14301C] border-[#079B48] text-[#079B48]'
                      : isPast
                      ? 'bg-white dark:bg-[#181F1A] border-[#D5F28A] text-[#149B57]'
                      : 'bg-[#F5F6F5] dark:bg-[#202922] border-transparent text-[#777D79] opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-extrabold font-mono">0{idx + 1}</span>
                    {isPast && <IconsaxIcon name="check" size={12} color="#149B57" />}
                    {isCurrent && <span className="w-2 h-2 rounded-full bg-[#079B48] animate-ping" />}
                  </div>
                  <p className="font-bold text-[12px] leading-tight mb-0.5">{step.label}</p>
                  <p className="text-[10px] leading-tight opacity-80">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Courier & Route Map Preview Card */}
        <div className="p-4 rounded-2xl bg-[#F5F6F5] dark:bg-[#202922] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#079B48] text-white flex items-center justify-center font-bold">
              {(activeOrder.riderName || 'Tunde Bakare').split(' ').map(w => w[0]).join('').slice(0, 2)}
            </div>
            <div>
              <p className="font-bold text-[14px] text-[#171917] dark:text-[#F0F5F2]">
                {activeOrder.riderName || 'Tunde Bakare'}
              </p>
              <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92]">Fleet Rider · Bajaj Pulsar (LAG-482-XA)</p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#F28C00] font-bold mt-0.5">
                <span className="flex items-center gap-1">
                  <IconsaxIcon name="star" size={13} color="#F28C00" />
                  <span>4.9 Rating</span>
                </span>
                <span>· 420+ Deliveries</span>
              </div>
            </div>
          </div>

          <button
            onClick={() => showToast('Calling courier rider (+234 802 334 5566)...', 'info')}
            className="px-4 py-2.5 rounded-full bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] text-[12px] font-bold text-[#171917] dark:text-[#F0F5F2] hover:border-[#079B48] transition-colors flex items-center justify-center gap-2 self-start sm:self-auto"
          >
            <IconsaxIcon name="mobile" size={15} color="#079B48" />
            <span>Call Driver</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomerTrackingPage;
