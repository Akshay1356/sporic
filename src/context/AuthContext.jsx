import { useState, useEffect, useCallback, useMemo } from 'react';
import { AuthContext } from './authContextInstance';
import { authService } from '../services/authService';

export function AuthProvider({ children, service = authService }) {
  const [authState, setAuthState] = useState(() => service.getSnapshot());

  useEffect(() => {
    let active = true;

    const unsubscribe = service.subscribe((snapshot) => {
      if (active) {
        setAuthState(snapshot);
      }
    });

    // StrictMode-safe single-flight session restoration via HttpOnly refresh cookie
    service.initializeSession().then((snapshot) => {
      if (active) {
        setAuthState(snapshot);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [service]);

  const sendOtp = useCallback(
    (email, purpose) => service.sendOtp(email, purpose),
    [service]
  );

  const verifyOtp = useCallback(
    (email, otp, purpose, otpToken) => service.verifyOtp(email, otp, purpose, otpToken),
    [service]
  );

  const register = useCallback(
    (registrationData) => service.register(registrationData),
    [service]
  );

  const loginWithPassword = useCallback(
    (email, password, expectedRole) => service.loginWithPassword(email, password, expectedRole),
    [service]
  );

  const loginWithOtp = useCallback(
    (email, otp, expectedRole, otpToken) =>
      service.loginWithOtp(email, otp, expectedRole, otpToken),
    [service]
  );

  const logout = useCallback(() => service.logout(), [service]);

  const refreshUser = useCallback(() => service.getMe(), [service]);

  const updateProfile = useCallback(
    (profileData) => service.updateProfile(profileData),
    [service]
  );

  const retrySessionRestore = useCallback(
    () => service.initializeSession({ force: true }),
    [service]
  );

  // Never expose raw accessToken in React context state
  const contextValue = useMemo(
    () => ({
      user: authState.user,
      status: authState.status,
      role: authState.role,
      isAuthenticated: authState.isAuthenticated,
      isInitializing: authState.isInitializing,
      isUnavailable: authState.isUnavailable,
      error: authState.error,
      sendOtp,
      verifyOtp,
      register,
      loginWithPassword,
      loginWithOtp,
      logout,
      refreshUser,
      updateProfile,
      retrySessionRestore,
    }),
    [
      authState,
      sendOtp,
      verifyOtp,
      register,
      loginWithPassword,
      loginWithOtp,
      logout,
      refreshUser,
      updateProfile,
      retrySessionRestore,
    ]
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export default AuthProvider;
