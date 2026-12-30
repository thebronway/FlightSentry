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
    title: 'Watch a Route or a Specific Flight',
    summary:
      'Watch a whole route while you are still deciding, or follow one flight you already have in mind.',
    accent: 'sky',
    highlights: [
      {
        title: 'Watch a Route',
        detail:
          'See prices from every airline between two places. You can use a city code such as NYC to include all its airports, and check up to 3 days either side of your date on one-way trips. Ignore any flight you would never take, and it stops affecting prices and alerts.',
      },
      {
        title: 'Watch One Flight',
        detail:
          'Follow a single flight, or a connection with up to 4 legs. You can also start with a route and pick "Watch Specific Flight" later. FlightSentry can keep watching the other flights on that route, and you can switch back anytime.',
      },
      {
        title: 'Enter Prices Yourself',
        detail:
          'FlightSentry can only check cash fares automatically. For points, miles or private fares, log the prices you find. This never uses your search quota.',
      },
    ],
    proTip:
      'Set your usual cabin, stops and airlines once in Settings → Search Preferences. Every new flight starts with them.',
    actions: [
      { label: 'Add a Flight', href: '/dashboard/flights/new' },
      { label: 'Search Preferences', href: '/settings/search-preferences' },
      { label: 'Route & Airport FAQs', href: '/help#airports-routes' },
    ],
  },
  {
    id: 'convert-to-booked-and-rebooking',
    badge: 'Book & Save',
    title: 'Book, Then Keep Saving',
    summary:
      'After you buy a ticket, mark the flight as booked. FlightSentry keeps checking in case the fare drops.',
    accent: 'emerald',
    highlights: [
      {
        title: 'Mark It as Booked',
        detail:
          'Enter what you paid, and your price history stays in place. If the total included extras such as seats or priority boarding, enter those too, so later fares are compared with the fare alone.',
      },
      {
        title: 'Get Alerts When the Fare Drops',
        detail:
          'If the fare falls below what you paid by the amount or percentage you set, FlightSentry sends an alert by Discord, Slack, webhook or email. You can choose which alerts each one receives.',
      },
      {
        title: 'Record Your Savings',
        detail:
          'If your airline gives you a credit or refund for the lower fare, use "Log Rebook" to save the new price. FlightSentry keeps your original price and adds up what you have saved.',
      },
    ],
    proTip:
      'Leave "Also Monitor Route Alternatives" on when you book. You will see if another airline or a nearby airport gets cheaper.',
    actions: [
      { label: 'Open Dashboard', href: '/dashboard' },
      { label: 'Configure Alerts', href: '/settings/notifications' },
    ],
  },
  {
    id: 'multi-source-quota-pooling',
    badge: 'Data Sources',
    title: 'Choose Where Prices Come From',
    summary:
      'OpenFareScraper is the main source for prices. Add a backup so checks continue when it is unavailable.',
    accent: 'amber',
    highlights: [
      {
        title: 'Use OpenFareScraper With a Backup',
        detail:
          'OpenFareScraper is free and runs on your own server. FlightSentry always uses it first. Add SerpAPI or SearchApi.io as a backup, and their limited searches are used only when needed.',
      },
      {
        title: 'Use Two Backups',
        detail:
          'FlightSentry picks the backup with the most credits left. If you need checked bags, it picks SearchApi.io, because SerpAPI cannot filter by checked bags.',
      },
      {
        title: 'What Happens When OpenFareScraper Stops',
        detail:
          'If OpenFareScraper is paused, at a limit or not responding, FlightSentry uses a backup right away. It returns to OpenFareScraper as soon as it is available. You can get an alert when this happens and when backup credits run low.',
      },
      {
        title: 'What Backups Cannot Check',
        detail:
          'Backups cannot check a round trip that returns from or to a different airport, such as LHR out and LCY back. Those trips wait until OpenFareScraper is available.',
      },
    ],
    proTip:
      'Use the "Test" buttons in Settings → Data Sources to check your keys. Testing does not use any searches.',
    actions: [
      { label: 'Data Sources Settings', href: '/settings/data-sources' },
      { label: 'OpenFareScraper Setup', href: DOCS_LINKS.openFareScraperGettingStarted, external: true },
      { label: 'Quota & Backup FAQs', href: '/help#data-sources-quotas' },
    ],
  },
  {
    id: 'smart-proximity-scheduling',
    badge: 'Scheduling',
    title: 'Decide How Often Prices Are Checked',
    summary:
      'FlightSentry checks distant trips less often and checks more as departure gets closer, which saves searches.',
    accent: 'sky',
    highlights: [
      {
        title: 'Set a Pace for Each Stage',
        detail:
          'Choose how often to check flights that are more than 90 days away, 14 to 90 days away, and less than 14 days away. You can also turn checks off for a stage. They start again when the flight reaches the next one.',
      },
      {
        title: 'Pick a Daily Start Time',
        detail:
          'Checks are timed from your Daily Check Start Time, in the time zone set for your container. If you check several times a day, the checks are spread evenly from that time.',
      },
      {
        title: 'Adjust a Single Flight',
        detail:
          'Give an important flight its own schedule. You can see what is next in "Upcoming Scheduled Tasks". Flights are archived after they depart, and you can have old ones deleted automatically.',
      },
    ],
    proTip:
      'If checks run at the wrong time of day, look at the time zone in Settings → General. It comes from the TZ setting in your Docker container.',
    actions: [
      { label: 'Scheduling Settings', href: '/settings/scheduling' },
      { label: 'General & Timezone', href: '/settings/general' },
    ],
  },
  {
    id: 'email-scanner-and-review-queue',
    badge: 'Email Import',
    title: 'Import Bookings From Email',
    summary:
      'FlightSentry can find bookings, changes and cancellations in your email. Nothing changes until you approve it.',
    accent: 'purple',
    highlights: [
      {
        title: 'Connect Your Mailbox',
        detail:
          'Add one or more IMAP accounts. FlightSentry only reads email that arrives after you connect, does not save the messages, and encrypts your password.',
      },
      {
        title: 'Add Older Emails',
        detail:
          'To import a booking from before you connected, save the email as an .eml file and upload it. Forwarded emails and points bookings work too.',
      },
      {
        title: 'Review Before Anything Changes',
        detail:
          'Each booking waits in the Inbox for you to edit, approve or deny. If you were already watching that flight, approving it marks the flight as booked. If it was already booked, FlightSentry records the rebooking and any savings.',
      },
    ],
    proTip:
      'Set your App Base URL in Settings → Email Scanner. Alerts can then link to your flights and to the booking that needs review.',
    actions: [
      { label: 'Email Scanner Settings', href: '/settings/email-scanner' },
      { label: 'Open Inbox', href: '/dashboard/inbox' },
      { label: 'Email & Security FAQs', href: '/help#email-security' },
    ],
  },
];