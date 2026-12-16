'use client';

import { memo } from 'react';
import { Flight } from '@/types';
import { Plus, LayoutGrid, List, ArrowDownUp } from 'lucide-react';

export type SortOption = 'departure-soonest' | 'departure-latest' | 'price-low' | 'price-high' | 'route-az';
export type ViewMode = 'cards' | 'condensed';
export type FilterOption = 'all' | 'watching' | 'booked';

interface DashboardToolbarProps {
  flights: Flight[];
  filterBy: FilterOption;
  sortBy: SortOption;
  viewMode: ViewMode;
  onFilterChange: (filter: FilterOption) => void;
  onSortChange: (sort: SortOption) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onAddNew: () => void;
}

function DashboardToolbar({
  flights,
  filterBy,
  sortBy,
  viewMode,
  onFilterChange,
  onSortChange,
  onViewModeChange,
  onAddNew,
}: DashboardToolbarProps) {
  const activeOnly = flights.filter(f => f.status !== 'Past');
  const watchingTotal = activeOnly.filter(f => f.status !== 'Booked').length;
  const bookedTotal = activeOnly.filter(f => f.status === 'Booked').length;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Tracking Goal Filter Toggle */}
        <div className="flex items-center min-h-[44px] sm:h-[38px] border border-gunmetal-border rounded-md bg-gunmetal-card p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => onFilterChange('all')}
            className={`min-h-[40px] sm:min-h-0 sm:h-full px-3 rounded text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              filterBy === 'all'
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <span>All</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gunmetal-canvas text-slate-300 font-mono">
              {activeOnly.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onFilterChange('watching')}
            className={`min-h-[40px] sm:min-h-0 sm:h-full px-3 rounded text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              filterBy === 'watching'
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <span>Watching</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-950/60 text-sky-300 border border-sky-800/40 font-mono">
              {watchingTotal}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onFilterChange('booked')}
            className={`min-h-[40px] sm:min-h-0 sm:h-full px-3 rounded text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
              filterBy === 'booked'
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <span>Booked</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/40 font-mono">
              {bookedTotal}
            </span>
          </button>
        </div>

        {/* Sorting Dropdown */}
        <div className="flex items-center min-h-[44px] sm:h-[38px] gap-2 bg-gunmetal-card border border-gunmetal-border rounded-md px-3 shadow-sm">
          <ArrowDownUp className="w-3.5 h-3.5 text-gunmetal-muted flex-shrink-0" />
          <select
            value={sortBy}
            onChange={e => onSortChange(e.target.value as SortOption)}
            className="bg-transparent min-h-[44px] sm:min-h-0 sm:h-full text-xs text-slate-200 focus:outline-none cursor-pointer pr-1"
          >
            <option value="departure-soonest" className="bg-gunmetal-card text-slate-200">Soonest Flight (Default)</option>
            <option value="departure-latest" className="bg-gunmetal-card text-slate-200">Furthest Flight</option>
            <option value="price-low" className="bg-gunmetal-card text-slate-200">Price: Low to High</option>
            <option value="price-high" className="bg-gunmetal-card text-slate-200">Price: High to Low</option>
            <option value="route-az" className="bg-gunmetal-card text-slate-200">Route (A-Z)</option>
          </select>
        </div>

        {/* View Mode Toggle */}
        <div className="hidden xl:flex items-center min-h-[44px] sm:h-[38px] border border-gunmetal-border rounded-md bg-gunmetal-card p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => onViewModeChange('cards')}
            title="Card View"
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:h-full p-1.5 rounded transition-colors flex items-center justify-center cursor-pointer ${
              viewMode === 'cards'
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('condensed')}
            title="Condensed Stacked View"
            className={`min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:h-full p-1.5 rounded transition-colors flex items-center justify-center cursor-pointer ${
              viewMode === 'condensed'
                ? 'bg-gunmetal-border text-slate-100 border border-slate-500 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-canvas/70'
            }`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onAddNew}
          title="Track New Flight"
          className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-slate-100 hover:text-white font-semibold shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Add Flight
        </button>
      </div>
    </div>
  );
}

export default memo(DashboardToolbar);