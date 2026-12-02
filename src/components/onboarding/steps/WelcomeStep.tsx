'use client';

import { Plane, ShoppingBag, TrendingDown, Mail } from 'lucide-react';

const WORKFLOW_STEPS = [
  {
    icon: Plane,
    accent: 'text-sky-400',
    badge: '1. Watch',
    title: 'Track Routes or Specific Flights',
    description:
      'Monitor entire city pairs, metro clusters, or exact nonstop and connecting flights, and get price drop or surge alerts via Discord, Slack, Webhooks, or SMTP email, plus manual and points/miles tracking.',
  },
  {
    icon: ShoppingBag,
    accent: 'text-emerald-400',
    badge: '2. Book',
    title: 'Convert Watched Flights to Booked',
    description:
      'Once you purchase a ticket, convert your watched route or flight in place with the price paid and PNR confirmation—preserving all historical price charts and benchmarks.',
  },
  {
    icon: TrendingDown,
    accent: 'text-amber-400',
    badge: '3. Save',
    title: 'Catch Post-Purchase Rebooking Savings',
    description:
      'Keep monitoring booked flights and receive instant drop notifications the moment fares fall below what you paid so you can rebook, claim airline credits, and track your total savings.',
  },
  {
    icon: Mail,
    accent: 'text-purple-400',
    badge: '4. Import',
    title: 'Import Confirmations via Email',
    description:
      'Optionally connect IMAP inboxes or upload .eml receipts to detect new bookings, schedule changes, and cancellations, staged in a review queue before changing any flights.',
  },
];

export default function WelcomeStep() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {WORKFLOW_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="p-4 rounded-xl bg-gunmetal-canvas/70 border border-gunmetal-border space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className={`w-4 h-4 ${item.accent} flex-shrink-0`} />
                  <h3 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                    {item.title}
                  </h3>
                </div>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-gunmetal-card border border-gunmetal-border text-gunmetal-muted flex-shrink-0">
                  {item.badge}
                </span>
              </div>
              <p className="text-xs text-gunmetal-muted leading-relaxed pl-6">
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      <div className="p-4 rounded-xl bg-sky-950/25 border border-sky-800/50 space-y-1">
        <p className="text-xs sm:text-sm font-bold text-sky-100">
          What&apos;s ahead in this setup
        </p>
        <p className="text-xs text-sky-200/80 leading-relaxed">
          The following steps walk through key settings—data sources, scheduling, alerts, and optional integrations—to get the most out of FlightSentry. Every step is optional and auto-saves; you can skip anything now and adjust it in <strong>Settings</strong> anytime.
        </p>
      </div>
    </div>
  );
}