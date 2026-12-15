import { DOCS_LINKS } from '@/utils/docsLinks';

export type GuideAccent = 'sky' | 'emerald' | 'amber' | 'purple';

export interface GuideActionLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface WorkflowSection {
  id: string;
  badge: string;
  title: string;
  summary: string;
  accent: GuideAccent;
  highlights: Array<{
    title: string;
    detail: string;
  }>;
  proTip: string;
  actions: GuideActionLink[];
}

export const WORKFLOW_SECTIONS: WorkflowSection[] = [
  {
    id: 'watching-routes-and-flights',
    badge: 'Watch',
    title: 'Watching Routes vs. Specific Flights & Multi-Leg Layovers',
    summary:
      'Start by choosing whether you are shopping an entire city pair or monitoring a specific nonstop or connecting itinerary.',
    accent: 'sky',
    highlights: [
      {
        title: 'Watching a Route, Flexible Dates & Ignoring Outliers',
        detail:
          'Monitors all eligible carriers across city pairs, Metro Area Codes (WAS, NYC, CHI), Regional Clusters (LAX+, DFW+), and optional one-way flexible date windows (±, +, or - 1 to 3 days) with side-by-side date comparison and 1-click date pinning. Ignore outlier flights in Price History to exclude them from alerts and charts.',
      },
      {
        title: 'Watching a Specific Flight or Pinning from a Route',
        detail:
          'Track a single flight or up to 4 connecting legs on one card, or use "Watch Specific Flight" on any watched route to show one flight\'s price upfront while continuing to monitor route alternatives (and revert to Route Watch anytime).',
      },
      {
        title: 'Cash, Manual & Points/Miles Modes',
        detail:
          'Automated cash checks pull live fares from your configured providers. Points/Miles and Manual Mode flights let you log observed fares and cash taxes/fees manually without consuming API quota.',
      },
    ],
    proTip:
      'Set your preferred default cabin class, fare tier, max stops, redeye filter, and airline inclusions/exclusions once in Settings → Search Preferences so every new flight inherits them automatically.',
    actions: [
      { label: 'Add a Flight', href: '/dashboard/flights/new' },
      { label: 'Search Preferences', href: '/settings/search-preferences' },
      { label: 'Route & Airport FAQs', href: '/help#airports-routes' },
    ],
  },
  {
    id: 'convert-to-booked-and-rebooking',
    badge: 'Book & Save',
    title: '1-Click Convert to Booked & Post-Purchase Rebooking Credits',
    summary:
      'When you buy a ticket, convert your watched flight in place to lock in your purchase benchmark and catch post-purchase fare drops.',
    accent: 'emerald',
    highlights: [
      {
        title: 'Preserve History & Separate Non-Fare Extras',
        detail:
          'Converting to Booked keeps every historical check intact, records your total receipt paid alongside optional non-fare extras (seats, priority boarding, bundles) so drop alerts benchmark strictly against net base airfare.',
      },
      {
        title: 'Rebooking Credit Alerts',
        detail:
          'Whenever the live fare drops below what you paid (by your configured $ or % threshold), FlightSentry alerts you via Discord, Slack, Generic Webhook, or SMTP email with direct History and Google Flights links.',
      },
      {
        title: 'Log Rebooks & Track Lifetime Savings',
        detail:
          'After rebooking with your airline for a travel credit or points refund, use "Log Rebook" to record the new lower price. Your original purchase price stays locked while FlightSentry tracks your cumulative Rebook Savings.',
      },
    ],
    proTip:
      'Keep "Also Monitor Route Alternatives" enabled when converting to Booked so you can see if a competing airline or nearby airport drops even lower than your booked flight.',
    actions: [
      { label: 'Open Dashboard', href: '/dashboard' },
      { label: 'Configure Alerts', href: '/settings/notifications' },
    ],
  },
  {
    id: 'multi-source-quota-pooling',
    badge: 'Data Sources',
    title: 'Multi-Source Quota Pooling & Query Routing Strategies',
    summary:
      'Combine self-hosted scraping with free-tier metered APIs so FlightSentry rotates quotas and fails over seamlessly.',
    accent: 'amber',
    highlights: [
      {
        title: 'OpenFareScraper + Metered APIs',
        detail:
          'Pair OpenFareScraper (rolling hourly/daily limits) with SerpAPI and/or SearchApi.io. Enable "Always run scraper first" to preserve metered API credits while keeping metered providers ready for automatic failover.',
      },
      {
        title: 'Three Routing Strategies',
        detail:
          'Choose Round-Robin (atomic SQLite rotation), Balanced Usage (routes to the provider with the lowest % quota consumed), or Exhaust Quota (uses your #1 ranked provider before falling over).',
      },
      {
        title: 'Isolated Scraper Cooldowns',
        detail:
          'If OpenFareScraper returns HTTP 429 (cooldown/rate limit) or HTTP 503 (remotely paused), FlightSentry immediately fails over to active metered APIs without tripping the 4–8h global circuit breaker.',
      },
    ],
    proTip:
      'Use the zero-quota "Test" buttons in Settings → Data Sources to verify API keys and OpenFareScraper version compatibility without spending search credits.',
    actions: [
      { label: 'Data Sources Settings', href: '/settings/data-sources' },
      { label: 'OpenFareScraper Setup', href: DOCS_LINKS.openFareScraperRepo, external: true },
      { label: 'Quota & Failover FAQs', href: '/help#data-sources-quotas' },
    ],
  },
  {
    id: 'smart-proximity-scheduling',
    badge: 'Scheduling',
    title: 'Smart Proximity Scheduling & Queue Cadences',
    summary:
      'Conserve API tokens automatically by checking distant trips infrequently and ramping up check frequency as departure approaches.',
    accent: 'sky',
    highlights: [
      {
        title: 'Three Departure Proximity Windows',
        detail:
          'Configure global cadences for Far Out (>90 days), Standard (14–90 days), and Final Stretch (<14 days). Setting any window to "Do not check (Paused)" keeps flights dormant until they enter the next active window.',
      },
      {
        title: 'Daily Check Start Time & Timezone',
        detail:
          'All check intervals anchor to your Daily Check Start Time in your container TZ timezone. Multi-day intervals run at that anchor time; sub-24h intervals cycle evenly from it with light jitter.',
      },
      {
        title: 'Per-Flight Overrides & Past Retention',
        detail:
          'Override cadences on individual high-priority flights, inspect the live queue in "Upcoming Scheduled Tasks", and automatically archive departed flights with optional retention cleanup.',
      },
    ],
    proTip:
      'Verify that your Docker container TZ environment variable matches your local timezone under Settings → General so daily check anchors and history day groupings align with your clock.',
    actions: [
      { label: 'Scheduling Settings', href: '/settings/scheduling' },
      { label: 'General & Timezone', href: '/settings/general' },
    ],
  },
  {
    id: 'email-scanner-and-review-queue',
    badge: 'Email Import',
    title: 'IMAP Email Scanner, .eml Import & the Review Queue',
    summary:
      'Automatically detect airline booking confirmations, rebooks, schedule changes, and cancellations—always staged for your approval first.',
    accent: 'purple',
    highlights: [
      {
        title: 'Privacy-First, New-Mail-Only IMAP Polling',
        detail:
          'Connect one or more IMAP inboxes with AES-256-GCM encrypted credentials. FlightSentry records each folder\'s UIDNEXT cursor on setup so historical mail is skipped, and parses raw email bodies strictly in memory.',
      },
      {
        title: '3-Tier Parser & Manual .eml Upload',
        detail:
          'Extracts itineraries via Schema.org JSON-LD/Microdata, .ics calendar attachments, and DOM-segmented heuristics (supporting forwarded emails and Points/Miles + taxes). You can also upload saved .eml files manually.',
      },
      {
        title: 'Human-in-the-Loop Review Queue',
        detail:
          'Every detected event waits in the Dashboard Email Queue where you can review, edit, approve, or deny it. Matching watched flights convert to Booked in place; matching booked flights detect rebooks and savings.',
      },
    ],
    proTip:
      'Set your App Base URL in Settings → Email Scanner so Discord, Slack, and SMTP alerts include clickable deep links directly to each queued item.',
    actions: [
      { label: 'Email Scanner Settings', href: '/settings/email-scanner' },
      { label: 'Open Email Queue', href: '/dashboard/email-queue' },
      { label: 'Email & Security FAQs', href: '/help#email-security' },
    ],
  },
];