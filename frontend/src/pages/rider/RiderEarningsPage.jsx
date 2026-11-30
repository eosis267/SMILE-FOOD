import React from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const RiderEarningsPage = () => {
  const { showToast, orders, transactions, withdrawFromWallet } = useApp();
  const { profile: user } = useAuth();

  // Delivered orders assigned to this rider
  const riderOrders = orders.filter(o =>
    (o.riderId === user?.id || o.rider_id === user?.id) && o.status === 'Delivered'
  );

  // Rider transactions (credits from escrow payouts)
  const riderTx = transactions.filter(tx =>
    (tx.userId === user?.id || tx.user_id === user?.id) && tx.type === 'credit'
  );

  const walletBalance = user?.wallet_balance ?? 0;
  const totalDeliveries = riderOrders.length;

  // Earnings breakdown from backend order data
  const baseDeliveryPay = riderOrders.reduce((s, o) => s + Number(o.rider_earning ?? o.riderPayout ?? o.split?.rider ?? 0), 0);

  const earningsBreakdown = [
    { label: 'Delivery Fee Payout (85% delivery)', amount: baseDeliveryPay, color: '#079B48' },
    { label: 'Customer Tips', amount: 0, color: '#F28C00' },
    { label: 'Surge / Peak Bonus', amount: 0, color: '#087F3C' },
    { label: 'Weekend Bonus', amount: 0, color: '#D5F28A' },
  ].filter(item => item.amount > 0 || item.label.includes('Delivery Fee Payout'));

  const totalEarnings = earningsBreakdown.reduce((s, d) => s + d.amount, 0);

  // Weekly earnings chart
  const now = new Date();
  const weekly = DAYS.map((day, idx) => {
    const target = new Date(now);
    target.setDate(now.getDate() - ((now.getDay() - idx + 7) % 7));
    const dayOrders = riderOrders.filter(o => {
      const d = new Date(o.updatedAt || o.updated_at || o.createdAt || o.created_at);
      return d.toDateString() === target.toDateString();
    });
    const amount = dayOrders.reduce((s, o) => s + Number(o.rider_earning ?? o.riderPayout ?? o.split?.rider ?? 0), 0);
    return { day, amount, deliveries: dayOrders.length };
  });

  const weeklyTotal = weekly.reduce((s, d) => s + d.amount, 0);
  const maxWeekly = Math.max(...weekly.map(d => d.amount), 1);

  // Payout history from rider credit transactions
  const payoutHistory = riderTx.slice(0, 5).map((tx, i) => ({
    id: tx.id || `PO-${i + 1}`,
    date: tx.date || tx.created_at || new Date().toISOString(),
    amount: tx.amount || 0,
    status: 'Paid',
    method: 'Bank Transfer',
  }));

  const handleWithdraw = async () => {
    if (walletBalance <= 0) {
      showToast('No balance available to withdraw.', 'warning');
      return;
    }
    await withdrawFromWallet(walletBalance);
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3 mb-1">
          <BackButton fallbackTo="/rider" label="Rider Hub" />
        </div>
        <h1 className="text-[26px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] tracking-tight">
          My Earnings
        </h1>
        <p className="text-[14px] text-[#777D79] dark:text-[#8E9A92] mt-0.5">
          Track your payouts, tips, and bonuses in real time.
        </p>
      </div>

      {/* Balance Card */}
      <div className="bg-gradient-to-br from-[#014C32] to-[#079B48] rounded-[28px] p-7 text-white relative overflow-hidden shadow-2xl shadow-[#079B48]/20">
        <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-white/5 blur-2xl pointer-events-none" />
        <div className="absolute -left-8 bottom-0 w-40 h-40 rounded-full bg-[#D5F28A]/10 blur-xl pointer-events-none" />

        <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#D5F28A] mb-1 relative">Available Balance</p>
        <p className="text-[46px] font-black font-['Outfit'] tracking-tight relative leading-none mb-1">
          ₦{walletBalance.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
        </p>
        <p className="text-[13px] text-white/70 mb-6 relative">Your current available wallet balance</p>

        <div className="grid grid-cols-3 gap-4 mb-6 relative">
          <div className="bg-white/10 backdrop-blur-sm rounded-[16px] p-3 text-center">
            <p className="text-[22px] font-black font-['Outfit']">{totalDeliveries}</p>
            <p className="text-[10px] text-white/70 font-semibold uppercase tracking-wide">Deliveries</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-[16px] p-3 text-center">
            <p className="text-[22px] font-black font-['Outfit']">—</p>
            <p className="text-[10px] text-white/70 font-semibold uppercase tracking-wide">Avg Rating</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-[16px] p-3 text-center">
            <p className="text-[22px] font-black font-['Outfit']">
              {totalDeliveries === 0 ? '—' : '100%'}
            </p>
            <p className="text-[10px] text-white/70 font-semibold uppercase tracking-wide">On-time Rate</p>
          </div>
        </div>

        <button
          onClick={handleWithdraw}
          disabled={walletBalance <= 0}
          className="w-full py-3.5 rounded-[16px] bg-white text-[#079B48] text-[15px] font-extrabold hover:bg-[#EAF8D8] transition-all active:scale-[0.98] shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <IconsaxIcon name="bank" size={18} color="#079B48" />
          {walletBalance > 0 ? 'Withdraw to Bank' : 'No Balance to Withdraw'}
        </button>
      </div>

      {/* Earnings Breakdown */}
      <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
        <h3 className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit'] mb-5">Earnings Breakdown</h3>
        {totalEarnings === 0 ? (
          <div className="text-center py-8">
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">No earnings yet. Complete deliveries to start earning.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {earningsBreakdown.map((item) => {
              const pct = totalEarnings > 0 ? (item.amount / totalEarnings) * 100 : 0;
              return (
                <div key={item.label}>
                  <div className="flex justify-between text-[13px] font-semibold mb-1.5">
                    <span className="text-[#171917] dark:text-[#F0F5F2]">{item.label}</span>
                    <span className="font-bold text-[#171917] dark:text-[#F0F5F2]">₦{item.amount.toLocaleString('en-NG')}</span>
                  </div>
                  <div className="h-2.5 bg-[#F5F6F5] dark:bg-[#202922] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, background: item.color }}
                    />
                  </div>
                </div>
              );
            })}
            <div className="pt-3 border-t border-[#EEEEEE] dark:border-[#27332A] flex justify-between">
              <span className="text-[14px] font-extrabold text-[#171917] dark:text-[#F0F5F2]">Total Earnings</span>
              <span className="text-[16px] font-black text-[#079B48] font-['Outfit']">₦{totalEarnings.toLocaleString('en-NG')}</span>
            </div>
          </div>
        )}
      </div>

      {/* Weekly Chart */}
      <div className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[24px] p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-[15px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">This Week</h3>
          <p className="text-[15px] font-bold text-[#079B48]">₦{weeklyTotal.toLocaleString('en-NG')}</p>
        </div>
        <div className="flex items-end gap-2 h-40">
          {weekly.map((d) => {
            const heightPct = (d.amount / maxWeekly) * 100;
            return (
              <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group">
                <span className="text-[10px] font-bold text-[#079B48] opacity-0 group-hover:opacity-100 transition-opacity">
                  ₦{(d.amount / 1000).toFixed(1)}k
                </span>
                <div
                  className="w-full rounded-t-[10px] bg-gradient-to-t from-[#079B48] to-[#D5F28A] hover:from-[#087F3C] transition-all cursor-default min-h-[4px]"
                  style={{ height: `${Math.max(heightPct, 2)}%` }}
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
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">No payouts yet. Earnings are credited after each delivery.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {payoutHistory.map((payout) => (
              <div key={payout.id} className="bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[18px] p-4 flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center shrink-0">
                  <IconsaxIcon name="bank" size={20} color="#079B48" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-bold text-[#171917] dark:text-[#F0F5F2]">{payout.method}</p>
                  <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92]">{payout.id} · {new Date(payout.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[15px] font-extrabold text-[#079B48]">₦{payout.amount.toLocaleString('en-NG')}</p>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EAF8D8] text-[#079B48]">
                    {payout.status}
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

export default RiderEarningsPage;
