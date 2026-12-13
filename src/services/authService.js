// Centralized Authentication & JWT Session Management Service
// - Access JWT stored strictly in JavaScript module memory (never localStorage/sessionStorage/cookies)
// - Refresh token managed strictly by backend HttpOnly cookie (`sporic_refresh_token`)
// - Single-flight refresh with race-safe epoch tracking

const LEGACY_LOCAL_AUTH_KEYS = [
  'sporic_auth_token',
  'sporic_user',
  'sporic_registered_users',
  'sporic_pending_otps',
];

const LEGACY_SESSION_OTP_PREFIX = 'otp_token_';

const NON_REFRESHABLE_AUTH_PATHS = new Set([
  '/auth/login',
  '/auth/login-otp',
  '/auth/register',
  '/auth/send-otp',
  '/auth/verify-otp',
  '/auth/refresh',
  '/auth/logout',
]);

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']);

function isPublicEndpoint(pathname, method) {
  if (NON_REFRESHABLE_AUTH_PATHS.has(pathname) || pathname === '/up') {
    return true;
  }
  if (method === 'GET' && (pathname === '/courses' || pathname.startsWith('/courses/') || pathname === '/categories')) {
    return true;
  }
  return false;
}

export const AUTH_STATUS = Object.freeze({
  INITIALIZING: 'initializing',
  AUTHENTICATED: 'authenticated',
  UNAUTHENTICATED: 'unauthenticated',
  UNAVAILABLE: 'unavailable',
});

export class AuthApiError extends Error {
  constructor(status, code, message, { isNetworkError = false } = {}) {
    super(message || 'Authentication request failed');
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code || 'AUTH_ERROR';
    this.isNetworkError = Boolean(isNetworkError);
    this.isAuthError = status === 401;
  }
}

function defaultBaseUrl() {
  const envUrl = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_API_URL : undefined;
  return (envUrl || '/api').replace(/\/+$/, '');
}

function getDefaultOrigin() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://localhost:5173';
}

function getBrowserStorage(kind) {
  if (typeof window === 'undefined') return null;
  try {
    return window[kind] || null;
  } catch {
    return null;
  }
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizePath(endpoint) {
  if (!endpoint) return '/';
  if (/^https?:\/\//i.test(endpoint)) {
    return new URL(endpoint).pathname;
  }
  const [pathname] = endpoint.split('?');
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

function defaultMessageForStatus(status) {
  switch (status) {
    case 400:
      return 'Request validation failed.';
    case 401:
      return 'Authentication is required or your session has expired.';
    case 403:
      return 'You do not have permission to perform this action.';
    case 409:
      return 'The request conflicts with an existing account record.';
    case 429:
      return 'Too many requests. Please wait before trying again.';
    default:
      return status >= 500
        ? 'The authentication service is temporarily unavailable.'
        : `Request failed with status ${status}.`;
  }
}

function defaultLocksImpl() {
  if (typeof navigator !== 'undefined' && navigator?.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks;
  }
  return null;
}

function defaultBroadcastChannelFactory() {
  if (typeof window !== 'undefined' && typeof BroadcastChannel === 'function') {
    return (channelName) => new BroadcastChannel(channelName);
  }
  return null;
}

function createInstanceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createAuthService({
  baseUrl = defaultBaseUrl(),
  fetchImpl = (...args) => fetch(...args),
  localStorageImpl = getBrowserStorage('localStorage'),
  sessionStorageImpl = getBrowserStorage('sessionStorage'),
  locksImpl = defaultLocksImpl(),
  broadcastChannelFactory = defaultBroadcastChannelFactory(),
} = {}) {
  const normalizedBase = String(baseUrl || '/api').replace(/\/+$/, '');
  const expectedBackendOrigin = /^https?:\/\//i.test(normalizedBase)
    ? new URL(normalizedBase).origin
    : getDefaultOrigin();
  const instanceId = createInstanceId();

  // Strictly in-memory session state (unresolved until initializeSession completes)
  let accessToken = null;
  let currentUser = null;
  let status = AUTH_STATUS.INITIALIZING;
  let lastError = null;
  let sessionEpoch = 0;

  let refreshPromise = null;
  let initPromise = null;
  let activeLogoutPromise = null;
  let activeLogoutCount = 0;
  let hasInitialized = false;

  // Ephemeral in-memory challenge & verification tokens (never persisted to storage)
  const otpTokens = new Map();
  const emailVerificationTokens = new Map();
  const listeners = new Set();

  let authChannel = null;
  if (typeof broadcastChannelFactory === 'function') {
    try {
      authChannel = broadcastChannelFactory('sporic_auth_channel');
      if (authChannel && typeof authChannel.unref === 'function') {
        authChannel.unref();
      }
    } catch {
      authChannel = null;
    }
  }

  function broadcastAuthEvent(type) {
    if (!authChannel || typeof authChannel.postMessage !== 'function') return;
    try {
      // Broadcast only non-sensitive lifecycle signal (never tokens, passwords, or OTPs)
      authChannel.postMessage({ type, senderId: instanceId });
    } catch {
      // Ignore closed/unsupported channel errors
    }
  }

  async function withCrossTabLock(fn) {
    if (locksImpl && typeof locksImpl.request === 'function') {
      try {
        return await locksImpl.request('sporic_auth_session_lock', fn);
      } catch {
        // If lock API rejects unexpectedly (e.g., restricted context), fall back safely
        return fn();
      }
    }
    return fn();
  }

  function getSnapshot() {
    return {
      user: currentUser,
      status,
      role: currentUser?.role || null,
      isAuthenticated: status === AUTH_STATUS.AUTHENTICATED && Boolean(currentUser),
      isInitializing: status === AUTH_STATUS.INITIALIZING,
      isUnavailable: status === AUTH_STATUS.UNAVAILABLE,
      error: lastError,
    };
  }

  function notify() {
    const snapshot = getSnapshot();
    for (const listener of listeners) {
      try {
        listener(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function clearLegacyAuthStorage() {
    try {
      if (localStorageImpl) {
        for (const key of LEGACY_LOCAL_AUTH_KEYS) {
          localStorageImpl.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access restrictions
    }

    try {
      if (sessionStorageImpl && typeof sessionStorageImpl.length === 'number') {
        const keysToRemove = [];
        for (let i = 0; i < sessionStorageImpl.length; i += 1) {
          const key = sessionStorageImpl.key(i);
          if (key && key.startsWith(LEGACY_SESSION_OTP_PREFIX)) {
            keysToRemove.push(key);
          }
        }
        for (const key of keysToRemove) {
          sessionStorageImpl.removeItem(key);
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }

  function resolveTrustedBackendUrl(endpoint) {
    if (typeof endpoint !== 'string' || !endpoint.trim()) {
      throw new AuthApiError(400, 'INVALID_ENDPOINT', 'Request endpoint is invalid.');
    }

    if (/^https?:\/\//i.test(endpoint)) {
      const parsed = new URL(endpoint);
      if (parsed.origin !== expectedBackendOrigin) {
        throw new AuthApiError(
          400,
          'UNTRUSTED_ORIGIN',
          'Refusing to send authentication requests to an external origin.'
        );
      }
      return parsed.toString();
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return `${normalizedBase}${cleanEndpoint}`;
  }

  async function parseResponseBody(response) {
    const contentType = response.headers?.get('content-type') || '';
    if (contentType.includes('application/json') || contentType.includes('+json')) {
      try {
        return await response.json();
      } catch {
        return null;
      }
    }
    try {
      const text = await response.text();
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return { rawText: text };
      }
    } catch {
      return null;
    }
  }

  function toHttpAuthError(statusCode, payload) {
    const apiErr = payload?.error;
    const code = apiErr?.code || `HTTP_${statusCode}`;
    const message = apiErr?.message || payload?.message || defaultMessageForStatus(statusCode);
    return new AuthApiError(statusCode, code, message, { isNetworkError: false });
  }

  async function rawFetch(endpoint, options = {}) {
    const url = resolveTrustedBackendUrl(endpoint);
    try {
      return await fetchImpl(url, options);
    } catch (err) {
      if (err instanceof AuthApiError) throw err;
      throw new AuthApiError(
        0,
        'NETWORK_ERROR',
        'Unable to reach the authentication server. Please check your connection and try again.',
        { isNetworkError: true }
      );
    }
  }

  async function requestJson(endpoint, options = {}) {
    const headers = {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    };

    const response = await rawFetch(endpoint, {
      ...options,
      headers,
    });

    const payload = await parseResponseBody(response);

    if (!response.ok || payload?.success === false) {
      throw toHttpAuthError(response.status, payload);
    }

    return payload;
  }

  function applyAuthenticatedSession(token, user, expectedEpoch) {
    if (!token || !user) {
      throw new AuthApiError(500, 'INVALID_AUTH_RESPONSE', 'Authentication response was incomplete.');
    }
    if (expectedEpoch !== undefined && sessionEpoch !== expectedEpoch) {
      throw new AuthApiError(401, 'SESSION_CANCELLED', 'Authentication session was ended.');
    }
    clearLegacyAuthStorage();
    accessToken = token;
    currentUser = user;
    status = AUTH_STATUS.AUTHENTICATED;
    lastError = null;
    hasInitialized = true;
    notify();
  }

  function clearLocalSession({ nextStatus = AUTH_STATUS.UNAUTHENTICATED, error = null, bumpEpoch = false } = {}) {
    if (bumpEpoch) {
      sessionEpoch += 1;
    }
    accessToken = null;
    currentUser = null;
    status = nextStatus;
    lastError = error;
    clearLegacyAuthStorage();
    notify();
  }

  // --- OTP Endpoints ---

  async function sendOtp(email, purpose = 'LOGIN') {
    const cleanEmail = normalizeEmail(email);
    const normalizedPurpose = String(purpose || 'LOGIN').trim().toUpperCase();

    const payload = await requestJson('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, purpose: normalizedPurpose }),
    });

    const data = payload?.data || {};
    if (data.otpToken) {
      otpTokens.set(`${normalizedPurpose}:${cleanEmail}`, data.otpToken);
    }
    return {
      otpToken: data.otpToken,
      expiresInSeconds: data.expiresInSeconds,
    };
  }

  async function verifyOtp(email, otp, purpose = 'REGISTER', otpTokenOverride = null) {
    const cleanEmail = normalizeEmail(email);
    const normalizedPurpose = String(purpose || 'REGISTER').trim().toUpperCase();
    const key = `${normalizedPurpose}:${cleanEmail}`;
    const otpToken = otpTokenOverride || otpTokens.get(key);

    if (!otpToken) {
      throw new AuthApiError(
        400,
        'OTP_TOKEN_MISSING',
        'Verification challenge is missing or expired. Please request a new OTP.'
      );
    }

    const payload = await requestJson('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({
        email: cleanEmail,
        otp: String(otp || '').trim(),
        otpToken,
        purpose: normalizedPurpose,
      }),
    });

    const data = payload?.data || {};
    if (normalizedPurpose === 'REGISTER' && data.verified && data.emailVerificationToken) {
      otpTokens.delete(key);
      emailVerificationTokens.set(cleanEmail, data.emailVerificationToken);
    }

    return {
      verified: Boolean(data.verified),
      email: data.email || cleanEmail,
      emailVerificationToken: data.emailVerificationToken || null,
    };
  }

  // --- Registration & Login ---

  async function register(registrationData) {
    const cleanEmail = normalizeEmail(registrationData?.email);
    const emailVerificationToken =
      registrationData?.emailVerificationToken || emailVerificationTokens.get(cleanEmail);

    if (!emailVerificationToken) {
      throw new AuthApiError(
        400,
        'VERIFICATION_TOKEN_MISSING',
        'Email verification is required before creating an account.'
      );
    }

    const requestBody = {
      email: cleanEmail,
      password: registrationData.password,
      fullName: String(registrationData.fullName || '').trim(),
      phone: String(registrationData.phone || '').trim(),
      designation: registrationData.designation ?? null,
      organization: registrationData.organization ?? registrationData.company ?? null,
      company: registrationData.company ?? null,
      industrySector: registrationData.industrySector ?? null,
      emailVerificationToken,
    };

    const payload = await requestJson('/auth/register', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify(requestBody),
    });

    emailVerificationTokens.delete(cleanEmail);
    sessionEpoch += 1;
    const epoch = sessionEpoch;
    const data = payload?.data || {};
    applyAuthenticatedSession(data.token, data.user, epoch);
    return { user: currentUser };
  }

  async function loginWithPassword(email, password, expectedRole = null) {
    const cleanEmail = normalizeEmail(email);
    const requestBody = {
      email: cleanEmail,
      password,
      ...(expectedRole ? { expectedRole: String(expectedRole).toUpperCase() } : {}),
    };

    const payload = await requestJson('/auth/login', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify(requestBody),
    });

    sessionEpoch += 1;
    const epoch = sessionEpoch;
    const data = payload?.data || {};
    applyAuthenticatedSession(data.token, data.user, epoch);
    return { user: currentUser };
  }

  async function loginWithOtp(email, otp, expectedRole = 'STUDENT', otpTokenOverride = null) {
    const cleanEmail = normalizeEmail(email);
    const normalizedRole = String(expectedRole || 'STUDENT').trim().toUpperCase();
    const purpose = normalizedRole === 'ADMIN' ? 'ADMIN_LOGIN' : 'LOGIN';
    const key = `${purpose}:${cleanEmail}`;
    const otpToken = otpTokenOverride || otpTokens.get(key);

    if (!otpToken) {
      throw new AuthApiError(
        400,
        'OTP_TOKEN_MISSING',
        'OTP challenge is missing or expired. Please request a new OTP.'
      );
    }

    const payload = await requestJson('/auth/login-otp', {
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify({
        email: cleanEmail,
        otp: String(otp || '').trim(),
        otpToken,
        expectedRole: normalizedRole,
      }),
    });

    otpTokens.delete(key);
    sessionEpoch += 1;
    const epoch = sessionEpoch;
    const data = payload?.data || {};
    applyAuthenticatedSession(data.token, data.user, epoch);
    return { user: currentUser };
  }

  // --- Single-Flight Refresh & Protected Requests ---

  async function refreshAccessToken() {
    if (activeLogoutCount > 0) {
      throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session logout is in progress.');
    }

    if (refreshPromise) {
      return refreshPromise;
    }

    const startEpoch = sessionEpoch;

    refreshPromise = (async () => {
      try {
        return await withCrossTabLock(async () => {
          if (activeLogoutCount > 0 || sessionEpoch !== startEpoch) {
            throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended before refresh completed.');
          }

          const response = await rawFetch('/auth/refresh', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'X-Refresh-Request': '1',
            },
          });

          const payload = await parseResponseBody(response);

          if (!response.ok || payload?.success === false) {
            throw toHttpAuthError(response.status, payload);
          }

          if (activeLogoutCount > 0 || sessionEpoch !== startEpoch) {
            throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended before refresh completed.');
          }

          const data = payload?.data || {};
          applyAuthenticatedSession(data.token, data.user, startEpoch);
          return { user: currentUser };
        });
      } catch (err) {
        const normalizedErr =
          err instanceof AuthApiError
            ? err
            : new AuthApiError(0, 'NETWORK_ERROR', 'Session refresh failed.', { isNetworkError: true });

        if (activeLogoutCount === 0 && sessionEpoch === startEpoch) {
          const isTemporary = normalizedErr.isNetworkError || normalizedErr.status >= 500;
          clearLocalSession({
            nextStatus: isTemporary ? AUTH_STATUS.UNAVAILABLE : AUTH_STATUS.UNAUTHENTICATED,
            error: isTemporary ? normalizedErr : null,
            bumpEpoch: false,
          });
          hasInitialized = true;
        }
        throw normalizedErr;
      } finally {
        refreshPromise = null;
      }
    })();

    return refreshPromise;
  }

  async function initializeSession({ force = false } = {}) {
    clearLegacyAuthStorage();

    if (!force && hasInitialized) {
      return getSnapshot();
    }

    if (initPromise && !force) {
      return initPromise;
    }

    if (status !== AUTH_STATUS.AUTHENTICATED) {
      status = AUTH_STATUS.INITIALIZING;
      lastError = null;
      notify();
    }

    initPromise = (async () => {
      try {
        await refreshAccessToken();
      } catch {
        // refreshAccessToken updates snapshot status to UNAUTHENTICATED or UNAVAILABLE
      } finally {
        hasInitialized = true;
        initPromise = null;
        if (status === AUTH_STATUS.INITIALIZING) {
          status = AUTH_STATUS.UNAUTHENTICATED;
          notify();
        }
      }
      return getSnapshot();
    })();

    return initPromise;
  }

  async function authorizedFetch(endpoint, options = {}) {
    const pathname = normalizePath(endpoint);
    const method = String(options.method || 'GET').toUpperCase();
    const isAuthEndpoint = NON_REFRESHABLE_AUTH_PATHS.has(pathname);
    const isPublic = isPublicEndpoint(pathname, method);
    const canRetryByDefault = IDEMPOTENT_METHODS.has(method);
    const allowRetryOn401 =
      !isAuthEndpoint &&
      !isPublic &&
      (options.retryOn401 !== undefined ? Boolean(options.retryOn401) : canRetryByDefault);

    const makeHeaders = (token) => ({
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
      ...(!isPublic && token ? { Authorization: `Bearer ${token}` } : {}),
    });

    const epochBeforeRequest = sessionEpoch;
    const tokenUsed = accessToken;

    let response = await rawFetch(endpoint, {
      ...options,
      method,
      headers: makeHeaders(tokenUsed),
    });

    if (response.status === 401 && allowRetryOn401) {
      try {
        // If another concurrent request already renewed the token in the same epoch, reuse it
        if (!accessToken || accessToken === tokenUsed || sessionEpoch !== epochBeforeRequest) {
          if (sessionEpoch !== epochBeforeRequest) {
            throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended during request.');
          }
          await refreshAccessToken();
        }
      } catch (refreshErr) {
        if (refreshErr instanceof AuthApiError) throw refreshErr;
        throw new AuthApiError(401, 'UNAUTHORIZED', 'Session renewal failed.');
      }

      if (sessionEpoch !== epochBeforeRequest || !accessToken) {
        throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended before retry.');
      }

      response = await rawFetch(endpoint, {
        ...options,
        method,
        headers: makeHeaders(accessToken),
      });
    }

    return response;
  }

  async function authorizedRequest(endpoint, options = {}) {
    const response = await authorizedFetch(endpoint, options);
    const payload = await parseResponseBody(response);

    if (!response.ok || payload?.success === false) {
      throw toHttpAuthError(response.status, payload);
    }

    return payload;
  }

  // --- Protected User Profile ---

  async function getMe() {
    const startEpoch = sessionEpoch;
    const payload = await authorizedRequest('/auth/me', { method: 'GET' });
    const user = payload?.data?.user;

    if (!user) {
      throw new AuthApiError(500, 'INVALID_AUTH_RESPONSE', 'User profile response was incomplete.');
    }

    if (sessionEpoch !== startEpoch) {
      throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended during user lookup.');
    }

    currentUser = user;
    status = AUTH_STATUS.AUTHENTICATED;
    lastError = null;
    notify();

    return { success: true, data: { user } };
  }

  async function updateProfile(profileData) {
    const startEpoch = sessionEpoch;
    const requestBody = {
      fullName: String(profileData?.fullName || '').trim(),
      phone: String(profileData?.phone || '').trim(),
      designation: profileData?.designation ?? null,
      organization: profileData?.organization ?? null,
      industrySector: profileData?.industrySector ?? null,
    };

    const payload = await authorizedRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(requestBody),
    });

    const user = payload?.data?.user;
    if (!user) {
      throw new AuthApiError(500, 'INVALID_AUTH_RESPONSE', 'Updated profile response was incomplete.');
    }

    if (sessionEpoch !== startEpoch) {
      throw new AuthApiError(401, 'SESSION_CANCELLED', 'Session ended during profile update.');
    }

    currentUser = user;
    status = AUTH_STATUS.AUTHENTICATED;
    lastError = null;
    notify();

    return { success: true, data: { user }, user };
  }

  // --- Secure Logout ---

  async function logout() {
    if (activeLogoutPromise) {
      return activeLogoutPromise;
    }

    activeLogoutCount += 1;

    // Immediately invalidate local session & advance epoch so in-flight refreshes cannot resurrect it
    otpTokens.clear();
    emailVerificationTokens.clear();
    initPromise = null;
    hasInitialized = true;
    clearLocalSession({
      nextStatus: AUTH_STATUS.UNAUTHENTICATED,
      error: null,
      bumpEpoch: true,
    });
    broadcastAuthEvent('LOGOUT');

    activeLogoutPromise = (async () => {
      try {
        // Wait for any in-flight refresh to finish BEFORE calling /auth/logout so server revocation
        // and cookie-clearing Set-Cookie run strictly last.
        if (refreshPromise) {
          await refreshPromise.catch(() => null);
        }

        return await withCrossTabLock(async () => {
          const response = await rawFetch('/auth/logout', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'X-Refresh-Request': '1',
            },
          });
          const payload = await parseResponseBody(response);

          if (!response.ok || payload?.success === false) {
            return {
              success: false,
              localCleared: true,
              serverRevoked: false,
              loggedOut: false,
              error: toHttpAuthError(response.status, payload),
            };
          }

          return {
            success: true,
            localCleared: true,
            serverRevoked: Boolean(payload?.data?.loggedOut ?? true),
            loggedOut: Boolean(payload?.data?.loggedOut ?? true),
          };
        });
      } catch (err) {
        return {
          success: false,
          localCleared: true,
          serverRevoked: false,
          loggedOut: false,
          error:
            err instanceof AuthApiError
              ? err
              : new AuthApiError(0, 'NETWORK_ERROR', 'Server logout failed.', { isNetworkError: true }),
        };
      } finally {
        activeLogoutCount = Math.max(0, activeLogoutCount - 1);
        activeLogoutPromise = null;
      }
    })();

    return activeLogoutPromise;
  }

  function handleCrossTabMessage(event) {
    const msg = event?.data;
    if (!msg || typeof msg !== 'object' || msg.senderId === instanceId) return;
    if (msg.type === 'LOGOUT') {
      otpTokens.clear();
      emailVerificationTokens.clear();
      initPromise = null;
      hasInitialized = true;
      clearLocalSession({
        nextStatus: AUTH_STATUS.UNAUTHENTICATED,
        error: null,
        bumpEpoch: true,
      });
    }
  }

  if (authChannel) {
    if (typeof authChannel.addEventListener === 'function') {
      authChannel.addEventListener('message', handleCrossTabMessage);
    } else {
      authChannel.onmessage = handleCrossTabMessage;
    }
  }

  function destroy() {
    if (authChannel) {
      if (typeof authChannel.removeEventListener === 'function') {
        authChannel.removeEventListener('message', handleCrossTabMessage);
      } else {
        authChannel.onmessage = null;
      }
      if (typeof authChannel.close === 'function') {
        try {
          authChannel.close();
        } catch {
          // Ignore close errors
        }
      }
      authChannel = null;
    }
    listeners.clear();
  }

  // Run one-time cleanup of obsolete insecure keys when instantiated in browser
  clearLegacyAuthStorage();

  return {
    getSnapshot,
    subscribe,
    getAccessToken: () => accessToken,
    getCurrentUser: () => currentUser,
    getExpectedBackendOrigin: () => expectedBackendOrigin,
    clearLegacyAuthStorage,
    initializeSession,
    sendOtp,
    verifyOtp,
    register,
    loginWithPassword,
    loginWithOtp,
    refreshAccessToken,
    authorizedFetch,
    authorizedRequest,
    getMe,
    updateProfile,
    logout,
    destroy,
  };
}

export const authService = createAuthService();
export default authService;
