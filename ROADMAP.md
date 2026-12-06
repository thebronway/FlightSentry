# FlightSentry Roadmap

*Last updated: 2026-12-05*  
*Current Version: v1.0.24*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.25: Hack cleanup
- **Replace Brittle Regex Hacks in `schemaOrgParser.ts`, `icsParser.ts` & `emailScanner`**
  - *Problem:* `schemaOrgParser.ts` uses regexes to scrape `<script type="application/ld+json">` tags and test for `itemscope` instead of Cheerio DOM selectors, uses `!/^[A-Z]{3}$/i.test(rawCurrency)` instead of `isPointsCurrency()`, and validates airport codes with raw `/^[A-Z]{3}$/` instead of `isValidIataAirport()`. Additionally, PNR regexes conflict across `schemaOrgParser.ts` (`5–8` chars) and `aviationValidator.ts` (`5–7` chars), `icsParser.ts` regex-scans raw text for `METHOD:CANCEL` and airport pairs, and `/^\d{4}-\d{2}-\d{2}/.test(...)` is duplicated across 7 files.
  - *Proposed Solution:* Parse JSON-LD and Microdata in a single Cheerio DOM pass in `schemaOrgParser.ts`, use `isPointsCurrency()` for currency classification, route `schemaOrgParser.ts` and `icsParser.ts` airport extraction through `isValidIataAirport()`, unify PNR validation into one shared helper, inspect `node-ical` calendar `method` metadata directly, extract a shared `extractIsoDatePrefix()` utility, and add regression tests.
- **Replace Raw MIME `VCALENDAR` Regex Scanning in `envelopeUnwrapper.ts`**
  - *Problem:* `extractInlineCalendarPayloads()` in `src/services/emailScanner/envelopeUnwrapper.ts` converts the raw MIME `Buffer` to UTF-8 and scans it with `/BEGIN:VCALENDAR[\s\S]*?END:VCALENDAR/gi`, which fails on Base64-encoded `text/calendar` parts and leaves quoted-printable soft line breaks (`=\r\n`) intact.
  - *Proposed Solution:* Inspect `mailparser`'s decoded `text/calendar` MIME parts/attachments directly rather than regex-scanning raw RFC 822 buffers, falling back only to decoded text bodies when needed.
- **Consolidate Duplicated Time-Parsing & Event-Classification Regexes**
  - *Problem:* Clock-time parsing is split across three separate regex implementations (`cleanDisplayTime()` and `normalizeScheduleTime()` in `src/utils/scheduleTime.ts`, plus `parseTimeMinutes()` in `src/utils/routeIntelligence/itineraryFilter.ts`), while cancellation and schedule-change keyword regexes are duplicated with slight drift across `schemaOrgParser.ts`, `icsParser.ts`, and `identityExtractor.ts`.
  - *Proposed Solution:* Route `cleanDisplayTime()` and `parseTimeMinutes()` through `normalizeScheduleTime()` as a single parser, and extract shared cancellation/schedule-change classification helpers in `src/services/emailScanner/parser/identityExtractor.ts`.
- **Replace Fragile `Content-Disposition`, HTML-Error & Hostname Regexes**
  - *Problem:* `JsonExportCard.tsx` and `SqliteSnapshotCard.tsx` duplicate `disposition.match(/filename="([^"]+)"/i)` (missing unquoted or RFC 5987 `filename*=` headers); `sharedWebhook.ts` detects HTML error pages via `/^<!doctype\s+html|^<html\b/i` without checking the `Content-Type` header; and `smtpHostSchema`, `imapHostSchema`, and `importBackup.ts` all duplicate `/^[a-zA-Z0-9.-]+$/` for host validation (accepting malformed strings like `...` while rejecting IPv6 literals).
  - *Proposed Solution:* Extract a shared `parseContentDispositionFilename()` helper for backup downloads, check `res.headers.get('content-type')` alongside the HTML fallback in `sharedWebhook.ts`, and centralize hostname/IP validation in `src/utils/ssrfValidation.ts`.

### Release v1.0.26: Design System (`DESIGN_GUIDE.md`) Polish & Pre-Launch Field Testing
- **Upgrade Remaining Sub-`44px` Mobile Controls & Refactor `MaskedSecretInput`**
  - *Problem:* Twelve interactive mobile controls (`FloatingToast`, `HelpCenterView` clear button, `MaskedSecretInput` clear button, `PointsCurrenciesCard` remove pills, `SelfHostedScraperCard` refresh button, `RawPayloadViewer` copy button, `ParityComparisonPanel` Google Flights link, `EmlSourceInput` remove button, `FlightIdentitySection` & `ConnectingLegsSection` lookup buttons, `AirlineTagInput` remove buttons, and password visibility toggles in `LoginForm`, `CredentialsCard`, and `DisableAuthModal`) render below `44px` on `< sm`, and `MaskedSecretInput.tsx` uses a `setTimeout(..., 0)` read-only input swap causing focus/mask confusion.
  - *Proposed Solution:* Standardize all 12 controls to `min-h-[44px] min-w-[44px]` below `sm` (`640px`), add `Max-Age` and HTTPS `Secure` flags to client preference cookies, and refactor `MaskedSecretInput.tsx` to manage focus cleanly without `setTimeout` DOM swapping.
- **Fix Invalid `py-0.2` Utilities, Raw `<select>` Wrappers, Sticky Modal Footers & Stale Copy**
  - *Problem:* Eleven components use invalid `py-0.2` Tailwind classes; several modals and API docs hand-roll `<select>` tags instead of `SettingsSelect`; `DeleteConfirmationModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `EmailQueueEditModal` keep action buttons inside the scrolling body; `PriceChart.tsx` hardcodes `fontFamily="sans-serif"`; `SettingsForm.tsx` has a stale developer error string; `RawPayloadViewer.tsx` uses `document.execCommand('copy')`; and Condensed View uses an arbitrary `min-[1287px]` breakpoint.
  - *Proposed Solution:* Replace `py-0.2` with `py-0.5`, adopt `SettingsSelect` across modals/API docs, move modal action bars into sticky `ModalShell` footers, switch `PriceChart` SVG labels to monospace, clean up stale copy and clipboard helpers, align Condensed View to `xl:` (`1280px`), and complete live homelab field-testing ahead of `v1.1.0`.

### Release v1.0.26: Pre-Launch Field Testing & Final Remediations
- **End-to-End Field Test Remediations**
  - *Problem:* Multi-day live homelab testing of the single-container Docker image across real airline emails, OpenFareScraper + metered API failovers, mobile viewports, and reverse-proxy/Passkey authentication typically surfaces minor edge cases before public release.
  - *Proposed Solution:* Reserved buffer release to resolve any issues discovered during live dogfooding of `v1.0.20`–`v1.0.22`.

### Release v1.0.27
- Look for hacks
- Look for non stable components
- Look for monolthic files / lack of folder organization
- Look for security issues
- Look for things that do not follow best practices 
- Look for missing/deprecated/no longer used imports
- Look for duplicate components that should be reused instead
- Look for inconsistent theming or elements
- Look to clean up database alters, no one has old database, clean up to make it better
- Every above item should be its own phase, and then when developing a plan, reference previous findings
- Make a plan for another ai for fixes over next several releases, no fixes today. Be clear and concise.

### Release v1.0.28
- Remediations

### Release v1.0.29: Field Test Remediations
- Remediations

### Release v1.1.0: Public Release & Documentation Site Launch
- README finalize (logos, organization, link to website, concise overview)
- Final Pre-Launch Security Audit
- GitHub & Docker Hub Release
- Site Launch
  - User Guide, Quickstart Guide, and API Documentation
  - Sections and layout for both **FlightSentry** and **OpenFareScraper** (including API documentation)
  - Follow `DESIGN_GUIDE.md` (additional marketing/documentation elements permitted)
  - Capture updated product screenshots (no public demo or hosted version at launch)


- Changes auto-saved · Editable anytime in Settings flickers on onboarding modal sometimes
  - other things slightly flicker when updating in orboarding modal
- when entering an API key, I put it in, the help text reappears, but then if I click out it shows the… That's fucking confusing.
- Round-Trip Pricing (Especially International Flights):
- Passenger Count (Adults > 1) for Group/Family Seat Buckets: