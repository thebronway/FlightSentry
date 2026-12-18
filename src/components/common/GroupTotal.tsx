import { formatCurrency } from '@/utils/format';

interface Props {
  price: number;
  passengers?: number | null;
  currency?: string | null;
  className?: string;
}

/** Group total beside a per-person fare; renders nothing for a single traveler. */
export default function GroupTotal({ price, passengers, currency, className = '' }: Props) {
  if (!passengers || passengers <= 1 || price <= 0) return null;
  return (
    <span className={`text-[10px] font-mono font-normal text-gunmetal-muted whitespace-nowrap ${className}`.trim()}>
      {formatCurrency(price * passengers, currency)} total ({passengers})
    </span>
  );
}
