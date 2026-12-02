'use client';

import type { PastFlightsSummarySnapshot } from '@/services/settings/serverPreload';
import CheckStartTimeCard from '@/components/settings/scheduling/CheckStartTimeCard';
import ProximityCadenceCard from '@/components/settings/scheduling/ProximityCadenceCard';
import PastFlightsRetentionCard from '@/components/settings/scheduling/PastFlightsRetentionCard';
import { computeCheckSchedule } from '@/components/settings/shared/cadenceOptions';
import { OnboardingStepProps } from '../types';

interface SchedulingStepProps extends OnboardingStepProps {
  initialPastSummary?: PastFlightsSummarySnapshot;
  onNotify?: (message: string, type?: 'success' | 'error') => void;
}

export default function SchedulingStep({
  settings,
  onChange,
  initialPastSummary,
  onNotify,
}: SchedulingStepProps) {
  const startTime = settings.checkStartTime || '06:00';

  return (
    <div className="space-y-4">
      <CheckStartTimeCard
        startTime={startTime}
        onChangeStartTime={(val) => onChange({ ...settings, checkStartTime: val })}
        onBlurStartTime={(val) => onChange({ ...settings, checkStartTime: val })}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ProximityCadenceCard
          label="Far Out (>90 days)"
          cadenceHours={settings.scheduleFarOut}
          schedulePreview={computeCheckSchedule(startTime, settings.scheduleFarOut)}
          pausedMessage="No checks performed while >90 days out. Resumes when within 90 days."
          onChangeCadence={(val) => onChange({ ...settings, scheduleFarOut: val })}
        />

        <ProximityCadenceCard
          label="Standard (14-90 days)"
          cadenceHours={settings.scheduleStandard}
          schedulePreview={computeCheckSchedule(startTime, settings.scheduleStandard)}
          pausedMessage="No checks performed between 14-90 days. Resumes when within 14 days."
          onChangeCadence={(val) => onChange({ ...settings, scheduleStandard: val })}
        />

        <ProximityCadenceCard
          label="Final Stretch (<14 days)"
          cadenceHours={settings.scheduleFinalStretch}
          schedulePreview={computeCheckSchedule(startTime, settings.scheduleFinalStretch)}
          pausedMessage="No checks performed within 14 days of departure."
          onChangeCadence={(val) => onChange({ ...settings, scheduleFinalStretch: val })}
        />
      </div>

      <PastFlightsRetentionCard
        retentionDays={settings.pastFlightRetentionDays ?? null}
        initialSummary={initialPastSummary}
        onSelectRetentionDays={async (days) =>
          onChange({ ...settings, pastFlightRetentionDays: days })
        }
        onNotify={onNotify}
      />
    </div>
  );
}