'use client';

import { useState, useRef } from 'react';
import { X } from 'lucide-react';

interface MaskedSecretInputProps {
  id?: string;
  type?: 'password' | 'url';
  value: string;
  hasSavedValue: boolean;
  maskedPreview?: string;
  placeholder: string;
  disabled?: boolean;
  className?: string;
  clearLabel?: string;
  onChange: (val: string) => void;
  onCommit: (val: string) => void;
  onClear: () => void;
}

export default function MaskedSecretInput({
  id,
  type = 'password',
  value,
  hasSavedValue,
  maskedPreview = '••••••••••••',
  placeholder,
  disabled = false,
  className = '',
  clearLabel = 'Clear saved value',
  onChange,
  onCommit,
  onClear,
}: MaskedSecretInputProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [pendingMask, setPendingMask] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const showMasked = (hasSavedValue || pendingMask) && !isEditing && !value;
  const canClear = !disabled && (hasSavedValue || pendingMask || Boolean(value));

  const handleFocus = () => {
    if (disabled) return;
    setIsEditing(true);
    setPendingMask(false);
  };

  const handleBlur = () => {
    setIsEditing(false);
    const trimmed = value.trim();
    if (trimmed) {
      setPendingMask(true);
      onCommit(trimmed);
    } else {
      setPendingMask(false);
    }
  };

  const handleClear = () => {
    if (disabled) return;
    setIsEditing(false);
    setPendingMask(false);
    onChange('');
    onClear();
  };

  return (
    <div className="relative flex items-center">
      {showMasked ? (
        <input
          id={id}
          type="text"
          readOnly
          disabled={disabled}
          value={maskedPreview || '••••••••••••'}
          onFocus={() => {
            handleFocus();
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
          onClick={() => {
            handleFocus();
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
          className={`w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border pl-3 ${
            canClear ? 'pr-10' : 'pr-3'
          } py-2 rounded-md bg-gunmetal-canvas text-slate-400 focus:outline-none focus:border-slate-500 disabled:opacity-50 text-sm cursor-text ${className}`.trim()}
        />
      ) : (
        <input
          ref={inputRef}
          id={id}
          type={type}
          disabled={disabled}
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          placeholder={hasSavedValue ? 'Enter new value to replace...' : placeholder}
          className={`w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border pl-3 ${
            canClear ? 'pr-10' : 'pr-3'
          } py-2 rounded-md bg-gunmetal-canvas text-slate-200 placeholder-slate-500 focus:outline-none focus:border-slate-500 disabled:opacity-50 text-sm ${className}`.trim()}
        />
      )}

      {canClear && (
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={handleClear}
          title={clearLabel}
          aria-label={clearLabel}
          className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] sm:min-h-[30px] sm:min-w-[30px] inline-flex items-center justify-center rounded-md text-gunmetal-muted hover:text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}