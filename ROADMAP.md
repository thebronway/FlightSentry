# FlightSentry Roadmap

*Last updated: 2026-12-05*  
*Current Version: v1.0.22*

## Overview
This document tracks planned security hardening, stability fixes, component deduplication, architectural refactoring, database cleanup, and production release milestones for FlightSentry.

## Release Roadmap

### Release v1.0.23: Modal Stability, Onboarding Anti-Flicker & Universal Toast Layering
- **Centralize Body Scroll Locking & Pause Background Polling Across All Modals**
  - *Problem:* `ModalShell.tsx` does not lock `document.body` scroll (only `OnboardingModal` does), allowing background scroll bleed, and `DashboardClient`, `QuotaRibbon`, `Navbar`, and `SystemBanners` continue firing background/focus polls while `FlightModal`, `HistoryModal`, `ConvertFlightModal`, `EmailQueueModal`, or confirmation sub-modals are open—causing React state flashes while scrolling or typing. Additionally, `FlightModal` and `ConvertFlightModal` re-fetch `/api/settings` even when preloaded `settings` props are already passed.
  - *Proposed Solution:* Add ref-counted `document.body` scroll locking and a shared `isAnyModalOpen` signal inside `ModalShell.tsx` (removing the duplicate effect in `OnboardingModal.tsx`), pause `DashboardClient`, `QuotaRibbon`, `Navbar`, and `SystemBanners` background/focus polls whenever any modal is open, and reuse passed `settings` props inside `FlightModal` and `ConvertFlightModal`.
- **Resolve `OnboardingModal` Auto-Save Status, Button & `MaskedSecretInput` Focus Flickers**
  - *Problem:* Every 500ms debounced auto-save in `useOnboardingAutoSave.ts` flips `saving = true`, causing the footer copy (`"Saving changes..."` → `"Changes auto-saved..."`) and header/footer buttons (`disabled={saving}` opacity + `"Saving..."` label) to flash briefly, while `setDraftSettings(data)` overwrites live user input with sanitized server responses (`''` secrets) mid-edit and re-renders the parent page on every keystroke. Separately, `MaskedSecretInput.tsx` swaps between two `<input>` DOM nodes via `setTimeout(..., 0)` on focus/blur, causing placeholder/mask jumps when entering API keys or webhooks.
  - *Proposed Solution:* Separate background `isAutoSaving` from navigation-blocking `isNavigating` so background auto-saves keep buttons enabled and labels stable, maintain steady footer status text, merge server `has*`/`masked*` metadata into `lastPersistedSettingsRef` without clobbering active `draftSettings` inputs, defer parent `onSettingsUpdated` sync until step change or modal close, and refactor `MaskedSecretInput.tsx` to use a single persistent `<input>` element without `setTimeout` DOM swapping.
- **Standardize Floating Toasts & Search Progress Popups Above All Modals (`z-[70]`)**
  - *Problem:* `SearchProgressPopup` and `FloatingToast` render at `z-50` earlier in the DOM than portaled `ModalShell` (`z-50` / `z-[60]`) dialogs, hiding live search progress and error/success toasts behind open modals. Meanwhile, `FlightModal.tsx` displays a non-standard inline pulsing blue `"Querying live fare data..."` label in its footer.
  - *Proposed Solution:* Portal both `SearchProgressPopup` and `FloatingToast` to `document.body` at `z-[70]` (updating `DESIGN_GUIDE.md` z-index hierarchy: `z-50` primary modals, `z-[60]` nested sub-modals, `z-[70]` universal floating toasts & search progress popups), remove the inline `"Querying live fare data..."` text from `FlightModal.tsx`, and verify consistent toast behavior across all modals.

### Release v1.0.24: Azores Airlines (`S4`), Global Carrier Catalog Expansion & Parser De-Hacking

- **Add `S4` Azores Airlines, Missing Global Carriers & Alliance Updates Across All Registries**
  - *Problem:* `S4` (Azores Airlines) and 60+ international/regional carriers referenced in alliance lists, loyalty partner tables, `IATA_TO_ICAO`, or email sender domains lack complete entries across `AIRLINE_THEMES`, `AIRLINE_ALIASES`, `IATA_TO_ICAO`, and `INTERNATIONAL_AIRLINE_DOMAINS`—causing generic `"Airline (XX)"` badges, unresolved name inputs, or missed route lookups and email scans.
  - *Proposed Solution:* Add full theme, alias, ICAO, and email domain coverage across `src/utils/airlineThemes.ts` and `src/services/emailScanner/parser/constants.ts`, sync alliance rosters, prune/handle defunct regional codes, and add unit tests in `tests/utils/airline.test.ts`:
    - **Azores, North America & Regional (16):**
      - `S4` — Azores Airlines / SATA Internacional (`RZO`, aliases: `AZORES`, `AZORES AIRLINES`, `SATA`, `SATA INTERNACIONAL`, domains: `azoresairlines.pt`, `sata.pt`)
      - `SP` — SATA Air Açores (`SAT`, domains: `sata.pt`)
      - `PD` — Porter Airlines (`POE`, `flyporter.com`)
      - `TS` — Air Transat (`TSC`, `airtransat.com`)
      - `F8` — Flair Airlines (`FLE`, `flyflair.com`)
      - `OO` — SkyWest Airlines (`SKW`)
      - `YX` — Republic Airways (`RPA`)
      - `MQ` — Envoy Air (`ENY`)
      - `9E` — Endeavor Air (`EDV`)
      - `OH` — PSA Airlines (`JIA`)
      - `YV` — Mesa Airlines (`ASH`)
      - `QX` — Horizon Air (`QXE`)
      - `G7` — GoJet Airlines (`GJS`)
      - `PT` — Piedmont Airlines (`PDT`)
      - `C5` — CommuteAir (`UCA`)
      - `9K` — Cape Air (`KAP`, `capeair.com`)
      - *Defunct Regional Cleanup:* Review/prune defunct `CP` (Compass Airlines), `ZW` (Air Wisconsin), `3M` (Silver Airways), and `ZK` (Great Lakes Airlines) from active lookup/partner tables.
    - **Europe & Transatlantic (20):**
      - `FI` — Icelandair (`ICE`, `icelandair.com`)
      - `AY` — Finnair (`FIN`, `finnair.com`)
      - `LO` — LOT Polish Airlines (`LOT`, `lot.com`)
      - `SN` — Brussels Airlines (`BEL`, `brusselsairlines.com`)
      - `A3` — Aegean Airlines (`AEE`, `aegeanair.com`)
      - `OU` — Croatia Airlines (`CTN`, `croatiaairlines.com`)
      - `FR` — Ryanair (`RYR`, `ryanair.com`)
      - `U2` — easyJet (`EZY`, `easyjet.com`)
      - `W6` — Wizz Air (`WZZ`, `wizzair.com`)
      - `VY` — Vueling (`VLG`, `vueling.com`)
      - `DY` — Norwegian Air Shuttle (`NOZ`, `norwegian.com`)
      - `DE` — Condor (`CFG`, `condor.com`)
      - `EW` — Eurowings (`EWG`, `eurowings.com`)
      - `4Y` — Discover Airlines (`OCN`, `discover-airlines.com`)
      - `WK` — Edelweiss Air (`EDW`, `flyedelweiss.com`)
      - `EN` — Air Dolomiti (`DLA`, `airdolomiti.eu`)
      - `UX` — Air Europa (`AEA`, `aireuropa.com`)
      - `HV` — Transavia (`TRA`, `transavia.com`)
      - `RO` — TAROM (`ROT`, `tarom.ro`)
    - **Asia-Pacific (20):**
      - `JX` — STARLUX Airlines (`SJX`, `starlux-airlines.com`)
      - `OZ` — Asiana Airlines (`AAR`, `flyasiana.com`)
      - `BR` — EVA Air (`EVA`, `evaair.com`)
      - `CI` — China Airlines (`CAL`, `china-airlines.com`)
      - `CA` — Air China (`CCA`, `airchina.com`)
      - `ZH` — Shenzhen Airlines (`CSZ`, `shenzhenair.com`)
      - `AI` — Air India (`AIC`, `airindia.com`)
      - `6E` — IndiGo (`IGO`, `goindigo.in`)
      - `MH` — Malaysia Airlines (`MAS`, `malaysiaairlines.com`)
      - `TG` — Thai Airways (`THA`, `thaiairways.com`)
      - `VN` — Vietnam Airlines (`HVN`, `vietnamairlines.com`)
      - `PR` — Philippine Airlines (`PAL`, `philippineairlines.com`)
      - `GA` — Garuda Indonesia (`GIA`, `garuda-indonesia.com`)
      - `UL` — SriLankan Airlines (`ALK`, `srilankan.com`)
      - `JQ` — Jetstar (`JST`, `jetstar.com`)
      - `AK` — AirAsia (`AXM`, `airasia.com`)
      - `TR` — Scoot (`TGW`, `flyscoot.com`)
      - `MF` — XiamenAir (`CXA`, `xiamenair.com`)
      - `TN` — Air Tahiti Nui (`THT`, `airtahitinui.com`)
      - `OM` — MIAT Mongolian Airlines (`MGL`, `miat.com`)
    - **Middle East, Africa & Latin America (13):**
      - `SV` — Saudia (`SVA`, `saudia.com`)
      - `RJ` — Royal Jordanian (`RJA`, `rj.com`)
      - `LY` — El Al (`ELY`, `elal.com`)
      - `WY` — Oman Air (`OMA`, `omanair.com`)
      - `GF` — Gulf Air (`GFA`, `gulfair.com`)
      - `ME` — Middle East Airlines (`MEA`, `mea.com.lb`)
      - `ET` — Ethiopian Airlines (`ETH`, `ethiopianairlines.com`)
      - `AT` — Royal Air Maroc (`RAM`, `royalairmaroc.com`)
      - `MS` — EgyptAir (`MSR`, `egyptair.com`)
      - `SA` — South African Airways (`SAA`, `flysaa.com`)
      - `AD` — Azul Brazilian Airlines (`AZU`, `voeazul.com.br`)
      - `G3` — GOL Linhas Aéreas (`GLO`, `voegol.com.br`)
      - `AR` — Aerolíneas Argentinas (`ARG`, `aerolineas.com.ar`)
    - **Alliance Membership Sync (`AIRLINE_ALLIANCES`):**
      - `STAR_ALLIANCE`: Add `TG` (Thai Airways), `MS` (EgyptAir), `OU` (Croatia Airlines), `CA` (Air China), and `ZH` (Shenzhen Airlines).
      - `SKYTEAM`: Remove `AZ` (ITA Airways departed SkyTeam).
      - `ONEWORLD`: Add `WY` (Oman Air).
- **Replace Brittle Regex Hacks in `schemaOrgParser.ts`, `icsParser.ts` & `emailScanner`**
  - *Problem:* `schemaOrgParser.ts` uses regexes to scrape `<script type="application/ld+json">` tags and test for `itemscope` instead of Cheerio DOM selectors, uses `!/^[A-Z]{3}$/i.test(rawCurrency)` instead of `isPointsCurrency()`, and validates airport codes with raw `/^[A-Z]{3}$/` instead of `isValidIataAirport()`. Additionally, PNR regexes conflict across `schemaOrgParser.ts` (`5–8` chars) and `aviationValidator.ts` (`5–7` chars), `icsParser.ts` regex-scans raw text for `METHOD:CANCEL` and airport pairs, and `/^\d{4}-\d{2}-\d{2}/.test(...)` is duplicated across 7 files.
  - *Proposed Solution:* Parse JSON-LD and Microdata in a single Cheerio DOM pass in `schemaOrgParser.ts`, use `isPointsCurrency()` for currency classification, route `schemaOrgParser.ts` and `icsParser.ts` airport extraction through `isValidIataAirport()`, unify PNR validation into one shared helper, inspect `node-ical` calendar `method` metadata directly, extract a shared `extractIsoDatePrefix()` utility, and add regression tests.

### Release v1.0.25: Design System (`DESIGN_GUIDE.md`) Polish & Pre-Launch Field Testing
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


- Changes auto-saved · Editable anytime in Settings flickers on onboarding modal sometimes
  - other things slightly flicker when updating in orboarding modal
- when entering an API key, I put it in, the help text reappears, but then if I click out it shows the… That's fucking confusing.
- Round-Trip Pricing (Especially International Flights):
- Passenger Count (Adults > 1) for Group/Family Seat Buckets: