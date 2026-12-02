'use client';

import { useEffect, useState, useCallback } from 'react';
import { Fingerprint, KeyRound } from 'lucide-react';
import { AuthStatusResponse } from '@/types';
import SettingsCard from '@/components/settings/shared/SettingsCard';
import AuthStatusCard from '@/components/settings/security/AuthStatusCard';
import CredentialsCard from '@/components/settings/security/CredentialsCard';

interface SecurityStepProps {
  initialAuthStatus?: AuthStatusResponse | null;
  onAuthStatusChange?: (status: AuthStatusResponse | null) => void;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export default function SecurityStep({
  initialAuthStatus = null,
  onAuthStatusChange,
  onNotify,
}: SecurityStepProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(initialAuthStatus);
  const [loading, setLoading] = useState(!initialAuthStatus);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (res.ok) {
        const data: AuthStatusResponse = await res.json();
        setStatus(data);
        onAuthStatusChange?.(data);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [onAuthStatusChange]);

  useEffect(() => {
    if (initialAuthStatus) return;
    void fetchAuthStatus();
  }, [initialAuthStatus, fetchAuthStatus]);

  return (
    <div className="space-y-4">
      {!loading && status && (
        <>
          <AuthStatusCard status={status} onRequestDisable={() => {}} />
          <CredentialsCard
            status={status}
            onSaved={async (msg) => {
              await fetchAuthStatus();
              onNotify?.(msg, 'success');
            }}
            onError={(msg) => onNotify?.(msg, 'error')}
          />
        </>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <SettingsCard className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
            <Fingerprint className="w-4 h-4 text-sky-400" />
            <span>WebAuthn Passkeys</span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Once password login is enabled, you can enroll Touch ID, Face ID, YubiKeys, or password manager passkeys in <strong>Settings -&gt; Security</strong> (requires HTTPS or <code className="text-slate-300">localhost</code>).
          </p>
        </SettingsCard>

        <SettingsCard className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>Public REST API &amp; Scoped Keys</span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Issue scoped bearer tokens (<code className="text-slate-300">fss_live_...</code> with <code className="text-slate-300">read</code>, <code className="text-slate-300">write</code>, or <code className="text-slate-300">admin</code> permissions) in <strong>Settings -&gt; Security</strong> for Home Assistant, n8n, Homepage, or TRMNL widgets, and explore <code className="text-slate-300">/api-docs</code>.
          </p>
        </SettingsCard>
      </div>
    </div>
  );
}