import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { flightDb } from '@/db/flights';
import { settingsDb } from '@/db/settings';
import { executeSearchStrategy } from '@/services/datasource';
import { evaluatePrice } from '@/services/evaluator';
import { checkAndResetQuota, canMakeApiCall } from '@/services/quota';
import { historyDb } from '@/db/history';
import { calculateNextCheck } from '@/utils/queue';
import { isPointsCurrency } from '@/utils/format';
import { requireApiAuth } from '@/services/auth/apiGuard';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const flight = flightDb.getById(id);
    
    if (!flight) return NextResponse.json({ error: 'Flight not found' }, { status: 404 });

    if (flight.isManual === 1 || isPointsCurrency(flight.currency)) {
      return NextResponse.json(
        { error: 'Automated price checks are disabled for Manual and Points flights. Use Log Manual Price Check instead.' },
        { status: 400 }
      );
    }

    let settings = settingsDb.get();

    if (flight.status === 'Past' || new Date(flight.departureDate) < new Date(new Date().toDateString())) {
      return NextResponse.json({ error: 'Manual checks are disabled for past flights.' }, { status: 400 });
    }
    settings = checkAndResetQuota(settings);

    if (!canMakeApiCall(settings)) {
      return NextResponse.json({ error: 'Monthly API quota exceeded or Global Pause is active.' }, { status: 429 });
    }

    if (settings.circuitBreakerUntil && new Date(settings.circuitBreakerUntil) > new Date()) {
      return NextResponse.json({ error: `Circuit breaker active until ${settings.circuitBreakerUntil}` }, { status: 429 });
    }

    const leaseOwner = `web:${process.pid}:${crypto.randomUUID()}`;
    if (!flightDb.acquireCheckLease(flight.id, leaseOwner)) {
      return NextResponse.json(
        { error: 'A price check for this flight is already in progress.' },
        { status: 409 }
      );
    }

    try {
    const result = await executeSearchStrategy(flight, settings);

    if (result.status === 'RateLimited' && result.sourceUsed !== 'openfarescraper') {
      const pauseHours = Math.random() * (8 - 4) + 4;
      const pauseUntil = new Date(Date.now() + pauseHours * 3600000).toISOString();
      settingsDb.update({ circuitBreakerUntil: pauseUntil });
      return NextResponse.json({ error: 'Rate limit hit. Circuit breaker triggered.' }, { status: 429 });
    }

    const shouldIncrementUsage =
      result.status !== 'Error' &&
      result.status !== 'Paused' &&
      !(result.sourceUsed === 'openfarescraper' && result.status === 'RateLimited') &&
      Boolean(result.sourceUsed);

    if (shouldIncrementUsage && result.sourceUsed) {
      settingsDb.incrementApiUsage(result.sourceUsed);
    }

    if (result.status === 'Success' && result.price !== null) {
      if (result.matchedDepartureTime || result.matchedArrivalTime) {
        flightDb.updateScheduleTimes(
          flight.id,
          result.matchedDepartureTime,
          result.matchedArrivalTime,
          result.matchedArrivalDayOffset
        );
      }
      await evaluatePrice(flight, result.price, settings, {
        airline: result.leadingAirline,
        flightNumber: result.leadingFlightNumber,
        metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
        sourceUsed: result.sourceUsed,
        itineraries: result.itineraries,
      });
    } else { 
      historyDb.insert(flight.id, flight.currentPrice, result.status, {
        airline: result.leadingAirline || flight.airline,
        flightNumber: result.leadingFlightNumber || flight.flightNumber,
        metadata: result.itineraries ? JSON.stringify(result.itineraries) : null,
        sourceUsed: result.sourceUsed,
      });
    }

    // Reschedule next automatic check timestamp to prevent immediate re-polling
    const nextCheckAt = calculateNextCheck(flight, settings);
    flightDb.updateNextCheckAt(flight.id, nextCheckAt);

    if (result.status === 'Success') {
      return NextResponse.json({ success: true, price: result.price, nextCheckAt });
    }

    return NextResponse.json({ success: false, status: result.status });
    } finally {
      flightDb.releaseCheckLease(flight.id, leaseOwner);
    }
  } catch (error) {
    
    console.error('Error in manual check:', error);
    return NextResponse.json({ error: 'Check failed' }, { status: 500 });
  }
}