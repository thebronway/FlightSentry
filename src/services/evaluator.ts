import { Flight, Settings, RouteItinerary, DegradedFilterType, ScraperEngine, SearchWarningType } from '../types';
import db from '../db';
import { flightDb } from '../db/flights';
import { historyDb } from '../db/history';
import { normalizeDegradedFilters, serializeDegradedFilters } from '../utils/degradedFilters';
import { serializeSearchWarnings } from '../utils/searchWarnings';
import { sendPriceDropAlert, sendPriceIncreaseAlert } from './notifications';

export interface EvaluationDetails {
  airline?: string | null;
  flightNumber?: string | null;
  metadata?: string | null;
  degradedFilters?: DegradedFilterType[] | null;
  baselineDegradedFilters?: DegradedFilterType[] | null;
  searchWarnings?: SearchWarningType[] | null;
  standardFareEstimated?: boolean;
  sourceUsed?: string | null;
  scraperEngine?: ScraperEngine | null;
  itineraries?: RouteItinerary[];
}

export const evaluatePrice = async (
  flight: Flight, 
  newPrice: number, 
  settings: Settings,
  details?: EvaluationDetails
): Promise<void> => {
  const currentDegraded = normalizeDegradedFilters(details?.degradedFilters);
  const serializedDegraded = serializeDegradedFilters(currentDegraded);

  // 1 & 2. Atomically update current price and append price history
  const persistTx = db.transaction(() => {
    flightDb.updatePrice(flight.id, newPrice);
    historyDb.insert(flight.id, newPrice, 'Success', {
      airline: details?.airline,
      flightNumber: details?.flightNumber,
      metadata: details?.metadata,
      degradedFilters: serializedDegraded,
      searchWarnings: serializeSearchWarnings(details?.searchWarnings),
      standardFareEstimated: details?.standardFareEstimated ? 1 : 0,
      sourceUsed: details?.sourceUsed,
      scraperEngine: details?.scraperEngine ?? null,
    });
  });
  persistTx();

  // 3. Evaluate threshold rules using active benchmark
  const previousPrice = flight.currentPrice;
  const isBooked = Boolean(flight.purchasePrice && flight.purchasePrice > 0);
  const benchmarkPrice = isBooked ? flight.purchasePrice! : flight.baselinePrice;

  // Tracking direction: drop (default), increase, or both
  const direction = flight.priceTrackingDirection || 'drop';

  // --- BRANCH A: PRICE DROP EVALUATION ---
  if (direction === 'drop' || direction === 'both') {
    const dropFromBenchmark = benchmarkPrice - newPrice;
    const dropPercentFromBenchmark = benchmarkPrice > 0 ? (dropFromBenchmark / benchmarkPrice) * 100 : 0;
    const isLowerThanPrevious = newPrice < previousPrice;
    const isLowerThanBenchmark = newPrice < benchmarkPrice;

    const hasFlightDropDollar = flight.minDropDollar !== null && flight.minDropDollar !== undefined && flight.minDropDollar > 0;
    const hasFlightDropPercent = flight.minDropPercent !== null && flight.minDropPercent !== undefined && flight.minDropPercent > 0;

    const minDropDollar = (flight.minDropDollar !== null && flight.minDropDollar !== undefined)
      ? flight.minDropDollar
      : hasFlightDropPercent
      ? 0
      : settings.minDropDollar;

    const minDropPercent = (flight.minDropPercent !== null && flight.minDropPercent !== undefined)
      ? flight.minDropPercent
      : hasFlightDropDollar
      ? 0
      : settings.minDropPercent;

    const hasDollarRule = minDropDollar !== null && minDropDollar !== undefined && minDropDollar > 0;
    const hitsDollarThreshold = hasDollarRule ? dropFromBenchmark >= minDropDollar : false;

    const hasPercentRule = minDropPercent !== null && minDropPercent !== undefined && minDropPercent > 0;
    const hitsPercentThreshold = hasPercentRule ? dropPercentFromBenchmark >= minDropPercent : false;

    const hitsTargetPrice = flight.targetPrice ? newPrice <= flight.targetPrice : false;

    const baselineDegraded = isBooked
      ? []
      : normalizeDegradedFilters(details?.baselineDegradedFilters);
    const suppressDropForDegradedCheck = currentDegraded.some(
      (filter) => !baselineDegraded.includes(filter)
    );

    if (isLowerThanPrevious && isLowerThanBenchmark && (hitsDollarThreshold || hitsPercentThreshold || hitsTargetPrice)) {
      if (suppressDropForDegradedCheck) {
        console.warn(
          `[Alert] Suppressed price drop alert for Flight ID: ${flight.id} at ${newPrice} due to degraded filter(s): ${currentDegraded.join(', ')}`
        );
      } else {
        console.log(`[Alert] Drop alert triggered for Flight ID: ${flight.id} at ${newPrice} (Benchmark: ${benchmarkPrice}, MinAmount: ${minDropDollar}, Min%: ${minDropPercent})`);
        await sendPriceDropAlert(settings, flight, newPrice, details);
      }
    }
  }

  // --- BRANCH B: PRICE INCREASE EVALUATION ---
  // Strictly permitted ONLY when planning to buy (unpurchased)
  if (!isBooked && (direction === 'increase' || direction === 'both')) {
    const surgeFromBenchmark = newPrice - benchmarkPrice;
    const surgePercentFromBenchmark = benchmarkPrice > 0 ? (surgeFromBenchmark / benchmarkPrice) * 100 : 0;
    const isHigherThanPrevious = newPrice > previousPrice;
    const isHigherThanBenchmark = newPrice > benchmarkPrice;

    // Use per-flight surge overrides, fallback to global defaults
    const hasFlightIncDollar = flight.minIncreaseDollar !== null && flight.minIncreaseDollar !== undefined && flight.minIncreaseDollar > 0;
    const hasFlightIncPercent = flight.minIncreasePercent !== null && flight.minIncreasePercent !== undefined && flight.minIncreasePercent > 0;

    const minIncreaseDollar = (flight.minIncreaseDollar !== null && flight.minIncreaseDollar !== undefined)
      ? flight.minIncreaseDollar
      : hasFlightIncPercent
      ? 0
      : settings.minIncreaseDollar ?? 50;

    const minIncreasePercent = (flight.minIncreasePercent !== null && flight.minIncreasePercent !== undefined)
      ? flight.minIncreasePercent
      : hasFlightIncDollar
      ? 0
      : settings.minIncreasePercent ?? 10;

    const hasIncreaseDollarRule = minIncreaseDollar !== null && minIncreaseDollar !== undefined && minIncreaseDollar > 0;
    const hitsIncreaseDollarThreshold = hasIncreaseDollarRule ? surgeFromBenchmark >= minIncreaseDollar : false;

    const hasIncreasePercentRule = minIncreasePercent !== null && minIncreasePercent !== undefined && minIncreasePercent > 0;
    const hitsIncreasePercentThreshold = hasIncreasePercentRule ? surgePercentFromBenchmark >= minIncreasePercent : false;

    if (isHigherThanPrevious && isHigherThanBenchmark && (hitsIncreaseDollarThreshold || hitsIncreasePercentThreshold)) {
      console.log(`[Alert] Surge alert triggered for Flight ID: ${flight.id} at ${newPrice} (Benchmark: ${benchmarkPrice}, MinAmount: ${minIncreaseDollar}, Min%: ${minIncreasePercent})`);
      await sendPriceIncreaseAlert(settings, flight, newPrice, details);
    }
  }
};