# FlightSentry Roadmap

*Last updated: 2026-12-06*  
*Current Version: v1.0.26*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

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