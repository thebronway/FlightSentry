import { CabinClass, FareTier } from '@/types';
import { DataSourceProvider } from '@/services/providers/datasource';

export interface ProviderOverrideDraft {
  apiKey: string;
  scraperUrl?: string;
}

export type ProviderOverridesState = Record<DataSourceProvider, ProviderOverrideDraft>;

export interface ApiTestFormState {
  tripType: 'one_way' | 'round_trip';
  origin: string;
  destination: string;
  departureDate: string;
  departureFlexDays: number;
  departureFlexDirection: 'both' | 'before' | 'after';
  returnDate: string;
  cabinClass: CabinClass;
  fareTier: FareTier;
  passengers: number;
  carryOnBags: number;
  checkedBags: number;
  airline: string;
  flightNumber: string;
}

export interface ProviderMetadata {
  id: DataSourceProvider;
  label: string;
  badge: string;
  badgeClass: string;
  keyPlaceholder: string;
  supportsScraperUrl?: boolean;
}

export const ALL_TEST_PROVIDERS: ProviderMetadata[] = [
  {
    id: 'serpapi',
    label: 'SerpAPI',
    badge: 'Metered API',
    badgeClass: 'bg-sky-950/40 text-sky-400 border-sky-800/40',
    keyPlaceholder: 'Temporary SerpAPI key override...',
  },
  {
    id: 'searchapi',
    label: 'SearchApi.io',
    badge: 'Metered API',
    badgeClass: 'bg-sky-950/40 text-sky-400 border-sky-800/40',
    keyPlaceholder: 'Temporary SearchApi.io key override...',
  },
  {
    id: 'openfarescraper',
    label: 'OpenFareScraper',
    badge: 'Self-Hosted Scraper',
    badgeClass: 'bg-amber-950/40 text-amber-400 border-amber-800/40',
    keyPlaceholder: 'ofs_... temporary key override',
    supportsScraperUrl: true,
  },
];