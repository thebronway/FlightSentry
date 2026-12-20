import { resolveToAirportList } from './coLocations';

/**
 * Commercial IATA airports in the United States, US territories (PR, VI, GU, MP, AS),
 * and Canada where Google Flights natively supports "Exclude Basic Economy".
 */
const US_CA_AIRPORTS = new Set<string>([
  // US Major, Hub & Regional Airports
  'ABE', 'ABI', 'ABQ', 'ABR', 'ABY', 'ACK', 'ACT', 'ACV', 'ACY', 'ADK', 'ADQ', 'AEX',
  'AGS', 'AKN', 'ALB', 'ALO', 'ALS', 'ALW', 'AMA', 'ANC', 'APN', 'ASE', 'ATL', 'ATW',
  'ATY', 'AUS', 'AVL', 'AVP', 'AZA', 'AZO', 'BDL', 'BET', 'BFF', 'BFL', 'BGM', 'BGR',
  'BHM', 'BIH', 'BIL', 'BIS', 'BJI', 'BKG', 'BLI', 'BLV', 'BMI', 'BNA', 'BOI', 'BOS',
  'BPT', 'BQK', 'BRD', 'BRO', 'BRW', 'BTM', 'BTR', 'BTV', 'BUF', 'BUR', 'BWI', 'BZN',
  'CAE', 'CAK', 'CDC', 'CDV', 'CGI', 'CHA', 'CHO', 'CHS', 'CID', 'CIU', 'CKB', 'CLE',
  'CLL', 'CLT', 'CMH', 'CMI', 'CMX', 'CNY', 'COD', 'COS', 'COU', 'CPR', 'CRP', 'CRW',
  'CSG', 'CVG', 'CWA', 'DAB', 'DAL', 'DAY', 'DBQ', 'DCA', 'DDC', 'DEC', 'DEN', 'DFW',
  'DHN', 'DIK', 'DJT', 'DLG', 'DLH', 'DRO', 'DRT', 'DSM', 'DTW', 'DVL', 'EAR', 'EAT',
  'EAU', 'ECP', 'EGE', 'EKO', 'ELM', 'ELP', 'ERI', 'ESC', 'EUG', 'EVV', 'EWN', 'EWR',
  'EYW', 'FAI', 'FAR', 'FAT', 'FAY', 'FCA', 'FLG', 'FLL', 'FNT', 'FOD', 'FSD', 'FSM',
  'FWA', 'GCC', 'GCK', 'GEG', 'GFK', 'GGG', 'GJT', 'GNV', 'GPT', 'GRB', 'GRI', 'GRK',
  'GRR', 'GSO', 'GSP', 'GST', 'GTF', 'GTR', 'GUC', 'HDN', 'HGR', 'HHH', 'HIB', 'HLN',
  'HNL', 'HOB', 'HOU', 'HPN', 'HRL', 'HSV', 'HTS', 'HVN', 'HYA', 'HYS', 'IAD', 'IAG',
  'IAH', 'ICT', 'IDA', 'IFP', 'ILM', 'IMT', 'IND', 'INL', 'IPT', 'ISN', 'ISP', 'ITH',
  'ITO', 'IWD', 'JAC', 'JAN', 'JAX', 'JFK', 'JHM', 'JLN', 'JMS', 'JNU', 'JST', 'KOA',
  'KTN', 'LAN', 'LAR', 'LAS', 'LAW', 'LAX', 'LBB', 'LBE', 'LBF', 'LBL', 'LCH', 'LCK',
  'LEX', 'LFT', 'LGA', 'LGB', 'LIH', 'LIT', 'LNK', 'LNY', 'LRD', 'LSE', 'LWB', 'LWS',
  'LYH', 'MAF', 'MBS', 'MCI', 'MCN', 'MCO', 'MCW', 'MDT', 'MDW', 'MEI', 'MEM', 'MFE',
  'MFR', 'MGM', 'MGW', 'MHK', 'MHT', 'MIA', 'MKE', 'MKG', 'MKK', 'MLB', 'MLI', 'MLU',
  'MMH', 'MOB', 'MOT', 'MQT', 'MRY', 'MSN', 'MSO', 'MSP', 'MSY', 'MTJ', 'MVY', 'MWA',
  'MYR', 'OAJ', 'OAK', 'OGD', 'OGG', 'OGS', 'OKC', 'OMA', 'OME', 'ONT', 'ORD', 'ORF',
  'ORH', 'OTH', 'OTZ', 'OWB', 'PAE', 'PAH', 'PBG', 'PBI', 'PDX', 'PGD', 'PGV', 'PHF',
  'PHL', 'PHX', 'PIA', 'PIB', 'PIE', 'PIH', 'PIR', 'PIT', 'PKB', 'PLN', 'PNS', 'PQI',
  'PRC', 'PSC', 'PSM', 'PSP', 'PUB', 'PUW', 'PVD', 'PVU', 'PWM', 'RAP', 'RDD', 'RDM',
  'RDU', 'RFD', 'RHI', 'RIC', 'RIW', 'RKD', 'RKS', 'RNO', 'ROA', 'ROC', 'ROW', 'RST',
  'RSW', 'SAF', 'SAN', 'SAT', 'SAV', 'SBA', 'SBN', 'SBP', 'SBY', 'SCC', 'SCE', 'SCK',
  'SDF', 'SEA', 'SFB', 'SFO', 'SGF', 'SGU', 'SHD', 'SHR', 'SHV', 'SIT', 'SJC', 'SJT',
  'SLC', 'SLN', 'SMF', 'SMX', 'SNA', 'SPI', 'SPS', 'SRQ', 'STC', 'STL', 'STS', 'SUN',
  'SUX', 'SWF', 'SWO', 'SYR', 'TBN', 'TEX', 'TLH', 'TOL', 'TPA', 'TRI', 'TTN', 'TUL',
  'TUS', 'TVC', 'TWF', 'TXK', 'TYR', 'TYS', 'UIN', 'USA', 'VEL', 'VLD', 'VPS', 'WRG',
  'WYS', 'XNA', 'XWA', 'YAK', 'YKM', 'YUM',
  // US Territories (PR, VI, GU, MP, AS)
  'BQN', 'CPX', 'GUM', 'PPG', 'PSE', 'ROP', 'SJU', 'SPN', 'STT', 'STX', 'TIQ', 'VQS',
  // Canada Commercial Airports
  'YAA', 'YAB', 'YAC', 'YAG', 'YAM', 'YAT', 'YAY', 'YAZ', 'YBC', 'YBG', 'YBK', 'YBL',
  'YBR', 'YBX', 'YCB', 'YCD', 'YCG', 'YCK', 'YCO', 'YCS', 'YCY', 'YDA', 'YDF', 'YDN',
  'YDP', 'YDQ', 'YEG', 'YEK', 'YER', 'YEV', 'YFA', 'YFB', 'YFC', 'YFH', 'YFO', 'YFS',
  'YGB', 'YGH', 'YGK', 'YGL', 'YGO', 'YGP', 'YGQ', 'YGR', 'YGT', 'YGV', 'YGW', 'YGX',
  'YGZ', 'YHD', 'YHI', 'YHK', 'YHM', 'YHN', 'YHO', 'YHR', 'YHU', 'YHY', 'YHZ', 'YIF',
  'YIK', 'YIO', 'YIV', 'YJT', 'YKA', 'YKF', 'YKG', 'YKL', 'YKQ', 'YKU', 'YKX', 'YLC',
  'YLD', 'YLH', 'YLL', 'YLT', 'YLW', 'YMM', 'YMO', 'YMT', 'YNA', 'YNC', 'YND', 'YNE',
  'YNO', 'YNS', 'YOC', 'YOD', 'YOH', 'YOJ', 'YOO', 'YOP', 'YOW', 'YPC', 'YPE', 'YPH',
  'YPL', 'YPM', 'YPO', 'YPQ', 'YPR', 'YPW', 'YPX', 'YPY', 'YQA', 'YQB', 'YQD', 'YQG',
  'YQH', 'YQK', 'YQL', 'YQM', 'YQN', 'YQQ', 'YQR', 'YQT', 'YQU', 'YQV', 'YQW', 'YQX',
  'YQY', 'YQZ', 'YRB', 'YRL', 'YRT', 'YSB', 'YSF', 'YSJ', 'YSK', 'YSM', 'YSN', 'YSO',
  'YSP', 'YST', 'YSU', 'YSY', 'YTE', 'YTH', 'YTL', 'YTM', 'YTQ', 'YTS', 'YTZ', 'YUB',
  'YUD', 'YUL', 'YUT', 'YUX', 'YUY', 'YVB', 'YVC', 'YVM', 'YVO', 'YVP', 'YVQ', 'YVR',
  'YVT', 'YVV', 'YWG', 'YWK', 'YWL', 'YWP', 'YWY', 'YXC', 'YXD', 'YXE', 'YXH', 'YXJ',
  'YXK', 'YXL', 'YXN', 'YXP', 'YXR', 'YXS', 'YXT', 'YXU', 'YXX', 'YXY', 'YXZ', 'YYB',
  'YYC', 'YYD', 'YYE', 'YYF', 'YYG', 'YYH', 'YYJ', 'YYL', 'YYN', 'YYQ', 'YYR', 'YYT',
  'YYU', 'YYW', 'YYY', 'YYZ', 'YZF', 'YZG', 'YZP', 'YZR', 'YZS', 'YZT', 'YZV', 'YZW',
]);

export function isUsOrCanadaAirport(code?: string | null): boolean {
  if (!code) return false;
  return US_CA_AIRPORTS.has(code.trim().toUpperCase());
}

/**
 * Returns true when every resolved origin and destination airport belongs to
 * the United States, US territories, or Canada (where Google Flights native
 * "Exclude Basic Economy" filtering works reliably).
 */
export function isUsOrCanadaRoute(
  origin?: string | null,
  destination?: string | null
): boolean {
  const origins = resolveToAirportList(origin);
  const destinations = resolveToAirportList(destination);
  if (origins.length === 0 || destinations.length === 0) return false;
  return (
    origins.every((code) => US_CA_AIRPORTS.has(code)) &&
    destinations.every((code) => US_CA_AIRPORTS.has(code))
  );
}

export interface EffectiveBaggageInput {
  origin?: string | null;
  destination?: string | null;
  cabinClass?: string | null;
  fareTier?: string | null;
  passengers?: number | null;
  carryOnBags?: number | null;
  checkedBags?: number | null;
  estimateStandardWithBag?: number | boolean | null;
}

export interface EffectiveBaggageResolution {
  passengers: number;
  carryOnBags: number;
  explicitCheckedBags: number;
  effectiveCheckedBags: number;
  standardFareEstimated: boolean;
  isInternationalRoute: boolean;
}

/**
 * Resolves normalized passenger count, carry-on bags, and effective checked bags.
 *
 * When Cabin is Economy, Fare Tier is Standard, `estimateStandardWithBag` is enabled,
 * and `checkedBags === 0`:
 * - If native Basic Economy exclusion is unavailable (non-US/CA international route or
 *   `forceNativeBasicUnavailable` such as KAYAK-only / KAYAK failback), requests `1`
 *   checked bag per person as a Standard-fare proxy and sets `standardFareEstimated = true`.
 * - Whenever the user explicitly selects `1` or `2` checked bags, the proxy is automatically
 *   superseded (`standardFareEstimated = false`) so bags are never double-counted.
 */
export function resolveEffectiveBaggageForQuery(
  input: EffectiveBaggageInput,
  options?: { forceNativeBasicUnavailable?: boolean }
): EffectiveBaggageResolution {
  const passengers =
    typeof input.passengers === 'number' && Number.isInteger(input.passengers)
      ? Math.min(9, Math.max(1, input.passengers))
      : 1;
  const carryOnBags =
    typeof input.carryOnBags === 'number' && Number.isInteger(input.carryOnBags)
      ? Math.min(1, Math.max(0, input.carryOnBags))
      : 0;
  const explicitCheckedBags =
    typeof input.checkedBags === 'number' && Number.isInteger(input.checkedBags)
      ? Math.min(2, Math.max(0, input.checkedBags))
      : 0;

  const isEconomy = (input.cabinClass || 'economy').toLowerCase() === 'economy';
  const isStandard = (input.fareTier || 'Standard') === 'Standard';
  const estimationEnabled =
    input.estimateStandardWithBag === undefined || input.estimateStandardWithBag === null
      ? true
      : input.estimateStandardWithBag === 1 || input.estimateStandardWithBag === true;

  const isInternationalRoute = !isUsOrCanadaRoute(input.origin, input.destination);
  const nativeBasicUnavailable =
    Boolean(options?.forceNativeBasicUnavailable) || isInternationalRoute;

  const standardFareEstimated =
    isEconomy &&
    isStandard &&
    estimationEnabled &&
    explicitCheckedBags === 0 &&
    nativeBasicUnavailable;

  return {
    passengers,
    carryOnBags,
    explicitCheckedBags,
    effectiveCheckedBags: standardFareEstimated ? 1 : explicitCheckedBags,
    standardFareEstimated,
    isInternationalRoute,
  };
}

/**
 * True for Standard Economy searches where SearchApi cannot exclude Basic Economy fares and the
 * one-bag Standard fare estimate is not used in its place.
 */
export function isBasicUnfilteredOnSearchApi(flight: EffectiveBaggageInput): boolean {
  const baggage = resolveEffectiveBaggageForQuery(flight);
  return (
    (flight.cabinClass || 'economy') === 'economy' &&
    flight.fareTier === 'Standard' &&
    baggage.isInternationalRoute &&
    !baggage.standardFareEstimated
  );
}