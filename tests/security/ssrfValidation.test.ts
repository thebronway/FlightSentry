import dns from 'dns';
import { describe, it, expect, vi } from 'vitest';
import { isBlockedSsrfHost, isSafeOutboundHttpUrl, isOfficialDiscordWebhookUrl, isOfficialSlackWebhookUrl, isValidNetworkHost } from '@/utils/ssrfValidation';
import { assertSafeResolvedHost, createPinnedLookup } from '@/services/ssrfDnsGuard';

describe('ssrfValidation', () => {
  describe('isValidNetworkHost', () => {
    it('accepts valid hostnames, Docker service names, IPv4, and IPv6 literals', () => {
      const valid = [
        'smtp.gmail.com',
        'openfarescraper',
        'mail-01.internal.local',
        '192.168.1.50',
        '2001:db8::1',
        '[2001:db8::1]',
      ];
      for (const host of valid) {
        expect(isValidNetworkHost(host), `expected ${host} to be valid`).toBe(true);
      }
    });

    it('rejects malformed hostnames, dot-only strings, and invalid IPv4 octets', () => {
      const invalid = [
        '',
        '...',
        '.example.com',
        '-bad.example.com',
        'bad-.example.com',
        'a..b.com',
        '999.999.999.999',
        'smtp gmail.com',
        'http://smtp.gmail.com',
      ];
      for (const host of invalid) {
        expect(isValidNetworkHost(host), `expected ${host} to be invalid`).toBe(false);
      }
    });
  });

  describe('isBlockedSsrfHost', () => {
    it('blocks loopback, unspecified, and cloud metadata hosts', () => {
      const blocked = [
        'localhost',
        'LOCALHOST',
        'sub.localhost',
        'localhost.localdomain',
        '127.0.0.1',
        '127.255.255.254',
        '0.0.0.0',
        '0.1.2.3',
        '::1',
        '[::1]',
        '::',
        '169.254.169.254',
        '169.254.0.1',
        '100.100.100.200',
        'metadata.google.internal',
        'metadata.goog',
        'fd00:ec2::254',
        '[fd00:ec2::254]',
        '::ffff:127.0.0.1',
        '::ffff:169.254.169.254',
        'fe80::1',
        'fe9a::1234',
        '',
      ];

      for (const host of blocked) {
        expect(isBlockedSsrfHost(host), `expected ${host} to be blocked`).toBe(true);
      }
    });

    it('permits public domains, Docker service names, and private LAN hosts', () => {
      const allowed = [
        'openfarescraper',
        'smtp.gmail.com',
        'imap.fastmail.com',
        '192.168.1.50',
        '10.0.0.12',
        '172.18.0.4',
      ];

      for (const host of allowed) {
        expect(isBlockedSsrfHost(host), `expected ${host} to be allowed`).toBe(false);
      }
    });
  });

  describe('isSafeOutboundHttpUrl', () => {
    it('allows clean http/https URLs to non-blocked hosts', () => {
      expect(isSafeOutboundHttpUrl('http://openfarescraper:4001')).toBe(true);
      expect(isSafeOutboundHttpUrl('https://192.168.1.20:8443/notify')).toBe(true);
      expect(isSafeOutboundHttpUrl('https://webhook.site/abc-123')).toBe(true);
    });

    it('rejects non-http protocols, embedded credentials, and blocked SSRF hosts', () => {
      expect(isSafeOutboundHttpUrl('file:///etc/passwd')).toBe(false);
      expect(isSafeOutboundHttpUrl('ftp://example.com/file')).toBe(false);
      expect(isSafeOutboundHttpUrl('https://user:pass@example.com/hook')).toBe(false);
      expect(isSafeOutboundHttpUrl('http://127.0.0.1:4000/api/health')).toBe(false);
      expect(isSafeOutboundHttpUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
      expect(isSafeOutboundHttpUrl('http://[::ffff:127.0.0.1]:8080')).toBe(false);
      expect(isSafeOutboundHttpUrl('not-a-url')).toBe(false);
    });
  });

  describe('official webhook URL validators', () => {
    it('enforces official HTTPS Discord webhook URLs', () => {
      expect(
        isOfficialDiscordWebhookUrl('https://discord.com/api/webhooks/123456/token')
      ).toBe(true);
      expect(
        isOfficialDiscordWebhookUrl('https://ptb.discord.com/api/webhooks/123456/token')
      ).toBe(true);
      expect(
        isOfficialDiscordWebhookUrl('http://discord.com/api/webhooks/123456/token')
      ).toBe(false);
      expect(
        isOfficialDiscordWebhookUrl('https://evil.com/api/webhooks/123456/token')
      ).toBe(false);
      expect(isOfficialDiscordWebhookUrl('https://discord.com/channels/123')).toBe(false);
    });

    it('enforces official HTTPS Slack webhook URLs', () => {
      expect(
        isOfficialSlackWebhookUrl('https://hooks.slack.com/services/T000/B000/XXXX')
      ).toBe(true);
      expect(
        isOfficialSlackWebhookUrl('http://hooks.slack.com/services/T000/B000/XXXX')
      ).toBe(false);
      expect(
        isOfficialSlackWebhookUrl('https://hooks.slack.com/other/T000')
      ).toBe(false);
      expect(
        isOfficialSlackWebhookUrl('https://evil.com/services/T000/B000/XXXX')
      ).toBe(false);
    });
  });

  describe('assertSafeResolvedHost', () => {
    it('blocks DNS rebinding/wildcard hostnames resolving to loopback or metadata IPs', async () => {
      vi.spyOn(dns.promises, 'lookup').mockResolvedValueOnce([
        { address: '127.0.0.1', family: 4 },
      ] as any);
      await expect(assertSafeResolvedHost('http://127.0.0.1.nip.io:4001')).rejects.toThrow(
        /restricted internal address/i
      );

      vi.spyOn(dns.promises, 'lookup').mockResolvedValueOnce([
        { address: '93.184.216.34', family: 4 },
        { address: '169.254.169.254', family: 4 },
      ] as any);
      await expect(assertSafeResolvedHost('rebind.example.com')).rejects.toThrow(
        /restricted internal address/i
      );
    });

    it('permits Docker service names, public domains, and private LAN IPs and returns pinned records', async () => {
      vi.spyOn(dns.promises, 'lookup').mockResolvedValueOnce([
        { address: '172.18.0.5', family: 4 },
      ] as any);
      const dockerRecords = await assertSafeResolvedHost('http://openfarescraper:4001');
      expect(dockerRecords).toEqual([{ address: '172.18.0.5', family: 4 }]);

      const lanRecords = await assertSafeResolvedHost('http://192.168.1.50:4001');
      expect(lanRecords).toEqual([{ address: '192.168.1.50', family: 4 }]);

      const lookup = createPinnedLookup(dockerRecords);
      const resolved = await new Promise<{ address: string | dns.LookupAddress[]; family?: number }>(
        (resolve, reject) => {
          lookup('openfarescraper', {}, (err, address, family) => {
            if (err) reject(err);
            else resolve({ address, family });
          });
        }
      );
      expect(resolved).toEqual({ address: '172.18.0.5', family: 4 });

      await expect(assertSafeResolvedHost('http://127.0.0.1:4000')).rejects.toThrow(
        /restricted loopback or metadata host/i
      );
    });
  });
});