'use client';

import { useEffect, useState } from 'react';
import { Flight, RouteItinerary, Settings } from '@/types';
import { X, ShoppingBag, Compass, Loader2, AlertCircle } from 'lucide-react';
import { isPointsCurrency } from '@/utils/format';
import { formatTripRoute } from '@/utils/returnAirports';
import { resolveUnsavedPromptZIndex } from '@/hooks/useUnsavedChangesGuard';
import ModalShell from '../common/ModalShell';
import UnsavedChangesPrompt from '../common/UnsavedChangesPrompt';
import ConvertModeSwitch from './ConvertModeSwitch';
import ConvertPurchaseInfoCard from './ConvertPurchaseInfoCard';
import FlightPickerStep from './FlightPickerStep';
import ManualFlightSection from './ManualFlightSection';
import RouteAlternativesCard from './RouteAlternativesCard';
import SelectedFlightCard from './SelectedFlightCard';
import WatchFareCard from './WatchFareCard';
import type { PairedFlightFields } from './convertFlightDetails';
import { DEFAULT_PICKER_FILTERS } from './flightPicker';
import { useConvertFlightState } from './useConvertFlightState';

export interface ConvertPreselectedCandidate extends PairedFlightFields {
  airline: string;
  flightNumber: string;
  price?: number;
  origin?: string;
  destination?: string;
  itinerary?: RouteItinerary | null;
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

const BODY_CLASS = 'flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0';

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
  const state = useConvertFlightState({
    isOpen,
    flight,
    settings,
    initialTargetMode,
    initialCandidate,
    onClose,
    onSuccess,
  });
  const [pickerFilters, setPickerFilters] = useState(DEFAULT_PICKER_FILTERS);

  useEffect(() => {
    setPickerFilters(DEFAULT_PICKER_FILTERS);
  }, [isOpen, flight?.id]);

  if (!isOpen || !flight) return null;

  const { loading, error, step, returnState, departureDate, fiatCurrency, showUnsavedPrompt, handleCloseRequest } = state;
  const isFlightWatchMode = state.targetMode === 'flight_watch';
  const canSwitchToFlightWatch = flight.isManual !== 1 && !isPointsCurrency(flight.currency);
  const title = isFlightWatchMode ? 'Watch Specific Flight' : 'Convert to Booked';
  const timeFormat = settings?.timeFormat || '12h';
  const fareCurrency = flight.currency || fiatCurrency;
  const TitleIcon = isFlightWatchMode ? Compass : ShoppingBag;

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
              <TitleIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-base sm:text-lg text-slate-100 truncate">
                {title}
              </h2>
              <p className="text-xs text-gunmetal-muted truncate">
                {formatTripRoute({ ...flight, tripType: returnState.isRoundTrip ? 'round_trip' : 'one_way' })} · {departureDate || flight.departureDate}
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
        {step === 'pick' ? (
          <div className={BODY_CLASS}>
            <FlightPickerStep
              heading={isFlightWatchMode ? 'Choose the flight to watch' : 'Choose the flight you bought'}
              flight={flight}
              candidates={state.candidateFlights}
              selectedKey={state.selectedCandidateKey}
              currency={fareCurrency}
              timeFormat={timeFormat}
              flexDates={state.flexDates}
              filters={pickerFilters}
              onFiltersChange={setPickerFilters}
              onSelect={state.handleSelectCandidate}
              onEnterManually={state.handleSelectCustom}
            />
          </div>
        ) : (
          <form id="convert-flight-form" onSubmit={state.handleSubmit} className={BODY_CLASS}>
            {error && (
              <div className="bg-rose-950/45 border border-rose-700/70 p-3.5 rounded-lg text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {canSwitchToFlightWatch && (
              <ConvertModeSwitch value={state.targetMode} onChange={state.setTargetMode} />
            )}

            {state.isManualEntry || !state.selectedItinerary ? (
              <ManualFlightSection flight={flight} state={state} />
            ) : (
              <SelectedFlightCard
                flight={flight}
                itinerary={state.selectedItinerary}
                departureDate={departureDate || flight.departureDate}
                timeFormat={timeFormat}
                onChange={state.handleChangeFlight}
              />
            )}

            {isFlightWatchMode ? (
              <WatchFareCard
                flight={flight}
                currency={fareCurrency}
                price={state.purchasePrice}
                keepOriginalBaseline={state.keepOriginalBaseline}
                onPriceChange={state.setPurchasePrice}
                onKeepOriginalBaselineChange={state.setKeepOriginalBaseline}
              />
            ) : (
              <ConvertPurchaseInfoCard
                isPoints={state.isPoints}
                currency={state.currency}
                fiatCurrency={fiatCurrency}
                pointsCurrencies={state.pointsCurrencies}
                purchasePrice={state.purchasePrice}
                nonFareExtrasAmount={state.nonFareExtrasAmount}
                purchaseInputScale={state.purchaseInputScale}
                passengers={flight.passengers ?? 1}
                currentPrice={flight.currentPrice}
                bookingDate={state.bookingDate}
                todayStr={state.todayStr}
                pnr={state.pnr}
                taxesAmount={state.taxesAmount}
                onCurrencyChange={state.setCurrency}
                onPurchasePriceChange={state.setPurchasePrice}
                onNonFareExtrasAmountChange={state.setNonFareExtrasAmount}
                onPurchaseInputScaleChange={state.setPurchaseInputScale}
                onBookingDateChange={state.setBookingDate}
                onPnrChange={state.setPnr}
                onTaxesAmountChange={state.setTaxesAmount}
              />
            )}

            {/* Points bookings are never searched, so they have no alternatives to monitor */}
            {!state.isPoints && <RouteAlternativesCard flight={flight} state={state} />}
          </form>
        )}

        {/* Sticky Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-gunmetal-border bg-gunmetal-card flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 flex-shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={step === 'confirm' && state.cameFromPicker ? state.handleChangeFlight : handleCloseRequest}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white font-semibold transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            {step === 'confirm' && state.cameFromPicker ? 'Back' : 'Cancel'}
          </button>
          {step === 'confirm' && (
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
              ) : (
                <>
                  <TitleIcon className={`w-4 h-4 ${isFlightWatchMode ? 'text-sky-400' : ''}`} />
                  <span>{title}</span>
                </>
              )}
            </button>
          )}
        </div>
    </ModalShell>

    <UnsavedChangesPrompt
      isOpen={showUnsavedPrompt}
      zIndexClass={resolveUnsavedPromptZIndex(zIndexClass)}
      message="You have unsaved changes in this conversion form. If you close now, your edits will be lost."
      onConfirm={state.confirmDiscard}
      onCancel={state.cancelDiscard}
    />
    </>
  );
}
