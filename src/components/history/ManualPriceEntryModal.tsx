'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { Flight } from '@/types';
import { X, Calendar, DollarSign, Coins, AlertCircle, CheckCircle2, Layers } from 'lucide-react';
import { getCurrencySymbol, isPointsCurrency } from '@/utils/format';
import { normalizeAirlineCode, getCurrentPriceAirline, expandAlliancesToAirlines, isValidAirlineCode } from '@/utils/airline';
import { readJsonResponse } from '@/utils/httpResponse';
import { hasUnsavedSnapshotChanges, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import ModalShell from '../common/ModalShell';
import UnsavedChangesPrompt from '../common/UnsavedChangesPrompt';
import RoutePairPills from '../common/RoutePairPills';
import AirlineTagInput from '../common/AirlineTagInput';

interface Props {
  isOpen: boolean;
  flight: Flight | null;
  onClose: () => void;
  onSuccess: (updatedFlight?: Flight) => void;
}

export default function ManualPriceEntryModal({
  isOpen,
  flight,
  onClose,
  onSuccess,
}: Props) {
  const [price, setPrice] = useState('');
  const [entryDate, setEntryDate] = useState('');
  const [airline, setAirline] = useState('');
  const [draftAirline, setDraftAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [notes, setNotes] = useState('');
  const [entryScope, setEntryScope] = useState<'tracked' | 'alternative'>('tracked');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSnapshotRef = useRef('');

  const isPoints = useMemo(() => {
    return isPointsCurrency(flight?.currency);
  }, [flight?.currency]);

  const isSpecificFlight = Boolean(flight?.searchMode === 'FlightNumber' && flight?.flightNumber);

  // Format local ISO datetime for datetime-local input: YYYY-MM-DDTHH:mm
  const getNowLocalDatetime = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  };

  useEffect(() => {
    if (isOpen && flight) {
      const firstOrigin = (flight.origin || '').split(',')[0]?.trim().toUpperCase() || '';
      const firstDest = (flight.destination || '').split(',')[0]?.trim().toUpperCase() || '';
      const includedList = expandAlliancesToAirlines(flight.includedAirlines);
      const resolvedCarrier =
        (flight.airline || '').trim().toUpperCase() ||
        getCurrentPriceAirline(flight)?.code ||
        (includedList.length === 1 ? includedList[0] : '');

      const initDate = getNowLocalDatetime();
      const initFlightNum = flight.flightNumber || '';
      const initNotes = flight.notes || '';

      setEntryDate(initDate);
      setEntryScope('tracked');
      setAirline(resolvedCarrier);
      setDraftAirline('');
      setFlightNumber(initFlightNum);
      setOrigin(firstOrigin);
      setDestination(firstDest);
      setNotes(initNotes);
      setPrice('');
      setError(null);

      initialSnapshotRef.current = JSON.stringify({
        price: '',
        entryDate: initDate,
        entryScope: 'tracked',
        airline: resolvedCarrier,
        flightNumber: initFlightNum,
        origin: firstOrigin,
        destination: firstDest,
        notes: initNotes,
      });
    }
  }, [isOpen, flight]);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        price,
        entryDate,
        entryScope,
        airline,
        flightNumber,
        origin,
        destination,
        notes,
      }),
    [price, entryDate, entryScope, airline, flightNumber, origin, destination, notes]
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

  const handleEntryScopeChange = (nextScope: 'tracked' | 'alternative') => {
    setEntryScope(nextScope);
    setError(null);
    if (!flight) return;
    if (nextScope === 'tracked') {
      setAirline((flight.airline || '').trim().toUpperCase());
      setFlightNumber(flight.flightNumber || '');
    } else {
      setAirline('');
      setFlightNumber('');
    }
  };

  const associationInfo = useMemo(() => {
    if (!flight) return null;
    const rawAirline = airline.trim();
    const displayOrigin = origin.trim().toUpperCase() || (flight.origin || '').split(',')[0]?.trim().toUpperCase() || '';
    const displayDest = destination.trim().toUpperCase() || (flight.destination || '').split(',')[0]?.trim().toUpperCase() || '';

    if (!rawAirline) {
      return {
        type: 'empty',
        isDirectMatch: false,
        label: `Enter a carrier code to associate this check on ${displayOrigin} -> ${displayDest}`,
      };
    }

    const normalized = normalizeAirlineCode(rawAirline);
    const cleanAirline = normalized && normalized !== 'UN' ? normalized : rawAirline.toUpperCase();
    const cleanFlightNum = flightNumber.trim();
    const flightAirline = (flight.airline || '').trim().toUpperCase();
    const flightNum = (flight.flightNumber || '').trim();

    if (flight.searchMode === 'Route') {
      const allowedCarriers = expandAlliancesToAirlines(flight.includedAirlines);
      const excludedCarriers = expandAlliancesToAirlines(flight.excludedAirlines);
      const isDirectMatch = flightAirline
        ? cleanAirline === flightAirline
        : allowedCarriers.length > 0
        ? allowedCarriers.includes(cleanAirline)
        : !excludedCarriers.includes(cleanAirline);

      return {
        type: 'route',
        isDirectMatch,
        label: isDirectMatch
          ? `Attaches directly to route timeline for ${cleanAirline} on ${displayOrigin} -> ${displayDest}`
          : `Logs as competing carrier (${cleanAirline}) on ${displayOrigin} -> ${displayDest}`,
      };
    }

    const isSameCarrier = cleanAirline === flightAirline;
    const isSameFlightNumber = cleanFlightNum === flightNum;
    const isDirectMatch = isSameCarrier && isSameFlightNumber;
    return {
      type: 'flight',
      isDirectMatch,
      label: isDirectMatch
        ? `Direct match: Appends to ${flight.airline} ${flight.flightNumber} timeline`
        : `Differs from tracked flight (${flight.airline} ${flight.flightNumber}): Logs as competing flight on ${displayOrigin} -> ${displayDest}`,
    };
  }, [flight, airline, flightNumber, origin, destination]);

  if (!isOpen || !flight) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('Please enter a valid price or points value.');
      setLoading(false);
      return;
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
        price: priceNum,
        date: new Date(entryDate).toISOString(),
        airline: airline.trim().toUpperCase(),
        flightNumber: flightNumber.trim() || null,
        origin: origin ? origin.trim().toUpperCase() : null,
        destination: destination ? destination.trim().toUpperCase() : null,
        isRebook: false,
        notes: notes.trim() || null,
      };

      const res = await fetch(`/api/history/${flight.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const parsed = await readJsonResponse(res, 'Failed to save manual price entry.');
      if (!parsed.ok) {
        throw new Error(parsed.errorMessage || 'Failed to save manual price entry.');
      }

      onSuccess(parsed.data?.flight);
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred saving the entry.');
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
            <div className="p-2.5 rounded-lg border bg-sky-950/60 border-sky-800/60 text-sky-400">
              {isPoints ? <Coins className="w-5 h-5" /> : <DollarSign className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-100">
                Log Manual Price Check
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
            aria-label="Close manual price entry modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center -mr-2 text-gunmetal-muted hover:text-slate-200 hover:bg-gunmetal-canvas rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form id="manual-price-entry-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0">
          {error && (
            <div className="bg-rose-950/45 border border-rose-700/70 p-3.5 rounded-md text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Target Toggle for Specific Flights */}
          {isSpecificFlight && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gunmetal-canvas/70 border border-gunmetal-border p-2.5 rounded-lg">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Log Check For:
              </span>
              <div className="inline-flex rounded-md bg-gunmetal-card border border-gunmetal-border p-0.5">
                <button
                  type="button"
                  onClick={() => handleEntryScopeChange('tracked')}
                  className={`min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    entryScope === 'tracked'
                      ? 'bg-sky-950/80 text-sky-300 border border-sky-600/70 shadow-sm'
                      : 'text-gunmetal-muted hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Tracked Flight ({flight.airline} {flight.flightNumber})
                </button>
                <button
                  type="button"
                  onClick={() => handleEntryScopeChange('alternative')}
                  className={`min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                    entryScope === 'alternative'
                      ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-600/70 shadow-sm'
                      : 'text-gunmetal-muted hover:text-slate-200 border border-transparent'
                  }`}
                >
                  Alternative Flight on Route
                </button>
              </div>
            </div>
          )}

          {/* Association Logic Guidance Indicator */}
          {associationInfo && (
            <div className={`p-3.5 rounded-lg border text-xs flex items-center gap-2.5 ${
              associationInfo.isDirectMatch
                ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-300'
                : 'bg-sky-950/30 border-sky-800/50 text-sky-300'
            }`}>
              {associationInfo.isDirectMatch ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              ) : (
                <Layers className="w-4 h-4 text-sky-400 flex-shrink-0" />
              )}
              <span className="font-medium">{associationInfo.label}</span>
            </div>
          )}

          {/* Price / Points and Timestamp Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                {isPoints ? 'Observed Points *' : 'Observed Price *'}
              </label>
              <div className="flex items-center gap-2">
                <span className="text-gunmetal-muted font-mono text-sm">
                  {isPoints ? 'pts' : getCurrencySymbol(flight.currency)}
                </span>
                <input
                  required
                  type="number"
                  step={isPoints ? "1" : "0.01"}
                  min="1"
                  placeholder={isPoints ? "e.g. 25000" : "e.g. 189.00"}
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Date & Time (Supports Past Calendar Dates)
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

          {/* Carrier & Flight Number Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Carrier *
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
                Flight Number {isSpecificFlight && entryScope === 'tracked' ? '*' : '(Optional)'}
              </label>
              <input
                pattern="\d*"
                placeholder="e.g. 523"
                value={flightNumber}
                onChange={e => {
                  const val = e.target.value;
                  setFlightNumber(val);
                  if (isSpecificFlight) {
                    const sameCarrier = airline.trim().toUpperCase() === (flight.airline || '').trim().toUpperCase();
                    const sameNum = val.trim() === (flight.flightNumber || '').trim();
                    setEntryScope(sameCarrier && sameNum ? 'tracked' : 'alternative');
                  }
                }}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
              />
            </div>
          </div>

          {/* Route (Origin & Destination) */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Origin Airport (IATA)
              </label>
              <input
                maxLength={3}
                placeholder="e.g. DCA"
                value={origin}
                onChange={e => setOrigin(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Destination Airport (IATA)
              </label>
              <input
                maxLength={3}
                placeholder="e.g. LAX"
                value={destination}
                onChange={e => setDestination(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm uppercase rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Checked direct on airline app, flash sale price..."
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
            form="manual-price-entry-form"
            type="submit"
            disabled={loading}
            className="min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 disabled:pointer-events-none bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white cursor-pointer"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>{loading ? 'Saving...' : 'Log Price Point'}</span>
          </button>
        </div>
    </ModalShell>

    <UnsavedChangesPrompt
      isOpen={showUnsavedPrompt}
      zIndexClass="z-[65]"
      message="You have unsaved changes in this manual price check. If you close now, your entry will be lost."
      onConfirm={confirmDiscard}
      onCancel={cancelDiscard}
    />
    </>
  );
}