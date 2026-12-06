let sessionExpired = false;
let sessionExpiryNoticeShown = false;

export function markSessionExpired(): boolean {
  if (sessionExpired) return false;

  sessionExpired = true;
  sessionExpiryNoticeShown = false;
  return true;
}

export function isSessionExpired(): boolean {
  return sessionExpired;
}

export function claimSessionExpiryNotice(): boolean {
  if (!sessionExpired || sessionExpiryNoticeShown) return false;

  sessionExpiryNoticeShown = true;
  return true;
}

export function clearSessionExpired(): void {
  sessionExpired = false;
  sessionExpiryNoticeShown = false;
}
