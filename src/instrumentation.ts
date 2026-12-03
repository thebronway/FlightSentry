let shutdownHooksRegistered = false;

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initDb } = await import('./db/init');
    const { closeDb } = await import('./db');
    const { bootstrapAuthFromEnv } = await import('./services/auth/bootstrap');
    const { getAuthSigningSecret } = await import('./services/auth/session');
    initDb();
    await bootstrapAuthFromEnv();
    getAuthSigningSecret();

    if (!shutdownHooksRegistered) {
      shutdownHooksRegistered = true;
      const handleShutdown = () => {
        closeDb();
      };
      process.once('SIGTERM', handleShutdown);
      process.once('SIGINT', handleShutdown);
      process.once('exit', handleShutdown);
    }
  }
}