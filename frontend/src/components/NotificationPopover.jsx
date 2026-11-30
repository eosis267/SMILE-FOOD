import React, { useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import IconsaxIcon from './IconsaxIcon';
import { useApp } from '../context/AppContext';
import { useAuth, ROLES } from '../context/AuthContext';

const STATUS_BADGE = {
  success: { bg: '#EAF8D8', text: '#149B57', icon: 'tick-circle', label: 'Success' },
  warning: { bg: '#FEF5E7', text: '#E6B83E', icon: 'clock', label: 'Action' },
  error:   { bg: '#FDECEC', text: '#D95353', icon: 'close-circle', label: 'Alert' },
  info:    { bg: '#EAF8D8', text: '#079B48', icon: 'package', label: 'Update' },
};

export const NotificationPopover = ({ isOpen, onClose }) => {
  const {
    notifications,
    unreadCount,
    orders,
    setSelectedOrder,
    markNotificationAsRead,
    markAllNotificationsAsRead,
  } = useApp();
  const { userRole } = useAuth();
  const navigate = useNavigate();
  const popoverRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleNotificationClick = (notif) => {
    markNotificationAsRead(notif.id);

    if (notif.order_id) {
      const targetOrder = orders.find(
        o => o.id === notif.order_id || o.orderNumber === notif.order_id || o.orderNumber === `#${notif.order_id}`
      );
      if (userRole === ROLES.ADMIN) {
        if (targetOrder) setSelectedOrder(targetOrder);
        navigate('/admin/orders');
      } else if (userRole === ROLES.CUSTOMER) {
        navigate('/customer/track');
      } else if (userRole === ROLES.VENDOR) {
        navigate('/vendor/orders');
      } else if (userRole === ROLES.RIDER) {
        navigate('/rider/deliveries');
      }
    }
    onClose();
  };

  const unreadList = notifications.filter(n => !n.is_read && !n.read);
  const readList = notifications.filter(n => n.is_read || n.read);

  const renderItem = (notif) => {
    const isUnread = !notif.is_read && !notif.read;
    const tag = STATUS_BADGE[notif.status_tag] || STATUS_BADGE.info;

    return (
      <div
        key={notif.id}
        onClick={() => handleNotificationClick(notif)}
        className={`py-3 px-2.5 rounded-2xl cursor-pointer transition-colors ${
          !isUnread
            ? 'opacity-75 hover:bg-[#F5F6F5] dark:hover:bg-[#202922]'
            : 'bg-[#EAF8D8]/35 dark:bg-[#14301C]/45 hover:bg-[#EAF8D8]/60'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-8 h-8 rounded-full shrink-0 flex items-center justify-center mt-0.5"
            style={{ backgroundColor: tag.bg, color: tag.text }}
          >
            <IconsaxIcon name={tag.icon} size={16} color={tag.text} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-[#171917] dark:text-[#F0F5F2] leading-tight truncate">
                {notif.title}
              </p>
              <span className="text-[10px] text-[#777D79] dark:text-[#8E9A92] shrink-0">
                {notif.time}
              </span>
            </div>
            <p className="text-[12px] text-[#777D79] dark:text-[#8E9A92] mt-0.5 leading-snug">
              {notif.message || notif.description}
            </p>
            <div className="flex items-center gap-2 mt-1.5">
              <span
                className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: tag.bg, color: tag.text }}
              >
                {tag.label}
              </span>
              {notif.order_id && (
                <span className="text-[10px] font-mono text-[#777D79] dark:text-[#8E9A92]">
                  Tap to view order →
                </span>
              )}
            </div>
          </div>
          {isUnread && (
            <span className="w-2 h-2 rounded-full bg-[#079B48] shrink-0 mt-1.5" />
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={popoverRef}
      className="absolute right-0 top-14 w-80 sm:w-96 bg-white dark:bg-[#181F1A] border border-[#EEEEEE] dark:border-[#27332A] rounded-[28px] shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95 duration-150"
    >
      <div className="flex items-center justify-between pb-3 border-b border-[#EEEEEE] dark:border-[#27332A]">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[15px] text-[#171917] dark:text-[#F0F5F2] font-['Outfit']">
            Notifications
          </span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#079B48] text-white">
            {unreadCount} new
          </span>
        </div>
        <button
          type="button"
          onClick={markAllNotificationsAsRead}
          className="text-[12px] font-semibold text-[#079B48] hover:underline"
        >
          Mark all as read
        </button>
      </div>

      <div className="max-h-[360px] overflow-y-auto space-y-1.5 py-2">
        {notifications.length === 0 ? (
          <p className="text-center text-[13px] text-[#777D79] py-8">
            No notifications at the moment
          </p>
        ) : (
          <>
            {unreadList.length > 0 && (
              <div className="space-y-1">
                <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#079B48]">
                  Unread ({unreadList.length})
                </p>
                {unreadList.map(renderItem)}
              </div>
            )}
            {readList.length > 0 && (
              <div className="space-y-1 pt-1">
                {unreadList.length > 0 && (
                  <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#777D79] dark:text-[#8E9A92]">
                    Earlier
                  </p>
                )}
                {readList.slice(0, 12).map(renderItem)}
              </div>
            )}
          </>
        )}
      </div>

      <div className="pt-2 border-t border-[#EEEEEE] dark:border-[#27332A] text-center">
        <span className="text-[11px] font-medium text-[#777D79] dark:text-[#8E9A92]">
          Real-time multi-role lifecycle alerts
        </span>
      </div>
    </div>
  );
};

export default NotificationPopover;
