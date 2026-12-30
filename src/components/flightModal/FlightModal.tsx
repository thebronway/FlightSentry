'use client';

import { useFlightModalState } from './useFlightModalState';
import ModalHeader from './ModalHeader';
import TrackingModeSelector from './TrackingModeSelector';
import FlightIdentitySection from './FlightIdentitySection';
import ReturnFlightSection from './ReturnFlightSection';
import BookingDetailsSection from './BookingDetailsSection';
import RouteSection from './RouteSection';
import DualRouteSection from './DualRouteSection';
import PricingAndAlertsSection from './PricingAndAlertsSection';
import TravelersBaggageSection from './TravelersBaggageSection';
import SearchPreferencesSection from './SearchPreferencesSection';
import CadenceOverridesSection from './CadenceOverridesSection';
import UnsavedChangesPrompt from '../common/UnsavedChangesPrompt';
import { Flight, Settings, FareTier, CabinClass } from '@/types';
import { getTodayDateString } from '@/utils/date';
import { resolveUnsavedPromptZIndex } from '@/hooks/useUnsavedChangesGuard';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import ModalShell from '../common/ModalShell';
import SettingsSelect from '../settings/shared/SettingsSelect';

interface Props {
  isOpen: boolean;
  zIndexClass?: string;
  onClose: () => void;
  onSuccess: (savedFlight?: Flight, isNew?: boolean) => boolean | void;
  onWarning?: (message: string) => void;
  initialFlight?: Flight | null;
  settings?: Settings | null;
}

export default function FlightModal({
  isOpen,
  zIndexClass = 'z-50',
  onClose,
  onSuccess,
  onWarning,
  initialFlight,
  settings,
}: Props) {
  const {
    formData,
    defaultSettings,
    pointsList,
    isPointsFlight,
    dsStatus,
    loading,
    lookupFailed,
    error,
    showUnsavedPrompt,
    detectedRoute,
    detectedRoutes,
    routeLookupLoading,
    routeAlert,
    selectRouteCandidate,
    adoptDetectedRoute,
    triggerBlurLookup,
    triggerManualLookup,
    handleFieldChange,
    itineraryType,
    returnItineraryType,
    setDraftAirline,
    setDraftBookingAirline,
    setDraftReturnAirline,
    handleTripTypeChange,
    handleItineraryTypeChange,
    handleReturnItineraryTypeChange,
    handleAddLayoverLeg,
    handleUpdateLayoverLeg,
    handleRemoveLayoverLeg,
    handleAddReturnLayoverLeg,
    handleUpdateReturnLayoverLeg,
    handleRemoveReturnLayoverLeg,
    handleTrackingTypeChange,
    handlePaymentTypeChange,
    handleCurrencyChange,
    handleToggleRouteAlternatives,
    hasPriceRelevantChanges,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
    handleSaveAndRefresh,
  } = useFlightModalState({
    isOpen,
    onClose,
    onSuccess,
    onWarning,
    initialFlight,
    settings,
  });

  if (!isOpen) return null;

  const todayStr = getTodayDateString(defaultSettings?.timezone);
  const isBooked = formData.trackingType === 'flight_booked';
  const isRouteWatch = formData.trackingType === 'route_watch';
  const isFlightMode = formData.trackingType === 'flight_watch' || isBooked;
  const isAutomatedDisabled = isPointsFlight || formData.isManual || formData.pauseTracking;
  const isAutomatedSubmissionBlocked = !initialFlight && !dsStatus.available && !isPointsFlight && !formData.isManual;
  const canRefreshOnSave = Boolean(
    initialFlight &&
      !isAutomatedDisabled &&
      initialFlight.status !== 'Past' &&
      dsStatus.available &&
      hasPriceRelevantChanges
  );
  const isPurchasePriceLocked = Boolean(
    initialFlight &&
    (initialFlight.status === 'Booked' ||
      (initialFlight.purchasePrice !== null && initialFlight.purchasePrice !== undefined && initialFlight.purchasePrice > 0))
  );

  const previewCurrentPrice = (() => {
    if (initialFlight?.currentPrice) return initialFlight.currentPrice;
    if (!isBooked || !formData.purchasePrice.trim()) return null;
    const gross = parseFloat(formData.purchasePrice);
    if (Number.isNaN(gross) || gross <= 0) return null;
    if (isPointsFlight) return gross;
    const extras = formData.nonFareExtrasAmount.trim() !== '' ? parseFloat(formData.nonFareExtrasAmount) : 0;
    const safeExtras = !Number.isNaN(extras) && extras > 0 ? extras : 0;
    if (safeExtras >= gross) return null;
    const divisor =
      formData.passengers > 1 && formData.purchaseInputScale === 'group_total'
        ? formData.passengers
        : 1;
    return Math.round(((gross - safeExtras) / divisor) * 100) / 100;
  })();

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
        <ModalHeader
          initialFlight={initialFlight}
          trackingType={formData.trackingType}
          onCloseRequest={handleCloseRequest}
        />

        {/* Scrollable Form Body */}
        <form id="flight-modal-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-5 min-h-0">
          {error && (
            <div className="bg-rose-950/45 border border-rose-700/70 text-rose-200 p-3.5 rounded-xl text-xs font-medium space-y-1">
              <div className="flex items-center gap-2 font-bold text-rose-100">
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                <span>Price Lookup / Validation Notice</span>
              </div>
              <p className="text-rose-200/90 leading-relaxed pl-6">{error}</p>
            </div>
          )}

          {isAutomatedSubmissionBlocked && (
            <div className="bg-amber-950/30 border border-amber-800/60 p-3.5 rounded-xl text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-100 block mb-0.5">Automated Tracking Unavailable</span>
                  <span>
                    {dsStatus.reason} Select <strong>Manual Tracking Mode</strong> or <strong>Points / Miles</strong> below to add this flight manually, or activate a data source in Settings.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleFieldChange({
                    trackingType: isRouteWatch ? 'flight_watch' : formData.trackingType,
                    departureFlexDays: 0,
                    departureFlexDirection: 'both',
                    isManual: true,
                    pauseTracking: true,
                    monitorRouteAlternatives: false,
                    showRouteDetails: true,
                  })
                }
                className="self-start sm:self-center flex-shrink-0 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs bg-amber-950/60 hover:bg-amber-900/75 border border-amber-700/80 text-amber-200 hover:text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Use Manual Mode
              </button>
            </div>
          )}

          {/* 1. Tracking Mode & Payment Type Selector */}
          <TrackingModeSelector
            trackingType={formData.trackingType}
            tripType={formData.tripType}
            paymentType={formData.paymentType}
            isManual={formData.isManual}
            currency={formData.currency || defaultSettings?.currency || 'USD'}
            fiatCurrency={defaultSettings?.currency || 'USD'}
            pointsCurrencies={pointsList}
            isInitialFlight={Boolean(initialFlight)}
            automatedUnavailable={!initialFlight && !dsStatus.available}
            onTrackingTypeChange={handleTrackingTypeChange}
            onTripTypeChange={handleTripTypeChange}
            onPaymentTypeChange={handlePaymentTypeChange}
            onCurrencyChange={handleCurrencyChange}
            onManualChange={val =>
              handleFieldChange({
                trackingType: val && isRouteWatch ? 'flight_watch' : formData.trackingType,
                departureFlexDays: val ? 0 : formData.departureFlexDays,
                departureFlexDirection: val ? 'both' : formData.departureFlexDirection,
                isManual: val,
                pauseTracking: val ? true : formData.pauseTracking,
                monitorRouteAlternatives: val ? false : formData.monitorRouteAlternatives,
                showRouteDetails: val ? true : formData.showRouteDetails,
              })
            }
          />

          {/* 2. Flight Details (Carrier & Flight #) for Flight Watch & Booked */}
          {isFlightMode && (
            <FlightIdentitySection
              itineraryType={itineraryType}
              airline={formData.airline}
              bookingAirline={formData.bookingAirline}
              flightNumber={formData.flightNumber}
              legs={formData.legs}
              departureDate={formData.departureDate}
              departureTime={formData.departureTime}
              arrivalTime={formData.arrivalTime}
              arrivalDayOffset={formData.arrivalDayOffset}
              minDepartureDate={todayStr}
              showRouteDetails={formData.showRouteDetails}
              routeLookupLoading={routeLookupLoading}
              routeAlert={routeAlert}
              detectedRoute={detectedRoute}
              detectedRoutes={detectedRoutes}
              currentOrigin={formData.origin}
              currentDestination={formData.destination}
              isPoints={isPointsFlight}
              currency={formData.currency || defaultSettings?.currency || 'USD'}
              showLegPnr={isBooked}
              onItineraryTypeChange={handleItineraryTypeChange}
              onAirlineChange={val => handleFieldChange({ airline: val })}
              onAirlineDraftChange={setDraftAirline}
              onBookingAirlineChange={val => handleFieldChange({ bookingAirline: val })}
              onBookingAirlineDraftChange={setDraftBookingAirline}
              onFlightNumberChange={val => handleFieldChange({ flightNumber: val })}
              onDepartureDateChange={val => handleFieldChange({ departureDate: val })}
              onDepartureTimeChange={val => handleFieldChange({ departureTime: val })}
              onArrivalTimeChange={val => handleFieldChange({ arrivalTime: val })}
              onArrivalDayOffsetChange={val => handleFieldChange({ arrivalDayOffset: val })}
              onShowRouteDetailsChange={val => handleFieldChange({ showRouteDetails: val })}
              onSelectRouteCandidate={selectRouteCandidate}
              onAdoptRoute={adoptDetectedRoute}
              onFieldBlurLookup={triggerBlurLookup}
              onManualLookup={triggerManualLookup}
              onAddLayoverLeg={handleAddLayoverLeg}
              onUpdateLayoverLeg={handleUpdateLayoverLeg}
              onRemoveLayoverLeg={handleRemoveLayoverLeg}
            />
          )}

          {/* 2b. Return Flight Details for Round-Trip Flight Watch & Booked */}
          {isFlightMode && formData.tripType === 'round_trip' && (
            <ReturnFlightSection
              itineraryType={returnItineraryType}
              origin={formData.origin || detectedRoute?.origin || ''}
              destination={formData.destination || detectedRoute?.destination || ''}
              returnOrigin={formData.returnOrigin}
              returnDestination={formData.returnDestination}
              singleAirportOnly={!formData.monitorRouteAlternatives}
              returnDate={formData.returnDate}
              minReturnDate={formData.departureDate || todayStr}
              returnAirline={formData.returnAirline}
              returnFlightNumber={formData.returnFlightNumber}
              returnLegs={formData.returnLegs}
              returnDepartureTime={formData.returnDepartureTime}
              returnArrivalTime={formData.returnArrivalTime}
              returnArrivalDayOffset={formData.returnArrivalDayOffset}
              showLegPnr={isBooked}
              onItineraryTypeChange={handleReturnItineraryTypeChange}
              onReturnDateChange={(val) => handleFieldChange({ returnDate: val })}
              onReturnAirportsChange={handleFieldChange}
              onReturnAirlineChange={(val) => handleFieldChange({ returnAirline: val })}
              onReturnAirlineDraftChange={setDraftReturnAirline}
              onReturnFlightNumberChange={(val) => handleFieldChange({ returnFlightNumber: val })}
              onReturnDepartureTimeChange={(val) => handleFieldChange({ returnDepartureTime: val })}
              onReturnArrivalTimeChange={(val) => handleFieldChange({ returnArrivalTime: val })}
              onReturnArrivalDayOffsetChange={(val) =>
                handleFieldChange({ returnArrivalDayOffset: val })
              }
              onAddReturnLeg={handleAddReturnLayoverLeg}
              onUpdateReturnLeg={handleUpdateReturnLayoverLeg}
              onRemoveReturnLeg={handleRemoveReturnLayoverLeg}
            />
          )}

          {/* 3. Booking Details (Amount Paid, Extras, Booking Date, PNR) for Booked Flight */}
          {isBooked && (
            <BookingDetailsSection
              purchasePrice={formData.purchasePrice}
              nonFareExtrasAmount={formData.nonFareExtrasAmount}
              purchaseInputScale={formData.purchaseInputScale}
              passengers={formData.passengers}
              bookingDate={formData.bookingDate}
              maxBookingDate={todayStr}
              pnr={formData.pnr}
              operatingPnr={formData.operatingPnr}
              hidePartnerPnr={
                itineraryType === 'layover' ||
                (formData.tripType === 'round_trip' && returnItineraryType === 'layover')
              }
              paymentType={formData.paymentType}
              currency={formData.currency || defaultSettings?.currency || 'USD'}
              fiatCurrency={defaultSettings?.currency || 'USD'}
              taxesAmount={formData.taxesAmount}
              isPurchasePriceLocked={isPurchasePriceLocked}
              onPurchasePriceChange={val => handleFieldChange({ purchasePrice: val })}
              onNonFareExtrasAmountChange={val => handleFieldChange({ nonFareExtrasAmount: val })}
              onPurchaseInputScaleChange={scale => handleFieldChange({ purchaseInputScale: scale })}
              onTaxesAmountChange={val => handleFieldChange({ taxesAmount: val })}
              onBookingDateChange={val => handleFieldChange({ bookingDate: val })}
              onPnrChange={val => handleFieldChange({ pnr: val })}
              onOperatingPnrChange={val => handleFieldChange({ operatingPnr: val })}
            />
          )}

          {/* 4. Route & Airport Parameters (Origin/Destination) */}
          <RouteSection
            trackingType={formData.trackingType}
            tripType={formData.tripType}
            showRouteDetails={formData.showRouteDetails}
            hasConnectingLegs={formData.legs.length >= 2}
            monitorRouteAlternatives={formData.monitorRouteAlternatives && !isAutomatedDisabled}
            origin={formData.origin}
            destination={formData.destination}
            departureDate={formData.departureDate}
            departureFlexDays={formData.departureFlexDays}
            departureFlexDirection={formData.departureFlexDirection}
            returnDate={formData.returnDate}
            returnOrigin={formData.returnOrigin}
            returnDestination={formData.returnDestination}
            minDepartureDate={todayStr}
            includedAirlines={formData.includedAirlines}
            excludedAirlines={formData.excludedAirlines}
            isPoints={isPointsFlight}
            currency={formData.currency || defaultSettings?.currency || 'USD'}
            onOriginChange={val => handleFieldChange({ origin: val })}
            onDestinationChange={val => handleFieldChange({ destination: val })}
            onDepartureDateChange={val => handleFieldChange({ departureDate: val })}
            onDepartureFlexChange={(days, direction) =>
              handleFieldChange({ departureFlexDays: days, departureFlexDirection: direction })
            }
            onReturnDateChange={val => handleFieldChange({ returnDate: val })}
            onReturnAirportsChange={handleFieldChange}
            onIncludedAirlinesChange={val => handleFieldChange({ includedAirlines: val })}
            onExcludedAirlinesChange={val => handleFieldChange({ excludedAirlines: val })}
          />

          {/* 4b. Dual Route Monitoring (Hidden in Route mode or when automated checks are disabled) */}
          {isFlightMode && !isAutomatedDisabled && (
            <DualRouteSection
              origin={formData.origin || detectedRoute?.origin || ''}
              destination={formData.destination || detectedRoute?.destination || ''}
              airline={formData.airline}
              flightNumber={formData.flightNumber}
              includedAirlines={formData.includedAirlines}
              excludedAirlines={formData.excludedAirlines}
              monitorRouteAlternatives={formData.monitorRouteAlternatives}
              physicalOrigin={detectedRoute?.origin || (initialFlight?.airline && initialFlight?.flightNumber ? initialFlight.origin : null)}
              physicalDestination={detectedRoute?.destination || (initialFlight?.airline && initialFlight?.flightNumber ? initialFlight.destination : null)}
              onIncludedAirlinesChange={val => handleFieldChange({ includedAirlines: val })}
              onExcludedAirlinesChange={val => handleFieldChange({ excludedAirlines: val })}
              onToggleRouteAlternatives={handleToggleRouteAlternatives}
              onScopeChange={updates => handleFieldChange(updates)}
            />
          )}

          {/* 5. Cabin Class & Fare Tier Row */}
          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 block">
              Cabin Class & Fare Restrictions
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Fare Restrictions
                </label>
                <SettingsSelect
                  compactDesktop
                  value={formData.fareTier}
                  onChange={e => handleFieldChange({ fareTier: e.target.value as FareTier })}
                >
                  <option value="Standard">Standard (No Basic)</option>
                  <option value="Basic Economy">Basic / Unbundled</option>
                </SettingsSelect>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Cabin Class
                </label>
                <SettingsSelect
                  compactDesktop
                  value={formData.cabinClass}
                  onChange={e => handleFieldChange({ cabinClass: e.target.value as CabinClass })}
                >
                  <option value="economy">Economy</option>
                  <option value="premium_economy">Premium Economy</option>
                  <option value="business">Business</option>
                  <option value="first">First Class</option>
                </SettingsSelect>
              </div>
            </div>
          </div>

          {/* 5b. Travelers & Baggage */}
          <TravelersBaggageSection
            passengers={formData.passengers}
            carryOnBags={formData.carryOnBags}
            checkedBags={formData.checkedBags}
            estimateStandardWithBag={formData.estimateStandardWithBag}
            cabinClass={formData.cabinClass}
            fareTier={formData.fareTier}
            onPassengersChange={val =>
              handleFieldChange({
                passengers: val,
                ...(!isPurchasePriceLocked && !isPointsFlight
                  ? {
                      purchaseInputScale:
                        val > 1 && formData.passengers === 1
                          ? 'group_total'
                          : val === 1
                          ? 'per_person'
                          : formData.purchaseInputScale,
                    }
                  : {}),
              })
            }
            onCarryOnBagsChange={val => handleFieldChange({ carryOnBags: val })}
            onCheckedBagsChange={val => handleFieldChange({ checkedBags: val })}
            onEstimateStandardWithBagChange={checked =>
              handleFieldChange({ estimateStandardWithBag: checked })
            }
          />

          {/* 6. Search Preferences (Stops, Time Windows, Redeye, Layovers, Duration) */}
          {(isRouteWatch || (formData.monitorRouteAlternatives && !isAutomatedDisabled)) && (
            <SearchPreferencesSection
              earliestDeparture={formData.earliestDeparture}
              latestDeparture={formData.latestDeparture}
              noRedeye={formData.noRedeye}
              maxStops={formData.maxStops}
              maxLayoverMinutes={formData.maxLayoverMinutes}
              excludedConnectingAirports={formData.excludedConnectingAirports}
              maxTotalDurationMinutes={formData.maxTotalDurationMinutes}
              onEarliestChange={val => handleFieldChange({ earliestDeparture: val })}
              onLatestChange={val => handleFieldChange({ latestDeparture: val })}
              onNoRedeyeChange={val => handleFieldChange({ noRedeye: val })}
              onMaxStopsChange={val => handleFieldChange({ maxStops: val })}
              onMaxLayoverChange={val => handleFieldChange({ maxLayoverMinutes: val })}
              onExcludedConnectingAirportsChange={val => handleFieldChange({ excludedConnectingAirports: val })}
              onMaxTotalDurationChange={val => handleFieldChange({ maxTotalDurationMinutes: val })}
            />
          )}

          {/* 7. Pricing, Alerts & Thresholds */}
          <PricingAndAlertsSection
            trackingType={formData.trackingType}
            paymentType={formData.paymentType}
            isManual={formData.isManual}
            baselinePrice={formData.baselinePrice}
            minDropDollar={formData.minDropDollar}
            minDropPercent={formData.minDropPercent}
            priceTrackingDirection={formData.priceTrackingDirection}
            minIncreaseDollar={formData.minIncreaseDollar}
            minIncreasePercent={formData.minIncreasePercent}
            pauseTracking={formData.pauseTracking}
            disableNotifications={formData.disableNotifications}
            defaultSettings={defaultSettings}
            currentPrice={previewCurrentPrice}
            currency={formData.currency || defaultSettings?.currency || 'USD'}
            onBaselinePriceChange={val => handleFieldChange({ baselinePrice: val })}
            onDollarChange={val => handleFieldChange({ minDropDollar: val })}
            onPercentChange={val => handleFieldChange({ minDropPercent: val })}
            onDirectionChange={dir => handleFieldChange({ priceTrackingDirection: dir })}
            onIncreaseDollarChange={val => handleFieldChange({ minIncreaseDollar: val })}
            onIncreasePercentChange={val => handleFieldChange({ minIncreasePercent: val })}
            onPauseChange={val => handleFieldChange({ pauseTracking: val })}
            onDisableNotificationsChange={val => handleFieldChange({ disableNotifications: val })}
          />

          {/* 8. Notes */}
          <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Flight Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={e => handleFieldChange({ notes: e.target.value })}
              className="w-full p-2.5 text-sm rounded-md bg-gunmetal-canvas text-slate-200 border border-gunmetal-border focus:border-slate-500 focus:outline-none placeholder-slate-500"
              placeholder="e.g. Vacation with family, includes checked bag allowance..."
            />
          </div>

          {/* 9. Schedule Cadence Overrides (Hidden when automated checks are disabled) */}
          {!isAutomatedDisabled && (
            <div className="bg-gunmetal-canvas/60 border border-gunmetal-border rounded-xl p-4 sm:p-5">
              <CadenceOverridesSection
                overrideFarOut={formData.overrideFarOut}
                overrideStandard={formData.overrideStandard}
                overrideFinalStretch={formData.overrideFinalStretch}
                defaultSettings={defaultSettings}
                onFarOutChange={val => handleFieldChange({ overrideFarOut: val })}
                onStandardChange={val => handleFieldChange({ overrideStandard: val })}
                onFinalStretchChange={val => handleFieldChange({ overrideFinalStretch: val })}
              />
            </div>
          )}

          </form>

        {/* Solid Footer: Placed outside the scrollable body so content can never bleed through */}
        <div className="bg-gunmetal-card border-t border-gunmetal-border px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 z-20 flex-shrink-0">
          <div className="text-xs flex items-center gap-1.5 font-medium">
            {isAutomatedSubmissionBlocked ? (
              <span className="text-amber-300/90">
                Enable Manual Mode, select Points / Miles, or activate a data source to submit.
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleCloseRequest}
              className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold text-slate-300 hover:text-white bg-gunmetal-canvas border border-gunmetal-border hover:bg-gunmetal-border rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            {canRefreshOnSave ? (
              <>
                <button
                  form="flight-modal-form"
                  type="submit"
                  disabled={loading || lookupFailed}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-slate-300 hover:text-white disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <span>{loading ? 'Saving...' : 'Save Only'}</span>
                </button>
                <button
                  type="button"
                  disabled={loading || lookupFailed}
                  onClick={() => void handleSaveAndRefresh()}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-colors inline-flex items-center justify-center gap-2 bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'Saving & Refreshing...' : 'Save & Refresh Results'}</span>
                </button>
              </>
            ) : (
              <button
                form="flight-modal-form"
                type="submit"
                disabled={loading || lookupFailed || isAutomatedSubmissionBlocked}
                title={isAutomatedSubmissionBlocked ? 'Enable Manual Tracking Mode, select Points / Miles, or activate a data source in Settings to add a flight.' : undefined}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg shadow-sm transition-colors inline-flex items-center justify-center gap-2 bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
              >
                {loading
                  ? 'Saving Flight...'
                  : lookupFailed
                  ? 'Lookup Failed (Adjust Inputs)'
                  : initialFlight
                  ? 'Update Flight'
                  : 'Track Flight'}
              </button>
            )}
          </div>
        </div>
      </ModalShell>

      {/* Unsaved Changes In-App Confirmation Prompt */}
      <UnsavedChangesPrompt
        isOpen={showUnsavedPrompt}
        zIndexClass={resolveUnsavedPromptZIndex(zIndexClass)}
        message="You have unsaved changes in this flight form. If you close now, your updates will be lost."
        onConfirm={confirmDiscard}
        onCancel={cancelDiscard}
      />
    </>
  );
}