import React from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const VendorEarningsPage = () => {
  const { showToast, orders, transactions, withdrawFromWallet } = useApp();
  const { profile: user } = useAuth();

  // Live orders for this vendor that are delivered
  const vendorOrders = orders.filter(o =>
    (o.vendorId === user?.id || o.vendor_id === user?.id) && o.status === 'Delivered'
  );

  // Live transactions for this vendor
  const vendorTx = transactions.filter(tx =>
    tx.userId === user?.id || tx.user_id === user?.id
  );

  // Compute wallet balance from AppContext user (backend-approved)
  const walletBalance = user?.wallet_balance ?? 0;

  // Weekly revenue from orders placed in the last 7 days
  const now = new Date();
  const weekly = DAYS.map((day, idx) => {
    const target = new Date(now);
    target.setDate(now.getDate() - ((now.getDay() - idx + 7) % 7));
    const dayOrders = vendorOrders.filter(o => {
      const d = new Date(o.createdAt || o.created_at);
      return d.toDateString() === target.toDateString();
    });
    return {
      day,
      amount: dayOrders.reduce((s, o) => s + Number(o.vendor_earning ?? o.vendorPayout ?? o.split?.vendor ?? 0), 0)
    };
  });

  const weeklyTotal = weekly.reduce((s, d) => s + d.amount, 0);
  const maxWeekly = Math.max(...weekly.map(d => d.amount), 1);

  // Payout history from vendor credit transactions
  const payoutHistory = vendorTx
    .filter(tx => tx.type === 'credit' && tx.description && tx.description.toLowerCase().includes('vendor'))
    .slice(0, 5)
    .map((tx, i) => ({
      id: tx.id || `PO-${i + 1}`,
      date: tx.date || tx.created_at || new Date().toISOString(),
      amount: tx.amount || 0,
      status: 'Paid',
      method: 'SMILE FOOD Escrow',
    }));

  // Authoritative breakdown directly from backend order records
  const totalFoodSales = vendorOrders.reduce((s, o) => s + Number(o.foodSubtotal || o.totalAmount || 0), 0);
  const netEarnings = vendorOrders.reduce((s, o) => s + Number(o.vendor_earning ?? o.split?.vendor ?? 0), 0);
  const platformCommission = Math.max(0, totalFoodSales - netEarnings);

  const breakdown = [
    { label: 'Food Sales Volume', value: totalFoodSales, color: '#079B48' },
    { label: 'Platform Commission (15%)', value: -platformCommission, color: '#D95353' },
    { label: 'Net Vendor Earnings (85%)', value: netEarnings, color: '#014C32' },
  ];

  const handleWithdraw = async () => {
    if (walletBalance <= 0) {
      showToast('No balance available to withdraw.', 'warning');
      return;
    }
    await withdrawFromWallet(walletBalance);
  };

  return (
    <div className="space-y-7">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BackButton fallbackTo="/vendor" label="Kitchen Dashboard" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
          Revenue & Payouts
        </h1>
        <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
          Track your restaurant earnings, commissions, and payout history.
        </p>
      </div>

      {/* Balance Card */}
      <div className="bg-gradient-to-br from-[#F28C00] to-[#E07000] rounded-[28px] p-7 text-white relative overflow-hidden shadow-2xl shadow-[#F28C00]/20">
        <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/5 blur-2xl pointer-events-none" />
        <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#FFEAAA] mb-1">Available to Withdraw</p>
        <p className="text-[46px] font-black font-['Outfit'] tracking-tight leading-none mb-1">
          ₦{walletBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
        </p>
        <p className="text-[13px] text-white/70 mb-6">Your current available wallet balance</p>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white/10 backdrop-blur-sm rounded-[16px] p-3.5">
            <p className="text-[12px] text-white/70 mb-0.5">Gross Revenue</p>
            <p className="text-[20px] font-black font-['Outfit']">₦{grossRevenue.toLocaleString('en-NG')}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-[16px] p-3.5">
            <p className="text-[12px] text-white/70 mb-0.5">Commissions Deducted</p>
            <p className="text-[20px] font-black font-['Outfit']">₦{(platformCommission + riderPayout).toLocaleString('en-NG')}</p>
          </div>
        </div>

        <button
          onClick={handleWithdraw}
          disabled={walletBalance <= 0}
          className="w-full py-3.5 rounded-[16px] bg-white text-[#F28C00] text-[15px] font-extrabold hover:bg-[#FFF8E1] transition-all active:scale-[0.98] shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <IconsaxIcon name="bank" size={18} color="#F28C00" />
          {walletBalance > 0 ? 'Withdraw to Bank' : 'No Balance to Withdraw'}
        </button>
      </div>

      {/* Breakdown */}
      <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
        <h3 className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] mb-5">Earnings Breakdown (All Delivered Orders)</h3>
        {grossRevenue === 0 ? (
          <div className="text-center py-8">
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">No delivered orders yet. Earnings appear here once orders are completed.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {breakdown.map((item) => (
              <div key={item.label} className="flex items-center justify-between py-2 border-b border-[#F5F6F5] dark:border-[#202922] last:border-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: item.color }} />
                  <span className="text-[13px] font-semibold text-[#171917] dark:text-[#F0F5F2]">{item.label}</span>
                </div>
                <span className={`text-[14px] font-extrabold ${item.value < 0 ? 'text-[#D95353]' : 'text-[#079B48]'}`}>
                  {item.value < 0 ? '-' : ''}₦{Math.abs(item.value).toLocaleString('en-NG')}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 p-3 rounded-[14px] bg-[#F5F6F5] dark:bg-[#202922] text-[12px] text-[#777D79] dark:text-[#8E9A92]">
          Platform commission is 15%. Rider payout (10%) is handled by SMILE FOOD escrow split.
        </div>
      </div>

      {/* Weekly Chart */}
      <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">7-Day Revenue</h3>
          <p className="text-[14px] font-bold text-[#F28C00]">₦{weeklyTotal.toLocaleString('en-NG')}</p>
        </div>
        <div className="flex items-end gap-2 h-36">
          {weekly.map((d) => {
            const h = (d.amount / maxWeekly) * 100;
            return (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group">
                <span className="text-[10px] font-bold text-[#F28C00] opacity-0 group-hover:opacity-100 transition-opacity">
                  ₦{(d.amount / 1000).toFixed(1)}k
                </span>
                <div
                  className="w-full rounded-t-[8px] bg-gradient-to-t from-[#F28C00] to-[#FFEAAA] hover:opacity-80 transition-opacity cursor-default min-h-[4px]"
                  style={{ height: `${Math.max(h, 2)}%` }}
                />
                <span className="text-[11px] font-semibold text-[#777D79] dark:text-[#8E9A92]">{d.day}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Payout History */}
      <div>
        <h3 className="text-[17px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] mb-4">Payout History</h3>
        {payoutHistory.length === 0 ? (
          <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[18px] p-6 text-center">
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">No payouts recorded yet. Payouts are processed after order delivery.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {payoutHistory.map((p) => (
              <div key={p.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[18px] p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center shrink-0">
                  <IconsaxIcon name="bank" size={20} color="#079B48" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold text-[#171917] dark:text-[#F0F5F2]">{p.method}</p>
                  <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92]">{p.id} · {new Date(p.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[15px] font-extrabold text-[#079B48]">₦{p.amount.toLocaleString('en-NG')}</p>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8D8] text-[#079B48]">
                    {p.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default VendorEarningsPage;
