import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import LoginForm from '@/components/auth/LoginForm';
import { getServerAuthSnapshot } from '@/services/auth/serverSession';
import { sanitizeRedirectPath } from '@/utils/authValidation';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams?: { next?: string };
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  const authSnapshot = getServerAuthSnapshot();
  if (!authSnapshot.authEnabled || authSnapshot.authenticated) {
    redirect(sanitizeRedirectPath(searchParams?.next));
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-sm text-gunmetal-muted">
          Loading sign-in...
        </div>
      }
    >
      <LoginForm
        initialHasPasskeys={authSnapshot.hasPasskeys}
        initialIsSecureContext={authSnapshot.isSecureContext}
        initialIsIpAddressHost={authSnapshot.isIpAddressHost}
      />
    </Suspense>
  );
}