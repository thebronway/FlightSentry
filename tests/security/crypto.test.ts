import { describe, it, expect, beforeAll } from 'vitest';
import type { Settings } from '@/types';
import { maskWebhookUrl, sanitizeSettingsForClient, resolveSecretUpdateValue, SECRET_MASK_PLACEHOLDER } from '@/services/settings/secretMasking';

let cryptoMod: typeof import('@/services/crypto');

beforeAll(async () => {
  process.env.ENCRYPTION_SECRET = 'vitest-strong-encryption-secret-32-chars';
  cryptoMod = await import('@/services/crypto');
});

describe('crypto & secret masking', () => {
  it('round-trips AES-256-GCM encryption with unique IVs', () => {
    const plaintext = 'ofs_0123456789abcdef0123456789abcdef';
    const enc1 = cryptoMod.encryptSecret(plaintext);
    const enc2 = cryptoMod.encryptSecret(plaintext);

    expect(enc1).not.toBe(enc2);
    expect(cryptoMod.isEncryptedPayload(enc1)).toBe(true);
    expect(cryptoMod.isEncryptedPayload(plaintext)).toBe(false);
    expect(cryptoMod.decryptSecret(enc1)).toBe(plaintext);
    expect(cryptoMod.decryptSecret(enc2)).toBe(plaintext);
  });

  it('handles encryptIfPlaintext and decryptIfEncrypted idempotently', () => {
    const raw = 'super-secret-imap-password';
    const encrypted = cryptoMod.encryptIfPlaintext(raw);
    expect(encrypted).not.toBeNull();
    expect(cryptoMod.encryptIfPlaintext(encrypted)).toBe(encrypted);
    expect(cryptoMod.decryptIfEncrypted(encrypted)).toBe(raw);
    expect(cryptoMod.decryptIfEncrypted('legacy-plaintext')).toBe('legacy-plaintext');
    expect(cryptoMod.encryptIfPlaintext('   ')).toBeNull();
    expect(cryptoMod.decryptIfEncrypted(null)).toBeNull();
  });

  it('rejects tampered ciphertext and flags encryption key mismatch', () => {
    cryptoMod.resetEncryptionKeyMismatchFlag();
    expect(cryptoMod.hasEncryptionKeyMismatch()).toBe(false);

    const encrypted = cryptoMod.encryptSecret('sensitive-value');
    const parts = encrypted.split(':');
    const flipped = parts[3].startsWith('0') ? `1${parts[3].slice(1)}` : `0${parts[3].slice(1)}`;
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${flipped}`;

    expect(() => cryptoMod.decryptSecret(tampered)).toThrow();
    expect(cryptoMod.decryptIfEncrypted(tampered)).toBeNull();
    expect(cryptoMod.hasEncryptionKeyMismatch()).toBe(true);
    cryptoMod.resetEncryptionKeyMismatchFlag();
  });

  it('masks webhook URLs and strips raw secrets for client serialization', () => {
    expect(maskWebhookUrl('https://discord.com/api/webhooks/12345/secret-token')).toBe(
      'https://discord.com/api/webhooks/••••••••'
    );
    expect(maskWebhookUrl('https://hooks.slack.com/services/T1/B2/SECRET')).toBe(
      'https://hooks.slack.com/services/••••••••'
    );
    expect(maskWebhookUrl('https://notify.example.com/hook/abc')).toBe(
      'https://notify.example.com/••••••••'
    );

    const sanitized = sanitizeSettingsForClient({
      id: 1,
      serpApiKey: 'serp-secret',
      searchApiKey: '',
      openfareScraperApiKey: 'ofs_' + 'a'.repeat(64),
      smtpPass: 'mail-pass',
      discordWebhookUrl: 'https://discord.com/api/webhooks/1/tok',
      slackWebhookUrl: null,
      genericWebhookUrl: 'https://hooks.example.com/path',
    } as unknown as Settings);

    expect(sanitized.serpApiKey).toBe('');
    expect(sanitized.openfareScraperApiKey).toBe('');
    expect(sanitized.smtpPass).toBe('');
    expect(sanitized.discordWebhookUrl).toBe('');
    expect(sanitized.hasSerpApiKey).toBe(true);
    expect(sanitized.hasSearchApiKey).toBe(false);
    expect(sanitized.hasOpenfareScraperApiKey).toBe(true);
    expect(sanitized.hasSmtpPass).toBe(true);
    expect(sanitized.hasDiscordWebhookUrl).toBe(true);
    expect(sanitized.hasSlackWebhookUrl).toBe(false);
    expect(sanitized.maskedDiscordWebhookUrl).toBe('https://discord.com/api/webhooks/••••••••');
    expect(sanitized.maskedGenericWebhookUrl).toBe('https://hooks.example.com/••••••••');
  });

  it('preserves existing secrets on empty or placeholder updates and clears on null', () => {
    expect(resolveSecretUpdateValue(undefined, 'existing')).toBe('existing');
    expect(resolveSecretUpdateValue('', 'existing')).toBe('existing');
    expect(resolveSecretUpdateValue(SECRET_MASK_PLACEHOLDER, 'existing')).toBe('existing');
    expect(resolveSecretUpdateValue(null, 'existing')).toBeNull();
    expect(resolveSecretUpdateValue('  new-secret  ', 'existing')).toBe('new-secret');
  });
});