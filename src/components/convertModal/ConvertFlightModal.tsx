'use client';

import { Flight, Settings } from '@/types';
import { X, ShoppingBag, Loader2, AlertCircle } from 'lucide-react';
import ModalShell from '../common/ModalShell';
import AirlineTagInput from '../common/AirlineTagInput';
import ItineraryStructureToggle from '../flightModal/ItineraryStructureToggle';
import ConnectingLegsSection from '../flightModal/ConnectingLegsSection';
import SearchPreferencesSection from '../flightModal/SearchPreferencesSection';
import RouteCorridorCoLocationSection from '../flightModal/RouteCorridorCoLocationSection';
import MonitoredFlightCandidates from './MonitoredFlightCandidates';
import ConvertPurchaseInfoCard from './ConvertPurchaseInfoCard';
import { useConvertFlightState } from './useConvertFlightState';

interface Props {
  isOpen: boolean;
  flight: Flight | null;
  settings?: Settings | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ConvertFlightModal({
  isOpen,
  flight,
  settings,
  onClose,
  onSuccess,
}: Props) {
  const {
    itineraryType,
    purchasePrice,
    setPurchasePrice,
    bookingDate,
    setBookingDate,
    airline,
    setAirline,
    setDraftAirline,
    flightNumber,
    setFlightNumber,
    legs,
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
    handleSubmit,
  } = useConvertFlightState({ isOpen, flight, settings, onClose, onSuccess });

  if (!isOpen || !flight) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      tier="tier3"
      disableEscape={loading}
    >
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-gunmetal-border bg-gunmetal-card flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-400 flex-shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg text-slate-100 truncate">
                Convert to Booked
              </h2>
              <p className="text-xs text-gunmetal-muted truncate">
                {flight.origin} → {flight.destination} · {flight.departureDate}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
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

          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-lg p-3.5 text-xs text-slate-300 space-y-1">
            <span className="font-semibold text-emerald-300 block">
              Transition from Watching to Booked
            </span>
            <p className="text-gunmetal-muted leading-relaxed">
              Converting records what you paid and switches tracking strictly to price drop alerts. If fares drop below your purchase price, FlightSentry alerts you to rebook and secure airline credits while preserving all historical price data.
            </p>
          </div>

          {/* Quick Select from Monitored Route Options */}
          <MonitoredFlightCandidates
            candidates={candidateFlights}
            selectedCandidateKey={selectedCandidateKey}
            currency={currency || fiatCurrency}
            onSelectCandidate={handleSelectCandidate}
            onSelectCustom={handleSelectCustom}
          />

          {/* Booked Flight Structure & Segments */}
          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Booked Flight Details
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
                    Booked Carrier *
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

          <ConvertPurchaseInfoCard
            isPoints={isPoints}
            currency={currency}
            fiatCurrency={fiatCurrency}
            pointsCurrencies={pointsCurrencies}
            purchasePrice={purchasePrice}
            currentPrice={flight.currentPrice}
            bookingDate={bookingDate}
            todayStr={todayStr}
            pnr={pnr}
            taxesAmount={taxesAmount}
            onCurrencyChange={setCurrency}
            onPurchasePriceChange={(val) => {
              setPurchasePrice(val);
              setSelectedCandidateKey('custom');
            }}
            onBookingDateChange={setBookingDate}
            onPnrChange={setPnr}
            onTaxesAmountChange={setTaxesAmount}
          />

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
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            Cancel
          </button>
          <button
            form="convert-flight-form"
            type="submit"
            disabled={loading}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-emerald-950/60 hover:bg-emerald-900/75 border border-emerald-700/80 text-emerald-200 font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Converting...</span>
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
  );
}