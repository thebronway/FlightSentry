'use client';

import type { NotificationChannel } from '@/services/notifications/types';
import { ALERT_TYPES, AlertTypeOption, isAlertChosen } from '@/utils/notificationChoices';

interface Props {
  channel: NotificationChannel;
  choices: string;
  onToggle: (alertType: AlertTypeOption, on: boolean) => void;
  onToggleAll: (on: boolean) => void;
}

export default function AlertChoices({ channel, choices, onToggle, onToggleAll }: Props) {
  const chosenCount = ALERT_TYPES.filter((t) =>
    isAlertChosen({ notificationChoices: choices }, channel, t.key)
  ).length;

  return (
    <fieldset className="mt-4">
      <legend className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
        Alerts to Send Here
      </legend>
      <div className="flex items-center gap-4 mb-1 sm:mb-2.5">
        {[true, false].map((on) => (
          <button
            key={String(on)}
            type="button"
            disabled={chosenCount === (on ? ALERT_TYPES.length : 0)}
            onClick={() => onToggleAll(on)}
            className="min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-300 hover:text-white underline transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {on ? 'Select All' : 'Select None'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 sm:gap-y-2.5">
        {ALERT_TYPES.map((alertType) => (
          <label
            key={alertType.key}
            className="min-h-[44px] sm:min-h-0 flex items-start gap-2.5 py-1 sm:py-0 cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={isAlertChosen({ notificationChoices: choices }, channel, alertType.key)}
              onChange={(e) => onToggle(alertType, e.target.checked)}
              className="w-4 h-4 mt-0.5 flex-shrink-0 accent-slate-500 rounded cursor-pointer"
            />
            <span className="min-w-0">
              <span className="block text-sm text-slate-200">{alertType.label}</span>
              <span className="block text-xs text-gunmetal-muted">{alertType.description}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
