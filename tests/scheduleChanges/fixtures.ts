import type { RouteItinerary } from '@/types';

const nonstop = (
  airline: string,
  flightNumber: string,
  origin: string,
  destination: string,
  departs: string,
  arrives: string,
  price: number
): RouteItinerary => ({
  airline,
  flightNumber,
  origin,
  destination,
  price,
  departureTime: `2027-04-01 ${departs}`,
  arrivalTime: `2027-04-01 ${arrives}`,
  stops: 0,
  isNonstop: true,
});

// United's IAD -> SFO nonstops on 2027-04-01, from FlightSentry's check on 2026-12-17.
export const listDec17: RouteItinerary[] = [
  nonstop('UA', '1095', 'IAD', 'SFO', '06:30', '09:34', 314),
  nonstop('UA', '1600', 'IAD', 'SFO', '08:15', '11:20', 314),
  nonstop('UA', '1773', 'IAD', 'SFO', '09:24', '12:33', 314),
  nonstop('UA', '1434', 'IAD', 'SFO', '12:35', '15:41', 314),
  nonstop('UA', '2862', 'IAD', 'SFO', '14:36', '17:42', 314),
  nonstop('UA', '1858', 'IAD', 'SFO', '15:50', '19:00', 568),
  nonstop('UA', '1815', 'IAD', 'SFO', '16:45', '19:55', 314),
  nonstop('UA', '1757', 'IAD', 'SFO', '18:15', '21:12', 867),
  nonstop('UA', '369', 'DCA', 'SFO', '07:50', '10:40', 314),
  nonstop('AS', '3', 'DCA', 'SFO', '07:00', '10:05', 299),
];

// The same search from a live Google Flights probe on 2026-12-27: United cancelled UA 2862,
// renumbered UA 1858 to UA 1215, added UA 367 and moved most other flights a few minutes.
export const listDec27: RouteItinerary[] = [
  nonstop('UA', '1095', 'IAD', 'SFO', '06:15', '09:19', 314),
  nonstop('UA', '1600', 'IAD', 'SFO', '08:23', '11:23', 314),
  nonstop('UA', '1773', 'IAD', 'SFO', '09:23', '12:33', 314),
  nonstop('UA', '1434', 'IAD', 'SFO', '12:35', '15:35', 314),
  nonstop('UA', '1215', 'IAD', 'SFO', '15:53', '18:58', 414),
  nonstop('UA', '1815', 'IAD', 'SFO', '16:50', '19:58', 350),
  nonstop('UA', '1757', 'IAD', 'SFO', '18:05', '21:05', 460),
  { ...nonstop('UA', '367', 'IAD', 'SFO', '22:20', '01:29', 314), arrivalTime: '2027-04-02 01:29' },
  nonstop('UA', '369', 'DCA', 'SFO', '07:50', '10:40', 314),
  nonstop('AS', '3', 'DCA', 'SFO', '07:00', '10:05', 299),
];
