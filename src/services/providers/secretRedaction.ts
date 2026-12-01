export function redactProviderSecrets(
  value: string,
  extraSecrets?: string[]
): string {
  let scrubbed = value
    .replace(/ofs_[a-fA-F0-9]+/g, 'ofs_[REDACTED]')
    .replace(/ofs_admin_session=[^;\s"']+/gi, 'ofs_admin_session=[REDACTED]')
    .replace(/([?&](?:api_key|apikey|token|key)=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]');

  if (extraSecrets && extraSecrets.length > 0) {
    for (const secret of extraSecrets) {
      if (secret && secret.length >= 6 && scrubbed.includes(secret)) {
        scrubbed = scrubbed.split(secret).join('[REDACTED]');
      }
    }
  }

  return scrubbed;
}