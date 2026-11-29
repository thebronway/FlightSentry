import { NextRequest, NextResponse } from 'next/server';
import { flightDb } from '@/db/flights';
import { flightSchema } from '@/utils/validation';
import { historyDb } from '@/db/history';
import { settingsDb } from '@/db/settings';
import { executeSearchStrategy } from '@/services/datasource';
import { getDataSourceStatus } from '@/utils/airline';
import { isPointsCurrency } from '@/utils/format';
import { checkAndResetQuota } from '@/services/quota';
import { calculateNextCheck } from '@/utils/queue';
import { Flight, FlightStatus } from '@/types';
import { expireOldFlights } from '@/services/scheduler';
import { getTodayDateString } from '@/utils/date';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { requireApiAuth } from '@/services/auth/apiGuard';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const settings = settingsDb.get();
    expireOldFlights(settings.timezone);
    const flights = flightDb.getAll();
    return NextResponse.json(flights);
  } catch (error) {
    console.error('Error fetching flights:', error);
    return NextResponse.json({ error: 'Failed to fetch flights' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const body = await req.json();
    const parsed = flightSchema.parse(body);
    const normalizedLegs = Array.isArray(parsed.legs) && parsed.legs.length >= 2 ? parsed.legs : null;
    const serializedLegs = serializeFlightLegs(normalizedLegs);
    const effectiveOrigin = normalizedLegs ? normalizedLegs[0].origin : parsed.origin;
    const effectiveDestination = normalizedLegs ? normalizedLegs[normalizedLegs.length - 1].destination : parsed.destination;
    const effectiveAirline = normalizedLegs ? normalizedLegs[0].airline : parsed.airline;
    const effectiveFlightNumber = normalizedLegs ? normalizedLegs[0].flightNumber : parsed.flightNumber;
    const effectiveBookingAirline = normalizedLegs
      ? (parsed.bookingAirline || normalizedLegs[0].bookingAirline || effectiveAirline || null)
      : (parsed.bookingAirline || effectiveAirline || null);
    
    let baselinePrice = parsed.baselinePrice;

    // If purchase price is provided for a booked flight, use it as baseline if no baseline entered
    if ((!baselinePrice || baselinePrice <= 0) && parsed.purchasePrice && parsed.purchasePrice > 0) {
      baselinePrice = parsed.purchasePrice;
    }

    let settings = settingsDb.get();
    const todayStr = getTodayDateString(settings.timezone);
    if (parsed.departureDate < todayStr) {
      return NextResponse.json({ error: 'Departure date cannot be in the past.' }, { status: 400 });
    }

    const isBooked = Boolean((parsed.purchasePrice && parsed.purchasePrice > 0) || parsed.pnr);
    const initialStatus: FlightStatus = body.status === 'Paused'
      ? 'Paused'
      : body.status === 'Booked'
      ? 'Booked'
      : body.status === 'Watching'
      ? 'Watching'
      : isBooked
      ? 'Booked'
      : 'Watching';

    let initialAirline = effectiveAirline || null;
    let initialFlightNumber = effectiveFlightNumber || null;
    let initialDepartureTime: string | null = parsed.departureTime || null;
    let initialArrivalTime: string | null = parsed.arrivalTime || null;
    let initialArrivalDayOffset: number | null = parsed.arrivalDayOffset ?? null;
    let initialMetadata: string | null = null;
    let initialSourceUsed: string | null = null;
    let liveSearchResultPrice: number | null = null;

    // Check if flight is tracking award points currency
    let pointsList: string[] = [];
    if (settings.pointsCurrencies) {
      try {
        const p = typeof settings.pointsCurrencies === 'string'
          ? JSON.parse(settings.pointsCurrencies)
          : settings.pointsCurrencies;
        if (Array.isArray(p)) pointsList = p;
      } catch {}
    }
    const isPointsFlight = Boolean(
      parsed.currency && (isPointsCurrency(parsed.currency) || pointsList.includes(parsed.currency))
    );

    // For points flights or manual tracking mode, require a specific flight (Watching or Booked) and bypass automated searches
    if (isPointsFlight || parsed.isManual === 1) {
      if (parsed.searchMode === 'Route' || !effectiveAirline || !effectiveFlightNumber) {
        return NextResponse.json(
          { error: 'Manual and Points tracking require a specific flight (Carrier and Flight Number). Add additional route flights in Price History.' },
          { status: 400 }
        );
      }

      const initialAmount = isBooked ? (parsed.purchasePrice || 0) : (baselinePrice || 0);
      const manualNextCheckAt = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
      const normalizedTaxesAmount =
        isPointsFlight && isBooked && parsed.taxesAmount && parsed.taxesAmount > 0
          ? parsed.taxesAmount
          : null;
      const normalizedTaxesCurrency = normalizedTaxesAmount
        ? (parsed.taxesCurrency || settings.currency || 'USD').trim().toUpperCase()
        : null;

      const newFlightId = flightDb.create({
        ...parsed,
        origin: effectiveOrigin,
        destination: effectiveDestination,
        airline: effectiveAirline,
        bookingAirline: effectiveBookingAirline,
        flightNumber: effectiveFlightNumber,
        legs: serializedLegs,
        cabinClass: parsed.cabinClass,
        fareTier: parsed.fareTier,
        baselinePrice: initialAmount,
        purchasePrice: parsed.purchasePrice ?? null,
        minDropDollar: parsed.minDropDollar ?? null,
        minDropPercent: parsed.minDropPercent ?? null,
        maxStops: parsed.maxStops ?? null,
        currentPrice: initialAmount,
        currency: parsed.currency,
        taxesAmount: normalizedTaxesAmount,
        taxesCurrency: normalizedTaxesCurrency,
        status: 'Paused',
        isManual: (isPointsFlight || parsed.isManual === 1) ? 1 : 0,
        monitorRouteAlternatives: 0,
        nextCheckAt: manualNextCheckAt,
      });

      if (isBooked && parsed.purchasePrice && parsed.purchasePrice > 0) {
        historyDb.insert(newFlightId, parsed.purchasePrice, 'Booked', {
          airline: parsed.airline || null,
          flightNumber: parsed.flightNumber || null,
          metadata: JSON.stringify({
            milestone: isPointsFlight ? 'Purchased Flight (Points)' : 'Purchased Flight (Manual)',
            pnr: parsed.pnr || null,
            taxesAmount: normalizedTaxesAmount,
            taxesCurrency: normalizedTaxesCurrency,
          }),
          sourceUsed: 'Price Paid',
        });
      } else {
        historyDb.insert(newFlightId, initialAmount, 'Success', {
          airline: parsed.airline || null,
          flightNumber: parsed.flightNumber || null,
          metadata: JSON.stringify({ milestone: isPointsFlight ? 'Initial Baseline (Points)' : 'Initial Baseline (Manual)' }),
          sourceUsed: 'manual',
        });
      }

      const newFlight = flightDb.getById(newFlightId);
      return NextResponse.json(newFlight, { status: 201 });
    }

    // Trigger a live search on add for all flights to discover current market fare
    settings = checkAndResetQuota(settings);
    const dsStatus = getDataSourceStatus(settings);
    if (!dsStatus.available) {
      return NextResponse.json(
        { error: dsStatus.reason || 'No active data sources available. Enable Manual Mode or configure an active data source in Settings.' },
        { status: 400 }
      );
    }

    const probeFlight = {
      id: 0,
      searchMode: parsed.searchMode,
      origin: effectiveOrigin,
      destination: effectiveDestination,
      departureDate: parsed.departureDate,
      airline: effectiveAirline || '',
      flightNumber: effectiveFlightNumber || null,
      legs: serializedLegs,
      includedAirlines: parsed.includedAirlines || null,
      excludedAirlines: parsed.excludedAirlines || null,
      fareTier: parsed.fareTier,
      cabinClass: parsed.cabinClass,
      baselinePrice: 0,
      purchasePrice: parsed.purchasePrice ?? null,
      targetPrice: parsed.targetPrice ?? null,
      currentPrice: 0,
      minDropDollar: parsed.minDropDollar ?? null,
      minDropPercent: parsed.minDropPercent ?? null,
      status: initialStatus,
      earliestDeparture: parsed.earliestDeparture || null,
      latestDeparture: parsed.latestDeparture || null,
      noRedeye: parsed.noRedeye ?? 0,
      priceTrackingDirection: parsed.priceTrackingDirection || 'drop',
      minIncreaseDollar: parsed.minIncreaseDollar ?? null,
      minIncreasePercent: parsed.minIncreasePercent ?? null,
      maxStops: parsed.maxStops ?? null,
      monitorRouteAlternatives: parsed.monitorRouteAlternatives ?? 0,
      bookingDate: parsed.bookingDate ?? null,
      isManual: parsed.isManual ?? 0,
      maxLayoverMinutes: parsed.maxLayoverMinutes ?? null,
      excludedConnectingAirports: parsed.excludedConnectingAirports ?? null,
      maxTotalDurationMinutes: parsed.maxTotalDurationMinutes ?? null,
      includedAlliances: parsed.includedAlliances ?? null,
      excludedAlliances: parsed.excludedAlliances ?? null,
      nextCheckAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      disableNotifications: parsed.disableNotifications ?? 0,
    };

    const searchResult = await executeSearchStrategy(probeFlight as Flight, settings);

    if (searchResult.status === 'Success' && searchResult.price !== null) {
      liveSearchResultPrice = searchResult.price;
      if (!baselinePrice || baselinePrice <= 0) {
        baselinePrice = isBooked ? parsed.purchasePrice! : searchResult.price;
      }
      initialAirline = searchResult.leadingAirline || initialAirline;
      initialFlightNumber = searchResult.leadingFlightNumber || initialFlightNumber;
      initialDepartureTime = searchResult.matchedDepartureTime || initialDepartureTime;
      initialArrivalTime = searchResult.matchedArrivalTime || initialArrivalTime;
      initialArrivalDayOffset = searchResult.matchedArrivalDayOffset ?? initialArrivalDayOffset;
      initialMetadata = searchResult.itineraries ? JSON.stringify(searchResult.itineraries) : null;
      initialSourceUsed = searchResult.sourceUsed || null;

      if (searchResult.sourceUsed) {
        settingsDb.incrementApiUsage(searchResult.sourceUsed);
      }
    } else if (!isBooked) {
      // For unbooked flights, require a successful fare lookup to establish baseline
      const errorMsg = searchResult.status === 'SoldOut'
        ? 'No flights found for this route and date across active data sources. Please verify airport codes or try another date.'
        : searchResult.status === 'RateLimited'
        ? 'Active data sources are currently rate-limited. Please wait a few moments or configure an alternative provider in Settings.'
        : `Live fare lookup failed across all active data sources (${searchResult.status}). Please verify the route, carrier, and date, or check provider credentials in Settings.`;

      return NextResponse.json({ error: errorMsg }, { status: 400 });
    } else {
      // For booked flights, fallback to purchasePrice if initial search fails or rate limits
      if (!baselinePrice || baselinePrice <= 0) {
        baselinePrice = parsed.purchasePrice!;
      }
    }

    const currentPrice = liveSearchResultPrice ?? baselinePrice;
    const isRouteMode = parsed.searchMode === 'Route';
    const finalAirline = isRouteMode ? (effectiveAirline || '') : (effectiveAirline || initialAirline || '');
    const finalBookingAirline = effectiveBookingAirline || finalAirline || null;
    const finalFlightNumber = isRouteMode ? null : (effectiveFlightNumber || initialFlightNumber);

    settings = settingsDb.get();
    const nextCheckAt = calculateNextCheck({
      ...parsed,
      origin: effectiveOrigin,
      destination: effectiveDestination,
      id: 0,
      baselinePrice,
      purchasePrice: parsed.purchasePrice ?? null,
      targetPrice: parsed.targetPrice ?? null,
      currentPrice,
      airline: finalAirline,
      flightNumber: finalFlightNumber,
      legs: serializedLegs,
      status: initialStatus,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nextCheckAt: new Date().toISOString(),
      disableNotifications: parsed.disableNotifications ?? 0
    } as Flight, settings);

    const newFlightId = flightDb.create({ 
      ...parsed, 
      origin: effectiveOrigin,
      destination: effectiveDestination,
      departureTime: initialDepartureTime,
      arrivalTime: initialArrivalTime,
      arrivalDayOffset: initialArrivalDayOffset,
      airline: finalAirline,
      bookingAirline: finalBookingAirline,
      flightNumber: finalFlightNumber,
      legs: serializedLegs,
      cabinClass: parsed.cabinClass,
      fareTier: parsed.fareTier,
      baselinePrice,
      purchasePrice: parsed.purchasePrice ?? null,
      minDropDollar: parsed.minDropDollar ?? null,
      minDropPercent: parsed.minDropPercent ?? null,
      maxStops: parsed.maxStops ?? null,
      taxesAmount: null,
      taxesCurrency: null,
      monitorRouteAlternatives: parsed.monitorRouteAlternatives ?? 0,
      maxLayoverMinutes: parsed.maxLayoverMinutes ?? null,
      excludedConnectingAirports: parsed.excludedConnectingAirports ?? null,
      maxTotalDurationMinutes: parsed.maxTotalDurationMinutes ?? null,
      includedAlliances: parsed.includedAlliances ?? null,
      excludedAlliances: parsed.excludedAlliances ?? null,
      currentPrice,
      status: initialStatus, 
      nextCheckAt 
    });

    // 1. For booked flights, log the purchase milestone with 'Price Paid' source
    if (isBooked && parsed.purchasePrice && parsed.purchasePrice > 0) {
      historyDb.insert(newFlightId, parsed.purchasePrice, 'Booked', {
        airline: parsed.airline || initialAirline,
        flightNumber: parsed.flightNumber || initialFlightNumber,
        metadata: JSON.stringify({ milestone: 'Purchased Flight', pnr: parsed.pnr || null }),
        sourceUsed: 'Price Paid',
      });
    }

    // 2. Log the live fare check result if search succeeded
    if (liveSearchResultPrice !== null) {
      historyDb.insert(newFlightId, liveSearchResultPrice, 'Success', {
        airline: initialAirline,
        flightNumber: initialFlightNumber,
        metadata: initialMetadata,
        sourceUsed: initialSourceUsed,
      });
    } else if (!isBooked) {
      historyDb.insert(newFlightId, baselinePrice, 'Success', {
        airline: initialAirline,
        flightNumber: initialFlightNumber,
        metadata: initialMetadata,
        sourceUsed: initialSourceUsed,
      });
    }

    const newFlight = flightDb.getById(newFlightId);
    return NextResponse.json(newFlight, { status: 201 });
  } catch (error: any) {
    console.error('Error creating flight:', error);
    return NextResponse.json({ error: error.errors || error.message || 'Invalid input' }, { status: 400 });
  }
}