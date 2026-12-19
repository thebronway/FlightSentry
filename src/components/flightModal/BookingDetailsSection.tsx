'use client';

import { Lock, Coins } from 'lucide-react';
import { PaymentType } from './useFlightModalState';
import { getCurrencySymbol } from '@/utils/format';
import { PurchaseInputScale } from '@/utils/purchaseMath';
import PurchaseBenchmarkSummaryBar from './PurchaseBenchmarkSummaryBar';

interface Props {
  purchasePrice: string;
  nonFareExtrasAmount: string;
  purchaseInputScale: PurchaseInputScale;
  passengers: number;
  bookingDate: string;
  maxBookingDate: string;
  pnr: string;
  operatingPnr: string;
  hidePartnerPnr?: boolean;
  paymentType: PaymentType;
  currency: string;
  fiatCurrency: string;
  taxesAmount: string;
  isPurchasePriceLocked: boolean;
  onPurchasePriceChange: (val: string) => void;
  onNonFareExtrasAmountChange: (val: string) => void;
  onPurchaseInputScaleChange: (scale: PurchaseInputScale) => void;
  onTaxesAmountChange: (val: string) => void;
  onBookingDateChange: (val: string) => void;
  onPnrChange: (val: string) => void;
  onOperatingPnrChange: (val: string) => void;
}

export default function BookingDetailsSection({
  purchasePrice,
  nonFareExtrasAmount,
  purchaseInputScale,
  passengers,
  bookingDate,
  maxBookingDate,
  pnr,
  operatingPnr,
  hidePartnerPnr = false,
  paymentType,
  currency,
  fiatCurrency,
  taxesAmount,
  isPurchasePriceLocked,
  onPurchasePriceChange,
  onNonFareExtrasAmountChange,
  onPurchaseInputScaleChange,
  onTaxesAmountChange,
  onBookingDateChange,
  onPnrChange,
  onOperatingPnrChange,
}: Props) {
  const isPoints = paymentType === 'points';
  const pax = Math.max(1, passengers || 1);
  const activeScale: PurchaseInputScale = pax > 1 ? purchaseInputScale : 'per_person';

  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Booking &amp; Purchase Details
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {!isPoints && pax > 1 && !isPurchasePriceLocked && (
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
          {isPurchasePriceLocked && (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-400">
              <Lock className="w-3 h-3" /> Price Paid Locked
            </span>
          )}
        </div>
      </div>

      {isPoints ? (
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${hidePartnerPnr ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-3`}>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Points Redeemed *
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-amber-400 font-semibold flex items-center gap-1 text-xs">
                <Coins className="w-3.5 h-3.5" /> pts
              </span>
              <input
                required
                disabled={isPurchasePriceLocked}
                readOnly={isPurchasePriceLocked}
                type="number"
                step="1"
                min="1"
                placeholder="e.g. 35000"
                value={purchasePrice}
                onChange={e => onPurchasePriceChange(e.target.value)}
                className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono ${
                  isPurchasePriceLocked ? 'opacity-60 cursor-not-allowed bg-gunmetal-card border-gunmetal-border/80' : ''
                }`}
              />
            </div>
            <span className="text-[11px] text-gunmetal-muted block mt-1">
              {isPurchasePriceLocked
                ? 'To record a lower points cost, use "Log Rebook" on the dashboard.'
                : 'Award points spent per person on this ticket.'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Taxes &amp; Fees ({fiatCurrency})
            </label>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm text-gunmetal-muted">
                {getCurrencySymbol(fiatCurrency)}
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 5.60"
                value={taxesAmount}
                onChange={e => onTaxesAmountChange(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
            <span className="text-[11px] text-gunmetal-muted block mt-1">
              Optional cash taxes &amp; carrier fees ({fiatCurrency}).
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Booking Date *
            </label>
            <input
              required
              type="date"
              max={maxBookingDate}
              value={bookingDate}
              onChange={e => onBookingDateChange(e.target.value)}
              className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
            />
            <span className="text-[11px] text-gunmetal-muted block mt-1">
              Date ticket was booked (supports past dates).
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Booking PNR
            </label>
            <input
              maxLength={10}
              placeholder="e.g. K9XZ4B"
              value={pnr}
              onChange={e => onPnrChange(e.target.value.toUpperCase())}
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
            />
            <span className="text-[11px] text-gunmetal-muted block mt-1">
              Ticketing airline confirmation code.
            </span>
          </div>

          {!hidePartnerPnr && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Partner PNR (Opt.)
              </label>
              <input
                maxLength={10}
                placeholder="e.g. AA4P2Q"
                value={operatingPnr}
                onChange={e => onOperatingPnrChange(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Operating carrier locator (if different).
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Row 1: Total Receipt Paid & Optional Non-Fare Extras */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {activeScale === 'group_total' && pax > 1
                  ? `Total Receipt Paid (${pax} Adults) *`
                  : 'Total Amount Paid (Receipt) *'}
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm text-gunmetal-muted">
                  {getCurrencySymbol(currency)}
                </span>
                <input
                  required
                  disabled={isPurchasePriceLocked}
                  readOnly={isPurchasePriceLocked}
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder={activeScale === 'group_total' && pax > 1 ? 'e.g. 820.00' : 'e.g. 349.00'}
                  value={purchasePrice}
                  onChange={e => onPurchasePriceChange(e.target.value)}
                  className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono ${
                    isPurchasePriceLocked ? 'opacity-60 cursor-not-allowed bg-gunmetal-card border-gunmetal-border/80' : ''
                  }`}
                />
              </div>
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                {isPurchasePriceLocked
                  ? 'To record a lower price paid, use "Log Rebook" on the dashboard.'
                  : 'Full checkout receipt total including any optional seats or bundles.'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {activeScale === 'group_total' && pax > 1
                  ? `Non-Fare Extras Included (${pax} Adults)`
                  : 'Non-Fare Extras Included (Optional)'}
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm text-gunmetal-muted">
                  {getCurrencySymbol(currency)}
                </span>
                <input
                  disabled={isPurchasePriceLocked}
                  readOnly={isPurchasePriceLocked}
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00 (seats, priority boarding, bundles)"
                  value={nonFareExtrasAmount}
                  onChange={e => onNonFareExtrasAmountChange(e.target.value)}
                  className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono ${
                    isPurchasePriceLocked ? 'opacity-60 cursor-not-allowed bg-gunmetal-card border-gunmetal-border/80' : ''
                  }`}
                />
              </div>
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Deducted from receipt total so drop alerts compare strictly against base airfare.
              </span>
            </div>
          </div>

          {/* Row 2: Live Computed Benchmark Summary Bar */}
          <PurchaseBenchmarkSummaryBar
            totalPaidRaw={purchasePrice}
            nonFareExtrasRaw={nonFareExtrasAmount}
            currency={currency}
            passengers={pax}
            inputScale={activeScale}
          />

          {/* Row 3: Booking Date & PNRs */}
          <div className={`grid grid-cols-1 ${hidePartnerPnr ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5 pt-1 border-t border-gunmetal-border/70`}>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Booking Date *
              </label>
              <input
                required
                type="date"
                max={maxBookingDate}
                value={bookingDate}
                onChange={e => onBookingDateChange(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
              />
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Date ticket was booked (supports past dates).
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Booking PNR
              </label>
              <input
                maxLength={10}
                placeholder="e.g. K9XZ4B"
                value={pnr}
                onChange={e => onPnrChange(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
              <span className="text-[11px] text-gunmetal-muted block mt-1">
                Ticketing airline confirmation locator.
              </span>
            </div>

            {!hidePartnerPnr && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  Partner PNR (Optional)
                </label>
                <input
                  maxLength={10}
                  placeholder="e.g. AA4P2Q"
                  value={operatingPnr}
                  onChange={e => onOperatingPnrChange(e.target.value.toUpperCase())}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
                <span className="text-[11px] text-gunmetal-muted block mt-1">
                  Operating carrier locator (if different).
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}