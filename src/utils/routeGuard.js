export function evaluateProtectedRoute({
  isInitializing,
  isAuthenticated,
  isUnavailable = false,
  role = null,
  requiredRole = null,
  pathname = '/',
  search = '',
}) {
  if (isInitializing) {
    return { action: 'wait' };
  }

  if (!isAuthenticated) {
    if (isUnavailable) {
      return { action: 'unavailable' };
    }
    const redirect = `${pathname}${search}`;
    const roleParam = requiredRole === 'ADMIN' ? 'role=admin&' : '';
    return {
      action: 'redirect',
      to: `/login?${roleParam}redirect=${encodeURIComponent(redirect)}`,
    };
  }

  if (requiredRole && role !== requiredRole) {
    return { action: 'redirect', to: '/' };
  }

  return { action: 'allow' };
}

export function evaluateAdminTabRoute({
  isInitializing,
  isAuthenticated,
  isUnavailable = false,
  role = null,
  tab,
}) {
  if (isInitializing) {
    return { action: 'wait' };
  }

  if (isAuthenticated && role === 'ADMIN') {
    return { action: 'redirect', to: `/dashboard?tab=${tab}` };
  }

  if (!isAuthenticated && isUnavailable) {
    return { action: 'unavailable' };
  }

  const target = `/dashboard?tab=${tab}`;
  return {
    action: 'redirect',
    to: `/login?role=admin&redirect=${encodeURIComponent(target)}`,
  };
}
