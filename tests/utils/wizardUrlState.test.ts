import { describe, it, expect } from 'vitest';
import { buildWizardUrl, deriveWizardLaunchContext, parseWizardStepFromSearch } from '@/hooks/useWizardUrlState';

describe('wizardUrlState helpers', () => {
  describe('deriveWizardLaunchContext', () => {
    it('returns settings for /settings routes and dashboard otherwise', () => {
      expect(deriveWizardLaunchContext('/settings')).toBe('settings');
      expect(deriveWizardLaunchContext('/settings/general')).toBe('settings');
      expect(deriveWizardLaunchContext('/settings/data-sources')).toBe('settings');
      expect(deriveWizardLaunchContext('/dashboard')).toBe('dashboard');
      expect(deriveWizardLaunchContext('/dashboard/flights/12')).toBe('dashboard');
      expect(deriveWizardLaunchContext(null)).toBe('dashboard');
      expect(deriveWizardLaunchContext(undefined)).toBe('dashboard');
    });
  });

  describe('parseWizardStepFromSearch', () => {
    it('returns closed state when wizard query param is absent', () => {
      expect(parseWizardStepFromSearch('')).toEqual({
        isOpen: false,
        stepId: 'welcome',
        needsCanonicalize: false,
      });
      expect(parseWizardStepFromSearch('?itemId=42')).toEqual({
        isOpen: false,
        stepId: 'welcome',
        needsCanonicalize: false,
      });
    });

    it('parses valid onboarding steps cleanly without canonicalization', () => {
      expect(parseWizardStepFromSearch('?wizard=welcome')).toEqual({
        isOpen: true,
        stepId: 'welcome',
        needsCanonicalize: false,
      });
      expect(parseWizardStepFromSearch('?wizard=data-sources&foo=bar')).toEqual({
        isOpen: true,
        stepId: 'data-sources',
        needsCanonicalize: false,
      });
      expect(parseWizardStepFromSearch(new URLSearchParams('wizard=summary'))).toEqual({
        isOpen: true,
        stepId: 'summary',
        needsCanonicalize: false,
      });
    });

    it('normalizes uppercase, bare ?wizard=1, empty, or invalid steps to canonical values', () => {
      expect(parseWizardStepFromSearch('?wizard=RESTORE')).toEqual({
        isOpen: true,
        stepId: 'restore',
        needsCanonicalize: true,
      });
      expect(parseWizardStepFromSearch('?wizard=1')).toEqual({
        isOpen: true,
        stepId: 'welcome',
        needsCanonicalize: true,
      });
      expect(parseWizardStepFromSearch('?wizard=')).toEqual({
        isOpen: true,
        stepId: 'welcome',
        needsCanonicalize: true,
      });
      expect(parseWizardStepFromSearch('?wizard=nonexistent-step')).toEqual({
        isOpen: true,
        stepId: 'welcome',
        needsCanonicalize: true,
      });
    });
  });

  describe('buildWizardUrl', () => {
    it('adds or updates ?wizard while preserving unrelated query params and hash', () => {
      expect(buildWizardUrl('/dashboard', '', 'welcome')).toBe('/dashboard?wizard=welcome');
      expect(buildWizardUrl('/settings/general', '?foo=1', 'data-sources', '#top')).toBe(
        '/settings/general?foo=1&wizard=data-sources#top'
      );
      expect(buildWizardUrl('/dashboard', '?wizard=welcome&tab=2', 'notifications')).toBe(
        '/dashboard?wizard=notifications&tab=2'
      );
    });

    it('strips ?wizard cleanly when closing while preserving other params', () => {
      expect(buildWizardUrl('/dashboard', '?wizard=welcome', null)).toBe('/dashboard');
      expect(buildWizardUrl('/settings/general', '?foo=bar&wizard=security', null, '#sec')).toBe(
        '/settings/general?foo=bar#sec'
      );
    });
  });
});