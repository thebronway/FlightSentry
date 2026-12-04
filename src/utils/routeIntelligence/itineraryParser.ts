import { PriceHistory, RouteItinerary } from '@/types';
import { parseItineraryMetadata } from '@/utils/flightHelpers';

export function parseHistoryItineraries(historyItem: PriceHistory): RouteItinerary[] {
  return parseItineraryMetadata(historyItem.metadata);
}