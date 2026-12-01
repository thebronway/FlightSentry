import { NextRequest, NextResponse } from 'next/server';
import { flightDb } from '@/db/flights';
import { historyDb } from '@/db/history';
import { flightStatusSchema } from '@/utils/validation';
import { flightSchema } from '@/utils/validation';
import { settingsDb } from '@/db/settings';
import { FlightStatus } from '@/types';
import { isPointsCurrency } from '@/utils/format';
import { serializeFlightLegs } from '@/utils/flightLegs';
import { getTodayDateString } from '@/utils/date';
import { requireApiAuth } from '@/services/auth/apiGuard';

export const dynamic = 'force-dynamic';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const existing = flightDb.getById(id);
    if (!existing) return NextResponse.json({ error: 'Flight not found' }, { status: 404 });

    const body = await req.json();
    const parsed = flightSchema.parse(body);
    const normalizedLegs = Array.isArray(parsed.legs) && parsed.legs.length >= 2 ? parsed.legs : null;
    const serializedLegs = serializeFlightLegs(normalizedLegs);

    const settings = settingsDb.get();
    const todayStr = getTodayDateString(settings.timezone);
    if (parsed.departureDate < todayStr) {
      return NextResponse.json({ error: 'Departure date cannot be in the past.' }, { status: 400 });
    }

    const newPurchasePrice = parsed.purchasePrice !== undefined ? parsed.purchasePrice : existing.purchasePrice;
    const isBooked = (newPurchasePrice !== null && newPurchasePrice !== undefined && newPurchasePrice > 0) || Boolean(parsed.pnr || existing.pnr);
    let pointsList: string[] = [];
    if (settings.pointsCurrencies) {
      try {
        const p = typeof settings.pointsCurrencies === 'string'
          ? JSON.parse(settings.pointsCurrencies)
          : settings.pointsCurrencies;
        if (Array.isArray(p)) pointsList = p;
      } catch {}
    }

    const effectiveCurrency = parsed.currency !== undefined ? parsed.currency : existing.currency;
    const isPointsFlight = Boolean(
      effectiveCurrency && (isPointsCurrency(effectiveCurrency) || pointsList.includes(effectiveCurrency))
    );
    const effectiveIsManual = isPointsFlight
      ? 1
      : parsed.isManual !== undefined
      ? parsed.isManual
      : (existing.isManual ?? 0);

    let normalizedTaxesAmount: number | null = null;
    let normalizedTaxesCurrency: string | null = null;
    if (isPointsFlight) {
      if (parsed.taxesAmount !== undefined) {
        if (parsed.taxesAmount !== null && parsed.taxesAmount > 0) {
          normalizedTaxesAmount = parsed.taxesAmount;
          normalizedTaxesCurrency = (
            parsed.taxesCurrency ||
            existing.taxesCurrency ||
            settings.currency ||
            'USD'
          )
            .trim()
            .toUpperCase();
        }
      } else if (existing.taxesAmount !== null && existing.taxesAmount !== undefined && existing.taxesAmount > 0) {
        normalizedTaxesAmount = existing.taxesAmount;
        normalizedTaxesCurrency = (
          parsed.taxesCurrency ||
          existing.taxesCurrency ||
          settings.currency ||
          'USD'
        )
          .trim()
          .toUpperCase();
      }
    }

    const updatedStatus: FlightStatus = (isPointsFlight || effectiveIsManual === 1 || body.status === 'Paused')
      ? 'Paused' 
      : body.status === 'Past'
      ? 'Past'
      : body.status === 'Booked'
      ? 'Booked'
      : body.status === 'Watching'
      ? 'Watching'
      : body.status === 'Upcoming'
      ? (isBooked ? 'Booked' : 'Watching')
      : existing.status;
    const isRebooked =
      existing.purchasePrice !== null &&
      existing.purchasePrice !== undefined &&
      newPurchasePrice !== null &&
      newPurchasePrice !== undefined &&
      newPurchasePrice !== existing.purchasePrice;

    // Preserve the very first price paid as baselinePrice
    const originalPaidPrice = existing.baselinePrice > 0 ? existing.baselinePrice : (existing.purchasePrice || newPurchasePrice || 0);

    // If rebooked at a lower or updated price, record milestone in price_history
    if (isRebooked && newPurchasePrice !== null) {
      const creditClaimed = Math.max(0, existing.purchasePrice! - newPurchasePrice);
      historyDb.insert(id, newPurchasePrice, 'Booked', {
        airline: parsed.airline || existing.airline,
        flightNumber: parsed.flightNumber || existing.flightNumber,
        metadata: JSON.stringify({
          milestone: 'Rebooked Flight',
          previousPrice: existing.purchasePrice,
          newPrice: newPurchasePrice,
          creditClaimed,
        }),
        sourceUsed: 'Price Paid',
      });
      flightDb.updatePrice(id, newPurchasePrice);
    }

    flightDb.update(id, {
      ...parsed,
      origin: normalizedLegs ? normalizedLegs[0].origin : (parsed.origin ?? existing.origin),
      destination: normalizedLegs ? normalizedLegs[normalizedLegs.length - 1].destination : (parsed.destination ?? existing.destination),
      airline: normalizedLegs ? normalizedLegs[0].airline : (parsed.airline ?? ''),
      bookingAirline: parsed.bookingAirline !== undefined
        ? (parsed.bookingAirline || (normalizedLegs ? normalizedLegs[0].airline : parsed.airline) || existing.airline || null)
        : (existing.bookingAirline || (normalizedLegs ? normalizedLegs[0].airline : parsed.airline) || existing.airline || null),
      flightNumber: normalizedLegs ? normalizedLegs[0].flightNumber : (parsed.flightNumber ?? null),
      legs: parsed.legs !== undefined ? serializedLegs : (existing.legs ?? null),
      includedAirlines: parsed.includedAirlines ?? null,
      excludedAirlines: parsed.excludedAirlines ?? null,
      pnr: parsed.pnr ?? null,
      baselinePrice: originalPaidPrice,
      purchasePrice: newPurchasePrice,
      minDropDollar: parsed.minDropDollar !== undefined ? parsed.minDropDollar : existing.minDropDollar,
      minDropPercent: parsed.minDropPercent !== undefined ? parsed.minDropPercent : existing.minDropPercent,
      cabinClass: parsed.cabinClass,
      fareTier: parsed.fareTier,
      currency: parsed.currency !== undefined ? parsed.currency : existing.currency,
      taxesAmount: normalizedTaxesAmount,
      taxesCurrency: normalizedTaxesCurrency,
      scheduleOverride: parsed.scheduleOverride ?? null,
      notes: parsed.notes ?? null,
      disableNotifications: parsed.disableNotifications ?? 0,
      status: updatedStatus,
      earliestDeparture: parsed.earliestDeparture !== undefined ? parsed.earliestDeparture : existing.earliestDeparture,
      latestDeparture: parsed.latestDeparture !== undefined ? parsed.latestDeparture : existing.latestDeparture,
      noRedeye: parsed.noRedeye !== undefined ? parsed.noRedeye : existing.noRedeye,
      priceTrackingDirection: parsed.priceTrackingDirection ?? existing.priceTrackingDirection ?? 'drop',
      minIncreaseDollar: parsed.minIncreaseDollar !== undefined ? parsed.minIncreaseDollar : existing.minIncreaseDollar,
      minIncreasePercent: parsed.minIncreasePercent !== undefined ? parsed.minIncreasePercent : existing.minIncreasePercent,
      monitorRouteAlternatives: (effectiveIsManual === 1 || updatedStatus === 'Paused')
        ? 0
        : (parsed.monitorRouteAlternatives !== undefined ? parsed.monitorRouteAlternatives : (existing.monitorRouteAlternatives ?? 0)),
      bookingDate: parsed.bookingDate !== undefined ? parsed.bookingDate : existing.bookingDate,
      isManual: effectiveIsManual,
      maxLayoverMinutes: parsed.maxLayoverMinutes !== undefined ? parsed.maxLayoverMinutes : existing.maxLayoverMinutes,
      excludedConnectingAirports: parsed.excludedConnectingAirports !== undefined ? parsed.excludedConnectingAirports : existing.excludedConnectingAirports,
      maxTotalDurationMinutes: parsed.maxTotalDurationMinutes !== undefined ? parsed.maxTotalDurationMinutes : existing.maxTotalDurationMinutes,
      includedAlliances: parsed.includedAlliances !== undefined ? parsed.includedAlliances : existing.includedAlliances,
      excludedAlliances: parsed.excludedAlliances !== undefined ? parsed.excludedAlliances : existing.excludedAlliances,
    });

    const updated = flightDb.getById(id);
    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Error updating flight:', error);
    return NextResponse.json({ error: error.errors || error.message || 'Invalid input' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    const body = await req.json();
    const parsed = flightStatusSchema.parse(body);

    const flight = flightDb.getById(id);
    if (!flight) return NextResponse.json({ error: 'Flight not found' }, { status: 404 });

    const isManualOrPoints = flight.isManual === 1 || isPointsCurrency(flight.currency);
    if (isManualOrPoints && parsed.status !== 'Paused' && parsed.status !== 'Past') {
      return NextResponse.json(
        { error: 'Automated tracking cannot be resumed for Manual or Points flights. Edit the flight to switch back to automated Cash tracking.' },
        { status: 400 }
      );
    }

    flightDb.updateStatus(id, parsed.status);
    return NextResponse.json({ success: true, status: parsed.status });
  } catch (error: any) {
    return NextResponse.json({ error: error.errors || 'Invalid input' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const authCheck = await requireApiAuth(req);
  if (authCheck.response) return authCheck.response;

  try {
    const id = parseInt(params.id, 10);
    // Because of ON DELETE CASCADE, history deletes automatically, but we can be explicit
    historyDb.deleteByFlightId(id);
    flightDb.delete(id);
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting flight:', error);
    return NextResponse.json({ error: 'Failed to delete flight' }, { status: 500 });
  }
}