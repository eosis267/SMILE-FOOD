import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { isSupabaseReady, updateUserProfileInBackend } from '../lib/supabaseService';
import { validateProfileUpdate, sanitizeErrorResponse } from '../lib/apiSecurity';
import apiClient from '../lib/apiClient';

/**
 * SMILE FOOD — Auth Context (Protected, Tab-Isolated, Backend-Verified)
 * Authenticates against the Backend JWT API (or Supabase Auth when configured).
 * Stores session exclusively in sessionStorage for cross-tab role isolation.
 * Zero hardcoded demo accounts or client-side auth bypasses.
 */

const AuthContext = createContext();

export const ROLES = {
  ADMIN: 'admin',
  CUSTOMER: 'customer',
  VENDOR: 'vendor',
  RIDER: 'rider',
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const fetchProfile = useCallback(async (userId) => {
    if (isSupabaseReady()) {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, full_name, phone, avatar_url, business_name, role, wallet_balance, created_at')
          .eq('id', userId)
          .single();
        if (error) throw error;
        setProfile(data);
        return data;
      } catch {
        return null;
      }
    }

    const token = sessionStorage.getItem('smilefood_auth_token');
    if (!token) return null;
    try {
      const { data } = await apiClient.get('/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      sessionStorage.setItem('smilefood_auth_user', JSON.stringify(data.user));
      return data.profile;
    } catch {
      return null;
    }
  }, []);

  // ─── Initialize session on mount (verify token with backend) ───────────────
  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      // Remove any legacy unverified demo storage
      sessionStorage.removeItem('smilefood_demo_user');

      try {
        if (isSupabaseReady()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (mounted && session?.user) {
            setUser(session.user);
            await fetchProfile(session.user.id);
          }
        } else {
          const token = sessionStorage.getItem('smilefood_auth_token');
          if (token) {
            const { data } = await apiClient.get('/auth/me');
            if (mounted && data?.user) {
              setUser(data.user);
              setProfile(data.profile);
              sessionStorage.setItem('smilefood_auth_user', JSON.stringify(data.user));
            }
          }
        }
      } catch {
        sessionStorage.removeItem('smilefood_auth_token');
        sessionStorage.removeItem('smilefood_auth_user');
        if (mounted) {
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initAuth();

    let subscription;
    if (isSupabaseReady()) {
      try {
        const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (!mounted) return;
          if (session?.user) {
            setUser(session.user);
            await fetchProfile(session.user.id);
          } else if (event === 'SIGNED_OUT') {
            setUser(null);
            setProfile(null);
          }
        });
        subscription = data?.subscription;
      } catch {
        // Ignore if Supabase not active
      }
    }

    return () => {
      mounted = false;
      subscription?.unsubscribe?.();
    };
  }, [fetchProfile]);

  // ─── Sign Up (Backend-Verified) ────────────────────────────────────────────
  const signUp = async ({ email, password, fullName, role = ROLES.CUSTOMER, phone = '', businessName = '' }) => {
    setAuthError(null);
    try {
      if (isSupabaseReady()) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName, role, phone, business_name: businessName } },
        });
        if (error) throw error;
        return { success: true, data };
      }

      const { data } = await apiClient.post('/auth/signup', {
        email,
        password,
        fullName,
        role,
        phone,
        businessName,
      });

      sessionStorage.setItem('smilefood_auth_token', data.token);
      sessionStorage.setItem('smilefood_auth_user', JSON.stringify(data.user));
      setUser(data.user);
      setProfile(data.profile);
      return { success: true, data };
    } catch (err) {
      const msg = err.response?.data?.error || sanitizeErrorResponse(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  // ─── Sign In (Backend-Verified) ────────────────────────────────────────────
  const signIn = async ({ email, password }) => {
    setAuthError(null);
    try {
      if (isSupabaseReady()) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return { success: true, data };
      }

      const { data } = await apiClient.post('/auth/login', { email, password });
      sessionStorage.setItem('smilefood_auth_token', data.token);
      sessionStorage.setItem('smilefood_auth_user', JSON.stringify(data.user));
      setUser(data.user);
      setProfile(data.profile);
      return { success: true, data, role: data.profile?.role };
    } catch (err) {
      const msg = err.response?.data?.error || sanitizeErrorResponse(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!isSupabaseReady()) {
      const msg = 'Google OAuth requires Supabase configuration. Please sign in with email & password.';
      setAuthError(msg);
      return { success: false, error: msg };
    }
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err) {
      const msg = sanitizeErrorResponse(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const resetPassword = async (email) => {
    setAuthError(null);
    if (!isSupabaseReady()) {
      return { success: false, error: 'Password reset emails require Supabase configuration.' };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      const msg = sanitizeErrorResponse(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const updatePassword = async (newPassword) => {
    setAuthError(null);
    if (!isSupabaseReady()) {
      return { success: false, error: 'Password update requires Supabase configuration.' };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      const msg = sanitizeErrorResponse(err);
      setAuthError(msg);
      return { success: false, error: msg };
    }
  };

  const updateUserProfile = async (updates) => {
    if (!user) {
      return { success: false, error: 'Authentication required to update profile.' };
    }
    const validation = validateProfileUpdate(updates);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    try {
      if (isSupabaseReady()) {
        const result = await updateUserProfileInBackend(user.id, updates);
        if (!result.success) return result;
        setProfile(prev => ({ ...prev, ...result.data }));
        return { success: true, data: result.data };
      }

      const { data } = await apiClient.patch('/auth/profile', updates);
      sessionStorage.setItem('smilefood_auth_user', JSON.stringify(data.user));
      setUser(data.user);
      setProfile(data.profile);
      return { success: true, data: data.profile };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || sanitizeErrorResponse(err) };
    }
  };

  const deleteAccount = async () => {
    await signOut();
    return { success: true };
  };

  const signOut = async () => {
    if (isSupabaseReady()) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore
      }
    }
    sessionStorage.removeItem('smilefood_auth_token');
    sessionStorage.removeItem('smilefood_auth_user');
    sessionStorage.removeItem('smilefood_demo_user');
    setUser(null);
    setProfile(null);
  };

  const syncWalletBalanceFromBackend = useCallback((newBalance) => {
    const clean = Number(newBalance || 0);
    setProfile(prev => (prev ? { ...prev, wallet_balance: clean } : prev));
  }, []);

  const hasPermission = (requiredRole) => {
    if (!user) return false;
    return userRole === requiredRole;
  };

  const verifyActionAuthorization = (requiredRole, actionDescription) => {
    if (!user) {
      return { authorized: false, status: 401, error: 'Authentication required. Please log in.' };
    }
    if (userRole !== requiredRole) {
      return {
        authorized: false,
        status: 403,
        error: `Forbidden: ${actionDescription || 'Operation'} requires ${requiredRole} clearance.`,
      };
    }
    return { authorized: true, status: 200 };
  };

  const rawRole = user ? (profile?.role || user?.user_metadata?.role || ROLES.CUSTOMER) : null;
  const userRole = rawRole === 'courier' ? ROLES.RIDER : rawRole;
  const isAuthenticated = !!user;
  const displayName = profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || '';
  const walletBalance = Number(profile?.wallet_balance ?? 0);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authError,
        setAuthError,
        isAuthenticated,
        userRole,
        displayName,
        walletBalance,
        signUp,
        signIn,
        signInWithGoogle,
        resetPassword,
        updatePassword,
        deleteAccount,
        signOut,
        fetchProfile,
        updateUserProfile,
        syncWalletBalanceFromBackend,
        hasPermission,
        verifyActionAuthorization,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};

export default AuthProvider;
