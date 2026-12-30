'use client';

import { X, Pencil, Check, Trash2, AlertCircle, Compass } from 'lucide-react';
import { CabinClass, InboxEmailEventType, InboxEmailItem, InboxFlightSummary, FareTier } from '@/types';
import { isValidAirlineCode } from '@/utils/airline';
import ModalShell from '@/components/common/ModalShell';
import UnsavedChangesPrompt from '@/components/common/UnsavedChangesPrompt';
import ReturnAirportFields from '../common/ReturnAirportFields';
import SettingsSelect from '../settings/shared/SettingsSelect';
import ItineraryStructureToggle from '../flightModal/ItineraryStructureToggle';
import ConnectingLegsSection from '../flightModal/ConnectingLegsSection';
import InboxPaymentSection from './InboxPaymentSection';
import { useInboxEmailEditState } from './useInboxEmailEditState';

interface Props {
  isOpen: boolean;
  item: InboxEmailItem | null;
  flights: InboxFlightSummary[];
  pointsCurrencies: string[];
  defaultFiatCurrency: string;
  defaultPassengers: number;
  onClose: () => void;
  onApplied: (emailId: number) => void;
}

export default function InboxEmailEditModal({
  isOpen,
  item,
  flights,
  pointsCurrencies,
  defaultFiatCurrency,
  defaultPassengers,
  onClose,
  onApplied,
}: Props) {
  const {
    eventType,
    setEventType,
    matchedFlightId,
    setMatchedFlightId,
    origin,
    setOrigin,
    destination,
    setDestination,
    airline,
    setAirline,
    flightNumber,
    setFlightNumber,
    tripType,
    setTripType,
    departureDate,
    setDepartureDate,
    departureTime,
    setDepartureTime,
    arrivalTime,
    setArrivalTime,
    returnDate,
    setReturnDate,
    returnDepartureTime,
    setReturnDepartureTime,
    returnArrivalTime,
    setReturnArrivalTime,
    legs,
    itineraryType,
    handleItineraryTypeChange,
    handleAddLeg,
    handleUpdateLeg,
    handleRemoveLeg,
    returnAirline,
    setReturnAirline,
    returnFlightNumber,
    setReturnFlightNumber,
    returnLegs,
    returnOrigin,
    setReturnOrigin,
    returnDestination,
    setReturnDestination,
    returnItineraryType,
    handleReturnItineraryTypeChange,
    handleAddReturnLeg,
    handleUpdateReturnLeg,
    handleRemoveReturnLeg,
    pnr,
    setPnr,
    operatingPnr,
    setOperatingPnr,
    isPoints,
    price,
    setPrice,
    nonFareExtrasAmount,
    setNonFareExtrasAmount,
    currency,
    setCurrency,
    taxesAmount,
    setTaxesAmount,
    passengers,
    setPassengers,
    cabinClass,
    setCabinClass,
    fareTier,
    setFareTier,
    detectingRoute,
    submitting,
    error,
    handlePaymentModeSwitch,
    handleAutoDetectRoute,
    showUnsavedPrompt,
    handleCloseRequest,
    confirmDiscard,
    cancelDiscard,
    handleSubmit,
  } = useInboxEmailEditState({
    isOpen,
    item,
    pointsCurrencies,
    defaultFiatCurrency,
    defaultPassengers,
    onClose,
    onApplied,
  });

  if (!isOpen || !item) return null;

  return (
    <>
    <ModalShell
      isOpen={isOpen}
      onClose={handleCloseRequest}
      tier="tier2"
      zIndexClass="z-[60]"
      disableEscape={submitting || showUnsavedPrompt}
    >
          <div className="px-4 sm:px-6 py-4 border-b border-gunmetal-border flex items-center justify-between bg-gunmetal-card">
            <div className="flex items-center gap-2">
              <Pencil className="w-4 h-4 text-sky-400" />
              <h3 className="text-base sm:text-lg font-bold text-slate-100">
                {eventType === 'cancellation'
                  ? 'Select Tracked Flight to Delete'
                  : 'Review & Edit Email Event Before Applying'}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleCloseRequest}
              aria-label="Close edit modal"
              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form id="inbox-email-edit-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 sm:p-6 space-y-4 min-h-0">
            {error && (
              <div className="p-3 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-2 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Event Action Type
                </label>
                <SettingsSelect
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as InboxEmailEventType)}
                >
                  <option value="new_booking" className="bg-gunmetal-card text-slate-200">
                    New Booking (Add / Convert to Booked)
                  </option>
                  <option value="rebook" className="bg-gunmetal-card text-slate-200">
                    Rebook (Update Fare &amp; Log Savings)
                  </option>
                  <option value="schedule_change" className="bg-gunmetal-card text-slate-200">
                    Schedule Change (Update Tracked Flight)
                  </option>
                  <option value="cancellation" className="bg-gunmetal-card text-slate-200">
                    Cancellation (Delete Tracked Flight)
                  </option>
                </SettingsSelect>
              </div>

              {eventType === 'new_booking' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Booking Destination
                  </label>
                  <SettingsSelect
                    value={matchedFlightId}
                    onChange={(e) => setMatchedFlightId(e.target.value)}
                  >
                    <option value="" className="bg-gunmetal-card text-slate-200">
                      Create as New Booked Flight
                    </option>
                    {flights
                      .filter((f) => f.status !== 'Booked' && !f.pnr)
                      .map((f) => (
                        <option key={f.id} value={f.id} className="bg-gunmetal-card text-slate-200">
                          Convert Watched: {f.airline && f.flightNumber ? `${f.airline} ${f.flightNumber}` : 'Route'} · {f.origin || '?'}→{f.destination || '?'} ({f.departureDate})
                        </option>
                      ))}
                  </SettingsSelect>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Target Tracked Flight *
                  </label>
                  <SettingsSelect
                    value={matchedFlightId}
                    onChange={(e) => setMatchedFlightId(e.target.value)}
                  >
                    <option value="" className="bg-gunmetal-card text-slate-200">
                      -- Select Tracked Flight --
                    </option>
                    {flights.map((f) => (
                      <option key={f.id} value={f.id} className="bg-gunmetal-card text-slate-200">
                        {f.airline} {f.flightNumber || ''} · {f.origin || '?'}→{f.destination || '?'} ({f.departureDate})
                        {f.pnr ? ` [${f.pnr}]` : ''}
                      </option>
                    ))}
                  </SettingsSelect>
                </div>
              )}
            </div>

            {eventType !== 'cancellation' ? (
              <>
            <ItineraryStructureToggle
              value={itineraryType}
              onChange={handleItineraryTypeChange}
              ariaLabel="Outbound itinerary structure"
            />

            {itineraryType === 'layover' ? (
              <ConnectingLegsSection
                legs={legs}
                departureDate={departureDate}
                showLegPnr
                onUpdateLeg={handleUpdateLeg}
                onAddLeg={handleAddLeg}
                onRemoveLeg={handleRemoveLeg}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Origin (IATA) *
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value.toUpperCase())}
                    placeholder="JFK"
                    className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Destination (IATA) *
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={destination}
                    onChange={(e) => setDestination(e.target.value.toUpperCase())}
                    placeholder="LAX"
                    className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Carrier (IATA)
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={airline}
                    onChange={(e) => setAirline(e.target.value.toUpperCase())}
                    placeholder="DL"
                    className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Flight #
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value.replace(/\D+/g, ''))}
                    placeholder="1428"
                    className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                  />
                </div>
              </div>
            )}

            {itineraryType === 'nonstop' && isValidAirlineCode(airline) && flightNumber.trim().length > 0 && (!origin || !destination) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={detectingRoute}
                  onClick={() => void handleAutoDetectRoute()}
                  className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-sky-300 hover:text-white border border-gunmetal-border inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
                >
                  <Compass className={`w-3.5 h-3.5 ${detectingRoute ? 'animate-spin' : ''}`} />
                  <span>{detectingRoute ? 'Detecting Route...' : `Auto-Detect Route for ${airline} ${flightNumber}`}</span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">Trip Type</span>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-gunmetal-canvas border border-gunmetal-border">
                <button
                  type="button"
                  onClick={() => setTripType('one_way')}
                  className={`min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tripType === 'one_way'
                      ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                      : 'border border-transparent text-gunmetal-muted hover:text-slate-100'
                  }`}
                >
                  One-Way
                </button>
                <button
                  type="button"
                  onClick={() => setTripType('round_trip')}
                  className={`min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    tripType === 'round_trip'
                      ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                      : 'border border-transparent text-gunmetal-muted hover:text-slate-100'
                  }`}
                >
                  Round-Trip
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Departure Date *
                </label>
                <input
                  type="date"
                  value={departureDate}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Departure Time
                </label>
                <input
                  type="time"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Arrival Time
                </label>
                <input
                  type="time"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            {tripType === 'round_trip' && (
              <div className="p-3.5 rounded-xl bg-gunmetal-canvas/70 border border-gunmetal-border space-y-3">
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Return Leg Details
                </span>
                <ItineraryStructureToggle
                  value={returnItineraryType}
                  onChange={handleReturnItineraryTypeChange}
                  ariaLabel="Return itinerary structure"
                />
                {returnItineraryType === 'layover' ? (
                  <div className="space-y-3">
                    <div className="max-w-xs">
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Date *
                      </label>
                      <input
                        type="date"
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                      />
                    </div>
                    <ConnectingLegsSection
                      legs={returnLegs}
                      departureDate={returnDate}
                      showLegPnr
                      onUpdateLeg={handleUpdateReturnLeg}
                      onAddLeg={handleAddReturnLeg}
                      onRemoveLeg={handleRemoveReturnLeg}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Date *
                      </label>
                      <input
                        type="date"
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Carrier
                      </label>
                      <input
                        type="text"
                        maxLength={2}
                        value={returnAirline}
                        onChange={(e) => setReturnAirline(e.target.value.toUpperCase())}
                        placeholder={airline || 'DL'}
                        className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Return Flight #
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        value={returnFlightNumber}
                        onChange={(e) => setReturnFlightNumber(e.target.value.replace(/\D+/g, ''))}
                        placeholder="1429"
                        className="w-full min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                      />
                    </div>
                  </div>
                )}
                {returnItineraryType === 'nonstop' && (
                  <ReturnAirportFields
                    idPrefix="inbox"
                    origin={origin}
                    destination={destination}
                    returnOrigin={returnOrigin}
                    returnDestination={returnDestination}
                    singleAirportOnly
                    onChange={(updates) => {
                      if (updates.returnOrigin !== undefined) setReturnOrigin(updates.returnOrigin);
                      if (updates.returnDestination !== undefined) setReturnDestination(updates.returnDestination);
                    }}
                  />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Return Departure Time
                    </label>
                    <input
                      type="time"
                      value={returnDepartureTime}
                      onChange={(e) => setReturnDepartureTime(e.target.value)}
                      className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Return Arrival Time
                    </label>
                    <input
                      type="time"
                      value={returnArrivalTime}
                      onChange={(e) => setReturnArrivalTime(e.target.value)}
                      className="block w-full min-w-0 max-w-full appearance-none min-h-[44px] sm:min-h-[38px] border border-gunmetal-border px-3 py-2 rounded-md bg-gunmetal-canvas text-slate-200 font-mono text-sm focus:outline-none focus:border-slate-500"
                    />
                  </div>
                </div>
              </div>
            )}

            <InboxPaymentSection
              isPoints={isPoints}
              pnr={pnr}
              operatingPnr={operatingPnr}
              hidePartnerPnr={
                itineraryType === 'layover' ||
                (tripType === 'round_trip' && returnItineraryType === 'layover')
              }
              price={price}
              nonFareExtrasAmount={nonFareExtrasAmount}
              passengers={
                matchedFlightId
                  ? flights.find((f) => String(f.id) === matchedFlightId)?.passengers ?? 1
                  : eventType === 'new_booking'
                  ? passengers
                  : 1
              }
              onPassengersChange={
                eventType === 'new_booking' && !matchedFlightId ? setPassengers : undefined
              }
              currency={currency}
              taxesAmount={taxesAmount}
              pointsCurrencies={pointsCurrencies}
              defaultFiatCurrency={defaultFiatCurrency}
              onPaymentModeSwitch={handlePaymentModeSwitch}
              onPnrChange={setPnr}
              onOperatingPnrChange={setOperatingPnr}
              onPriceChange={setPrice}
              onNonFareExtrasAmountChange={setNonFareExtrasAmount}
              onCurrencyChange={setCurrency}
              onTaxesAmountChange={setTaxesAmount}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Cabin Class
                </label>
                <SettingsSelect
                  value={cabinClass}
                  onChange={(e) => setCabinClass(e.target.value as CabinClass)}
                >
                  <option value="economy" className="bg-gunmetal-card text-slate-200">
                    Economy
                  </option>
                  <option value="premium_economy" className="bg-gunmetal-card text-slate-200">
                    Premium Economy
                  </option>
                  <option value="business" className="bg-gunmetal-card text-slate-200">
                    Business
                  </option>
                  <option value="first" className="bg-gunmetal-card text-slate-200">
                    First Class
                  </option>
                </SettingsSelect>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Fare Tier
                </label>
                <SettingsSelect
                  value={fareTier}
                  onChange={(e) => setFareTier(e.target.value as FareTier)}
                >
                  <option value="Standard" className="bg-gunmetal-card text-slate-200">
                    Standard
                  </option>
                  <option value="Basic Economy" className="bg-gunmetal-card text-slate-200">
                    Basic Economy
                  </option>
                </SettingsSelect>
              </div>
            </div>
              </>
            ) : (
              <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/60 text-xs text-rose-200">
                Confirming this cancellation will permanently delete the selected tracked flight and its price history.
              </div>
            )}

            </form>

          <div className="px-4 sm:px-6 py-3.5 border-t border-gunmetal-border bg-gunmetal-card flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={handleCloseRequest}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              form="inbox-email-edit-form"
              type="submit"
              disabled={submitting}
              className={`min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 border shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
                eventType === 'cancellation'
                  ? 'bg-rose-950/60 hover:bg-rose-900/80 border-rose-700/80 text-rose-200 hover:text-white'
                  : 'bg-emerald-950/60 hover:bg-emerald-900/75 border-emerald-700/80 text-emerald-200 hover:text-white'
              }`}
            >
              {eventType === 'cancellation' ? (
                <Trash2 className="w-4 h-4" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? eventType === 'cancellation'
                    ? 'Deleting...'
                    : 'Applying...'
                  : eventType === 'cancellation'
                  ? 'Delete Flight'
                  : 'Save & Apply'}
              </span>
            </button>
          </div>
        </ModalShell>

      <UnsavedChangesPrompt
        isOpen={showUnsavedPrompt}
        zIndexClass="z-[65]"
        message="You have unsaved edits to this email. If you close now, your changes will be lost."
        onConfirm={confirmDiscard}
        onCancel={cancelDiscard}
      />
    </>
  );
}