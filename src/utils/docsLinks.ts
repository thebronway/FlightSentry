const WEBSITE_URL = 'https://flightsentry.app';
const REPO_URL = 'https://github.com/thebronway/FlightSentry';

export const DOCS_LINKS = {
  website: `${WEBSITE_URL}/flightsentry/`,
  docs: `${WEBSITE_URL}/docs/flightsentry/`,
  gettingStarted: `${WEBSITE_URL}/docs/getting-started/flightsentry/`,
  apiDocs: `${WEBSITE_URL}/docs/api/flightsentry/`,
  openFareScraperGettingStarted: `${WEBSITE_URL}/docs/getting-started/openfarescraper/`,
  repo: REPO_URL,
  changelog: `${REPO_URL}/blob/main/CHANGELOG.md`,
  issues: `${REPO_URL}/issues`,
  dockerHub: 'https://hub.docker.com/r/thebronway/flightsentry',
  openFareScraperRepo: 'https://github.com/thebronway/OpenFareScraper',
  openFareScraperDockerHub: 'https://hub.docker.com/r/thebronway/openfarescraper',
  developerWebsite: 'https://brian.conway.im/',
  support: 'https://buymeacoffee.com/brianconway',
} as const;
