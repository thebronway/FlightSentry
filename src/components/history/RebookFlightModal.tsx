'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { Flight } from '@/types';
import { X, Calendar, RotateCcw, AlertCircle } from 'lucide-react';
import { getCurrencySymbol, isPointsCurrency, formatCurrency } from '@/utils/format';
import { getCurrentPriceAirline, expandAlliancesToAirlines, isValidAirlineCode } from '@/utils/airline';
import { PurchaseInputScale, resolveFlightPurchaseBreakdown } from '@/utils/purchaseMath';
import { readJsonResponse } from '@/utils/httpResponse';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import ModalShell from '../common/ModalShell';
import UnsavedChangesPrompt from '../common/UnsavedChangesPrompt';
import RoutePairPills from '../common/RoutePairPills';
import AirlineBadge from '../common/AirlineBadge';
import AirlineTagInput from '../common/AirlineTagInput';
import PurchaseBenchmarkSummaryBar from '../flightModal/PurchaseBenchmarkSummaryBar';

interface Props {
  isOpen: boolean;
  flight: Flight | null;
  onClose: () => void;
  onSuccess: (updatedFlight?: Flight) => void;
}

export default function RebookFlightModal({
  isOpen,
  flight,
  onClose,
  onSuccess,
}: Props) {
  const [price, setPrice] = useState('');
  const [nonFareExtrasAmount, setNonFareExtrasAmount] = useState('');
  const [purchaseInputScale, setPurchaseInputScale] = useState<PurchaseInputScale>('per_person');
  const [entryDate, setEntryDate] = useState('');
  const [airline, setAirline] = useState('');
  const [draftAirline, setDraftAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [pnr, setPnr] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSnapshotRef = useRef('');

  const isPoints = useMemo(() => {
    return isPointsCurrency(flight?.currency);
  }, [flight?.currency]);

  const getNowLocalDatetime = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  };

  useEffect(() => {
    if (isOpen && flight) {
      const includedList = expandAlliancesToAirlines(flight.includedAirlines);
      const resolvedAirline =
        (flight.airline || '').trim().toUpperCase() ||
        getCurrentPriceAirline(flight)?.code ||
        (includedList.length === 1 ? includedList[0] : '');

      const initDate = getNowLocalDatetime();
      const initFlightNum = flight.flightNumber || '';
      const initOrigin = flight.origin || '';
      const initDestination = flight.destination || '';
      const initPnr = flight.pnr || '';
      const initNotes = flight.notes || '';
      const pax = Math.max(1, flight.passengers ?? 1);
      const initScale: PurchaseInputScale =
        !isPointsCurrency(flight.currency) && pax > 1 ? 'group_total' : 'per_person';

      setEntryDate(initDate);
      setAirline(resolvedAirline);
      setDraftAirline('');
      setFlightNumber(initFlightNum);
      setOrigin(initOrigin);
      setDestination(initDestination);
      setPnr(initPnr);
      setNotes(initNotes);
      setPrice('');
      setNonFareExtrasAmount('');
      setPurchaseInputScale(initScale);
      setError(null);

      initialSnapshotRef.current = JSON.stringify({
        price: '',
        nonFareExtrasAmount: '',
        purchaseInputScale: initScale,
        entryDate: initDate,
        airline: resolvedAirline,
        flightNumber: initFlightNum,
        origin: initOrigin,
        destination: initDestination,
        pnr: initPnr,
        notes: initNotes,
      });
    }
  }, [isOpen, flight]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        price,
        nonFareExtrasAmount,
        purchaseInputScale,
        entryDate,
        airline,
        flightNumber,
        origin,
        destination,
        pnr,
        notes,
      }),
    [
      price,
      nonFareExtrasAmount,
      purchaseInputScale,
      entryDate,
      airline,
      flightNumber,
      origin,
      destination,
      pnr,
      notes,
    ]
  );

  const isDirty = useMemo(
    () => hasUnsavedSnapshotChanges(isOpen, initialSnapshotRef.current, currentSnapshot, [draftAirline]),
    [isOpen, currentSnapshot, draftAirline]
  );

  const {
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
  } = useUnsavedChangesGuard({
    isOpen,
    isDirty,
    onClose,
  });

  if (!isOpen || !flight) return null;

  const paxCount = Math.max(1, flight.passengers ?? 1);
  const activeScale: PurchaseInputScale = !isPoints && paxCount > 1 ? purchaseInputScale : 'per_person';
  const priorBreakdown = resolveFlightPurchaseBreakdown(flight);
  const currentPurchasePrice = flight.purchasePrice || flight.baselinePrice;
  const originalPurchasePrice = flight.originalPurchasePrice || currentPurchasePrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('Please enter a valid purchase price or points cost.');
      setLoading(false);
      return;
    }

    const extrasNum =
      !isPoints && nonFareExtrasAmount.trim() !== '' ? parseFloat(nonFareExtrasAmount) : null;
    if (extrasNum !== null) {
      if (isNaN(extrasNum) || extrasNum < 0) {
        setError('Non-fare extras must be zero or a positive amount.');
        setLoading(false);
        return;
      }
      if (extrasNum >= priceNum) {
        setError('Non-fare extras must be less than total amount paid so tracked base airfare remains greater than zero.');
        setLoading(false);
        return;
      }
    }

    if (!airline.trim()) {
      setError('Carrier code is required.');
      setLoading(false);
      return;
    }

    if (!isValidAirlineCode(airline)) {
      setError("Carrier must be a valid 2-character IATA airline code (e.g. DL, B6, 9W) and cannot be 'XX' or 'UN'.");
      setLoading(false);
      return;
    }

    const selectedTime = new Date(entryDate).getTime();
    if (isNaN(selectedTime)) {
      setError('Please enter a valid date and time.');
      setLoading(false);
      return;
    }
    if (selectedTime > Date.now()) {
      const isSameDate = new Date(entryDate).toDateString() === new Date().toDateString();
      setError(
        isSameDate
          ? "For today's date, time cannot be in the future."
          : "Date and time cannot be in the future."
      );
      setLoading(false);
      return;
    }

    try {
      const payload = {
        ...(isPoints
          ? { price: priceNum }
          : {
              totalPaid: priceNum,
              nonFareExtrasAmount: extrasNum !== null && extrasNum > 0 ? extrasNum : null,
              purchaseInputScale: activeScale,
            }),
        date: new Date(entryDate).toISOString(),
        airline: airline.trim().toUpperCase(),
        flightNumber: flightNumber.trim() || null,
        origin: origin.trim() ? origin.trim().toUpperCase() : null,
        destination: destination.trim() ? destination.trim().toUpperCase() : null,
        isRebook: true,
        pnr: pnr.trim().toUpperCase() || null,
        notes: notes.trim() || null,
      };

      const res = await fetch(`/api/history/${flight.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const parsed = await readJsonResponse(res, 'Failed to record rebooked flight.');
      if (!parsed.ok) {
        throw new Error(parsed.errorMessage || 'Failed to record rebooked flight.');
      }

      onSuccess(parsed.data?.flight);
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred recording the rebook.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
    <ModalShell
      isOpen={isOpen}
      onClose={handleCloseRequest}
      tier="tier3"
      zIndexClass="z-[60]"
      disableEscape={loading || showUnsavedPrompt}
    >
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-gunmetal-border flex items-center justify-between bg-gunmetal-card flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg border bg-emerald-950/60 border-emerald-800/60 text-emerald-400">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-100">
                Log Rebooked Flight / Price Adjustment
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-gunmetal-muted mt-0.5">
                <RoutePairPills
                  origin={flight.origin}
                  destination={flight.destination}
                  size="xs"
                  showTooltip={false}
                />
                <span>· {flight.departureDate}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleCloseRequest}
            aria-label="Close rebook modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 text-gunmetal-muted hover:text-slate-200 hover:bg-gunmetal-canvas rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form id="rebook-flight-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0">
          {error && (
            <div className="bg-rose-950/45 border border-rose-700/70 p-3.5 rounded-md text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Milestone Explanation Callout */}
          <div className="bg-emerald-950/20 border border-emerald-900/40 rounded-lg p-4 space-y-2 text-xs text-emerald-300/90 leading-relaxed">
            <span className="font-bold text-emerald-200 block text-sm">
              Rebooking Milestone & Price Paid Adjustment
            </span>
            <p>
              Your initial purchase price ({formatCurrency(originalPurchasePrice, flight.currency)}) remains permanently locked in history for benchmark tracking. Logging a rebook updates what you paid, secures savings, and shifts future price drop alert thresholds to this new lower fare.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300 pt-1">
              {flight.airline && (
                <>
                  <AirlineBadge
                    code={flight.airline}
                    flightNumber={flight.flightNumber}
                    size="xs"
                    align="left"
                  />
                  <span>•</span>
                </>
              )}
              <span>Original Base: <strong>{formatCurrency(originalPurchasePrice, flight.currency)}</strong></span>
              <span>•</span>
              <span>Prior Base Benchmark: <strong>{formatCurrency(currentPurchasePrice, flight.currency)}</strong></span>
              {!isPoints && priorBreakdown.hasExtras && (
                <>
                  <span>•</span>
                  <span className="text-gunmetal-muted">
                    Prior Receipt:{' '}
                    {formatCurrency(
                      paxCount > 1 ? priorBreakdown.groupTotalPaid : priorBreakdown.perPersonTotalPaid,
                      flight.currency
                    )}
                    {paxCount > 1 ? ' total' : ''} (incl.{' '}
                    {formatCurrency(
                      paxCount > 1 ? priorBreakdown.groupExtras : priorBreakdown.perPersonExtras,
                      flight.currency
                    )}{' '}
                    extras)
                  </span>
                </>
              )}
            </div>
          </div>

          {isPoints ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  New Points Paid *
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-gunmetal-muted font-mono text-sm">pts</span>
                  <input
                    required
                    type="number"
                    step="1"
                    min="1"
                    placeholder={flight.currentPrice ? String(flight.currentPrice) : '35000'}
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  Rebooked Date &amp; Time
                </label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gunmetal-muted flex-shrink-0" />
                  <input
                    required
                    type="datetime-local"
                    max={getNowLocalDatetime()}
                    value={entryDate}
                    onChange={e => {
                      const val = e.target.value;
                      setEntryDate(val);
                      if (val && new Date(val).getTime() > Date.now()) {
                        const isSameDate = new Date(val).toDateString() === new Date().toDateString();
                        setError(
                          isSameDate
                            ? "For today's date, time cannot be in the future."
                            : "Date and time cannot be in the future."
                        );
                      } else if (error && error.includes('in the future')) {
                        setError(null);
                      }
                    }}
                    className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Rebooked Purchase &amp; Extras Details
                </span>
                {paxCount > 1 && (
                  <div
                    role="group"
                    aria-label="Rebook amount input scale"
                    className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border"
                  >
                    <button
                      type="button"
                      onClick={() => setPurchaseInputScale('group_total')}
                      className={`min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        activeScale === 'group_total'
                          ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                          : 'border border-transparent text-gunmetal-muted hover:text-slate-100'
                      }`}
                    >
                      Receipt Total ({paxCount} Adults)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurchaseInputScale('per_person')}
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
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    {activeScale === 'group_total' && paxCount > 1
                      ? `New Total Receipt Paid (${paxCount} Adults) *`
                      : 'New Total Amount Paid (Receipt) *'}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-gunmetal-muted font-mono text-sm">
                      {getCurrencySymbol(flight.currency)}
                    </span>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder={
                        flight.currentPrice
                          ? String(activeScale === 'group_total' ? flight.currentPrice * paxCount : flight.currentPrice)
                          : '249.00'
                      }
                      value={price}
                      onChange={e => setPrice(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    {activeScale === 'group_total' && paxCount > 1
                      ? `Non-Fare Extras Included (${paxCount} Adults)`
                      : 'Non-Fare Extras Included (Optional)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-gunmetal-muted font-mono text-sm">
                      {getCurrencySymbol(flight.currency)}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00 (seats, priority boarding, bundles)"
                      value={nonFareExtrasAmount}
                      onChange={e => setNonFareExtrasAmount(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                    />
                  </div>
                </div>
              </div>

              <PurchaseBenchmarkSummaryBar
                totalPaidRaw={price}
                nonFareExtrasRaw={nonFareExtrasAmount}
                currency={flight.currency || 'USD'}
                passengers={paxCount}
                inputScale={activeScale}
              />

              <div className="pt-1 border-t border-gunmetal-border/70 max-w-sm">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  Rebooked Date &amp; Time
                </label>
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gunmetal-muted flex-shrink-0" />
                  <input
                    required
                    type="datetime-local"
                    max={getNowLocalDatetime()}
                    value={entryDate}
                    onChange={e => {
                      const val = e.target.value;
                      setEntryDate(val);
                      if (val && new Date(val).getTime() > Date.now()) {
                        const isSameDate = new Date(val).toDateString() === new Date().toDateString();
                        setError(
                          isSameDate
                            ? "For today's date, time cannot be in the future."
                            : "Date and time cannot be in the future."
                        );
                      } else if (error && error.includes('in the future')) {
                        setError(null);
                      }
                    }}
                    className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none [color-scheme:dark] font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Carrier & Flight Number (Editable if changed during rebook) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Rebooked Carrier *
              </label>
              <AirlineTagInput
                value={airline}
                onChange={setAirline}
                onDraftChange={setDraftAirline}
                maxTags={1}
                placeholder="e.g. DL, AA, or Delta"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Flight Number *
              </label>
              <input
                required
                pattern="\d*"
                placeholder="e.g. 523"
                value={flightNumber}
                onChange={e => setFlightNumber(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>

          {/* Route Airports & PNR Confirmation Code */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Origin Airport(s)
              </label>
              <input
                placeholder="e.g. ORD or MSP, ORD"
                value={origin}
                onChange={e => setOrigin(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Destination Airport(s)
              </label>
              <input
                placeholder="e.g. LAX"
                value={destination}
                onChange={e => setDestination(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Updated PNR (Optional)
              </label>
              <input
                maxLength={10}
                placeholder="e.g. K9XZ4B"
                value={pnr}
                onChange={e => setPnr(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Rebooking Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Claimed $45 travel credit via airline app..."
              className="w-full p-2.5 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500"
            />
          </div>

          </form>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-gunmetal-border bg-gunmetal-card flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 flex-shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleCloseRequest}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border rounded-lg transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            Cancel
          </button>
          <button
            form="rebook-flight-form"
            type="submit"
            disabled={loading}
            className="min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 disabled:pointer-events-none bg-emerald-950/60 hover:bg-emerald-900/75 text-emerald-200 hover:text-white border border-emerald-700/80 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{loading ? 'Recording...' : 'Record Rebook'}</span>
          </button>
        </div>
    </ModalShell>

    <UnsavedChangesPrompt
      isOpen={showUnsavedPrompt}
      zIndexClass="z-[65]"
      message="You have unsaved changes in this rebook form. If you close now, your edits will be lost."
      onConfirm={confirmDiscard}
      onCancel={cancelDiscard}
    />
    </>
  );
}