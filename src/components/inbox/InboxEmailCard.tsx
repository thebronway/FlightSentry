'use client';

import { Mail, Plane, Calendar, Clock, Check, Pencil, Trash2, XCircle, Link2, AlertCircle, Coins, RotateCcw } from 'lucide-react';
import { EmailParserSource, InboxEmailItem, InboxFlightSummary } from '@/types';
import { formatCurrency, isPointsCurrency } from '@/utils/format';
import { getAirlineName } from '@/utils/airline';
import { getAdditionalDistinctLegPnrs, parseFlightLegs } from '@/utils/flightLegs';
import { formatTripRoute, hasDifferentReturnAirports, resolveReturnRoute } from '@/utils/returnAirports';

interface Props {
  item: InboxEmailItem;
  matchedFlight: InboxFlightSummary | null;
  selected: boolean;
  highlighted: boolean;
  embedded?: boolean; // Shown inside a schedule change item: no selection box or actions of its own
  busy: boolean;
  errorMessage?: string | null;
  onToggleSelect: (id: number) => void;
  onApply: (item: InboxEmailItem) => void;
  onEdit: (item: InboxEmailItem) => void;
  onDeny: (item: InboxEmailItem) => void;
}

const PARSER_SOURCE_LABELS: Record<EmailParserSource, string> = {
  schema_org: 'Schema.org JSON-LD',
  schema_org_microdata: 'Schema.org Microdata',
  ics: 'iCalendar (.ics)',
  heuristic: 'Heuristic',
};

const EVENT_BADGES: Record<
  InboxEmailItem['eventType'],
  { label: string; badgeClass: string; applyLabel: string }
> = {
  new_booking: {
    label: 'New Booking',
    badgeClass: 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60',
    applyLabel: 'Add Flight',
  },
  rebook: {
    label: 'Rebook Detected',
    badgeClass: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/70',
    applyLabel: 'Apply Rebook',
  },
  schedule_change: {
    label: 'Schedule Change',
    badgeClass: 'bg-amber-950/60 text-amber-300 border-amber-800/60',
    applyLabel: 'Apply Update',
  },
  cancellation: {
    label: 'Cancellation',
    badgeClass: 'bg-rose-950/60 text-rose-300 border-rose-800/60',
    applyLabel: 'Delete Flight',
  },
};

export default function InboxEmailCard({
  item,
  matchedFlight,
  selected,
  highlighted,
  embedded = false,
  busy,
  errorMessage,
  onToggleSelect,
  onApply,
  onEdit,
  onDeny,
}: Props) {
  const meta = EVENT_BADGES[item.eventType] || EVENT_BADGES.new_booking;
  const carrierCode = (item.airline || '').toUpperCase();
  const carrierName = carrierCode ? getAirlineName(carrierCode) : null;
  const outboundLegs = parseFlightLegs(item.legs);
  const returnLegs = parseFlightLegs(item.returnLegs);
  const isMultiLegOutbound = outboundLegs.length >= 2;
  const isMultiLegReturn = returnLegs.length >= 2;
  const isRoundTrip = item.tripType === 'round_trip' && Boolean(item.returnDate);
  const outboundAirportChain = isMultiLegOutbound
    ? [outboundLegs[0].origin, ...outboundLegs.map((l) => l.destination)].join(' → ')
    : formatTripRoute({ ...item, tripType: isRoundTrip ? 'round_trip' : 'one_way' }, '???');
  const returnRoute = resolveReturnRoute(item);
  const returnAirportChain = isMultiLegReturn
    ? [returnLegs[0].origin, ...returnLegs.map((l) => l.destination)].join(' → ')
    : isMultiLegOutbound && isRoundTrip && hasDifferentReturnAirports(item)
    ? `${returnRoute.origin} → ${returnRoute.destination}`
    : null;
  const distinctLegPnrs = getAdditionalDistinctLegPnrs(
    outboundLegs,
    returnLegs,
    item.pnr,
    item.operatingPnr
  );
  const hasPartnerPnr = Boolean(
    item.operatingPnr && item.operatingPnr.trim().toUpperCase() !== (item.pnr || '').trim().toUpperCase()
  );
  const isCancellation = item.eventType === 'cancellation';
  const isRebook = item.eventType === 'rebook';
  const isPointsItem = item.isPoints === 1 || isPointsCurrency(item.currency);
  const isMissingNewBookingPrice =
    item.eventType === 'new_booking' &&
    (typeof item.price !== 'number' || Number.isNaN(item.price) || item.price <= 0);
  const isConvertingWatched = item.eventType === 'new_booking' && Boolean(matchedFlight);
  const matchedPax = Math.max(1, matchedFlight?.passengers ?? 1);
  const itemExtras =
    !isPointsItem &&
    typeof item.nonFareExtrasAmount === 'number' &&
    item.nonFareExtrasAmount > 0 &&
    typeof item.price === 'number' &&
    item.nonFareExtrasAmount < item.price
      ? item.nonFareExtrasAmount
      : 0;
  const effectiveNetItemPerPerson =
    typeof item.price === 'number' && item.price > 0
      ? isPointsItem
        ? item.price
        : Math.round(((item.price - itemExtras) / matchedPax) * 100) / 100
      : null;
  const priorBookedPrice =
    isRebook && matchedFlight
      ? matchedFlight.purchasePrice ?? matchedFlight.baselinePrice ?? null
      : null;
  const rebookSavings =
    isRebook &&
    priorBookedPrice !== null &&
    priorBookedPrice > 0 &&
    effectiveNetItemPerPerson !== null &&
    effectiveNetItemPerPerson > 0
      ? Math.max(0, priorBookedPrice - effectiveNetItemPerPerson)
      : null;
  const applyButtonLabel = isConvertingWatched
    ? isPointsItem
      ? 'Convert to Booked (Points)'
      : 'Convert to Booked'
    : item.eventType === 'new_booking' && isPointsItem
    ? 'Add Points Flight'
    : meta.applyLabel;

  return (
    <div
      className={`transition-all space-y-3 ${
        embedded
          ? `pt-3 border-t border-gunmetal-border/70 ${highlighted ? 'bg-sky-950/25 ring-1 ring-sky-500/50 rounded-lg p-3' : ''}`
          : `rounded-xl border p-4 ${highlighted
          ? 'bg-sky-950/25 border-sky-500/80 ring-1 ring-sky-500/50'
          : selected
          ? 'bg-gunmetal-canvas/90 border-slate-500'
          : 'bg-gunmetal-canvas/60 border-gunmetal-border'}`
      }`}
    >
      {/* Top Row: Selection Checkbox, Badges & Mailbox Source */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!embedded && (
          <label className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center -ml-2 sm:ml-0 cursor-pointer">
            <input
              type="checkbox"
              checked={selected}
              disabled={busy}
              onChange={() => onToggleSelect(item.id)}
              aria-label={`Select email event ${item.id}`}
              className="w-4 h-4 accent-slate-500 rounded cursor-pointer"
            />
          </label>
          )}

          <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}>
            {meta.label}
          </span>

          {isPointsItem && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-amber-950/50 text-amber-300 border-amber-800/60 text-[11px] font-semibold">
              <Coins className="w-3 h-3 text-amber-400" />
              <span>{item.currency && item.currency !== 'PTS' ? item.currency : 'Points / Miles'}</span>
            </span>
          )}

          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gunmetal-card border border-gunmetal-border text-[11px] font-semibold text-sky-300">
            <Mail className="w-3 h-3 text-sky-400" />
            <span>From email</span>
            <span className="text-gunmetal-muted font-normal">· {item.accountLabel}</span>
          </span>

          <span className="px-2 py-0.5 rounded bg-gunmetal-card border border-gunmetal-border font-mono text-[10px] text-gunmetal-muted uppercase">
            {PARSER_SOURCE_LABELS[item.parserSource] || 'Heuristic'} · {item.confidence}
          </span>
        </div>

        {item.emailDate && (
          <span className="text-[11px] text-gunmetal-muted">
            {new Date(item.emailDate).toLocaleString()}
          </span>
        )}
      </div>

      {/* Main Itinerary Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border">
          <span className="text-[10px] uppercase tracking-wider text-gunmetal-muted block">
            {item.tripType === 'round_trip' && item.returnDate
              ? 'Route (Round-Trip)'
              : isMultiLegOutbound
              ? `Route (${outboundLegs.length - 1} ${outboundLegs.length === 2 ? 'Stop' : 'Stops'})`
              : 'Route'}
          </span>
          <span className="font-mono font-bold text-sm text-slate-100 flex items-center gap-1.5 mt-0.5">
            <Plane className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
            <span className="truncate" title={outboundAirportChain}>
              {outboundAirportChain}
            </span>
          </span>
          {returnAirportChain && (
            <span className="text-[10px] font-mono text-slate-300 block mt-0.5 truncate">
              RET: {returnAirportChain}
            </span>
          )}
        </div>

        <div className="p-2.5 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border">
          <span className="text-[10px] uppercase tracking-wider text-gunmetal-muted block">
            Carrier &amp; Flight
          </span>
          <span className="font-semibold text-slate-100 block mt-0.5 truncate">
            {item.tripType === 'round_trip' && item.returnDate ? 'OUT: ' : ''}
            {isMultiLegOutbound
              ? outboundLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → ')
              : carrierCode
              ? `${carrierCode}${item.flightNumber ? ` ${item.flightNumber}` : ''}${
                  carrierName ? ` (${carrierName})` : ''
                }`
              : 'Not detected'}
          </span>
          {item.tripType === 'round_trip' && (isMultiLegReturn || item.returnAirline) && (
            <span className="font-semibold text-slate-300 block mt-0.5 truncate">
              RET:{' '}
              {isMultiLegReturn
                ? returnLegs.map((l) => `${l.airline} ${l.flightNumber}`).join(' → ')
                : `${item.returnAirline}${item.returnFlightNumber ? ` ${item.returnFlightNumber}` : ''}`}
            </span>
          )}
        </div>

        <div className="p-2.5 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border">
          <span className="text-[10px] uppercase tracking-wider text-gunmetal-muted flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {item.tripType === 'round_trip' && item.returnDate ? 'Schedule' : 'Departure'}
          </span>
          <span className="font-mono text-slate-100 block mt-0.5">
            {item.tripType === 'round_trip' && item.returnDate ? 'OUT: ' : ''}
            {item.departureDate || 'Date missing'}
            {item.departureTime ? ` · ${item.departureTime}` : ''}
          </span>
          {item.tripType === 'round_trip' && item.returnDate && (
            <span className="font-mono text-slate-300 block mt-0.5">
              RET: {item.returnDate}
              {item.returnDepartureTime ? ` · ${item.returnDepartureTime}` : ''}
            </span>
          )}
        </div>

        <div className="p-2.5 rounded-lg bg-gunmetal-card/80 border border-gunmetal-border">
          <span className="text-[10px] uppercase tracking-wider text-gunmetal-muted block">
            {isPointsItem ? 'PNR / Points Redeemed' : 'PNR / Paid Fare'}
          </span>
          <span className="font-mono text-slate-100 block mt-0.5">
            {item.pnr ? `PNR ${item.pnr}` : 'No PNR'}
            {item.price && item.price > 0
              ? ` · ${formatCurrency(
                  itemExtras > 0 && effectiveNetItemPerPerson !== null
                    ? effectiveNetItemPerPerson
                    : item.price,
                  isPointsItem ? (item.currency || 'PTS') : (item.currency || 'USD')
                )}${itemExtras > 0 && matchedPax > 1 ? '/person' : ''}`
              : isMissingNewBookingPrice
              ? ' · Price missing'
              : ''}
            {isPointsItem && item.taxesAmount && item.taxesAmount > 0
              ? ` (+${formatCurrency(item.taxesAmount, item.taxesCurrency || 'USD')})`
              : ''}
          </span>
          {hasPartnerPnr && (
            <span className="text-[10px] font-mono text-sky-300 block mt-0.5 truncate">
              Partner PNR: {item.operatingPnr}
            </span>
          )}
          {distinctLegPnrs.length > 0 && (
            <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5 truncate" title={distinctLegPnrs.join(' · ')}>
              Leg PNRs: {distinctLegPnrs.join(' · ')}
            </span>
          )}
          {itemExtras > 0 && item.price && (
            <span className="text-[10px] font-mono text-gunmetal-muted block mt-0.5">
              Receipt: {formatCurrency(item.price, item.currency || 'USD')} ({formatCurrency(itemExtras, item.currency || 'USD')} extras)
            </span>
          )}
        </div>
      </div>

      {/* Email Metadata & Matched Tracked Flight Callout */}
      <div className="space-y-1.5 text-xs">
        {(item.emailSubject || item.emailFrom) && (
          <div className="text-[11px] text-gunmetal-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {item.emailSubject && (
              <span className="text-slate-300 font-medium truncate max-w-full">
                Subject: &ldquo;{item.emailSubject}&rdquo;
              </span>
            )}
            {item.emailFrom && <span>from {item.emailFrom}</span>}
          </div>
        )}

        {matchedFlight && (
          <div
            className={`p-2 rounded-lg flex items-center gap-2 text-[11px] border ${
              isRebook
                ? 'bg-emerald-950/30 border-emerald-800/50 text-emerald-200'
                : 'bg-sky-950/30 border-sky-800/50 text-sky-200'
            }`}
          >
            {isRebook ? (
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-sky-400 flex-shrink-0" />
            )}
            <span>
              {isRebook
                ? 'Rebooking Tracked Flight: '
                : item.eventType === 'new_booking'
                ? 'Matches Watched '
                : 'Matched Tracked Flight: '}
              <strong className="font-mono">
                {matchedFlight.airline && matchedFlight.flightNumber
                  ? `${matchedFlight.airline} ${matchedFlight.flightNumber}`
                  : 'Route Watch'}{' '}
                ({hasDifferentReturnAirports(matchedFlight) ? formatTripRoute(matchedFlight) : `${matchedFlight.origin || '?'} → ${matchedFlight.destination || '?'}`} on{' '}
                {matchedFlight.departureDate})
              </strong>{' '}
              [{matchedFlight.status}]
              {isRebook && priorBookedPrice !== null && effectiveNetItemPerPerson !== null && effectiveNetItemPerPerson > 0
                ? ` — ${formatCurrency(priorBookedPrice, matchedFlight.currency || item.currency || 'USD')} → ${formatCurrency(effectiveNetItemPerPerson, item.currency || matchedFlight.currency || 'USD')}${
                    rebookSavings && rebookSavings > 0
                      ? ` (+${formatCurrency(rebookSavings, item.currency || matchedFlight.currency || 'USD')} Savings)`
                      : ''
                  }`
                : item.eventType === 'new_booking'
                ? ' — applying will convert in place and keep price history'
                : ''}
            </span>
          </div>
        )}

        {!matchedFlight &&
          (item.eventType === 'schedule_change' || isCancellation || isRebook) && (
            <div className="p-2 rounded-lg bg-amber-950/30 border border-amber-800/50 flex items-center gap-2 text-[11px] text-amber-200">
              <Clock className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span>
                {isCancellation ? (
                  <>
                    No tracked flight matched automatically. Click <strong>Select Flight</strong> to choose which flight to delete, or <strong>Deny</strong> to dismiss.
                  </>
                ) : (
                  <>
                    No tracked flight matched automatically. Click <strong>Edit Before Applying</strong> to select which flight to update.
                  </>
                )}
              </span>
            </div>
          )}

        {isMissingNewBookingPrice && (
          <div className="p-2 rounded-lg bg-amber-950/30 border border-amber-800/50 flex items-center gap-2 text-[11px] text-amber-200">
            <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            <span>
              <strong>Price Required — Edit Before Adding:</strong>{' '}
              {isPointsItem && item.taxesAmount && item.taxesAmount > 0
                ? `Award ticket detected with ${formatCurrency(item.taxesAmount, item.taxesCurrency || 'USD')} taxes/fees pre-filled, but exact points redeemed were not found in this email. Click Price Required — Edit Before Adding below to enter your points cost.`
                : 'No paid fare or points amount was found in this email. Click Price Required — Edit Before Adding below to enter what you paid.'}
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="p-2.5 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-2 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Action Footer: an embedded email uses the schedule change item's actions */}
      {!embedded && (
      <div className="pt-2.5 border-t border-gunmetal-border/70 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => onDeny(item)}
          className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-950/60 hover:bg-rose-900/80 border border-rose-700/80 text-rose-200 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>Deny</span>
        </button>

        {isMissingNewBookingPrice ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(item)}
            className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-md text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/75 border border-amber-700/80 text-amber-200 hover:text-white inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-amber-300" />
            <span>Price Required — Edit Before Adding</span>
          </button>
        ) : (
          <>
            {!isCancellation ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onEdit(item)}
                className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  {item.eventType === 'schedule_change' || isRebook
                    ? 'Edit Before Applying'
                    : 'Edit Before Adding'}
                </span>
              </button>
            ) : !matchedFlight ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onEdit(item)}
                className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-gunmetal-canvas hover:bg-gunmetal-border text-slate-300 hover:text-white border border-gunmetal-border inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-sky-400" />
                <span>Select Flight</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={busy}
              onClick={() => onApply(item)}
              className={`min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 border shadow-sm transition-colors disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${
                isCancellation
                  ? 'bg-rose-950/60 hover:bg-rose-900/80 border-rose-700/80 text-rose-200 hover:text-white'
                  : 'bg-emerald-950/60 hover:bg-emerald-900/75 border-emerald-700/80 text-emerald-200 hover:text-white'
              }`}
            >
              {isCancellation ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : isRebook ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{applyButtonLabel}</span>
            </button>
          </>
        )}
      </div>
      )}
    </div>
  );
}