# FlightSentry

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-v1.1.20-blue.svg)
![Docker](https://img.shields.io/docker/pulls/thebronway/flightsentry?logo=docker)

### A self-hosted flight price tracker that monitors flight prices and sends alerts when fares drop.
Built with Next.js, Node.js, SQLite, and Docker.

> **Note:** This app is in active development, features and functionalities will vary.

FlightSentry tracks prices for specific flight numbers or entire routes and sends alerts when fares drop. It gets prices from OpenFareScraper, with flight search APIs as backups, and checks them on an automated schedule designed to preserve API usage.

**Website:** [flightsentry.app/flightsentry](https://flightsentry.app/flightsentry/)  
**Documentation:** [Getting Started](https://flightsentry.app/docs/getting-started/flightsentry/) | [Docs](https://flightsentry.app/docs/flightsentry/) | [API Reference](https://flightsentry.app/docs/api/flightsentry/)  
**GitHub:** [thebronway/FlightSentry](https://github.com/thebronway/FlightSentry) | [Report a Bug or Request a Feature](https://github.com/thebronway/FlightSentry/issues)  
**Docker Hub:** [thebronway/flightsentry](https://hub.docker.com/r/thebronway/flightsentry)  
**Roadmap:** See planned features in the [Project Roadmap](./ROADMAP.md).  
**Changelog:** Review past releases in the [Changelog](./CHANGELOG.md).  
**Support:** Find this useful? [Support my work (Buy me a coffee)](https://buymeacoffee.com/brianconway).

## Features
- **One-Way, Round-Trip & Flexible Multi-Date Tracking:** Monitor one-way routes (exact date or flexible `±`/`+`/`-` 1–3 day windows up to 7 dates with comparative charts and 1-click date pinning), combined round-trips (with outbound and return details and pickers in price history, and an optional different return airport in the same area), nonstop flights, and multi-leg connecting itineraries (including codeshares) with route auto-detection and mismatch guidance alerts.
- **Tracking Goals:** Support for prospective fare monitoring ("Planning to Book") and post-purchase rebooking credit drop tracking ("Already Booked") with booking confirmation (PNR) logging and optional non-fare extras deduction (`Total Paid − Extras`) so drop alerts benchmark strictly against net base airfare.
- **Cabin Class, Restrictions, Travelers & Baggage:** Support for Economy, Premium Economy, Business, and First Class, Basic vs. Standard fare tiers, `1–9` adult passengers, `0–1` carry-on and `0–2` checked bags per person with per-person fare normalization, capability-aware provider routing, and `+1` checked-bag Standard-fare estimation on international/KAYAK routes when Basic exclusion is unavailable.
- **Interactive Price Graphs:** Multi-airline and single-flight trend charts with carrier filter toggles, tooltips, benchmark lines, and route corridor gauges.
- **Dashboard Views:** Toggle between full-card and condensed table views, with sorting by departure date, price, or route.
- **Search Preferences:** Filter itineraries by departure time windows (earliest/latest in 15-minute increments) and exclude overnight redeye flights.
- **Price Surge & Drop Alerts:** Monitor price drops, price increases, or both for prospective flights with custom dollar or percentage alert thresholds.
- **Convert to Booked:** Pick the flight you bought from the latest check, with every connecting flight and layover shown, and enter what you paid. The in-place transition from watching to booked, including the return flight on round-trips, preserves historical price trends and switches tracking to rebooking drop credits.
- **Custom Alerts:** Alerts via Discord Webhook, Slack Webhook, Generic Webhook, or SMTP Email, with custom price thresholds. Choose what each channel receives: price changes, Inbox items, backup source use, OpenFareScraper problems, and updates.
- **Quota Modes & Resets:** Configure monthly recurring quota resets by day of the month (1st–31st) or one-time credit pools per API provider.
- **Smart Scheduling:** Preserves API tokens by dynamically scaling check frequency based on departure date—flights closer to departure are checked more frequently, while distant flights are polled on longer intervals.
- **Main Data Source & Backups:** Checks prices with OpenFareScraper first, and uses SerpAPI or SearchApi.io only when it is unavailable. With both backups enabled, the one with the most credits left goes first.
- **Email Scanner & Inbox:** Monitors configured IMAP mailboxes for airline booking confirmations, schedule changes, and cancellations (supporting both cash fares and configured Points & Miles currencies), stages them in the Inbox for review, and auto-links matching watched flights or routes to convert them in place while preserving price history. **Inbox History** lists items handled in the last 30 days, with Undo.
- **Renumbered, Retimed & Cancelled Flights:** Tells a flight missing from the full Google Flights list apart from a sold-out one, suggests the likely replacement when an airline renumbers a flight, reports new times on booked flights, and lists each change in the Inbox to switch, stop tracking, or dismiss. When an airline email reports the same change, the Inbox shows one item, and one action handles both.
- **Optional Authentication & Passkeys:** Disabled by default for local homelab setups, or enabled via **Settings → Security** (or `AUTH_USERNAME` / `AUTH_PASSWORD` env vars) with `crypto.scrypt` password hashing, revocable SQLite sessions, and multi-device WebAuthn passkeys.
- **Public REST API & OpenAPI 3.1 Docs:** Versioned `/api/v1/*` endpoints for flights, price history, lifecycle actions, Inbox and schedule change review, and system status with scoped `fss_live_...` API keys (`read`, `write`, `admin`), per-key rate limiting, `/api/v1/openapi.json`, and an interactive `/api-docs` reference viewer.
- **Guided Onboarding Wizard:** First-run setup flow (`/dashboard/onboarding`) covering all Settings tabs with auto-save and the option to defer configuration to Settings later.

## Data Sources
OpenFareScraper, a free self-hosted scraper, is the main source for live flight fares. SerpAPI and SearchApi.io are backups with a limited number of free searches. FlightSentry also works with only a backup set up.

Add at least one backup so price checks continue when OpenFareScraper is unreachable, paused, in cooldown, or at its hourly/daily limit.

### Current Supported Data Sources

| Provider | Free Tier / Cost | Supported Features | Limitations & Trade-Offs |
| :--- | :--- | :--- | :--- |
| **[OpenFareScraper](https://github.com/thebronway/OpenFareScraper)** | Free (self-hosted) | Dual-engine Google Flights + KAYAK routing with automatic failback, native Basic Economy exclusion (Google US/CA), carry-on & checked bag filters, per-person pricing, codeshare deduplication, seller provenance (Airline vs. OTA), single-request round-trips & flex windows | Anti-bot pacing & serial queue latency (30–120+s on multi-nav), KAYAK lacks native Basic Economy exclusion (flagged as degraded), rolling hourly/daily caps & per-engine cooldowns |
| **[SearchApi.io](https://www.searchapi.io/)** | 100 free searches (one-time) | Fast managed Google Flights API, Basic Economy exclusion on US & Canada routes, carry-on & checked bag filters, zero local browser overhead | Cannot check round trips with a different return airport; specific round-trip matches consume 2 credits; flexible multi-date sweeps require 1 credit per date |
| **[SerpAPI](https://serpapi.com/)** | 250 free searches / month | Fast managed Google Flights API, Basic Economy exclusion on US & Canada routes, carry-on bag filtering, stable backup | Cannot check round trips with a different return airport; no checked-bag filter parameter (flagged as degraded when checked bags requested); specific round-trip matches consume 2 credits; flexible multi-date sweeps require 1 credit per date |

### Future Supported Data Sources
- TBD

## Author
Check out my other projects at [brian.conway.im](https://brian.conway.im/).
Find this or any of my other projects useful or helpful? [Support my work (Buy me a coffee)](https://buymeacoffee.com/brianconway).

## Acknowledgments
This project was coded with AI assistance, but fully reviewed, tested, and approved by hand. See [AIACKNOWLEDGMENT.md](AIACKNOWLEDGMENT.md) for details.

*This software is provided "as is", without warranty of any kind, express or implied.*