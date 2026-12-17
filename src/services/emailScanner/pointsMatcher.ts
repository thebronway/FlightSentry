import { getAirlineName } from '../../utils/airline';
import { LOYALTY_PROGRAMS, resolveLoyaltyProgram } from '../../utils/loyaltyPrograms';
export { parsePointsCurrencies as parseConfiguredPointsCurrencies } from '../../utils/flightHelpers';

function getCarrierLoyaltyKeywords(upperCarrier: string): string[] {
  const keywords = new Set<string>();
  for (const prog of LOYALTY_PROGRAMS) {
    if (prog.hostCarriers.includes(upperCarrier)) {
      for (const kw of prog.keywords) {
        if (kw.length >= 3) {
          keywords.add(kw.toLowerCase());
        }
      }
    }
  }
  const airlineName = getAirlineName(upperCarrier);
  if (airlineName && airlineName !== upperCarrier) {
    keywords.add(airlineName.toLowerCase());
  }
  return Array.from(keywords);
}

const GENERIC_POINTS_LABELS = new Set(['pts', 'point', 'points', 'mile', 'miles']);

export function resolvePointsCurrencyLabel(params: {
  detectedProgramLabel?: string | null;
  airlineCode?: string | null;
  configuredCurrencies: string[];
}): string {
  const { detectedProgramLabel, airlineCode, configuredCurrencies } = params;
  const cleanProgram = (detectedProgramLabel || '').trim();
  const lowerProgram = cleanProgram.toLowerCase();
  const isSpecificProgram = Boolean(lowerProgram) && !GENERIC_POINTS_LABELS.has(lowerProgram);
  const upperCarrier = (airlineCode || '').trim().toUpperCase();

  if (configuredCurrencies.length > 0) {
    // 1. Exact case-insensitive match against configured Points & Miles Currencies
    if (isSpecificProgram) {
      const exact = configuredCurrencies.find((c) => c.toLowerCase() === lowerProgram);
      if (exact) return exact;

      // 2. Substring / token overlap (e.g., detected "TrueBlue" matches configured "TrueBlue points")
      const partial = configuredCurrencies.find((c) => {
        const cl = c.toLowerCase();
        return cl.includes(lowerProgram) || lowerProgram.includes(cl);
      });
      if (partial) return partial;

      // 2b. Canonical loyalty program match (e.g., detected "Atmos Rewards" matches configured "Atmos miles")
      const detectedProgram = resolveLoyaltyProgram(cleanProgram);
      if (detectedProgram) {
        const canonicalMatch = configuredCurrencies.find(
          (c) => resolveLoyaltyProgram(c)?.id === detectedProgram.id
        );
        if (canonicalMatch) return canonicalMatch;
      }
    }

    // 3. Match by operating carrier's loyalty program keywords against user-configured currencies
    if (upperCarrier) {
      const keywords = getCarrierLoyaltyKeywords(upperCarrier);
      for (const kw of keywords) {
        const matched = configuredCurrencies.find((c) => c.toLowerCase().includes(kw));
        if (matched) return matched;
      }
    }
  }

  // 4. Default to generic PTS when no configured loyalty program matches
  return 'PTS';
}