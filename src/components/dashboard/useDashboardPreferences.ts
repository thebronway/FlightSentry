'use client';

import { useState, useEffect, useCallback } from 'react';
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
          document.cookie = `flightsentry_dashboard_filter=${savedFilter}; Path=/; SameSite=Lax`;
        }
      }
      if (initialSortBy === undefined) {
        const savedSort = sessionStorage.getItem('flightsentry_dashboard_sort') as SortOption | null;
        if (
          savedSort &&
          ['departure-soonest', 'departure-latest', 'price-low', 'price-high', 'route-az'].includes(savedSort)
        ) {
          setSortBy(savedSort);
          document.cookie = `flightsentry_dashboard_sort=${savedSort}; Path=/; SameSite=Lax`;
        }
      }
      if (initialViewMode === undefined) {
        const savedView = sessionStorage.getItem('flightsentry_dashboard_view') as ViewMode | null;
        if (savedView && ['cards', 'condensed'].includes(savedView)) {
          setViewMode(savedView);
          document.cookie = `flightsentry_dashboard_view=${savedView}; Path=/; SameSite=Lax`;
        }
      }
    } catch {}
  }, [initialFilterBy, initialSortBy, initialViewMode]);

  const handleFilterChange = useCallback((filter: FilterOption) => {
    setFilterBy(filter);
    try {
      sessionStorage.setItem('flightsentry_dashboard_filter', filter);
      document.cookie = `flightsentry_dashboard_filter=${filter}; Path=/; SameSite=Lax`;
    } catch {}
  }, []);

  const handleSortChange = useCallback((sort: SortOption) => {
    setSortBy(sort);
    try {
      sessionStorage.setItem('flightsentry_dashboard_sort', sort);
      document.cookie = `flightsentry_dashboard_sort=${sort}; Path=/; SameSite=Lax`;
    } catch {}
  }, []);

  const handleViewModeChange = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    try {
      sessionStorage.setItem('flightsentry_dashboard_view', mode);
      document.cookie = `flightsentry_dashboard_view=${mode}; Path=/; SameSite=Lax`;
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