# FlightSentry Roadmap

*Last updated: 2026-12-03*  
*Current Version: v1.0.20*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.21: Deduplication, Monolith Decomposition & Test Coverage
- **Consolidate Duplicated Domain, Settings, Provider & Route Helpers**
  - *Problem:* Identical helper logic is duplicated across multiple modules: `pointsCurrencies` JSON parsing (7 copies), `isBookedFlight` checks (8+ copies), flight context label formatting (`searchTelemetry.ts` vs. `searchEvents.ts`), `resolveCarrierInput` (5 copies), `normalizeStrategyOrder` & settings patch diffing (`SettingsForm`, `OnboardingModal`, `DataSourcesTab`, `DataSourcesStep`, `serverPreload`, `datasource.ts`), `NO_STORE_HEADERS` & positive integer path-param parsing (16+ API routes), webhook `fetch` + HTML error stripping (`discord.ts`, `slack.ts`, `generic.ts`), and Google Flights JSON leg/layover mapping (`serpapi.ts` and `searchapi.ts`).
  - *Proposed Solution:* Extract single shared utilities (`parsePointsCurrencies`, `isBookedFlight`, `formatFlightSearchContext`, `resolveCarrierInput`, `settingsHelpers.ts`, `httpHeaders.ts`, `sharedWebhook.ts`, and `googleFlightsJsonMapper.ts`) and refactor all callers to import them directly.
- **Decompose Remaining Oversized Modals, Sections & Dashboard State**
  - *Problem:* `ConvertFlightModal.tsx` (~530 lines), `EmailQueueEditModal.tsx` (~465 lines), `DashboardClient.tsx` (~450 lines), `OnboardingModal.tsx` (~445 lines), and `PricingAndAlertsSection.tsx` (~415 lines) combine state hooks, persistence effects, validation, and multi-mode JSX in single files.
  - *Proposed Solution:* Split `ConvertFlightModal` (`useConvertFlightState.ts` + form sub-sections), `EmailQueueEditModal` (`useEmailQueueEditState.ts` + field sections), `OnboardingModal` (`useOnboardingAutoSave.ts` + `OnboardingStepperHeader.tsx`), `PricingAndAlertsSection` (`BaselineFareCard.tsx`, `AlertDirectionAndThresholds.tsx`, `TrackingTogglesCard.tsx`), and extract `useDashboardPreferences.ts` + `DashboardModals.tsx` from `DashboardClient.tsx` while replacing `JSON.stringify` dirty/poll comparisons with shallow field checks.
- **Deterministic Search Progress Correlation & Bounded Parallel IMAP Scanning**
  - *Problem:* `useSearchProgress.ts` pairs optimistic client search notifications with backend `search_telemetry` rows using a fuzzy `-3s..+20s` timestamp window, and `scanAllEnabledAccounts()` polls IMAP accounts sequentially so one slow server blocks remaining accounts.
  - *Proposed Solution:* Pass an optional client correlation token (`X-Search-Token`) from manual check/lookup requests into `beginSearchTelemetry` for exact pairing in `useSearchProgress.ts`, add runtime array/object guards around `metadata` / `latestMetadata` JSON parsing, and poll enabled IMAP accounts with bounded concurrency via `Promise.allSettled`.
- **Dead-Code Sweep & Expanded Unit / API Regression Tests**
  - *Problem:* Dead exports and outdated config/copy remain (`flightDb.getNextDueFlight`, `apiRequestLogsDb.listRecent`, unused `RouteCorridorCoLocationSection` import in `RouteSection.tsx`, unused `_text` param in `isKnownTravelSender`, `export * from '../crypto'` in `emailScanner/index.ts`, unused re-exports in `GeneralTab.tsx`, deprecated `swcMinify` in `next.config.js`, and legacy `Fast-Flights`/`HasData` names in `.github/announcements.json`), and `tests/` lacks coverage for `/api/v1/*` auth/scopes, `routeIntelligence`, and `flights` service flows.
  - *Proposed Solution:* Remove all dead exports/imports/config keys, update `.github/announcements.json` example copy to reference `OpenFareScraper` and current providers, and add Vitest suites covering `/api/v1/*` bearer scopes & rate limits, `stopMetrics`/`carrierDiversity`, and `createFlight`/`convertFlight`/`rebookFlight`.

### Release v1.0.22: Design System (`DESIGN_GUIDE.md`) & UX Nitpick Polish
- **Upgrade Remaining Sub-`44px` Mobile Controls & Refactor `MaskedSecretInput`**
  - *Problem:* Twelve interactive mobile controls (`FloatingToast`, `HelpCenterView` clear button, `MaskedSecretInput` clear button, `PointsCurrenciesCard` remove pills, `SelfHostedScraperCard` refresh button, `RawPayloadViewer` copy button, `ParityComparisonPanel` Google Flights link, `EmlSourceInput` remove button, `FlightIdentitySection` & `ConnectingLegsSection` lookup buttons, `AirlineTagInput` remove buttons, and password visibility toggles in `LoginForm`, `CredentialsCard`, and `DisableAuthModal`) render at `28px`–`36px` below the `sm` breakpoint, and `MaskedSecretInput.tsx` uses a `setTimeout(..., 0)` read-only input swap to focus.
  - *Proposed Solution:* Standardize all 12 controls to `min-h-[44px] min-w-[44px]` below `sm` (`640px`) per `DESIGN_GUIDE.md` Section 6, add `Max-Age` and HTTPS `Secure` flags to client preference cookies, and refactor `MaskedSecretInput.tsx` to manage focus without `setTimeout` DOM swapping.
- **Fix Invalid `py-0.2` Tailwind Utilities, Raw `<select>` Wrappers & SVG Fonts**
  - *Problem:* Eleven components use non-existent `py-0.2` Tailwind classes that generate no CSS; `FlightModal`, `SearchPreferencesSection`, `CadenceOverridesSection`, `ConvertFlightModal`, `TrackingModeSelector`, `ApiAuthBar`, and `EndpointTryConsole` hand-roll raw `<select>` elements instead of sharing `SettingsSelect`; and `PriceChart.tsx` hardcodes `fontFamily="sans-serif"` on SVG axis labels instead of the app's monospace stack.
  - *Proposed Solution:* Replace all `py-0.2` classes with valid `py-0.5` utilities, promote `SettingsSelect` to a shared common select component used across modals and API docs, and align `PriceChart.tsx` SVG text and misleading `font-sans` overrides to the terminal monospace theme.
- **Standardize Sticky Modal Footers & Centralized `ModalShell` Scroll Locking**
  - *Problem:* `DeleteConfirmationModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `EmailQueueEditModal` render action buttons inside the scrolling body instead of sticky `ModalShell` footers, and background body scroll locking (`document.body.style.overflow = 'hidden'`) is only wired inside `OnboardingModal` rather than centrally in `ModalShell`.
  - *Proposed Solution:* Add ref-counted `document.body` scroll locking to `ModalShell.tsx` (removing the duplicate effect in `OnboardingModal.tsx`), and move modal action bars into sticky `ModalShell` footers using `flex-col-reverse sm:flex-row` per `DESIGN_GUIDE.md` Section 5.2.
- **Polish Stale Copy, Segmented Toggles, Clipboard Utility & `xl` Table Breakpoint**
  - *Problem:* `SettingsForm.tsx` contains a stale developer message (*"ensure src/app/api/settings/datasource-usage/route.ts exists and rebuild container"*), `RawPayloadViewer.tsx` uses deprecated `document.execCommand('copy')`, `PasskeyLoginButton`, `HistoryStopFilterBar`, and `ManualPriceEntryModal` deviate from `DESIGN_GUIDE.md` button/segmented active tokens, and `DashboardToolbar` / `FlightCardCondensed` rely on an arbitrary `min-[1287px]` breakpoint.
  - *Proposed Solution:* Replace the stale error message with clean user-facing copy, centralize clipboard writes in a modern helper, align segmented toggles and `PasskeyLoginButton` to canonical `DESIGN_GUIDE.md` variants, and tighten `CondensedFlightRow` horizontal padding so Condensed View activates cleanly at Tailwind's standard `xl:` (`1280px`) breakpoint.

### Release v1.0.23: Pre-Launch Field Testing & Final Remediations
- **End-to-End Field Test Remediations**
  - *Problem:* Multi-day live homelab testing of the single-container Docker image across real airline emails, OpenFareScraper + metered API failovers, mobile viewports, and reverse-proxy/Passkey authentication typically surfaces minor edge cases before public release.
  - *Proposed Solution:* Reserved buffer release to resolve any issues discovered during live dogfooding of `v1.0.20`–`v1.0.22`.

### Release v1.0.20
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

### Release v1.0.21
- Remediations

### Release v1.0.22: Field Test Remediations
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