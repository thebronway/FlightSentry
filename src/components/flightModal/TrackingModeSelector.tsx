'use client';

import { PlaneTakeoff, Compass, ShoppingBag, Coins, DollarSign, Wrench, Lock, ArrowRight, ArrowLeftRight } from 'lucide-react';
import type { TripType } from '@/types';
import { TrackingOption, PaymentType } from './useFlightModalState';
import { getCurrencySymbol, isPointsCurrency } from '@/utils/format';
import SettingsSelect from '../settings/shared/SettingsSelect';

interface Props {
  trackingType: TrackingOption;
  tripType: TripType;
  paymentType: PaymentType;
  isManual: boolean;
  currency: string;
  fiatCurrency: string;
  pointsCurrencies: string[];
  isInitialFlight: boolean;
  automatedUnavailable?: boolean;
  onTrackingTypeChange: (type: TrackingOption) => void;
  onTripTypeChange: (type: TripType) => void;
  onPaymentTypeChange: (type: PaymentType) => void;
  onCurrencyChange: (currency: string) => void;
  onManualChange: (isManual: boolean) => void;
}

export default function TrackingModeSelector({
  trackingType,
  tripType,
  paymentType,
  isManual,
  currency,
  fiatCurrency,
  pointsCurrencies,
  isInitialFlight,
  automatedUnavailable = false,
  onTrackingTypeChange,
  onTripTypeChange,
  onPaymentTypeChange,
  onCurrencyChange,
  onManualChange,
}: Props) {
  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      {/* Three Main Options */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Tracking Mode
          </label>
          {isInitialFlight && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-950/40 border border-amber-800/40 px-2 py-0.5 rounded">
              <Lock className="w-3 h-3" /> Mode Locked
            </span>
          )}
        </div>

        {isInitialFlight ? (
          <div className="p-3 rounded-lg border border-gunmetal-border bg-gunmetal-canvas/80 text-xs text-slate-300 flex items-center justify-between">
            <span className="font-semibold text-slate-200">
              {trackingType === 'route_watch'
                ? 'Watching a Route (Origin to Destination)'
                : trackingType === 'flight_watch'
                ? 'Watching a Flight (Specific Flight Number)'
                : 'Booked Flight (Price Paid Benchmark)'}
            </span>
            <span className="text-gunmetal-muted text-[11px]">
              Tracking mode cannot be switched while editing an existing flight.
            </span>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${isManual || paymentType === 'points' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-2.5`}>
            {!isManual && paymentType !== 'points' && (
              <button
                type="button"
                onClick={() => onTrackingTypeChange('route_watch')}
                className={`min-h-[48px] p-3 rounded-lg border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  trackingType === 'route_watch'
                    ? 'bg-slate-800/70 border-slate-400 text-slate-100 ring-1 ring-slate-400/40 shadow-sm'
                    : 'bg-gunmetal-canvas/50 border-gunmetal-border text-gunmetal-muted hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <PlaneTakeoff className="w-5 h-5 flex-shrink-0 text-sky-400 mt-0.5" />
                <div>
                  <span className="font-bold text-xs sm:text-sm text-slate-200 block">
                    Watching Route
                  </span>
                  <span className="text-[11px] text-gunmetal-muted block mt-0.5 leading-snug">
                    Monitor city pair for lowest fare
                  </span>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => onTrackingTypeChange('flight_watch')}
              className={`min-h-[48px] p-3 rounded-lg border text-left transition-all flex items-start gap-3 cursor-pointer ${
                trackingType === 'flight_watch'
                  ? 'bg-slate-800/70 border-slate-400 text-slate-100 ring-1 ring-slate-400/40 shadow-sm'
                  : 'bg-gunmetal-canvas/50 border-gunmetal-border text-gunmetal-muted hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <Compass className="w-5 h-5 flex-shrink-0 text-sky-400 mt-0.5" />
              <div>
                <span className="font-bold text-xs sm:text-sm text-slate-200 block">
                  Watching Flight
                </span>
                <span className="text-[11px] text-gunmetal-muted block mt-0.5 leading-snug">
                  Track specific carrier & flight number
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onTrackingTypeChange('flight_booked')}
              className={`min-h-[48px] p-3 rounded-lg border text-left transition-all flex items-start gap-3 cursor-pointer ${
                trackingType === 'flight_booked'
                  ? 'bg-emerald-950/40 border-emerald-500 text-slate-100 ring-1 ring-emerald-500/40 shadow-sm'
                  : 'bg-gunmetal-canvas/50 border-gunmetal-border text-gunmetal-muted hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <ShoppingBag className="w-5 h-5 flex-shrink-0 text-emerald-400 mt-0.5" />
              <div>
                <span className="font-bold text-xs sm:text-sm text-slate-200 block">
                  Booked Flight
                </span>
                <span className="text-[11px] text-gunmetal-muted block mt-0.5 leading-snug">
                  Log purchase & track rebook credits
                </span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Trip Type Selector (One-Way vs Round-Trip) */}
      <div className="pt-3 border-t border-gunmetal-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
            Trip Type
          </span>
          <span className="text-[11px] text-gunmetal-muted block">
            Track a single one-way leg or a combined round-trip reservation.
          </span>
        </div>
        <div
          role="group"
          aria-label="Trip type"
          className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border self-start sm:self-center"
        >
          <button
            type="button"
            onClick={() => onTripTypeChange('one_way')}
            className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tripType === 'one_way'
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <ArrowRight className="w-3.5 h-3.5 text-sky-400" />
            <span>One-Way</span>
          </button>
          <button
            type="button"
            onClick={() => onTripTypeChange('round_trip')}
            className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              tripType === 'round_trip'
                ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
            <span>Round-Trip</span>
          </button>
        </div>
      </div>

      {/* Payment & Currency Selector + Manual Tracking Toggle */}
      <div className="pt-3 border-t border-gunmetal-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Payment Currency Toggle (Cash vs Points) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-gunmetal-canvas border border-gunmetal-border p-0.5">
            <button
              type="button"
              onClick={() => onPaymentTypeChange('cash')}
              className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                paymentType === 'cash'
                  ? 'bg-gunmetal-border text-slate-100 shadow-sm border border-slate-500'
                  : 'text-gunmetal-muted hover:text-slate-300'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Cash Fare</span>
            </button>
            <button
              type="button"
              onClick={() => onPaymentTypeChange('points')}
              className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                paymentType === 'points'
                  ? 'bg-amber-950/60 text-amber-300 shadow-sm border border-amber-700/60'
                  : 'text-gunmetal-muted hover:text-slate-300'
              }`}
            >
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>Points / Miles</span>
            </button>
          </div>

          {/* Currency dropdown */}
          <div className="flex items-center gap-1.5">
            <SettingsSelect
              compactDesktop
              value={currency}
              onChange={e => onCurrencyChange(e.target.value)}
              aria-label="Currency"
              className="text-xs font-semibold"
            >
              <option value={fiatCurrency}>
                {fiatCurrency} ({getCurrencySymbol(fiatCurrency)})
              </option>
              <option value="PTS">PTS (Points)</option>
              {currency &&
                currency !== 'PTS' &&
                isPointsCurrency(currency) &&
                !pointsCurrencies.includes(currency) && (
                  <option value={currency}>
                    {currency} (Points · Removed from Settings)
                  </option>
                )}
              {pointsCurrencies.map(p => (
                <option key={p} value={p}>
                  {p} (Points)
                </option>
              ))}
            </SettingsSelect>
          </div>
        </div>

        {/* Manual Tracking Mode Control */}
        <div className="flex items-center">
          {paymentType === 'points' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-950/40 border border-amber-800/50 text-xs font-semibold text-amber-300 select-none">
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span>Points-Only Manual Tracking</span>
            </span>
          ) : (
            <label
              className={`flex items-center gap-2 select-none px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                automatedUnavailable && !isManual
                  ? 'border-amber-600/70 bg-amber-950/30'
                  : 'border-transparent hover:bg-gunmetal-canvas/60'
              }`}
            >
              <input
                type="checkbox"
                checked={isManual}
                onChange={e => onManualChange(e.target.checked)}
                className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-slate-400" />
                <span>Manual Tracking Mode</span>
                {automatedUnavailable && !isManual && (
                  <span className="text-[10px] text-amber-300 font-semibold">
                    (Required while paused)
                  </span>
                )}
              </span>
            </label>
          )}
        </div>
      </div>

      {(isManual || paymentType === 'points') && (
        <div className="p-2.5 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border text-[11px] text-slate-300 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span>
            {paymentType === 'points' ? (
              <>
                <strong>Points Tracking:</strong> Starts with a specific flight (Watching or Booked). Additional flights on the route can be logged anytime in the price history modal.
              </>
            ) : (
              <>
                <strong>Manual Mode Active:</strong> Starts with a specific flight (Watching or Booked). Log updates or additional flights on the route anytime from the price history modal.
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );
}