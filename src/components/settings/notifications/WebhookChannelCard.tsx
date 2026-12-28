'use client';

import type { ReactNode } from 'react';
import MaskedSecretInput from '../shared/MaskedSecretInput';

interface Props {
  title: string;
  inputLabel: string;
  placeholder: string;
  maskedUrl?: string;
  hasUrl?: boolean;
  enabled: boolean;
  url: string;
  testing: boolean;
  onToggleEnabled: (checked: boolean) => void;
  onUrlChange: (val: string) => void;
  onUrlBlur: (val: string) => void;
  onUrlClear?: () => void;
  onTest: () => void;
  children?: ReactNode;
}

export default function WebhookChannelCard({
  title,
  inputLabel,
  placeholder,
  maskedUrl,
  hasUrl = false,
  enabled,
  url,
  testing,
  onToggleEnabled,
  onUrlChange,
  onUrlBlur,
  onUrlClear,
  onTest,
  children,
}: Props) {

  return (
    <div
      className={`p-4 rounded-lg border transition-all ${
        enabled
          ? 'bg-gunmetal-card border-gunmetal-border shadow-sm'
          : 'bg-gunmetal-canvas/40 border-gunmetal-border/50 opacity-60'
      }`}
    >
      <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
        <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 font-bold text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enabled}
            onChange={e => onToggleEnabled(e.target.checked)}
            className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
          />
          <span>{title}</span>
        </label>
        {!enabled && (
          <span className="text-xs uppercase font-bold text-gunmetal-muted bg-gunmetal-canvas px-2 py-0.5 rounded border border-gunmetal-border">
            Disabled
          </span>
        )}
      </div>
      <div>
        <label className="block text-xs font-medium mb-1 text-slate-300">{inputLabel}</label>
        <MaskedSecretInput
          type="url"
          disabled={!enabled}
          value={url}
          hasSavedValue={hasUrl}
          maskedPreview={maskedUrl || '••••••••••••'}
          placeholder={placeholder}
          clearLabel={`Clear ${title} URL`}
          onChange={onUrlChange}
          onCommit={onUrlBlur}
          onClear={() => onUrlClear?.()}
        />
      </div>
      {children}
      <div className="mt-3 pt-3 border-t border-gunmetal-border flex items-center justify-end gap-2.5">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={testing}
            onClick={onTest}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] text-xs font-semibold px-4 sm:px-3 py-2 sm:py-1.5 bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white rounded-md shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {testing ? 'Testing...' : 'Test'}
          </button>
        </div>
      </div>
    </div>
  );
}