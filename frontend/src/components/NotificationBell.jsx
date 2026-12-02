import React, { useState } from 'react';
import IconsaxIcon from './IconsaxIcon';
import NotificationPopover from './NotificationPopover';
import { useApp } from '../context/AppContext';
import {
  requestNativeNotificationPermission,
  unlockNotificationAudio,
} from '../lib/realtimeService';

export const NotificationBell = () => {
  const { unreadCount } = useApp();
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  const handleToggle = () => {
    unlockNotificationAudio();
    requestNativeNotificationPermission();
    setIsNotifOpen(prev => !prev);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#F5F6F5] dark:bg-[#202922] border border-[#EEEEEE] dark:border-[#27332A] flex items-center justify-center text-[#171917] dark:text-[#F0F5F2] hover:bg-[#EAF8D8] hover:text-[#079B48] transition-colors relative"
        aria-label={`Notifications (${unreadCount} unread)`}
      >
        <IconsaxIcon name="bell" size={20} />
        {unreadCount > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#079B48] text-white text-[10px] font-extrabold flex items-center justify-center ring-2 ring-white dark:ring-[#181F1A] shadow-sm"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <NotificationPopover
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
      />
    </div>
  );
};

export default NotificationBell;
