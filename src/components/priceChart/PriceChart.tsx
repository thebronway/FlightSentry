'use client';

import { useRef, useState, useEffect, useCallback } from 'react';
import { PriceChartProps } from './types';
import { usePriceChartScales } from './usePriceChartScales';
import CarrierFilterPills from './CarrierFilterPills';
import ChartScrubberTooltip from './ChartScrubberTooltip';
import { formatCurrency } from '@/utils/format';
import { formatShortDateInTimezone } from '@/utils/date';

export default function PriceChart({
  history,
  rawHistory,
  baselinePrice,
  purchasePrice,
  searchMode = 'Route',
  currency,
  timezone,
  timeFormat = '12h',
  overlayRouteFloor = false,
  showStopComparison = false,
  flightMaxStops,
  flexCompareDates,
  flexAnchorDate,
  passengers,
  departureDate,
  returnDate,
  returnFlightNumber,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const isTouchScrubbingRef = useRef(false);
  const [isTouchPinned, setIsTouchPinned] = useState(false);

  const {
    sorted,
    allOperatingAirlines,
    activeAirlines,
    toggleAirline,
    toggleAll,
    isMultiAirlineMode,
    isFlexDateCompareMode,
    flexDateSeries,
    activeFlexSummaries,
    width,
    height,
    padLeft,
    padTop,
    plotWidth,
    plotHeight,
    getY,
    xCoords,
    getNearestCheckIndex,
    yTicks,
    benchmarkY,
    benchmarkPrice,
    benchmarkLabel,
    areaPath,
    floorLinePath,
    nonstopOverlayPath,
    nonstopOverlayPoints,
    airlineSeries,
    plottedDots,
    hoveredIndex,
    setHoveredIndex,
    activeRecord,
    activeX,
    activeY,
    activeDelta,
    activeSummaries,
    activeStopBreakdown,
  } = usePriceChartScales({
    history,
    rawHistory,
    baselinePrice,
    purchasePrice,
    searchMode,
    overlayRouteFloor,
    showStopComparison,
    flightMaxStops,
    flexCompareDates,
    flexAnchorDate,
  });

  const scrubToClientX = useCallback(
    (clientX: number) => {
      const svgEl = svgRef.current;
      if (!svgEl) return;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * width;
      const nearest = getNearestCheckIndex(svgX);
      if (nearest !== null) {
        setHoveredIndex(nearest);
      }
    },
    [width, getNearestCheckIndex, setHoveredIndex]
  );

  // Dismiss pinned touch tooltip when tapping outside the chart container
  useEffect(() => {
    if (!isTouchPinned || hoveredIndex === null) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsTouchPinned(false);
        setHoveredIndex(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [isTouchPinned, hoveredIndex, setHoveredIndex]);

  if (sorted.length === 0) {
    return (
      <div className="h-52 flex flex-col items-center justify-center border border-dashed border-gunmetal-border rounded-lg bg-gunmetal-canvas/40 text-gunmetal-muted text-xs">
        <p className="font-medium text-slate-300">
          {showStopComparison
            ? 'No matching itineraries recorded for this stop filter'
            : 'No successful price points recorded yet'}
        </p>
        <p className="mt-1">
          {showStopComparison
            ? 'Switch back to your saved stop filter above to view all recorded checks.'
            : 'Future automatic and manual checks will plot here.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {isMultiAirlineMode && (
        <CarrierFilterPills
          allOperatingAirlines={allOperatingAirlines}
          activeAirlines={activeAirlines}
          onToggleAirline={toggleAirline}
          onToggleAll={toggleAll}
        />
      )}

      <div
        ref={containerRef}
        className="relative w-full bg-gunmetal-canvas/60 border border-gunmetal-border rounded-lg p-2.5 sm:p-3"
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          style={{ touchAction: 'pan-y' }}
          className="w-full h-auto select-none cursor-crosshair"
          onPointerDown={e => {
            if (e.pointerType === 'touch' || e.pointerType === 'pen') {
              isTouchScrubbingRef.current = true;
              setIsTouchPinned(true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {}
              scrubToClientX(e.clientX);
            }
          }}
          onPointerMove={e => {
            if (e.pointerType === 'mouse' || isTouchScrubbingRef.current) {
              if (e.pointerType === 'mouse' && isTouchPinned) {
                setIsTouchPinned(false);
              }
              scrubToClientX(e.clientX);
            }
          }}
          onPointerUp={e => {
            if (isTouchScrubbingRef.current) {
              isTouchScrubbingRef.current = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {}
            }
          }}
          onPointerCancel={e => {
            isTouchScrubbingRef.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {}
          }}
          onPointerLeave={e => {
            if (e.pointerType === 'mouse') {
              setHoveredIndex(null);
            }
          }}
        >
          <defs>
            <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {yTicks.map((val, idx) => {
            const y = getY(val);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotWidth}
                  y2={y}
                  stroke="#2d2d31"
                  strokeDasharray="2 3"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  fill="#9aa0a6"
                  fontSize="10"
                  textAnchor="end"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                >
                  {formatCurrency(val, currency)}
                </text>
              </g>
            );
          })}

          {benchmarkY !== null && (
            <g>
              <line
                x1={padLeft}
                y1={benchmarkY}
                x2={padLeft + plotWidth}
                y2={benchmarkY}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                strokeWidth="1.5"
                opacity="0.75"
              />
              <text
                x={padLeft + plotWidth}
                y={benchmarkY - 6}
                textAnchor="end"
                fill="#94a3b8"
                fontSize="10"
                fontWeight="600"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
              >
                {benchmarkLabel}: {formatCurrency(benchmarkPrice, currency)}
              </text>
            </g>
          )}

          {areaPath && <path d={areaPath} fill="url(#priceGradient)" />}

          {sorted.length > 1 && (
            <path
              d={floorLinePath}
              fill="none"
              stroke={isMultiAirlineMode || isFlexDateCompareMode ? '#64748b' : '#38bdf8'}
              strokeWidth={isMultiAirlineMode || isFlexDateCompareMode ? '1.5' : '2.5'}
              strokeDasharray={isMultiAirlineMode || isFlexDateCompareMode ? '3 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={isMultiAirlineMode || isFlexDateCompareMode ? 0.6 : 1}
            />
          )}

          {isFlexDateCompareMode &&
            flexDateSeries.map(series => {
              if (series.points.length <= 1) return null;
              return (
                <path
                  key={series.date}
                  d={series.pathString}
                  fill="none"
                  stroke={series.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.92}
                />
              );
            })}

          {isMultiAirlineMode &&
            airlineSeries.map(series => {
              if (series.points.length <= 1) return null;
              return (
                <path
                  key={series.airline}
                  d={series.pathString}
                  fill="none"
                  stroke={series.color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.9}
                />
              );
            })}

          {nonstopOverlayPath && (
            <g>
              <path
                d={nonstopOverlayPath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="5 4"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.9"
              />
              {nonstopOverlayPoints.map(pt => (
                <circle
                  key={`ns-ref-${pt.checkIdx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.5}
                  fill="#38bdf8"
                  stroke="#0f0f11"
                  strokeWidth="1.2"
                />
              ))}
            </g>
          )}

          {activeX !== null && (
            <line
              x1={activeX}
              y1={padTop}
              x2={activeX}
              y2={padTop + plotHeight}
              stroke="#38bdf8"
              strokeDasharray="3 3"
              strokeWidth="1.5"
              opacity="0.85"
            />
          )}

          {plottedDots.map(dot => {
            const isHoveredCheck = hoveredIndex === dot.checkIdx;
            return (
              <g key={dot.id} className="cursor-pointer">
                {isHoveredCheck && (
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={12}
                    fill={isMultiAirlineMode || isFlexDateCompareMode ? dot.color : '#38bdf8'}
                    opacity={0.22}
                  />
                )}
                <circle
                  cx={dot.x}
                  cy={dot.y}
                  r={isHoveredCheck ? 7.5 : 5.5}
                  fill={
                    isMultiAirlineMode || isFlexDateCompareMode
                      ? dot.color
                      : isHoveredCheck
                      ? '#ffffff'
                      : dot.isFloor
                      ? '#34d399'
                      : '#38bdf8'
                  }
                  stroke="#0f0f11"
                  strokeWidth={isHoveredCheck ? 2.5 : 1.5}
                  className="transition-all duration-150"
                  onMouseEnter={() => setHoveredIndex(dot.checkIdx)}
                />
              </g>
            );
          })}

          {sorted.map((_, i) => (
            <rect
              key={i}
              x={i === 0 ? padLeft : (xCoords[i] + xCoords[i - 1]) / 2}
              y={padTop}
              width={
                i === sorted.length - 1
                  ? padLeft + plotWidth - (xCoords[i] + (xCoords[i - 1] || padLeft)) / 2
                  : (xCoords[i + 1] - (xCoords[i - 1] || padLeft)) / 2
              }
              height={plotHeight}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIndex(i)}
            />
          ))}

          {sorted.map((record, i) => {
            const prevRecord = i > 0 ? sorted[i - 1] : null;
            const currDate = formatShortDateInTimezone(record.checkedAt, timezone);
            const prevDate = prevRecord ? formatShortDateInTimezone(prevRecord.checkedAt, timezone) : null;

            if (i === 0 || i === sorted.length - 1 || currDate !== prevDate) {
              return (
                <text
                  key={record.id}
                  x={xCoords[i]}
                  y={padTop + plotHeight + 18}
                  fill="#9aa0a6"
                  fontSize="9"
                  textAnchor="middle"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                >
                  {currDate}
                </text>
              );
            }
            return null;
          })}
        </svg>

        {nonstopOverlayPoints.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 px-2 pt-1.5 text-[10px] text-gunmetal-muted">
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
              <span className="w-4 border-t-2 border-dashed border-sky-400 inline-block" />
              Non-Stop Floor Trend
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" />
              All Itineraries (Including Stops)
            </span>
          </div>
        )}

        {activeRecord && activeX !== null && activeY !== null && (
          <ChartScrubberTooltip
            activeRecord={activeRecord}
            activeX={activeX}
            activeY={activeY}
            activeDelta={activeDelta}
            benchmarkLabel={benchmarkLabel}
            isMultiAirlineMode={isMultiAirlineMode}
            isFlexDateCompareMode={isFlexDateCompareMode}
            activeSummaries={activeSummaries}
            activeFlexSummaries={activeFlexSummaries}
            chartWidth={width}
            chartHeight={height}
            currency={currency}
            timezone={timezone}
            timeFormat={timeFormat}
            isTouchPinned={isTouchPinned}
            onDismiss={() => {
              setIsTouchPinned(false);
              setHoveredIndex(null);
            }}
            showStopComparison={showStopComparison}
            activeStopBreakdown={activeStopBreakdown}
            passengers={passengers}
            departureDate={departureDate}
            returnDate={returnDate}
            returnFlightNumber={returnFlightNumber}
          />
        )}
      </div>
    </div>
  );
}