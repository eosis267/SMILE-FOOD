import React, { useState } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';

export const AdminLedgerPage = () => {
  const { showToast, ledgerEntries, orders } = useApp();
  const [filter, setFilter] = useState('ALL');

  // Authoritative financial totals directly derived from backend order splits
  const totalVolume = orders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
  const vendorPayouts = orders.reduce((sum, o) => sum + Number(o.vendor_earning ?? o.split?.vendor ?? 0), 0);
  const riderCommissions = orders.reduce((sum, o) => sum + Number(o.rider_earning ?? o.split?.rider ?? 0), 0);
  const platformCommission = orders.reduce((sum, o) => sum + Number(o.platform_earning ?? o.split?.platform ?? 0), 0);

  const filteredEntries = ledgerEntries.filter(e => {
    if (filter === 'ALL') return true;
    if (filter === 'ESCROW') return e.account && e.account.includes('ESCROW');
    if (filter === 'VENDOR') return e.account && e.account.includes('VENDOR');
    if (filter === 'RIDER') return e.account && e.account.includes('COURIER');
    if (filter === 'PLATFORM') return e.account && e.account.includes('PLATFORM');
    return true;
  });

  const handleExportCsv = () => {
    if (ledgerEntries.length === 0) {
      showToast('No ledger entries to export yet.', 'warning');
      return;
    }
    const csvHeader = "ID,Order,Time,Batch,Entry,Account,Debit,Credit,Description\n";
    const csvRows = ledgerEntries.map(e =>
      `"${e.id}","${e.orderId || ''}","${e.time || ''}","${e.batch || ''}","${e.entry}","${e.account}",${e.debit || 0},${e.credit || 0},"${e.desc || ''}"`
    ).join("\n");
    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smile_food_financial_ledger_${Date.now()}.csv`;
    a.click();
    showToast('ACID Double-Entry Ledger exported to CSV!', 'success');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <BackButton fallbackTo="/admin" label="Dashboard" />
          </div>
          <h2 className="text-[24px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            Financial Ledger & Income Management
          </h2>
          <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">
            Monitor platform cash flow, platform commission margin, and automated escrow disbursements
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="h-11 px-5 rounded-full bg-[#079B48] hover:bg-[#087F3C] text-white text-[13px] font-bold transition-all shadow-md shadow-[#079B48]/20 flex items-center gap-2 self-start sm:self-auto"
        >
          <IconsaxIcon name="export" size={16} color="white" />
          <span>Export Ledger Journal</span>
        </button>
      </div>

      {/* Financial Split Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total GMV */}
        <div className="smile-card p-5 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[28px]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">Gross Cash Flow</span>
            <div className="w-8 h-8 rounded-xl bg-[#EAF8D8] text-[#079B48] flex items-center justify-center">
              <IconsaxIcon name="wallet" size={16} />
            </div>
          </div>
          <div className="text-[28px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            ₦{totalVolume.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] font-medium text-[#777D79] dark:text-[#8E9A92] mt-1">100% Total order volume</p>
        </div>

        {/* Platform 5% Commission */}
        <div className="smile-card p-5 bg-gradient-to-br from-[#079B48] to-[#087F3C] text-white rounded-[28px] shadow-lg shadow-[#079B48]/15">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#D5F28A]">Platform Margin</span>
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
              <IconsaxIcon name="trend-up" size={16} color="white" />
            </div>
          </div>
          <div className="text-[28px] font-extrabold font-['Outfit']">
            ₦{platformCommission.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-white/80 mt-1">Net platform operating profit</p>
        </div>

        {/* Vendor 85% Payout */}
        <div className="smile-card p-5 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[28px]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">Vendor Payouts (85%)</span>
            <div className="w-8 h-8 rounded-xl bg-[#FFF6E5] text-[#F28C00] flex items-center justify-center">
              <IconsaxIcon name="shop" size={16} />
            </div>
          </div>
          <div className="text-[28px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            ₦{vendorPayouts.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] font-medium text-[#777D79] dark:text-[#8E9A92] mt-1">Settled to restaurant kitchens</p>
        </div>

        {/* Rider 10% Commission */}
        <div className="smile-card p-5 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[28px]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">Rider Earnings (10%)</span>
            <div className="w-8 h-8 rounded-xl bg-[#E8F1FC] text-[#087F3C] flex items-center justify-center">
              <IconsaxIcon name="scooter" size={16} />
            </div>
          </div>
          <div className="text-[28px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            ₦{riderCommissions.toLocaleString('en-NG', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] font-medium text-[#777D79] dark:text-[#8E9A92] mt-1">Disbursed to courier fleet</p>
        </div>
      </div>

      {/* Account Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'ALL', label: 'All Journal Entries' },
          { id: 'ESCROW', label: 'Escrow Holdings' },
          { id: 'VENDOR', label: 'Vendor Payables (85%)' },
          { id: 'RIDER', label: 'Rider Payables (10%)' },
          { id: 'PLATFORM', label: 'Platform Revenue (5%)' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-2xl text-[13px] font-bold transition-all shrink-0 ${
              filter === tab.id
                ? 'bg-[#079B48] text-white shadow-sm'
                : 'bg-white dark:bg-[#181F1A] text-[#777D79] dark:text-[#8E9A92] hover:bg-[#EAF8D8] hover:text-[#079B48] border border-[#EEEEEE] dark:border-[#27332A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Journal Table */}
      <div className="smile-card bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[32px] overflow-hidden">
        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-16 h-16 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center mb-4">
              <IconsaxIcon name="document" size={28} color="#079B48" />
            </div>
            <h3 className="text-[16px] font-bold text-[#171917] dark:text-[#F0F5F2] mb-1">No ledger entries yet</h3>
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92] max-w-xs">
              Ledger entries are created automatically when customers place and complete orders.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEEEEE] dark:border-[#27332A] bg-[#FAFAFA] dark:bg-[#141A16] text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">
                  <th className="py-4 px-6">Tx ID & Order</th>
                  <th className="py-4 px-6">Account</th>
                  <th className="py-4 px-6">Entry Type</th>
                  <th className="py-4 px-6">Debit (₦)</th>
                  <th className="py-4 px-6">Credit (₦)</th>
                  <th className="py-4 px-6">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE] dark:divide-[#27332A] text-[13px]">
                {filteredEntries.map(tx => (
                  <tr key={tx.id} className="hover:bg-[#F5F6F5]/60 dark:hover:bg-[#202922]/50 transition-colors">
                    <td className="py-4 px-6">
                      <p className="font-bold text-[#171917] dark:text-[#F0F5F2] font-mono">{tx.id}</p>
                      <p className="text-[11px] text-[#079B48] font-bold">{tx.orderId} {tx.time ? `· ${tx.time}` : ''}</p>
                    </td>
                    <td className="py-4 px-6 font-semibold text-[#171917] dark:text-[#F0F5F2]">
                      {tx.account}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                        tx.entry === 'CREDIT' ? 'bg-[#EAF8D8] text-[#079B48]' : 'bg-[#FFF6E5] text-[#F28C00]'
                      }`}>
                        {tx.entry}
                      </span>
                    </td>
                    <td className="py-4 px-6 font-mono font-bold text-[#171917] dark:text-[#F0F5F2]">
                      {tx.debit > 0 ? `₦${tx.debit.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-4 px-6 font-mono font-bold text-[#079B48]">
                      {tx.credit > 0 ? `₦${tx.credit.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-4 px-6 text-[#777D79] dark:text-[#8E9A92]">
                      {tx.desc}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminLedgerPage;
