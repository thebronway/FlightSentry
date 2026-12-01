const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  '0.0.0.0',
  '::',
  '::1',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '100.100.100.200',
  'fd00:ec2::254',
]);

function normalizeHostname(rawHost: string): string {
  const trimmed = rawHost.trim().toLowerCase().replace(/\.+$/, '');
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/**
 * Returns true if the hostname or IP targets loopback, unspecified (0.0.0.0/::),
 * IPv4 link-local / cloud metadata (169.254.0.0/16), Alibaba metadata (100.100.100.200),
 * or AWS IPv6 metadata (fd00:ec2::254).
 * Private LAN hosts and Docker service names remain permitted for self-hosted deployments.
 */
export function isBlockedSsrfHost(rawHost: string): boolean {
  const host = normalizeHostname(rawHost);
  if (!host) return true;

  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.localhost')) return true;

  // IPv4 loopback (127.0.0.0/8), unspecified (0.0.0.0/8), and link-local/metadata (169.254.0.0/16)
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const o1 = Number(ipv4Match[1]);
    const o2 = Number(ipv4Match[2]);
    if (o1 === 127 || o1 === 0) return true;
    if (o1 === 169 && o2 === 254) return true;
    if (o1 === 100 && o2 === 100 && Number(ipv4Match[3]) === 100 && Number(ipv4Match[4]) === 200) {
      return true;
    }
  }

  // IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (host.startsWith('::ffff:')) {
    return isBlockedSsrfHost(host.slice(7));
  }

  // IPv6 link-local (fe80::/10)
  if (/^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }

  return false;
}

export function isSafeOutboundHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    if (isBlockedSsrfHost(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

export function isOfficialDiscordWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = normalizeHostname(parsed.hostname);
    if (!DISCORD_WEBHOOK_HOSTS.has(host)) return false;
    return parsed.pathname.startsWith('/api/webhooks/');
  } catch {
    return false;
  }
}

export function isOfficialSlackWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = normalizeHostname(parsed.hostname);
    if (host !== 'hooks.slack.com') return false;
    return parsed.pathname.startsWith('/services/');
  } catch {
    return false;
  }
}