import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '@/services/authService';
import { toast } from 'sonner';
import { clearSessionExpired } from '@/lib/sessionExpiry';

export function useAuth() {
  const [user, setUser] = useState(authService.getCurrentUser());
  const [isAuthenticated, setIsAuthenticated] = useState(authService.isAuthenticated());
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  // Check authentication status
  const checkAuth = useCallback(() => {
    const currentUser = authService.getCurrentUser();
    const currentAuthStatus = authService.isAuthenticated();

    setUser(currentUser);
    setIsAuthenticated(currentAuthStatus);

    return currentAuthStatus;
  }, []);

  // Logout function
  const logout = useCallback(async () => {
    try {
      await authService.logout();

      setUser(null);
      setIsAuthenticated(false);

      toast.success("Logged out successfully");

      // Use replace to prevent back navigation
      navigate("/login", { replace: true });
    } catch (error) {
      console.error('Logout error:', error);
      toast.error("Logout failed");

      // Even if logout fails, clear local state and redirect
      console.log('Logout failed, but clearing local state and redirecting');
      setUser(null);
      setIsAuthenticated(false);
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  // Login function
  const login = useCallback(async (credentials: { email: string; password: string }) => {
    try {
      clearSessionExpired();
      const result = await authService.login(credentials);
      setUser(result.user);
      setIsAuthenticated(true);
      return result;
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
      console.error('Login error:', error);
      throw error;
    }
  }, []);

  // Listen for storage changes (logout from other tabs)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'auth_token' || e.key === 'refresh_token' || e.key === 'user') {
        checkAuth();
      }
    };
    const handlePageShow = () => checkAuth();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkAuth();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [checkAuth]);

  // Initial auth check — runs once and signals loading is done
  useEffect(() => {
    checkAuth();
    setIsLoading(false);
  }, [checkAuth]);

  return {
    user,
    isAuthenticated,
    isLoading,
    login,
    logout,
    checkAuth,
  };
}