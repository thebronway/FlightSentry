'use client';

import { useState, useMemo } from 'react';
import { PriceHistory, SearchMode } from '@/types';
import { parseHistoryItineraries, computeCheckStopPrices, StopPriceBreakdown } from '@/utils/routeIntelligence';
import { buildAirlineSeries, buildCheckCarrierSummaries, buildCheckFlexDateSummaries, buildFlexDateSeries, buildPlottedDots, computeTimeXCoords } from './chartSeriesBuilder';
import { FlexDateCheckSummary } from './types';

interface ScaleParams {
  history: PriceHistory[];
  rawHistory?: PriceHistory[];
  baselinePrice: number;
  purchasePrice?: number | null;
  searchMode?: SearchMode;
  overlayRouteFloor?: boolean;
  showStopComparison?: boolean;
  flightMaxStops?: number | null;
  flexCompareDates?: string[];
  flexAnchorDate?: string;
}

export function usePriceChartScales({
  history,
  rawHistory,
  baselinePrice,
  purchasePrice,
  searchMode = 'Route',
  overlayRouteFloor = false,
  showStopComparison = false,
  flightMaxStops,
  flexCompareDates,
  flexAnchorDate,
}: ScaleParams) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedAirlines, setSelectedAirlines] = useState<Record<string, boolean>>({});

  const isPurchased = purchasePrice !== null && purchasePrice !== undefined && purchasePrice > 0;
  const benchmarkPrice = isPurchased ? purchasePrice! : baselinePrice;
  const benchmarkLabel = isPurchased ? 'Paid' : 'Initial';

  const sorted = useMemo(() => {
    return [...history]
      .filter((h) => typeof h.price === 'number' && h.price > 0 && (h.status === 'Success' || h.status === 'Booked'))
      .sort((a, b) => new Date(a.checkedAt).getTime() - new Date(b.checkedAt).getTime());
  }, [history]);

  const allOperatingAirlines = useMemo(() => {
    const set = new Set<string>();
    sorted.forEach((h) => {
      if (h.airline) set.add(h.airline.toUpperCase());
      parseHistoryItineraries(h).forEach((it) => {
        if (it.airline) set.add(it.airline.toUpperCase());
      });
    });
    return Array.from(set).sort();
  }, [sorted]);

  const activeAirlines = useMemo(() => {
    const active: Record<string, boolean> = {};
    allOperatingAirlines.forEach((code) => {
      active[code] = selectedAirlines[code] !== undefined ? selectedAirlines[code] : true;
    });
    return active;
  }, [allOperatingAirlines, selectedAirlines]);

  const toggleAirline = (code: string) => {
    setSelectedAirlines((prev) => ({
      ...prev,
      [code]: prev[code] !== undefined ? !prev[code] : false,
    }));
  };

  const toggleAll = (enable: boolean) => {
    const updated: Record<string, boolean> = {};
    allOperatingAirlines.forEach((code) => {
      updated[code] = enable;
    });
    setSelectedAirlines(updated);
  };

  const checkCarrierSummaries = useMemo(() => buildCheckCarrierSummaries(sorted), [sorted]);

  const rawRecordById = useMemo(() => {
    const map: Record<number, PriceHistory> = {};
    (rawHistory || history).forEach((r) => {
      map[r.id] = r;
    });
    return map;
  }, [rawHistory, history]);

  const checkStopBreakdowns = useMemo(
    () => sorted.map((record) => computeCheckStopPrices(rawRecordById[record.id] || record, flightMaxStops)),
    [sorted, rawRecordById, flightMaxStops]
  );

  const isFlexDateCompareMode = Boolean(flexCompareDates && flexCompareDates.length > 1);
  const checkFlexSummaries = useMemo(
    () =>
      isFlexDateCompareMode && flexCompareDates
        ? buildCheckFlexDateSummaries(sorted, flexCompareDates, flexAnchorDate)
        : [],
    [isFlexDateCompareMode, sorted, flexCompareDates, flexAnchorDate]
  );

  const showNonstopReferenceLine = Boolean(showStopComparison && flightMaxStops === 0);
  const isMultiAirlineMode =
    !isFlexDateCompareMode &&
    (searchMode === 'Route' || overlayRouteFloor) &&
    allOperatingAirlines.length > 1;

  const width = 740;
  const height = 250;
  const padLeft = 55;
  const padRight = 35;
  const padTop = 30;
  const padBottom = 35;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const allPlottedPrices: number[] = [];
  sorted.forEach((d, idx) => {
    allPlottedPrices.push(d.price);
    if (showNonstopReferenceLine) {
      const nsPrice = checkStopBreakdowns[idx]?.nonstop;
      if (typeof nsPrice === 'number' && nsPrice > 0) allPlottedPrices.push(nsPrice);
    }
    if (isFlexDateCompareMode) {
      Object.values(checkFlexSummaries[idx] || {}).forEach((s) => {
        allPlottedPrices.push(s.price);
      });
    } else if (isMultiAirlineMode) {
      Object.values(checkCarrierSummaries[idx]).forEach((s) => {
        if (activeAirlines[s.airline]) allPlottedPrices.push(s.price);
      });
    }
  });
  if (benchmarkPrice > 0) allPlottedPrices.push(benchmarkPrice);

  const minPrice = allPlottedPrices.length > 0 ? Math.min(...allPlottedPrices) : 0;
  const maxPrice = allPlottedPrices.length > 0 ? Math.max(...allPlottedPrices) : 100;
  const priceRange = maxPrice - minPrice;
  const verticalPadding = priceRange === 0 ? maxPrice * 0.1 || 20 : priceRange * 0.2;
  const yMin = Math.max(0, minPrice - verticalPadding);
  const yMax = maxPrice + verticalPadding;
  const yRange = yMax - yMin;

  const getY = (price: number) => {
    if (yRange <= 0) return padTop + plotHeight / 2;
    return padTop + plotHeight - ((price - yMin) / yRange) * plotHeight;
  };

  const xCoords = computeTimeXCoords(sorted, padLeft, plotWidth);

  const floorLinePath = sorted
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xCoords[i].toFixed(1)} ${getY(d.price).toFixed(1)}`)
    .join(' ');

  const areaPath =
    !isMultiAirlineMode && !isFlexDateCompareMode && sorted.length > 1
      ? `${floorLinePath} L ${xCoords[xCoords.length - 1].toFixed(1)} ${padTop + plotHeight} L ${xCoords[0].toFixed(1)} ${padTop + plotHeight} Z`
      : '';

  const nonstopOverlayPoints = useMemo(() => {
    if (!showNonstopReferenceLine) return [];
    const pts: { x: number; y: number; price: number; checkIdx: number }[] = [];
    sorted.forEach((_, idx) => {
      const nsPrice = checkStopBreakdowns[idx]?.nonstop;
      if (typeof nsPrice === 'number' && nsPrice > 0) {
        pts.push({ x: xCoords[idx], y: getY(nsPrice), price: nsPrice, checkIdx: idx });
      }
    });
    return pts;
  }, [showNonstopReferenceLine, sorted, checkStopBreakdowns, xCoords, yMin, yRange]);

  const nonstopOverlayPath =
    nonstopOverlayPoints.length > 1
      ? nonstopOverlayPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';

  const flexDateSeries = isFlexDateCompareMode && flexCompareDates
    ? buildFlexDateSeries({
        flexDates: flexCompareDates,
        sorted,
        checkFlexSummaries,
        xCoords,
        getY,
      })
    : [];

  const airlineSeries = isFlexDateCompareMode
    ? []
    : buildAirlineSeries({
        allOperatingAirlines,
        activeAirlines,
        sorted,
        checkCarrierSummaries,
        xCoords,
        getY,
      });

  const plottedDots = isFlexDateCompareMode
    ? flexDateSeries.flatMap((series) =>
        series.points.map((pt) => {
          const summary = checkFlexSummaries[pt.checkIdx]?.[series.date];
          return {
            id: `${series.date}-${pt.checkIdx}`,
            checkIdx: pt.checkIdx,
            airline: summary?.airline || series.date,
            price: pt.price,
            flightNumber: summary?.flightNumber,
            departureTime: undefined,
            flightCount: 1,
            nominalX: pt.x,
            nominalY: pt.y,
            x: pt.x,
            y: pt.y,
            color: series.color,
            isFloor: pt.price === sorted[pt.checkIdx]?.price,
          };
        })
      )
    : buildPlottedDots({
        sorted,
        xCoords,
        checkCarrierSummaries,
        isMultiAirlineMode,
        activeAirlines,
        getY,
      });

  const benchmarkY = benchmarkPrice > 0 ? getY(benchmarkPrice) : null;
  const yTicks = [0, 0.33, 0.66, 1].map((ratio) => yMin + yRange * ratio);

  const getNearestCheckIndex = (svgX: number): number | null => {
    if (xCoords.length === 0) return null;
    if (svgX < padLeft - 24 || svgX > padLeft + plotWidth + 24) return null;
    let nearestIdx = 0;
    let minDist = Math.abs(svgX - xCoords[0]);
    for (let i = 1; i < xCoords.length; i++) {
      const dist = Math.abs(svgX - xCoords[i]);
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }
    return nearestIdx;
  };

  const activeRecord = hoveredIndex !== null ? sorted[hoveredIndex] : null;
  const activeX = hoveredIndex !== null ? xCoords[hoveredIndex] : null;
  const activeY = activeRecord ? getY(activeRecord.price) : null;
  const activeDelta = activeRecord ? benchmarkPrice - activeRecord.price : 0;
  const activeSummaries =
    hoveredIndex !== null
      ? Object.values(checkCarrierSummaries[hoveredIndex]).filter(
          (s) => !isMultiAirlineMode || activeAirlines[s.airline]
        )
      : [];
  const activeFlexSummaries: FlexDateCheckSummary[] =
    isFlexDateCompareMode && hoveredIndex !== null
      ? Object.values(checkFlexSummaries[hoveredIndex] || {})
      : [];
  const activeStopBreakdown: StopPriceBreakdown | null =
    hoveredIndex !== null ? checkStopBreakdowns[hoveredIndex] || null : null;

  return {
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
  };
}