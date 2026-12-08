import { redirect } from 'next/navigation';

export default function OnboardingRoutePage() {
  redirect('/dashboard?wizard=welcome');
}