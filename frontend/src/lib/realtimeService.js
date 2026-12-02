import { io } from 'socket.io-client';
import { SOCKET_URL } from './apiClient.js';

/**
 * SMILE FOOD — Real-Time Transport & Room Synchronization Service
 *
 * Connects to the Backend Socket.IO server using the tab's sessionStorage JWT
 * AND bridges same-browser BroadcastChannel events (`THEME_SYNC`, etc.).
 * Strictly excludes authentication/session tokens from cross-tab broadcasts.
 */

const CHANNEL_NAME = 'smilefood_realtime_sync';

export const REALTIME_EVENTS = {
  ORDER_CREATED: 'order:created',
  ORDER_STATUS_UPDATED: 'order:status_updated',
  NOTIFICATION_NEW: 'notification:new',
  ADMIN_SYNC: 'admin:sync',
  ORDERS_SYNC: 'ORDERS_SYNC',
  LEDGER_SYNC: 'LEDGER_SYNC',
  TRANSACTIONS_SYNC: 'TRANSACTIONS_SYNC',
  NOTIFICATIONS_SYNC: 'NOTIFICATIONS_SYNC',
  THEME_SYNC: 'THEME_SYNC',
};

export function getRoomsForSession(userRole, userId) {
  const rooms = new Set();
  if (!userRole) return rooms;

  const normalizedRole = userRole === 'courier' ? 'rider' : userRole;
  rooms.add(`role:${normalizedRole}`);
  if (userId) {
    rooms.add(`role:${normalizedRole}:${userId}`);
    rooms.add(`user:${userId}`);
  }
  return rooms;
}

let sharedAudioCtx = null;
let audioUnlockInstalled = false;

function getSharedAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockNotificationAudio() {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Play a silent 1-frame buffer to unlock iOS/Android WebAudio inside the user gesture
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore audio unlock failures
  }
}

function installAudioUnlockHandlers() {
  if (audioUnlockInstalled || typeof window === 'undefined') return;
  audioUnlockInstalled = true;
  const unlock = () => {
    unlockNotificationAudio();
    if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
  window.addEventListener('click', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

installAudioUnlockHandlers();

export async function requestNativeNotificationPermission() {
  try {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'default') {
      return await Notification.requestPermission();
    }
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export function triggerNativeNotification(title = 'SMILE FOOD', body = '', tag = undefined) {
  try {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
    if (Notification.permission !== 'granted') return false;
    // silent: false lets the OS play its native machine notification sound
    new Notification(title, {
      body,
      tag: tag ? String(tag) : undefined,
      silent: false,
    });
    return true;
  } catch {
    return false;
  }
}

export function playNotificationChime(statusTag = 'info') {
  try {
    if (typeof window === 'undefined') return;

    // Tactile vibration on supported mobile devices (Android)
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(statusTag === 'error' ? [220, 90, 220] : [180, 80, 180]);
      } catch {}
    }

    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const play = () => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (statusTag === 'error') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(330, now + 0.14);
        osc.frequency.setValueAtTime(260, now + 0.28);
      } else if (statusTag === 'warning') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(783.99, now + 0.12);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(659.25, now);
        osc.frequency.setValueAtTime(880, now + 0.1);
        osc.frequency.setValueAtTime(1046.5, now + 0.2);
      }

      // Loud, clear gain (0.75 peak vs previous 0.06)
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.75, now + 0.025);
      gain.gain.setValueAtTime(0.65, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.start(now);
      osc.stop(now + 0.46);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function createRealtimeTransport() {
  let channel = null;
  let socket = null;
  let joinedRooms = new Set();
  const listeners = new Map();

  const dispatchLocal = (type, payload, targetRooms = null) => {
    if (Array.isArray(targetRooms) && targetRooms.length > 0 && joinedRooms.size > 0) {
      const matchesRoom = targetRooms.some(r => joinedRooms.has(r));
      if (!matchesRoom) return;
    }
    const handlers = listeners.get(type);
    if (handlers) {
      handlers.forEach(fn => {
        try {
          fn({ type, payload });
        } catch (err) {
          console.warn('Realtime handler error:', err);
        }
      });
    }
  };

  const ensureSocket = () => {
    if (typeof window === 'undefined') return null;
    const token = sessionStorage.getItem('smilefood_auth_token');
    if (!token) {
      if (socket) {
        socket.disconnect();
        socket = null;
      }
      return null;
    }

    if (!socket) {
      socket = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      socket.on(REALTIME_EVENTS.ORDER_CREATED, (payload) => {
        dispatchLocal(REALTIME_EVENTS.ORDER_CREATED, payload);
      });
      socket.on(REALTIME_EVENTS.ORDER_STATUS_UPDATED, (payload) => {
        dispatchLocal(REALTIME_EVENTS.ORDER_STATUS_UPDATED, payload);
      });
      socket.on(REALTIME_EVENTS.NOTIFICATION_NEW, (payload) => {
        dispatchLocal(REALTIME_EVENTS.NOTIFICATION_NEW, payload);
      });
      socket.on(REALTIME_EVENTS.ADMIN_SYNC, (payload) => {
        dispatchLocal(REALTIME_EVENTS.ADMIN_SYNC, payload);
      });
    }
    return socket;
  };

  const ensureChannel = () => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) {
      return null;
    }
    if (!channel) {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        const msg = event.data || {};
        if (!msg.type) return;
        dispatchLocal(msg.type, msg.payload, msg.targetRooms);
      };
    }
    return channel;
  };

  return {
    joinRooms(rooms) {
      joinedRooms = new Set(rooms);
      ensureChannel();
      ensureSocket();
    },
    reconnectSocket() {
      if (socket) {
        socket.disconnect();
        socket = null;
      }
      ensureSocket();
    },
    getJoinedRooms() {
      return Array.from(joinedRooms);
    },
    on(eventType, handler) {
      ensureChannel();
      if (!listeners.has(eventType)) {
        listeners.set(eventType, new Set());
      }
      listeners.get(eventType).add(handler);
      return () => {
        listeners.get(eventType)?.delete(handler);
      };
    },
    emit(eventType, payload = {}, targetRooms = null) {
      try {
        const ch = ensureChannel();
        if (ch) {
          ch.postMessage({
            type: eventType,
            payload,
            targetRooms,
            sentAt: Date.now(),
          });
        }
      } catch {
        channel = null;
      }
    },
    close() {
      try {
        channel?.close();
      } catch {}
      channel = null;
      try {
        socket?.disconnect();
      } catch {}
      socket = null;
      listeners.clear();
    },
  };
}
