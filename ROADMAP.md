# FlightSentry Roadmap

*Last updated: 2026-12-02*  
*Current Version: v1.0.18*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.19: Deduplication, Dashboard Decomposition & Final `DESIGN_GUIDE.md` Polish
- **Shared `<FloatingToast>`, Shared Check Finalizer & Preload Summary Reuse**
  - *Problem:* `SettingsForm.tsx`, `OnboardingModal.tsx`, and `DashboardClient.tsx` maintain three separate floating toast implementations; `scheduler.ts` (`processNextFlight`) and `checkFlight.ts` (`runLiveFlightCheck`) duplicate post-search circuit-breaker, quota-increment, schedule-time, and price-evaluation logic; `dashboard/layout.tsx` and `serverPreload.ts` duplicate `getPastFlightsSummary()` cutoff queries; and `SystemBanners.tsx` + `SafeRichText.tsx` duplicate `isSafeHttpUrl()`.
  - *Proposed Solution:* Extract a shared `<FloatingToast>` component and `useToast()` hook (with hover/focus timer pause and optional `document.body` portal) used across Settings, Onboarding, and Dashboard; extract a shared post-search finalizer helper used by both `processNextFlight()` and `runLiveFlightCheck()`; call `getPastFlightsSummary()` in `dashboard/layout.tsx` and `serverPreload.ts`; and centralize `isSafeHttpUrl()`.
- **Decompose `DashboardClient.tsx` & Remove Re-Export Shims and Unused Props**
  - *Problem:* `DashboardClient.tsx` (~530 lines) combines URL route-modal resolution, filter/sort/view toolbar rendering, active/past flight grids, and modal mounts in a single file; `src/services/emailScanner/crypto.ts` and `src/services/publicApi/openApiSpec.ts` are pure re-export shims; `searchTelemetry.ts` retains an unused `web_search` label; and `FlightIdentitySection`, `WebhookChannelCard`, and `SmtpChannelCard` declare unused props (`isBooked`, `status`).
  - *Proposed Solution:* Extract `DashboardToolbar.tsx` and `useDashboardRouteModal.ts` from `DashboardClient.tsx`; retire `emailScanner/crypto.ts` and `publicApi/openApiSpec.ts` in favor of direct imports; and remove the dead `web_search` label and unused `isBooked` / `status` component props.
- **Final Mobile `44px` Touch Targets, `<SettingsSelect>`, Imports & Markdown Cleanup**
  - *Problem:* `ActiveSessionsCard`, `ApiKeysCard`, `HistoryStopFilterBar`, `CreateApiKeyModal`, `PasskeysCard`, `CompletionStep`, and `ProviderSelectionGrid` contain mobile buttons/inputs (`min-h-[36px]`–`min-h-[40px]`) below the `44px` mobile floor in `DESIGN_GUIDE.md` Section 6; `CreateApiKeyModal` uses an unstyled native `<select>`; `PriceChart.tsx` uses `#4ade80` instead of canonical `emerald-400` (`#34d399`); `tests/**/*.test.ts` use multi-line named imports; and `CHANGELOG.md` has a duplicate `### Release v1.0.13` heading (plus verify `DESIGN_GUIDE.md` code fences have no template escaping artifacts).
  - *Proposed Solution:* Standardize remaining `< sm` interactive controls to `min-h-[44px]`, replace the native `<select>` in `CreateApiKeyModal` with `<SettingsSelect>`, update the `PriceChart` floor dot hex to `#34d399`, collapse multi-line named imports in `tests/**/*.test.ts`, remove the duplicate `### Release v1.0.13` heading in `CHANGELOG.md`, and clean up any code-fence escaping in `DESIGN_GUIDE.md` if present.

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