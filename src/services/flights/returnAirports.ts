import type { TrackedFlightLeg, TripType } from '@/types';
import { applyReturnFlightAirports, getReturnAirportIssue, getReturnLegAirports, keepValidReturnAirports, ReturnAirportOverrides } from '@/utils/returnAirports';
import { FlightServiceError } from './errors';

interface ServiceReturnAirportsInput {
  tripType: TripType;
  origin?: string | null;
  destination?: string | null;
  /** Undefined keeps the saved airport; null or '' means the return reverses the outbound flight. */
  returnOrigin?: string | null;
  returnDestination?: string | null;
  returnLegs?: TrackedFlightLeg[] | null;
  saved?: { returnOrigin?: string | null; returnDestination?: string | null };
  singleAirportOnly: boolean;
}

/**
 * Return airports to save with a flight. Requested airports outside the area are rejected. Saved
 * ones are dropped when the outbound airports change, and return legs override both.
 */
export function resolveServiceReturnAirports(input: ServiceReturnAirportsInput): ReturnAirportOverrides {
  const { tripType, origin, destination, returnOrigin, returnDestination, saved } = input;
  const route = { tripType, origin, destination };

  if (input.returnLegs && input.returnLegs.length > 0) {
    return keepValidReturnAirports({
      ...route,
      ...applyReturnFlightAirports({ ...route, returnOrigin, returnDestination }, getReturnLegAirports(input.returnLegs)),
    });
  }

  const issue = getReturnAirportIssue(
    { ...route, returnOrigin, returnDestination },
    { singleAirportOnly: input.singleAirportOnly }
  );
  if (issue) throw new FlightServiceError(400, 'bad_request', `${issue.message}.`);

  return keepValidReturnAirports({
    ...route,
    returnOrigin: returnOrigin !== undefined ? returnOrigin : saved?.returnOrigin,
    returnDestination: returnDestination !== undefined ? returnDestination : saved?.returnDestination,
  });
}
