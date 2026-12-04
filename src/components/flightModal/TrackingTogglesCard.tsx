'use client';

interface TrackingTogglesCardProps {
  isPoints: boolean;
  isManual: boolean;
  pauseTracking: boolean;
  disableNotifications: boolean;
  onPauseChange: (val: boolean) => void;
  onDisableNotificationsChange: (val: boolean) => void;
}

export default function TrackingTogglesCard({
  isPoints,
  isManual,
  pauseTracking,
  disableNotifications,
  onPauseChange,
  onDisableNotificationsChange,
}: TrackingTogglesCardProps) {
  const isAutomatedLockedOff = isPoints || isManual;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-3">
      <label className={`flex items-start gap-2.5 text-sm font-medium ${isAutomatedLockedOff ? 'opacity-60 cursor-not-allowed' : 'text-slate-300 cursor-pointer'}`}>
        <input
          type="checkbox"
          disabled={isAutomatedLockedOff}
          checked={isAutomatedLockedOff ? true : pauseTracking}
          onChange={e => onPauseChange(e.target.checked)}
          className="w-4 h-4 mt-0.5 accent-slate-500 rounded disabled:cursor-not-allowed"
        />
        <div>
          <span className="text-slate-200 font-semibold block">Disable flight price checks</span>
          <span className="block text-xs text-gunmetal-muted mt-0.5">
            {isPoints
              ? 'Checked and locked for points flights (search APIs do not index award programs).'
              : isManual
              ? 'Checked and locked in manual tracking mode.'
              : 'Stops all automated background API polling for this flight.'}
          </span>
        </div>
      </label>

      {!isAutomatedLockedOff && (
        <label className="flex items-start gap-2.5 text-sm font-medium text-slate-300 cursor-pointer pt-2 border-t border-gunmetal-border/70">
          <input
            type="checkbox"
            checked={disableNotifications}
            onChange={e => onDisableNotificationsChange(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
          />
          <div>
            <span className="text-slate-200 font-semibold block">Mute notifications</span>
            <span className="block text-xs text-gunmetal-muted mt-0.5">
              Continue checking and recording prices in history, but do not dispatch webhook or email alerts.
            </span>
          </div>
        </label>
      )}
    </div>
  );
}