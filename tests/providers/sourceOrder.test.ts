import { describe, expect, it } from 'vitest';
import type { Settings } from '@/types';
import { resolveSourceOrder } from '@/services/providers/sourceOrder';

const base = {
  openfareScraperEnabled: 1,
  openfareScraperPaused: 0,
  openfareScraperUrl: 'http://openfarescraper:4001',
  openfareScraperApiKey: 'ofs_key',
  serpApiEnabled: 1,
  serpApiPaused: 0,
  serpApiKey: 'serp_key',
  serpApiQuota: 250,
  serpApiUsed: 50,
  searchApiEnabled: 1,
  searchApiPaused: 0,
  searchApiKey: 'search_key',
  searchApiQuota: 100,
  searchApiUsed: 0,
} as unknown as Settings;

const order = (patch: Partial<Settings> = {}, needsCheckedBags = false) =>
  resolveSourceOrder({ ...base, ...patch }, { needsCheckedBags });

describe('resolveSourceOrder', () => {
  it('puts OpenFareScraper first, then the backup with the most credits left', () => {
    expect(order()).toEqual(['openfarescraper', 'serpapi', 'searchapi']);
    expect(order({ serpApiUsed: 200 })).toEqual(['openfarescraper', 'searchapi', 'serpapi']);
  });

  it('puts SerpAPI first when both backups have the same credits left', () => {
    expect(order({ serpApiQuota: 100, serpApiUsed: 0 })).toEqual(['openfarescraper', 'serpapi', 'searchapi']);
  });

  it('treats a quota of 0 as unlimited', () => {
    expect(order({ searchApiQuota: 0, searchApiUsed: 900 })).toEqual(['openfarescraper', 'searchapi', 'serpapi']);
    expect(order({ serpApiQuota: 0, searchApiQuota: 0 })).toEqual(['openfarescraper', 'serpapi', 'searchapi']);
  });

  it('prefers SearchApi when checked bags are required, and keeps SerpAPI as a last resort', () => {
    expect(order({}, true)).toEqual(['openfarescraper', 'searchapi', 'serpapi']);
    expect(order({ searchApiEnabled: 0 }, true)).toEqual(['openfarescraper', 'serpapi']);
  });

  it.each([
    { openfareScraperEnabled: 0 },
    { openfareScraperPaused: 1 },
    { openfareScraperUrl: ' ' },
    { openfareScraperApiKey: null },
  ] as Partial<Settings>[])('uses only the backups when OpenFareScraper is not usable (%o)', (patch) => {
    expect(order(patch)).toEqual(['serpapi', 'searchapi']);
  });

  it('skips backups that are disabled, paused, without a key or out of credits', () => {
    expect(order({ serpApiEnabled: 0, searchApiPaused: 1 })).toEqual(['openfarescraper']);
    expect(order({ serpApiKey: '', searchApiUsed: 100 })).toEqual(['openfarescraper']);
  });

  it('returns no sources when nothing is usable', () => {
    expect(order({ openfareScraperEnabled: 0, serpApiEnabled: 0, searchApiEnabled: 0 })).toEqual([]);
  });
});
