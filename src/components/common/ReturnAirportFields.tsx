'use client';

import { useEffect, useState } from 'react';
import { getReturnAirportIssue, hasDifferentReturnAirports } from '@/utils/returnAirports';

interface Props {
  /** Keeps input ids unique when two forms are open */
  idPrefix: string;
  origin: string;
  destination: string;
  returnOrigin: string;
  returnDestination: string;
  /** False when the search may cover several airports, such as LON */
  singleAirportOnly?: boolean;
  onChange: (updates: { returnOrigin?: string; returnDestination?: string }) => void;
}

const isComplete = (value: string) => value.split(',').every((code) => /^\s*([A-Z]{3})?\s*$/.test(code));

/** Return From and Return To, for a round trip that does not simply reverse the outbound flight. */
export default function ReturnAirportFields({
  idPrefix,
  origin,
  destination,
  returnOrigin,
  returnDestination,
  singleAirportOnly = false,
  onChange,
}: Props) {
  const trip = { tripType: 'round_trip' as const, origin, destination, returnOrigin, returnDestination };
  const isDifferent = hasDifferentReturnAirports(trip);
  const [isOpen, setIsOpen] = useState(isDifferent);

  useEffect(() => {
    if (isDifferent) setIsOpen(true);
  }, [isDifferent]);

  // Half-typed codes are not reported as mistakes
  const issue =
    isComplete(returnOrigin) && isComplete(returnDestination) ? getReturnAirportIssue(trip, { singleAirportOnly }) : null;

  const handleToggle = (checked: boolean) => {
    setIsOpen(checked);
    if (!checked) onChange({ returnOrigin: '', returnDestination: '' });
  };

  const clean = (raw: string) =>
    singleAirportOnly ? raw.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() : raw.toUpperCase();

  const fields = [
    { key: 'returnOrigin' as const, label: 'Return From', value: returnOrigin, placeholder: destination || 'e.g. FLR' },
    { key: 'returnDestination' as const, label: 'Return To', value: returnDestination, placeholder: origin || 'e.g. LCY' },
  ];

  return (
    <div className="space-y-3">
      <label className="min-h-[44px] sm:min-h-0 flex items-center gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={isOpen}
          onChange={(e) => handleToggle(e.target.checked)}
          className="w-4 h-4 accent-slate-500 rounded flex-shrink-0 cursor-pointer"
        />
        <span>
          <span className="text-sm font-semibold text-slate-200 block">Different Return Airport</span>
          <span className="text-xs text-gunmetal-muted block">
            The return uses another airport in the same area, such as LHR out and LCY back.
          </span>
        </span>
      </label>

      {isOpen && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fields.map(({ key, label, value, placeholder }) => (
              <div key={key} className="min-w-0">
                <label
                  htmlFor={`${idPrefix}-${key}`}
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  {label}
                </label>
                <input
                  id={`${idPrefix}-${key}`}
                  type="text"
                  maxLength={singleAirportOnly ? 3 : 30}
                  placeholder={placeholder}
                  value={value}
                  onChange={(e) => onChange({ [key]: clean(e.target.value) })}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
              </div>
            ))}
          </div>
          {issue ? (
            <p role="alert" className="text-[11px] text-rose-300">{issue.message}.</p>
          ) : (
            <p className="text-[11px] text-gunmetal-muted">
              Leave a field blank if that airport stays the same. Only OpenFareScraper can check these trips; backups are skipped.
            </p>
          )}
        </>
      )}
    </div>
  );
}
