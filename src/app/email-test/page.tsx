import { notFound } from 'next/navigation';
import { isApiTesterEnabled } from '@/utils/devGate';
import { requireServerAuth } from '@/services/auth/serverSession';
import EmailTestWorkspace from '@/components/emailTest/EmailTestWorkspace';

export const dynamic = 'force-dynamic';

export default function EmailTestPage() {
  if (!isApiTesterEnabled()) {
    notFound();
  }

  requireServerAuth('/email-test');

  return <EmailTestWorkspace />;
}