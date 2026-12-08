import { redirect } from 'next/navigation';
import { isValidOnboardingStep } from '@/components/onboarding/types';

interface OnboardingStepRoutePageProps {
  params: {
    step?: string;
  };
}

export default function OnboardingStepRoutePage({ params }: OnboardingStepRoutePageProps) {
  const rawStep = (params?.step || '').trim().toLowerCase();
  const targetStep = isValidOnboardingStep(rawStep) ? rawStep : 'welcome';
  redirect(`/dashboard?wizard=${targetStep}`);
}