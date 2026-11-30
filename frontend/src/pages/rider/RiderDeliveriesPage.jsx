import React, { useState } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

const STEP_CONFIG = {
  Ready_For_Pickup: { label: 'Ready for Pickup', bg: '#FEF5E7', text: '#E6B83E', icon: 'package' },
  Dispatched: { label: 'In Transit', bg: '#EAF8D8', text: '#079B48', icon: 'scooter' },
  Delivered: { label: 'Completed', bg: '#EAF8D8', text: '#149B57', icon: 'check-circle' },
  Cancelled: { label: 'Failed', bg: '#FDECEC', text: '#D95353', icon: 'close-circle' },
};

export const RiderDeliveriesPage = () => {
  const { orders, advanceOrderState } = useApp();
  const { displayName } = useAuth();
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  const riderOrders = orders.filter(o =>
    ['Ready_For_Pickup', 'Dispatched', 'Delivered', 'Cancelled'].includes(o.stateMachineStep)
  );

  const filtered = riderOrders.filter(d => {
    const step = d.stateMachineStep;
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Available' && step === 'Ready_For_Pickup') ||
      (statusFilter === 'Active' && step === 'Dispatched') ||
      (statusFilter === 'Completed' && step === 'Delivered') ||
      (statusFilter === 'Failed' && step === 'Cancelled');

    const matchesSearch =
      (d.customer?.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (d.orderNumber || '').toLowerCase().includes(search.toLowerCase());

    return matchesStatus && matchesSearch;
  });

  const counts = {
    All: riderOrders.length,
    Available: riderOrders.filter(d => d.stateMachineStep === 'Ready_For_Pickup').length,
    Active: riderOrders.filter(d => d.stateMachineStep === 'Dispatched').length,
    Completed: riderOrders.filter(d => d.stateMachineStep === 'Delivered').length,
    Failed: riderOrders.filter(d => d.stateMachineStep === 'Cancelled').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BackButton fallbackTo="/rider" label="Rider Hub" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
          My Deliveries
        </h1>
        <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
          Accept ready pickups, confirm drop-offs, or report delivery failures in real time.
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <IconsaxIcon name="search" size={16} color="#AAAAAA" className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search orders or customers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-[44px] pl-9 pr-4 rounded-[14px] bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] text-[14px] text-[#171917] dark:text-[#F0F5F2] placeholder-[#AAAAAA] focus:outline-none focus:border-[#079B48] transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap p-1 bg-[#F5F6F5] dark:bg-[#181F1A] rounded-[14px] border border-[#EEEEEE] dark:border-[#27332A]">
          {['All', 'Available', 'Active', 'Completed', 'Failed'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-2 rounded-[11px] text-[12px] font-bold transition-all ${
                statusFilter === status
                  ? 'bg-[#079B48] text-white shadow-sm'
                  : 'text-[#777D79] dark:text-[#8E9A92] hover:bg-white dark:hover:bg-[#202922]'
              }`}
            >
              {status}
              <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                statusFilter === status ? 'bg-white/25 text-white' : 'bg-[#EEEEEE] dark:bg-[#27332A] text-[#777D79] dark:text-[#8E9A92]'
              }`}>
                {counts[status]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Deliveries List */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <div className="text-center py-16 text-[#777D79] dark:text-[#8E9A92]">
            <IconsaxIcon name="box" size={40} color="#AAAAAA" />
            <p className="mt-3 font-semibold">No deliveries found</p>
          </div>
        )}
        {filtered.map((delivery) => {
          const statusCfg = STEP_CONFIG[delivery.stateMachineStep] || STEP_CONFIG.Delivered;
          return (
            <div key={delivery.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[20px] p-5 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: statusCfg.bg }}>
                    <IconsaxIcon name={statusCfg.icon} size={20} color={statusCfg.text} />
                  </div>
                  <div>
                    <p className="text-[14px] font-bold text-[#171917] dark:text-[#F0F5F2]">{delivery.customer?.name}</p>
                    <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92]">
                      {delivery.orderNumber} · {delivery.restaurant?.name}
                    </p>
                    <p className="text-[11px] text-[#AAAAAA] mt-0.5">{delivery.customer?.address || delivery.region}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={{ background: statusCfg.bg, color: statusCfg.text }}
                  >
                    {statusCfg.label}
                  </span>
                  <p className="text-[13px] font-extrabold text-[#171917] dark:text-[#F0F5F2] mt-1">
                    ₦{Number(delivery.rider_earning ?? delivery.split?.rider ?? delivery.deliveryFee ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {delivery.stateMachineStep === 'Ready_For_Pickup' && (
                <button
                  onClick={() => advanceOrderState(delivery.id, 'Dispatched', '', { riderName: displayName })}
                  className="w-full py-2.5 rounded-[12px] bg-[#079B48] text-white text-[13px] font-bold hover:bg-[#087F3C] transition-colors"
                >
                  Accept & Pick Up Order
                </button>
              )}

              {delivery.stateMachineStep === 'Dispatched' && (
                <div className="flex gap-2">
                  <button
                    onClick={() => advanceOrderState(delivery.id, 'Delivered', '', { riderName: displayName })}
                    className="flex-1 py-2.5 rounded-[12px] bg-[#149B57] text-white text-[13px] font-bold hover:opacity-90 transition-opacity"
                  >
                    Confirm Delivered
                  </button>
                  <button
                    onClick={() => advanceOrderState(delivery.id, 'Cancelled', 'Customer unreachable / delivery failed', { riderName: displayName })}
                    className="py-2.5 px-4 rounded-[12px] bg-[#FDECEC] text-[#D95353] text-[13px] font-bold hover:bg-[#FCD8D8] transition-colors"
                  >
                    Delivery Failed
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RiderDeliveriesPage;
