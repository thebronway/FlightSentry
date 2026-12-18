import { addDaysToIsoDate } from '@/utils/flexDates';
import { OfsSuiteMode, OfsSuiteModeMeta, OfsTestCaseInput } from './types';

export const OFS_SUITE_MODES: readonly OfsSuiteModeMeta[] = [
  {
    id: 'smoke',
    label: 'Quick Smoke (3 Queries)',
    shortLabel: 'Smoke (3)',
    queryCount: 3,
    estimatedDuration: '~1–2 min',
    description:
      'Fast post-upgrade sanity check: US Google Flights one-way, International KAYAK + Standard bag proxy, and Metro Co-Location Round-Trip.',
  },
  {
    id: 'standard',
    label: 'Standard (6 Queries)',
    shortLabel: 'Standard (6)',
    queryCount: 6,
    estimatedDuration: '~2–4 min',
    description:
      'Intermediate tier 1: Smoke suite plus 2-Adult + Carry-On/Checked Bag scaling, ±1d Flexible Multi-Date window, and Dual-Tracked Specific Flight.',
  },
  {
    id: 'extended',
    label: 'Extended (10 Queries)',
    shortLabel: 'Extended (10)',
    queryCount: 10,
    estimatedDuration: '~4–7 min',
    description:
      'Intermediate tier 2: Standard suite plus explicit Google & KAYAK engine pins, Basic Economy tier, Carrier/Stop filters, and Business Class.',
  },
  {
    id: 'full',
    label: 'Full Matrix (16 Queries)',
    shortLabel: 'Full (16)',
    queryCount: 16,
    estimatedDuration: '~7–13 min',
    description:
      'Comprehensive regression across all 4 cabin classes, 25-carrier alliance cap guard, EUR + 2 checked bags, +2d directional flex, paired RT flight, and multi-leg legs[].',
  },
] as const;

const TIER_RANK: Record<OfsSuiteMode, number> = {
  smoke: 1,
  standard: 2,
  extended: 3,
  full: 4,
};

export function buildOfsPresetCatalog(anchorDate: string): OfsTestCaseInput[] {
  const d0 = anchorDate;
  const d2 = addDaysToIsoDate(anchorDate, 2);
  const d4 = addDaysToIsoDate(anchorDate, 4);
  const d7 = addDaysToIsoDate(anchorDate, 7);
  const d10 = addDaysToIsoDate(anchorDate, 10);
  const d14 = addDaysToIsoDate(anchorDate, 14);

  return [
    // --- TIER 1: SMOKE (3 QUERIES) ---
    {
      id: 'us-oneway-google',
      title: 'US Domestic One-Way Route (Standard Economy)',
      category: 'Core Routing · Google US/CA',
      description:
        'Verifies US domestic route scraping, native Exclude Basic Economy enforcement, and baseline itinerary parsing.',
      tier: 'smoke',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'JFK',
      destination: 'LAX',
      departureDate: d0,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: true,
      expectations: {
        expectZeroBasicDegradation: true,
      },
    },
    {
      id: 'intl-oneway-kayak-proxy',
      title: 'International One-Way + Standard Bag Proxy',
      category: 'Core Routing · International / KAYAK',
      description:
        'Verifies international route routing and +1 checked-bag Standard-fare estimation when native Basic Economy exclusion is unavailable.',
      tier: 'smoke',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: d2,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: true,
      expectations: {
        expectStandardBagProxy: true,
      },
    },
    {
      id: 'roundtrip-metro-route',
      title: 'Metro Co-Location Round-Trip Route (WAS ⇄ CHI)',
      category: 'Round-Trip & Co-Locations',
      description:
        'Expands WAS (DCA, IAD, BWI) and CHI (ORD, MDW) multi-airport arrays and verifies paired returnSlice round-trip pricing.',
      tier: 'smoke',
      searchMode: 'Route',
      tripType: 'round_trip',
      origin: 'WAS',
      destination: 'CHI',
      departureDate: d4,
      returnDate: addDaysToIsoDate(d4, 5),
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: true,
      expectations: {
        expectRoundTripSlice: true,
      },
    },

    // --- TIER 2: STANDARD (+3 = 6 QUERIES) ---
    {
      id: 'pax-baggage-scaling',
      title: '2 Adults + 1 Carry-On + 1 Checked Bag Normalization',
      category: 'Travelers & Baggage',
      description:
        'Verifies multi-passenger seat-bucket querying, carry-on & checked bag filters, and per-person price vs. totalPrice group math.',
      tier: 'standard',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'ATL',
      destination: 'DEN',
      departureDate: d4,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 2,
      carryOnBags: 1,
      checkedBags: 1,
      estimateStandardWithBag: true,
      expectations: {
        expectPassengerScaling: 2,
      },
    },
    {
      id: 'flex-window-pm1',
      title: 'Flexible Multi-Date Window (±1 Day · 3 Dates)',
      category: 'Flexible Dates',
      description:
        'Sweeps 3 departure dates in a single OFS request and verifies requestedDates[], navigationsRun, jitterMs, and multi-date itinerary tagging.',
      tier: 'standard',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'TPA',
      destination: 'NYC',
      departureDate: d7,
      departureFlexDays: 1,
      departureFlexDirection: 'both',
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: true,
      expectations: {
        expectMultiDateCount: 3,
      },
    },
    {
      id: 'specific-flight-dual',
      title: 'Specific Flight + Route Alternatives (Dual-Tracking)',
      category: 'Flight Matching',
      description:
        'Tracks flagship AA 1 (JFK → LAX) with monitorRouteAlternatives enabled, verifying targeted follow-up fallback and competing route capture.',
      tier: 'standard',
      searchMode: 'FlightNumber',
      tripType: 'one_way',
      origin: 'JFK',
      destination: 'LAX',
      departureDate: d0,
      airline: 'AA',
      flightNumber: '1',
      monitorRouteAlternatives: true,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: true,
      expectations: {
        allowSoldOutAsWarn: true,
      },
    },

    // --- TIER 3: EXTENDED (+4 = 10 QUERIES) ---
    {
      id: 'pin-google-basic',
      title: 'Pinned Google Flights Engine + Basic Economy Tier',
      category: 'Engine Pinning · Google',
      description:
        'Explicitly pins provider="google" with fareTier="Basic" on ORD → LAS to verify direct Google engine execution and unbundled fare parsing.',
      tier: 'extended',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'ORD',
      destination: 'LAS',
      departureDate: d7,
      cabinClass: 'economy',
      fareTier: 'Basic Economy',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: false,
      providerOverride: 'google',
      expectations: {
        expectedEngine: 'google',
        expectZeroBasicDegradation: true,
      },
    },
    {
      id: 'pin-kayak-provenance',
      title: 'Pinned KAYAK Engine + Seller Provenance & Codeshares',
      category: 'Engine Pinning · KAYAK',
      description:
        'Explicitly pins provider="kayak" on BOS → MIA to verify KAYAK Chromium execution, bookingProvider / tier provenance, and codeshare arrays.',
      tier: 'extended',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'BOS',
      destination: 'MIA',
      departureDate: d7,
      cabinClass: 'economy',
      fareTier: 'Basic Economy',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      estimateStandardWithBag: false,
      providerOverride: 'kayak',
      expectations: {
        expectedEngine: 'kayak',
        expectProvenanceOrCodeshares: true,
      },
    },
    {
      id: 'carrier-and-stops-filter',
      title: 'Carrier Inclusions/Exclusions + Max 1 Stop Filter',
      category: 'Search Filters',
      description:
        'Queries DCA → DFW with includedAirlines="AA,DL", excludedAirlines="NK,F9", and maxStops=1, asserting strict filter compliance.',
      tier: 'extended',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'DFW',
      departureDate: d10,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      maxStops: 1,
      includedAirlines: 'AA,DL',
      excludedAirlines: 'NK,F9',
      expectations: {
        expectMaxStops: 1,
        expectAllowedCarriers: ['AA', 'DL'],
        expectExcludedCarriers: ['NK', 'F9'],
      },
    },
    {
      id: 'cabin-business-transcon',
      title: 'Business Class Cabin (EWR → SFO)',
      category: 'Premium Cabins',
      description:
        'Verifies Business Class cabin parameter encoding and premium fare extraction on a transcontinental corridor.',
      tier: 'extended',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'EWR',
      destination: 'SFO',
      departureDate: d10,
      cabinClass: 'business',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      expectations: {
        expectZeroBasicDegradation: true,
      },
    },

    // --- TIER 4: FULL MATRIX (+6 = 16 QUERIES) ---
    {
      id: 'cabin-premium-economy',
      title: 'Premium Economy Cabin (JFK → LHR)',
      category: 'Premium Cabins',
      description:
        'Verifies Premium Economy cabin encoding across long-haul transatlantic inventory with dedicated Premium Economy cabins.',
      tier: 'full',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'JFK',
      destination: 'LHR',
      departureDate: d10,
      cabinClass: 'premium_economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      expectations: {
        expectZeroBasicDegradation: true,
      },
    },
    {
      id: 'cabin-first-class',
      title: 'First Class Cabin (DFW → LAX)',
      category: 'Premium Cabins',
      description:
        'Verifies First Class cabin parameter mapping and domestic First Class pricing.',
      tier: 'full',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DFW',
      destination: 'LAX',
      departureDate: d10,
      cabinClass: 'first',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      expectations: {
        expectZeroBasicDegradation: true,
      },
    },
    {
      id: 'alliance-20cap-guard',
      title: '25-Carrier Star Alliance Filter (20-Item OpenAPI Cap Guard)',
      category: 'Alliance & Schema Guards',
      description:
        'Expands STAR_ALLIANCE (25 carriers) on IAD → FRA, confirming FlightSentry avoids HTTP 400 (maxItems: 20) and filters post-scrape.',
      tier: 'full',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'IAD',
      destination: 'FRA',
      departureDate: d14,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      includedAirlines: 'STAR_ALLIANCE',
      expectations: {
        expectAllowedCarriers: [
          'UA', 'AC', 'LH', 'SQ', 'NH', 'TK', 'LX', 'OS', 'TP', 'AV', 'CM', 'NZ', 'BR',
          'OZ', 'A3', 'SN', 'LO', 'ET', 'AI', 'SA', 'TG', 'MS', 'OU', 'CA', 'ZH',
        ],
      },
    },
    {
      id: 'euro-2checked-bags',
      title: 'EUR Currency + 2 Checked Bags (CDG → FCO)',
      category: 'Localization & Max Baggage',
      description:
        'Tests non-USD currency localization (EUR) combined with the maximum 2 checked bags per passenger on an intra-European route.',
      tier: 'full',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'CDG',
      destination: 'FCO',
      departureDate: d14,
      cabinClass: 'economy',
      fareTier: 'Standard',
      currency: 'EUR',
      passengers: 1,
      carryOnBags: 1,
      checkedBags: 2,
      expectations: {
        expectCurrency: 'EUR',
      },
    },
    {
      id: 'flex-directional-after2',
      title: 'Directional Flex Window (+2 Days · 3 Forward Dates)',
      category: 'Flexible Dates',
      description:
        'Sweeps anchor date, +1d, and +2d on DEN → SEA using directional "after" expansion.',
      tier: 'full',
      searchMode: 'Route',
      tripType: 'one_way',
      origin: 'DEN',
      destination: 'SEA',
      departureDate: d14,
      departureFlexDays: 2,
      departureFlexDirection: 'after',
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      expectations: {
        expectMultiDateCount: 3,
      },
    },
    {
      id: 'roundtrip-and-legs-contract',
      title: 'Multi-Leg Connecting Contract (legs[] Serialization)',
      category: 'Multi-Leg & Paired Flights',
      description:
        'Validates ScrapeLegInput[] serialization (stripping client-only fields) and multi-segment matching on DCA → ATL → MCO.',
      tier: 'full',
      searchMode: 'FlightNumber',
      tripType: 'one_way',
      origin: 'DCA',
      destination: 'MCO',
      departureDate: d10,
      airline: 'DL',
      flightNumber: '383',
      legs: [
        { airline: 'DL', flightNumber: '383', origin: 'DCA', destination: 'ATL' },
        { airline: 'DL', flightNumber: '1485', origin: 'ATL', destination: 'MCO' },
      ],
      monitorRouteAlternatives: false,
      cabinClass: 'economy',
      fareTier: 'Standard',
      passengers: 1,
      carryOnBags: 0,
      checkedBags: 0,
      expectations: {
        allowSoldOutAsWarn: true,
      },
    },
  ];
}

export function getOfsPresetsForMode(
  mode: OfsSuiteMode,
  anchorDate: string
): OfsTestCaseInput[] {
  const maxRank = TIER_RANK[mode] ?? 1;
  return buildOfsPresetCatalog(anchorDate).filter((item) => TIER_RANK[item.tier] <= maxRank);
}