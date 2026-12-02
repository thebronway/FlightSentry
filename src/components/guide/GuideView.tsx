'use client';

import Link from 'next/link';
import { BookOpen, Compass, ExternalLink, HelpCircle, Terminal } from 'lucide-react';
import { DOCS_LINKS } from '@/utils/docsLinks';
import { WORKFLOW_SECTIONS } from './guideData';
import WorkflowStepCard from './WorkflowStepCard';

export default function GuideView() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-sky-400 flex-shrink-0" />
            <h1 className="text-2xl font-bold text-slate-100">Workflow Guide</h1>
          </div>
          <p className="text-xs sm:text-sm text-gunmetal-muted max-w-2xl leading-relaxed">
            A high-level reference for how FlightSentry&apos;s tracking modes, rebooking alerts, quota pooling, smart scheduling, and email imports connect together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <Link
            href="/help"
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-gunmetal-card hover:bg-gunmetal-border border border-gunmetal-border text-xs sm:text-sm font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-sky-400" />
            <span>Help &amp; FAQ</span>
          </Link>
          <a
            href={DOCS_LINKS.home}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-xs sm:text-sm font-semibold text-slate-100 hover:text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Full Documentation</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Quick Jump Navigation */}
      <div className="bg-gunmetal-card border border-gunmetal-border rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Jump to:
          </span>
          {WORKFLOW_SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center transition-colors"
            >
              <span>{section.badge}</span>
            </a>
          ))}
        </div>
      </div>

      {/* Core Workflow Cards */}
      <div className="space-y-5">
        {WORKFLOW_SECTIONS.map((section) => (
          <WorkflowStepCard key={section.id} section={section} />
        ))}
      </div>

      {/* Bottom Resources Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <Link
          href="/help"
          className="p-4 rounded-xl bg-gunmetal-card border border-gunmetal-border hover:border-slate-500 transition-colors space-y-1.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <HelpCircle className="w-4 h-4 text-sky-400" />
            <span>Help &amp; FAQ Center</span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Search answers for Points/Miles rules, co-locations, route mismatch notices, Passkeys over LAN, and IMAP privacy.
          </p>
        </Link>

        <Link
          href="/api-docs"
          className="p-4 rounded-xl bg-gunmetal-card border border-gunmetal-border hover:border-slate-500 transition-colors space-y-1.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>Public API Reference</span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Explore versioned <code className="text-slate-300">/api/v1/*</code> endpoints and test scoped API keys for Home Assistant, n8n, or widgets.
          </p>
        </Link>

        <Link
          href="/dashboard/onboarding"
          className="p-4 rounded-xl bg-gunmetal-card border border-gunmetal-border hover:border-slate-500 transition-colors space-y-1.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Compass className="w-4 h-4 text-amber-400" />
            <span>Guided Setup Wizard</span>
          </div>
          <p className="text-xs text-gunmetal-muted leading-relaxed">
            Re-run the step-by-step configuration wizard anytime to review data sources, schedules, alerts, and security.
          </p>
        </Link>
      </div>
    </div>
  );
}