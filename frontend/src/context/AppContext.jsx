import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { INITIAL_KPIS } from '../data/mockData';
import { EXPANDED_FOOD_CATALOGUE } from '../data/foodCatalogue';
import { exportOrdersPDF } from '../data/ledgerService';
import apiClient from '../lib/apiClient';
import {
  createRealtimeTransport,
  getRoomsForSession,
  playNotificationChime,
  REALTIME_EVENTS,
  triggerNativeNotification,
} from '../lib/realtimeService';
import { useAuth } from './AuthContext';

const AppContext = createContext();

function normalizeNotification(n) {
  return {
    ...n,
    is_read: n.is_read ?? n.read ?? false,
    read: n.read ?? n.is_read ?? false,
    message: n.message || n.description || '',
    description: n.description || n.message || '',
    status_tag: n.status_tag || (n.type === 'payment' ? 'success' : 'info'),
    recipient_role: n.recipient_role || 'admin',
    time: n.time || (n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'),
  };
}

export const AppProvider = ({ children }) => {
  const { user, userRole, displayName, isAuthenticated, syncWalletBalanceFromBackend } = useAuth();
  const transportRef = useRef(null);
  const toastTimerRef = useRef(null);

  const sessionRef = useRef({ user, userRole, displayName });
  useEffect(() => {
    sessionRef.current = { user, userRole, displayName };
  }, [user, userRole, displayName]);

  // Clear any legacy localStorage/sessionStorage caches once
  useEffect(() => {
    if (!localStorage.getItem('smilefood_data_cleared_v3')) {
      localStorage.removeItem('smilefood_orders');
      localStorage.removeItem('smilefood_ledger');
      localStorage.removeItem('smilefood_wallet_txs');
      localStorage.removeItem('smilefood_notifications');
      localStorage.removeItem('smilefood_cart');
      localStorage.removeItem('smilefood_saved_cards');
      localStorage.removeItem('smilefood_saved_addresses');
      sessionStorage.removeItem('smilefood_auth_token');
      sessionStorage.removeItem('smilefood_auth_user');
      sessionStorage.removeItem('smilefood_demo_user');
      localStorage.setItem('smilefood_data_cleared_v3', '1');
    }
  }, []);

  // 1. Dark Mode State (UI preference only — never auth)
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('smilefood_dark_mode');
    return saved ? JSON.parse(saved) : false;
  });

  useEffect(() => {
    localStorage.setItem('smilefood_dark_mode', JSON.stringify(darkMode));
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      transportRef.current?.emit(REALTIME_EVENTS.THEME_SYNC, { darkMode: next });
      return next;
    });
  };

  // 2. Toast State
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = useCallback((message, type = 'success', title = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ message, type, title, id: Date.now() });
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 4200);
  }, []);

  // 3. Backend-Authoritative State (starts completely empty / zero)
  const [orders, setOrders] = useState([]);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [allNotifications, setAllNotifications] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminOverview, setAdminOverview] = useState(null);
  const [dishes, setDishes] = useState(EXPANDED_FOOD_CATALOGUE);

  // Fetch authoritative dishes/menu from backend database
  const fetchDishes = useCallback(async () => {
    try {
      const res = await apiClient.get('/dishes');
      if (Array.isArray(res.data?.dishes) && res.data.dishes.length > 0) {
        setDishes(res.data.dishes);
      }
    } catch {
      // Fallback to initial catalogue if backend not reachable
    }
  }, []);

  useEffect(() => {
    fetchDishes();
  }, [fetchDishes]);

  const addDish = async (dishData) => {
    try {
      const res = await apiClient.post('/dishes', dishData);
      if (res.data?.dish) {
        setDishes(prev => [res.data.dish, ...prev]);
        showToast(`"${res.data.dish.name}" added to menu!`, 'success');
        return { success: true, dish: res.data.dish };
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to add dish.';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const updateDish = async (id, dishData) => {
    try {
      const res = await apiClient.patch(`/dishes/${id}`, dishData);
      if (res.data?.dish) {
        setDishes(prev => prev.map(d => d.id === id ? res.data.dish : d));
        showToast('Dish updated successfully!', 'success');
        return { success: true, dish: res.data.dish };
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update dish.';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  // Fetch initial state from Backend whenever authenticated session changes
  const refreshBackendData = useCallback(async () => {
    if (!isAuthenticated) {
      setOrders([]);
      setLedgerEntries([]);
      setTransactions([]);
      setAllNotifications([]);
      setAdminUsers([]);
      setAdminOverview(null);
      return;
    }

    try {
      const [ordersRes, walletRes, notifsRes] = await Promise.allSettled([
        apiClient.get('/orders'),
        apiClient.get('/wallet'),
        apiClient.get('/notifications'),
      ]);

      if (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value.data?.orders)) {
        setOrders(ordersRes.value.data.orders);
      }
      if (walletRes.status === 'fulfilled') {
        if (Array.isArray(walletRes.value.data?.transactions)) {
          setTransactions(walletRes.value.data.transactions);
        }
        if (walletRes.value.data?.balance !== undefined) {
          syncWalletBalanceFromBackend(walletRes.value.data.balance);
        }
      }
      if (notifsRes.status === 'fulfilled' && Array.isArray(notifsRes.value.data?.notifications)) {
        setAllNotifications(notifsRes.value.data.notifications.map(normalizeNotification));
      }

      if (userRole === 'admin') {
        const [ledgerRes, usersRes, overviewRes] = await Promise.allSettled([
          apiClient.get('/admin/ledger'),
          apiClient.get('/admin/users'),
          apiClient.get('/admin/overview'),
        ]);
        if (ledgerRes.status === 'fulfilled' && Array.isArray(ledgerRes.value.data?.ledger)) {
          setLedgerEntries(ledgerRes.value.data.ledger);
        }
        if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value.data?.users)) {
          setAdminUsers(usersRes.value.data.users);
        }
        if (overviewRes.status === 'fulfilled' && overviewRes.value.data) {
          setAdminOverview(overviewRes.value.data);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch backend state:', err);
    }
  }, [isAuthenticated, userRole, syncWalletBalanceFromBackend]);

  useEffect(() => {
    refreshBackendData();
  }, [refreshBackendData]);

  // Filter notifications for current tab's active role / user
  const notifications = useMemo(() => {
    const normalizedRole = userRole === 'courier' ? 'rider' : userRole;
    if (!normalizedRole) return [];
    return allNotifications.filter(n => {
      if (n.recipient_id && user?.id && n.recipient_id === user.id) return true;
      return n.recipient_role === normalizedRole;
    });
  }, [allNotifications, userRole, user?.id]);

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.is_read && !n.read).length,
    [notifications]
  );

  const markNotificationAsRead = useCallback(async (id) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setAllNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true, read: true } : n)));
    } catch {
      // Wait for backend approval
    }
  }, []);

  const markAllNotificationsAsRead = useCallback(async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      const normalizedRole = sessionRef.current.userRole === 'courier' ? 'rider' : sessionRef.current.userRole;
      setAllNotifications(prev =>
        prev.map(n =>
          n.recipient_role === normalizedRole || (sessionRef.current.user?.id && n.recipient_id === sessionRef.current.user.id)
            ? { ...n, is_read: true, read: true }
            : n
        )
      );
    } catch {
      // Wait for backend approval
    }
  }, []);

  // 4. Live Computed Regional Stats & KPIs (zeroed when no orders exist)
  const regionalStats = useMemo(() => {
    const regions = [
      { name: 'Central area', color: '#079B48' },
      { name: 'South-Western area', color: '#D5F28A' },
      { name: 'Eastern area', color: '#F28C00' },
    ];
    const total = orders.length;
    return regions.map(r => {
      const count = orders.filter(o => (o.region || 'Central area') === r.name).length;
      return {
        name: r.name,
        color: r.color,
        orders: count,
        value: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    });
  }, [orders]);

  const kpis = useMemo(() => {
    const totalOrderCount = orders.length;
    const completedOrders = orders.filter(o => o.stateMachineStep === 'Delivered');
    const totalRevenue = completedOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
    const activeInTransit = orders.filter(
      o => o.stateMachineStep !== 'Delivered' && o.stateMachineStep !== 'Cancelled'
    ).length;

    return {
      ...INITIAL_KPIS,
      monthlyDelivery: {
        ...INITIAL_KPIS.monthlyDelivery,
        value: `${totalOrderCount} order${totalOrderCount !== 1 ? 's' : ''}`,
        rawCount: totalOrderCount,
      },
      earnedFunds: {
        ...INITIAL_KPIS.earnedFunds,
        value: `₦${totalRevenue.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        rawAmount: totalRevenue,
      },
      activeOrders: {
        value: activeInTransit,
        label: 'Active Orders',
        trend: '',
        isPositive: true,
        subtitle: 'in progress',
      },
    };
  }, [orders]);

  // 5. Socket.IO + Cross-Tab Real-Time Transport
  useEffect(() => {
    const transport = createRealtimeTransport();
    transportRef.current = transport;

    const handleIncomingNotifications = (incomingList) => {
      if (!Array.isArray(incomingList) || incomingList.length === 0) return;
      const normalized = incomingList.map(normalizeNotification);

      setAllNotifications(prev => {
        const existingIds = new Set(prev.map(p => p.id));
        const fresh = normalized.filter(n => !existingIds.has(n.id));
        if (fresh.length === 0) return prev;
        return [...fresh, ...prev].slice(0, 100);
      });

      const currentRole = sessionRef.current.userRole === 'courier' ? 'rider' : sessionRef.current.userRole;
      const currentUserId = sessionRef.current.user?.id;
      const matching = normalized.filter(
        n => n.recipient_role === currentRole || (currentUserId && n.recipient_id === currentUserId)
      );

      if (matching.length > 0) {
        const latest = matching[0];
        playNotificationChime(latest.status_tag);
        triggerNativeNotification(latest.title || 'SMILE FOOD', latest.message, latest.id);
        showToast(latest.message, latest.status_tag || 'info', latest.title);
      }
    };

    const unsubs = [
      transport.on(REALTIME_EVENTS.ORDER_CREATED, (msg) => {
        const incomingOrder = msg.payload?.order;
        if (!incomingOrder) return;
        setOrders(prev => {
          if (prev.some(o => o.id === incomingOrder.id)) return prev;
          return [incomingOrder, ...prev];
        });
      }),
      transport.on(REALTIME_EVENTS.ORDER_STATUS_UPDATED, (msg) => {
        const updatedOrder = msg.payload?.order;
        if (!updatedOrder) return;
        setOrders(prev => prev.map(o => (o.id === updatedOrder.id ? { ...o, ...updatedOrder } : o)));
      }),
      transport.on(REALTIME_EVENTS.NOTIFICATION_NEW, (msg) => {
        handleIncomingNotifications(msg.payload?.notifications || []);
      }),
      transport.on(REALTIME_EVENTS.ADMIN_SYNC, (msg) => {
        if (sessionRef.current.userRole !== 'admin') return;
        if (Array.isArray(msg.payload?.users)) {
          setAdminUsers(msg.payload.users);
        }
        if (msg.payload?.overview) {
          setAdminOverview(msg.payload.overview);
        }
      }),
      transport.on(REALTIME_EVENTS.THEME_SYNC, (msg) => {
        if (typeof msg.payload?.darkMode === 'boolean') {
          setDarkMode(msg.payload.darkMode);
        }
      }),
    ];

    return () => {
      unsubs.forEach(fn => fn());
      transport.close();
      transportRef.current = null;
    };
  }, [showToast]);

  useEffect(() => {
    if (!transportRef.current) return;
    const rooms = getRoomsForSession(userRole, user?.id);
    transportRef.current.joinRooms(rooms);
    transportRef.current.reconnectSocket();
  }, [userRole, user?.id, isAuthenticated]);

  // 6. Search, Filters & Modal Controls
  const [searchQuery, setSearchQuery] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filters, setFilters] = useState({
    status: [],
    dateRange: 'Today',
    region: 'all',
    minAmount: 0,
    maxAmount: 100000,
  });

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [isLedgerModalOpen, setIsLedgerModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // 7. Backend-Approved Order Placement (updates frontend ONLY after backend approves)
  const placeOrderWithIdempotency = async (newOrder, idempotencyKey) => {
    try {
      const { data } = await apiClient.post('/orders', {
        items: newOrder.items,
        restaurant: newOrder.restaurant,
        customer: newOrder.customer,
        deliveryFee: newOrder.deliveryFee ?? 6.0,
        serviceFee: newOrder.serviceFee ?? 2.0,
        paymentMethod: newOrder.paymentMethod || 'Wallet',
        region: newOrder.region || 'Central area',
        idempotencyKey,
      });

      // Only update frontend state after backend 201 approval
      if (data.order) {
        setOrders(prev => (prev.some(o => o.id === data.order.id) ? prev : [data.order, ...prev]));
      }
      if (Array.isArray(data.ledgerEntries)) {
        setLedgerEntries(prev => [...data.ledgerEntries, ...prev]);
      }
      if (data.transaction) {
        setTransactions(prev => [data.transaction, ...prev]);
      }
      if (data.walletBalance !== undefined) {
        syncWalletBalanceFromBackend(data.walletBalance);
      }

      return { success: true, order: data.order };
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Order rejected by backend.';
      showToast(msg, 'error');
      return { success: false, error: msg, duplicate: !!err.response?.data?.duplicate };
    }
  };

  // 8. Backend-Approved Order State Transition (updates frontend ONLY after backend approves)
  const advanceOrderState = async (orderId, targetState, cancelReason = '') => {
    try {
      const { data } = await apiClient.patch(`/orders/${orderId}/state`, {
        targetState,
        cancelReason,
      });

      const updatedOrder = data.order;
      if (updatedOrder) {
        setOrders(prev => prev.map(o => (o.id === updatedOrder.id ? updatedOrder : o)));
        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder(updatedOrder);
        }
      }
      if (Array.isArray(data.ledgerEntries) && data.ledgerEntries.length > 0) {
        setLedgerEntries(prev => [...data.ledgerEntries, ...prev]);
      }
      if (data.transaction) {
        setTransactions(prev => [data.transaction, ...prev]);
      }
      if (data.walletBalance !== undefined) {
        syncWalletBalanceFromBackend(data.walletBalance);
      }

      if (targetState === 'Delivered') {
        showToast(`Order ${updatedOrder.orderNumber} delivered! Escrow split released.`, 'success');
      } else if (targetState === 'Cancelled') {
        showToast(`Order ${updatedOrder.orderNumber} cancelled.`, 'error');
      } else {
        showToast(`Order ${updatedOrder.orderNumber} → ${targetState.replace(/_/g, ' ')}`, 'success');
      }

      return { success: true, order: updatedOrder };
    } catch (err) {
      const msg = err.response?.data?.error || 'Backend rejected status update.';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  // 9. Backend-Approved Wallet Top-Up & Withdrawal
  const topUpWallet = async (amount, method = 'Card') => {
    try {
      const { data } = await apiClient.post('/wallet/topup', { amount, method });
      if (data.transaction) {
        setTransactions(prev => [data.transaction, ...prev]);
      }
      if (data.balance !== undefined) {
        syncWalletBalanceFromBackend(data.balance);
      }
      return { success: true, balance: data.balance, transaction: data.transaction };
    } catch (err) {
      const msg = err.response?.data?.error || 'Top-up rejected by backend.';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  const withdrawFromWallet = async (amount, destination = 'Bank Account') => {
    try {
      const { data } = await apiClient.post('/wallet/withdraw', { amount, destination });
      if (data.transaction) {
        setTransactions(prev => [data.transaction, ...prev]);
      }
      if (data.balance !== undefined) {
        syncWalletBalanceFromBackend(data.balance);
      }
      return { success: true, balance: data.balance, transaction: data.transaction };
    } catch (err) {
      const msg = err.response?.data?.error || 'Withdrawal rejected by backend.';
      showToast(msg, 'error');
      return { success: false, error: msg };
    }
  };

  // 10. PDF Export
  const handleExportPDF = () => {
    exportOrdersPDF(orders, kpis, regionalStats);
    showToast('Executive PDF Report generated & downloaded!', 'success');
  };

  return (
    <AppContext.Provider
      value={{
        darkMode,
        toggleDarkMode,
        orders,
        setOrders,
        kpis,
        regionalStats,
        searchQuery,
        setSearchQuery,
        filters,
        setFilters,
        isFilterModalOpen,
        setIsFilterModalOpen,
        selectedOrder,
        setSelectedOrder,
        isLedgerModalOpen,
        setIsLedgerModalOpen,
        mobileMenuOpen,
        setMobileMenuOpen,
        notifications,
        unreadCount,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        advanceOrderState,
        ledgerEntries,
        handleExportPDF,
        toastMessage,
        showToast,
        placeOrderWithIdempotency,
        transactions,
        setTransactions,
        topUpWallet,
        withdrawFromWallet,
        refreshBackendData,
        adminUsers,
        adminOverview,
        dishes,
        fetchDishes,
        addDish,
        updateDish,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
