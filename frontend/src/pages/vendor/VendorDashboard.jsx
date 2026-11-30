import React from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import { useApp } from '../../context/AppContext';

const TOP_DISHES = [
  { name: 'Special Smokey Party Jollof', orders: 184, revenue: 2668000 },
  { name: 'Classic Lagos Fried Rice', orders: 97, revenue: 1309500 },
  { name: 'Charcoal Grilled Jumbo Catfish', orders: 62, revenue: 1488000 },
  { name: 'Egusi Soup with Goat Meat', orders: 45, revenue: 810000 },
];

const stepBadgeConfig = {
  Created: { bg: '#FEF5E7', text: '#E6B83E', label: 'New Order' },
  Pending_Confirmation: { bg: '#FEF5E7', text: '#E6B83E', label: 'Pending' },
  Accepted: { bg: '#EAF8D8', text: '#079B48', label: 'Accepted' },
  Preparing: { bg: '#FEF5E7', text: '#F28C00', label: 'Preparing' },
  Ready_For_Pickup: { bg: '#EAF8D8', text: '#087F3C', label: 'Ready for Pickup' },
  Dispatched: { bg: '#EAF8D8', text: '#079B48', label: 'In Transit' },
  Delivered: { bg: '#EAF8D8', text: '#149B57', label: 'Delivered' },
  Cancelled: { bg: '#FDECEC', text: '#D95353', label: 'Failed / Cancelled' },
};

export const VendorDashboard = () => {
  const { orders, advanceOrderState } = useApp();

  const pendingCount = orders.filter(
    o => !['Delivered', 'Cancelled'].includes(o.stateMachineStep)
  ).length;
  const totalRevenue = orders
    .filter(o => o.stateMachineStep === 'Delivered')
    .reduce((sum, o) => sum + Number(o.split?.vendor || o.totalAmount || 0), 0);

  const vendorStats = [
    { label: "Today's Revenue", value: `₦${(totalRevenue * 100).toLocaleString()}`, sub: '+12% vs yesterday', icon: 'trend-up', color: '#079B48', bg: '#EAF8D8' },
    { label: 'Live Orders', value: String(orders.length), sub: `${pendingCount} active`, icon: 'orders', color: '#087F3C', bg: '#D5F8E0' },
    { label: 'Avg. Order Value', value: `₦${orders.length ? Math.round((orders.reduce((s, o) => s + Number(o.totalAmount || 0), 0) / orders.length) * 100).toLocaleString() : '0'}`, sub: 'Per order', icon: 'wallet', color: '#F28C00', bg: '#FEF5E7' },
    { label: 'Menu Items', value: '24', sub: '2 out of stock', icon: 'shop', color: '#079B48', bg: '#EAF8D8' },
  ];

  const renderAction = (order) => {
    const step = order.stateMachineStep;
    if (step === 'Created' || step === 'Pending_Confirmation') {
      return (
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => advanceOrderState(order.id, 'Accepted')}
            className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#079B48] text-white hover:bg-[#087F3C] transition-colors"
          >
            Accept Order
          </button>
          <button
            onClick={() => advanceOrderState(order.id, 'Cancelled', 'Rejected by restaurant')}
            className="px-2.5 py-1.5 rounded-full text-[11px] font-bold bg-[#FDECEC] text-[#D95353] hover:bg-[#FCD8D8] transition-colors"
          >
            Reject
          </button>
        </div>
      );
    }
    if (step === 'Accepted') {
      return (
        <button
          onClick={() => advanceOrderState(order.id, 'Preparing')}
          className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#F28C00] text-white hover:opacity-90 transition-opacity"
        >
          Start Preparing
        </button>
      );
    }
    if (step === 'Preparing') {
      return (
        <button
          onClick={() => advanceOrderState(order.id, 'Ready_For_Pickup')}
          className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-[#079B48] text-white hover:bg-[#087F3C] transition-colors"
        >
          Mark Ready
        </button>
      );
    }
    const cfg = stepBadgeConfig[step] || stepBadgeConfig.Delivered;
    return (
      <span
        className="px-2.5 py-1 rounded-full text-[11px] font-bold"
        style={{ background: cfg.bg, color: cfg.text }}
      >
        {cfg.label}
      </span>
    );
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
            Kitchen Dashboard
          </h1>
          <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
            Mama Cass Restaurant — Live operations overview
          </p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] border border-[#079B48]/20 text-[#079B48] text-[12px] font-bold">
          <span className="w-2 h-2 rounded-full bg-[#079B48] animate-pulse" />
          Restaurant Open
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {vendorStats.map((stat) => (
          <div key={stat.label} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[20px] p-4 flex items-center gap-3 hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0" style={{ background: stat.bg }}>
              <IconsaxIcon name={stat.icon} size={20} color={stat.color} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#777D79] dark:text-[#8E9A92] truncate">{stat.label}</p>
              <p className="text-[17px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] leading-tight">{stat.value}</p>
              <p className="text-[10px] text-[#079B48] font-semibold">{stat.sub}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Live Orders */}
        <div className="lg:col-span-3 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-[16px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">Live Order Queue</h2>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#079B48] animate-pulse" />
              <span className="text-[12px] font-bold text-[#079B48]">Live</span>
            </div>
          </div>
          <div className="space-y-3">
            {orders.slice(0, 6).map((order) => (
              <div key={order.id} className="rounded-[16px] border border-[#EEEEEE] dark:border-[#27332A] p-4 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-[13px] font-bold text-[#171917] dark:text-[#F0F5F2]">{order.customer?.name || 'Customer'}</p>
                    <span className="text-[11px] text-[#AAAAAA] font-mono">{order.orderNumber}</span>
                  </div>
                  <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92] truncate">
                    {(order.items || []).map(i => `${i.name} x${i.qty || i.quantity || 1}`).join(', ')}
                  </p>
                  <p className="text-[11px] text-[#AAAAAA] mt-0.5">{order.timestamp}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[13px] font-bold text-[#171917] dark:text-[#F0F5F2]">
                    ₦{(Number(order.totalAmount || 0) * 100).toLocaleString()}
                  </span>
                  {renderAction(order)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Dishes */}
        <div className="lg:col-span-2 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
          <h2 className="text-[16px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] mb-5">Top Performing Dishes</h2>
          <div className="space-y-3">
            {TOP_DISHES.map((dish, idx) => (
              <div key={dish.name} className="flex items-center gap-3 p-3 rounded-[14px] bg-[#F5F6F5] dark:bg-[#202922]">
                <span className="w-7 h-7 rounded-full bg-[#079B48]/10 text-[#079B48] text-[12px] font-extrabold flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-bold text-[#171917] dark:text-[#F0F5F2] truncate">{dish.name}</p>
                  <p className="text-[11px] text-[#777D79] dark:text-[#8E9A92]">{dish.orders} orders</p>
                </div>
                <span className="text-[13px] font-extrabold text-[#079B48] shrink-0">
                  ₦{(dish.revenue / 1000).toFixed(0)}k
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VendorDashboard;
