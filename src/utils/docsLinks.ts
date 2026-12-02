/**
 * Centralized external documentation and project links.
 * Update DOCS_BASE_URL when the public documentation site launches in v1.1.0.
 */
export const DOCS_BASE_URL = 'https://github.com/thebronway/FlightSentry';
export const OPENFARESCRAPER_DOCS_URL = 'https://github.com/thebronway/OpenFareScraper';

export const DOCS_LINKS = {
  home: DOCS_BASE_URL,
  readme: `${DOCS_BASE_URL}#readme`,
  changelog: `${DOCS_BASE_URL}/blob/main/CHANGELOG.md`,
  issues: `${DOCS_BASE_URL}/issues`,
  dockerHub: 'https://hub.docker.com/r/thebronway/flightsentry',
  openFareScraperRepo: OPENFARESCRAPER_DOCS_URL,
  openFareScraperDockerHub: 'https://hub.docker.com/r/thebronway/openfarescraper',
  developerWebsite: 'https://brian.conway.im/',
  support: 'https://buymeacoffee.com/brianconway',
} as const;