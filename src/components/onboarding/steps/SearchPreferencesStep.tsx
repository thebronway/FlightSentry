'use client';

import CabinFareDefaultsCard from '@/components/settings/searchPreferences/CabinFareDefaultsCard';
import StopsRedeyeDefaultsCard from '@/components/settings/searchPreferences/StopsRedeyeDefaultsCard';
import LayoverDurationDefaultsCard from '@/components/settings/searchPreferences/LayoverDurationDefaultsCard';
import AirlineFiltersDefaultsCard from '@/components/settings/searchPreferences/AirlineFiltersDefaultsCard';
import IngestionDiversityCard from '@/components/settings/searchPreferences/IngestionDiversityCard';
import { OnboardingStepProps } from '../types';

export default function SearchPreferencesStep({ settings, onChange }: OnboardingStepProps) {
  return (
    <div className="space-y-4">
      <CabinFareDefaultsCard
        cabinClass={settings.defaultCabinClass || 'economy'}
        fareTier={settings.defaultFareTier || 'Standard'}
        onCabinClassChange={async (val) => onChange({ ...settings, defaultCabinClass: val })}
        onFareTierChange={async (val) => onChange({ ...settings, defaultFareTier: val })}
      />

      <StopsRedeyeDefaultsCard
        maxStops={settings.defaultMaxStops}
        noRedeye={settings.defaultNoRedeye === 1}
        onMaxStopsChange={async (val) => onChange({ ...settings, defaultMaxStops: val })}
        onNoRedeyeToggle={async (checked) =>
          onChange({ ...settings, defaultNoRedeye: checked ? 1 : 0 })
        }
      />

      <LayoverDurationDefaultsCard
        maxLayoverMinutes={settings.defaultMaxLayoverMinutes}
        maxTotalDurationMinutes={settings.defaultMaxTotalDurationMinutes}
        excludedConnectingAirports={settings.defaultExcludedConnectingAirports || ''}
        onMaxLayoverChange={async (val) =>
          onChange({ ...settings, defaultMaxLayoverMinutes: val })
        }
        onMaxTotalDurationChange={async (val) =>
          onChange({ ...settings, defaultMaxTotalDurationMinutes: val })
        }
        onExcludedAirportsDraftChange={(val) =>
          onChange({ ...settings, defaultExcludedConnectingAirports: val })
        }
        onExcludedAirportsCommit={async (val) =>
          onChange({ ...settings, defaultExcludedConnectingAirports: val || null })
        }
      />

      <AirlineFiltersDefaultsCard
        includedAirlines={settings.defaultIncludedAirlines || ''}
        excludedAirlines={settings.defaultExcludedAirlines || ''}
        onIncludedChange={async (val) =>
          onChange({ ...settings, defaultIncludedAirlines: val || null })
        }
        onExcludedChange={async (val) =>
          onChange({ ...settings, defaultExcludedAirlines: val || null })
        }
      />

      <IngestionDiversityCard
        maxStoredItineraries={settings.maxStoredItineraries ?? 12}
        carrierDiversityEnabled={(settings.carrierDiversityEnabled ?? 1) === 1}
        onMaxStoredDraftChange={(val) => onChange({ ...settings, maxStoredItineraries: val })}
        onMaxStoredCommit={async (val) =>
          onChange({ ...settings, maxStoredItineraries: Math.min(24, Math.max(6, Math.round(val))) })
        }
        onCarrierDiversityToggle={async (checked) =>
          onChange({ ...settings, carrierDiversityEnabled: checked ? 1 : 0 })
        }
      />
    </div>
  );
}