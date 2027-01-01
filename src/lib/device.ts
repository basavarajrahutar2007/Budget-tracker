/**
 * Turn a raw user-agent string into a friendly device label for the admin
 * usage table. Only the label is displayed — raw UA strings stay in the backend.
 */
export function describeDevice(userAgent?: string | null): string {
  if (!userAgent) return 'Unknown device';
  const ua = userAgent;

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  let platform = '';
  if (/iPhone|iPad|iPod/i.test(ua)) platform = 'iOS';
  else if (/Android/i.test(ua)) platform = 'Android';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macOS';
  else if (/CrOS/i.test(ua)) platform = 'ChromeOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';

  return platform ? `${browser} on ${platform}` : browser;
}

export function isMobileDeviceLabel(label: string): boolean {
  return /iOS|Android/i.test(label);
}
