'use client';

import { getCurrencySymbol } from '@/utils/format';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import PurchaseBenchmarkSummaryBar from '../flightModal/PurchaseBenchmarkSummaryBar';
import SettingsSelect from '../settings/shared/SettingsSelect';

interface ConvertPurchaseInfoCardProps {
  isPoints: boolean;
  currency: string;
  fiatCurrency: string;
  pointsCurrencies: string[];
  purchasePrice: string;
  nonFareExtrasAmount: string;
  purchaseInputScale: PurchaseInputScale;
  passengers: number;
  currentPrice?: number;
  bookingDate: string;
  todayStr: string;
  pnr: string;
  taxesAmount: string;
  onCurrencyChange: (val: string) => void;
  onPurchasePriceChange: (val: string) => void;
  onNonFareExtrasAmountChange: (val: string) => void;
  onPurchaseInputScaleChange: (scale: PurchaseInputScale) => void;
  onBookingDateChange: (val: string) => void;
  onPnrChange: (val: string) => void;
  onTaxesAmountChange: (val: string) => void;
}

export default function ConvertPurchaseInfoCard({
  isPoints,
  currency,
  fiatCurrency,
  pointsCurrencies,
  purchasePrice,
  nonFareExtrasAmount,
  purchaseInputScale,
  passengers,
  currentPrice,
  bookingDate,
  todayStr,
  pnr,
  taxesAmount,
  onCurrencyChange,
  onPurchasePriceChange,
  onNonFareExtrasAmountChange,
  onPurchaseInputScaleChange,
  onBookingDateChange,
  onPnrChange,
  onTaxesAmountChange,
}: ConvertPurchaseInfoCardProps) {
  const pax = Math.max(1, passengers || 1);
  const activeScale: PurchaseInputScale = !isPoints && pax > 1 ? purchaseInputScale : 'per_person';
  const effectiveFiat = currency || fiatCurrency;

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
          {isPoints ? 'Points Redeemed & Booking Info' : 'Booking & Purchase Details'}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {!isPoints && pax > 1 && (
            <div
              role="group"
              aria-label="Purchase amount input scale"
              className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
            >
              <button
                type="button"
                onClick={() => onPurchaseInputScaleChange('group_total')}
                className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  activeScale === 'group_total'
                    ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                    : 'border border-transparent text-gunmetal-muted hover:text-slate-100'
                }`}
              >
                Receipt Total ({pax} Adults)
              </button>
              <button
                type="button"
                onClick={() => onPurchaseInputScaleChange('per_person')}
                className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  activeScale === 'per_person'
                    ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                    : 'border border-transparent text-gunmetal-muted hover:text-slate-100'
                }`}
              >
                Per Person
              </button>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <label htmlFor="convertCurrencySelect" className="text-[11px] font-semibold text-gunmetal-muted uppercase tracking-wider">
              Currency:
            </label>
            <SettingsSelect
              id="convertCurrencySelect"
              compactDesktop
              value={currency}
              onChange={e => onCurrencyChange(e.target.value)}
              className="text-xs font-semibold"
            >
              <option value={fiatCurrency}>
                {fiatCurrency} ({getCurrencySymbol(fiatCurrency)})
              </option>
              <option value="PTS">PTS (Points)</option>
              {pointsCurrencies.filter(p => p !== 'PTS').map(p => (
                <option key={p} value={p}>
                  {p} (Points)
                </option>
              ))}
            </SettingsSelect>
          </div>
        </div>
      </div>

      {isPoints ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Points Paid *
              </label>
              <div className="flex items-center gap-2">
                <span className="text-gunmetal-muted font-mono text-sm">pts</span>
                <input
                  required
                  type="number"
                  step="1"
                  min="1"
                  placeholder={currentPrice ? String(currentPrice) : '35000'}
                  value={purchasePrice}
                  onChange={e => onPurchasePriceChange(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Booking Date *
              </label>
              <input
                required
                type="date"
                max={todayStr}
                value={bookingDate}
                onChange={e => onBookingDateChange(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Confirmation / PNR
              </label>
              <input
                maxLength={10}
                placeholder="e.g. K9XZ4B"
                value={pnr}
                onChange={e => onPnrChange(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>

          <p className="text-[11px] text-gunmetal-muted">
            Recorded points paid per person for this booking.
          </p>

          <div className="pt-3 border-t border-gunmetal-border/70 space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Taxes &amp; Fees ({fiatCurrency})
            </label>
            <div className="flex items-center gap-2">
              <span className="text-gunmetal-muted font-mono text-sm">
                {getCurrencySymbol(fiatCurrency)}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 5.60"
                value={taxesAmount}
                onChange={e => onTaxesAmountChange(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
            <p className="text-[11px] text-gunmetal-muted">
              Optional cash taxes &amp; carrier fees paid in {fiatCurrency}.
            </p>
          </div>
        </>
      ) : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {activeScale === 'group_total' && pax > 1
                  ? `Total Receipt Paid (${pax} Adults) *`
                  : 'Total Amount Paid (Receipt) *'}
              </label>
              <div className="flex items-center gap-2">
                <span className="text-gunmetal-muted font-mono text-sm">
                  {getCurrencySymbol(effectiveFiat)}
                </span>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder={
                    currentPrice
                      ? String(activeScale === 'group_total' ? currentPrice * pax : currentPrice)
                      : '349.00'
                  }
                  value={purchasePrice}
                  onChange={e => onPurchasePriceChange(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
              </div>
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Full checkout receipt total including any optional seats or bundles.
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {activeScale === 'group_total' && pax > 1
                  ? `Non-Fare Extras Included (${pax} Adults)`
                  : 'Non-Fare Extras Included (Optional)'}
              </label>
              <div className="flex items-center gap-2">
                <span className="text-gunmetal-muted font-mono text-sm">
                  {getCurrencySymbol(effectiveFiat)}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00 (seats, priority boarding, bundles)"
                  value={nonFareExtrasAmount}
                  onChange={e => onNonFareExtrasAmountChange(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
              </div>
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Deducted from receipt total so drop alerts compare strictly against base airfare.
              </span>
            </div>
          </div>

          <PurchaseBenchmarkSummaryBar
            totalPaidRaw={purchasePrice}
            nonFareExtrasRaw={nonFareExtrasAmount}
            currency={effectiveFiat}
            passengers={pax}
            inputScale={activeScale}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-gunmetal-border/70">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Booking Date *
              </label>
              <input
                required
                type="date"
                max={todayStr}
                value={bookingDate}
                onChange={e => onBookingDateChange(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Confirmation / PNR
              </label>
              <input
                maxLength={10}
                placeholder="e.g. K9XZ4B"
                value={pnr}
                onChange={e => onPnrChange(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}