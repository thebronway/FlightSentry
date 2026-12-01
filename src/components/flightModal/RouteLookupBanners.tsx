'use client';

import { CheckCircle2, AlertTriangle, GitBranch, ArrowRight, HelpCircle } from 'lucide-react';
import Tooltip from '../common/Tooltip';
import type { DetectedRouteCandidate, RouteAlertState } from '@/hooks/useRouteLookup';

interface Props {
  routeAlert: RouteAlertState;
  detectedRoute: DetectedRouteCandidate | null;
  detectedRoutes: DetectedRouteCandidate[];
  airline: string;
  effectiveAirline: string;
  flightNumber: string;
  currentOrigin: string;
  currentDestination: string;
  onSelectRouteCandidate: (index: number) => void;
  onAdoptRoute: (index?: number) => void;
}

export default function RouteLookupBanners({
  routeAlert,
  detectedRoute,
  detectedRoutes,
  airline,
  effectiveAirline,
  flightNumber,
  currentOrigin,
  currentDestination,
  onSelectRouteCandidate,
  onAdoptRoute,
}: Props) {
  if (routeAlert === 'multiple' && detectedRoutes.length > 1) {
    return (
      <div className="p-3 rounded-lg bg-sky-950/35 border border-sky-700/60 text-xs text-sky-200 space-y-2.5 animate-in fade-in duration-150">
        <div className="flex items-start gap-2.5">
          <GitBranch className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold text-sky-100 block">
              Multiple Routes Found for {airline.toUpperCase()} {flightNumber.replace(/\D/g, '')}
            </span>
            <span className="text-sky-200/85">
              This flight number operates multiple legs. Select your scheduled leg below:
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pl-6">
          {detectedRoutes.map((candidate, idx) => (
            <button
              key={`${candidate.origin}-${candidate.destination}`}
              type="button"
              onClick={() => onSelectRouteCandidate(idx)}
              className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold bg-sky-950/60 hover:bg-sky-900/75 text-sky-200 hover:text-white border border-sky-700/80 rounded-md transition-colors cursor-pointer shadow-sm"
            >
              <span>{candidate.origin}</span>
              <ArrowRight className="w-3.5 h-3.5 text-sky-300" />
              <span>{candidate.destination}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (routeAlert === 'confirmed' && detectedRoute) {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-emerald-950/35 border border-emerald-800/60 text-xs text-emerald-300 animate-in fade-in duration-150">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <span className="font-semibold text-emerald-200">Route Confirmed: </span>
            Operating <span className="font-bold underline text-white">{detectedRoute.origin} → {detectedRoute.destination}</span> for {effectiveAirline || airline} {flightNumber}
            {detectedRoute.airlineName ? ` (${detectedRoute.airlineName})` : ''}.
          </div>
        </div>
        {detectedRoutes.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0 flex-shrink-0">
            <span className="text-[11px] text-emerald-300/80">Other legs:</span>
            {detectedRoutes.map((candidate, idx) => {
              if (
                candidate.origin === detectedRoute.origin &&
                candidate.destination === detectedRoute.destination
              ) {
                return null;
              }
              return (
                <button
                  key={`${candidate.origin}-${candidate.destination}`}
                  type="button"
                  onClick={() => onSelectRouteCandidate(idx)}
                  className="min-h-[44px] sm:min-h-[32px] px-2.5 py-1 text-xs font-mono font-semibold bg-emerald-950/60 hover:bg-emerald-900/75 text-emerald-200 hover:text-white border border-emerald-700/80 rounded transition-colors cursor-pointer"
                >
                  {candidate.origin} → {candidate.destination}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (routeAlert === 'mismatch' && detectedRoute) {
    return (
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-300 animate-in fade-in duration-150">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <div>
            <span className="inline-flex items-center gap-1 font-semibold text-amber-200 mr-1">
              <span>Potential Route Mismatch</span>
              <Tooltip
                align="left"
                content={
                  <div className="max-w-[280px] whitespace-normal text-left leading-relaxed font-normal">
                    <strong className="text-white font-semibold block mb-0.5">Why does this happen?</strong>
                    Airlines frequently reuse flight numbers across different city pairs, change routes seasonally, or operate multi-leg flights. Public aviation schedules can also lag behind recent timetable changes. If your ticket matches your entered airports, you can safely keep them.
                  </div>
                }
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-300/90 hover:text-amber-100 cursor-help" />
              </Tooltip>
              <span>:</span>
            </span>
            {airline} {flightNumber} schedule operates{' '}
            <span className="font-bold underline text-white">
              {detectedRoutes.length > 1
                ? detectedRoutes.map((r) => `${r.origin} → ${r.destination}`).join(' or ')
                : `${detectedRoute.origin} → ${detectedRoute.destination}`}
            </span>
            , but you have{' '}
            <span className="font-bold text-slate-200">{currentOrigin || '___'} → {currentDestination || '___'}</span>.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center flex-shrink-0">
          {(detectedRoutes.length > 1 ? detectedRoutes : [detectedRoute]).map((candidate, idx) => (
            <button
              key={`${candidate.origin}-${candidate.destination}`}
              type="button"
              onClick={() => onAdoptRoute(idx)}
              className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-amber-950/60 hover:bg-amber-900/75 text-amber-200 hover:text-white border border-amber-700/80 rounded-md transition-colors cursor-pointer"
            >
              Use {candidate.origin} → {candidate.destination}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return null;
}