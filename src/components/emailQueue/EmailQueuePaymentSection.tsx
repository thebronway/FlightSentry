'use client';

import { DollarSign, Coins } from 'lucide-react';
import { getCurrencySymbol } from '@/utils/format';
import PurchaseBenchmarkSummaryBar from '../flightModal/PurchaseBenchmarkSummaryBar';
import SettingsSelect from '../settings/shared/SettingsSelect';

interface EmailQueuePaymentSectionProps {
  isPoints: boolean;
  pnr: string;
  operatingPnr: string;
  hidePartnerPnr?: boolean;
  price: string;
  nonFareExtrasAmount: string;
  passengers?: number;
  /** Shows the passenger selector; omit it when a matched flight sets the count. */
  onPassengersChange?: (val: number) => void;
  currency: string;
  taxesAmount: string;
  pointsCurrencies: string[];
  defaultFiatCurrency: string;
  onPaymentModeSwitch: (nextIsPoints: boolean) => void;
  onPnrChange: (val: string) => void;
  onOperatingPnrChange: (val: string) => void;
  onPriceChange: (val: string) => void;
  onNonFareExtrasAmountChange: (val: string) => void;
  onCurrencyChange: (val: string) => void;
  onTaxesAmountChange: (val: string) => void;
}

export default function EmailQueuePaymentSection({
  isPoints,
  pnr,
  operatingPnr,
  hidePartnerPnr = false,
  price,
  nonFareExtrasAmount,
  passengers = 1,
  onPassengersChange,
  currency,
  taxesAmount,
  pointsCurrencies,
  defaultFiatCurrency,
  onPaymentModeSwitch,
  onPnrChange,
  onOperatingPnrChange,
  onPriceChange,
  onNonFareExtrasAmountChange,
  onCurrencyChange,
  onTaxesAmountChange,
}: EmailQueuePaymentSectionProps) {
  const pax = Math.max(1, passengers || 1);
  const effectiveFiat = currency || defaultFiatCurrency || 'USD';

  return (
    <div className="p-3.5 rounded-xl bg-gunmetal-canvas/70 border border-gunmetal-border space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Booking &amp; Purchase Details
        </span>
        <div className="inline-flex rounded-lg bg-gunmetal-canvas border border-gunmetal-border p-0.5">
          <button
            type="button"
            onClick={() => onPaymentModeSwitch(false)}
            className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              !isPoints
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Cash Fare</span>
          </button>
          <button
            type="button"
            onClick={() => onPaymentModeSwitch(true)}
            className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isPoints
                ? 'bg-amber-950/60 text-amber-300 border border-amber-700/60 shadow-sm'
                : 'text-gunmetal-muted hover:text-slate-200'
            }`}
          >
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            <span>Points / Miles</span>
          </button>
        </div>
      </div>

      {onPassengersChange && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Adult Passengers
            </label>
            <SettingsSelect
              value={String(pax)}
              onChange={(e) => onPassengersChange(parseInt(e.target.value, 10))}
            >
              {Array.from({ length: 9 }, (_, i) => i + 1).map((count) => (
                <option key={count} value={String(count)} className="bg-gunmetal-card text-slate-200">
                  {count} {count === 1 ? 'Adult' : 'Adults'}
                </option>
              ))}
            </SettingsSelect>
          </div>
        </div>
      )}

      {isPoints ? (
        <>
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${hidePartnerPnr ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-3`}>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Booking PNR
              </label>
              <input
                type="text"
                maxLength={10}
                value={pnr}
                onChange={(e) => onPnrChange(e.target.value.toUpperCase())}
                placeholder="JIFIPH"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            {!hidePartnerPnr && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Partner PNR (Opt.)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={operatingPnr}
                  onChange={(e) => onOperatingPnrChange(e.target.value.toUpperCase())}
                  placeholder="AA4P2Q"
                  className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {pax > 1 ? `Total Points (${pax} Adults)` : 'Points Redeemed'}
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={price}
                onChange={(e) => onPriceChange(e.target.value)}
                placeholder="15400"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Points Program
              </label>
              <SettingsSelect
                value={currency}
                onChange={(e) => onCurrencyChange(e.target.value)}
              >
                {pointsCurrencies.length === 0 && (
                  <option value="PTS" className="bg-gunmetal-card text-slate-200">
                    PTS (Points)
                  </option>
                )}
                {currency &&
                  currency !== 'PTS' &&
                  !pointsCurrencies.includes(currency) && (
                    <option value={currency} className="bg-gunmetal-card text-slate-200">
                      {currency} (Detected)
                    </option>
                  )}
                {pointsCurrencies.map((p) => (
                  <option key={p} value={p} className="bg-gunmetal-card text-slate-200">
                    {p}
                  </option>
                ))}
                {pointsCurrencies.length > 0 && (
                  <option value="PTS" className="bg-gunmetal-card text-slate-200">
                    PTS (Generic Points)
                  </option>
                )}
              </SettingsSelect>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Taxes &amp; Fees ({getCurrencySymbol(defaultFiatCurrency)})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={taxesAmount}
                onChange={(e) => onTaxesAmountChange(e.target.value)}
                placeholder="5.60"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          <p className="text-[11px] text-amber-200/85">
            Points bookings are added in <strong>Points-Only Manual Tracking</strong> mode (automated API checks disabled).
          </p>
        </>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {pax > 1 ? `Total Receipt Paid (${pax} Adults)` : 'Total Amount Paid (Receipt)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => onPriceChange(e.target.value)}
                placeholder="348.20"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Non-Fare Extras Included (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={nonFareExtrasAmount}
                onChange={(e) => onNonFareExtrasAmountChange(e.target.value)}
                placeholder="0.00 (seats, bundles)"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>

          <PurchaseBenchmarkSummaryBar
            totalPaidRaw={price}
            nonFareExtrasRaw={nonFareExtrasAmount}
            currency={effectiveFiat}
            passengers={pax}
            inputScale={pax > 1 ? 'group_total' : 'per_person'}
          />

          <div className={`grid grid-cols-1 ${hidePartnerPnr ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3 pt-1 border-t border-gunmetal-border/70`}>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Booking PNR
              </label>
              <input
                type="text"
                maxLength={10}
                value={pnr}
                onChange={(e) => onPnrChange(e.target.value.toUpperCase())}
                placeholder="JIFIPH"
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
              />
            </div>

            {!hidePartnerPnr && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Partner PNR (Optional)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={operatingPnr}
                  onChange={(e) => onOperatingPnrChange(e.target.value.toUpperCase())}
                  placeholder="AA4P2Q"
                  className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Currency
              </label>
              <input
                type="text"
                maxLength={5}
                value={currency}
                onChange={(e) => onCurrencyChange(e.target.value.toUpperCase())}
                placeholder={defaultFiatCurrency || 'USD'}
                className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}