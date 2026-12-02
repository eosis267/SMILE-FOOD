import axios from 'axios';
import { supabase } from './supabaseClient';
import { sanitizeErrorResponse } from './apiSecurity';

/**
 * SMILE FOOD — Authenticated API Client
 * Attaches tab-isolated JWT token from sessionStorage (or Supabase session)
 * and rejects unapproved backend mutations cleanly.
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ─── Request Interceptor: Attach Tab-Isolated Bearer Token ───────────────────
apiClient.interceptors.request.use(
  async (config) => {
    const token = sessionStorage.getItem('smilefood_auth_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
      return config;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        config.headers['Authorization'] = `Bearer ${session.access_token}`;
      }
    } catch {
      // No active session
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Response Interceptor: Handle 401 & Sanitize Errors ──────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const message = error.response?.data?.error || error.response?.data?.message || error.message;
    if (error.response?.data) {
      error.response.data.message = sanitizeErrorResponse(message);
    }
    if (error.response?.status === 401 && sessionStorage.getItem('smilefood_auth_token')) {
      sessionStorage.removeItem('smilefood_auth_token');
      sessionStorage.removeItem('smilefood_auth_user');
    }
    return Promise.reject(error);
  }
);

export default apiClient;
