'use client';

import { AlertCircle, Calculator } from 'lucide-react';
import { formatCurrency } from '@/utils/format';
import { clampPassengerCount, PurchaseInputScale, roundMoney } from '@/utils/purchaseMath';

interface PurchaseBenchmarkSummaryBarProps {
  totalPaidRaw: string;
  nonFareExtrasRaw: string;
  currency: string;
  passengers?: number | null;
  inputScale?: PurchaseInputScale;
}

export default function PurchaseBenchmarkSummaryBar({
  totalPaidRaw,
  nonFareExtrasRaw,
  currency,
  passengers = 1,
  inputScale = 'per_person',
}: PurchaseBenchmarkSummaryBarProps) {
  const pax = clampPassengerCount(passengers);
  const scale: PurchaseInputScale = pax > 1 ? inputScale : 'per_person';
  const divisor = scale === 'group_total' ? pax : 1;

  const hasTotalInput = totalPaidRaw.trim() !== '';
  const hasExtrasInput = nonFareExtrasRaw.trim() !== '';
  const parsedTotal = hasTotalInput ? parseFloat(totalPaidRaw) : NaN;
  const parsedExtras = hasExtrasInput ? parseFloat(nonFareExtrasRaw) : 0;

  if (!hasTotalInput && !hasExtrasInput) {
    return (
      <div className="p-3 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border flex items-center gap-2.5 text-xs text-gunmetal-muted">
        <Calculator className="w-4 h-4 text-sky-400 flex-shrink-0" />
        <span>
          Enter your receipt total and optional seat or add-on extras above to preview the tracked base-fare benchmark.
        </span>
      </div>
    );
  }

  if (hasExtrasInput && (Number.isNaN(parsedExtras) || parsedExtras < 0)) {
    return (
      <div className="p-3 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-center gap-2.5 text-xs text-rose-200">
        <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
        <span>Non-fare extras must be zero or a positive amount.</span>
      </div>
    );
  }

  if (!hasTotalInput || Number.isNaN(parsedTotal) || parsedTotal <= 0) {
    return (
      <div className="p-3 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border flex items-center gap-2.5 text-xs text-gunmetal-muted">
        <Calculator className="w-4 h-4 text-sky-400 flex-shrink-0" />
        <span>Enter a total receipt amount greater than zero to compute the tracked base-fare benchmark.</span>
      </div>
    );
  }

  if (parsedExtras > 0 && parsedExtras >= parsedTotal) {
    return (
      <div className="p-3 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-center gap-2.5 text-xs text-rose-200">
        <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
        <span>
          Non-fare extras ({formatCurrency(parsedExtras, currency)}) must be less than total paid (
          {formatCurrency(parsedTotal, currency)}) so tracked base airfare stays above zero.
        </span>
      </div>
    );
  }

  const effectiveExtras = parsedExtras > 0 ? parsedExtras : 0;
  const netScaled = roundMoney(parsedTotal - effectiveExtras);
  const perPersonBase = roundMoney(netScaled / divisor);
  const perPersonTotal = roundMoney(parsedTotal / divisor);
  const perPersonExtras = roundMoney(effectiveExtras / divisor);
  const groupTotal = roundMoney(perPersonTotal * pax);
  const groupExtras = roundMoney(perPersonExtras * pax);
  const groupBase = roundMoney(perPersonBase * pax);

  return (
    <div className="p-3 rounded-lg bg-gunmetal-card/90 border border-gunmetal-border flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs font-mono text-slate-300">
      <Calculator className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
      <span>
        <span className="text-gunmetal-muted font-sans">Total Receipt</span>{' '}
        <strong className="text-slate-100">
          {formatCurrency(scale === 'group_total' ? groupTotal : perPersonTotal, currency)}
        </strong>
      </span>
      <span className="text-gunmetal-muted">−</span>
      <span>
        <span className="text-gunmetal-muted font-sans">Extras</span>{' '}
        <strong className="text-slate-200">
          {formatCurrency(scale === 'group_total' ? groupExtras : perPersonExtras, currency)}
        </strong>
      </span>
      <span className="text-gunmetal-muted">=</span>
      {scale === 'group_total' && pax > 1 && (
        <>
          <span>
            <strong className="text-slate-100">{formatCurrency(groupBase, currency)}</strong>{' '}
            <span className="text-gunmetal-muted font-sans">({pax} adults)</span>
          </span>
          <span className="text-gunmetal-muted">→</span>
        </>
      )}
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="text-gunmetal-muted font-sans font-semibold">
          Tracked Base Fare Benchmark:
        </span>
        <span className="px-2 py-0.5 rounded border bg-emerald-950/60 border-emerald-800/60 text-emerald-300 font-bold">
          {formatCurrency(perPersonBase, currency)}
          {pax > 1 ? '/person' : ''}
        </span>
      </span>
    </div>
  );
}