import React, { useState } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { downloadOrderReceipt } from '../../lib/receiptGenerator';

const STEP_STATUS_CONFIG = {
  Created: { label: 'Pending', bg: '#FEF5E7', text: '#E6B83E', icon: 'clock' },
  Pending_Confirmation: { label: 'Pending', bg: '#FEF5E7', text: '#E6B83E', icon: 'clock' },
  Accepted: { label: 'Processing', bg: '#FEF5E7', text: '#F28C00', icon: 'clock' },
  Preparing: { label: 'Processing', bg: '#FEF5E7', text: '#F28C00', icon: 'clock' },
  Ready_For_Pickup: { label: 'Processing', bg: '#EAF8D8', text: '#087F3C', icon: 'package' },
  Dispatched: { label: 'In Transit', bg: '#EAF8D8', text: '#079B48', icon: 'scooter' },
  Delivered: { label: 'Completed', bg: '#EAF8D8', text: '#149B57', icon: 'check-circle' },
  Cancelled: { label: 'Failed', bg: '#FDECEC', text: '#D95353', icon: 'close-circle' },
};

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1574484284002-952d92456975?w=100&fit=crop&q=80';

export const CustomerOrdersPage = () => {
  const { orders, showToast } = useApp();
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('All');
  const [ratingOrder, setRatingOrder] = useState(null);
  const [ratings, setRatings] = useState({});

  const getDisplayStatus = (order) => STEP_STATUS_CONFIG[order.stateMachineStep]?.label || order.status || 'Pending';

  const filtered = orders.filter(o => statusFilter === 'All' || getDisplayStatus(o) === statusFilter);
  const counts = {
    All: orders.length,
    Pending: orders.filter(o => getDisplayStatus(o) === 'Pending').length,
    Processing: orders.filter(o => getDisplayStatus(o) === 'Processing').length,
    'In Transit': orders.filter(o => getDisplayStatus(o) === 'In Transit').length,
    Completed: orders.filter(o => getDisplayStatus(o) === 'Completed').length,
    Failed: orders.filter(o => getDisplayStatus(o) === 'Failed').length,
  };

  const handleDownloadReceipt = (order) => {
    downloadOrderReceipt(order, user);
    showToast(`Receipt for ${order.orderNumber} downloaded!`, 'success');
  };

  const handleReorder = (order) => {
    showToast(`Reordering from ${order.restaurant?.name}... Added to cart!`, 'success');
  };

  const handleRateOrder = (id, stars) => {
    setRatings(prev => ({ ...prev, [id]: stars }));
    setRatingOrder(null);
    showToast(`Thanks! You rated order ${id} — ${stars} stars`, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BackButton fallbackTo="/customer" label="Home" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
          My Orders
        </h1>
        <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
          Track, rate, and reorder your favourite meals in real time.
        </p>
      </div>

      {/* Status Tabs */}
      <div className="flex items-center gap-2 flex-wrap p-1 bg-[#F5F6F5] dark:bg-[#181F1A] rounded-[16px] border border-[#EEEEEE] dark:border-[#27332A]">
        {['All', 'Pending', 'Processing', 'In Transit', 'Completed', 'Failed'].map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-2 rounded-[12px] text-[12px] font-bold transition-all flex items-center gap-1.5 ${statusFilter === status
              ? 'bg-[#079B48] text-white shadow-sm'
              : 'text-[#777D79] dark:text-[#8E9A92] hover:bg-white dark:hover:bg-[#202922]'
              }`}
          >
            {status}
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${statusFilter === status ? 'bg-white/25 text-white' : 'bg-[#EEEEEE] dark:bg-[#27332A] text-[#777D79]'
              }`}>
              {counts[status] || 0}
            </span>
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {orders.length === 0 ? (
          /* ── Global empty state ── */
          <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px]">
            <div className="w-16 h-16 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center">
              <IconsaxIcon name="clipboard" size={28} color="#079B48" />
            </div>
            <div className="text-center">
              <p className="text-[18px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">No orders yet</p>
              <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92] mt-1 max-w-xs">
                You haven&apos;t placed any orders yet. Explore our restaurants and order your first meal!
              </p>
            </div>
            <Link
              to="/customer/explore"
              className="mt-2 px-6 py-2.5 rounded-full bg-[#079B48] text-white text-[13px] font-bold hover:bg-[#087F3C] transition-colors"
            >
              Explore Restaurants
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-[#777D79] dark:text-[#8E9A92] text-[14px]">
            No orders with status <strong>{statusFilter}</strong>.
          </div>
        ) : (
          filtered.map((order) => {
            const cfg = STEP_STATUS_CONFIG[order.stateMachineStep] || STEP_STATUS_CONFIG.Created;
            const displayStatus = cfg.label;
            const rating = ratings[order.id];

            return (
              <div key={order.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[22px] p-5 hover:shadow-md transition-shadow">
                {order.stateMachineStep === 'Dispatched' && (
                  <div className="flex items-center justify-between mb-4 p-3 rounded-[14px] bg-[#EAF8D8] dark:bg-[#14301C]">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#079B48] animate-pulse" />
                      <span className="text-[13px] font-bold text-[#079B48]">
                        {order.riderName || 'Rider'} is on the way with your order
                      </span>
                    </div>
                    <Link
                      to="/customer/track"
                      className="text-[12px] font-bold text-[#079B48] hover:underline flex items-center gap-1"
                    >
                      Track <IconsaxIcon name="arrow-right" size={13} color="#079B48" />
                    </Link>
                  </div>
                )}

                <div className="flex items-center gap-4">
                  <img
                    src={FALLBACK_IMAGE}
                    alt={order.restaurant?.name || 'Restaurant'}
                    loading="lazy"
                    decoding="async"
                    width={64}
                    height={64}
                    className="w-16 h-16 rounded-[14px] object-cover shrink-0 bg-[#F0F2F1] dark:bg-[#202922]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] truncate">
                        {order.restaurant?.name}
                      </p>
                      <span
                        className="shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                        style={{ background: cfg.bg, color: cfg.text }}
                      >
                        {displayStatus}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92] truncate">
                      {(order.items || []).map(i => `${i.name} x${i.qty || i.quantity || 1}`).join(', ')}
                    </p>
                    <div className="flex items-center gap-3 mt-1.5">
                      <p className="text-[13px] font-bold text-[#079B48]">₦{(Number(order.totalAmount || 0)).toLocaleString('en-NG', { minimumFractionDigits: 2 })}</p>
                      <span className="text-[#DDDDDD] dark:text-[#333]">·</span>
                      <p className="text-[11px] text-[#AAAAAA]">{order.timestamp}</p>
                      <span className="text-[#DDDDDD] dark:text-[#333]">·</span>
                      <span className="text-[11px] font-mono text-[#AAAAAA]">{order.orderNumber}</span>
                    </div>
                  </div>
                </div>

                {order.cancelReason && (
                  <div className="mt-3 p-3 rounded-[12px] bg-[#FDECEC] dark:bg-red-950/20 text-[#D95353] text-[12px] font-semibold flex items-center gap-2">
                    <IconsaxIcon name="failed" size={14} color="#D95353" />
                    <span>{order.cancelReason}</span>
                  </div>
                )}

                <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#EEEEEE] dark:border-[#27332A]">
                  {rating && (
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <IconsaxIcon key={i} name="star" size={14} color={i < rating ? '#F28C00' : '#CCCCCC'} />
                      ))}
                    </div>
                  )}

                  {displayStatus === 'Completed' && !rating && ratingOrder !== order.id && (
                    <button
                      onClick={() => setRatingOrder(order.id)}
                      className="text-[12px] font-bold text-[#F28C00] hover:underline flex items-center gap-1"
                    >
                      <IconsaxIcon name="star" size={13} color="#F28C00" />
                      Rate Order
                    </button>
                  )}

                  {ratingOrder === order.id && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] text-[#777D79] mr-1">Tap rating:</span>
                      {[1, 2, 3, 4, 5].map(s => (
                        <button
                          key={s}
                          onClick={() => handleRateOrder(order.id, s)}
                          className="hover:scale-125 transition-transform"
                        >
                          <IconsaxIcon name="star" size={18} color="#F28C00" />
                        </button>
                      ))}
                    </div>
                  )}

                  {displayStatus !== 'Completed' && <span />}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDownloadReceipt(order)}
                      className="px-3 py-1.5 rounded-full border border-[#EEEEEE] dark:border-[#27332A] text-[11px] font-bold text-[#777D79] dark:text-[#8E9A92] hover:border-[#079B48] hover:text-[#079B48] transition-colors flex items-center gap-1"
                    >
                      <IconsaxIcon name="receipt" size={12} color="#079B48" />
                      Receipt
                    </button>
                    <Link
                      to="/customer/track"
                      className="px-3.5 py-1.5 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] text-[11px] font-bold text-[#079B48] hover:bg-[#079B48] hover:text-white transition-colors"
                    >
                      Live Track
                    </Link>
                    <button
                      onClick={() => handleReorder(order)}
                      className="px-3.5 py-1.5 rounded-full bg-[#079B48] text-white text-[11px] font-bold hover:bg-[#087F3C] transition-colors"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CustomerOrdersPage;
