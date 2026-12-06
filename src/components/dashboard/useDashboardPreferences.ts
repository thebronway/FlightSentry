'use client';

import { useState, useEffect, useCallback } from 'react';
import { setPreferenceCookie } from '@/utils/clientCookies';
import type { FilterOption, SortOption, ViewMode } from './DashboardToolbar';

interface UseDashboardPreferencesParams {
  initialViewMode?: ViewMode;
  initialFilterBy?: FilterOption;
  initialSortBy?: SortOption;
}

export function useDashboardPreferences({
  initialViewMode,
  initialFilterBy,
  initialSortBy,
}: UseDashboardPreferencesParams) {
  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode ?? 'cards');
  const [sortBy, setSortBy] = useState<SortOption>(initialSortBy ?? 'departure-soonest');
  const [filterBy, setFilterBy] = useState<FilterOption>(initialFilterBy ?? 'all');

  useEffect(() => {
    try {
      if (initialFilterBy === undefined) {
        const savedFilter = sessionStorage.getItem('flightsentry_dashboard_filter') as FilterOption | null;
        if (savedFilter && ['all', 'watching', 'booked'].includes(savedFilter)) {
          setFilterBy(savedFilter);
          setPreferenceCookie('flightsentry_dashboard_filter', savedFilter);
        }
      }
      if (initialSortBy === undefined) {
        const savedSort = sessionStorage.getItem('flightsentry_dashboard_sort') as SortOption | null;
        if (
          savedSort &&
          ['departure-soonest', 'departure-latest', 'price-low', 'price-high', 'route-az'].includes(savedSort)
        ) {
          setSortBy(savedSort);
          setPreferenceCookie('flightsentry_dashboard_sort', savedSort);
        }
      }
      if (initialViewMode === undefined) {
        const savedView = sessionStorage.getItem('flightsentry_dashboard_view') as ViewMode | null;
        if (savedView && ['cards', 'condensed'].includes(savedView)) {
          setViewMode(savedView);
          setPreferenceCookie('flightsentry_dashboard_view', savedView);
        }
      }
    } catch {}
  }, [initialFilterBy, initialSortBy, initialViewMode]);

  const handleFilterChange = useCallback((filter: FilterOption) => {
    setFilterBy(filter);
    try {
      sessionStorage.setItem('flightsentry_dashboard_filter', filter);
      setPreferenceCookie('flightsentry_dashboard_filter', filter);
    } catch {}
  }, []);

  const handleSortChange = useCallback((sort: SortOption) => {
    setSortBy(sort);
    try {
      sessionStorage.setItem('flightsentry_dashboard_sort', sort);
      setPreferenceCookie('flightsentry_dashboard_sort', sort);
    } catch {}
  }, []);

  const handleViewModeChange = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    try {
      sessionStorage.setItem('flightsentry_dashboard_view', mode);
      setPreferenceCookie('flightsentry_dashboard_view', mode);
    } catch {}
  }, []);

  return {
    viewMode,
    sortBy,
    filterBy,
    handleFilterChange,
    handleSortChange,
    handleViewModeChange,
  };
}