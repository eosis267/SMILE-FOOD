import React, { useState } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

export const RiderDashboard = () => {
  const { orders, advanceOrderState, showToast } = useApp();
  const { displayName } = useAuth();
  const [isOnline, setIsOnline] = useState(true);

  const availablePickups = orders.filter(o => o.stateMachineStep === 'Ready_For_Pickup');
  const activeDeliveries = orders.filter(o => o.stateMachineStep === 'Dispatched');
  const completedDeliveries = orders.filter(o => o.stateMachineStep === 'Delivered');

  const activeOrder = activeDeliveries[0] || availablePickups[0] || null;
  const isPickedUp = activeOrder?.stateMachineStep === 'Dispatched';

  const totalRiderEarnings = completedDeliveries.reduce(
    (sum, o) => sum + Number(o.rider_earning ?? o.split?.rider ?? o.deliveryFee ?? 0),
    0
  );

  const todaysStats = [
    { label: 'Deliveries Done', value: String(completedDeliveries.length), icon: 'check-circle', color: '#079B48', bg: '#EAF8D8' },
    { label: "Today's Earnings", value: `₦${totalRiderEarnings.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`, icon: 'wallet', color: '#087F3C', bg: '#D5F8E0' },
    { label: 'Ready Pickups', value: String(availablePickups.length), icon: 'package', color: '#E6B83E', bg: '#FEF5E7' },
    { label: 'In Transit', value: String(activeDeliveries.length), icon: 'scooter', color: '#079B48', bg: '#EAF8D8' },
  ];

  const handleToggleOnline = () => {
    setIsOnline(prev => {
      showToast(prev ? 'You are now offline — no new orders' : 'You are back online and accepting orders!', prev ? 'warning' : 'success');
      return !prev;
    });
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
            Rider Hub
          </h1>
          <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
            Welcome back, {displayName.split(' ')[0]}. Let's get rolling!
          </p>
        </div>

        <button
          onClick={handleToggleOnline}
          className={`flex items-center gap-2.5 px-5 py-2.5 rounded-full text-[14px] font-bold transition-all shadow-sm active:scale-95 ${
            isOnline
              ? 'bg-[#079B48] text-white shadow-[#079B48]/25'
              : 'bg-[#EEE] text-[#777D79] dark:bg-[#202922] dark:text-[#8E9A92]'
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-[#D5F28A] animate-pulse' : 'bg-[#AAAAAA]'}`} />
          {isOnline ? 'Online — Accepting Orders' : 'Offline'}
        </button>
      </div>

      {/* Today Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {todaysStats.map((stat) => (
          <div key={stat.label} className="bg-white dark:bg-[#181F1A] rounded-[20px] border border-[#EEEEEE] dark:border-[#27332A] p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0" style={{ background: stat.bg }}>
              <IconsaxIcon name={stat.icon} size={20} color={stat.color} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#777D79] dark:text-[#8E9A92] truncate">{stat.label}</p>
              <p className="text-[18px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] leading-tight">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Active / Available Delivery Card */}
      {isOnline && activeOrder && (
        <div className="bg-gradient-to-br from-[#079B48] to-[#038B5C] rounded-[24px] p-6 text-white shadow-xl shadow-[#079B48]/20 relative overflow-hidden">
          <div className="absolute -right-12 -bottom-12 w-48 h-48 rounded-full bg-white/5 blur-2xl pointer-events-none" />
          <div className="absolute -left-8 -top-8 w-36 h-36 rounded-full bg-[#D5F28A]/10 blur-xl pointer-events-none" />

          <div className="flex items-start justify-between mb-5 relative">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D5F28A] mb-1 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D5F28A] animate-pulse" />
                {isPickedUp ? 'Out for Delivery (In Transit)' : 'Ready for Pickup'}
              </span>
              <h2 className="text-[20px] font-extrabold font-['Outfit']">{activeOrder.orderNumber}</h2>
              <p className="text-[13px] text-white/85 mt-0.5">
                {activeOrder.restaurant?.name} → {activeOrder.customer?.name}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-white/70 mb-0.5">Payout</p>
              <p className="text-[22px] font-extrabold font-['Outfit']">
                ₦{Number(activeOrder.rider_earning ?? activeOrder.split?.rider ?? activeOrder.deliveryFee ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-4 mb-4 space-y-1.5 relative">
            <div className="flex items-center gap-2">
              <IconsaxIcon name="orders" size={14} color="#D5F28A" />
              <span className="text-[12px] text-white/90">
                {(activeOrder.items || []).map(i => `${i.name} x${i.qty || i.quantity || 1}`).join(', ')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <IconsaxIcon name="scooter" size={14} color="#D5F28A" />
              <span className="text-[12px] text-white/90">{activeOrder.customer?.address || activeOrder.region}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 relative">
            {!isPickedUp ? (
              <button
                onClick={() => advanceOrderState(activeOrder.id, 'Dispatched', '', { riderName: displayName })}
                className="flex-1 py-3 rounded-[14px] bg-white text-[#079B48] text-[14px] font-extrabold hover:bg-[#EAF8D8] transition-all active:scale-[0.98] shadow-md flex items-center justify-center gap-2"
              >
                <IconsaxIcon name="arrow-right" size={18} color="#079B48" />
                Accept & Confirm Pickup
              </button>
            ) : (
              <>
                <button
                  onClick={() => advanceOrderState(activeOrder.id, 'Delivered', '', { riderName: displayName })}
                  className="flex-1 py-3 rounded-[14px] bg-white text-[#149B57] text-[14px] font-extrabold hover:bg-[#EAF8D8] transition-all active:scale-[0.98] shadow-md flex items-center justify-center gap-2"
                >
                  <IconsaxIcon name="tick-circle" size={18} color="#149B57" />
                  Confirm Delivered
                </button>
                <button
                  onClick={() => advanceOrderState(activeOrder.id, 'Cancelled', 'Customer unreachable / delivery failed', { riderName: displayName })}
                  className="py-3 px-5 rounded-[14px] bg-[#D95353] text-white text-[13px] font-bold hover:bg-[#C04343] transition-all"
                >
                  Report Failure
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {isOnline && !activeOrder && (
        <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center mx-auto mb-3">
            <IconsaxIcon name="scooter" size={28} color="#079B48" />
          </div>
          <p className="text-[15px] font-bold text-[#171917] dark:text-[#F0F5F2]">No active pickups right now</p>
          <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92] mt-1">
            You will receive a real-time alert as soon as a vendor marks an order Ready for Pickup.
          </p>
        </div>
      )}

      {!isOnline && (
        <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-8 text-center">
          <div className="w-14 h-14 rounded-full bg-[#F5F6F5] dark:bg-[#202922] flex items-center justify-center mx-auto mb-3">
            <IconsaxIcon name="scooter" size={28} color="#AAAAAA" />
          </div>
          <p className="text-[15px] font-bold text-[#777D79]">You're offline</p>
          <p className="text-[13px] text-[#AAAAAA] mt-1">Go online to start receiving delivery orders</p>
        </div>
      )}

      {/* Recent Completed Deliveries */}
      <div>
        <h2 className="text-[17px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] mb-4">Completed Deliveries</h2>
        <div className="space-y-3">
          {completedDeliveries.slice(0, 5).map((delivery) => (
            <div key={delivery.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[18px] p-4 flex items-center gap-4 hover:shadow-sm transition-shadow">
              <div className="w-10 h-10 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center shrink-0">
                <IconsaxIcon name="check-circle" size={20} color="#149B57" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-[14px] font-bold text-[#171917] dark:text-[#F0F5F2] truncate">{delivery.customer?.name}</p>
                  <span className="text-[11px] font-bold text-[#AAAAAA] font-mono">{delivery.orderNumber}</span>
                </div>
                <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92] truncate">{delivery.customer?.address || delivery.region}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[14px] font-extrabold text-[#149B57]">
                  +₦{Number(delivery.rider_earning ?? delivery.split?.rider ?? delivery.deliveryFee ?? 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-[#AAAAAA]">{delivery.timestamp}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RiderDashboard;
