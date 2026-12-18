'use client';

import React, { useMemo, useState } from 'react';
import { FlaskConical, AlertCircle } from 'lucide-react';
import { DataSourceProvider } from '@/services/providers/datasource';
import type { ProviderReadinessMap } from '@/app/api-test/page';
import type { DevProviderTestResponse } from '@/services/providers/devApiTester';
import { buildGoogleFlightsUrl } from '@/utils/googleFlightsUrl';
import { buildKayakFlightsUrl } from '@/utils/kayakUrl';
import GoogleIcon from '@/components/common/GoogleIcon';
import KayakIcon from '@/components/common/KayakIcon';
import { ALL_TEST_PROVIDERS, ApiTestFormState, ProviderOverrideDraft, ProviderOverridesState } from './types';
import TestQueryForm from './TestQueryForm';
import ProviderSelectionGrid from './ProviderSelectionGrid';
import DevTesterNav from '@/components/common/DevTesterNav';
import ProviderResultCards from './ProviderResultCards';
import ParityComparisonPanel from './ParityComparisonPanel';
import RawPayloadViewer from './RawPayloadViewer';

interface ApiTestWorkspaceProps {
  currency: string;
  defaultDepartureDate: string;
  providerReadiness: ProviderReadinessMap;
}

const EMPTY_OVERRIDES: ProviderOverridesState = {
  serpapi: { apiKey: '' },
  searchapi: { apiKey: '' },
  openfarescraper: { apiKey: '', scraperUrl: '' },
};

export default function ApiTestWorkspace({
  currency,
  defaultDepartureDate,
  providerReadiness,
}: ApiTestWorkspaceProps) {
  const configuredProviders = ALL_TEST_PROVIDERS.map((p) => p.id).filter(
    (id) => providerReadiness[id]?.configured
  );

  const [form, setForm] = useState<ApiTestFormState>({
    tripType: 'one_way',
    origin: 'JFK',
    destination: 'LAX',
    departureDate: defaultDepartureDate,
    departureFlexDays: 0,
    departureFlexDirection: 'both',
    returnDate: '',
    cabinClass: 'economy',
    fareTier: 'Standard',
    passengers: 1,
    carryOnBags: 0,
    checkedBags: 0,
    airline: '',
    flightNumber: '',
  });

  const [selectedProviders, setSelectedProviders] = useState<DataSourceProvider[]>(
    configuredProviders.length > 0 ? configuredProviders : ['serpapi']
  );
  const [overrides, setOverrides] = useState<ProviderOverridesState>(EMPTY_OVERRIDES);
  const [isRunning, setIsRunning] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [report, setReport] = useState<DevProviderTestResponse | null>(null);

  const handleFormChange = <K extends keyof ApiTestFormState>(
    field: K,
    value: ApiTestFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSwapRoute = () => {
    setForm((prev) => ({
      ...prev,
      origin: prev.destination,
      destination: prev.origin,
    }));
  };

  const handleToggleProvider = (provider: DataSourceProvider) => {
    setSelectedProviders((prev) =>
      prev.includes(provider)
        ? prev.filter((p) => p !== provider)
        : [...prev, provider]
    );
  };

  const handleSelectConfigured = () => {
    const configured = ALL_TEST_PROVIDERS.map((p) => p.id).filter(
      (id) => providerReadiness[id]?.configured
    );
    if (configured.length > 0) {
      setSelectedProviders(configured);
    }
  };

  const handleSelectAll = () => {
    setSelectedProviders(ALL_TEST_PROVIDERS.map((p) => p.id));
  };

  const handleOverrideChange = (
    provider: DataSourceProvider,
    field: keyof ProviderOverrideDraft,
    value: string
  ) => {
    setOverrides((prev) => ({
      ...prev,
      [provider]: {
        ...prev[provider],
        [field]: value,
      },
    }));
  };

  const handleClearOverride = (provider: DataSourceProvider) => {
    setOverrides((prev) => ({
      ...prev,
      [provider]:
        provider === 'openfarescraper'
          ? { apiKey: '', scraperUrl: '' }
          : { apiKey: '' },
    }));
  };

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProviders.length === 0 || isRunning) return;

    setIsRunning(true);
    setRequestError(null);

    try {
      const payload = {
        tripType: form.tripType,
        origin: form.origin.trim().toUpperCase(),
        destination: form.destination.trim().toUpperCase(),
        departureDate: form.departureDate.trim(),
        ...(form.tripType === 'one_way' && form.departureFlexDays > 0
          ? {
              departureFlexDays: form.departureFlexDays,
              departureFlexDirection: form.departureFlexDirection,
            }
          : {}),
        ...(form.tripType === 'round_trip' && form.returnDate.trim()
          ? { returnDate: form.returnDate.trim() }
          : {}),
        cabinClass: form.cabinClass,
        fareTier: form.fareTier,
        passengers: form.passengers,
        carryOnBags: form.carryOnBags,
        checkedBags: form.checkedBags,
        airline: form.airline.trim() || null,
        flightNumber: form.flightNumber.trim() || null,
        providers: selectedProviders,
        overrides: {
          serpapi: overrides.serpapi.apiKey.trim()
            ? { apiKey: overrides.serpapi.apiKey.trim() }
            : undefined,
          searchapi: overrides.searchapi.apiKey.trim()
            ? { apiKey: overrides.searchapi.apiKey.trim() }
            : undefined,
          openfarescraper:
            overrides.openfarescraper.apiKey.trim() ||
            overrides.openfarescraper.scraperUrl?.trim()
              ? {
                  apiKey: overrides.openfarescraper.apiKey.trim() || undefined,
                  scraperUrl:
                    overrides.openfarescraper.scraperUrl?.trim() || undefined,
                }
              : undefined,
        },
      };

      const res = await fetch('/api/dev/provider-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setRequestError(data.error || `Request failed with HTTP ${res.status}`);
        return;
      }

      setReport(data as DevProviderTestResponse);
    } catch (err: any) {
      setRequestError(err?.message || 'Network error executing provider test.');
    } finally {
      setIsRunning(false);
    }
  };

  const activeGoogleFlightsUrl = useMemo(() => {
    const activeSource = report?.query ?? form;
    return buildGoogleFlightsUrl(
      {
        tripType: activeSource.tripType,
        origin: activeSource.origin,
        destination: activeSource.destination,
        departureDate: activeSource.departureDate,
        returnDate: activeSource.returnDate,
        cabinClass: activeSource.cabinClass,
        fareTier: activeSource.fareTier,
        passengers: activeSource.passengers,
        currency: report?.currency || currency,
      },
      { fallbackCurrency: currency }
    );
  }, [report, form, currency]);

  const activeKayakFlightsUrl = useMemo(() => {
    const activeSource = report?.query ?? form;
    return buildKayakFlightsUrl(
      {
        tripType: activeSource.tripType,
        origin: activeSource.origin,
        destination: activeSource.destination,
        departureDate: activeSource.departureDate,
        returnDate: activeSource.returnDate,
        cabinClass: activeSource.cabinClass,
        passengers: activeSource.passengers,
        carryOnBags: activeSource.carryOnBags,
        checkedBags: activeSource.checkedBags,
        currency: report?.currency || currency,
      },
      { fallbackCurrency: currency }
    );
  }, [report, form, currency]);

  return (
    <div className="space-y-6">
      <DevTesterNav active="api-test" />

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-100">Dev API Provider Tester</h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-0.5 rounded border bg-amber-950/60 text-amber-300 border-amber-700/70">
              <FlaskConical className="w-3.5 h-3.5 text-amber-400" />
              <span>ENABLE_API_TESTER=true</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gunmetal-muted mt-1">
            Execute FlightSentry&apos;s production provider adapters side-by-side to verify normalized field parity, latency, and raw upstream responses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={activeGoogleFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Verify active search query directly on Google Flights"
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-gunmetal-card hover:bg-[#4285F4]/15 border border-gunmetal-border text-slate-200 hover:text-[#4285F4] shadow-sm transition-colors"
          >
            <GoogleIcon className="w-4 h-4 flex-shrink-0" />
            <span>Verify on Google Flights</span>
          </a>
          <a
            href={activeKayakFlightsUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Verify active search query directly on KAYAK"
            className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-gunmetal-card hover:bg-[#FF690F]/15 border border-gunmetal-border text-slate-200 hover:text-[#FF690F] shadow-sm transition-colors"
          >
            <KayakIcon className="w-4 h-4 flex-shrink-0" />
            <span>Verify on KAYAK</span>
          </a>
        </div>
      </div>

      {/* Query Inputs */}
      <TestQueryForm
        form={form}
        isRunning={isRunning}
        selectedCount={selectedProviders.length}
        onChange={handleFormChange}
        onSwapRoute={handleSwapRoute}
        onSubmit={handleRunComparison}
      />

      {/* Provider Selection & Optional Temporary Overrides */}
      <ProviderSelectionGrid
        selectedProviders={selectedProviders}
        providerReadiness={providerReadiness}
        overrides={overrides}
        disabled={isRunning}
        onToggleProvider={handleToggleProvider}
        onSelectConfigured={handleSelectConfigured}
        onSelectAll={handleSelectAll}
        onOverrideChange={handleOverrideChange}
        onClearOverride={handleClearOverride}
      />

      {/* Global Request Validation / Network Error */}
      {requestError && (
        <div className="p-4 rounded-lg bg-rose-950/45 border border-rose-700/70 flex items-start gap-3 text-xs sm:text-sm text-rose-200">
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="break-words">{requestError}</div>
        </div>
      )}

      {/* Results Output */}
      {report && (
        <div className="space-y-6">
          <ProviderResultCards results={report.results} currency={report.currency || currency} />
          <ParityComparisonPanel
            parity={report.parity}
            results={report.results}
            query={report.query}
            currency={report.currency || currency}
          />
          <RawPayloadViewer results={report.results} />
        </div>
      )}
    </div>
  );
}