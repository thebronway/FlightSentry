'use client';

import { Flight, Settings } from '@/types';
import { X, ShoppingBag, Compass, Loader2, AlertCircle } from 'lucide-react';
import { formatCurrency, getCurrencySymbol, isPointsCurrency } from '@/utils/format';
import { resolveUnsavedPromptZIndex } from '@/hooks/useUnsavedChangesGuard';
import ModalShell from '../common/ModalShell';
import UnsavedChangesPrompt from '../common/UnsavedChangesPrompt';
import AirlineTagInput from '../common/AirlineTagInput';
import ItineraryStructureToggle from '../flightModal/ItineraryStructureToggle';
import ConnectingLegsSection from '../flightModal/ConnectingLegsSection';
import SearchPreferencesSection from '../flightModal/SearchPreferencesSection';
import RouteCorridorCoLocationSection from '../flightModal/RouteCorridorCoLocationSection';
import MonitoredFlightCandidates from './MonitoredFlightCandidates';
import ConvertReturnSection from './ConvertReturnSection';
import type { PairedFlightFields } from './convertFlightDetails';
import ConvertPurchaseInfoCard from './ConvertPurchaseInfoCard';
import { useConvertFlightState } from './useConvertFlightState';

export interface ConvertPreselectedCandidate extends PairedFlightFields {
  airline: string;
  flightNumber: string;
  price?: number;
  origin?: string;
  destination?: string;
}

interface Props {
  isOpen: boolean;
  flight: Flight | null;
  settings?: Settings | null;
  zIndexClass?: string;
  initialTargetMode?: 'booked' | 'flight_watch';
  initialCandidate?: ConvertPreselectedCandidate | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ConvertFlightModal({
  isOpen,
  flight,
  settings,
  zIndexClass = 'z-50',
  initialTargetMode = 'booked',
  initialCandidate = null,
  onClose,
  onSuccess,
}: Props) {
  const {
    targetMode,
    setTargetMode,
    keepOriginalBaseline,
    setKeepOriginalBaseline,
    itineraryType,
    purchasePrice,
    setPurchasePrice,
    nonFareExtrasAmount,
    setNonFareExtrasAmount,
    purchaseInputScale,
    setPurchaseInputScale,
    bookingDate,
    setBookingDate,
    airline,
    setAirline,
    setDraftAirline,
    flightNumber,
    setFlightNumber,
    legs,
    returnState,
    pnr,
    setPnr,
    currency,
    setCurrency,
    taxesAmount,
    setTaxesAmount,
    pointsCurrencies,
    fiatCurrency,
    loading,
    error,
    isPoints,
    todayStr,
    monitorRouteAlternatives,
    setMonitorRouteAlternatives,
    origin,
    setOrigin,
    destination,
    setDestination,
    includedAirlines,
    setIncludedAirlines,
    excludedAirlines,
    setExcludedAirlines,
    maxStops,
    setMaxStops,
    earliestDeparture,
    setEarliestDeparture,
    latestDeparture,
    setLatestDeparture,
    noRedeye,
    setNoRedeye,
    maxLayoverMinutes,
    setMaxLayoverMinutes,
    excludedConnectingAirports,
    setExcludedConnectingAirports,
    maxTotalDurationMinutes,
    setMaxTotalDurationMinutes,
    selectedCandidateKey,
    setSelectedCandidateKey,
    candidateFlights,
    handleSelectCandidate,
    handleSelectCustom,
    handleItineraryTypeChange,
    handleUpdateLeg,
    handleAddLeg,
    handleRemoveLeg,
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
  } = useConvertFlightState({
    isOpen,
    flight,
    settings,
    initialTargetMode,
    initialCandidate,
    onClose,
    onSuccess,
  });

  if (!isOpen || !flight) return null;

  const isFlightWatchMode = targetMode === 'flight_watch';
  const canSwitchToFlightWatch =
    flight.isManual !== 1 && !isPointsCurrency(flight.currency);

  return (
    <>
    <ModalShell
      isOpen={isOpen}
      onClose={handleCloseRequest}
      tier="tier3"
      zIndexClass={zIndexClass}
      disableEscape={loading || showUnsavedPrompt}
    >
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gunmetal-border bg-gunmetal-card flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-lg border flex-shrink-0 ${
                isFlightWatchMode
                  ? 'bg-sky-950/60 border-sky-800/60 text-sky-400'
                  : 'bg-emerald-950/60 border-emerald-800/60 text-emerald-400'
              }`}
            >
              {isFlightWatchMode ? (
                <Compass className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg text-slate-100 truncate">
                {isFlightWatchMode ? 'Watch Specific Flight' : 'Convert to Booked'}
              </h2>
              <p className="text-xs text-gunmetal-muted truncate">
                {flight.origin} {returnState.isRoundTrip ? '⇄' : '→'} {flight.destination} · {flight.departureDate}
                {returnState.isRoundTrip ? ` – ${flight.returnDate}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={handleCloseRequest}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors cursor-pointer flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Independent Scrollable Body */}
        <form
          id="convert-flight-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0"
        >
          {error && (
            <div className="bg-rose-950/45 border border-rose-700/70 p-3.5 rounded-lg text-xs text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {canSwitchToFlightWatch && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTargetMode('flight_watch')}
                className={`min-h-[48px] p-3 rounded-lg border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  isFlightWatchMode
                    ? 'bg-sky-950/40 border-sky-500 text-slate-100 ring-1 ring-sky-500/40 shadow-sm'
                    : 'bg-gunmetal-canvas/50 border-gunmetal-border text-gunmetal-muted hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <Compass className="w-5 h-5 flex-shrink-0 text-sky-400 mt-0.5" />
                <div>
                  <span className="font-bold text-xs sm:text-sm text-slate-200 block">
                    Watch Specific Flight
                  </span>
                  <span className="text-[11px] text-gunmetal-muted block mt-0.5 leading-snug">
                    See this flight&apos;s price upfront while keeping route monitoring active
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTargetMode('booked')}
                className={`min-h-[48px] p-3 rounded-lg border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  !isFlightWatchMode
                    ? 'bg-emerald-950/40 border-emerald-500 text-slate-100 ring-1 ring-emerald-500/40 shadow-sm'
                    : 'bg-gunmetal-canvas/50 border-gunmetal-border text-gunmetal-muted hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <ShoppingBag className="w-5 h-5 flex-shrink-0 text-emerald-400 mt-0.5" />
                <div>
                  <span className="font-bold text-xs sm:text-sm text-slate-200 block">
                    Convert to Booked
                  </span>
                  <span className="text-[11px] text-gunmetal-muted block mt-0.5 leading-snug">
                    I bought this ticket — log price paid &amp; track rebooking credits
                  </span>
                </div>
              </button>
            </div>
          )}

          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-lg p-3.5 text-xs text-slate-300 space-y-1">
            {isFlightWatchMode ? (
              <>
                <span className="font-semibold text-sky-300 block">
                  Pin a Specific Flight Upfront (Keep Route History &amp; Alternatives)
                </span>
                <p className="text-gunmetal-muted leading-relaxed">
                  Switches this card to show your chosen flight&apos;s exact fare and alerts upfront while continuing to monitor the broader route in the background on every check. You can revert back to a Route Watch anytime before booking.
                </p>
              </>
            ) : (
              <>
                <span className="font-semibold text-emerald-300 block">
                  Transition from Watching to Booked
                </span>
                <p className="text-gunmetal-muted leading-relaxed">
                  Converting records what you paid and switches tracking strictly to price drop alerts. If fares drop below your purchase price, FlightSentry alerts you to rebook and secure airline credits while preserving all historical price data.
                </p>
              </>
            )}
          </div>

          {/* Quick Select from Monitored Route Options */}
          <MonitoredFlightCandidates
            candidates={candidateFlights}
            selectedCandidateKey={selectedCandidateKey}
            currency={currency || fiatCurrency}
            targetMode={targetMode}
            onSelectCandidate={handleSelectCandidate}
            onSelectCustom={handleSelectCustom}
          />

          {/* Flight Structure & Segments */}
          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                {isFlightWatchMode ? 'Watched Flight Details' : 'Booked Flight Details'}
              </label>
            </div>

            <ItineraryStructureToggle
              value={itineraryType}
              onChange={handleItineraryTypeChange}
              ariaLabel="Booked itinerary structure"
            />

            {itineraryType === 'layover' ? (
              <ConnectingLegsSection
                legs={legs}
                departureDate={flight.departureDate}
                onUpdateLeg={handleUpdateLeg}
                onAddLeg={handleAddLeg}
                onRemoveLeg={handleRemoveLeg}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    {isFlightWatchMode ? 'Carrier *' : 'Booked Carrier *'}
                  </label>
                  <AirlineTagInput
                    value={airline}
                    onChange={val => {
                      setAirline(val);
                      setSelectedCandidateKey('custom');
                    }}
                    onDraftChange={setDraftAirline}
                    maxTags={1}
                    placeholder="e.g. DL or Delta"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    Flight Number *
                  </label>
                  <input
                    required
                    pattern="\d+"
                    placeholder="e.g. 523"
                    value={flightNumber}
                    onChange={e => {
                      setFlightNumber(e.target.value.replace(/\D/g, ''));
                      setSelectedCandidateKey('custom');
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {returnState.isRoundTrip && flight.returnDate && (
            <ConvertReturnSection state={returnState} returnDate={flight.returnDate} />
          )}

          {isFlightWatchMode ? (
            <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                Current Observed Fare &amp; Alert Baseline
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    Observed Flight Fare (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-gunmetal-muted font-mono text-sm">
                      {getCurrencySymbol(flight.currency || fiatCurrency)}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      placeholder={flight.currentPrice ? String(flight.currentPrice) : '295'}
                      value={purchasePrice}
                      onChange={(e) => {
                        setPurchasePrice(e.target.value);
                        setSelectedCandidateKey('custom');
                      }}
                      className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 text-sm rounded-md bg-gunmetal-canvas text-slate-100 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500 font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-gunmetal-muted mt-1">
                    Auto-detected from latest check if left blank.
                  </p>
                </div>

                <label className="min-h-[44px] p-3 rounded-lg bg-gunmetal-canvas border border-gunmetal-border flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!keepOriginalBaseline}
                    onChange={(e) => setKeepOriginalBaseline(!e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-slate-500 rounded cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Benchmark alerts to this flight&apos;s fare
                    </span>
                    <span className="text-[11px] text-gunmetal-muted block mt-0.5">
                      Uncheck to keep the original route baseline ({formatCurrency(flight.baselinePrice, flight.currency || fiatCurrency)}).
                    </span>
                  </div>
                </label>
              </div>
            </div>
          ) : (
            <ConvertPurchaseInfoCard
              isPoints={isPoints}
              currency={currency}
              fiatCurrency={fiatCurrency}
              pointsCurrencies={pointsCurrencies}
              purchasePrice={purchasePrice}
              nonFareExtrasAmount={nonFareExtrasAmount}
              purchaseInputScale={purchaseInputScale}
              passengers={flight.passengers ?? 1}
              currentPrice={flight.currentPrice}
              bookingDate={bookingDate}
              todayStr={todayStr}
              pnr={pnr}
              taxesAmount={taxesAmount}
              onCurrencyChange={(val) => {
                setCurrency(val);
                if (isPointsCurrency(val) || pointsCurrencies.includes(val)) {
                  setNonFareExtrasAmount('');
                }
              }}
              onPurchasePriceChange={(val) => {
                setPurchasePrice(val);
                setSelectedCandidateKey('custom');
              }}
              onNonFareExtrasAmountChange={setNonFareExtrasAmount}
              onPurchaseInputScaleChange={setPurchaseInputScale}
              onBookingDateChange={setBookingDate}
              onPnrChange={setPnr}
              onTaxesAmountChange={setTaxesAmount}
            />
          )}

          {/* Also Monitor Route Alternatives Toggle (Hidden when converting to Points) */}
          {!isPoints && (
            <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-3">
              <label className="min-h-[44px] sm:min-h-0 flex items-center justify-between cursor-pointer select-none gap-4">
                <div className="space-y-0.5">
                  <span className="text-sm font-semibold text-slate-200 flex flex-wrap items-center gap-2">
                    <span>Also Monitor Route Alternatives</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/60 uppercase">
                      Recommended
                    </span>
                  </span>
                  <span className="block text-xs text-gunmetal-muted">
                    Continue monitoring alternative flights on{' '}
                    {itineraryType === 'layover' && legs.length >= 2
                      ? `${legs[0].origin || flight.origin} → ${legs[legs.length - 1].destination || flight.destination}`
                      : `${origin || flight.origin} → ${destination || flight.destination}`}{' '}
                    to catch rebooking savings or competitor price drops.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={monitorRouteAlternatives}
                  onChange={e => setMonitorRouteAlternatives(e.target.checked)}
                  className="w-4 h-4 accent-slate-500 rounded flex-shrink-0 cursor-pointer"
                />
              </label>

              {monitorRouteAlternatives && (
                <div className="pt-3 border-t border-gunmetal-border/70 space-y-4">
                  <RouteCorridorCoLocationSection
                    origin={origin}
                    destination={destination}
                    physicalOrigin={flight.origin}
                    physicalDestination={flight.destination}
                    onScopeChange={updates => {
                      if (updates.origin !== undefined) setOrigin(updates.origin);
                      if (updates.destination !== undefined) setDestination(updates.destination);
                    }}
                  />

                  <p className="text-[11px] text-emerald-300/90 font-medium">
                    Route preferences copied from your watched flight. You can refine airline filters or timing constraints below:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                        Route Airline Inclusions (Optional)
                      </label>
                      <AirlineTagInput
                        value={includedAirlines}
                        onChange={setIncludedAirlines}
                        placeholder="e.g. DL, AA (type & press space or comma)"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                        Route Airline Exclusions (Optional)
                      </label>
                      <AirlineTagInput
                        value={excludedAirlines}
                        onChange={setExcludedAirlines}
                        placeholder="e.g. NK, F9 (type & press space or comma)"
                      />
                    </div>
                  </div>

                  <SearchPreferencesSection
                    earliestDeparture={earliestDeparture}
                    latestDeparture={latestDeparture}
                    noRedeye={noRedeye}
                    maxStops={maxStops}
                    maxLayoverMinutes={maxLayoverMinutes}
                    excludedConnectingAirports={excludedConnectingAirports}
                    maxTotalDurationMinutes={maxTotalDurationMinutes}
                    onEarliestChange={setEarliestDeparture}
                    onLatestChange={setLatestDeparture}
                    onNoRedeyeChange={setNoRedeye}
                    onMaxStopsChange={setMaxStops}
                    onMaxLayoverChange={setMaxLayoverMinutes}
                    onExcludedConnectingAirportsChange={setExcludedConnectingAirports}
                    onMaxTotalDurationChange={setMaxTotalDurationMinutes}
                  />
                </div>
              )}
            </div>
          )}
        </form>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-gunmetal-border bg-gunmetal-card flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 flex-shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleCloseRequest}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            Cancel
          </button>
          <button
            form="convert-flight-form"
            type="submit"
            disabled={loading}
            className={`min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
              isFlightWatchMode
                ? 'bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white shadow-sm'
                : 'bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 hover:text-white'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isFlightWatchMode ? 'Saving...' : 'Converting...'}</span>
              </>
            ) : isFlightWatchMode ? (
              <>
                <Compass className="w-4 h-4 text-sky-400" />
                <span>Watch Specific Flight</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>Convert to Booked</span>
              </>
            )}
          </button>
        </div>
    </ModalShell>

    <UnsavedChangesPrompt
      isOpen={showUnsavedPrompt}
      zIndexClass={resolveUnsavedPromptZIndex(zIndexClass)}
      message="You have unsaved changes in this conversion form. If you close now, your edits will be lost."
      onConfirm={confirmDiscard}
      onCancel={cancelDiscard}
    />
    </>
  );
}