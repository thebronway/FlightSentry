export function isRawIpHostname(hostname: string): boolean {
  if (!hostname) return false;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return true;
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
}