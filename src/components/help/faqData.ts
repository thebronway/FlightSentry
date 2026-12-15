export type FaqCategoryId =
  | 'tracking-pricing'
  | 'airports-routes'
  | 'data-sources-quotas'
  | 'email-security';

export interface FaqCategory {
  id: FaqCategoryId;
  label: string;
  accent: 'sky' | 'emerald' | 'amber' | 'purple';
  description: string;
}

export interface FaqItem {
  id: string;
  category: FaqCategoryId;
  question: string;
  answer: string;
  details?: string[];
  keywords: string[];
  link?: {
    label: string;
    href: string;
  };
}

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: 'tracking-pricing',
    label: 'Tracking & Pricing',
    accent: 'sky',
    description: 'Points/Miles rules, Manual vs. Paused states, fare tiers, and currency behavior.',
  },
  {
    id: 'airports-routes',
    label: 'Airports, Routes & Auto-Detection',
    accent: 'emerald',
    description: 'Zero-quota flight lookups, metro co-locations, regional clusters, and route alternatives.',
  },
  {
    id: 'data-sources-quotas',
    label: 'Data Sources & Quotas',
    accent: 'amber',
    description: 'OpenFareScraper failover isolation, quota reset modes, and manual usage adjustments.',
  },
  {
    id: 'email-security',
    label: 'Email Scanner & Security',
    accent: 'purple',
    description: 'IMAP UIDNEXT privacy, 6-field parser gates, Passkeys over LAN, reverse proxies, and API keys.',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  // --- Tracking & Pricing ---
  {
    id: 'points-manual-only',
    category: 'tracking-pricing',
    question: 'Why are Points / Miles flights manual-only, and how do taxes & fees work?',
    answer:
      'Flight search APIs and Google Flights scrapers only index standard cash fares—they do not expose dynamic airline award charts or real-time mileage pricing. Because of this, Points / Miles flights automatically run in Manual Tracking Mode with automated polling disabled so they never waste your API quota.',
    details: [
      'Configure your loyalty programs (e.g., AAdvantage miles, TrueBlue points) under Settings → General, or use the generic PTS option.',
      'For Booked points flights, you can record cash Taxes & Fees separately in your instance fiat currency (e.g., $5.60 USD) alongside the points redeemed.',
      'Use "Log Manual Price Entry" or "Log Flight Rebook" from the Dashboard or History modal to track award price drops and points refunds.',
    ],
    keywords: ['points', 'miles', 'award', 'manual', 'taxes', 'fees', 'pts', 'loyalty'],
    link: { label: 'Manage Points Currencies', href: '/settings/general' },
  },
  {
    id: 'manual-vs-paused',
    category: 'tracking-pricing',
    question: 'What is the difference between Manual Mode and a Paused flight?',
    answer:
      'Both stop automated background price checks, but they serve different purposes. Manual Mode is a permanent tracking mode for flights you update by hand (such as Points/Miles or private/charter fares), whereas Paused is a temporary hold on an automated cash flight.',
    details: [
      'Manual Mode flights hide automated alert thresholds and cannot be resumed with the card Play button unless you edit the flight back to automated Cash mode.',
      'Paused flights retain their automated configuration and can be paused or resumed anytime with 1 click on the card or condensed row.',
      'Both Manual and Paused flights are still automatically archived to Past status once their departure date passes.',
    ],
    keywords: ['manual', 'paused', 'play', 'resume', 'automated', 'polling', 'stopped'],
  },
  {
    id: 'standard-vs-basic-economy',
    category: 'tracking-pricing',
    question: 'How does Standard (No Basic) vs. Basic Economy filtering work?',
    answer:
      'When Cabin Class is set to Economy and Fare Tier is set to Standard, FlightSentry passes the native "exclude basic economy" filter to SerpAPI, SearchApi.io, OpenFareScraper, and generated Google Flights deep links.',
    details: [
      'Selecting Basic / Unbundled includes restrictive Basic Economy fares in the lowest-price calculation.',
      'For Premium Economy, Business, and First Class, the exclude-basic flag is omitted automatically because Basic Economy only applies to Economy cabins.',
    ],
    keywords: ['basic economy', 'standard', 'fare tier', 'unbundled', 'cabin', 'google flights'],
    link: { label: 'Default Search Preferences', href: '/settings/search-preferences' },
  },
  {
    id: 'ignored-flights-and-watch-specific-flight',
    category: 'tracking-pricing',
    question: 'How does Ignoring a flight work, and how can I pin a specific flight from a watched route?',
    answer:
      'Clicking Ignore on a flight in Carrier Breakdown or Recorded Price Checks excludes that carrier and flight number (scoped to its departure airport on co-location searches) from current prices, drop/surge notifications, trend charts, and corridor metrics while preserving the check in Recorded Price Checks.',
    details: [
      'Expand the Ignored Flights section above Recorded Price Checks (or expand a check\'s flight list) anytime to view takeoff/landing times and restore ignored flights.',
      'To focus a watched route onto one flight without losing route monitoring, click "Watch" on any flight in Price History (or "Watch Flight" in the header) to switch the card to that flight while keeping "Also Monitor Route Alternatives" active.',
      'Unbooked Flight Watches can be switched back to a full Route Watch anytime via "Revert to Route" in the Price History header.',
    ],
    keywords: ['ignore', 'ignored', 'hide', 'restore', 'unignore', 'watch flight', 'pin', 'revert to route', 'co-location'],
  },
  {
    id: 'flexible-multi-date-windows',
    category: 'tracking-pricing',
    question: 'How do flexible multi-date departure windows work with OpenFareScraper vs. metered APIs?',
    answer:
      'One-way Route watches support flexible departure windows (±, +, or - 1 to 3 days — up to 7 dates) on a single card. OpenFareScraper sweeps all dates in one request (with ~3–6s anti-bot pacing between dates on Google Flights), while metered API failovers (SerpAPI and SearchApi.io) default to checking only your primary anchor date (1 credit) to protect your quota.',
    details: [
      'If you want SerpAPI or SearchApi.io failovers to sweep every date in the window (1 credit per date), enable "Allow Multi-Credit Flexible Date Failover on Metered APIs" under Settings → Data Sources.',
      'Open Price History to compare daily floor trends in "All Dates (Compare)", click any date pill to inspect that day\'s carriers and logs, or click "Pin This Date" to lock the watch to a single exact date.',
    ],
    keywords: ['flexible', 'flex', 'multi-date', 'dates', 'pin', 'window', 'credits', 'failover', 'jitter'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },
  {
    id: 'non-fare-extras-base-benchmark',
    category: 'tracking-pricing',
    question: 'How does "Non-Fare Extras Included" prevent false price-drop alerts on booked flights?',
    answer:
      'Flight search providers only return standard base airfare without optional checkout add-ons such as extra-legroom seats, advance seat selection, priority boarding, or fare bundles. Recording optional Non-Fare Extras deducts those add-ons from your receipt total (`Total Receipt − Extras`) so automated rebooking drop alerts compare live base fares strictly against the base airfare you actually paid.',
    details: [
      'When tracking 2+ adult passengers, you can enter your full group receipt total and total extras directly; FlightSentry normalizes the tracked base-fare benchmark per person automatically.',
      'Your full receipt total and extras deduction remain visible on a muted secondary line across flight cards, condensed table rows, and Price History.',
    ],
    keywords: ['extras', 'seat', 'ancillary', 'base fare', 'receipt', 'bundle', 'priority boarding', 'benchmark', 'paid'],
  },
  {
    id: 'currency-switch-no-fx',
    category: 'tracking-pricing',
    question: 'Why does switching Display Currency not convert historical prices?',
    answer:
      'FlightSentry stores recorded fares, baselines, and purchase prices as raw numeric values without applying foreign-exchange (FX) conversions. Changing your instance currency immediately updates the symbol displayed and tells upstream providers to return future quotes in the new currency.',
    details: [
      'Historical checks retain their original numbers so past audit records are never silently rewritten by fluctuating exchange rates.',
      'If you have active flights when switching currencies, the first live check in the new currency may trigger a false drop or surge alert due to the exchange-rate difference.',
    ],
    keywords: ['currency', 'usd', 'eur', 'gbp', 'fx', 'exchange rate', 'convert', 'history'],
    link: { label: 'Display Currency Settings', href: '/settings/general' },
  },

  // --- Airports, Routes & Auto-Detection ---
  {
    id: 'zero-quota-route-lookup',
    category: 'airports-routes',
    question: 'How does zero-quota route auto-detection work, and can I override "Potential Route Mismatch"?',
    answer:
      'When you enter a carrier and flight number, FlightSentry queries public keyless aviation databases (HexDB v2 and ADSBDB) without spending any of your flight-search API quota. Because public callsign databases are not 100% exhaustive, you can always enter or keep your own origin and destination.',
    details: [
      'Airlines frequently reuse flight numbers across seasonal routes, multi-leg flights, or newly launched city pairs, which can cause public schedules to lag behind.',
      'If a "Potential Route Mismatch" banner appears but your ticket matches the airports you typed, you can safely ignore the notice and save your entered airports.',
      'When a flight number operates multiple legs, FlightSentry displays clickable route pills so you can pick the exact leg you are flying.',
    ],
    keywords: ['hexdb', 'adsbdb', 'lookup', 'auto-detect', 'mismatch', 'potential route mismatch', 'seasonal', 'flight number'],
  },
  {
    id: 'metro-vs-regional-clusters',
    category: 'airports-routes',
    question: 'What is the difference between IATA Metro codes (WAS, NYC) and Regional Clusters (LAX+, DFW+)?',
    answer:
      'Official IATA Metropolitan Area Codes (like WAS, NYC, CHI, LON, PAR, TYO) are standardized 3-letter codes representing all commercial airports in a metro area. Regional Clusters (like LAX+, DFW+, MIA+, SFO+, IAH+) are multi-airport comma lists for metro regions that do not have a single official 3-letter IATA code.',
    details: [
      'FlightSentry automatically expands metro codes into their constituent physical airports (e.g., WAS → DCA, IAD, BWI) when querying upstream search providers.',
      'Hover over any highlighted cluster pill on the Dashboard or History modal to see the exact constituent airports included.',
    ],
    keywords: ['metro', 'co-location', 'colocation', 'was', 'nyc', 'lax+', 'dfw+', 'cluster', 'multi-airport'],
  },
  {
    id: 'single-airport-vs-route-alternatives',
    category: 'airports-routes',
    question: 'Why are Flight Number modes limited to a single airport unless Route Alternatives is enabled?',
    answer:
      'A specific flight number departs from one physical airport and arrives at one physical airport. Restricting Watching Flight and Booked Flight inputs to single 3-letter IATA codes prevents accidental metro-code mismatches when matching your exact flight.',
    details: [
      'Enable "Also Monitor Route Alternatives" on a watched or booked flight to unlock the Alternative Route Scope selector and expand competing-flight monitoring to the full metro area or regional cluster.',
      'Watching Route mode always supports single airports, official metro codes, and comma-separated regional lists.',
    ],
    keywords: ['single airport', 'route alternatives', 'dual tracking', 'flight number', 'corridor', 'scope'],
  },

  // --- Data Sources & Quotas ---
  {
    id: 'scraper-failover-circuit-breaker',
    category: 'data-sources-quotas',
    question: 'How do OpenFareScraper 429/503 cooldowns fail over without tripping the global circuit breaker?',
    answer:
      'OpenFareScraper manages its own rolling hourly/daily limits, remote pause state (HTTP 503), and anti-bot cooldowns (HTTP 429). FlightSentry isolates these responses from its global 4–8 hour circuit breaker so checks immediately fail over to your active metered APIs (SerpAPI or SearchApi.io).',
    details: [
      'The global 4–8 hour circuit breaker only triggers when a metered API provider returns HTTP 429 (Rate Limited).',
      'Pairing OpenFareScraper (with "Always run scraper first" enabled) alongside at least one metered API gives you free scraping by default with automatic backup during cooldowns.',
    ],
    keywords: ['openfarescraper', '429', '503', 'cooldown', 'circuit breaker', 'failover', 'rate limit', 'paused'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },
  {
    id: 'monthly-vs-onetime-quotas',
    category: 'data-sources-quotas',
    question: 'How do Monthly Recurring reset days vs. One-Time Credit pools work?',
    answer:
      'Each metered provider can be configured as either Monthly Recurring (e.g., SerpAPI\'s monthly allowance) or One-Time Credits (e.g., SearchApi.io\'s fixed free trial credits).',
    details: [
      'Monthly Recurring pools automatically reset to 0 on your chosen day of the month (1st–31st), clamping cleanly to the last day of shorter months like February.',
      'One-Time Credit pools never auto-reset, ensuring FlightSentry stops querying that provider once its fixed allowance is exhausted.',
    ],
    keywords: ['quota', 'monthly', 'one-time', 'reset day', 'serpapi', 'searchapi', 'credits'],
    link: { label: 'Configure Quotas', href: '/settings/data-sources' },
  },
  {
    id: 'manual-quota-adjustments',
    category: 'data-sources-quotas',
    question: 'When should I use Manual Quota Adjustments on a metered provider?',
    answer:
      'If you also use your SerpAPI or SearchApi.io key outside of FlightSentry (or started mid-month with some credits already spent), you can set the exact "Queries Used" count or click "Log +1 Query" in Settings → Data Sources.',
    details: [
      'Manual adjustments immediately update the Dashboard Quota Ribbon and record a "Manual" audit entry in that provider\'s Query Logs.',
      'Note: Clicking the "Test" button on SerpAPI or SearchApi.io uses their zero-quota account endpoint and does not increment your search usage.',
    ],
    keywords: ['manual', 'quota', 'adjust', 'queries used', 'log +1', 'test'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },

  // --- Email Scanner & Security ---
  {
    id: 'imap-uidnext-and-privacy',
    category: 'email-security',
    question: 'Why does the IMAP Email Scanner skip older emails, and are my emails stored on disk?',
    answer:
      'When you add an IMAP account, FlightSentry probes the folder and records its current UIDNEXT cursor so only newly arriving emails are scanned. Raw email bodies are parsed strictly in memory and are never written to disk or stored in SQLite.',
    details: [
      'Skipping historical mail prevents flooding your Review Queue with years of past travel receipts.',
      'If you want to import an older booking confirmation, save it as an .eml file and upload it via Settings → Email Scanner → Manual .eml File Import.',
      'IMAP passwords are encrypted at rest using AES-256-GCM.',
    ],
    keywords: ['imap', 'uidnext', 'historical', 'privacy', 'memory', 'eml', 'encrypted', 'email'],
    link: { label: 'Email Scanner Settings', href: '/settings/email-scanner' },
  },
  {
    id: 'email-six-field-completeness',
    category: 'email-security',
    question: 'Why was an airline email skipped by the Email Scanner?',
    answer:
      'To keep your Review Queue free of marketing promos and false positives, FlightSentry enforces strict sender and completeness gates before staging any email event.',
    details: [
      'Heuristic parsing only runs on recognized US/international airline and OTA domains (unless the email contains structured Schema.org FlightReservation markup or an .ics calendar attachment).',
      'Every extracted event must pass a 6-field completeness gate: Origin, Destination, Departure Date, Airline, Flight Number, and PNR (Price is optional).',
      'Check the "Recent Scan Audit Trail" table in Settings → Email Scanner to see the exact reason any message was queued, marked duplicate, or skipped.',
    ],
    keywords: ['skipped', 'email', '6-field', 'completeness', 'ota', 'sender', 'audit', 'parser'],
    link: { label: 'View Scan Audit Trail', href: '/settings/email-scanner' },
  },
  {
    id: 'passkeys-https-lan-ip',
    category: 'email-security',
    question: 'Why do WebAuthn Passkeys reject raw LAN IP addresses (e.g., http://192.168.x.x)?',
    answer:
      'The browser WebAuthn specification strictly prohibits passkey registration and sign-in on raw IP addresses (even over HTTPS) and on plain HTTP origins other than localhost.',
    details: [
      'To use Touch ID, Face ID, YubiKeys, or password-manager passkeys, access FlightSentry via https://<your-domain> (such as a reverse proxy with TLS, a .local mDNS hostname, or Tailscale MagicDNS) or http://localhost.',
      'Username and password sign-in continues to work normally over plain HTTP LAN IPs.',
    ],
    keywords: ['passkey', 'webauthn', 'https', 'lan', 'ip', '192.168', 'localhost', 'touch id', 'yubikey'],
    link: { label: 'Security Settings', href: '/settings/security' },
  },
  {
    id: 'trust-proxy-env',
    category: 'email-security',
    question: 'When should I enable TRUST_PROXY=true in my container environment?',
    answer:
      'Set TRUST_PROXY=true in your Docker environment only when FlightSentry is running behind a trusted reverse proxy (such as Nginx, Caddy, Traefik, or Cloudflare Tunnel) that sets X-Forwarded-For, X-Forwarded-Host, and X-Forwarded-Proto headers.',
    details: [
      'By default, TRUST_PROXY is false so untrusted direct clients cannot spoof forwarded headers to bypass login rate limits or manipulate WebAuthn Relying Party host resolution.',
      'When behind a reverse proxy, enabling TRUST_PROXY=true ensures accurate client IP rate limiting, secure session cookies, and proper Passkey domain detection.',
    ],
    keywords: ['trust_proxy', 'reverse proxy', 'nginx', 'caddy', 'traefik', 'x-forwarded', 'docker', 'env'],
  },
  {
    id: 'scoped-public-api-keys',
    category: 'email-security',
    question: 'How do scoped /api/v1/* API keys work?',
    answer:
      'Public API keys (prefixed fss_live_...) authenticate external integrations—such as Home Assistant, Homepage, TRMNL, n8n, or Apple Shortcuts—against /api/v1/* endpoints via Authorization: Bearer <key> or X-API-Key.',
    details: [
      'Keys are always required for /api/v1/* even when browser login is disabled, and cannot be used to access internal /api/* web UI routes.',
      'Choose the lowest scope needed: read (widgets & status), write (create/update/check flights & approve email queue), or admin (destructive past-flight cleanup).',
      'FlightSentry stores only a SHA-256 hash of each key, enforces per-key sliding-window rate limits (default 120 req/min), and lets you revoke keys immediately.',
    ],
    keywords: ['api key', 'fss_live', 'v1', 'scope', 'read', 'write', 'admin', 'bearer', 'rate limit', 'home assistant'],
    link: { label: 'Open Public API Reference', href: '/api-docs' },
  },
];