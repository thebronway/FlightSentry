export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initDb } = await import('./db/init');
    const { bootstrapAuthFromEnv } = await import('./services/auth/bootstrap');
    const { getAuthSigningSecret } = await import('./services/auth/session');
    initDb();
    await bootstrapAuthFromEnv();
    getAuthSigningSecret();
  }
}