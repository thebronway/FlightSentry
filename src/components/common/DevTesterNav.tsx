'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, Cpu, MailCheck } from 'lucide-react';

export type DevTesterTab = 'api-test' | 'ofs-test' | 'email-test';

interface DevTesterNavProps {
  active: DevTesterTab;
}

const DEV_TABS: Array<{
  id: DevTesterTab;
  href: string;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'api-test',
    href: '/api-test',
    label: 'API Provider Parity',
    icon: <Activity className="w-3.5 h-3.5 flex-shrink-0" />,
  },
  {
    id: 'ofs-test',
    href: '/ofs-test',
    label: 'OpenFareScraper Suite',
    icon: <Cpu className="w-3.5 h-3.5 flex-shrink-0" />,
  },
  {
    id: 'email-test',
    href: '/email-test',
    label: 'Email Parser Tester',
    icon: <MailCheck className="w-3.5 h-3.5 flex-shrink-0" />,
  },
];

export default function DevTesterNav({ active }: DevTesterNavProps) {
  return (
    <nav
      aria-label="Developer diagnostic workspaces"
      className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-gunmetal-card border border-gunmetal-border w-fit"
    >
      {DEV_TABS.map((tab) => {
        const isActive = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={`min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              isActive
                ? 'bg-gunmetal-canvas border border-slate-500/80 text-slate-100 shadow-sm'
                : 'border border-transparent text-gunmetal-muted hover:text-slate-200 hover:bg-gunmetal-canvas/50'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}