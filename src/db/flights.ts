import db from './index';
import { Flight } from '../types';
import { historyDb } from './history';
import { getTrackedTarget } from '../utils/trackedItinerary';
import { keepValidReturnAirports, normalizeReturnAirports } from '../utils/returnAirports';
import { parseIgnoredItineraries, projectHistoryExcludingIgnored } from '../utils/ignoredItineraries';

function applyIgnoredStatsAdjustment(flight: Flight): Flight {
  if (!flight.ignoredItineraries || flight.ignoredItineraries === '[]') {
    return flight;
  }
  const rules = parseIgnoredItineraries(flight.ignoredItineraries);
  if (rules.length === 0) return flight;

  const rawHistory = historyDb.getByFlightId(flight.id);
  const projected = projectHistoryExcludingIgnored(rawHistory, rules, {
    origin: flight.origin,
    destination: flight.destination,
    trackedTarget: getTrackedTarget(flight),
  });
  const prices = projected
    .filter((h) => (h.status === 'Success' || h.status === 'Booked') && typeof h.price === 'number' && h.price > 0)
    .map((h) => h.price);

  if (prices.length === 0) {
    return {
      ...flight,
      allTimeLow: flight.currentPrice > 0 ? flight.currentPrice : null,
      allTimeHigh: flight.currentPrice > 0 ? flight.currentPrice : null,
    };
  }

  return {
    ...flight,
    allTimeLow: Math.min(...prices),
    allTimeHigh: Math.max(...prices),
  };
}

const FLIGHT_WITH_STATS_CTE = `
  WITH history_stats AS (
    SELECT
      flightId,
      MIN(price) AS allTimeLow,
      MAX(price) AS allTimeHigh
    FROM price_history
    WHERE status IN ('Success', 'Booked')
    GROUP BY flightId
  ),
  latest_meta AS (
    SELECT flightId, metadata
    FROM (
      SELECT
        flightId,
        metadata,
        ROW_NUMBER() OVER (PARTITION BY flightId ORDER BY checkedAt DESC, id DESC) AS rn
      FROM price_history
      WHERE status IN ('Success', 'Booked') AND metadata IS NOT NULL
    )
    WHERE rn = 1
  ),
  latest_degraded AS (
    SELECT flightId, degradedFilters, searchWarnings, standardFareEstimated, sourceUsed, scraperEngine
    FROM (
      SELECT
        flightId,
        degradedFilters,
        searchWarnings,
        standardFareEstimated,
        sourceUsed,
        scraperEngine,
        ROW_NUMBER() OVER (PARTITION BY flightId ORDER BY checkedAt DESC, id DESC) AS rn
      FROM price_history
      WHERE status IN ('Success', 'Booked')
    )
    WHERE rn = 1
  )
`;

export interface FlightQueryFilters {
  status?: Flight['status'];
  isPaused?: 0 | 1;
  searchMode?: Flight['searchMode'];
  isManual?: 0 | 1;
}

export const WRITABLE_FLIGHT_COLUMNS: ReadonlySet<string> = new Set<string>([
  'searchMode',
  'tripType',
  'origin',
  'destination',
  'departureDate',
  'departureFlexDays',
  'departureFlexDirection',
  'departureTime',
  'arrivalTime',
  'arrivalDayOffset',
  'returnDate',
  'returnDepartureTime',
  'returnArrivalTime',
  'returnArrivalDayOffset',
  'airline',
  'bookingAirline',
  'flightNumber',
  'legs',
  'returnAirline',
  'returnFlightNumber',
  'returnLegs',
  'returnOrigin',
  'returnDestination',
  'ignoredItineraries',
  'includedAirlines',
  'excludedAirlines',
  'pnr',
  'operatingPnr',
  'fareTier',
  'cabinClass',
  'passengers',
  'carryOnBags',
  'checkedBags',
  'estimateStandardWithBag',
  'baselinePrice',
  'purchasePrice',
  'originalPurchasePrice',
  'nonFareExtrasAmount',
  'targetPrice',
  'currentPrice',
  'minDropDollar',
  'minDropPercent',
  'notes',
  'scheduleOverride',
  'disableNotifications',
  'status',
  'wasBooked',
  'isPaused',
  'nextCheckAt',
  'earliestDeparture',
  'latestDeparture',
  'noRedeye',
  'priceTrackingDirection',
  'minIncreaseDollar',
  'minIncreasePercent',
  'maxStops',
  'currency',
  'taxesAmount',
  'taxesCurrency',
  'monitorRouteAlternatives',
  'bookingDate',
  'isManual',
  'maxLayoverMinutes',
  'excludedConnectingAirports',
  'maxTotalDurationMinutes',
]);

export const flightDb = {
  getAll: (filters?: FlightQueryFilters): Flight[] => {
    const whereClauses: string[] = [];
    const params: Record<string, unknown> = {};

    if (filters?.status !== undefined) {
      whereClauses.push('f.status = @status');
      params.status = filters.status;
    }
    if (filters?.isPaused !== undefined) {
      whereClauses.push('f.isPaused = @isPaused');
      params.isPaused = filters.isPaused;
    }
    if (filters?.searchMode !== undefined) {
      whereClauses.push('f.searchMode = @searchMode');
      params.searchMode = filters.searchMode;
    }
    if (filters?.isManual !== undefined) {
      whereClauses.push('f.isManual = @isManual');
      params.isManual = filters.isManual;
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const rows = db.prepare(`
      ${FLIGHT_WITH_STATS_CTE}
      SELECT
        f.*,
        hs.allTimeLow,
        hs.allTimeHigh,
        lm.metadata AS latestMetadata,
        ld.degradedFilters AS latestDegradedFilters,
        ld.searchWarnings AS latestSearchWarnings,
        ld.standardFareEstimated AS latestStandardFareEstimated,
        ld.sourceUsed AS latestSourceUsed,
        ld.scraperEngine AS latestScraperEngine,
        (
          SELECT sa.kind FROM flight_schedule_alerts sa
          WHERE sa.flightId = f.id AND sa.state = 'pending'
          ORDER BY sa.id DESC LIMIT 1
        ) AS pendingScheduleAlertKind
      FROM flights f
      LEFT JOIN history_stats hs ON hs.flightId = f.id
      LEFT JOIN latest_meta lm ON lm.flightId = f.id
      LEFT JOIN latest_degraded ld ON ld.flightId = f.id
      ${whereSql}
      ORDER BY f.departureDate ASC
    `).all(params) as Flight[];
    return rows.map(applyIgnoredStatsAdjustment);
  },

  getById: (id: number): Flight | undefined => {
    const row = db.prepare(`
      SELECT
        f.*,
        hs.allTimeLow,
        hs.allTimeHigh,
        lm.metadata AS latestMetadata,
        ld.degradedFilters AS latestDegradedFilters,
        ld.searchWarnings AS latestSearchWarnings,
        ld.standardFareEstimated AS latestStandardFareEstimated,
        ld.sourceUsed AS latestSourceUsed,
        ld.scraperEngine AS latestScraperEngine,
        (
          SELECT sa.kind FROM flight_schedule_alerts sa
          WHERE sa.flightId = f.id AND sa.state = 'pending'
          ORDER BY sa.id DESC LIMIT 1
        ) AS pendingScheduleAlertKind
      FROM flights f
      LEFT JOIN (
        SELECT flightId, MIN(price) AS allTimeLow, MAX(price) AS allTimeHigh
        FROM price_history
        WHERE flightId = @id AND status IN ('Success', 'Booked')
        GROUP BY flightId
      ) hs ON hs.flightId = f.id
      LEFT JOIN (
        SELECT flightId, metadata
        FROM price_history
        WHERE flightId = @id AND status IN ('Success', 'Booked') AND metadata IS NOT NULL
        ORDER BY checkedAt DESC, id DESC
        LIMIT 1
      ) lm ON lm.flightId = f.id
      LEFT JOIN (
        SELECT flightId, degradedFilters, searchWarnings, standardFareEstimated, sourceUsed, scraperEngine
        FROM price_history
        WHERE flightId = @id AND status IN ('Success', 'Booked')
        ORDER BY checkedAt DESC, id DESC
        LIMIT 1
      ) ld ON ld.flightId = f.id
      WHERE f.id = @id
    `).get({ id }) as Flight | undefined;
    return row ? applyIgnoredStatsAdjustment(row) : undefined;
  },
  acquireCheckLease: (
    flightId: number,
    owner: string,
    ttlMs: number = 180_000
  ): boolean => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlMs).toISOString();

    const tx = db.transaction((): boolean => {
      db.prepare('DELETE FROM flight_check_leases WHERE expiresAt <= ?').run(nowIso);
      const result = db.prepare(`
        INSERT OR IGNORE INTO flight_check_leases (flightId, owner, leasedAt, expiresAt)
        VALUES (@flightId, @owner, @leasedAt, @expiresAt)
      `).run({ flightId, owner, leasedAt: nowIso, expiresAt });
      return result.changes > 0;
    });

    return tx();
  },
  releaseCheckLease: (flightId: number, owner?: string): void => {
    if (owner) {
      db.prepare('DELETE FROM flight_check_leases WHERE flightId = ? AND owner = ?').run(
        flightId,
        owner
      );
    } else {
      db.prepare('DELETE FROM flight_check_leases WHERE flightId = ?').run(flightId);
    }
  },
  claimNextDueFlight: (
    owner: string,
    ttlMs: number = 180_000
  ): Flight | undefined => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlMs).toISOString();

    const tx = db.transaction((): Flight | undefined => {
      db.prepare('DELETE FROM flight_check_leases WHERE expiresAt <= ?').run(nowIso);
      const candidate = db.prepare(`
        SELECT f.* FROM flights f
        LEFT JOIN flight_check_leases l ON l.flightId = f.id AND l.expiresAt > @now
        WHERE f.status IN ('Watching', 'Booked')
          AND f.isPaused = 0
          AND f.isManual = 0
          AND f.nextCheckAt IS NOT NULL
          AND f.nextCheckAt <= @now
          AND l.flightId IS NULL
        ORDER BY f.nextCheckAt ASC
        LIMIT 1
      `).get({ now: nowIso }) as Flight | undefined;

      if (!candidate) return undefined;

      const claimed = db.prepare(`
        INSERT OR IGNORE INTO flight_check_leases (flightId, owner, leasedAt, expiresAt)
        VALUES (@flightId, @owner, @leasedAt, @expiresAt)
      `).run({
        flightId: candidate.id,
        owner,
        leasedAt: nowIso,
        expiresAt,
      });

      return claimed.changes > 0 ? candidate : undefined;
    });

    return tx();
  },
  updateNextCheckAt: (id: number, nextCheckAt: string | null): void => {
    db.prepare('UPDATE flights SET nextCheckAt = @nextCheckAt, updatedAt = @now WHERE id = @id')
      .run({ id, nextCheckAt, now: new Date().toISOString() });
  },

  create: (flight: Omit<Flight, 'id' | 'createdAt' | 'updatedAt' | 'currentPrice'> & { currentPrice?: number }): number => {
    const stmt = db.prepare(`
      INSERT INTO flights (
        searchMode, tripType, origin, destination, departureDate, departureFlexDays, departureFlexDirection, departureTime, arrivalTime, arrivalDayOffset,
        returnDate, returnDepartureTime, returnArrivalTime, returnArrivalDayOffset,
        airline, bookingAirline, flightNumber, legs, returnAirline, returnFlightNumber, returnLegs, returnOrigin, returnDestination,
        ignoredItineraries, includedAirlines, excludedAirlines, pnr, operatingPnr, fareTier, cabinClass,
        passengers, carryOnBags, checkedBags, estimateStandardWithBag, baselinePrice,
        purchasePrice, originalPurchasePrice, nonFareExtrasAmount, targetPrice, currentPrice, minDropDollar, minDropPercent,
        notes, scheduleOverride, disableNotifications, nextCheckAt, status, wasBooked, isPaused,
        earliestDeparture, latestDeparture, noRedeye, priceTrackingDirection,
        minIncreaseDollar, minIncreasePercent, maxStops, currency,
        taxesAmount, taxesCurrency,
        monitorRouteAlternatives, bookingDate, isManual,
        maxLayoverMinutes, excludedConnectingAirports, maxTotalDurationMinutes,
        createdAt, updatedAt
      ) VALUES (
        @searchMode, @tripType, @origin, @destination, @departureDate, @departureFlexDays, @departureFlexDirection, @departureTime, @arrivalTime, @arrivalDayOffset,
        @returnDate, @returnDepartureTime, @returnArrivalTime, @returnArrivalDayOffset,
        @airline, @bookingAirline, @flightNumber, @legs, @returnAirline, @returnFlightNumber, @returnLegs, @returnOrigin, @returnDestination,
        @ignoredItineraries, @includedAirlines, @excludedAirlines, @pnr, @operatingPnr, @fareTier, @cabinClass,
        @passengers, @carryOnBags, @checkedBags, @estimateStandardWithBag, @baselinePrice,
        @purchasePrice, @originalPurchasePrice, @nonFareExtrasAmount, @targetPrice, @currentPrice, @minDropDollar, @minDropPercent,
        @notes, @scheduleOverride, @disableNotifications, @nextCheckAt, @status, @wasBooked, @isPaused,
        @earliestDeparture, @latestDeparture, @noRedeye, @priceTrackingDirection,
        @minIncreaseDollar, @minIncreasePercent, @maxStops, @currency,
        @taxesAmount, @taxesCurrency,
        @monitorRouteAlternatives, @bookingDate, @isManual,
        @maxLayoverMinutes, @excludedConnectingAirports, @maxTotalDurationMinutes,
        @now, @now
      )
    `);

    const now = new Date().toISOString();
    const currentPrice = flight.currentPrice !== undefined ? flight.currentPrice : flight.baselinePrice;
    const purchasePrice = flight.purchasePrice ?? null;
    const originalPurchasePrice = flight.originalPurchasePrice ?? purchasePrice;
    const nonFareExtrasAmount =
      typeof flight.nonFareExtrasAmount === 'number' && flight.nonFareExtrasAmount > 0
        ? flight.nonFareExtrasAmount
        : null;
    const targetPrice = flight.targetPrice ?? null;
    const minDropDollar = flight.minDropDollar ?? null;
    const minDropPercent = flight.minDropPercent ?? null;
    const cabinClass = flight.cabinClass || 'economy';
    const passengers =
      typeof flight.passengers === 'number' && Number.isInteger(flight.passengers)
        ? Math.min(9, Math.max(1, flight.passengers))
        : 1;
    const carryOnBags =
      typeof flight.carryOnBags === 'number' && Number.isInteger(flight.carryOnBags)
        ? Math.min(1, Math.max(0, flight.carryOnBags))
        : 0;
    const checkedBags =
      typeof flight.checkedBags === 'number' && Number.isInteger(flight.checkedBags)
        ? Math.min(2, Math.max(0, flight.checkedBags))
        : 0;
    const estimateStandardWithBag =
      flight.estimateStandardWithBag !== undefined
        ? flight.estimateStandardWithBag
          ? 1
          : 0
        : 1;
    const earliestDeparture = flight.earliestDeparture || null;
    const latestDeparture = flight.latestDeparture || null;
    const noRedeye = flight.noRedeye ? 1 : 0;
    const priceTrackingDirection = flight.priceTrackingDirection || 'drop';
    const minIncreaseDollar = flight.minIncreaseDollar ?? null;
    const minIncreasePercent = flight.minIncreasePercent ?? null;
    const maxStops = flight.maxStops ?? null;
    const currency = flight.currency || null;
    const taxesAmount = flight.taxesAmount ?? null;
    const taxesCurrency = flight.taxesCurrency || null;
    const monitorRouteAlternatives = flight.monitorRouteAlternatives ? 1 : 0;
    const bookingDate = flight.bookingDate ?? null;
    const isManual = flight.isManual ? 1 : 0;
    const status = flight.status || 'Watching';
    const wasBooked =
      flight.wasBooked !== undefined
        ? flight.wasBooked
          ? 1
          : 0
        : status === 'Booked'
        ? 1
        : 0;
    const isPaused = flight.isPaused || isManual === 1 ? 1 : 0;
    const nextCheckAt =
      isPaused === 1 || isManual === 1 || status === 'Past'
        ? null
        : flight.nextCheckAt ?? now;
    const maxLayoverMinutes = flight.maxLayoverMinutes ?? null;
    const excludedConnectingAirports = flight.excludedConnectingAirports ?? null;
    const maxTotalDurationMinutes = flight.maxTotalDurationMinutes ?? null;
    const bookingAirline = flight.bookingAirline?.trim()
      ? flight.bookingAirline.trim().toUpperCase()
      : (flight.airline ? flight.airline.trim().toUpperCase() : null);

    const tripType = flight.tripType === 'round_trip' && flight.returnDate ? 'round_trip' : 'one_way';
    const rawFlexDays =
      typeof flight.departureFlexDays === 'number' && Number.isInteger(flight.departureFlexDays)
        ? Math.min(3, Math.max(0, flight.departureFlexDays))
        : 0;
    const departureFlexDays =
      tripType === 'one_way' && (flight.searchMode || 'Route') === 'Route' ? rawFlexDays : 0;
    const departureFlexDirection =
      departureFlexDays > 0 &&
      (flight.departureFlexDirection === 'before' || flight.departureFlexDirection === 'after')
        ? flight.departureFlexDirection
        : 'both';
    const result = stmt.run({
      ...flight,
      tripType,
      departureFlexDays,
      departureFlexDirection,
      origin: flight.origin ?? null,
      destination: flight.destination ?? null,
      departureTime: flight.departureTime ?? null,
      arrivalTime: flight.arrivalTime ?? null,
      arrivalDayOffset: flight.arrivalDayOffset ?? null,
      returnDate: tripType === 'round_trip' ? (flight.returnDate ?? null) : null,
      returnDepartureTime: tripType === 'round_trip' ? (flight.returnDepartureTime ?? null) : null,
      returnArrivalTime: tripType === 'round_trip' ? (flight.returnArrivalTime ?? null) : null,
      returnArrivalDayOffset: tripType === 'round_trip' ? (flight.returnArrivalDayOffset ?? null) : null,
      airline: flight.airline ?? '',
      bookingAirline,
      flightNumber: flight.flightNumber ?? null,
      legs: flight.legs ?? null,
      returnAirline: tripType === 'round_trip' ? (flight.returnAirline ?? null) : null,
      returnFlightNumber: tripType === 'round_trip' ? (flight.returnFlightNumber ?? null) : null,
      returnLegs: tripType === 'round_trip' ? (flight.returnLegs ?? null) : null,
      ...normalizeReturnAirports({ ...flight, tripType }),
      ignoredItineraries: flight.ignoredItineraries ?? '[]',
      includedAirlines: flight.includedAirlines ?? null,
      excludedAirlines: flight.excludedAirlines ?? null,
      pnr: flight.pnr ?? null,
      operatingPnr: flight.operatingPnr ?? null,
      fareTier: flight.fareTier || 'Standard',
      notes: flight.notes ?? null,
      scheduleOverride: flight.scheduleOverride ?? null,
      disableNotifications: flight.disableNotifications ? 1 : 0,
      status,
      wasBooked,
      isPaused,
      nextCheckAt,
      currentPrice,
      purchasePrice,
      originalPurchasePrice,
      nonFareExtrasAmount,
      targetPrice,
      minDropDollar,
      minDropPercent,
      cabinClass,
      passengers,
      carryOnBags,
      checkedBags,
      estimateStandardWithBag,
      earliestDeparture,
      latestDeparture,
      noRedeye,
      priceTrackingDirection,
      minIncreaseDollar,
      minIncreasePercent,
      maxStops,
      currency,
      taxesAmount,
      taxesCurrency,
      monitorRouteAlternatives,
      bookingDate,
      isManual,
      maxLayoverMinutes,
      excludedConnectingAirports,
      maxTotalDurationMinutes,
      now,
    });
    return result.lastInsertRowid as number;
  },

  update: (id: number, data: Partial<Flight>): void => {
    const setClauses: string[] = [];
    const params: Record<string, unknown> = { id, updatedAt: new Date().toISOString() };

    for (const [key, rawVal] of Object.entries(data)) {
      if (!WRITABLE_FLIGHT_COLUMNS.has(key) || rawVal === undefined) continue;
      if (key === 'bookingAirline') {
        const trimmed = typeof rawVal === 'string' ? rawVal.trim().toUpperCase() : '';
        params[key] = trimmed || null;
      } else {
        params[key] = rawVal;
      }
      setClauses.push(`${key} = @${key}`);
    }

    if (setClauses.length === 0) return;

    setClauses.push('updatedAt = @updatedAt');
    db.prepare(`UPDATE flights SET ${setClauses.join(', ')} WHERE id = @id`).run(params);
  },
  
  updatePrice: (id: number, currentPrice: number): void => {
    const stmt = db.prepare(`
      UPDATE flights 
      SET currentPrice = @currentPrice, updatedAt = @now 
      WHERE id = @id
    `);
    stmt.run({ id, currentPrice, now: new Date().toISOString() });
  },

  updateScheduleTimes: (
    id: number,
    departureTime?: string | null,
    arrivalTime?: string | null,
    arrivalDayOffset?: number | null,
    returnTimes?: {
      returnDepartureTime?: string | null;
      returnArrivalTime?: string | null;
      returnArrivalDayOffset?: number | null;
    }
  ): void => {
    const hasReturnTimes = Boolean(
      returnTimes &&
        (returnTimes.returnDepartureTime ||
          returnTimes.returnArrivalTime ||
          returnTimes.returnArrivalDayOffset !== undefined)
    );
    if (!departureTime && !arrivalTime && arrivalDayOffset === undefined && !hasReturnTimes) return;
    const stmt = db.prepare(`
      UPDATE flights
      SET departureTime = COALESCE(@departureTime, departureTime),
          arrivalTime = COALESCE(@arrivalTime, arrivalTime),
          arrivalDayOffset = COALESCE(@arrivalDayOffset, arrivalDayOffset),
          returnDepartureTime = COALESCE(@returnDepartureTime, returnDepartureTime),
          returnArrivalTime = COALESCE(@returnArrivalTime, returnArrivalTime),
          returnArrivalDayOffset = COALESCE(@returnArrivalDayOffset, returnArrivalDayOffset),
          updatedAt = @now
      WHERE id = @id
    `);
    stmt.run({
      id,
      departureTime: departureTime ?? null,
      arrivalTime: arrivalTime ?? null,
      arrivalDayOffset: arrivalDayOffset ?? null,
      returnDepartureTime: returnTimes?.returnDepartureTime ?? null,
      returnArrivalTime: returnTimes?.returnArrivalTime ?? null,
      returnArrivalDayOffset: returnTimes?.returnArrivalDayOffset ?? null,
      now: new Date().toISOString(),
    });
  },

  updateStatus: (id: number, status: Flight['status']): void => {
    const now = new Date().toISOString();
    if (status === 'Past') {
      db.prepare('UPDATE flights SET status = @status, nextCheckAt = NULL, updatedAt = @now WHERE id = @id')
        .run({ id, status, now });
      return;
    }
    const wasBooked = status === 'Booked' ? 1 : 0;
    db.prepare('UPDATE flights SET status = @status, wasBooked = @wasBooked, updatedAt = @now WHERE id = @id')
      .run({ id, status, wasBooked, now });
  },

  updatePaused: (id: number, isPaused: 0 | 1, nextCheckAt: string | null): void => {
    db.prepare('UPDATE flights SET isPaused = @isPaused, nextCheckAt = @nextCheckAt, updatedAt = @now WHERE id = @id')
      .run({ id, isPaused, nextCheckAt, now: new Date().toISOString() });
  },

  expirePastFlights: (todayDateStr: string): number => {
    const now = new Date().toISOString();
    const info = db
      .prepare(`
        UPDATE flights
        SET status = 'Past', nextCheckAt = NULL, updatedAt = @now
        WHERE status != 'Past'
          AND COALESCE(
            returnDate,
            CASE
              WHEN departureFlexDays > 0 AND departureFlexDirection != 'before' THEN date(departureDate, '+' || departureFlexDays || ' days')
              ELSE departureDate
            END
          ) < @today
      `)
      .run({ today: todayDateStr, now });
    return info.changes;
  },

  rebook: (
    id: number,
    newPrice: number,
    details?: {
      nonFareExtrasAmount?: number | null;
      airline?: string | null;
      flightNumber?: string | null;
      origin?: string | null;
      destination?: string | null;
      pnr?: string | null;
      notes?: string | null;
      checkedAt?: string | null;
    }
  ): Flight | undefined => {
    const flight = flightDb.getById(id);
    if (!flight) return undefined;

    const oldPurchasePrice = flight.purchasePrice || flight.baselinePrice;
    const originalPurchasePrice = flight.originalPurchasePrice || oldPurchasePrice;
    const nextNonFareExtras =
      details?.nonFareExtrasAmount !== undefined
        ? typeof details.nonFareExtrasAmount === 'number' && details.nonFareExtrasAmount > 0
          ? details.nonFareExtrasAmount
          : null
        : flight.nonFareExtrasAmount ?? null;
    const now = new Date().toISOString();
    const checkedAt = details?.checkedAt || now;
    const creditClaimed = Math.max(0, oldPurchasePrice - newPrice);

    const rebookTx = db.transaction(() => {
      const stmt = db.prepare(`
        UPDATE flights SET
          originalPurchasePrice = @originalPurchasePrice,
          purchasePrice = @newPrice,
          nonFareExtrasAmount = @nonFareExtrasAmount,
          currentPrice = @newPrice,
          airline = COALESCE(@airline, airline),
          flightNumber = COALESCE(@flightNumber, flightNumber),
          origin = COALESCE(@origin, origin),
          destination = COALESCE(@destination, destination),
          returnOrigin = @returnOrigin,
          returnDestination = @returnDestination,
          pnr = COALESCE(@pnr, pnr),
          notes = COALESCE(@notes, notes),
          updatedAt = @now
        WHERE id = @id
      `);
      stmt.run({
        id,
        originalPurchasePrice,
        newPrice,
        nonFareExtrasAmount: nextNonFareExtras,
        airline: details?.airline ? details.airline.trim().toUpperCase() : null,
        flightNumber: details?.flightNumber ? details.flightNumber.trim() : null,
        origin: details?.origin ? details.origin.trim().toUpperCase() : null,
        destination: details?.destination ? details.destination.trim().toUpperCase() : null,
        ...keepValidReturnAirports({
          ...flight,
          origin: details?.origin?.trim().toUpperCase() || flight.origin,
          destination: details?.destination?.trim().toUpperCase() || flight.destination,
        }),
        pnr: details?.pnr ? details.pnr.trim().toUpperCase() : null,
        notes: details?.notes !== undefined ? details.notes : null,
        now,
      });

      historyDb.insert(id, newPrice, 'Booked', {
        airline: details?.airline || flight.airline,
        flightNumber: details?.flightNumber || flight.flightNumber,
        metadata: JSON.stringify({
          milestone: 'Rebooked Flight',
          previousPrice: oldPurchasePrice,
          creditClaimed,
          nonFareExtrasAmount: nextNonFareExtras,
          pnr: details?.pnr || flight.pnr || null,
        }),
        sourceUsed: 'Price Paid',
        checkedAt,
      });
    });

    rebookTx();
    return flightDb.getById(id);
  },

  countPastFlights: (cutoffDepartureDate?: string | null): number => {
    if (cutoffDepartureDate) {
      const row = db
        .prepare("SELECT COUNT(*) as count FROM flights WHERE status = 'Past' AND departureDate < ?")
        .get(cutoffDepartureDate) as { count: number } | undefined;
      return row?.count ?? 0;
    }
    const row = db
      .prepare("SELECT COUNT(*) as count FROM flights WHERE status = 'Past'")
      .get() as { count: number } | undefined;
    return row?.count ?? 0;
  },

  purgePastFlights: (cutoffDepartureDate?: string | null): number => {
    if (cutoffDepartureDate) {
      const info = db
        .prepare("DELETE FROM flights WHERE status = 'Past' AND departureDate < ?")
        .run(cutoffDepartureDate);
      return info.changes;
    }
    const info = db.prepare("DELETE FROM flights WHERE status = 'Past'").run();
    return info.changes;
  },

  delete: (id: number): void => {
    db.prepare('DELETE FROM flights WHERE id = ?').run(id);
  }
};