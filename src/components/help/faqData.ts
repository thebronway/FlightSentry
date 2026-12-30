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
    description: 'Points and miles, pausing, fare types, extras and currency.',
  },
  {
    id: 'airports-routes',
    label: 'Airports, Routes & Auto-Detection',
    accent: 'emerald',
    description: 'Flight number lookup, city codes and nearby airports.',
  },
  {
    id: 'data-sources-quotas',
    label: 'Data Sources & Quotas',
    accent: 'amber',
    description: 'Backup sources, search limits and usage counts.',
  },
  {
    id: 'email-security',
    label: 'Email Scanner & Security',
    accent: 'purple',
    description: 'Email import, passkeys, reverse proxies and API keys.',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  // --- Tracking & Pricing ---
  {
    id: 'points-manual-only',
    category: 'tracking-pricing',
    question: 'Why do I have to enter points and miles prices myself?',
    answer:
      'Flight search services only show cash fares, not award prices. FlightSentry therefore never checks points flights automatically, and they use none of your search quota.',
    details: [
      'Add your programs, such as AAdvantage miles, in Settings → General. You can also use the generic PTS option.',
      'For booked flights, you can record the cash taxes and fees separately from the points.',
      'When an award price changes, log the new price from the Dashboard or Price History.',
    ],
    keywords: ['points', 'miles', 'award', 'manual', 'taxes', 'fees', 'pts', 'loyalty'],
    link: { label: 'Manage Points Currencies', href: '/settings/general' },
  },
  {
    id: 'manual-vs-paused',
    category: 'tracking-pricing',
    question: 'What is the difference between Manual and Paused?',
    answer:
      'Manual is for flights whose prices you always enter yourself. Paused is a temporary stop for a flight that FlightSentry normally checks.',
    details: [
      'You can resume a paused flight with one click, and its settings are kept.',
      'To get automatic checks on a manual flight, edit it and switch it to a cash fare.',
      'Both kinds move to Past after the departure date.',
    ],
    keywords: ['manual', 'paused', 'play', 'resume', 'automated', 'polling', 'stopped'],
  },
  {
    id: 'standard-vs-basic-economy',
    category: 'tracking-pricing',
    question: 'How do I leave out Basic Economy fares?',
    answer:
      'Choose Economy as the cabin and Standard as the fare type. FlightSentry then asks your data sources to leave out Basic Economy.',
    details: [
      'Choose Basic to include those cheaper, more restricted fares.',
      'This setting only matters in Economy. Other cabins have no Basic fares.',
      'Some sources cannot filter every route. FlightSentry marks a price when a filter could not be applied.',
    ],
    keywords: ['basic economy', 'standard', 'fare tier', 'unbundled', 'cabin', 'google flights'],
    link: { label: 'Default Search Preferences', href: '/settings/search-preferences' },
  },
  {
    id: 'ignored-flights-and-watch-specific-flight',
    category: 'tracking-pricing',
    question: 'How do I ignore a flight, or focus on just one?',
    answer:
      'In Price History, select Ignore on any flight you do not want. It stops affecting prices, alerts and charts, and you can restore it anytime.',
    details: [
      'To focus on one flight, select "Watch" next to it. FlightSentry can keep watching the rest of the route.',
      'If you already bought it, select "Booked" instead and enter what you paid.',
      'To go back to the whole route, select "Revert to Route" in Price History. This works until you mark the flight as booked.',
    ],
    keywords: ['ignore', 'ignored', 'hide', 'restore', 'unignore', 'watch flight', 'pin', 'revert to route', 'co-location'],
  },
  {
    id: 'renumbered-cancelled-flights',
    category: 'tracking-pricing',
    question: 'What happens when an airline renumbers, retimes or cancels my flight?',
    answer:
      'If your flight is missing from the full Google Flights list for 2 checks in a row, FlightSentry adds it to your Inbox instead of reporting it as sold out.',
    details: [
      'If a flight at nearly the same time appears, FlightSentry suggests it as the likely replacement. Select "Switch" to keep tracking it. Price history is kept.',
      'For a booked flight, FlightSentry also tells you when the times change. A schedule change may let you change or cancel for free.',
      'If a flight you ignored on a route watch is renumbered, FlightSentry ignores the new number too. You can undo this in Price History.',
      'This needs OpenFareScraper and "Monitor alternatives" turned on, because only then does the check see every flight on the route.',
    ],
    keywords: ['renumbered', 'cancelled', 'canceled', 'schedule change', 'retimed', 'not listed', 'sold out', 'inbox'],
  },
  {
    id: 'undo-inbox-item',
    category: 'tracking-pricing',
    question: 'Can I undo something I did in the Inbox?',
    answer:
      'Yes. Open "Inbox History" at the bottom of the Inbox and select "Undo". The item returns to the Inbox, where you can handle it a different way.',
    details: [
      'Inbox History lists items you handled in the last 30 days.',
      'If you switched flights or applied an email, Undo also restores the flight\'s earlier values.',
      'If the email added a new flight, Undo deletes that flight and its price history. FlightSentry asks you to confirm first.',
      'A deleted flight cannot be restored. Undo is also unavailable if you changed the same flight details afterwards or the flight is in the past.',
    ],
    keywords: ['undo', 'inbox', 'inbox history', 'denied', 'dismissed', 'mistake', 'restore', 'switch back'],
    link: { label: 'Open Inbox', href: '/dashboard/inbox' },
  },
  {
    id: 'choose-alerts-per-channel',
    category: 'tracking-pricing',
    question: 'Which alerts does each channel receive?',
    answer:
      'You choose. Turn on a channel under Settings → Notifications, then pick its alerts. Everything is on at first except Regular Updates.',
    details: [
      'Backup Source in Use tells you when checks start using backup credits, when 20% of the credits are left, and when they run out.',
      'OpenFareScraper Problems tells you when it cannot be reached for about 15 minutes, or when every search engine it can use is blocked for 30 minutes.',
      'If a backup takes over because of a problem, you get one alert instead of two.',
      'Update alerts need the GitHub update check, which you can turn on under Settings → General.',
    ],
    keywords: ['notifications', 'alerts', 'discord', 'slack', 'webhook', 'email', 'backup', 'credits', 'security', 'updates'],
    link: { label: 'Notification Settings', href: '/settings/notifications' },
  },
  {
    id: 'alerts-without-links',
    category: 'tracking-pricing',
    question: 'Why do my alerts not link to FlightSentry?',
    answer:
      'FlightSentry does not know the address you open it at. Enter it as the App Base URL in Settings → Email Scanner.',
    details: [
      'The address applies to all alerts, even if you do not use the Email Scanner.',
      'Links to Google Flights and KAYAK work without it.',
    ],
    keywords: ['alerts', 'links', 'app base url', 'address', 'localhost', 'notifications', 'email'],
    link: { label: 'Email Scanner Settings', href: '/settings/email-scanner' },
  },
  {
    id: 'flexible-multi-date-windows',
    category: 'tracking-pricing',
    question: 'Can I check several departure dates at once?',
    answer:
      'Yes, for one-way routes. You can include up to 3 days before and after your date, for up to 7 dates on one card.',
    details: [
      'OpenFareScraper checks every date in one request.',
      'SerpAPI and SearchApi.io check only your main date by default, because each extra date uses another credit. You can change this in Settings → Data Sources.',
      'In Price History, compare all the dates, or select "Pin This Date" to keep just one.',
    ],
    keywords: ['flexible', 'flex', 'multi-date', 'dates', 'pin', 'window', 'credits', 'failover', 'jitter'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },
  {
    id: 'non-fare-extras-base-benchmark',
    category: 'tracking-pricing',
    question: 'Why should I enter extras such as seats and bags separately?',
    answer:
      'Data sources only report the basic fare. If your total includes extras such as seat selection, the fare will always look cheaper than what you paid, and you will get false alerts.',
    details: [
      'Enter your full total and the cost of the extras. FlightSentry subtracts the extras and compares fares with the rest.',
      'For two or more travelers, you can enter the group total. FlightSentry works out the price per person.',
      'Your full total still appears on the flight.',
    ],
    keywords: ['extras', 'seat', 'ancillary', 'base fare', 'receipt', 'bundle', 'priority boarding', 'benchmark', 'paid'],
  },
  {
    id: 'currency-switch-no-fx',
    category: 'tracking-pricing',
    question: 'Why are my old prices not converted when I change currency?',
    answer:
      'FlightSentry does not convert between currencies. New prices arrive in the new currency, but older prices keep their original numbers and only the symbol changes.',
    details: [
      'The first check after a switch may send a false alert, because it compares prices in two currencies.',
    ],
    keywords: ['currency', 'usd', 'eur', 'gbp', 'fx', 'exchange rate', 'convert', 'history'],
    link: { label: 'Display Currency Settings', href: '/settings/general' },
  },

  // --- Airports, Routes & Auto-Detection ---
  {
    id: 'zero-quota-route-lookup',
    category: 'airports-routes',
    question: 'How does FlightSentry know the route for my flight number?',
    answer:
      'It looks the flight up in free public databases (HexDB and ADSBDB). This does not use your search quota.',
    details: [
      'These databases can be out of date, because airlines reuse flight numbers.',
      'If you see "Potential Route Mismatch" but your ticket matches what you entered, you can ignore the message and save.',
      'If the flight has several legs, pick the one you are taking.',
    ],
    keywords: ['hexdb', 'adsbdb', 'lookup', 'auto-detect', 'mismatch', 'potential route mismatch', 'seasonal', 'flight number'],
  },
  {
    id: 'metro-vs-regional-clusters',
    category: 'airports-routes',
    question: 'What is the difference between codes like NYC and LAX+?',
    answer:
      'Both cover several airports in one area. NYC is an official city code. LAX+ is a group FlightSentry made for an area that has no official code.',
    details: [
      'FlightSentry searches every airport in the group. For example, WAS covers DCA, IAD and BWI.',
      'Hover over the code on the Dashboard or in Price History to see which airports are included.',
    ],
    keywords: ['metro', 'co-location', 'colocation', 'was', 'nyc', 'lax+', 'dfw+', 'cluster', 'multi-airport'],
  },
  {
    id: 'single-airport-vs-route-alternatives',
    category: 'airports-routes',
    question: 'Why can I only enter one airport for a specific flight?',
    answer:
      'A flight number always leaves from one airport and arrives at one airport, so FlightSentry needs the exact pair to find it.',
    details: [
      'To compare flights from nearby airports too, turn on "Also Monitor Route Alternatives" and choose how wide to search.',
      'When you watch a route, you can always enter several airports.',
    ],
    keywords: ['single airport', 'route alternatives', 'dual tracking', 'flight number', 'corridor', 'scope'],
  },

  {
    id: 'different-return-airport',
    category: 'airports-routes',
    question: 'Can I track a round trip that returns to a different airport?',
    answer:
      'Yes, if both airports are in the same area. For example, you can leave from LHR and return to LCY. Turn on "Different Return Airport" when you add or edit a round trip.',
    details: [
      'Fill in Return From, Return To or both. A blank field means that airport stays the same.',
      'Only OpenFareScraper can check these trips. SerpAPI and SearchApi.io are skipped, so if OpenFareScraper is unavailable, the trip waits for its next check.',
      'If you see "Some airline prices may be missing", KAYAK may have left out prices sold by the airline itself. To see one airline\'s own prices, add only that airline under Airline Inclusions.',
      'If you see "Some trips may be missing", KAYAK returned a limited list that mixes every combination of the trip\'s airports. This happens when the search includes a bag, or when only one airline is searched. If no trips are found, it does not mean the trip is sold out.',
      'If the airports are not in the same area, track each direction as a one-way flight.',
    ],
    keywords: ['different return airport', 'open jaw', 'return from', 'return to', 'lcy', 'lhr', 'multi-city', 'missing prices', 'missing trips', 'sold out', 'bags', 'backup'],
  },

  // --- Data Sources & Quotas ---
  {
    id: 'scraper-failover-circuit-breaker',
    category: 'data-sources-quotas',
    question: 'What happens when OpenFareScraper is paused or reaches its limit?',
    answer:
      'FlightSentry uses a backup right away, if you have one enabled. Otherwise, it tries again at the next scheduled check.',
    details: [
      'A backup is also used when OpenFareScraper cannot be reached or a search fails.',
      'If both backups are enabled, the one with the most credits left goes first. SearchApi.io goes first when you need checked bags.',
      'A backup is not used to double-check a flight that OpenFareScraper reports as sold out or not found.',
      'Backups cannot check round trips with a different return airport. Those trips wait for OpenFareScraper.',
    ],
    keywords: ['openfarescraper', '429', '503', 'cooldown', 'circuit breaker', 'failover', 'backup', 'rate limit', 'paused', 'sold out'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },
  {
    id: 'monthly-vs-onetime-quotas',
    category: 'data-sources-quotas',
    question: 'Should I choose a monthly quota or one-time credits?',
    answer:
      'Match your plan. Choose Monthly Recurring if your searches renew each month, as with SerpAPI. Choose One-Time Credits if you have a fixed number, as with the SearchApi.io free trial.',
    details: [
      'Monthly counts return to 0 on the day you choose. In shorter months, that is the last day of the month.',
      'One-time credits never reset. FlightSentry stops using the source when they run out.',
    ],
    keywords: ['quota', 'monthly', 'one-time', 'reset day', 'serpapi', 'searchapi', 'credits'],
    link: { label: 'Configure Quotas', href: '/settings/data-sources' },
  },
  {
    id: 'manual-quota-adjustments',
    category: 'data-sources-quotas',
    question: 'What if I also use my API key somewhere else?',
    answer:
      'FlightSentry only counts its own searches. To correct the count, change "Queries Used" or select "Log +1 Query" in Settings → Data Sources.',
    details: [
      'Your change shows on the Dashboard right away and is recorded in the source logs.',
      'The "Test" button does not use a search.',
    ],
    keywords: ['manual', 'quota', 'adjust', 'queries used', 'log +1', 'test'],
    link: { label: 'Data Sources Settings', href: '/settings/data-sources' },
  },

  // --- Email Scanner & Security ---
  {
    id: 'imap-uidnext-and-privacy',
    category: 'email-security',
    question: 'Does FlightSentry read my old emails or save them?',
    answer:
      'No. It only reads email that arrives after you connect your mailbox, and it does not save the messages.',
    details: [
      'To import an older booking, save the email as an .eml file and upload it in Settings → Email Scanner.',
      'Your email password is encrypted.',
    ],
    keywords: ['imap', 'uidnext', 'historical', 'privacy', 'memory', 'eml', 'encrypted', 'email'],
    link: { label: 'Email Scanner Settings', href: '/settings/email-scanner' },
  },
  {
    id: 'email-six-field-completeness',
    category: 'email-security',
    question: 'Why did the Email Scanner skip an airline email?',
    answer:
      'FlightSentry only imports emails that clearly contain a booking. This keeps ads and newsletters out of your Inbox.',
    details: [
      'The email must include the origin, destination, date, airline, flight number and confirmation code. The price is optional.',
      'It must come from an airline or travel site that FlightSentry knows, unless it contains standard booking data or a calendar file.',
      'To see why an email was skipped, check "Recent Scan Audit Trail" in Settings → Email Scanner.',
    ],
    keywords: ['skipped', 'email', '6-field', 'completeness', 'ota', 'sender', 'audit', 'parser'],
    link: { label: 'View Scan Audit Trail', href: '/settings/email-scanner' },
  },
  {
    id: 'passkeys-https-lan-ip',
    category: 'email-security',
    question: 'Why do passkeys not work when I use an IP address?',
    answer:
      'Browsers only allow passkeys on a secure address with a name, such as https://flights.example.com. They do not work on an address like http://192.168.1.10.',
    details: [
      'Use a domain name with HTTPS, for example through a reverse proxy or Tailscale. http://localhost also works.',
      'Your username and password still work on an IP address.',
    ],
    keywords: ['passkey', 'webauthn', 'https', 'lan', 'ip', '192.168', 'localhost', 'touch id', 'yubikey'],
    link: { label: 'Security Settings', href: '/settings/security' },
  },
  {
    id: 'trust-proxy-env',
    category: 'email-security',
    question: 'When should I set TRUST_PROXY=true?',
    answer:
      'Only when FlightSentry is behind a reverse proxy that you control, such as Nginx, Caddy, Traefik or Cloudflare Tunnel.',
    details: [
      'With a proxy, this setting lets FlightSentry see the real visitor and address. Sign-in limits, secure cookies and passkeys depend on it.',
      'Without a proxy, leave it off. Otherwise, visitors could fake their address and get around sign-in limits.',
    ],
    keywords: ['trust_proxy', 'reverse proxy', 'nginx', 'caddy', 'traefik', 'x-forwarded', 'docker', 'env'],
  },
  {
    id: 'scoped-public-api-keys',
    category: 'email-security',
    question: 'How do API keys work?',
    answer:
      'An API key lets another tool, such as Home Assistant or n8n, use your FlightSentry data. Send it with each request as Authorization: Bearer <key> or X-API-Key.',
    details: [
      'Choose the lowest access level you need: read to view data, write to change flights, or admin to also delete past flights.',
      'A key is always required, even if you have not turned on sign-in.',
      'Each key can make 120 requests a minute by default. You can revoke a key at any time.',
    ],
    keywords: ['api key', 'fss_live', 'v1', 'scope', 'read', 'write', 'admin', 'bearer', 'rate limit', 'home assistant'],
    link: { label: 'Open Public API Reference', href: '/api-docs' },
  },
];