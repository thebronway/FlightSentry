export type CapabilityProviderKey = 'openfarescraper' | 'searchapi' | 'serpapi';

export interface CapabilitySummaryPill {
  label: string;
  tone: 'positive' | 'warning' | 'info';
}

export interface CapabilityBullet {
  title: string;
  detail: string;
}

export interface ProviderCapabilityProfile {
  summaryPills: CapabilitySummaryPill[];
  supported: CapabilityBullet[];
  limitations: CapabilityBullet[];
}

export const PROVIDER_CAPABILITIES: Record<CapabilityProviderKey, ProviderCapabilityProfile> = {
  openfarescraper: {
    summaryPills: [
      { label: 'Dual Engine (Google + KAYAK)', tone: 'info' },
      { label: 'Carry-On & Checked Bags', tone: 'positive' },
      { label: 'Anti-Bot Pacing Delays', tone: 'warning' },
    ],
    supported: [
      {
        title: 'Dual-Engine Routing & Automatic Failback',
        detail:
          'Routes US/Canada searches to Google Flights (native Exclude Basic Economy) and international routes to KAYAK, failing back automatically when one engine enters cooldown.',
      },
      {
        title: 'Full Baggage & Multi-Passenger Normalization',
        detail:
          'Supports carry-on and checked bag filters with per-person fare normalization, codeshare deduplication, and seller provenance (Airline vs. OTA).',
      },
      {
        title: 'Single-Request Round-Trip & Flexible Date Windows',
        detail:
          'Executes paired round-trips and one-way multi-date windows in a single API call without consuming metered API credits.',
      },
    ],
    limitations: [
      {
        title: 'Anti-Bot Pacing & Queue Latency',
        detail:
          'Uses a serial Chromium worker with randomized inter-request jitter and settle delays; multi-navigation or queued scrapes can take 30–120+ seconds.',
      },
      {
        title: 'KAYAK Basic Economy Exclusion Gap',
        detail:
          'KAYAK has no native Basic Economy exclusion toggle; when KAYAK serves a Standard Economy watch, FlightSentry flags the check as degraded and suppresses false drop alerts.',
      },
      {
        title: 'Rolling Hourly / Daily Caps & Cooldowns',
        detail:
          'Enforces rolling hourly and daily limits plus per-engine anti-bot cooldowns; pair with a metered API for uninterrupted failover.',
      },
    ],
  },
  searchapi: {
    summaryPills: [
      { label: 'Carry-On & Checked Bags', tone: 'positive' },
      { label: '2 Credits / Specific Round-Trip', tone: 'warning' },
      { label: 'Multi-Credit Flex Dates', tone: 'warning' },
    ],
    supported: [
      {
        title: 'Native Basic Economy Exclusion',
        detail:
          'Enforces Standard (No Basic) Economy filtering natively on supported Google Flights routes with fast sub-5-second responses.',
      },
      {
        title: 'Carry-On & Checked Baggage Filtering',
        detail:
          'Supports both carry-on and checked bag parameters natively on Google Flights queries.',
      },
      {
        title: 'High Reliability & Zero Local Browser Overhead',
        detail:
          'Managed API with no headless Chromium footprint or residential IP sensitivity; ideal as a primary or failover source.',
      },
    ],
    limitations: [
      {
        title: '2 Credits for Specific Round-Trip Matches',
        detail:
          'Matching an exact outbound + return flight requires a two-step outbound-token and return-leg lookup, consuming 2 search credits.',
      },
      {
        title: 'Multi-Credit Flexible Date Sweeps',
        detail:
          'Each flexible departure date requires a separate upstream API request (up to 7 credits if multi-credit flex failover is enabled).',
      },
    ],
  },
  serpapi: {
    summaryPills: [
      { label: 'No Checked-Bag Filter', tone: 'warning' },
      { label: '2 Credits / Specific Round-Trip', tone: 'warning' },
      { label: 'Multi-Credit Flex Dates', tone: 'warning' },
    ],
    supported: [
      {
        title: 'Native Basic Economy & Carry-On Filtering',
        detail:
          'Excludes Basic Economy on routes within the US and Canada, and supports carry-on bag filtering with fast API latency.',
      },
      {
        title: 'Monthly Recurring Free Tier',
        detail:
          'Provides a recurring monthly free allowance (250 searches/month) that resets automatically on your configured reset day.',
      },
      {
        title: 'Stable Failover Partner',
        detail:
          'Managed Google Flights endpoint ideal for backing up OpenFareScraper during cooldowns or rolling quota exhaustion.',
      },
    ],
    limitations: [
      {
        title: 'Basic Economy Exclusion Is US & Canada Only',
        detail:
          'On all other routes, Standard Economy checks are flagged because Basic fares may be included. Drop alerts are held back unless the starting price had the same limitation.',
      },
      {
        title: 'No Checked-Bag Filter Parameter',
        detail:
          'SerpAPI does not expose a checked-bag filter; checks requesting checked bags are flagged as degraded and drop alerts are suppressed against filtered baselines.',
      },
      {
        title: '2 Credits for Specific Round-Trip Matches',
        detail:
          'Matching an exact outbound + return flight requires a two-step outbound-token and return-leg lookup, consuming 2 search credits.',
      },
      {
        title: 'Multi-Credit Flexible Date Sweeps',
        detail:
          'Each flexible departure date requires a separate upstream API request (up to 7 credits if multi-credit flex failover is enabled).',
      },
    ],
  },
};