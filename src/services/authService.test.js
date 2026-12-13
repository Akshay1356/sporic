import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService, AuthApiError, AUTH_STATUS } from './authService.js';
import { evaluateProtectedRoute, evaluateAdminTabRoute } from '../utils/routeGuard.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

test('cleans legacy auth storage keys on init while preserving unrelated CMS keys', () => {
  const localStorageImpl = createMemoryStorage({
    sporic_auth_token: 'legacy-token',
    sporic_user: '{"email":"old@example.com","role":"ADMIN"}',
    sporic_registered_users: '[{"email":"old@example.com","password":"secret"}]',
    sporic_pending_otps: '{"old@example.com":{"otp":"123456"}}',
    sporic_gallery_items: '[{"id":"gal-1"}]',
    sporic_banners: '[{"id":"banner-1"}]',
  });
  const sessionStorageImpl = createMemoryStorage({
    'otp_token_old@example.com': 'old-challenge',
    unrelated_ui_flag: 'keep-me',
  });

  createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () => jsonResponse(200, { success: true, data: {} }),
    localStorageImpl,
    sessionStorageImpl,
  });

  assert.equal(localStorageImpl.getItem('sporic_auth_token'), null);
  assert.equal(localStorageImpl.getItem('sporic_user'), null);
  assert.equal(localStorageImpl.getItem('sporic_registered_users'), null);
  assert.equal(localStorageImpl.getItem('sporic_pending_otps'), null);
  assert.equal(sessionStorageImpl.getItem('otp_token_old@example.com'), null);

  assert.equal(localStorageImpl.getItem('sporic_gallery_items'), '[{"id":"gal-1"}]');
  assert.equal(localStorageImpl.getItem('sporic_banners'), '[{"id":"banner-1"}]');
  assert.equal(sessionStorageImpl.getItem('unrelated_ui_flag'), 'keep-me');
});

test('sendOtp, verifyOtp, and register construct exact backend payloads without persisting tokens', async () => {
  const calls = [];
  const localStorageImpl = createMemoryStorage();
  const sessionStorageImpl = createMemoryStorage();

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    localStorageImpl,
    sessionStorageImpl,
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts, body: opts.body ? JSON.parse(opts.body) : null });
      if (url.endsWith('/auth/send-otp')) {
        return jsonResponse(200, {
          success: true,
          data: { otpToken: 'challenge-123', expiresInSeconds: 600 },
        });
      }
      if (url.endsWith('/auth/verify-otp')) {
        return jsonResponse(200, {
          success: true,
          data: {
            verified: true,
            email: 'student@example.org',
            emailVerificationToken: 'verify-tok-456',
          },
        });
      }
      if (url.endsWith('/auth/register')) {
        return jsonResponse(200, {
          success: true,
          data: {
            token: 'jwt-in-memory-only',
            user: {
              id: 7,
              email: 'student@example.org',
              role: 'STUDENT',
              fullName: 'Synthetic Learner',
              name: 'Synthetic Learner',
            },
          },
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const otpSent = await service.sendOtp('  Student@Example.ORG ', 'REGISTER');
  assert.equal(otpSent.otpToken, 'challenge-123');
  assert.equal(calls[0].body.email, 'student@example.org');
  assert.equal(calls[0].body.purpose, 'REGISTER');

  const verified = await service.verifyOtp('student@example.org', '654321', 'REGISTER');
  assert.equal(verified.verified, true);
  assert.equal(verified.emailVerificationToken, 'verify-tok-456');
  assert.equal(calls[1].body.otpToken, 'challenge-123');

  const regResult = await service.register({
    email: 'student@example.org',
    password: 'Password123',
    fullName: 'Synthetic Learner',
    phone: '+91 9876543210',
    role: 'ADMIN', // must not be forwarded to backend
    emailVerificationToken: verified.emailVerificationToken,
  });

  assert.equal(calls[2].opts.credentials, 'include');
  assert.equal(calls[2].body.role, undefined);
  assert.equal(calls[2].body.emailVerificationToken, 'verify-tok-456');
  assert.equal(regResult.user.role, 'STUDENT');
  assert.equal(service.getAccessToken(), 'jwt-in-memory-only');
  assert.equal(localStorageImpl.length, 0);
  assert.equal(sessionStorageImpl.length, 0);
});

test('login failures (401/403/network) fail closed without mock authentication fallback', async () => {
  const service401 = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () =>
      jsonResponse(401, {
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'The supplied credentials are invalid' },
      }),
  });

  await assert.rejects(
    () => service401.loginWithPassword('admin@vit.ac.in', 'admin123', 'ADMIN'),
    (err) => err instanceof AuthApiError && err.status === 401 && err.code === 'INVALID_CREDENTIALS' && !err.isNetworkError
  );
  assert.equal(service401.getAccessToken(), null);
  assert.equal(service401.getSnapshot().isAuthenticated, false);

  const serviceNetErr = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  await assert.rejects(
    () => serviceNetErr.loginWithPassword('student@example.org', 'Password123'),
    (err) => err instanceof AuthApiError && err.status === 0 && err.code === 'NETWORK_ERROR' && err.isNetworkError
  );
  assert.equal(serviceNetErr.getAccessToken(), null);
  assert.equal(serviceNetErr.getSnapshot().isAuthenticated, false);
});

test('OTP verification errors (400/429) never fall back to hardcoded OTP 123456', async () => {
  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/send-otp')) {
        return jsonResponse(429, {
          success: false,
          error: { code: 'OTP_RATE_LIMITED', message: 'Please wait before requesting another code' },
        });
      }
      return jsonResponse(400, {
        success: false,
        error: { code: 'OTP_INVALID', message: 'The verification code is invalid or expired' },
      });
    },
  });

  await assert.rejects(
    () => service.sendOtp('user@example.org', 'LOGIN'),
    (err) => err.status === 429 && err.code === 'OTP_RATE_LIMITED'
  );
  await assert.rejects(
    () => service.verifyOtp('user@example.org', '123456', 'LOGIN', 'chal-1'),
    (err) => err.status === 400 && err.code === 'OTP_INVALID'
  );
});

test('does not attach access token to public endpoints or external origins', async () => {
  const seenRequests = [];
  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url, opts) => {
      seenRequests.push({ url, headers: opts.headers || {} });
      if (url.endsWith('/auth/login')) {
        return jsonResponse(200, {
          success: true,
          data: { token: 'secret-access-jwt', user: { id: 1, email: 'a@b.com', role: 'STUDENT' } },
        });
      }
      return jsonResponse(200, { success: true, data: [] });
    },
  });

  await service.loginWithPassword('a@b.com', 'Password123');
  await service.authorizedRequest('/courses', { method: 'GET' });
  await service.authorizedRequest('/categories', { method: 'GET' });
  await service.authorizedRequest('/auth/me', { method: 'GET' });

  const coursesReq = seenRequests.find((r) => r.url === 'http://localhost:6080/courses');
  const categoriesReq = seenRequests.find((r) => r.url === 'http://localhost:6080/categories');
  const meReq = seenRequests.find((r) => r.url === 'http://localhost:6080/auth/me');

  assert.equal(coursesReq.headers.Authorization, undefined);
  assert.equal(categoriesReq.headers.Authorization, undefined);
  assert.equal(meReq.headers.Authorization, 'Bearer secret-access-jwt');

  await assert.rejects(
    () => service.authorizedFetch('https://evil.example.com/steal', { method: 'GET' }),
    (err) => err instanceof AuthApiError && err.code === 'UNTRUSTED_ORIGIN'
  );
});

test('single-flight refresh deduplicates concurrent 401s and retries idempotent requests once', async () => {
  let refreshCount = 0;
  let meAttempts = 0;
  let profileAttempts = 0;
  let refreshHeaders = null;
  let refreshCredentials = null;

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url, opts) => {
      if (url.endsWith('/auth/login')) {
        return jsonResponse(200, {
          success: true,
          data: { token: 'expired-jwt', user: { id: 1, email: 'a@b.com', role: 'STUDENT' } },
        });
      }
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        refreshHeaders = opts.headers;
        refreshCredentials = opts.credentials;
        await new Promise((r) => setTimeout(r, 25));
        return jsonResponse(200, {
          success: true,
          data: { token: 'renewed-jwt', user: { id: 1, email: 'a@b.com', role: 'STUDENT', fullName: 'Updated' } },
        });
      }
      if (url.endsWith('/auth/me')) {
        meAttempts += 1;
        if (opts.headers?.Authorization === 'Bearer expired-jwt') {
          return jsonResponse(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } });
        }
        return jsonResponse(200, { success: true, data: { user: { id: 1, email: 'a@b.com', role: 'STUDENT' } } });
      }
      if (url.endsWith('/auth/profile')) {
        profileAttempts += 1;
        if (opts.headers?.Authorization === 'Bearer expired-jwt') {
          return jsonResponse(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } });
        }
        return jsonResponse(200, { success: true, data: { user: { id: 1, email: 'a@b.com', role: 'STUDENT', fullName: 'Saved' } } });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  await service.loginWithPassword('a@b.com', 'Password123');
  const [meRes, profRes] = await Promise.all([
    service.getMe(),
    service.updateProfile({ fullName: 'Saved', phone: '+919999999999' }),
  ]);

  assert.equal(refreshCount, 1);
  assert.equal(refreshHeaders['X-Refresh-Request'], '1');
  assert.equal(refreshCredentials, 'include');
  assert.equal(meAttempts, 2);
  assert.equal(profileAttempts, 2);
  assert.equal(meRes.data.user.email, 'a@b.com');
  assert.equal(profRes.data.user.fullName, 'Saved');
  assert.equal(service.getAccessToken(), 'renewed-jwt');
});

test('403 forbidden and non-idempotent POST do not trigger refresh loops; 401 retry happens at most once', async () => {
  let refreshCount = 0;
  let adminCalls = 0;
  let always401Calls = 0;
  let postMutationCalls = 0;

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/login')) {
        return jsonResponse(200, {
          success: true,
          data: { token: 'student-jwt', user: { id: 2, email: 's@b.com', role: 'STUDENT' } },
        });
      }
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return jsonResponse(200, {
          success: true,
          data: { token: 'student-jwt-2', user: { id: 2, email: 's@b.com', role: 'STUDENT' } },
        });
      }
      if (url.endsWith('/admin/analytics')) {
        adminCalls += 1;
        return jsonResponse(403, { success: false, error: { code: 'FORBIDDEN', message: 'Forbidden' } });
      }
      if (url.endsWith('/courses') ) {
        postMutationCalls += 1;
        return jsonResponse(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } });
      }
      if (url.endsWith('/auth/me')) {
        always401Calls += 1;
        return jsonResponse(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Still rejected' } });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  await service.loginWithPassword('s@b.com', 'Password123');

  // 403 must not trigger refresh
  await assert.rejects(
    () => service.authorizedRequest('/admin/analytics', { method: 'GET' }),
    (err) => err.status === 403 && err.code === 'FORBIDDEN'
  );
  assert.equal(adminCalls, 1);
  assert.equal(refreshCount, 0);

  // Non-idempotent POST must not blindly retry without opt-in
  await assert.rejects(
    () => service.authorizedRequest('/courses', { method: 'POST', body: '{}' }),
    (err) => err.status === 401
  );
  assert.equal(postMutationCalls, 1);
  assert.equal(refreshCount, 0);

  // Eligible GET retries at most once even if retry also gets 401
  await assert.rejects(
    () => service.getMe(),
    (err) => err.status === 401
  );
  assert.equal(refreshCount, 1);
  assert.equal(always401Calls, 2);
});

test('failed refresh (401 vs network) sets accurate status and clears token', async () => {
  const serviceRevoked = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () =>
      jsonResponse(401, { success: false, error: { code: 'REFRESH_REVOKED', message: 'Revoked' } }),
  });

  const snapRevoked = await serviceRevoked.initializeSession();
  assert.equal(snapRevoked.status, AUTH_STATUS.UNAUTHENTICATED);
  assert.equal(snapRevoked.user, null);
  assert.equal(serviceRevoked.getAccessToken(), null);

  const serviceNetDown = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () => {
      throw new TypeError('Failed to fetch');
    },
  });

  const snapDown = await serviceNetDown.initializeSession();
  assert.equal(snapDown.status, AUTH_STATUS.UNAVAILABLE);
  assert.equal(snapDown.isUnavailable, true);
  assert.equal(snapDown.user, null);
  assert.equal(serviceNetDown.getAccessToken(), null);
});

test('logout clears state immediately, sends X-Refresh-Request: 1 after in-flight refresh settles, and handles failures honestly', async () => {
  let resolveRefresh;
  let logoutHeaders = null;
  let logoutCredentials = null;
  let logoutShouldFail = false;
  const sequence = [];

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url, opts) => {
      if (url.endsWith('/auth/refresh')) {
        sequence.push('refresh_started');
        return new Promise((resolve) => {
          resolveRefresh = () => {
            sequence.push('refresh_resolved');
            resolve(
              jsonResponse(200, {
                success: true,
                data: { token: 'stale-refreshed-jwt', user: { id: 9, email: 'race@b.com', role: 'STUDENT' } },
              })
            );
          };
        });
      }
      if (url.endsWith('/auth/logout')) {
        sequence.push('logout_requested');
        logoutHeaders = opts.headers;
        logoutCredentials = opts.credentials;
        if (logoutShouldFail) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(200, { success: true, data: { loggedOut: true } });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  // Start refresh in flight, then begin logout before refresh completes
  const pendingRefresh = service.refreshAccessToken();
  await Promise.resolve();
  const logoutPromise = service.logout();

  // Local state must already be cleared synchronously before network logout settles
  assert.equal(service.getAccessToken(), null);
  assert.equal(service.getSnapshot().status, AUTH_STATUS.UNAUTHENTICATED);

  // New refresh attempts while logout is in flight must fail closed
  await assert.rejects(
    () => service.refreshAccessToken(),
    (err) => err instanceof AuthApiError && err.code === 'SESSION_CANCELLED'
  );

  // Now settle the in-flight refresh; /auth/logout must execute strictly afterwards
  resolveRefresh();
  const logoutResult = await logoutPromise;

  await assert.rejects(
    () => pendingRefresh,
    (err) => err instanceof AuthApiError && err.code === 'SESSION_CANCELLED'
  );

  assert.deepEqual(sequence, ['refresh_started', 'refresh_resolved', 'logout_requested']);
  assert.equal(logoutHeaders['X-Refresh-Request'], '1');
  assert.equal(logoutCredentials, 'include');
  assert.equal(logoutResult.localCleared, true);
  assert.equal(logoutResult.serverRevoked, true);
  assert.equal(service.getAccessToken(), null);
  assert.equal(service.getSnapshot().status, AUTH_STATUS.UNAUTHENTICATED);
  assert.equal(service.getSnapshot().user, null);

  // Logout server failure must clear local state but never claim serverRevoked: true
  logoutShouldFail = true;
  const failedLogout = await service.logout();
  assert.equal(failedLogout.localCleared, true);
  assert.equal(failedLogout.serverRevoked, false);
  assert.equal(failedLogout.error.isNetworkError, true);
});

test('initializeSession deduplicates concurrent StrictMode double-mount calls to a single refresh', async () => {
  let refreshCalls = 0;

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return jsonResponse(200, {
          success: true,
          data: { token: 'restored-jwt', user: { id: 5, email: 'restored@b.com', role: 'STUDENT' } },
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const [snap1, snap2] = await Promise.all([
    service.initializeSession(),
    service.initializeSession(),
  ]);

  assert.equal(refreshCalls, 1);
  assert.equal(snap1.status, AUTH_STATUS.AUTHENTICATED);
  assert.equal(snap2.status, AUTH_STATUS.AUTHENTICATED);
  assert.equal(service.getAccessToken(), 'restored-jwt');

  // Even a subsequent non-forced StrictMode remount call after resolution must not issue a second refresh
  const snap3 = await service.initializeSession();
  assert.equal(refreshCalls, 1);
  assert.equal(snap3.status, AUTH_STATUS.AUTHENTICATED);

  // Sequential StrictMode remount after a fast 401 resolution also avoids duplicate refresh
  let unauthRefreshCalls = 0;
  const fast401Service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () => {
      unauthRefreshCalls += 1;
      return jsonResponse(401, { success: false, error: { code: 'REFRESH_REVOKED', message: 'Expired' } });
    },
  });
  await fast401Service.initializeSession();
  await fast401Service.initializeSession();
  assert.equal(unauthRefreshCalls, 1);
  await fast401Service.initializeSession({ force: true });
  assert.equal(unauthRefreshCalls, 2);
});

test('student password and OTP login send expectedRole STUDENT and propagate backend errors', async () => {
  const requests = [];
  let rejectRoleMismatch = false;

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url, opts) => {
      const body = opts.body ? JSON.parse(opts.body) : null;
      requests.push({ url, body });

      if (url.endsWith('/auth/login')) {
        if (rejectRoleMismatch) {
          return jsonResponse(403, {
            success: false,
            error: { code: 'ROLE_MISMATCH', message: 'Administrator role required.' },
          });
        }
        return jsonResponse(200, {
          success: true,
          data: {
            token: 'student-pw-jwt',
            user: { id: 11, email: body.email, role: 'STUDENT', fullName: 'Student Tester' },
          },
        });
      }

      if (url.endsWith('/auth/send-otp')) {
        return jsonResponse(200, { success: true, data: { otpToken: 'otp-tok-1', expiresInSeconds: 600 } });
      }

      if (url.endsWith('/auth/login-otp')) {
        return jsonResponse(200, {
          success: true,
          data: {
            token: 'student-otp-jwt',
            user: { id: 11, email: body.email, role: 'STUDENT', fullName: 'Student Tester' },
          },
        });
      }

      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const pwRes = await service.loginWithPassword('student@example.org', 'Secret123!', 'STUDENT');
  assert.equal(pwRes.user.role, 'STUDENT');
  assert.equal(requests[0].body.expectedRole, 'STUDENT');
  assert.equal(service.getAccessToken(), 'student-pw-jwt');

  await service.sendOtp('student@example.org', 'LOGIN');
  const otpRes = await service.loginWithOtp('student@example.org', '123456', 'STUDENT');
  assert.equal(otpRes.user.role, 'STUDENT');
  assert.equal(requests[2].body.expectedRole, 'STUDENT');
  assert.equal(service.getAccessToken(), 'student-otp-jwt');

  rejectRoleMismatch = true;
  await assert.rejects(
    () => service.loginWithPassword('student@example.org', 'Secret123!', 'ADMIN'),
    (err) => err instanceof AuthApiError && err.status === 403
  );
});

test('getMe and updateProfile synchronize verified backend user and preserve state on failed updates', async () => {
  let failNextUpdate = false;
  let currentBackendUser = {
    id: 21,
    email: 'learner@example.org',
    role: 'STUDENT',
    fullName: 'Initial Name',
    phone: '+919876543210',
    designation: 'Corporate Executive',
    organization: 'VIT Partners',
    industrySector: 'Automotive & Manufacturing',
  };

  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url, opts) => {
      if (url.endsWith('/auth/login')) {
        return jsonResponse(200, { success: true, data: { token: 'jwt-21', user: currentBackendUser } });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentBackendUser } });
      }
      if (url.endsWith('/auth/profile') && opts.method === 'PUT') {
        if (failNextUpdate) {
          return jsonResponse(400, {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Phone format is invalid.' },
          });
        }
        const body = JSON.parse(opts.body);
        currentBackendUser = { ...currentBackendUser, ...body };
        return jsonResponse(200, { success: true, data: { user: currentBackendUser } });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  await service.loginWithPassword('learner@example.org', 'StrongPass1!');
  const me = await service.getMe();
  assert.equal(me.data.user.fullName, 'Initial Name');

  const updated = await service.updateProfile({
    fullName: 'Updated Name',
    phone: '+919876543211',
    designation: 'Senior Manager / Director',
    organization: 'Updated Corp',
    industrySector: 'Higher Education & Research',
  });

  assert.equal(updated.user.fullName, 'Updated Name');
  assert.equal(service.getCurrentUser().industrySector, 'Higher Education & Research');

  failNextUpdate = true;
  await assert.rejects(
    () => service.updateProfile({ fullName: 'Bad', phone: '123' }),
    (err) => err instanceof AuthApiError && err.status === 400
  );
  // Existing verified user details remain intact after failed update
  assert.equal(service.getCurrentUser().fullName, 'Updated Name');
});

test('cross-tab locks serialize refresh/logout and BroadcastChannel propagates logout without leaking secrets', async () => {
  const lockEvents = [];
  let lockTail = Promise.resolve();
  const sharedLocks = {
    async request(name, cb) {
      const prev = lockTail;
      let release;
      lockTail = new Promise((r) => {
        release = r;
      });
      await prev;
      lockEvents.push(`enter:${name}`);
      try {
        return await cb();
      } finally {
        lockEvents.push(`exit:${name}`);
        release();
      }
    },
  };

  const channels = new Set();
  const postedMessages = [];
  const createChannelFactory = () => () => {
    const channel = {
      listeners: new Set(),
      addEventListener(type, fn) {
        if (type === 'message') this.listeners.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'message') this.listeners.delete(fn);
      },
      postMessage(data) {
        postedMessages.push(data);
        for (const peer of channels) {
          if (peer !== channel) {
            for (const fn of peer.listeners) {
              fn({ data });
            }
          }
        }
      },
      close() {
        channels.delete(channel);
      },
    };
    channels.add(channel);
    return channel;
  };

  const tabA = createAuthService({
    baseUrl: 'http://localhost:6080',
    locksImpl: sharedLocks,
    broadcastChannelFactory: createChannelFactory(),
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/refresh')) {
        await new Promise((r) => setTimeout(r, 15));
        return jsonResponse(200, {
          success: true,
          data: { token: 'tabA-jwt', user: { id: 1, email: 'u@example.com', role: 'STUDENT' } },
        });
      }
      if (url.endsWith('/auth/logout')) {
        return jsonResponse(200, { success: true, data: { loggedOut: true } });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  const tabB = createAuthService({
    baseUrl: 'http://localhost:6080',
    locksImpl: sharedLocks,
    broadcastChannelFactory: createChannelFactory(),
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/refresh')) {
        return jsonResponse(200, {
          success: true,
          data: { token: 'tabB-jwt', user: { id: 1, email: 'u@example.com', role: 'STUDENT' } },
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  await Promise.all([tabA.refreshAccessToken(), tabB.refreshAccessToken()]);
  assert.deepEqual(lockEvents.slice(0, 4), [
    'enter:sporic_auth_session_lock',
    'exit:sporic_auth_session_lock',
    'enter:sporic_auth_session_lock',
    'exit:sporic_auth_session_lock',
  ]);
  assert.equal(tabB.getSnapshot().isAuthenticated, true);

  await tabA.logout();
  assert.equal(tabB.getSnapshot().status, AUTH_STATUS.UNAUTHENTICATED);
  assert.equal(tabB.getAccessToken(), null);
  assert.equal(tabB.getCurrentUser(), null);

  // Verify no sensitive fields are broadcast across tabs
  assert.equal(postedMessages.length, 1);
  assert.equal(postedMessages[0].type, 'LOGOUT');
  assert.equal('token' in postedMessages[0], false);
  assert.equal('refreshToken' in postedMessages[0], false);
  assert.equal('password' in postedMessages[0], false);
  assert.equal('otp' in postedMessages[0], false);

  tabA.destroy();
  tabB.destroy();
});

test('initial auth snapshot stays initializing until delayed refresh settles and prevents premature login redirect', async () => {
  let resolveRefresh;
  const service = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async (url) => {
      if (url.endsWith('/auth/refresh')) {
        return new Promise((resolve) => {
          resolveRefresh = () =>
            resolve(
              jsonResponse(200, {
                success: true,
                data: {
                  token: 'student-delayed-jwt',
                  user: { id: 42, email: 'student@example.org', role: 'STUDENT', fullName: 'Delayed Student' },
                },
              })
            );
        });
      }
      throw new Error(`Unexpected URL ${url}`);
    },
  });

  // Synchronously on frame 1 (before useEffect runs initializeSession)
  const initialSnap = service.getSnapshot();
  assert.equal(initialSnap.status, AUTH_STATUS.INITIALIZING);
  assert.equal(initialSnap.isInitializing, true);
  assert.equal(initialSnap.isAuthenticated, false);
  assert.deepEqual(
    evaluateProtectedRoute({ ...initialSnap, pathname: '/dashboard', search: '' }),
    { action: 'wait' }
  );
  assert.deepEqual(
    evaluateProtectedRoute({ ...initialSnap, pathname: '/profile', search: '' }),
    { action: 'wait' }
  );

  // Trigger session restoration (remains unresolved while /auth/refresh is in flight)
  const restorePromise = service.initializeSession();
  const inFlightSnap = service.getSnapshot();
  assert.equal(inFlightSnap.isInitializing, true);
  assert.deepEqual(
    evaluateProtectedRoute({ ...inFlightSnap, pathname: '/dashboard', search: '' }),
    { action: 'wait' }
  );

  // Resolve HTTP 200 refresh and verify route restores cleanly without redirecting to /login
  resolveRefresh();
  const restoredSnap = await restorePromise;
  assert.equal(restoredSnap.status, AUTH_STATUS.AUTHENTICATED);
  assert.equal(restoredSnap.isInitializing, false);
  assert.equal(restoredSnap.isAuthenticated, true);
  assert.equal(restoredSnap.role, 'STUDENT');
  assert.deepEqual(
    evaluateProtectedRoute({ ...restoredSnap, pathname: '/dashboard', search: '' }),
    { action: 'allow' }
  );
  assert.deepEqual(
    evaluateProtectedRoute({ ...restoredSnap, pathname: '/profile', search: '' }),
    { action: 'allow' }
  );
  service.destroy();
});

test('route guards enforce Student vs Admin roles, redirect on 401 refresh, and fail closed on unavailable', async () => {
  const unauthService = createAuthService({
    baseUrl: 'http://localhost:6080',
    fetchImpl: async () =>
      jsonResponse(401, { success: false, error: { code: 'REFRESH_REVOKED', message: 'Expired' } }),
  });

  // Unresolved during initial render -> wait
  assert.deepEqual(
    evaluateProtectedRoute({ ...unauthService.getSnapshot(), pathname: '/dashboard', search: '?tab=my-courses' }),
    { action: 'wait' }
  );
  assert.deepEqual(
    evaluateAdminTabRoute({ ...unauthService.getSnapshot(), tab: 'gallery' }),
    { action: 'wait' }
  );

  // After 401 refresh -> redirect to login with preserved redirect target
  const unauthSnap = await unauthService.initializeSession();
  assert.equal(unauthSnap.isInitializing, false);
  assert.equal(unauthSnap.isAuthenticated, false);
  assert.deepEqual(
    evaluateProtectedRoute({ ...unauthSnap, pathname: '/dashboard', search: '?tab=my-courses' }),
    { action: 'redirect', to: '/login?redirect=%2Fdashboard%3Ftab%3Dmy-courses' }
  );
  assert.deepEqual(
    evaluateAdminTabRoute({ ...unauthSnap, tab: 'gallery' }),
    { action: 'redirect', to: '/login?role=admin&redirect=%2Fdashboard%3Ftab%3Dgallery' }
  );

  // Authenticated student vs admin role enforcement
  const studentSnap = { isInitializing: false, isAuthenticated: true, isUnavailable: false, role: 'STUDENT' };
  const adminSnap = { isInitializing: false, isAuthenticated: true, isUnavailable: false, role: 'ADMIN' };
  assert.deepEqual(
    evaluateProtectedRoute({ ...studentSnap, requiredRole: 'ADMIN', pathname: '/admin/gallery' }),
    { action: 'redirect', to: '/' }
  );
  assert.deepEqual(
    evaluateAdminTabRoute({ ...studentSnap, tab: 'gallery' }),
    { action: 'redirect', to: '/login?role=admin&redirect=%2Fdashboard%3Ftab%3Dgallery' }
  );
  assert.deepEqual(
    evaluateAdminTabRoute({ ...adminSnap, tab: 'gallery' }),
    { action: 'redirect', to: '/dashboard?tab=gallery' }
  );
  assert.deepEqual(
    evaluateProtectedRoute({ ...adminSnap, requiredRole: 'ADMIN', pathname: '/dashboard', search: '?tab=courses' }),
    { action: 'allow' }
  );

  // Backend network outage during reload fails closed as unavailable without redirecting to login
  const outageSnap = { isInitializing: false, isAuthenticated: false, isUnavailable: true, role: null };
  assert.deepEqual(
    evaluateProtectedRoute({ ...outageSnap, pathname: '/dashboard', search: '' }),
    { action: 'unavailable' }
  );
  assert.deepEqual(
    evaluateAdminTabRoute({ ...outageSnap, tab: 'gallery' }),
    { action: 'unavailable' }
  );

  unauthService.destroy();
});
