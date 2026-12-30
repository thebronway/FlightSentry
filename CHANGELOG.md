# FlightSentry Changelog

*Last updated: 2026-12-30*  
*Current Version: v1.1.20*

## Changelog

### Release v1.1.20
- Added round trips that return from or to a different airport in the same area, such as `LHR → FLR`, then `FLR → LCY`. Turn on **Different Return Airport** when adding, editing or converting a round trip, and fill in **Return From**, **Return To** or both (`returnAirports.ts`).
- The Email Scanner now pairs the two directions of a booking when their airports are in the same area, and the return airports can be edited in the Inbox.
- Cards, the condensed list, **Price History**, alerts and the Google Flights and KAYAK links show both directions when the airports differ.
- Only OpenFareScraper can check these trips. SerpAPI and SearchApi.io are skipped, so the trip waits for its next check when OpenFareScraper is unavailable.
- **Requires OpenFareScraper v0.7.17.** Older versions are blocked. v0.7.17 includes bags in KAYAK prices for these trips.
- Added two notices from OpenFareScraper to cards and **Price History**: **Some airline prices may be missing** and **Some trips may be missing**.
- When KAYAK's limited list has no trips using the requested airports, **Price History** shows **None Listed** instead of **SoldOut**, because the trip may still be available.
- KAYAK links for these trips open a round trip covering the airports of both flights when the trip includes a bag, because KAYAK ignores bags on multi-city searches.
- Added `returnOrigin` and `returnDestination` to flights and Inbox items, and `searchWarnings` to price checks. All are included in backups, and the automatic migration on startup adds them.
- Public API: flights accept and return `returnOrigin` and `returnDestination`, and include `searchWarnings`.
- Documented the backup limitation in **Settings → Data Sources**, the guide and the FAQ.
- Added unit tests for return airports, KAYAK links, notices, email pairing and conversion.

### Release v1.1.19
- Redesigned all alerts. Emails share one layout, with the route and travel dates at the top and new subject lines. Email, Discord, Slack and webhook alerts are now built from the same content (`alertLayout.ts`).
- Price alerts link to KAYAK beside Google Flights when the fare came from KAYAK.
- Added alert choices for each channel under **Settings → Notifications**: **Price & Rebook Alerts**, **Inbox**, **Backup Source in Use**, **OpenFareScraper Problems**, **Critical Security Updates** and **Regular Updates**. All are on by default except **Regular Updates**. Schedule changes follow the **Inbox** choice.
- Added an alert when checks start using a backup source, with the reason and the credits left, and alerts when 20% of the credits are left and when they run out.
- Added an alert when OpenFareScraper cannot be reached or rejects the API key for 3 health checks in a row, or when every search engine it can use is blocked for 30 minutes. The worker checks its health every 5 minutes without running a search. If a backup takes over for the same reason, each channel gets one alert.
- Added an optional message when OpenFareScraper recovers.
- Added update alerts, sent once per release or security notice.
- Announcements with `"security": true` and a `maxVersion` are shown as a red banner that cannot be dismissed and disappears after updating.
- Fixed Slack alerts showing raw Markdown for bold text and links.
- Fixed long Discord alerts being rejected. They are shortened to Discord's limits, and Inbox alerts list 10 emails at most.
- Fixed price increase alerts for flexible dates showing the original date instead of the cheapest one.
- Fixed alerts linking to `localhost:4000` when no app address is set. The links are now left out.
- Fixed links in an airline email's subject becoming clickable in alerts.
- Uploading an email file no longer sends an alert.
- Added the `notificationChoices` and `recoveryAlertsEnabled` settings, which are included in backups, and the `alert_state` table, which is not included in JSON backups. The automatic migration on startup adds them.
- The Public API is unchanged.
- Added FAQ entries on choosing alerts and on alerts without links, and updated the guide.
- Added unit tests for alert content, channel formats, alert choices, source alerts and update alerts.

### Release v1.1.18
- **Watch Specific Flight** and **Convert to Booked** now have two steps: choose the flight, then confirm. The first step lists every flight from the latest check instead of the three cheapest, with search by airline, flight number or airport, a stops filter, a date filter for flexible dates, and sorting by price, departure time or trip length. A flight that is not listed can be typed in.
- The first step is skipped when starting from a flight in **Price History** or from a specific flight that is already tracked. Route filters are collapsed under **Change Filters**.
- Trips with a layover show every flight number, the times of each flight, and the layover airport and length in **Price History** and the convert window.
- Added a **Booked** button beside **Watch** in **Price History**.
- Fixed one-way trips with a layover opening in the convert window as a nonstop with only the first flight.
- Fixed the per-person fare being entered as the receipt total when switching from watching to booking a flight for two or more travelers.
- Fixed a flight picked from a flexible-date watch being saved with the original date instead of its own. The fare and times are now taken from the picked date.
- Fixed editing the price in the convert window deselecting the chosen flight.
- Added the generic **PTS (Points)** option to **Convert to Booked**.
- Trips that change airports during a connection are listed but cannot be watched or booked from the list yet.
- Public API: `POST /api/v1/flights/{id}/convert` accepts an optional `departureDate`, which must be one of the upcoming dates a flexible-date watch covers.
- Updated the FAQ entry on watching one flight.
- Added unit tests for the flight list, trip details, flexible-date conversion and price scaling.

### Release v1.1.17
- OpenFareScraper is now the main data source and is always used first. SerpAPI and SearchApi.io are backups, used only when OpenFareScraper is not set up, paused, at a limit or in cooldown, or when a search fails (`sourceOrder.ts`).
- When both backups are enabled, the one with the most credits left is used first. When checked bags are required, SearchApi.io is used first, because SerpAPI cannot filter by checked bags.
- A flight that OpenFareScraper reports as sold out or not found is no longer checked again with a backup.
- Removed the Round-Robin, Balanced Usage and Exhaust Quota modes, the priority order, and the **Always run scraper first** option.
- **Settings → Data Sources** and Onboarding show a **Main Source** section and a **Backups** section. The option to check every flexible date with a backup is now under **Backups**.
- The dashboard quota ribbon lists OpenFareScraper first and labels each source as **Main Source** or **Backup**.
- Removed the `dataSourceStrategy`, `fallbackStrategyMode`, `roundRobinIndex` and `openfareScraperPrioritizeFirst` settings. The automatic migration on startup drops their columns. Older JSON backups can still be restored, and these fields are ignored.
- Public API: removed `providers.strategyMode`, `providers.priorityOrder` and `providers.openfareScraper.prioritizeFirst` from `GET /api/v1/system/status`.
- Updated the guide and FAQ for the main source and backups, and removed an incorrect FAQ statement that a backup's rate limit stops all checks for 4 to 8 hours.
- Added unit tests for the source order, backup use, and the removed settings in migrations and backups.

### Release v1.1.16
- Added **Inbox History**, a collapsed section at the bottom of the Inbox listing items handled in the last 30 days, with what was done and when. An email and a schedule change closed together are one entry.
- Added **Undo** to Inbox History. A denied or dismissed item returns to the Inbox. Undoing a flight switch, **Stop Tracking** or an applied email also restores the flight's earlier values, removes the price history entry the action added, and drops edits made to the email while applying it. Undoing a rebooking also returns the cancellation email it closed.
- Undoing an email that added a new flight deletes the flight and its price history, after a confirmation.
- Undo is unavailable, with the reason shown, for a deleted flight, a flight in the past, flight details changed again since, or when a newer copy of the item exists. Emails applied and flights switched before v1.1.16 are listed without Undo.
- Added the `inbox_actions` table, created by the automatic migration on startup. Its records are deleted after 30 days and are not included in JSON backups. Full SQLite backups contain them.
- Added the internal routes `GET /api/inbox/handled` and `POST /api/inbox/handled/{key}/undo`. The Public API is unchanged.
- Added a FAQ entry on undoing Inbox actions.
- Added unit tests for Inbox History and Undo.

### Release v1.1.15
- When an airline email and a price check report the same change for a flight, the Inbox shows one item with both. One action closes both: switching to the replacement or **Got It** closes the email without applying it, **Apply Email Update** applies the email's times and closes the change as `email_applied`, **Delete Flight** applies a cancellation email, and **Dismiss** or **Stop Tracking** dismisses both. Each pair is updated in one database transaction.
- The Inbox count counts a paired email and schedule change once. Emails inside a schedule change item are left out of **Select All Emails** and the bulk actions.
- Renamed the Email Queue to Inbox in the code and database: the `email_queue` table is now `inbox_emails`, created and filled by the automatic migration on startup. Migrations can now copy a renamed table's rows (`RENAMED_MIGRATION_TABLES`).
- Moved the internal routes under `/api/inbox` (`/api/inbox`, `/api/inbox/count`, `/api/inbox/emails/...`, `/api/inbox/schedule-changes/...`). `GET /api/inbox` returns emails, schedule changes and counts in one response.
- Public API: replaced the **Inbox Emails** and **Schedule Changes** tags with one **Inbox** tag. `GET /api/v1/inbox` lists emails and schedule changes; the actions are `POST /api/v1/inbox/emails/{id}/approve|deny` and `POST /api/v1/inbox/schedule-changes/{id}/accept|dismiss`. The `/api/v1/email-queue` and `/api/v1/schedule-alerts` paths are removed. Responses return `counts` (`emails`, `scheduleChanges`, `total`) instead of `pendingCount`, fields use `emailId` instead of `queueItemId`, and `dismiss` accepts `{ "stopTracking": true }` to also pause the flight. System status returns `inbox` instead of `emailQueue`.
- Applying a missing Inbox email in the app returns 404 instead of an error.
- `/dashboard/email-queue`, `?emailQueue=1` and `?queueItemId=` links still open the Inbox.
- The Docker Hub workflow builds arm64 images on native GitHub arm64 runners instead of QEMU, with job timeouts.
- Added unit tests for paired Inbox actions, Inbox contents and counts, and renamed-table migrations.

### Release v1.1.14
- Fixed a flight missing from the results being reported as sold out. When OpenFareScraper returns the full Google Flights list (one-way, one date, no `google_results_incomplete` warning) and the tracked flight is not in it, the check is recorded as not listed, and SerpAPI and SearchApi are not used to verify it (`flightListCompleteness.ts`).
- Added schedule change detection for specific flights watched with **Monitor alternatives** and for one-date route watches (`src/services/scheduleChanges/`). After 2 not-listed checks in a row, FlightSentry compares the airline's flights on the route with the last list where the flight was found. It reports the flight as renumbered, with the likely replacement, or as no longer listed. Booked flights are also reported when their times change.
- When a flight ignored on a route watch is renumbered, the replacement is ignored too and the lowest price is worked out again on the same check. The move can be undone in **Price History**.
- Added a schedule change notification, a badge on the flight card, and a review panel in **Price History** to switch to the replacement or another flight, stop tracking, delete the flight, or dismiss the change. Switching keeps price history. For booked flights, the panel links any matching schedule-change email.
- Renamed the **Email Queue** to **Inbox**. It lists schedule changes from price checks beside email items, marked **From price check** and **From email**, with a matching email shown under its alert. The navbar count includes both. The address is `/dashboard/inbox`; `/dashboard/email-queue` links still work. Text that meant an email account now says **Mailbox**.
- Public API: added `GET /api/v1/schedule-alerts`, `POST /api/v1/schedule-alerts/{id}/accept` and `POST /api/v1/schedule-alerts/{id}/dismiss` under a new **Schedule Changes** tag. The **Email Queue** tag is now **Inbox Emails**. Its paths are unchanged.
- Added the `flight_schedule_baselines` and `flight_schedule_alerts` tables, created by the automatic migration on startup. Alerts are included in backups.
- Renamed `src/components/emailQueue/` to `src/components/inbox/`. The `email_queue` table and `/api/email-queue` routes keep their names.
- Updated `tests/fixtures/openfarescraper-openapi.json` to OpenFareScraper v0.7.16.
- Added a FAQ entry on renumbered, retimed and cancelled flights.
- Added unit tests for not-listed checks, schedule change pairing and tracking, alert actions, alert backups, and Inbox links.

### Release v1.1.13
- Fixed saved settings looking reverted after leaving **Settings** and returning. For example, a newly enabled data source showed as disabled although it was saved as enabled.
- Fixed the dashboard still showing "No data sources configured" after a data source was set up.
- Fixed the dashboard flight list missing recent changes when returning from another page. It now checks for changes each time it opens.
- The **Settings** link and `/settings` open **Data Sources** when no data source is enabled with its credentials. Otherwise they open **General**.
- Added unit tests for saved settings and the Settings link.

### Release v1.1.12
- Added a development instance that runs beside production with its own container, image, port (`4010`), and database in `data-dev/` (`docker-compose.dev.yml`). `./scripts/build-dev.sh` tests, rebuilds, and health-checks it without touching production.
- Added `./scripts/generate-test-data.sh`, which writes a restore file of 60 made-up flights with price history to `data-dev/test-data/`. Dates are relative to the day it is run. The file contains no credentials, and restoring it pauses price checks and turns off data sources, notifications, and email scanning.
- Added development instance and test data instructions to `MAINTENANCE.md`.
- Added unit tests for the test data file.

### Release v1.1.11
- Fixed blocked price-drop alerts when the starting price had the same unapplied filter as the new price (`baselineFilters.ts`). Booked flights still compare against the price paid.
- Fixed pinning a flexible-date watch keeping the old starting price. It is now the earliest recorded price for the pinned date, and pinned prices respect the watch's stop limit.
- Added an **Adult Passengers** selector to the Email Queue edit window for new bookings, and `passengers` (1–9) to `POST /api/v1/email-queue/{id}/approve`.
- SerpAPI: send `gl=us` with the Basic Economy exclusion on US and Canada routes (confirmed with live searches), send the maximum layover, and show the checked-bag warning only when bags were requested.
- SearchApi: use the documented names for excluded connecting airports, maximum duration and maximum layover, send the API key in the `Authorization` header, replace `show_hidden` with `show_hidden_flights` and `expanded_search` (more flights are returned), raise the request timeout to 60 seconds, and show the Basic Economy warning on international searches with checked bags.
- SerpAPI and SearchApi: specific round trips include both airlines in the first search and keep monitored route alternatives.
- Updated filter warning text and the SerpAPI description in **Settings → Data Sources**.
- Added unit tests for starting-price filters, date pinning, Email Queue passengers, SerpAPI and SearchApi requests, and round-trip airlines.

### Release v1.1.10
- **Breaking:** Raised `OPENFARESCRAPER_MIN_VERSION` and `OPENFARESCRAPER_RECOMMENDED_VERSION` to `0.7.7`. Older OpenFareScraper versions are blocked, and checks use the other configured data sources.
- Updated `tests/fixtures/openfarescraper-openapi.json` to `v0.7.7`, added `consecutiveErrors` and `degraded` to `EngineHealthTelemetry`, and changed the `/ofs-test` labels to read the version from `openFareScraperVersion.ts`.
- Fixed React hydration errors (418 and 422) when a flight, the add and edit forms, the Email Queue, or the setup wizard is opened by its URL. `ModalShell` now waits for hydration (`src/hooks/useHydrated.ts`).
- Fixed overlapping dates under the price history chart. Only labels that fit are shown, always including the first and last (`chartDateLabels.ts`).
- Fixed time, date, and date-time fields overflowing their boxes on mobile.
- Changed `.github/workflows/export-openapi.yml` to check that `docs/openapi.json` is current instead of committing to `main`, and added the same check to `.github/workflows/docker-publish.yml`.
- Rewrote the Guide and Help & FAQ text in plain language (`guideData.ts`, `faqData.ts`).
- Added links to `flightsentry.app` in `README.md`, the footer, **Settings → General**, `/guide`, `/help`, and `/api-docs`, set in `src/utils/docsLinks.ts`. The footer website link replaces the developer's website link.
- Rewrote `AIACKNOWLEDGMENT.md`.
- Added unit tests for chart date labels and documentation links, and updated the OpenFareScraper version, health, and contract tests.

### Release v1.1.9
- Added return flight details (`OUT` / `RET` flight numbers, airports, dates, times with day offsets, stops, and codeshares) and per-person and group total prices to the Carrier Breakdown, Recorded Price Checks, and chart tooltips (`RoundTripSlices`, `GroupTotal`, `itinerarySlices.ts`). Tooltips show full details for the three cheapest carriers.
- Added outbound and return pickers to the price history of round-trip route watches (`RoundTripFilterBar`, `useRoundTripFilter`, `roundTripPairs.ts`), which filter the Carrier Breakdown and the expanded Recorded Price Checks lists. Codeshares with the same airports and times are combined, and the filter does not change tracking or alerts.
- Added return flight inputs (nonstop or 2–4 connecting legs) to the convert window, pre-filled from the selected option or the tracked return flight. `POST /api/v1/flights/{id}/convert` documents `returnAirline`, `returnFlightNumber`, and `returnLegs`, and returns HTTP 400 when a round trip has no return flight.
- Fixed round-trip conversion in `convertFlight.ts` to use the fare and return times of the selected pair, clear saved return legs when a nonstop return is entered, and reject returns through a different airport when route alternatives are off.
- Included the return flight in itinerary deduplication keys, and stored the matched itinerary on specific-flight checks that do not monitor route alternatives.
- Applied maximum stops, redeye, layover duration, excluded connecting airport, and airline inclusion/exclusion rules to both directions of round trips.
- Fixed price history for specific flights with route alternatives, which showed the cheapest alternative instead of the tracked flight in Recorded Price Checks, day spreads, the chart, and the all-time low (`trackedItinerary.ts`).
- Fixed ignored flights and flights above the saved stop limit appearing in expanded Recorded Price Checks, airline badges, and convert options. Ignored flights in a check are now behind a **Show ignored** toggle.
- Added unit tests for itinerary slices, round-trip pairs, tracked flight matching, visible itineraries, round-trip persistence, and round-trip conversion.

### Release v1.1.8
- Aligned OpenFareScraper integration with `v0.7.1` by updating `OPENFARESCRAPER_MIN_VERSION` and `OPENFARESCRAPER_RECOMMENDED_VERSION` to `0.7.1`, deriving rolling hourly/daily quota and circuit-breaker telemetry from `engines.google` and `engines.kayak` (`resolveScraperUsageSummary`, `getCooldownEngines`, `resolveScraperCircuitBreakerActive`, `resolveScraperRateLimited` in `src/utils/openFareScraperHealth.ts`), and surfacing `latestVersion` / `updateAvailable` in `SelfHostedScraperCard` and `GET /api/v1/system/status` (fixing SSR `TypeError` crashes on undefined top-level `usage.hourlyUsed` across Settings and `QuotaRibbon`).
- Updated `src/services/providers/openFareScraper.ts` and `AdapterExecutionOptions` (`src/types/flight.ts`) to support explicit `provider` engine pinning (`google` / `kayak`), optional `includeScraperRawPayload` control, strict `ScrapeLegInput[]` serialization, OFS `maxItems: 20` airline-filter caps, and round-trip navigation timeout scaling.
- Added the `ENABLE_API_TESTER=true`-gated **Dev OpenFareScraper Diagnostic Suite** at `/ofs-test` backed by `POST /api/dev/ofs-test`, `devOfsTestRequestSchema`, and `src/services/providers/ofsTester/` (splitting client-safe presets/assertions in `index.ts` from server-only `runner.ts` in `server.ts`), featuring 4 query-budget tiers (**Quick Smoke: 3**, **Standard: 6**, **Extended: 10**, **Full Matrix: 16**), sequential `AbortController` execution, pre-flight `/api/v1/health` contract auditing, inter-query cooldowns, temporary credential overrides, optional quota tallying, and expandable Assertions / Itineraries / Redacted Raw JSON drawers.
- Added `DevTesterNav` (`src/components/common/DevTesterNav.tsx`) across `/api-test`, `/ofs-test`, and `/email-test` for switching between developer diagnostic workspaces.
- Updated `tests/fixtures/openfarescraper-openapi.json`, `tests/providers/openFareScraperContract.test.ts`, `tests/providers/openFareScraperHealth.test.ts`, and `tests/utils/openFareScraperVersion.test.ts` to `v0.7.1`, and added `tests/providers/ofsTester.test.ts`.

### Release v1.1.7
- Added per-segment airport and schedule isolation in multi-leg heuristic email parsing, coalesced sequential same-PNR connecting legs (including overnight layovers) ahead of round-trip PNR pairing via `connectingCoalescer.ts`, and added `operatingPnr` plus per-leg `pnr` support across SQLite schema/shadow-DB migrations, backups, Public API serialization, flight services, and Email Queue review/edit/alert flows (auto-deriving top-level `operatingPnr` from connecting legs and hiding duplicate Partner PNR inputs/badges when multi-leg is active).
- Hardened Schema.org and heuristic email parsing to recover SMTP line-wrapped JSON-LD strings, enrich Tier 1 reservations with body partner PNRs and booking-carrier loyalty context, fix parenthesized carrier PNR extraction, prioritize standalone itinerary headings over top summary banners, and prevent ordinal leg headers (`Flight 1` / `Flight 2`) from fabricating single-digit flight numbers.
- Expanded award-redemption detection across `paymentExtractor.ts` and `pointsMatcher.ts` to recognize post-verb loyalty account redemption clauses, canonical loyalty program aliases (including Atmos Rewards / Atmos miles), and separate cash taxes/partner booking fees, leaving points blank (`Price Required`) with cash taxes pre-filled when an award ticket omits exact points redeemed.
- Configured Next.js standalone `outputFileTracingIncludes` in `next.config.js` for `node-ical`, `temporal-polyfill`, and `aviation-codes` while decoupling Email Scanner/Queue API routes from eager barrel imports to prevent CommonJS `MODULE_NOT_FOUND` HTTP 500 errors in Alpine Docker builds.
- Made Email Review Queue cash/points booking approvals non-blocking by scheduling initial live checks asynchronously on the background queue, and applied `readJsonResponse()` (`src/utils/httpResponse.ts`) across Email Queue, Email Scanner, IMAP Account, Dev Email Tester, and Dashboard requests to translate HTML error pages into clear HTTP status messages.
- Added unit tests in `tests/emailScanner/connectingCoalescer.test.ts`, `tests/emailScanner/emailQueueAlert.test.ts`, `tests/emailScanner/partnerPnrLegs.test.ts`, and `tests/utils/httpResponse.test.ts`, and expanded `schemaOrgParser.test.ts`, `heuristicParser.test.ts`, `eventCorrelator.test.ts`, `queueApplier.test.ts`, `flightFormValidation.test.ts`, `schemaAndWasBooked.test.ts`, and `backupService.test.ts`.

### Release v1.1.6
- Added OpenFareScraper serving-engine attribution (`price_history.scraperEngine`: `'google' | 'kayak' | 'both' | null`) across SQLite schema/shadow-DB migrations, JSON backups, `Flight` `latestSourceUsed` / `latestScraperEngine` CTE projections, `/api/v1/flights` OpenAPI serialization, `datasource_logs` failback diagnostics, `openFareScraper.ts`, `createFlight`, `finalizeFlightCheck`, `evaluatePrice`, and `devApiTester`, with `src/utils/scraperEngine.ts` falling back to `metadata[].provider` for pre-`v1.1.6` historical checks.
- Rendered compact `ScraperEngineTag` badges (`Google`, `KAYAK`, `Google + KAYAK`) across `FlightCard`, `CondensedFlightRow`, `HistoryMetadataStrip`, `HistoryCheckBadges`, `HistoryCheckItinerariesList`, `CarrierBreakdownTable`, and `/api-test` (`ProviderResultCards`).
- Added `src/utils/kayakUrl.ts` (`buildKayakFlightsUrl` / `getKayakFlightsUrl`) and `KayakIcon.tsx` (`#FF690F` hover accent) with standardized **"Verify on Google Flights"** / **"Verify on KAYAK"** buttons across `FlightActionBar` (switching mobile cards `< sm` to a 2-row `grid-cols-4` layout with `44px` touch targets), `HistoryModalHeader`, `HistoryActionsMenu`, `HistoryCheckRow` (fixing round-trip `tripType`, `returnDate`, and fallback `currency`), `FlexDateComparisonMatrix`, `ApiTestWorkspace`, and `ParityComparisonPanel`, resolving flexible multi-date links to the winning cheapest date (`resolveEffectiveVerificationDate`).
- Redesigned `HistoryModalHeader` into a single-row sticky cockpit bar with a uniform desktop (`md+`) icon-only toolbar with tooltips, a mobile (`< md`) **`Actions ▾`** dropdown menu (`HistoryActionsMenu.tsx`) holding all labeled actions, and a scrollable `HistoryMetadataStrip.tsx` (removing the redundant operating-airlines header row).
- Added unit tests in `tests/utils/scraperEngine.test.ts` and `tests/utils/kayakUrl.test.ts`, and expanded schema, shadow-migration, backup, flex-dates, evaluator, `finalizeFlightCheck`, OpenFareScraper contract, and Public API serializer tests.

### Release v1.1.5
- Eliminated modal compositor flashes and background re-renders by switching `ModalShell` to `useLayoutEffect` scroll locking with `scrollbar-gutter: stable` detection, replacing primary scrim `backdrop-blur-sm` with solid `bg-black/80`, removing nested blur on `ChartScrubberTooltip`, reconciling unchanged `Flight` references (`flightMemoCompare.ts`), scoping `React.memo` comparators on `FlightCard`, `CondensedFlightRow`, `DashboardToolbar`, and `QuotaRibbon`, deferring `Navbar` / `SystemBanners` / `useFlightHistory` updates behind open modals, and seeding `useRouteLookup` on edit mount.
- Added shared `useUnsavedChangesGuard` and `UnsavedChangesPrompt` (`z-[60]` / `z-[65]`) across `FlightModal`, `ConvertFlightModal`, `ManualPriceEntryModal`, `RebookFlightModal`, `EmailQueueEditModal`, `ImapAccountModal`, and `CreateApiKeyModal` (including uncommitted `AirlineTagInput` drafts), and moved `ImapAccountModal` and `CreateApiKeyModal` actions into sticky `ModalShell` footers.
- Updated `HistoryModal` → **Edit** to stack `FlightModal` at `z-[60]` over mounted `HistoryModal` (`?from=history`), returning directly to `HistoryModal` and reloading history on save or cancel.
- Portaled `Tooltip` to `document.body` at `z-[80]` with `position: fixed` viewport clamping, fixed false `ignored` badges on reverted Route watches in `HistoryCheckRow`, automatically un-ignored tracked flights on conversion in `convertFlight.ts`, added multi-segment delimited codeshare matching in `flightLegs.ts`, and added targeted OpenFareScraper carrier/leg follow-up lookups for dual-tracked flights.
- Added an offline OpenFareScraper OpenAPI 3.1 contract fixture (`tests/fixtures/openfarescraper-openapi.json`), contract test suite (`tests/providers/openFareScraperContract.test.ts`), and Docker sync script (`scripts/sync-openfarescraper-openapi.sh` with `SYNC_OPENFARESCRAPER_SPEC=1` in `scripts/test.sh`).

### Release v1.1.4
- Added one-way flexible multi-date departure window tracking (`Exact Date`, `±1`/`+1`/`-1`, `±2`/`+2`/`-2`, `±3`/`+3`/`-3` days — up to 7 dates) for Route watches (`departureFlexDays`, `departureFlexDirection`) across SQLite schema/shadow-DB migrations, Zod validation, backups, expiration handling, flight lifecycle services, alerts, `/api-test`, and `/api/v1/flights`.
- Added single-request multi-date scraping in `OpenFareScraper` (`departureDates[]`) with dynamic pacing-scaled timeouts, date-diverse itinerary storage in `stopDiversity.ts`, and quota-safe metered API failovers (`SerpAPI`, `SearchApi.io`) defaulting to the anchor date (`1` credit) unless `meteredFlexMultiCreditEnabled` is enabled in **Settings → Data Sources**.
- Added `search_telemetry.subStatus` pacing feedback in `SearchProgressPopup` for multi-date runs, and fixed modal-open telemetry polling so completed searches auto-dismiss cleanly.
- Added monitored date span and winning departure date lines to `FlightCard` and `CondensedFlightRow`, plus `HistoryFlexDatePillBar`, multi-date daily-floor comparison plotting in `PriceChart`, `FlexDateComparisonMatrix`, per-date history scoping, and 1-click **Pin This Date** in `HistoryModal`.
- Added unit tests in `tests/utils/flexDates.test.ts` and expanded schema, shadow-migration, backup, validation, route-intelligence, flight-service, form-validation, and Public API serializer tests.

### Release v1.1.3
- Added **One-Way** vs. **Round-Trip** trip type tracking (`tripType`, `returnDate`, `returnAirline`, `returnFlightNumber`, `returnLegs`, and return schedule times) across SQLite schema/shadow-DB migrations, Zod validation, backups, post-return-date archiving, Google Flights `tfs` URLs, flight lifecycle services, and `/api/v1/flights`.
- Added paired single-call round-trip scraping in `OpenFareScraper` (`returnDate`, `legs`, `returnLegs`, and `returnSlice` mapping) and two-step `departure_token` outbound + return lookups in `SerpAPI` and `SearchApi.io`, recording `2` metered quota credits whenever a two-request lookup runs.
- Added Email Scanner PNR-based round-trip pairing (`pairRoundTripEmailEvents`) and stacked `OUT` / `RET` schedules across `FlightModal`, `ReturnFlightSection`, `FlightRouteDisplay`, `CondensedFlightRow`, `HistoryCheckItinerariesList`, `EmailQueueItemCard`, `EmailQueueEditModal`, `ParsedEmailPreview`, `/api-test`, and alert notifications.
- Isolated `ModalShell` scrim containment (`[contain:strict]`) and removed nested `backdrop-blur-*` layers on `Tooltip`, `SearchProgressPopup`, and `FloatingToast` to eliminate background flashes inside modals.
- Added unit tests covering round-trip schema constraints, validation, backups, Google Flights URLs, paired itinerary matching, 2-credit quota accounting, flight services, Public API serialization, and Email Scanner round-trip pairing.

### Release v1.1.2
- Added optional `nonFareExtrasAmount` across `flights` and `email_queue` SQLite schema/shadow-DB migrations, Zod validation, `purchaseMath.ts`, booked flight creation/updates, watch-to-booked conversion, rebook logging, Email Scanner review queue editing, backups, and `/api/v1/flights`.
- Normalized booked `purchasePrice` to net per-person base airfare (`Total Paid − Non-Fare Extras`, scaled by adult passenger count) so automated price-drop thresholds, rebooking savings, and deltas evaluate strictly against base airfare.
- Updated `BookingDetailsSection`, `ConvertPurchaseInfoCard`, `RebookFlightModal`, and `EmailQueuePaymentSection` to a multi-line layout with a `Receipt Total` / `Per Person` toggle for multi-adult bookings and a live `PurchaseBenchmarkSummaryBar`.
- Added muted secondary total-paid and extras breakdown lines across `FlightCard`, `CondensedFlightRow`, `FlightStatBadges`, `RouteCorridorSummary`, `HistoryCheckBadges`, `EmailQueueItemCard`, and price-drop/queue notifications whenever extras are recorded.
- Added unit tests in `tests/utils/purchaseMath.test.ts` and expanded schema, migration, validation, flight services, evaluator, backup, and Public API serializer tests.

### Release v1.1.1
- Added configurable adult passengers (`1–9`), per-person carry-on bags (`0–1`), per-person checked bags (`0–2`), and `estimateStandardWithBag` across SQLite schema/shadow-DB migrations, Zod validation, backup defaults, `createFlight` / `updateFlight` / `finalizeFlightCheck`, and `/api/v1/flights`.
- Added `standardFareEstimation.ts` to estimate Standard Economy fares with `+1` checked bag when native Basic Economy exclusion is unavailable (such as international routes or KAYAK failback), superseding the proxy automatically when `checkedBags >= 1`.
- Normalized Google Flights (`SerpAPI` and `SearchApi.io`) fares to per-person pricing alongside group `totalPrice`, encoded adult counts in Google Flights `tfs` URLs, and added capability-aware routing so checked-bag queries prioritize checked-bag-capable providers ahead of `SerpAPI`.
- Added the `Travelers & Baggage` form card in `FlightModal` and defaults in `Settings → Search Preferences` and `Onboarding`, plus `FlightTravelerBadges`, `Est. Standard (+1 Bag)` badges, stacked per-person/group-total lines, and `/api-test` passenger/bag controls.
- Added unit tests in `tests/utils/standardFareEstimation.test.ts` and `tests/publicApi/flightSerializer.test.ts`, and expanded schema, migration, validation, backup, URL, mapper, and check tests.

### Release v1.1.0
- Aligned the `OpenFareScraper` integration (`src/services/providers/openFareScraper.ts`) to the canonical `v1` request/response contract, removed deprecated legacy response field fallbacks, and raised the recommended version threshold to `v0.6.6+`.
- Added dual-engine readiness, routing-mode, failback, pacing, and per-engine quota/cooldown handling (`src/utils/openFareScraperHealth.ts`) across pre-flight checks, balanced-usage routing, **Settings → Data Sources**, the **Dashboard Quota Ribbon**, and `GET /api/v1/system/status`.
- Scaled `OpenFareScraper` HTTP read timeouts and client/server search telemetry windows dynamically from reported engine pacing and queue depth.
- Extended single-leg and multi-leg flight matching (`src/utils/flightLegs.ts`, `itineraryMatcher.ts`, `convertFlight.ts`, `devApiTester.ts`) to evaluate deduplicated partner `codeshares[]` alongside operating flight numbers, and displayed codeshares and seller provenance (`Airline` vs. `OTA`) in Carrier Breakdown and Recorded Price Checks.
- Added `price_history.degradedFilters` persistence, metered adapter degraded-filter synthesis (`src/utils/degradedFilters.ts`), automatic false price-drop alert suppression in `evaluatePrice()`, amber warning toasts after interactive checks/creation, and multi-line `DegradedFilterBadge` indicators with hover tooltips across cards, condensed rows, and Price History.
- Added collapsible **Capabilities & Limitations** disclosures with summary pills to `OpenFareScraper`, `SearchApi.io`, and `SerpAPI` cards in Settings and Onboarding.
- Added unit tests in `tests/providers/openFareScraperHealth.test.ts` and `tests/utils/degradedFilters.test.ts`, and expanded `openFareScraperVersion.test.ts`, `itineraryMatcher.test.ts`, `routeIntelligence.test.ts`, `evaluator.test.ts`, and `finalizeFlightCheck.test.ts`.

### Release v1.0.36
- Added an automated zero-downtime SQLite shadow-database migration engine (`src/db/migration/`) that compares `src/db/schema.ts` against `flightsentry.db` via an ephemeral `:memory:` reference database, coordinates `server.js` and `dist/worker.cjs` startup with an exclusive `/app/data/.db_migration.lock` guard, and rebuilds `/app/data/flightsentry.migrating.db` via column-intersection copy and declarative row normalizers without decrypting stored secrets.
- Added automatic pre-migration binary snapshots via `VACUUM INTO` at `/app/data/backups/flightsentry-pre-v<version>-<timestamp>.db` (`0600` permissions, retaining the 5 most recent snapshots) with authenticated list, download, and delete routes (`/api/settings/backup/snapshots` and `/api/settings/backup/snapshots/[filename]`) and an **Automatic Pre-Migration Snapshots** card under **Settings → Backup & Data**.
- Added `PRAGMA foreign_key_check` and `PRAGMA integrity_check` verification prior to atomic `fs.renameSync` swap, with fail-safe rollback that leaves the original database untouched, pauses background worker jobs, and surfaces an authenticated recovery banner in `SystemBanners.tsx`.
- Added unit and API regression tests in `tests/db/driftAndLock.test.ts`, `tests/db/snapshots.test.ts`, `tests/db/shadowMigration.test.ts`, and `tests/backup/autoSnapshotsApi.test.ts`.

### Release v1.0.35
- Switched dashboard modal URL routing (`useDashboardRouteModal.ts` and `Navbar.tsx`) from `router.push` to `window.history.pushState` / `replaceState` + `popstate`, removed stacked `backdrop-blur-sm` from nested `z-[60]` sub-modals in `ModalShell.tsx`, memoized `FlightCard.tsx`, and deferred `QuotaRibbon.tsx` background refreshes while modals are open to prevent background flashes.
- Added `hasPriceRelevantFlightChanges()` and dual `Save Only` / `Save & Refresh Results` actions to `FlightModal.tsx` when editing price-affecting flight or route parameters.
- Removed `overflow-hidden` from the desktop condensed table wrapper in `FlightCardCondensed.tsx` and scoped vertical tooltip flipping in `Tooltip.tsx` to actual scroll/overflow ancestors and the viewport so bottom-row tooltips are not clipped.
- Included the active app version (`vX.Y.Z`) in downloaded JSON backup and SQLite `.db` snapshot filenames via `buildBackupDownloadFilename()`.
- Updated `DESIGN_GUIDE.md` to v1.8 with overlay URL routing, single-layer backdrop blur, and tooltip overflow rules.

### Release v1.0.34
- Added `Check Now`, `Pause` / `Resume`, `Edit`, `Watch Flight`, `Revert to Route`, and `Convert to Booked` controls to `HistoryModalHeader.tsx` with `z-[60]` sub-modal stacking and pinned top-right modal close button.
- Added per-flight `ignoredItineraries` (`POST /api/flights/[id]/ignore` and `POST /api/v1/flights/[id]/ignore`) to exclude ignored flights from winning prices, alerts, cards, charts, and corridor metrics while retaining them as `Ignored` in Recorded Price Checks with a collapsible `Ignored Flights` restore tray and expandable per-check flight lists.
- Extended `POST /api/flights/[id]/convert` (`POST /api/v1/flights/[id]/convert`) and `ConvertFlightModal.tsx` with `Watch Specific Flight` (`flight_watch`) and `Revert to Route Watch` (`route_watch`) modes preserving historical checks and route alternatives.
- Added arrival times and overnight `+1` indicators to `CarrierBreakdownTable` and expanded `HistoryIgnoredFlightsBar` rows.
- Bumped `OpenFareScraper` minimum required version to `v0.5.5` and recommended version to `v0.6.0` in `src/utils/openFareScraperVersion.ts`.

### Release v1.0.33
- Updated `ensureStopCategoryRepresentation()` in `stopDiversity.ts` to apply `maxStoredItineraries` independently to nonstop and connecting pools so cheaper connecting flights do not crowd out nonstop carriers on Nonstop Only route searches.
- Applied Route-mode carrier filters (`airline`, `includedAirlines`, `excludedAirlines`) to stored `eligibleItineraries` in `itineraryMatcher.ts` so excluded carriers cannot leak into `price_history.metadata`.
- Shortened the `Navbar.tsx` brand label to `FS` below `sm` (`640px`) with tighter mobile icon spacing so the Email Queue badge no longer overlaps the title on narrow viewports.
- Added regression tests in `tests/utils/routeIntelligence.test.ts` and `tests/providers/itineraryMatcher.test.ts`.

### Release v1.0.32
- Fixed `RouteSection.tsx` rejecting comma-separated regional airport clusters (e.g. `SFO, OAK, SJC`) when creating or editing specific flights with **Also Monitor Route Alternatives** enabled.
- Added regression tests in `tests/utils/validation.test.ts` covering comma-separated regional clusters in `FlightNumber` mode with and without `monitorRouteAlternatives`.

### Release v1.0.31
- Updated `next` (`14.2.5` → `14.2.35`), `sharp` (`^0.35.6`), `esbuild` (`^0.28.2`), and `vitest` (`^4.1.12`) to resolve security advisories across Next.js 14, `sharp`, `esbuild`, and `vitest`/`tinypool`.
- Updated `@simplewebauthn/browser` (`^14.2.0`), `@simplewebauthn/server` (`^14.0.3`), `node-ical` (`^0.26.1`), `nodemailer` (`^10.6.5`), `@types/nodemailer` (`^8.0.2`), and `node-cron` (`^4.6.0`), reducing `npm audit` findings from 16 to 3 (remaining items require major Next.js 16 / Zod 4 migrations).

### Release v1.0.30
- Switched `Dockerfile` and GitHub Actions workflows (`docker-publish.yml`, `export-openapi.yml`) from `npm install` to lockfile-enforced `npm ci` with npm caching.
- Added `scripts/sync-lockfile.sh` for explicit Docker-based `package-lock.json` synchronization, updated `scripts/test.sh` to verify lockfile parity (`npm ci --dry-run`), and updated `scripts/build.sh` to run `./scripts/test.sh` without mutating the lockfile.
- Added `MAINTENANCE.md` documenting Docker-only dependency updates, testing, and release procedures.

### Release v1.0.29
- Standardized Guided Setup Wizard URL state across `/dashboard` and `/settings/[tab]` onto `?wizard=<step>` with a shared `useWizardUrlState` hook (`window.history.pushState` / `replaceState` + `popstate`) for client-instant step transitions, refresh persistence, and browser Back/Forward support.
- Updated first-run server redirect in `src/app/dashboard/page.tsx` and legacy `/dashboard/onboarding` and `/dashboard/onboarding/[step]` routes to redirect to `/dashboard?wizard=<step>`, deriving `launchContext` from the active pathname and stripping `?wizard` on close or completion.

### Release v1.0.28
- Added an optional **Step 2 (`Restore from Backup`)** to the Onboarding Wizard (`RestoreStep.tsx`, 10-step `OnboardingStepperHeader`) reusing `JsonImportCard` with live state sync and a **Jump to Summary** shortcut.
- Added impact-based overwrite detection (`GET /api/settings/backup/impact`, `inspectInstanceCustomization()`, and `evaluateBackupOverwriteImpact()`) and a Tier 1 `RestoreOverwriteWarningModal` (`z-[60]`) to `JsonImportCard` that only prompts when non-default settings, credentials, IMAP accounts, or tracked flights will be overwritten.
- Detached the `ModalShell.tsx` `backdrop-blur-sm` scrim into a non-interactive sibling element and replaced `transform-gpu` with `isolate` on modal panels to prevent Chromium background flash while scrolling tall modals.
- Fixed false cancellation classification on airline booking confirmation emails containing change/cancel fee policies by extracting `eventClassifier.ts` with policy/footer boilerplate stripping, explicit cancellation phrase matching, and subject-line intent precedence, and added a dev-only `EmailDiagnosticTracePanel` on `/email-test`.

### Release v1.0.27
- Standardized remaining sub-`44px` mobile controls (`< sm`) to `44px` touch targets across `FloatingToast`, `HelpCenterView`, `MaskedSecretInput`, `PointsCurrenciesCard`, `SelfHostedScraperCard`, `RawPayloadViewer`, `ParityComparisonPanel`, `EmlSourceInput`, `FlightIdentitySection`, `ConnectingLegsSection`, `AirlineTagInput`, `LoginForm`, `CredentialsCard`, and `DisableAuthModal`, and added `Max-Age` and HTTPS `Secure` flags to client preference cookies via `src/utils/clientCookies.ts`.
- Replaced invalid `py-0.2` Tailwind utilities with `py-0.5` across 11 components, adopted `SettingsSelect` across modals and `/api-docs`, and moved action bars into sticky `ModalShell` footers in `DeleteConfirmationModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `EmailQueueEditModal`.
- Switched `PriceChart.tsx` SVG labels to monospace, replaced stale error copy in `SettingsForm.tsx`, removed deprecated `document.execCommand('copy')` from `RawPayloadViewer.tsx`, and aligned Condensed View to the `xl:` (`1280px`) breakpoint.
- Redesigned Guide and Help navigation with a unified `Guide & Help` navbar item and a shared `DocsSectionTabs` switcher (`Workflow Guide` | `Help & FAQ`) on `/guide` and `/help`.

### Release v1.0.26
- Removed the two-pass `mounted` state from `ModalShell.tsx`, added `transform-gpu` to modal backdrops and panels, added `scrollbar-gutter: stable` in `src/app/globals.css` with `padding-right` scrollbar compensation in `modalState.ts`, added `[overflow-anchor:none]` to `HistoryModal.tsx`, and removed no-op `tailwindcss-animate` classes across modal components.
- Skipped redundant initial client fetches in `DashboardClient.tsx` and `QuotaRibbon.tsx` when SSR preload props are present, gated background refreshes on `routeModal.type === 'none' && !isAnyModalOpen()`, consolidated duplicate mount fetches with shallow array comparison in `useFlightHistory.ts`, paused idle 4s polling in `useSearchProgress.ts` while a modal is open, and passed preloaded `initialStatus` from `RootLayout` into `SystemBanners.tsx`.
- Replaced `isAutoSaving` state with a `useRef` in `useOnboardingAutoSave.ts`, unified saved secret masking and placeholder behavior in `MaskedSecretInput.tsx`, paused `SystemTimezoneCard.tsx`'s 1-second clock interval when occluded by a modal, and made Settings tab switches client-instant via `window.history.pushState`.
- Split initial `loading` from background `isRefreshing` in `EmailQueueModal.tsx`, guarded late `defaultSettings` hydration in `useFlightModalState.ts` and `useConvertFlightState.ts` without overwriting dirty edits, and moved action bars into sticky `ModalShell` footers across `EmailQueueEditModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `DeleteConfirmationModal`.

### Release v1.0.25
- Replaced regex HTML/JSON-LD scraping in `schemaOrgParser.ts` with a single Cheerio DOM pass, unified PNR validation (`isValidPnrCode()`), airport validation (`isValidIataAirport()`), currency classification (`isPointsCurrency()`), event-classification helpers (`hasCancellationSignal()` / `hasScheduleChangeSignal()`), and ISO date prefix extraction (`extractIsoDatePrefix()`), and read `node-ical` `VCALENDAR` `method` metadata directly in `icsParser.ts`.
- Replaced raw MIME `Buffer` `VCALENDAR` regex scanning in `envelopeUnwrapper.ts` with `mailparser`'s decoded `text/calendar` parts and decoded `textBody` fallback, fixing Base64 and quoted-printable calendar attachments.
- Consolidated `cleanDisplayTime()` and `parseTimeMinutes()` onto `normalizeScheduleTime()` as a single clock-time parser.
- Extracted `parseContentDispositionFilename()` for backup downloads, added `Content-Type` HTML detection in `sharedWebhook.ts`, and centralized hostname/IPv4/IPv6 validation via `isValidNetworkHost()` in `src/utils/ssrfValidation.ts`, with unit and regression tests.

### Release v1.0.24
- Added 67 additional regional and global carriers across `AIRLINE_THEMES`, `AIRLINE_ALIASES`, `IATA_TO_ICAO`, and `INTERNATIONAL_AIRLINE_DOMAINS`, pruned defunct regional codes (`CP`, `ZW`, `3M`, `ZK`), and synced `AIRLINE_ALLIANCES` (`TG`, `MS`, `OU`, `CA`, `ZH` added to Star Alliance; `AZ` removed from SkyTeam; `WY` added to oneworld) with unit tests in `tests/utils/airline.test.ts`.

### Release v1.0.23
- Centralized ref-counted `document.body` scroll locking and an `isAnyModalOpen()` signal in `ModalShell.tsx` (`modalState.ts`), removing the duplicate scroll lock in `OnboardingModal.tsx`, pausing background/focus polls in `DashboardClient`, `QuotaRibbon`, `Navbar`, and `SystemBanners` while any modal is open, and reusing preloaded `settings` props in `FlightModal` and `ConvertFlightModal`.
- Separated background auto-save (`isAutoSaving`) from navigation flushes (`isNavigating`) in `useOnboardingAutoSave.ts` to eliminate button, footer copy, and parent re-render flickers, merged server `has*`/`masked*` metadata without overwriting live inputs, and refactored `MaskedSecretInput.tsx` to a single persistent `<input>` element.
- Portaled `FloatingToast` and `SearchProgressPopup` to `document.body` at `z-[70]` above all primary (`z-50`) and nested (`z-[60]`) modals, removed the inline `"Querying live fare data..."` footer label from `FlightModal.tsx`, and updated `DESIGN_GUIDE.md` to v1.5.

### Release v1.0.22
- Added a **Backup & Data** tab in Settings (`/settings/data`) with portable JSON export, schema-tolerant JSON import, and 1-click binary SQLite `.db` snapshot downloads (`VACUUM INTO`).
- Added `GET /api/settings/backup` and `GET /api/settings/backup/sqlite` with selectable export scopes (**Settings & Preferences**, **API Keys, Webhooks & Passwords**, and **Tracked Flights & Price History**) and a Tier-1 confirmation modal warning when exporting plaintext credentials.
- Added `POST /api/settings/backup` to strip unknown legacy columns, apply `schema.ts` defaults for new columns, validate outbound URLs/hosts against SSRF rules, re-encrypt imported credentials with the active `ENCRYPTION_SECRET`, and commit inside an atomic SQLite transaction.

### Release v1.0.21
- Consolidated duplicated domain, settings, HTTP, webhook, and provider mapping logic into shared utilities (`flightHelpers.ts`, `settingsHelpers.ts`, `httpHeaders.ts`, `sharedWebhook.ts`, `googleFlightsJsonMapper.ts`, `resolveCarrierInput`, and `formatFlightSearchContext`) and refactored callers across routes, services, and UI components.
- Decomposed `ConvertFlightModal.tsx`, `EmailQueueEditModal.tsx`, `OnboardingModal.tsx`, `PricingAndAlertsSection.tsx`, and `DashboardClient.tsx` into focused hooks and sub-components, and replaced `JSON.stringify` dirty/poll checks with shallow field comparisons.
- Added deterministic `X-Search-Token` search-progress correlation in `useSearchProgress.ts` and `beginSearchTelemetry()`, runtime array/object guards for `metadata` / `latestMetadata` JSON parsing, and bounded parallel IMAP polling via `Promise.allSettled` in `scanAllEnabledAccounts()`.
- Removed dead exports, unused imports/parameters, and deprecated `swcMinify` in `next.config.js`, updated `.github/announcements.json` example copy to reference `OpenFareScraper`, added `scripts/test.sh`, and expanded Vitest coverage for `/api/v1/*` auth/scopes/rate limits, `routeIntelligence`, `flights` services, and shared utilities.

### Release v1.0.20
- Regenerated `docs/openapi.json` to clear Git merge conflict markers and added `tests/publicApi/openapi.test.ts` to assert valid JSON and version/spec parity on `npm test`.
- Re-read the fresh flight row in `finalizeFlightCheck()` before writing `nextCheckAt` so in-flight price checks do not overwrite user pause, manual/points, or archive edits; refactored `flightDb.update()` to dynamic `SET` clauses, converted `expireOldFlights()` to a single SQL `UPDATE`, and pushed `status`, `isPaused`, `searchMode`, and `isManual` filters into SQLite for `GET /api/v1/flights`.
- Added DNS-pinned outbound connections and redirect blocking (`pinnedFetch()` / `createPinnedLookup()`) across `openFareScraper.ts`, `generic.ts`, `smtp.ts`, and `imapClient.ts`, enforced login rate limiting on `POST /api/auth/setup` and `POST /api/auth/disable`, added `object-src 'none'` to `Content-Security-Policy` in `next.config.js`, validated `PATCH /api/email-scanner/accounts/[id]` with Zod, and surfaced an encryption key mismatch warning banner in `SystemBanners` when `decryptIfEncrypted()` fails.
- Persisted `wasBooked` on `flights` to replace `Past` flight `purchasePrice || pnr` heuristics across serializers, correlator, and UI components; added table-level `flights` invariants, port/counter/status `CHECK` constraints across auxiliary tables, and `idx_price_history_flight_checked` in `src/db/schema.ts`; and removed redundant `historyDb.deleteByFlightId()` calls prior to cascading `flightDb.delete()`.

### Release v1.0.19
- Extracted a shared `FloatingToast` component and `useToast` hook (with hover/focus timer pause and optional `document.body` portal) across Settings, Onboarding, and Dashboard, a shared `finalizeFlightCheck()` helper for `scheduler.ts` and `checkFlight.ts`, and `isSafeHttpUrl()` in `src/utils/url.ts`, and reused `getPastFlightsSummary()` in `dashboard/layout.tsx` and `serverPreload.ts`.
- Decomposed `DashboardClient.tsx` by extracting `DashboardToolbar.tsx` and `useDashboardRouteModal.ts`, retired the `emailScanner/crypto.ts` and `publicApi/openApiSpec.ts` re-export shims, and removed the unused `web_search` telemetry label and unused `isBooked` / `status` component props.
- Standardized remaining `< sm` mobile controls to `44px` touch targets across `ActiveSessionsCard`, `ApiKeysCard`, `HistoryStopFilterBar`, `CreateApiKeyModal`, `PasskeysCard`, `CompletionStep`, and `ProviderSelectionGrid`, migrated `CreateApiKeyModal` to `SettingsSelect`, updated `PriceChart` floor dots to `#34d399`, collapsed multi-line imports in `tests/security/crypto.test.ts`, and cleaned up duplicate/escaped Markdown in `CHANGELOG.md` and `DESIGN_GUIDE.md`.

### Release v1.0.18
- Bundled pure-JS worker dependencies (`imapflow`, `mailparser`, `node-ical`, `aviation-codes`) into `dist/worker.cjs`, extended the Docker smoke test in `.github/workflows/docker-publish.yml` to verify background worker startup alongside `GET /api/health`, upgraded GitHub Actions workflows to Node 24-native versions, and removed the no-op `src/middleware.ts`.
- Required `price > 0` before applying `new_booking` Email Queue items (with a `"Price Required — Edit Before Adding"` notice on `EmailQueueItemCard`), computed Rebook Savings from `originalPurchasePrice - purchasePrice`, aligned booked status checks to `flight.status === 'Booked'`, and recalculated `nextCheckAt` in `applyScheduleChangeEvent` when an active automated flight's `departureDate` changes.
- Added DNS-resolved SSRF validation (`assertSafeResolvedHost()`) prior to outbound connections in `openFareScraper.ts`, `generic.ts`, `smtp.ts`, and `imapClient.ts`, required same-origin headers on bodyless session mutations when authentication is enabled, pruned `auth_login_attempts` rows older than 7 days, checked `Content-Length` upfront on `.eml` upload routes, and added `Content-Security-Policy` frame/base/form directives in `next.config.js`.
- Fixed digit-leading IATA carrier normalization (`9W`, `6E`) in `normalizeAirlineCode()`, added `'DJT'` to `SUPPLEMENTAL_IATA_AIRPORTS` in `aviationValidator.ts`, wired manual check errors to floating toasts in `useFlightActions.checkNow` and `DashboardClient`, added numeric/enum `CHECK` constraints and `idx_flights_status_departure` to `src/db/schema.ts`, and wrapped log/telemetry insert+prune pairs in SQLite transactions.

### Release v1.0.17
- Added `.github/workflows/docker-publish.yml` to run unit tests, smoke-test `GET /api/health` in a booted container, and publish multi-architecture (`linux/amd64` and `linux/arm64`) images to `thebronway/flightsentry` on `v*.*.*` tags and manual dispatch.
- Added a `vitest` unit and regression test suite (`npm test`) covering SSRF host validation, AES-256-GCM encryption and secret masking, Google Flights `tfs`/`tfu` URL encoding, Zod schemas, `evaluatePrice` thresholds, `calculateNextCheck` timezone/DST scheduling, `calculateNextResetDate` month-end clamping, `itineraryMatcher`, and 3-tier Email Scanner parsers and event correlation.
- Fixed an SSRF bypass in `src/utils/ssrfValidation.ts` by decoding WHATWG hex-pair IPv4-mapped IPv6 addresses (`::ffff:7f00:1`) before loopback and metadata checks.
- Wired `npm run openapi:export && git add docs/openapi.json` into the `package.json` `"version"` script so `docs/openapi.json` stays synchronized ahead of version tags, and excluded `tests` and `vitest.config.ts` from `.dockerignore`.

### Release v1.0.16
- Bundled `src/services/background.ts` into `dist/worker.cjs` via `esbuild` (`npm run build:worker`) to remove runtime reliance on `tsx` and `devDependencies`, and consolidated web and worker processes into a single container supervised by `docker-entrypoint.sh` with automatic worker restart.
- Added `SIGTERM`/`SIGINT` graceful shutdown handling across `docker-entrypoint.sh`, `src/services/background.ts`, and `src/instrumentation.ts` to stop cron/interval timers, wait for active jobs, run `PRAGMA wal_checkpoint(TRUNCATE)`, and close SQLite via `closeDb()`.
- Added unauthenticated `GET /api/health` (SQLite read check returning `{ status, version }`) wired to a `Dockerfile` `HEALTHCHECK`, and refactored `Dockerfile` into a multi-stage `node:20-alpine` build (`deps` → `builder` → `runner`) running as non-root `node` via `su-exec`.
- Baked `NODE_ENV=production`, `PORT=4000`, and `HOSTNAME=0.0.0.0` into `Dockerfile`, simplified `docker-compose.yml` to a single `flightsentry` service, cleaned up `.dockerignore`, and documented all optional environment overrides in `.env.example`.

### Release v1.0.15
- Added an authenticated in-app Workflow Guide (`/guide`) covering watching routes/flights and multi-leg layovers, converting to Booked and rebooking credits, multi-source quota pooling, smart proximity scheduling, and IMAP/`.eml` email imports.
- Added an authenticated Help & FAQ Center (`/help`) with instant keyword search, category filters, and collapsible accordions covering Points/Miles rules, Manual vs. Paused states, zero-quota route lookups, metro co-locations, `OpenFareScraper` failover isolation, IMAP `UIDNEXT` privacy, WebAuthn Passkey constraints, `TRUST_PROXY`, and `/api/v1/*` keys.
- Added centralized external documentation links (`src/utils/docsLinks.ts`), a `Guide` link in `Navbar`, two-row `Guide` / `Help & FAQ` / `API Docs` links in `Footer`, and contextual links in Onboarding, Settings → General, and `/api-docs`.

### Release v1.0.14
- Migrated all remaining Settings, Email Queue, and Onboarding modals (`CurrencyWarningModal`, `PastFlightsRetentionCard`, `DisableAuthModal`, `CreateApiKeyModal`, `DataSourceLogsModal`, `ImapAccountModal`, `EmailQueueEditModal`, `ScheduledTasksModal`, `EmailQueueModal`, and `OnboardingModal`) onto `ModalShell` and retired `SettingsModalPortal.tsx`.
- Standardized mobile `44px` touch targets across `RouteSection`, `AlertThresholdsCard`, `PricingAndAlertsSection`, `TrackingModeSelector`, `ConvertFlightModal`, and `AirlineTagInput`.
- Replaced remaining `placeholder-zinc-500`, `bg-zinc-900`, and `bg-[#0a0a0c]` utilities with canonical `placeholder-slate-500` and `bg-gunmetal-*` tokens, collapsed remaining multi-line named imports to single-line statements, and updated `DESIGN_GUIDE.md` to v1.4.

### Release v1.0.13
- Removed `GET /api/settings` and `preloadSettingsData()` timezone write mutations and added read-only quota evaluation (`evaluateQuotaReadOnly()`) for `GET /api/v1/system/status` and `GET /api/settings/scheduled-tasks`.
- Enforced `flight.status === 'Booked'` for active flights across `serializePublicFlightSummary()`, `DashboardClient`, `FlightCard`, `CondensedFlightRow`, and `eventCorrelator.ts`, keeping `purchasePrice || pnr` fallback strictly for `Past` flights.
- Mapped all four `EmailParserSource` values (`schema_org`, `schema_org_microdata`, `ics`, `heuristic`) in `EmailQueueItemCard.tsx`.
- Removed unused imports and dead helpers (`getNextMonthString`, `getNextMonthResetDate`, `getEffectiveFlightLegs`, `resetApiUsage`, `onClearLayovers`) and fixed the `"active devleopment"` typo in `README.md`.

### Release v1.0.12
- Redesigned the onboarding splash screen (`WelcomeStep.tsx`) around FlightSentry's core workflow (watching routes/flights, converting to booked, catching rebooking savings, and email imports) with notification channel highlights.
- Launched `OnboardingModal` in-place over `SettingsForm` with context-aware exit and tab navigation (`Back to Settings` vs. `Set up in Settings later`) and moved first-run `/dashboard` onboarding redirects server-side into `dashboard/page.tsx`.
- Added zero-quota API key verification (`POST /api/settings/test-provider`) for SerpAPI and SearchApi.io, separated OpenFareScraper **Test** from telemetry **Refresh**, and standardized floating toast notifications across Settings and Onboarding.
- Added `MaskedSecretInput` to eliminate API key and webhook masking flicker and provide explicit clear (`X`) buttons for saved secrets.
- Required a starting baseline (`> 0`) for watched Points/Miles and Manual flights across client validation, Zod schemas, and `createFlight`.

### Release v1.0.11
- Replaced legacy `ALTER TABLE` migrations and duplicate `ensure*Table()` helpers with a greenfield `src/db/schema.ts`, single-entry `initDb()` seeding in `src/db/index.ts`, and centralized `/app/data` / `DATABASE_PATH` resolution in `src/utils/dataDir.ts`.
- Removed dead and superseded columns (`fliEnabled`, `fliPaused`, `operatingHoursStart`, `operatingHoursEnd`, `appriseUrl`, `quotaResetDate`, `quotaResetDay`, `includedAlliances`, `excludedAlliances`) across the schema, database layer, Zod validators, services, and UI.
- Decoupled `flights.status` (`Watching`, `Booked`, `Past`) from `flights.isPaused` with nullable `nextCheckAt`, removing `+365 days` sentinel timestamps and UI status heuristics.
- Added `ON DELETE CASCADE` foreign keys, enum/boolean/`json_valid()` `CHECK` constraints, and composite indexes; optimized `flightDb.getAll()`, added SQL `LIMIT/OFFSET` pagination to `historyDb`, switched log pruning to indexed threshold deletes, split `src/types/` into domain modules, and fixed stale onboarding/settings router cache state on `/dashboard`.

### Release v1.0.10
- Extracted a shared `src/services/flights/` domain service layer with atomic SQLite transactions, refactored internal `/api/flights/*`, `/api/history/*`, and public `/api/v1/flights/*` routes into thin controllers, and deleted dead `api/flights/lookup/route.ts` and orphaned `dashboard/flights/edit/page.tsx`.
- Split `openApiSpec.ts` into domain modules under `src/services/publicApi/spec/` and derived `/api-docs` (`ApiReferenceViewer.tsx`) directly from the OpenAPI spec as a single source of truth.
- Decomposed monolithic utilities (`src/utils/validation/`, `loyaltyPrograms.ts`, `scheduleTime.ts`, `dataSourceStatus.ts`), Email Scanner services (`envelopeUnwrapper.ts`, `eventCorrelator.ts`, `appliers/*`), and UI components (`FlightModal`, `CarrierBreakdownTable`, `PriceChart`), removed `routeIntelligence.ts` shim and dead exports, and organized root files in `src/services/providers/` and `src/components/`.
- Disabled active example banners in `.github/announcements.json`, cleaned up duplicate headers in `CHANGELOG.md`, and updated `README.md`.

### Release v1.0.9
- Added Google Flights deep links via `buildGoogleFlightsUrl()` to `/api-test` (`ApiTestWorkspace.tsx` and `ParityComparisonPanel.tsx`) for the active query and individual physical airport pairs, aligned provider readiness badges onto line 2, and displayed all connecting segment flight numbers and layover airports.
- Added common-flight parity metrics (`commonRowCount`, `commonMatchedRowCount`, `commonMismatchedRowCount`, `missingOnlyRowCount`) to `providerParity.ts` and a **Hide Missing-Provider Rows** toggle in `ParityComparisonPanel.tsx`.
- Extended `GET /api/v1/system/status`, `openApiSpec.ts`, and `/api-docs` with overall data-source `availability`, per-provider `lastCheck` summaries, and live `openfareScraper.health` (pause/cooldown state, version status, and rolling hourly/daily quotas).

### Release v1.0.8
- Preloaded sanitized Settings and Onboarding snapshots on the server (`settings/layout.tsx` and `dashboard/layout.tsx`) and initialized the configured clock synchronously to eliminate initial load, tab-switch, and clock flicker.
- Extended Settings, Onboarding, and Dashboard toast durations to 5s for success and 8s for errors, added hover/focus timer pause, and added manual `X` dismiss buttons.
- Styled the active version number as a rounded pill in the Footer (linking to `/settings/general`) and Settings → General with `amber` (minor/patch) and `rose` (major) out-of-date indicators, and updated `DESIGN_GUIDE.md` with version pill styles and single-line import conventions.

### Release v1.0.7
- Automatically fall back to the responsive flight card grid on screens narrower than 1287px when Condensed view is active, hiding the view toggle on smaller viewports while preserving your saved layout preference.
- Disable in-flight card actions with spinner feedback to prevent duplicate price checks, replace blocking browser alerts with non-blocking in-app notifications, and optimize background search progress polling and modal refreshes.
- Group price history checks by your configured timezone's calendar date and respect your 12-hour or 24-hour time format across history logs, chart tooltips, and data source logs.
- Standardize modals onto a shared portal shell with Escape dismissal and proper layering, unify multi-leg layover controls and airport route pills, improve tooltip alignment and clamping, and remove unused `date-fns` and `next-themes` dependencies.

### Release v1.0.6
- Added SQLite-backed per-account IMAP scan locks (`imap_scan_locks`) with stale-lock timeout recovery to prevent concurrent `web` and `worker` scans, and updated `fetchNewMessages()` to sort and bound fetched UIDs deterministically before advancing `lastUid`.
- Wrapped `applyEmailQueueItem()` in an atomic SQLite `db.transaction()`, moved email-import provenance strictly into `price_history.metadata` instead of mutating user-authored `flight.notes`, and added a `2000`-character max bound to `notes` validation schemas.
- Deduplicated transaction-date and non-airport stopword helpers, removed dead `decodeHtmlEntities()` and unused `isPointsCurrency` import, collapsed `ParsedEmailPreview.tsx` `lucide-react` imports to a single line, and aligned Email Scanner & Queue modals/cards to `DESIGN_GUIDE.md` Translucent Slate Glass buttons, `Escape` dismissal, and `44px` mobile touch targets.

### Release v1.0.5
- Generalized AES-256-GCM encryption (`src/services/crypto.ts`) enforcing `>= 16`-character `ENCRYPTION_SECRET` entropy, encrypted Settings provider keys, webhook URLs, and `smtpPass` at rest, and masked secrets in `GET`/`PUT`/`PATCH /api/settings`, `POST /api/settings/datasource-usage`, and `dashboard/layout.tsx` RSC preloads (`has*` flags and redacted webhook URL previews).
- Added SSRF and host validation (`src/utils/ssrfValidation.ts`) blocking loopback and cloud metadata targets on outbound URLs, SMTP hosts, and IMAP hosts, enforced official HTTPS hostnames on Discord/Slack webhooks, validated `POST /api/settings/test-notification` with Zod, required re-entering credentials when testing unsaved scraper URLs or SMTP hosts, and sanitized HTML error responses from webhook channels.
- Switched Settings, QuotaRibbon, Dashboard, and Onboarding autosaves to partial `PATCH /api/settings` updates with dynamic SQLite `SET` clauses, passed committed values on blur, cleaned up toast/status timers via refs, formatted API/Zod errors as strings, and relocated `PastFlightsRetentionCard.tsx` to `src/components/settings/scheduling/`.
- Consolidated Onboarding wizard steps (`General`, `Data Sources`, `Scheduling`, `Search Preferences`, `Notifications`, `Email Scanner`, `Security`) onto shared `src/components/settings/**` card components and removed unused step props.
- Fixed `OnboardingModal.tsx` logo path (`/FlightSentry-icon-sm.png`) and mobile layout (single-row auto-scrolling stepper, `overflow-x: clip`, `100dvh`, safe-area footer padding), fixed `public/favicon/site.webmanifest`, deleted unused `UnsavedChangesModal.tsx`, and aligned Settings and Onboarding controls/badges to `DESIGN_GUIDE.md` v1.2.

### Release v1.0.4
- Added `AbortSignal.timeout()` budgets to `serpapi.ts`, `searchapi.ts`, and webhook channels (`discord.ts`, `slack.ts`, `generic.ts`), and configured Nodemailer connection, greeting, and socket timeouts in `smtp.ts`.
- Extracted shared itinerary matching and filtering (`src/services/providers/itineraryMatcher.ts`), typed upstream SerpAPI and SearchApi.io payloads, centralized URL/token secret redaction (`src/services/providers/secretRedaction.ts`), and named Protobuf wire-field constants in `googleFlightsUrl.ts`.
- Removed the DuckDuckGo HTML and Flightradar24 web scrapers from `flightLookup.ts`, using HexDB v2 and ADSBDB with manual-entry fallback messaging.
- Added atomic SQLite flight check leasing (`flight_check_leases`), wrapped `evaluatePrice()` writes in a transaction, moved expiration and telemetry pruning out of `GET` routes and RSC renders into `background.ts`, cleaned up imports, and retired `src/services/apprise.ts`.
- Extracted shared HTML escaping, base URL, and competitor-table helpers (`src/services/notifications/templates/shared.ts`), escaped HTML email interpolations, and passed explicit `currency` parameters to all `formatCurrency()` calls in drop and surge alert templates.

### Release v1.0.3
- Restricted internal `/api/*` routes to browser session cookies (or local disabled mode), keeping `fss_live_...` Bearer API keys scoped exclusively to `/api/v1/*`.
- Removed the loopback HTTP self-fetch and dead `/api/` branch from `src/middleware.ts`, and enforced fail-closed server-side auth guards (`requireServerAuth()`) across `dashboard`, `settings`, `api-docs`, `api-test`, and `email-test`.
- Added same-origin `Origin`/`Referer` and `Content-Type: application/json` validation on state-changing internal `/api/*` routes.
- Gated `X-Forwarded-*` and `X-Real-IP` header parsing behind `TRUST_PROXY=true` (`proxyHeaders.ts`) and migrated `/api/v1/*` rate limiting from in-memory maps to persistent SQLite counters (`api_key_rate_limits`).
- Redacted `username`, `envManaged`, and session metadata from unauthenticated `GET /api/auth/session` responses, enforced WebAuthn user verification with capped challenge rows, removed `__FLIGHTSENTRY_AUTH_*` `process.env` mutations, extracted `isRawIpHostname()`, and aligned `/login` `<h1>` sizing to `text-2xl`.
- Added `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers and updated `serverComponentsExternalPackages` in `next.config.js`.

### Release v1.0.2
- Added hover states to inactive `Dashboard` and `Settings` nav links, Settings tabs, and Dashboard filter/view controls, and updated `DESIGN_GUIDE.md`.
- Cached `sessionStorage` scraper health and added SSR cookie state and `checkScraperHealth()` preload in `dashboard/layout.tsx` to eliminate Quota Ribbon and view-mode refresh flicker.
- Fixed condensed table horizontal overflow and dead-space scrolling, stacked points/taxes lines in `Price`, and left-aligned `Actions` headers and buttons.
- Updated `expireOldFlights()` to archive all non-`Past` departed flights, including Manual Mode and Paused flights.
- Added the OpenFareScraper logo to Data Sources settings, onboarding, and the expanded Quota Ribbon.
- Matched points emails to configured airline loyalty programs with `PTS` fallback, defaulted manual points flights to `PTS`, and aligned the overnight `+1` badge across card and condensed views.

### Release v1.0.1
- Preloaded session and passkey state on the server (`serverSession.ts`) and persisted login redirect state to eliminate Navbar and `/login` layout shifts.
- Added `departureTime`, `arrivalTime`, and `arrivalDayOffset` tracking synced from live provider checks, Email Scanner events, and collapsible manual inputs in `FlightModal`.
- Added a 12-hour (`AM/PM`) vs. 24-hour time format setting in **Settings → General** and displayed flight times with next-day (`+1`) indicators across cards, condensed views, History modal, and `/api/v1/flights`.
- Added `scripts/export-openapi.ts` (`npm run openapi:export`) and `.github/workflows/export-openapi.yml` to export and auto-commit `docs/openapi.json` on `main`.

### Release v1.0.0
- Restricted heuristic email scanning to recognized US/international airline and OTA domains and added self-loop protection for FlightSentry alert emails.
- Added `aviation-codes` IATA airport and airline validation (`aviationValidator.ts`), ambiguous-token guards, case-sensitive PNR extraction excluding `EMAIL` and prose stopwords, and a 6-field completeness gate (Origin, Destination, Departure Date, Airline, Flight #, PNR; Price optional).
- Scoped `schedule_change` events to matched tracked flights with material carrier, flight number, route, or date changes.
- Added `rebook` email event detection, cancellation superseding, `flightDb.rebook()` queue application, and Rebook savings badges across `EmailQueueItemCard`, `EmailQueueEditModal`, `ParsedEmailPreview`, and `emailQueueAlert`.

### Release v0.9.9
- Removed the `internalDate < baselineTimestamp` filter in `imapClient.ts`, restricted `email_seen_messages` inserts to queued events, and added the capped `email_scan_logs` audit trail (`GET/DELETE /api/email-scanner/logs`) in **Settings → Email Scanner**.
- Added recursive `message/rfc822` attachment unwrapping, Schema.org HTML Microdata parsing via `cheerio`, and RFC 5545 `.ics` calendar parsing via `node-ical`.
- Replaced regex HTML stripping with `cheerio` DOM cell/block traversal, added multi-leg itinerary segmentation with single-leg fare/points attachment, and centralized carrier/domain resolution in `src/utils/airline.ts`.
- Added email `Date` fallback for purchase/cancellation dates when absent from the email body.
- Added reusable `.eml` upload and preview components (`EmlSourceInput`, `ParsedEmailPreview`), **Settings → Email Scanner** `.eml` preview-and-stage (`POST /api/email-scanner/import-eml`), and the dev-only `/email-test` preview workspace (`POST /api/dev/email-test` gated by `ENABLE_API_TESTER=true`).

### Release v0.9.8
- Standardized primary buttons to Translucent Slate Glass (`bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80`) and aligned secondary, toolbar, destructive, and semantic action buttons across the app.
- Consolidated semantic colors to `sky`, `emerald`, `amber`, and `rose` tokens, keeping `#4285F4` dedicated to Google Flights links.
- Standardized modals to the 3 desktop width tiers (`max-w-md`, `max-w-2xl`, `max-w-4xl lg:max-w-5xl xl:max-w-6xl`), full-screen mobile layouts for Tier 2 and Tier 3 modals, and `44px` minimum mobile touch targets.
- Standardized floating settings and search progress toasts (`text-sm`) and matched inline status badge sizing (`text-xs`) to adjacent labels.
- Expanded `DESIGN_GUIDE.md` with toast, inline status badge, segmented toggle, tooltip, quota bar, external link, and `z-index` standards.

### Release v0.9.7
- Added search router progress telemetry (`search_telemetry` SQLite table and `GET /api/flights/search-telemetry`) tracking active data source, flight/route context, and failover reason.
- Added a floating `SearchProgressPopup` displaying an active spinner, current provider, and `amber` failover alerts across fare searches, route lookups, and background worker checks.
- Configured ~1-second auto-dismissal on search completion with a manual `X` close button.

### Release v0.9.6
- Added a **Nonstop / Direct** vs. **Layover / Connecting** toggle and redesigned multi-leg setup with auto-linked layover airports and automatic per-leg route lookup.
- Fixed flight number route lookup by normalizing carrier names, consolidating `IATA_TO_ICAO` into `airlineThemes.ts`, and resolving uncommitted carrier inputs.
- Added multi-leg connecting itinerary support, a Nonstop/Layover toggle, and booking date persistence to **Convert to Booked**.
- Standardized dashboard cards and list rows with uniform flight pills, continuation arrows, and a 3-line flight, airport, and departure date layout.

### Release v0.9.5
- Relabeled **Current Local Time** to **Current Configured Time** in **Settings → General**, reordered General cards (**Application Version**, **Configured Time**, **Currency**, **Instance Setup Wizard**), and synced the onboarding wizard steps to match.
- Moved **Past Flights Archive & Retention** to **Settings → Scheduling** and added an **Upcoming Scheduled Tasks** modal (`GET /api/settings/scheduled-tasks`) listing queued flight checks and background cron jobs in the configured timezone.
- Moved `SettingsForm` into `src/app/settings/layout.tsx` with cached scraper telemetry and preloaded server state in `src/app/dashboard/layout.tsx` with single-direction onboarding step sync to eliminate tab-switch and wizard-launch flicker.
- Added single-card layover and multi-leg flight tracking.

### Release v0.9.4
- Added a 9-step routable onboarding wizard (`/dashboard/onboarding` and `/dashboard/onboarding/[step]`) covering all Settings tabs with auto-save, setup links, and a **Set up in Settings later** option.
- Added `onboardingCompleted` persistence to SQLite `settings` and a **Launch Setup Wizard** button in **Settings → General**.
- Added API key instructions and setup links for OpenFareScraper, SerpAPI, and SearchApi.io in onboarding and **Settings → Data Sources**.
- Standardized `FlightModal` desktop width (`xl:max-w-6xl`) to match `HistoryModal`, `ConvertFlightModal`, and `OnboardingModal`, and prevented unchanged background polls from re-rendering dashboard state.
- Created DESIGN_GUIDE.md to help standardize the app and sister apps.

### Release v0.9.3
- Renamed `FlightSentry-Scraper` to `OpenFareScraper` (`src/services/openFareScraper.ts`), updated provider IDs (`openfarescraper`), SQLite `settings` columns, and UI/API references.
- Updated scraper API key validation, placeholders, and log redaction to the `ofs_` prefix and redacted `ofs_admin_session` tokens.
- Added minimum and recommended OpenFareScraper version checks (`src/utils/openFareScraperVersion.ts`) blocking unsupported versions and warning on outdated versions in Settings and QuotaRibbon.
- Added `taxesAmount` and `taxesCurrency` support for points bookings across the database, Flight Modal, Convert to Booked modal, Email Queue applier, dashboard cards, History modal, and `/api/v1/flights`.

### Release v0.9.2
- Moved the homepage to `/dashboard` (`/` redirects to `/dashboard`) and added modal routes for `/dashboard/flights/new`, `/dashboard/flights/[id]`, `/dashboard/flights/[id]/edit`, and `/dashboard/email-queue`, with direct history links in price drop and surge alerts.
- Added URL-persisted Settings tabs (`/settings/[tab]`, with `/settings` redirecting to `/settings/general`) and reordered tabs.
- Added SMTP provider presets (**Gmail / Google**, **AWS SES**, **Outlook / M365**, **iCloud Mail**, **Fastmail**, and **Custom SMTP**) with default ports and setup hints.
- Expanded Email Scanner cancellation detection to match passive phrasing (`has been cancelled`), refreshed the Navbar **Email Queue** badge after manual scans, and removed the duplicate **Email Queue** button from the Dashboard toolbar.
- Updated Email Queue cancellation items to delete the matched flight and its price history instead of pausing it, and removed **Edit Before Adding** from cancellation items.

### Release v0.9.1
- Named API key generation, optional expiration, revocation, and permanent deletion under **Settings → Security** (`api_keys` SQLite table storing SHA-256 hashes, `fss_live_...` prefixes, `lastUsedAt`, and one-time raw token display).
- Scoped bearer authentication (`read`, `write`, `admin`) for `/api/v1/*` via `Authorization: Bearer <key>` or `X-API-Key` ahead of the web-login-disabled check, with per-key sliding-window rate limiting, standardized JSON error envelopes, and `api_request_logs` audit logging.
- Versioned `/api/v1/flights` and `/api/v1/flights/:id` endpoints supporting filtered flight listing with price summary metrics and nonstop/connecting floor breakdowns, detailed flight inspection with paginated price history and competitor breakdowns, flight creation (with optional `runInitialCheck`), partial updates, and deletion.
- Flight lifecycle, lookup, email queue, and telemetry endpoints (`/api/v1/flights/:id/check`, `/history`, `/convert`, `/rebook`, `/cleanup-past`, `/lookup-route`, `/api/v1/email-queue` approve/deny, and `/api/v1/system/status`).
- Machine-readable OpenAPI 3.1 specification at `GET /api/v1/openapi.json` and interactive **Public API Reference** viewer at `/api-docs` (linked in **Settings → Security**).

### Release v0.9.0
- Optional single-user username and password authentication (disabled by default) configured under **Settings → Security** with Node `crypto.scrypt` password hashing and per-user salts.
- `/login` sign-in screen, `Navbar` **Sign Out** button, Next.js route middleware, and SQLite-backed `auth_sessions` validation with immediate revocation on logout, password update, or auth disable.
- Progressive brute-force rate limiting and lockout backoff on login attempts.
- Optional `AUTH_USERNAME` and `AUTH_PASSWORD` environment variables for locked first-boot deployments and lockout recovery.
- Optional multi-device WebAuthn passkey enrollment and sign-in (`@simplewebauthn/server` and `@simplewebauthn/browser`) stored in `auth_passkeys` with reverse-proxy RP ID resolution and HTTP guidance.

### Release v0.8.9
- Email Scanner points and miles booking detection with loyalty currency mapping and separate taxes and fees tracking.
- Automatic matching and in-place conversion (`Convert to Booked`) of watched flights and routes (including metropolitan co-locations) from incoming booking emails while preserving price history.
- Cash vs. Points/Miles toggle, loyalty program selector, and booking destination selector in the Email Queue edit modal.
- Forwarded confirmation email support for itinerary extraction and original carrier detection.

### Release v0.8.8
- Restricted Manual and Points tracking modes to specific flights (`Watching Flight` or `Booked Flight`), auto-switching away from `Watching Route` and requiring a carrier and flight number.
- Blocked automated API polling and card Play/Resume toggles for `isManual` and points flights across `scheduler.ts`, `flightDb.getNextDueFlight()`, `/api/flights/[id]/check`, `/api/flights/[id]`, and `/api/flights/[id]/convert`.
- Replaced the locked manual checkbox in `TrackingModeSelector` with a **Points-Only Manual Tracking** badge and reset manual/pause flags when switching from Points back to Cash.
- Hid **Also Monitor Route Alternatives** and **Schedule Cadence Overrides** when automated checks are disabled, and collapsed **Schedule Cadence Overrides** by default when using global defaults.
- Added a **Tracked Flight** vs. **Alternative Flight on Route** toggle in `ManualPriceEntryModal` for logging competing flights onto an existing flight's history.

### Release v0.8.7
- Updated `SerpAPI`, `SearchApi.io`, and `FlightSentry-Scraper` adapters to fetch all itineraries when `maxStops` is set to Nonstop while keeping primary prices, baselines, all-time lows, and alerts scoped to non-stop fares.
- Added stop-category preservation (`ensureStopCategoryRepresentation`) so stored check metadata retains both non-stop and connecting itineraries within `maxStoredItineraries`.
- Added an ephemeral **Stops View** toggle in `HistoryModal` (`Include Stops` for non-stop flights and `Non-Stop Only` for flights allowing stops) that resets on close without modifying saved flight settings.
- Added dual `Non-stop` and `With stops` price readouts across Current Fare, Initial Baseline, All-Time Low/High, `PriceChart`, tooltips, `CarrierBreakdownTable`, and check history rows when previewing alternate stop filters.

### Release v0.8.6
- Enforced IATA carrier validation (`/^(?=[A-Z0-9]*[A-Z])[A-Z0-9]{2}$/`) and rejected `XX` and `UN` across UI inputs and API schemas.
- Renamed **Carrier Code** to **Carrier**, added optional **Booking Carrier** (`bookingAirline`, defaulting to `airline`) with explanatory tooltips, and replaced hardcoded airline substring checks with catalog lookups.
- Added non-blocking carrier compatibility warnings when points/miles currencies do not match the selected airline, alliance, or partner network, plus in-use currency removal checks in Settings.
- Renamed **Route Mismatch** to **Potential Route Mismatch** with an explanatory tooltip.
- Replaced dual dollar/percentage threshold inputs with a single `$` / `%` unit toggle in Flight Modal and Notification Settings.
- Updated `Paid` / `Initial` benchmark text on `FlightCard` to match the delta font size.

### Release v0.8.5
- Replaced query-based Google Flights links with a Protobuf `tfs` and `tfu` URL builder (`src/utils/googleFlightsUrl.ts`) supporting metro clusters, cabin classes, Standard vs. Basic Economy filtering, and active currency across cards, history modals, and alerts.
- Removed the HasData provider integration, settings, routing/quota references, and `/api-test` card, changing the provider selection grid to 3 columns.
- Added per-provider `Monthly Recurring` and `One-Time Credits` quota modes (`serpApiQuotaMode`, `searchApiQuotaMode`) in Settings and `QuotaRibbon`, skipping automatic monthly resets for one-time pools.
- Added multi-leg route disambiguation in the Flight Modal with clickable route pills when a flight number operates multiple legs.
- Updated Flight Modal route lookup triggers to wait for 2+ digits with a 1,200ms idle pause (600ms at 4+ digits), trigger on field blur, and provide an inline manual lookup button.
- Added configurable past flight retention (`pastFlightRetentionDays`), a **Clean Up Past Flights** confirmation modal in **Settings → General**, `GET`/`POST /api/flights/cleanup-past`, and a composite `price_history(flightId, status, checkedAt DESC)` index.

### Release v0.8.4
- Added `/api-test` page and `POST /api/dev/provider-test` endpoint gated by `ENABLE_API_TESTER=true` (returning `404` when unset or `false`).
- Added server-side saved credential resolution (incrementing provider quota counters) and per-provider temporary key/URL overrides (unpersisted and excluded from quota counters).
- Added raw upstream payload capture across `SerpAPI`, `SearchApi.io`, `HasData`, and `FlightSentry-Scraper` adapters with server-side secret redaction and collapsible JSON inspection.
- Added cross-provider itinerary parity checks flagging mismatches across carrier, flight number, price, stops, and departure/arrival times alongside per-provider latency and parsed flight counts.
- Updated `SearchApi.io` itinerary parsing to combine `departure_airport.date` and `arrival_airport.date` with departure/arrival times.

### Release v0.8.3
- Replaced `fast-flights-ts` with the `FlightSentry-Scraper` REST API adapter (`GET /api/v1/health` pre-flight check and `POST /api/v1/scrape` execution) and removed `fast-flights-ts` from `package.json` and `next.config.js`.
- Added SQLite `settings` columns and migrations for `flightsentryScraperEnabled`, `flightsentryScraperPrioritizeFirst`, `flightsentryScraperUrl`, `flightsentryScraperApiKey`, `flightsentryScraperPaused`, and `flightsentryScraperUsed`, and migrated `dataSourceStrategy` to `flightsentry-scraper`.
- Added Zod URL validation (`http:`/`https:`, no embedded credentials, trailing slashes stripped), masked API key input, and `fss_...` log redaction.
- Isolated `settings.circuitBreakerUntil` from `FlightSentry-Scraper` `429 RateLimited` and `503 Paused` responses, failing over to active metered providers without artificial pre-request jitter.
- Replaced `UnmeteredScraperCard` with `SelfHostedScraperCard` inside the unified priority stack in **Settings → Data Sources** with live health/quota inspection (`POST /api/settings/test-scraper`) and a scraper-first priority toggle.
- Updated `QuotaRibbon` with stacked hourly and daily rolling quota bars, remote pause indicators (`PAUSED (REMOTE)`), and `Paused` badges in history and logs.

### Release v0.8.2
- Added server-side 24-hour GitHub sync for `CHANGELOG.md` and `.github/announcements.json` with SQLite caching in `release_sync_state` and silent offline fallback.
- Added `GET`/`POST /api/updates` and `POST /api/updates/dismiss` endpoints with numeric SemVer heading parsing and Zod announcement schema validation.
- Added automatic 24-hour check toggle, manual **Check Now** button, **Update available** badge, and **Release Notes** / **Docker Hub** buttons in **Settings → General**.
- Added dismissible top update banner with **Dismiss for 24 hrs** and **Dismiss forever** persistence per version.
- Added dismissible announcement banners with `info` and `warning` styling, `expiresAt` and `maxVersion` filtering, inline `SafeRichText` rendering, and 5-minute visibility-aware polling.
- Added `.github/announcements.json` with inactive example entries covering warning and informational configurations.

### Release v0.8.1
- Restricted manual Origin and Destination overrides in Watching Flight and Booked Flight modes to single 3-letter IATA airport codes on both client and Zod schema validation, limiting co-location clusters to Watching Route and Route Alternatives.
- Kept the Dashboard Add Flight button enabled when data sources are paused, unconfigured, or exhausted, allowing Manual Mode and Points/Miles flight creation while blocking automated submissions until a source is active or Manual Mode is selected.
- Set QuotaRibbon to collapsed by default with `localStorage` persistence and decomposed it into `QuotaRibbonHeader`, `QuotaCategorySummaryPill`, and `QuotaSourceCard`.
- Added yellow (`>= 75%`) and red (`>= 95%`) quota threshold styling and remaining/exhausted indicators across QuotaRibbon and Data Sources settings.
- Excluded paused sources from collapsed QuotaRibbon category totals, adding amber full-pause and partial-pause indicators with per-provider breakdown tooltips.
- Updated QuotaRibbon touch targets to a 44px minimum and optimized layout for 375px+ mobile viewports.
- Hid redundant airline badges next to points/miles currency badges on Manual Mode flight cards and condensed rows.
- Increased contrast on single-airport location bubbles while keeping them visually dimmer than multi-airport co-location cluster bubbles.

### Release v0.8.0
- Added `POST /api/settings/datasource-usage`, `manualUsageSchema`, and `settingsDb.adjustProviderUsage` to increment or set metered API query counts with `Manual` audit log entries.
- Added manual query usage adjustment inputs, `+1 Query` buttons, and remaining quota indicators to metered provider cards in Data Sources settings.
- Created `SettingsModalPortal` and rendered `DataSourceLogsModal`, `CurrencyWarningModal`, and `UnsavedChangesModal` via `document.body` portals to eliminate the top viewport gap.
- Converted `DataSourceLogsModal` to full-screen on mobile viewports and added `Manual` status log badges.
- Updated Settings navigation to wrapping segmented pills on mobile viewports and standardized 44px touch targets across all five settings tabs.
- Extracted shared primitives (`SettingsIntroBanner`, `SettingsCard`, `SettingsSelect`, `cadenceOptions`) and decomposed General, Search Preferences, Data Sources, Scheduling, and Notifications tabs into domain card components.

### Release v0.7.9
- Aligned History Modal header, status row, airport bubbles, directional arrows, and alert chips with FlightCard styling.
- Added vertical boundary auto-flip to tooltips to prevent top-edge clipping.
- Converted History, Manual Price Entry, and Rebook modals to full-screen mobile layouts with 44px touch targets.
- Added mobile stacked cards and sorting controls for Carrier Breakdown below 768px.
- Added touch-friendly crosshair scrubbing and viewport-bounded tooltips to PriceChart.
- Fixed carrier and airport resolution in Manual Price Entry and Rebook modals for route-tracked and multi-airport flights.
- Extracted `useFlightHistory`, `HistoryChartSection`, `HistoryCheckBadges`, and `HistoryCheckRow` from HistoryModal.

### Release v0.7.8
- Refactored FlightCard and FlightCondensedView into shared domain components under `flightCardShared` and `flightCardCondensed`.
- Renamed `FlightCondensedView` to `FlightCardCondensed`.
- Added responsive stacked card layout for condensed view on viewports below 768px to eliminate horizontal scrolling.
- Renamed condensed table header to "Baseline & Notifications" and expanded Cabin & Tier column width.
- Abbreviated cabin class (E, E+, B, F) and fare tier (Std., Basic) badges in condensed view.
- Applied blue styling to airport bubbles with vibrant blue for metropolitan clusters and subtle blue for single airports.
- Harmonized route bubble and flight number badge dimensions across condensed view rows.
- Standardized directional price delta indicators (▼, ▲) across card and condensed views.
- Separated award points currency badge and check delta onto independent lines in condensed view.
- Hid redundant Paused badge on flights in manual or points mode.
- Added rebook savings badge to condensed table rows.

### Release v0.7.7
- Replaced single status pill with a dual-badge layout separating lifecycle state (Watching, Booked, Past) from operational mode (Paused, Manual).
- Standardized origin and destination display into a fixed 2-location bubble format with hover tooltips for metropolitan areas and regional clusters (e.g., LAX+).
- Added branded airline flight bubbles displaying carrier theme colors and flight numbers.
- Redesigned target alert display into a unified neutral metric chip with directional arrows and compact points formatting (e.g., 6k pts).
- Implemented boundary-aware tooltips that measure container edges and dynamically clamp horizontal position to eliminate viewport and card clipping.
- Anchored award points and currency badges directly adjacent to current price values.
- Removed redundant surge and drop tracking direction badges from card and table attribute rows.

### Release v0.7.6
- Fixed Fast-Flights error handling to track scraper exceptions and return RateLimited on anti-bot challenges or Error on connection failures instead of false SoldOut status.
- Added airline alliance expansion to member carrier codes across Fast-Flights, SerpAPI, SearchApi.io, and HasData query parameters and candidate filters.
- Fixed route search probe overwriting parent flight airline and flight number in the database with winning leg details.
- Fixed flight modal misclassifying route tracking monitors as flight number watches.
- Added verbose data source logging capturing HTTP status codes, captured itinerary counts, and specific failure reasons.

### Release v0.7.5
- Redesigned flight modal into modular sub-components with isolated sticky header, scrollable body, and fixed footer.
- Added three primary tracking modes: Watching Route, Watching Flight, and Booked Flight.
- Added booking date field defaulting to current date with support for past calendar dates.
- Added Points/Miles mode that hides price alerts, disables automated polling, and enforces manual tracking.
- Added manual tracking mode toggle to bypass automated scraping engines and log price points manually.
- Added unsaved changes protection dialog when attempting to dismiss dirty modal forms.
- Added max layover duration, excluded connecting airports, and max total trip duration search preferences.
- Integrated airline alliance recognition (Star Alliance, SkyTeam, oneworld) directly into airline input tags with member carrier tooltips and quick-add shortcut pills.
- Added instance-wide defaults in Settings for layover duration, total trip duration, and excluded connecting hubs.
- Standardized minimum 44x44px touch targets and full-height mobile viewport layout.

### Release v0.7.4
- Added Manual Price Entry modal for cash and award points flights with past-or-present date/time validation.
- Implemented flight and route association logic (timeline match vs. competing corridor fare).
- Added dedicated Rebook Flight modal locking original purchase price and logging rebook savings.
- Added "Log Rebook" action buttons to flight cards, condensed table rows, and history modal header.
- Added dynamic button swapping replacing the refresh button with manual check when automated polling is disabled.
- Locked purchase price and goal toggle when editing existing booked flights.
- Standardized monospace font formatting across history check logs.

### Release v0.7.3
- Added opt-in "Also Monitor Route Alternatives" dual flight and route tracking for watched and booked flights.
- Added alternative route scope selector for airport co-locations (exact airport vs. metro/regional clusters).
- Added watched-to-booked route adoption with quick-select options from lowest monitored flights.
- Added "Overlay Route Floor" toggle in Price History to overlay market floor and competitor trends on demand.
- Updated alert notifications to feature primary flight benchmarks with a compact secondary route alternatives table.
- Fixed flight number parser stripping digits on multi-digit flight numbers (e.g. AA 830).
- Fixed background settings polling resetting flight modal state during active user input.

### Release v0.7.2
- Added layover airport codes, column sorting, and expand/collapse to Carrier Breakdown.
- Compacted Price Chart hover tooltips to single-line summaries to eliminate clipping.
- Added operating carrier badges and lowest-price carrier indicators to Condensed View.
- Fixed tooltip boundary clamping, z-index clipping, and single-airport co-location badges.

### Release v0.7.1
- Added Search Preferences tab in Settings for instance-wide flight search defaults.
- Added instance defaults for cabin class, fare tier, max stops, redeye filtering, and airline inclusions/exclusions.
- Auto-populated new flight tracking modals from global search defaults.
- Added max stored itineraries setting (6–24) and carrier diversity engine toggle.
- Implemented carrier diversity algorithm guaranteeing at least 1 lowest fare per operating airline on route checks.
- Updated Carrier Breakdown Matrix with intermediate layover airport display, multi-departure inspection, and table sorting.
- Streamlined Price Chart hover scrubber to compact per-airline summaries with departure counts.
- Centered airline badge hover tooltips across cards, tables, and modal headers.
- Fixed single-destination airport co-location badge display in the Price History header.

### Release v0.7.0
- Application-wide domain terminology alignment: Watching and Booked
- Eliminated legacy references to "Planning to Book", "Upcoming", and "Active" in filter chips, modal titles, and status tooltips.
- Cleaned up database flight status enums with automatic migration transitioning legacy upcoming/active records to Watching or Booked.
- Added domain status indicator badges to the price history modal header.
- Updated flight creation, edit, and conversion modals to clearly reflect Watching and Booked workflows.

### Release v0.6.9
- Added points and award mileage currency tracking (e.g., AAvantage miles, TrueBlue points) for watched and booked flights.
- Added points currencies management on the General settings tab with quick-add presets and autosave.
- Filtered flight creation, editing, and convert-to-booked currency dropdowns to configured points currencies.
- Automatically disabled automated search checks for points flights to prevent unnecessary queries and conserve API quotas.
- Added integer points formatting (`pts`), coin badges, and disabled check states across dashboard cards, condensed view, and price history modals.

### Release v0.6.8
- Added support for IATA Metropolitan Area Codes (WAS, NYC, CHI, LON, PAR, TYO, etc.) and regional clusters (DFW/DAL, MIA/FLL/PBI/DJT, LAX basin, SFO bay).
- Added explicit opt-in buttons in the flight modal to switch to metro codes or include regional sister airports.
- Automatically expanded metro codes to constituent physical airport codes for upstream search providers (HasData, SerpApi, SearchApi, Fast-Flights).
- Captured physical leg origin and destination across search providers, displaying exact routes on the Carrier Breakdown Matrix, check logs, and chart tooltips.
- Converted Best Flight & Schedule in the Carrier Breakdown Matrix to a stacked 2-line layout to prevent column clipping.
- Expanded Flight Modal and History Modal maximum widths to 6xl on desktop displays.
- Added visibility-aware background polling and tab-focus synchronization across dashboard cards, quotas, and the History Modal.

### Release v0.6.7
- Enlarged settings autosave toast notification with status icons and enhanced visibility.
- Replaced generic autosave toasts with specific field and action messages across all settings tabs.
- Replaced hardcoded dollar symbols with active configured currency in alerts, modals, and toasts.
- Preserved dashboard filter, sort, and view layout in session storage across page navigation.
- Preserved Quota Ribbon collapsed state across visits via local storage.
- Replaced "Credit Claimed" phraseology with "Rebook Savings" across cards, modals, history logs, and alerts.

### Release v0.6.6
- Swapped PNR and departure date positions on booked flight modal.
- Moved departure date to top section of flight modal across all search modes.
- Added departure date parameter to route lookup telemetry and schedule auto-detection.
- Shortened fare restriction dropdown labels to "Standard (No Basic)" and "Basic / Unbundled".
- Adjusted fare restriction and cabin class container widths to prevent label clipping.

### Release v0.6.5
- Removed Market Corridor gauge from dashboard flight cards (retained in price history modal).
- Added current lowest price carrier bubble next to current price on watched flight cards.
- Removed redundant carrier bubble from header on booked flight cards.
- Replaced browser tooltips with custom instant tooltips on flight card and condensed view action buttons.

### Release v0.6.4
- Universal Settings Autosave: Removed manual save buttons; automatically persist updates on blur, change, or Enter key with immediate toast feedback.
- Decoupled Notification Testing: Replaced combined "Save & Test" actions with standalone "Test" triggers.
- Global Surge Alert Defaults: Added global minimum price increase dollar and percentage settings to database schema, migrations, and Notifications tab, inherited by flight cards, condensed view, and flight modal inputs.
- General Preferences Tab: Added a dedicated General tab in Settings displaying the instance currency selector, configured Docker container timezone, live local clock, application version, and developer links.
- App-Wide Currency Selector: Added support for 15+ world currencies (USD, EUR, GBP, CAD, AUD, JPY, etc.), formatting all prices and graphs with the active currency symbol, with safety warnings for existing flights and upstream currency passing to SerpAPI, SearchApi.io, HasData, and Fast-Flights.
- Flight Route Lookup Telemetry: Instrumented zero-quota route lookups to record queries in datasource_logs and added a live route lookup activity feed at the bottom of the Data Sources tab.

### Release v0.6.3
- Added flight stops search preference dropdown (Any, Nonstop, 1 stop or fewer, 2+ stops or fewer) with database migration and provider parameter passing.
- Enforced post-query itinerary filtering by maximum stops across SerpAPI, SearchApi.io, HasData, and Fast-Flights.
- Added stops indicator badges (Nonstop, ≤ 1 Stop, ≤ 2 Stops) to dashboard flight cards and condensed rows.
- Replaced comma-separated airline text inputs with interactive chip tag input supporting space, comma, and Enter triggers.
- Created centralized airline theme system (src/utils/airlineThemes.ts) with brand colors, names, and catchall aliases (e.g. SW, JB, Delta).
- Replaced native OS delay tooltips with instant (<150ms) CSS hover tooltips across flight cards, condensed view, and history modal.
- Fixed missing flight number input on booked flights and enforced required flight number validation.
- Hid irrelevant route search preferences (departure times, redeye, stops) and airline inclusion/exclusion filters when tracking goal is Booked.
- Fixed initial live price search skipping on booked flight creation.
- Added "Price Paid" source label for booking milestones and convert-to-booked history entries.
- Added in-place rebooking credit tracking, recording rebook milestones in price history and displaying credit claimed badges on cards and history logs.

### Release v0.6.2
- Redesigned Quota Ribbon into a collapsible 2-column grid with single-line provider entries and odd-item spanning.
- Added combined metered and unlimited query tallies to the collapsed Quota Ribbon header.
- Added dashboard filter toggles for All, Watching, and Booked flights with count badges.
- Standardized dashboard toolbar element heights.
- Applied distinct border accents and badges for Watching vs. Booked flights across card and condensed views.
- Ported cabin class, fare tier, redeye, and tracking direction badges to the condensed view.
- Added row click navigation to price history on condensed view rows through the status column.
- Replaced native browser confirm alerts with an in-app deletion confirmation modal.
- Assigned unique colors and descriptive tooltips to card action buttons.
- Replaced external link icon with the Google Flights logo across flight cards, condensed view, and history modal.
- Replaced single cheapest airline text on route cards with colored carrier bubble pills for operating airlines.
- Positioned Fast-Flights permanently at the bottom in a dedicated unmetered section and removed priority rank and reorder controls.
- Fixed Track Flight button remaining disabled after clicking Unpause All until manual page refresh.

### Release v0.6.0
- Added recurring monthly quota reset day selector (1st–31st) with automatic date calculation and shorter month clamping.
- Added departure time window filters (earliest and latest departure) with 15-minute stepper increments.
- Added "Exclude Redeye Flights" search filter to eliminate overnight departures.
- Added price increase tracking and surge alert notifications for prospective flights with custom dollar and percentage thresholds.
- Added in-place "Convert to Booked" action to transition watched flights to booked status while retaining all historical price data.
- Refined dashboard card layout and market corridor gauge padding to maintain balanced vertical spacing across multi-badge flights.

### Release v0.5.8: Bug Fixes
- Bug Fix: Synchronized Pause All and Resume All buttons with individual provider pause toggles.
- Bug Fix: Fixed cadence dropdown displaying "Do not check (Paused)" when set to unlisted intervals.
- Bug Fix: Fixed timezone bug preventing flight creation for the current day after 8:00 PM local time.
- Bug Fix: Replaced generic Fast-Flights error logs with specific failure reasons and prevented scraper errors from blocking provider failover.
- Bug Fix: Fixed SearchApi.io parameter mappings for cabin class and included airlines to resolve HTTP 400 errors during rotation.
- Bug Fix: Removed manual Save Strategy button and enabled autosave on dropdown selection.

### Release v0.5.6
- Installed `tzdata` in Alpine Docker container to ensure correct local timezone resolution.
- Added custom chevron indicator with right padding to scheduling and strategy select dropdowns.
- Re-architected Quota Ribbon grid to adapt dynamically to 2, 3, 4, 5, and 6 active data sources.
- Streamlined Fast-Flights scraper settings by removing redundant save buttons and adding autosave with confirmation toasts.
- Refined dashboard warning banner to replace "Configure Settings" with an immediate "Unpause All" action when automation is paused.
- Computed real-time minimum dollar and percentage drop alert thresholds on the flight edit modal.
- Added balanced right-aligned alert threshold targets to dashboard flight cards and condensed rows.
- Aligned Route Market Corridor calculations to strictly reflect tracked price history.
- Added persistent diagnostic query logging and log inspection modal per data source.
- Updated footer attribution link copy.

### Release v0.5.4
- Rounded all currency amounts across the application to whole dollars (no cents).
- Replaced global save button with granular saves per provider, routing strategy, schedule, and alert thresholds.
- Streamlined notification channel cards to a single "Save & Test" action.
- Added in-app unsaved changes modal guarding tab switches and dashboard navigation.
- Removed operating hours in favor of daily check start time with 24-hour schedule preview.
- Standardized schedule cadence selectors to curated dropdowns with a pause option.
- Added data source badges to price history check logs.
- Added independent quota reset dates for metered API providers.
- Made upper region of flight cards and condensed rows clickable to open history.
- Added direct Google Flights links to flight cards and condensed rows.
- Disabled flight creation when data sources are unconfigured, paused, or live lookup fails.
- Footer Updates

### Release v0.5.2
- Updated DataSourcesTab provider cards to match Query Routing Strategy background styling.
- Added right padding to Query Routing Strategy dropdown selector.
- Replaced priority order chevrons with bordered button controls.
- Expanded FlightModal container width to max-w-4xl and aligned departure date, fare restrictions, and cabin class into a 3-column row.
- Updated TrackingGoalSection and AlertThresholdsSection containers to match settings card styling.
- Removed manual Initial Baseline Price input in favor of automated live fare detection on save.
- Added client-side and server-side validation blocking departure dates in the past.
- Added Google Flights deep-link buttons to HistoryModal header and individual price check rows.
- Replaced RouteCorridorSummary rainbow bar with continuous range gradient and circular indicator marker.
- Replaced Active and Expired flight statuses with Upcoming and Past across database schema, scheduler, validation, and UI.
- Added collapsible Past Flights section to dashboard to group departed flights.
- Disabled automated background checks and manual check API triggers for past flights.
- Removed citation artifacts across settings tabs and flight modal components.

### Release v0.5.0
- Breakup monolithic files
    - FlightModal.tsx
    - SettingsForm.tsx
    - HistoryModal.tsx
    - PriceChart.tsx
    - apprise.ts
    - routeIntelligence.ts
- Removed duplicated logic in FlightCard.tsx and FlightCondensedView.tsx

### Release v0.4.5
- Added multi-carrier price trend plotting to PriceChart for route searches.
- Added carrier filter pill bar above chart with individual airline toggles.
- Added synchronized crosshair scrubber displaying unified price comparisons across operating carriers on hover.
- Added dedicated brand color palette for DL, AA, UA, B6, WN, AS, and F9 with lightness-bounded HSL fallback.
- Added Route Corridor summary header displaying Current Route Floor, All-Time Low, All-Time High, and market spread gauge.
- Added compact Route Corridor spread gauge to dashboard flight cards.
- Added Carrier Breakdown Matrix table below price chart displaying best flight schedule, current lowest fare, historical range, and check delta.
- Enriched price drop notifications with winning airline code, flight number, competing fare breakdown, and Google Flights deep-link.
- Extended price_history table schema and migrations with airline, flightNumber, metadata, and sourceUsed columns.
- Updated SerpAPI, SearchApi.io, HasData, and Fast-Flights parsers to retain all returned itineraries in check metadata.

### Release v0.4.0
- Merged Provider Priority Order ranking list and configuration cards into a single unified stack of reorderable cards.
- Implemented fixed rank positions with visual disabled states, skipping inactive providers at runtime without shifting rankings.
- Added HasData external flight search provider with cabin tier, airline filtering, and rate-limit detection.
- Prioritized active unmetered scraper providers before metered APIs regardless of active routing strategy.
- Added randomized jitter delays to scraping providers to mitigate anti-bot and CAPTCHA rate limits.
- Added disclaimer banners for unmetered scrapers regarding residential connection requirements.
- Implemented SQLite-backed persistent atomic pointer for Round-Robin rotation across worker and web containers.
- Added "Balanced Usage" routing strategy directing queries to the active provider with the lowest percentage of quota consumed.
- Retained "Exhaust Quota" priority failover strategy.
- Added contextual guidance blurb and static strategy descriptions to Data Sources settings.
- Added debounced flight route lookup on carrier code and flight number input using zero-quota public aviation schedules.
- Added confirmation alert when origin and destination are auto-populated from schedule lookup.
- Added mismatch warning alert when manually typed airport pairs differ from schedule lookup results with 1-click adoption.
- Maintained editable airport code inputs to support seasonal and charter route changes.
- Added modular notification cards for Discord Webhook, Slack Webhook, Generic Webhook, and SMTP Email.
- Added independent enable toggles per notification channel that preserve stored credentials when toggled off.
- Added isolated "Save" and "Save & Test" actions per channel, replacing global notification tests with single-channel validation.

### Release v0.3.5
- Added separate tracking goals for flights: "Planning to Book" (prospective fare tracking) and "Already Booked" (purchase price and rebooking credit drop tracking).
- Added purchase price and booking confirmation (PNR) tracking with specialized rebooking credit alert notifications.
- Added per-flight alert threshold overrides for dollar and percentage drop alerts.
- Added  checkboxes in the flight modal for pausing automated price checks and muting notifications.
- Reorganized flight modal layout placing Fare Restrictions and Cabin Class onto a dedicated row to prevent label clipping.
- Added locked search mode indicator when editing existing flights to preserve historical tracking integrity.
- Added dynamic inheritance placeholders in the flight modal pulling current global defaults for cadences and drop thresholds.
- Updated price history graphs and intraday logs to plot against purchase price benchmarks when present.
- Added real-time quota ribbon synchronization across manual price checks and flight creations without requiring page reloads.
- Added responsive mobile navigation hiding text labels on smaller screens to maximize viewport space.
- Realigned Settings page header outside the container bounding box to match Dashboard layout.
- Reorganized Query Routing Strategy onto its own full-width row with dedicated explanatory subtext.
- Renamed execution order priority to Provider Priority Order with chevron up/down controls.
- Added contextual inheritance banners across Scheduling and Notifications settings tabs.
- Defaulted all external search APIs to unchecked (disabled) for fresh database initializations.

### Release v0.3.0
- Replaced search mode radio buttons with clickable cards in the flight modal.
- Equalized input and select dropdown heights across the flight modal.
- Renamed Baseline Price to Initial Price and added automated price lookup.
- Added separate controls for Fare Restrictions and Cabin Class.
- Removed Target Alert Price field.
- Fixed state reset bug carrying over dates and schedule metrics between modal opens.
- Displayed airline inclusion and exclusion filters on flight cards and condensed rows.
- Updated flight card typography to display route or flight number above departure date.
- Added flight edit button to cards and condensed view.
- Added toggle between Card View and Condensed Table View.
- Added dashboard sort options defaulting to soonest departure date.
- Refactored quota ribbon to auto-fit active sources and added per-source pause buttons.
- Renamed global automation pause button.
- Updated manual price checks to reschedule the flight queue immediately.
- Replaced history flyout drawer with a centered modal.
- Added SVG price history graph with baseline reference line and hover tooltips.
- Added intraday price delta and timestamp grouping to price history.

### Release v0.2.5
- Enforced dark mode and removed the theme toggle button from navigation.   
- Replaced gray and indigo colors with a custom gunmetal and slate palette.   
- Restyled buttons, cards, and quota bars, and widened the settings page.

### Release v0.2.0
- Added logo to the application header.
- Updated header title font to monospace and set site-wide accent color to Slate (#64748b).
- Added footer displaying the version from package.json linked to the changelog.
- Added footer links with icons for personal website, GitHub, Docker Hub, and Buy Me a Coffee.
- Implemented SerpAPI data source for route searches and flight number tracking.
- Implemented SearchApi.io data source with cabin tier and airline filter support.
- Implemented Fast-Flights data source.
- Implemented round-robin rotation across active data sources.
- Updated Settings fallback strategy option to Round-Robin.
- Updated flight modal to require origin and destination IATA codes for all search modes.
- Added console logging for query routing, API responses, and flight matching.

### Release v0.1.5
- Redesigned the Settings page into a multi-tab layout (Data Sources, Scheduling, Notifications).
- Added independent enable toggles, API keys, and monthly quotas for SerpAPI, SearchAPI, and Fast-Flights.
- Implemented fallback strategy modes (Sequential Query vs. Exhaust Quota) and a custom execution priority list.
- Added dynamic quota tracking ribbons to the main dashboard for all enabled data sources.
- Replaced the external Apprise container with a native Node.js notification dispatcher.
- Added native SMTP email and Webhook (Discord, Slack) configuration fields to Settings.
- Added a global notification enable/disable toggle to Settings.
- Added a dedicated mute toggle for individual flights within the tracking modal.
- Added a test notification button to validate SMTP and Webhook configurations directly from the UI.