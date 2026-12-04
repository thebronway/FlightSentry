'use client';

import { Settings, PriceTrackingDirection } from '@/types';
import { TrackingOption, PaymentType } from './useFlightModalState';
import ManualModeNoticeCard from './ManualModeNoticeCard';
import BaselineFareCard from './BaselineFareCard';
import AlertDirectionAndThresholds from './AlertDirectionAndThresholds';
import TrackingTogglesCard from './TrackingTogglesCard';

interface Props {
  trackingType: TrackingOption;
  paymentType: PaymentType;
  isManual: boolean;
  baselinePrice: string;
  minDropDollar: string;
  minDropPercent: string;
  priceTrackingDirection: PriceTrackingDirection;
  minIncreaseDollar: string;
  minIncreasePercent: string;
  pauseTracking: boolean;
  disableNotifications: boolean;
  defaultSettings: Settings | null;
  currentPrice?: number | null;
  currency: string;
  onBaselinePriceChange: (val: string) => void;
  onDollarChange: (val: string) => void;
  onPercentChange: (val: string) => void;
  onDirectionChange: (dir: PriceTrackingDirection) => void;
  onIncreaseDollarChange: (val: string) => void;
  onIncreasePercentChange: (val: string) => void;
  onPauseChange: (val: boolean) => void;
  onDisableNotificationsChange: (val: boolean) => void;
}

export default function PricingAndAlertsSection({
  trackingType,
  paymentType,
  isManual,
  baselinePrice,
  minDropDollar,
  minDropPercent,
  priceTrackingDirection,
  minIncreaseDollar,
  minIncreasePercent,
  pauseTracking,
  disableNotifications,
  defaultSettings,
  currentPrice,
  currency,
  onBaselinePriceChange,
  onDollarChange,
  onPercentChange,
  onDirectionChange,
  onIncreaseDollarChange,
  onIncreasePercentChange,
  onPauseChange,
  onDisableNotificationsChange,
}: Props) {
  const isPoints = paymentType === 'points';
  const isBooked = trackingType === 'flight_booked';

  return (
    <div className="space-y-4">
      {!isBooked && (
        <BaselineFareCard
          isPoints={isPoints}
          isManual={isManual}
          baselinePrice={baselinePrice}
          currency={currency}
          onBaselinePriceChange={onBaselinePriceChange}
        />
      )}

      {isPoints ? (
        <ManualModeNoticeCard variant="points" />
      ) : isManual ? (
        <ManualModeNoticeCard variant="cash-manual" />
      ) : (
        <AlertDirectionAndThresholds
          isBooked={isBooked}
          minDropDollar={minDropDollar}
          minDropPercent={minDropPercent}
          priceTrackingDirection={priceTrackingDirection}
          minIncreaseDollar={minIncreaseDollar}
          minIncreasePercent={minIncreasePercent}
          defaultSettings={defaultSettings}
          currentPrice={currentPrice}
          currency={currency}
          onDollarChange={onDollarChange}
          onPercentChange={onPercentChange}
          onDirectionChange={onDirectionChange}
          onIncreaseDollarChange={onIncreaseDollarChange}
          onIncreasePercentChange={onIncreasePercentChange}
        />
      )}

      <TrackingTogglesCard
        isPoints={isPoints}
        isManual={isManual}
        pauseTracking={pauseTracking}
        disableNotifications={disableNotifications}
        onPauseChange={onPauseChange}
        onDisableNotificationsChange={onDisableNotificationsChange}
      />
    </div>
  );
}