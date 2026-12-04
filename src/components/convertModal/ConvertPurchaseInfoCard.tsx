'use client';

import { getCurrencySymbol } from '@/utils/format';

interface ConvertPurchaseInfoCardProps {
  isPoints: boolean;
  currency: string;
  fiatCurrency: string;
  pointsCurrencies: string[];
  purchasePrice: string;
  currentPrice?: number;
  bookingDate: string;
  todayStr: string;
  pnr: string;
  taxesAmount: string;
  onCurrencyChange: (val: string) => void;
  onPurchasePriceChange: (val: string) => void;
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
  currentPrice,
  bookingDate,
  todayStr,
  pnr,
  taxesAmount,
  onCurrencyChange,
  onPurchasePriceChange,
  onBookingDateChange,
  onPnrChange,
  onTaxesAmountChange,
}: ConvertPurchaseInfoCardProps) {
  return (
    <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
          {isPoints ? 'Points Redeemed & Booking Info' : 'Purchase Price & Booking Info'}
        </label>
        <div className="flex items-center gap-1.5">
          <label htmlFor="convertCurrencySelect" className="text-[11px] font-semibold text-gunmetal-muted uppercase tracking-wider">
            Currency:
          </label>
          <select
            id="convertCurrencySelect"
            value={currency}
            onChange={e => onCurrencyChange(e.target.value)}
            className="min-h-[44px] sm:min-h-[36px] text-xs font-semibold rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border px-2.5 py-1.5 focus:border-slate-500 focus:outline-none cursor-pointer"
          >
            <option value={fiatCurrency}>
              {fiatCurrency} ({getCurrencySymbol(fiatCurrency)})
            </option>
            {pointsCurrencies.map(p => (
              <option key={p} value={p}>
                {p} (Points)
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            {isPoints ? 'Points Paid *' : 'Amount Paid *'}
          </label>
          <div className="flex items-center gap-2">
            <span className="text-gunmetal-muted font-mono text-sm">
              {isPoints ? 'pts' : getCurrencySymbol(currency || fiatCurrency)}
            </span>
            <input
              required
              type="number"
              step={isPoints ? '1' : '0.01'}
              min="1"
              placeholder={currentPrice ? String(currentPrice) : (isPoints ? '35000' : '349.00')}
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
            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
            Confirmation / PNR
          </label>
          <input
            maxLength={8}
            placeholder="e.g. K9XZ4B"
            value={pnr}
            onChange={e => onPnrChange(e.target.value.toUpperCase())}
            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
          />
        </div>
      </div>

      <p className="text-[11px] text-gunmetal-muted">
        {isPoints
          ? 'Recorded points paid for this booking.'
          : 'Fares dropping below this price will trigger drop alerts.'}
      </p>

      {isPoints && (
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
      )}
    </div>
  );
}