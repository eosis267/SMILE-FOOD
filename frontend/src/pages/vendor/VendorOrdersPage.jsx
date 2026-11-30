import React, { useState } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';

const STEP_CONFIG = {
  Created: { bg: '#FEF5E7', text: '#E6B83E', icon: 'clock', label: 'Pending' },
  Pending_Confirmation: { bg: '#FEF5E7', text: '#E6B83E', icon: 'clock', label: 'Pending' },
  Accepted: { bg: '#EAF8D8', text: '#079B48', icon: 'check-circle', label: 'Processing' },
  Preparing: { bg: '#FEF5E7', text: '#F28C00', icon: 'clock', label: 'Preparing' },
  Ready_For_Pickup: { bg: '#EAF8D8', text: '#087F3C', icon: 'check-circle', label: 'Ready' },
  Dispatched: { bg: '#EAF8D8', text: '#079B48', icon: 'scooter', label: 'In Transit' },
  Delivered: { bg: '#EAF8D8', text: '#149B57', icon: 'check-circle', label: 'Completed' },
  Cancelled: { bg: '#FDECEC', text: '#D95353', icon: 'close-circle', label: 'Failed' },
};

export const VendorOrdersPage = () => {
  const { orders, advanceOrderState } = useApp();
  const [statusFilter, setStatusFilter] = useState('All');
  const [expanded, setExpanded] = useState(null);

  const matchesFilter = (order) => {
    if (statusFilter === 'All') return true;
    const step = order.stateMachineStep;
    if (statusFilter === 'New') return step === 'Created' || step === 'Pending_Confirmation';
    if (statusFilter === 'Processing') return step === 'Accepted' || step === 'Preparing';
    if (statusFilter === 'Ready') return step === 'Ready_For_Pickup';
    if (statusFilter === 'Completed') return step === 'Delivered';
    if (statusFilter === 'Failed') return step === 'Cancelled';
    return true;
  };

  const filtered = orders.filter(matchesFilter);

  const counts = {
    All: orders.length,
    New: orders.filter(o => ['Created', 'Pending_Confirmation'].includes(o.stateMachineStep)).length,
    Processing: orders.filter(o => ['Accepted', 'Preparing'].includes(o.stateMachineStep)).length,
    Ready: orders.filter(o => o.stateMachineStep === 'Ready_For_Pickup').length,
    Completed: orders.filter(o => o.stateMachineStep === 'Delivered').length,
    Failed: orders.filter(o => o.stateMachineStep === 'Cancelled').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BackButton fallbackTo="/vendor" label="Kitchen Dashboard" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
          Kitchen Orders
        </h1>
        <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
          Accept incoming orders, mark as preparing/ready, and sync live with riders & customers.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap p-1 bg-[#F5F6F5] dark:bg-[#181F1A] rounded-[16px] border border-[#EEEEEE] dark:border-[#27332A]">
        {['All', 'New', 'Processing', 'Ready', 'Completed', 'Failed'].map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-2 rounded-[12px] text-[12px] font-bold transition-all flex items-center gap-1.5 ${
              statusFilter === status
                ? 'bg-[#079B48] text-white shadow-sm'
                : 'text-[#777D79] dark:text-[#8E9A92] hover:bg-white dark:hover:bg-[#202922]'
            }`}
          >
            {status}
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
              statusFilter === status ? 'bg-white/25 text-white' : 'bg-[#EEEEEE] dark:bg-[#27332A] text-[#777D79]'
            }`}>
              {counts[status]}
            </span>
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="space-y-3">
        {filtered.map((order) => {
          const cfg = STEP_CONFIG[order.stateMachineStep] || STEP_CONFIG.Delivered;
          const isExpanded = expanded === order.id;
          const step = order.stateMachineStep;
          const canReject = ['Created', 'Pending_Confirmation', 'Accepted', 'Preparing'].includes(step);

          return (
            <div key={order.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[20px] overflow-hidden hover:shadow-md transition-shadow">
              <button
                onClick={() => setExpanded(isExpanded ? null : order.id)}
                className="w-full p-5 flex items-center gap-4 text-left"
              >
                <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: cfg.bg }}>
                  <IconsaxIcon name={cfg.icon} size={20} color={cfg.text} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-[14px] font-bold text-[#171917] dark:text-[#F0F5F2]">{order.customer?.name || 'Customer'}</p>
                    <span className="text-[11px] text-[#AAAAAA] font-mono">{order.orderNumber}</span>
                  </div>
                  <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92] truncate">
                    {(order.items || []).map(i => `${i.name} x${i.qty || i.quantity || 1}`).join(', ')}
                  </p>
                  <p className="text-[11px] text-[#AAAAAA] mt-0.5">{order.timestamp}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2]">₦{(Number(order.totalAmount || 0) * 100).toLocaleString()}</p>
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold" style={{ background: cfg.bg, color: cfg.text }}>
                    {cfg.label}
                  </span>
                </div>
                <IconsaxIcon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="#AAAAAA" />
              </button>

              {isExpanded && (
                <div className="px-5 pb-5 pt-0 border-t border-[#EEEEEE] dark:border-[#27332A]">
                  <div className="pt-4 space-y-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#AAAAAA] mb-1.5">Items Ordered</p>
                      <div className="space-y-1">
                        {(order.items || []).map((item, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#079B48] shrink-0" />
                            <span className="text-[13px] text-[#171917] dark:text-[#F0F5F2]">
                              {item.name} × {item.qty || item.quantity || 1}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[12px]">
                      <div>
                        <span className="text-[#777D79] dark:text-[#8E9A92]">Payment Ref: </span>
                        <span className="font-mono font-bold text-[#171917] dark:text-[#F0F5F2]">{order.paymentRef || 'Escrow Locked'}</span>
                      </div>
                      {order.cancelReason && (
                        <span className="text-[#D95353] font-semibold">{order.cancelReason}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {(step === 'Created' || step === 'Pending_Confirmation') && (
                        <button
                          onClick={() => advanceOrderState(order.id, 'Accepted')}
                          className="flex-1 py-2.5 px-4 rounded-[12px] bg-[#079B48] text-white text-[13px] font-bold hover:bg-[#087F3C] transition-colors"
                        >
                          Accept & Confirm Order
                        </button>
                      )}
                      {step === 'Accepted' && (
                        <button
                          onClick={() => advanceOrderState(order.id, 'Preparing')}
                          className="flex-1 py-2.5 px-4 rounded-[12px] bg-[#F28C00] text-white text-[13px] font-bold hover:opacity-90 transition-opacity"
                        >
                          Start Preparing
                        </button>
                      )}
                      {step === 'Preparing' && (
                        <button
                          onClick={() => advanceOrderState(order.id, 'Ready_For_Pickup')}
                          className="flex-1 py-2.5 px-4 rounded-[12px] bg-[#079B48] text-white text-[13px] font-bold hover:bg-[#087F3C] transition-colors"
                        >
                          Mark as Ready for Pickup
                        </button>
                      )}
                      {canReject && (
                        <button
                          onClick={() => advanceOrderState(order.id, 'Cancelled', 'Rejected by restaurant')}
                          className="py-2.5 px-4 rounded-[12px] bg-[#FDECEC] text-[#D95353] text-[13px] font-bold hover:bg-[#FCD8D8] transition-colors"
                        >
                          Reject Order
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default VendorOrdersPage;
