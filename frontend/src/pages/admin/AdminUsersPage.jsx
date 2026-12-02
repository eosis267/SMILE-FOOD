import React, { useState, useEffect } from 'react';
import IconsaxIcon from '../../components/IconsaxIcon';
import BackButton from '../../components/BackButton';
import { useApp } from '../../context/AppContext';
import { useAuth, ROLES } from '../../context/AuthContext';
import apiClient from '../../lib/apiClient';

export const AdminUsersPage = () => {
  const { showToast, adminUsers, refreshBackendData } = useApp();
  const { profile: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUserData, setNewUserData] = useState({ name: '', email: '', role: ROLES.CUSTOMER, balance: 0 });

  // Sync with live AppContext adminUsers (updated via Socket.IO admin:sync)
  useEffect(() => {
    if (Array.isArray(adminUsers) && adminUsers.length > 0) {
      setUsers(adminUsers);
    }
  }, [adminUsers]);

  // Fetch live users from backend on mount
  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      try {
        const res = await apiClient.get('/admin/users');
        const list = res.data?.users;
        setUsers(Array.isArray(list) ? list : []);
      } catch {
        setUsers([]);
      } finally {
        setLoading(false);
      }
    };
    if (currentUser?.role === ROLES.ADMIN) {
      fetchUsers();
    } else {
      setLoading(false);
    }
  }, [currentUser?.role]);

  const roleCounts = {
    ALL: users.length,
    [ROLES.ADMIN]: users.filter(u => u.role === ROLES.ADMIN).length,
    [ROLES.CUSTOMER]: users.filter(u => u.role === ROLES.CUSTOMER).length,
    [ROLES.VENDOR]: users.filter(u => u.role === ROLES.VENDOR).length,
    [ROLES.RIDER]: users.filter(u => u.role === ROLES.RIDER || u.role === 'courier').length,
  };

  const filteredUsers = users.filter(u => {
    const name = u.full_name || u.name || u.email || '';
    const email = u.email || '';
    const biz = u.business_name || '';
    const q = search.toLowerCase();
    const matchesSearch = name.toLowerCase().includes(q) || email.toLowerCase().includes(q) || biz.toLowerCase().includes(q);
    const normalizedRole = u.role === 'courier' ? ROLES.RIDER : u.role;
    const matchesRole = roleFilter === 'ALL' || normalizedRole === roleFilter;
    return matchesSearch && matchesRole;
  });

  const toggleStatus = async (id) => {
    try {
      const res = await apiClient.patch(`/admin/users/${id}/status`);
      const updated = res.data?.user;
      if (updated) {
        setUsers(prev => prev.map(u => (u.id === id ? updated : u)));
        showToast(
          `User ${updated.full_name || updated.email} is now ${updated.status}`,
          updated.status === 'Active' ? 'success' : 'warning'
        );
        refreshBackendData();
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update user status.', 'error');
    }
  };

  const handleAddUser = (e) => {
    e.preventDefault();
    showToast('To create a system account, the user should register via the signup page.', 'info');
    setShowAddModal(false);
    setNewUserData({ name: '', email: '', role: ROLES.CUSTOMER, balance: 0 });
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case ROLES.ADMIN:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EAF8D8] text-[#079B48]">Admin</span>;
      case ROLES.VENDOR:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFF6E5] text-[#F28C00]">Vendor</span>;
      case ROLES.RIDER:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E8F1FC] text-[#087F3C]">Rider</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F5F6F5] text-[#171917]">Customer</span>;
    }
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
            Account & Permission Management
          </h2>
          <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92]">
            Supervise user access, role assignments, and account statuses across SMILE FOOD
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="h-11 px-5 rounded-full bg-[#079B48] hover:bg-[#087F3C] text-white text-[13px] font-bold transition-all shadow-md shadow-[#079B48]/20 flex items-center gap-2 self-start sm:self-auto"
        >
          <IconsaxIcon name="add" size={16} color="white" />
          <span>Add New Account</span>
        </button>
      </div>

      {/* Role Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'ALL', label: 'All Users', count: roleCounts.ALL },
          { id: ROLES.ADMIN, label: 'Admins', count: roleCounts[ROLES.ADMIN] },
          { id: ROLES.CUSTOMER, label: 'Customers', count: roleCounts[ROLES.CUSTOMER] },
          { id: ROLES.VENDOR, label: 'Vendors', count: roleCounts[ROLES.VENDOR] },
          { id: ROLES.RIDER, label: 'Riders', count: roleCounts[ROLES.RIDER] },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setRoleFilter(tab.id)}
            className={`px-4 py-2 rounded-2xl text-[13px] font-bold transition-all flex items-center gap-2 ${
              roleFilter === tab.id
                ? 'bg-[#079B48] text-white shadow-sm'
                : 'bg-white dark:bg-[#181F1A] text-[#777D79] dark:text-[#8E9A92] hover:bg-[#EAF8D8] hover:text-[#079B48] border border-[#EEEEEE] dark:border-[#27332A]'
            }`}
          >
            <span>{tab.label}</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] ${
              roleFilter === tab.id ? 'bg-white/25 text-white' : 'bg-[#F5F6F5] dark:bg-[#202922]'
            }`}>
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="smile-card p-4 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-2xl">
        <div className="flex items-center px-3 gap-2.5 bg-[#F5F6F5] dark:bg-[#202922] rounded-xl border border-[#EEEEEE] dark:border-[#27332A]">
          <IconsaxIcon name="search" size={16} color="#777D79" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts by name or email address..."
            className="w-full py-2.5 bg-transparent text-[13px] font-medium text-[#171917] dark:text-[#F0F5F2] focus:outline-none"
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Clear Search" className="text-[#777D79] hover:text-[#171917] dark:hover:text-[#F0F5F2]">
              <IconsaxIcon name="close" size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Users Table */}
      <div className="smile-card bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[32px] overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-[#079B48] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="w-16 h-16 rounded-full bg-[#EAF8D8] dark:bg-[#14301C] flex items-center justify-center mb-4">
              <IconsaxIcon name="people" size={28} color="#079B48" />
            </div>
            <h3 className="text-[16px] font-bold text-[#171917] dark:text-[#F0F5F2] mb-1">
              {search || roleFilter !== 'ALL' ? 'No matching accounts' : 'No registered users yet'}
            </h3>
            <p className="text-[13px] text-[#777D79] dark:text-[#8E9A92] max-w-xs">
              {search || roleFilter !== 'ALL'
                ? 'Try adjusting your search or filter.'
                : 'User accounts appear here as people sign up on the platform.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEEEEE] dark:border-[#27332A] bg-[#FAFAFA] dark:bg-[#141A16] text-[12px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">
                  <th className="py-4 px-6">User / Account</th>
                  <th className="py-4 px-6">Role</th>
                  <th className="py-4 px-6">Status</th>
                  <th className="py-4 px-6">Wallet Balance</th>
                  <th className="py-4 px-6">Activity</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE] dark:divide-[#27332A] text-[13px]">
                {filteredUsers.map(user => {
                  const displayName = user.full_name || user.name || user.email || '—';
                  return (
                  <tr key={user.id} className="hover:bg-[#F5F6F5]/60 dark:hover:bg-[#202922]/50 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EAF8D8] text-[#079B48] flex items-center justify-center font-bold text-sm">
                          {displayName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-[#171917] dark:text-[#F0F5F2] leading-tight">
                            {displayName}
                            {user.business_name ? (
                              <span className="ml-1.5 text-[11px] font-semibold text-[#079B48]">({user.business_name})</span>
                            ) : null}
                          </p>
                          <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92]">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6">
                      {getRoleBadge(user.role)}
                    </td>
                    <td className="py-4 px-6">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        (user.status || 'Active') === 'Active'
                          ? 'bg-[#EAF8D8] text-[#079B48]'
                          : 'bg-[#FDECEC] text-[#D95353]'
                      }`}>
                        {user.status || 'Active'}
                      </span>
                    </td>
                    <td className="py-4 px-6 font-bold font-['Outfit'] text-[#171917] dark:text-[#F0F5F2]">
                      ₦{(user.wallet_balance || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-4 px-6 text-[#777D79] dark:text-[#8E9A92] text-[12px]">
                      {user.order_count > 0 ? `${user.order_count} orders` : `Joined ${user.created_at ? new Date(user.created_at).toLocaleDateString('en-GB') : 'recently'}`}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => toggleStatus(user.id)}
                          title={(user.status || 'Active') === 'Active' ? 'Suspend Account' : 'Reactivate Account'}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all border border-[#EEEEEE] dark:border-[#27332A] hover:border-[#079B48] text-[#171917] dark:text-[#F0F5F2]"
                        >
                          {(user.status || 'Active') === 'Active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[32px] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEEEEE] dark:border-[#27332A]">
              <h3 className="text-[18px] font-extrabold text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
                Create System Account
              </h3>
              <button onClick={() => setShowAddModal(false)} aria-label="Close Modal" className="p-1 rounded-full text-[#777D79] hover:text-[#171917] dark:hover:text-white">
                <IconsaxIcon name="close" size={16} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF6E5] border border-[#F28C00]/20">
              <p className="text-[13px] font-semibold text-[#F28C00]">
                ℹ️ Users must self-register via the Sign Up page. Direct account creation is disabled to maintain security and audit integrity.
              </p>
            </div>

            <form onSubmit={handleAddUser} className="space-y-4">
              <div>
                <label className="block text-[12px] font-bold text-[#171917] dark:text-[#F0F5F2] mb-1">Full Name / Business Name</label>
                <input
                  type="text"
                  value={newUserData.name}
                  onChange={(e) => setNewUserData({ ...newUserData, name: e.target.value })}
                  placeholder="e.g. Bukka Hut Restaurant"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#EEEEEE] dark:border-[#27332A] bg-[#F5F6F5] dark:bg-[#202922] text-[13px] font-medium text-[#171917] dark:text-[#F0F5F2] focus:outline-none focus:border-[#079B48]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold text-[#171917] dark:text-[#F0F5F2] mb-1">Email Address</label>
                <input
                  type="email"
                  value={newUserData.email}
                  onChange={(e) => setNewUserData({ ...newUserData, email: e.target.value })}
                  placeholder="name@smilefood.com"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#EEEEEE] dark:border-[#27332A] bg-[#F5F6F5] dark:bg-[#202922] text-[13px] font-medium text-[#171917] dark:text-[#F0F5F2] focus:outline-none focus:border-[#079B48]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2.5 rounded-xl text-[12px] font-bold text-[#777D79]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#079B48] hover:bg-[#087F3C] text-white text-[12px] font-bold shadow-sm"
                >
                  Understood
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersPage;

