import db from './index';
import { InboxEmailItem } from '../types';
import { normalizeReturnAirports } from '../utils/returnAirports';

export const inboxEmailsDb = {
  listPending: (): InboxEmailItem[] => {
    return db
      .prepare("SELECT * FROM inbox_emails WHERE status = 'pending' ORDER BY createdAt DESC, id DESC")
      .all() as InboxEmailItem[];
  },

  countPending: (): number => {
    const row = db
      .prepare("SELECT COUNT(*) as count FROM inbox_emails WHERE status = 'pending'")
      .get() as { count: number } | undefined;
    return row?.count ?? 0;
  },

  getById: (id: number): InboxEmailItem | undefined => {
    return db
      .prepare('SELECT * FROM inbox_emails WHERE id = ?')
      .get(id) as InboxEmailItem | undefined;
  },

  getByIds: (ids: number[]): InboxEmailItem[] => {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    return db
      .prepare(`SELECT * FROM inbox_emails WHERE id IN (${placeholders}) ORDER BY createdAt ASC, id ASC`)
      .all(...ids) as InboxEmailItem[];
  },

  isMessageSeen: (messageId: string): boolean => {
    const row = db
      .prepare('SELECT 1 FROM email_seen_messages WHERE messageId = ?')
      .get(messageId);
    return Boolean(row);
  },

  markMessageSeen: (messageId: string, accountId: number): void => {
    db.prepare(`
      INSERT OR IGNORE INTO email_seen_messages (messageId, accountId, processedAt)
      VALUES (?, ?, ?)
    `).run(messageId, accountId, new Date().toISOString());
  },

  hasActiveDedupeKey: (dedupeKey: string): boolean => {
    const row = db
      .prepare("SELECT 1 FROM inbox_emails WHERE dedupeKey = ? AND status IN ('pending', 'applied')")
      .get(dedupeKey);
    return Boolean(row);
  },

  enqueue: (
    item: Omit<InboxEmailItem, 'id' | 'status' | 'createdAt' | 'resolvedAt'>
  ): number => {
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO inbox_emails (
        accountId, accountLabel, messageId, emailSubject, emailFrom, emailDate,
        eventType, dedupeKey, pnr, operatingPnr, airline, flightNumber, legs, origin, destination,
        tripType, departureDate, departureTime, arrivalTime,
        returnDate, returnDepartureTime, returnArrivalTime, returnAirline, returnFlightNumber, returnLegs, returnOrigin, returnDestination,
        cabinClass, fareTier,
        price, nonFareExtrasAmount, currency, isPoints, taxesAmount, taxesCurrency, transactionDate,
        matchedFlightId, confidence, parserSource,
        status, createdAt, resolvedAt
      ) VALUES (
        @accountId, @accountLabel, @messageId, @emailSubject, @emailFrom, @emailDate,
        @eventType, @dedupeKey, @pnr, @operatingPnr, @airline, @flightNumber, @legs, @origin, @destination,
        @tripType, @departureDate, @departureTime, @arrivalTime,
        @returnDate, @returnDepartureTime, @returnArrivalTime, @returnAirline, @returnFlightNumber, @returnLegs, @returnOrigin, @returnDestination,
        @cabinClass, @fareTier,
        @price, @nonFareExtrasAmount, @currency, @isPoints, @taxesAmount, @taxesCurrency, @transactionDate,
        @matchedFlightId, @confidence, @parserSource,
        'pending', @now, NULL
      )
    `);
    const result = stmt.run({
      accountId: item.accountId,
      accountLabel: item.accountLabel,
      messageId: item.messageId ?? null,
      emailSubject: item.emailSubject ? item.emailSubject.slice(0, 300) : null,
      emailFrom: item.emailFrom ? item.emailFrom.slice(0, 255) : null,
      emailDate: item.emailDate ?? null,
      eventType: item.eventType,
      dedupeKey: item.dedupeKey,
      pnr: item.pnr ?? null,
      operatingPnr: item.operatingPnr ?? null,
      airline: item.airline ?? null,
      flightNumber: item.flightNumber ?? null,
      legs: item.legs ?? null,
      origin: item.origin ?? null,
      destination: item.destination ?? null,
      tripType: item.tripType === 'round_trip' && item.returnDate ? 'round_trip' : 'one_way',
      departureDate: item.departureDate ?? null,
      departureTime: item.departureTime ?? null,
      arrivalTime: item.arrivalTime ?? null,
      returnDate: item.returnDate ?? null,
      returnDepartureTime: item.returnDepartureTime ?? null,
      returnArrivalTime: item.returnArrivalTime ?? null,
      returnAirline: item.returnAirline ?? null,
      returnFlightNumber: item.returnFlightNumber ?? null,
      returnLegs: item.returnLegs ?? null,
      ...normalizeReturnAirports(item),
      cabinClass: item.cabinClass ?? null,
      fareTier: item.fareTier ?? null,
      price: item.price ?? null,
      nonFareExtrasAmount:
        typeof item.nonFareExtrasAmount === 'number' && item.nonFareExtrasAmount > 0
          ? item.nonFareExtrasAmount
          : null,
      currency: item.currency ?? null,
      isPoints: item.isPoints ? 1 : 0,
      taxesAmount: item.taxesAmount ?? null,
      taxesCurrency: item.taxesCurrency ?? null,
      transactionDate: item.transactionDate ?? null,
      matchedFlightId: item.matchedFlightId ?? null,
      confidence: item.confidence || 'medium',
      parserSource: item.parserSource || 'heuristic',
      now,
    });
    return result.lastInsertRowid as number;
  },

  updateFields: (
    id: number,
    fields: Partial<
      Pick<
        InboxEmailItem,
        | 'eventType'
        | 'pnr'
        | 'operatingPnr'
        | 'airline'
        | 'flightNumber'
        | 'legs'
        | 'origin'
        | 'destination'
        | 'tripType'
        | 'departureDate'
        | 'departureTime'
        | 'arrivalTime'
        | 'returnDate'
        | 'returnDepartureTime'
        | 'returnArrivalTime'
        | 'returnAirline'
        | 'returnFlightNumber'
        | 'returnLegs'
        | 'returnOrigin'
        | 'returnDestination'
        | 'cabinClass'
        | 'fareTier'
        | 'price'
        | 'nonFareExtrasAmount'
        | 'currency'
        | 'isPoints'
        | 'taxesAmount'
        | 'taxesCurrency'
        | 'transactionDate'
        | 'matchedFlightId'
      >
    >
  ): void => {
    const existing = inboxEmailsDb.getById(id);
    if (!existing) return;

    const merged = {
      id,
      eventType: fields.eventType !== undefined ? fields.eventType : existing.eventType,
      pnr: fields.pnr !== undefined ? fields.pnr : existing.pnr,
      operatingPnr:
        fields.operatingPnr !== undefined ? fields.operatingPnr : (existing.operatingPnr ?? null),
      airline: fields.airline !== undefined ? fields.airline : existing.airline,
      flightNumber: fields.flightNumber !== undefined ? fields.flightNumber : existing.flightNumber,
      legs: fields.legs !== undefined ? fields.legs : (existing.legs ?? null),
      origin: fields.origin !== undefined ? fields.origin : existing.origin,
      destination: fields.destination !== undefined ? fields.destination : existing.destination,
      tripType: fields.tripType !== undefined ? fields.tripType : (existing.tripType ?? 'one_way'),
      departureDate: fields.departureDate !== undefined ? fields.departureDate : existing.departureDate,
      departureTime: fields.departureTime !== undefined ? fields.departureTime : existing.departureTime,
      arrivalTime: fields.arrivalTime !== undefined ? fields.arrivalTime : existing.arrivalTime,
      returnDate: fields.returnDate !== undefined ? fields.returnDate : (existing.returnDate ?? null),
      returnDepartureTime:
        fields.returnDepartureTime !== undefined
          ? fields.returnDepartureTime
          : (existing.returnDepartureTime ?? null),
      returnArrivalTime:
        fields.returnArrivalTime !== undefined
          ? fields.returnArrivalTime
          : (existing.returnArrivalTime ?? null),
      returnAirline:
        fields.returnAirline !== undefined ? fields.returnAirline : (existing.returnAirline ?? null),
      returnFlightNumber:
        fields.returnFlightNumber !== undefined
          ? fields.returnFlightNumber
          : (existing.returnFlightNumber ?? null),
      returnLegs: fields.returnLegs !== undefined ? fields.returnLegs : (existing.returnLegs ?? null),
      returnOrigin: fields.returnOrigin !== undefined ? fields.returnOrigin : (existing.returnOrigin ?? null),
      returnDestination:
        fields.returnDestination !== undefined ? fields.returnDestination : (existing.returnDestination ?? null),
      cabinClass: fields.cabinClass !== undefined ? fields.cabinClass : existing.cabinClass,
      fareTier: fields.fareTier !== undefined ? fields.fareTier : existing.fareTier,
      price: fields.price !== undefined ? fields.price : existing.price,
      nonFareExtrasAmount:
        fields.nonFareExtrasAmount !== undefined
          ? fields.nonFareExtrasAmount
          : existing.nonFareExtrasAmount ?? null,
      currency: fields.currency !== undefined ? fields.currency : existing.currency,
      isPoints: fields.isPoints !== undefined ? (fields.isPoints ? 1 : 0) : existing.isPoints,
      taxesAmount: fields.taxesAmount !== undefined ? fields.taxesAmount : existing.taxesAmount,
      taxesCurrency: fields.taxesCurrency !== undefined ? fields.taxesCurrency : existing.taxesCurrency,
      transactionDate:
        fields.transactionDate !== undefined ? fields.transactionDate : existing.transactionDate,
      matchedFlightId:
        fields.matchedFlightId !== undefined ? fields.matchedFlightId : existing.matchedFlightId,
    };

    db.prepare(`
      UPDATE inbox_emails SET
        eventType = @eventType,
        pnr = @pnr,
        operatingPnr = @operatingPnr,
        airline = @airline,
        flightNumber = @flightNumber,
        legs = @legs,
        origin = @origin,
        destination = @destination,
        tripType = @tripType,
        departureDate = @departureDate,
        departureTime = @departureTime,
        arrivalTime = @arrivalTime,
        returnDate = @returnDate,
        returnDepartureTime = @returnDepartureTime,
        returnArrivalTime = @returnArrivalTime,
        returnAirline = @returnAirline,
        returnFlightNumber = @returnFlightNumber,
        returnLegs = @returnLegs,
        returnOrigin = @returnOrigin,
        returnDestination = @returnDestination,
        cabinClass = @cabinClass,
        fareTier = @fareTier,
        price = @price,
        nonFareExtrasAmount = @nonFareExtrasAmount,
        currency = @currency,
        isPoints = @isPoints,
        taxesAmount = @taxesAmount,
        taxesCurrency = @taxesCurrency,
        transactionDate = @transactionDate,
        matchedFlightId = @matchedFlightId
      WHERE id = @id
    `).run({ ...merged, ...normalizeReturnAirports(merged) });
  },

  markApplied: (id: number): void => {
    db.prepare(`
      UPDATE inbox_emails SET status = 'applied', resolvedAt = ? WHERE id = ?
    `).run(new Date().toISOString(), id);
  },

  markDenied: (id: number): void => {
    db.prepare(`
      UPDATE inbox_emails SET status = 'denied', resolvedAt = ? WHERE id = ?
    `).run(new Date().toISOString(), id);
  },

  getHandledSince: (since: string): InboxEmailItem[] => {
    return db
      .prepare(`
        SELECT * FROM inbox_emails WHERE status != 'pending' AND resolvedAt >= ?
        ORDER BY resolvedAt DESC, id DESC
      `)
      .all(since) as InboxEmailItem[];
  },

  /** Another waiting or applied copy of the same email event. */
  hasOtherActiveCopy: (id: number, dedupeKey: string): boolean => {
    const row = db
      .prepare(
        "SELECT 1 FROM inbox_emails WHERE dedupeKey = ? AND id != ? AND status IN ('pending', 'applied')"
      )
      .get(dedupeKey, id);
    return Boolean(row);
  },

  /** Puts a handled email back in the Inbox. */
  reopen: (id: number): void => {
    db.prepare("UPDATE inbox_emails SET status = 'pending', resolvedAt = NULL WHERE id = ?").run(id);
  },

  pruneOldSeenMessages: (olderThanDays = 90): number => {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 3600 * 1000).toISOString();
    const info = db
      .prepare('DELETE FROM email_seen_messages WHERE processedAt < ?')
      .run(cutoff);
    return info.changes;
  },
};