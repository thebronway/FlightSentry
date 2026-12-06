# FlightSentry Roadmap

*Last updated: 2026-12-06*  
*Current Version: v1.0.25*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

  ### Release v1.0.26: Modal Backdrop Stability, Background Repaint Prevention & Onboarding UX Polish
- **Stabilize `ModalShell` Mounting, Scrollbar Gutter & Backdrop-Blur Compositing**
  - *Problem:* `ModalShell.tsx` initializes `const [mounted, setMounted] = useState(false)` on every mount while parent modals (`HistoryModal`, `FlightModal`, `EmailQueueModal`, etc.) conditionally unmount `<ModalShell>` when closed, forcing a two-pass mount cycle on every modal open. When `acquireModalLock()` sets `document.body.style.overflow = 'hidden'` on pass two without scrollbar width compensation or `scrollbar-gutter: stable`, centered `max-w-7xl` page content shifts horizontally underneath `backdrop-blur-sm`. Additionally, `HistoryModal.tsx` omits `[overflow-anchor:none]` on its scrollable body, and eight modal/section components reference `animate-in`, `fade-in`, and `zoom-in-95` utilities without `tailwindcss-animate` installed.
  - *Proposed Solution:* Guard portal rendering in `ModalShell.tsx` directly with `typeof document !== 'undefined'` instead of a two-pass `mounted` state, add `scrollbar-gutter: stable` on `html` in `src/app/globals.css` (with `padding-right` scrollbar width compensation in `modalState.ts` as a fallback), promote `ModalShell`'s backdrop and dialog panel to dedicated GPU layers (`transform-gpu`), add `[overflow-anchor:none]` to `HistoryModal.tsx`'s scroll container, and remove no-op `tailwindcss-animate` classes across modal components.
- **Stop Mount-Order Polling Races, Redundant SSR Hydration Fetches & Banner Layout Shifts**
  - *Problem:* Because React executes child `useEffect` hooks bottom-up, `QuotaRibbon.tsx` and `DashboardClient.tsx` run their mount effects before `ModalShell.tsx` calls `acquireModalLock()`, causing `isAnyModalOpen()` to return `false` on direct modal routes (`/dashboard/flights/[id]`, `/dashboard/flights/new`, `/dashboard/onboarding`). Both components also immediately re-fetch `/api/flights`, `/api/settings`, and `POST /api/settings/test-scraper` despite server preloading in `dashboard/layout.tsx`, mutating badge/loading heights behind open modal backdrops when responses resolve. Meanwhile, `useFlightHistory.ts` fires duplicate mount fetches on open and calls `setHistory(data)` with a new array reference every 30s and on window `focus`, `useSearchProgress.ts` polls `/api/flights/search-telemetry` every 4s behind open modals, and `src/app/layout.tsx` does not pass preloaded `updateStatus` into `SystemBanners.tsx`, causing top banners to pop in after hydration.
  - *Proposed Solution:* Skip initial client mount fetches in `DashboardClient.tsx` and `QuotaRibbon.tsx` when SSR preload props (`initialFlights`, `initialSettings`, `initialScraperHealth`) are present and gate refreshes on `routeModal.type === 'none' && !isAnyModalOpen()`; consolidate the two `useEffect` hooks in `useFlightHistory.ts` and shallow-compare incoming `PriceHistory[]` records before calling `setHistory`; pause idle 4s/focus polling in `useSearchProgress.ts` while `isAnyModalOpen()` is true unless a client-initiated search token is active; and pass `initialStatus={updateStatus}` from `RootLayout` into `SystemBanners.tsx`.
- **Fix Onboarding Auto-Save Re-Renders, 1-Second Clock Repaints & Secret Input Masking**
  - *Problem:* In `useOnboardingAutoSave.ts`, background 500ms debounced saves toggle React state (`setIsAutoSaving(true)` -> `false`) even though `isAutoSaving` is unused by `OnboardingModal.tsx`, triggering two full step-tree re-renders shortly after every input change. When `PATCH /api/settings` resolves, `useOnboardingAutoSave.ts` merges `has*`/`masked*` flags while retaining the user's plaintext draft string, whereas `SettingsForm.tsx` overwrites state with sanitized empty secret strings—causing `MaskedSecretInput.tsx` to swap placeholders mid-edit and behave inconsistently on blur between Onboarding and Settings. In addition, `SystemTimezoneCard.tsx` ticks `setInterval(..., 1000)` underneath open Settings modals (forcing `backdrop-blur-sm` to recomposite every second), and `SettingsForm.tsx` triggers full `router.push` server round-trips on local tab switches.
  - *Proposed Solution:* Replace `isAutoSaving` state in `useOnboardingAutoSave.ts` with an internal `useRef` so background auto-saves do not re-render `OnboardingModal`; unify secret draft lifecycle in `MaskedSecretInput.tsx`, `useOnboardingAutoSave.ts`, and `SettingsForm.tsx` so saved masked previews only activate after explicit blur/commit and helper/placeholder copy stays stable while typing; pause `SystemTimezoneCard.tsx`'s 1-second interval when occluded by a modal (via `subscribeModalState` unless rendered inside the active modal); and keep Settings tab switches client-instant without redundant RSC layout reloads.
- **Prevent Queue Refresh Body Collapse, Late Default Races & Scrolling Modal Action Bars**
  - *Problem:* `EmailQueueModal.tsx` calls `setLoading(true)` on every `fetchQueue()` invocation even when `items.length > 0`, unmounting all `EmailQueueItemCard` rows to show `"Loading pending email events..."` before snapping the list back open. In `useFlightModalState.ts` and `useConvertFlightState.ts`, if `defaultSettings` resolves asynchronously after `isOpen` transitions, global search defaults are missed or re-trigger initialization effects. Finally, `EmailQueueEditModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `DeleteConfirmationModal` render their submit/cancel buttons inside scrolling `<form>` bodies rather than sticky `ModalShell` footers.
  - *Proposed Solution:* Split initial `loading` (`items.length === 0`) from background `isRefreshing` in `EmailQueueModal.tsx` so queue refreshes update items in place; guard late `defaultSettings` hydration in `useFlightModalState.ts` and `useConvertFlightState.ts` without resetting dirty user edits; and extract action bars into sticky `ModalShell` footers (`border-t border-gunmetal-border bg-gunmetal-card flex-shrink-0`) across `EmailQueueEditModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `DeleteConfirmationModal`.

### Release v1.0.27: Design System (`DESIGN_GUIDE.md`) Polish & Pre-Launch Field Testing
- **Upgrade Remaining Sub-`44px` Mobile Controls & Refactor `MaskedSecretInput`**
  - *Problem:* Twelve interactive mobile controls (`FloatingToast`, `HelpCenterView` clear button, `MaskedSecretInput` clear button, `PointsCurrenciesCard` remove pills, `SelfHostedScraperCard` refresh button, `RawPayloadViewer` copy button, `ParityComparisonPanel` Google Flights link, `EmlSourceInput` remove button, `FlightIdentitySection` & `ConnectingLegsSection` lookup buttons, `AirlineTagInput` remove buttons, and password visibility toggles in `LoginForm`, `CredentialsCard`, and `DisableAuthModal`) render below `44px` on `< sm`, and `MaskedSecretInput.tsx` uses a `setTimeout(..., 0)` read-only input swap causing focus/mask confusion.
  - *Proposed Solution:* Standardize all 12 controls to `min-h-[44px] min-w-[44px]` below `sm` (`640px`), add `Max-Age` and HTTPS `Secure` flags to client preference cookies, and refactor `MaskedSecretInput.tsx` to manage focus cleanly without `setTimeout` DOM swapping.
- **Fix Invalid `py-0.2` Utilities, Raw `<select>` Wrappers, Sticky Modal Footers & Stale Copy**
  - *Problem:* Eleven components use invalid `py-0.2` Tailwind classes; several modals and API docs hand-roll `<select>` tags instead of `SettingsSelect`; `DeleteConfirmationModal`, `ManualPriceEntryModal`, `RebookFlightModal`, and `EmailQueueEditModal` keep action buttons inside the scrolling body; `PriceChart.tsx` hardcodes `fontFamily="sans-serif"`; `SettingsForm.tsx` has a stale developer error string; `RawPayloadViewer.tsx` uses `document.execCommand('copy')`; and Condensed View uses an arbitrary `min-[1287px]` breakpoint.
  - *Proposed Solution:* Replace `py-0.2` with `py-0.5`, adopt `SettingsSelect` across modals/API docs, move modal action bars into sticky `ModalShell` footers, switch `PriceChart` SVG labels to monospace, clean up stale copy and clipboard helpers, align Condensed View to `xl:` (`1280px`), and complete live homelab field-testing ahead of `v1.1.0`.

### Release v1.0.28: Pre-Launch Field Testing & Final Remediations
- **End-to-End Field Test Remediations**
  - *Problem:* Multi-day live homelab testing of the single-container Docker image across real airline emails, OpenFareScraper + metered API failovers, mobile viewports, and reverse-proxy/Passkey authentication typically surfaces minor edge cases before public release.
  - *Proposed Solution:* Reserved buffer release to resolve any issues discovered during live dogfooding of `v1.0.20`–`v1.0.22`.

### Release v1.0.29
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

### Release v1.0.30
- Remediations

### Release v1.0.31: Field Test Remediations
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

### Notes and Future Plans

### Notes
- when entering an API key, I put it in, the help text reappears, but then if I click out it shows the… That's confusing.
- when switching from guide to help page, guide stays highlighted, thats bad ui/ux. redesign flow.
- AI acknowlegment update

### Future Plans
- Round-Trip Pricing (Especially International Flights):
- Passenger Count (Adults > 1) for Group/Family Seat Buckets:
- NPM CI