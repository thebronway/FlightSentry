'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, ShieldAlert, GitBranch, ChevronDown, ChevronRight, FileSearch, Layers, Filter } from 'lucide-react';
import { EmailClassificationRule, EmailParseDiagnosticResult } from '@/types';

interface EmailDiagnosticTracePanelProps {
  diagnostic: EmailParseDiagnosticResult;
}

const RULE_LABELS: Record<EmailClassificationRule, string> = {
  subject_cancellation: 'Subject: Explicit Cancellation Notice',
  subject_schedule_change: 'Subject: Explicit Schedule Change',
  subject_booking_confirmation: 'Subject: Booking Confirmation Precedence',
  body_cancellation: 'Body: Transactional Cancellation Notice',
  body_schedule_change: 'Body: Transactional Schedule Change',
  body_booking_confirmation: 'Body: Booking / Itinerary Confirmation',
  schema_org_status_cancelled: 'Schema.org: reservationStatus = Cancelled',
  schema_org_status_rescheduled: 'Schema.org: reservationStatus = Rescheduled',
  ics_method_or_status_cancel: 'iCalendar: METHOD:CANCEL / STATUS:CANCELLED',
  excluded_non_actionable: 'Excluded: Non-Actionable Promo / Reminder',
  no_event_signal: 'No Recognized Event Signal',
};

const REQUIRED_FIELDS = [
  { key: 'origin', label: 'Origin' },
  { key: 'destination', label: 'Destination' },
  { key: 'departureDate', label: 'Departure Date' },
  { key: 'airline', label: 'Carrier' },
  { key: 'flightNumber', label: 'Flight #' },
  { key: 'pnr', label: 'PNR' },
] as const;

export default function EmailDiagnosticTracePanel({
  diagnostic,
}: EmailDiagnosticTracePanelProps) {
  const [showWindows, setShowWindows] = useState(false);
  const trace = diagnostic.devTrace;
  if (!trace) return null;

  const { classification, tiersEvaluated, candidateLegs } = trace;

  const eventBadgeClass =
    classification.eventType === 'cancellation'
      ? 'bg-rose-950/60 text-rose-300 border-rose-800/60'
      : classification.eventType === 'schedule_change'
      ? 'bg-amber-950/60 text-amber-300 border-amber-800/60'
      : classification.eventType === 'new_booking'
      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/60'
      : 'bg-gunmetal-canvas text-gunmetal-muted border-gunmetal-border';

  return (
    <div className="bg-gunmetal-card border border-gunmetal-border rounded-xl p-4 sm:p-5 space-y-5">
      <div className="border-b border-gunmetal-border pb-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100 flex items-center gap-2">
          <FileSearch className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span>Parser Decision Logic &amp; Classification Trace (Dev Only)</span>
        </h2>
        <p className="text-xs text-gunmetal-muted mt-0.5">
          Step-by-step inspection of sender verification, 3-tier waterfall evaluation, event-type classification rules, suppressed policy boilerplate, and the 6-field completeness gate.
        </p>
      </div>

      {/* 1. 3-Tier Parser Waterfall & Sender Gate */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          <span>1. Sender Gate &amp; 3-Tier Parser Waterfall</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
              Sender Domain Gate
            </span>
            <div className="flex items-center gap-1.5 font-semibold">
              {trace.selfEmailBlocked ? (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="text-amber-300">Blocked (Self-Email)</span>
                </>
              ) : trace.knownTravelSender ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span className="text-emerald-300">Recognized Travel Domain</span>
                </>
              ) : (
                <>
                  <XCircle className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
                  <span className="text-rose-300">Unrecognized Domain</span>
                </>
              )}
            </div>
            <span className="text-[11px] font-mono text-gunmetal-muted block truncate">
              {diagnostic.senderDomain || 'none'}
            </span>
          </div>

          <div className="p-3 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
              Tier 1: Schema.org
            </span>
            <span
              className={`font-mono font-bold block ${
                tiersEvaluated.schemaOrgCount > 0 ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {tiersEvaluated.schemaOrgCount} reservation{tiersEvaluated.schemaOrgCount === 1 ? '' : 's'}
            </span>
            <span className="text-[11px] text-gunmetal-muted block">
              JSON-LD &amp; HTML Microdata
            </span>
          </div>

          <div className="p-3 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
              Tier 2: iCalendar (.ics)
            </span>
            <span
              className={`font-mono font-bold block ${
                tiersEvaluated.icsEventsCount > 0 ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {tiersEvaluated.icsEventsCount} event{tiersEvaluated.icsEventsCount === 1 ? '' : 's'} ({tiersEvaluated.icsAttachmentCount} part{tiersEvaluated.icsAttachmentCount === 1 ? '' : 's'})
            </span>
            <span className="text-[11px] text-gunmetal-muted block">
              RFC 5545 VCALENDAR
            </span>
          </div>

          <div className="p-3 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
              Tier 3: Heuristic DOM
            </span>
            <span
              className={`font-mono font-bold block ${
                tiersEvaluated.heuristicEventsCount > 0 ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {tiersEvaluated.heuristicEventsCount} candidate leg{tiersEvaluated.heuristicEventsCount === 1 ? '' : 's'}
            </span>
            <span className="text-[11px] text-gunmetal-muted block">
              {diagnostic.parserTierHit === 'heuristic'
                ? 'Selected active tier'
                : tiersEvaluated.schemaOrgCount > 0 || tiersEvaluated.icsEventsCount > 0
                ? 'Bypassed (higher tier hit)'
                : 'Evaluated'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Event Type Classification Logic (Why booking vs cancellation vs schedule change) */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-sky-400" />
          <span>2. Event Classification Reasoning</span>
        </h3>

        <div className="p-3.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-gunmetal-muted">Classified As:</span>
            <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${eventBadgeClass}`}>
              {classification.eventType || 'none'}
            </span>
            <span className="text-[11px] font-semibold text-gunmetal-muted ml-1">Deciding Rule:</span>
            <span className="px-2 py-0.5 rounded border bg-sky-950/60 text-sky-300 border-sky-800/60 text-[11px] font-semibold">
              {RULE_LABELS[classification.decidingRule]}
            </span>
          </div>

          <p className="text-slate-200 leading-relaxed">{classification.explanation}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="p-2.5 rounded bg-gunmetal-card/80 border border-gunmetal-border space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Matched Subject Signals
              </span>
              {classification.subjectSignals.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {classification.subjectSignals.map((sig, i) => (
                    <code
                      key={`${sig}-${i}`}
                      className="px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-800/60 text-emerald-300 text-[11px] font-mono"
                    >
                      {sig}
                    </code>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-gunmetal-muted italic block">
                  No direct subject intent phrase matched
                </span>
              )}
            </div>

            <div className="p-2.5 rounded bg-gunmetal-card/80 border border-gunmetal-border space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Matched Body Signals (Cleaned Body)
              </span>
              {classification.bodySignals.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {classification.bodySignals.map((sig, i) => (
                    <code
                      key={`${sig}-${i}`}
                      className="px-2 py-0.5 rounded bg-sky-950/50 border border-sky-800/60 text-sky-300 text-[11px] font-mono"
                    >
                      {sig}
                    </code>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-gunmetal-muted italic block">
                  No body event phrases matched
                </span>
              )}
            </div>
          </div>

          {(classification.boilerplateCutHeading ||
            classification.suppressedBoilerplateSignals.length > 0) && (
            <div className="p-2.5 rounded bg-amber-950/25 border border-amber-800/50 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Suppressed Policy &amp; Legal Boilerplate Mentions
                </span>
                {classification.boilerplateCutHeading && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-gunmetal-card border border-amber-800/60 text-amber-200">
                    Footer truncated at: &ldquo;{classification.boilerplateCutHeading}&rdquo;
                  </span>
                )}
              </div>
              {classification.suppressedBoilerplateSignals.length > 0 ? (
                <ul className="space-y-1 text-[11px] font-mono text-amber-200/90 list-disc pl-4">
                  {classification.suppressedBoilerplateSignals.map((item, idx) => (
                    <li key={idx} className="break-words">
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-amber-200/85">
                  Policy/terms footer section stripped prior to event classification so legal disclaimers cannot trigger false cancellations.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Candidate Legs, 6-Field Completeness Gate & Tracked-Flight Correlation */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <GitBranch className="w-3.5 h-3.5 text-sky-400" />
          <span>3. 6-Field Completeness Gate &amp; Flight Correlation ({candidateLegs.length})</span>
        </h3>

        {candidateLegs.length === 0 ? (
          <div className="p-3 rounded-lg bg-gunmetal-canvas/50 border border-dashed border-gunmetal-border text-xs text-gunmetal-muted">
            No candidate flight legs were produced by any parser tier.
          </div>
        ) : (
          <div className="space-y-2.5">
            {candidateLegs.map((leg) => {
              const valueMap: Record<(typeof REQUIRED_FIELDS)[number]['key'], string | null> = {
                origin: leg.origin,
                destination: leg.destination,
                departureDate: leg.departureDate,
                airline: leg.airline,
                flightNumber: leg.flightNumber,
                pnr: leg.pnr,
              };

              return (
                <div
                  key={leg.legIndex}
                  className="p-3.5 rounded-lg bg-gunmetal-canvas/70 border border-gunmetal-border space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-slate-100">
                        Candidate Leg #{leg.legIndex}
                      </span>
                      <span className="px-2 py-0.5 rounded border bg-gunmetal-card border-gunmetal-border font-mono text-[10px] text-slate-300">
                        {leg.rawEventType} &rarr; {leg.finalEventType}
                      </span>
                    </div>

                    {leg.passedCompletenessGate ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-emerald-950/60 text-emerald-300 border-emerald-800/60 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>6/6 Required Fields Valid</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-rose-950/60 text-rose-300 border-rose-800/60 text-[11px] font-semibold">
                        <XCircle className="w-3 h-3 text-rose-400" />
                        <span>Incomplete ({6 - leg.missingRequiredFields.length}/6 Valid)</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                    {REQUIRED_FIELDS.map((field) => {
                      const missing = leg.missingRequiredFields.includes(field.key);
                      const val = valueMap[field.key];
                      return (
                        <div
                          key={field.key}
                          className={`p-2 rounded border font-mono text-[11px] ${
                            missing
                              ? 'bg-rose-950/35 border-rose-800/60 text-rose-200'
                              : 'bg-gunmetal-card/80 border-gunmetal-border text-slate-200'
                          }`}
                        >
                          <span className="text-[10px] font-sans uppercase tracking-wider text-gunmetal-muted flex items-center justify-between">
                            <span>{field.label}</span>
                            {missing ? (
                              <XCircle className="w-3 h-3 text-rose-400" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            )}
                          </span>
                          <span className="font-bold block mt-0.5 truncate">
                            {val || 'MISSING'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-slate-300">
                    <span className="font-semibold text-gunmetal-muted">Correlation: </span>
                    {leg.correlationNote}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Collapsible Extracted Text Windows */}
      {(trace.itineraryWindowPreview || trace.paymentWindowPreview) && (
        <div className="pt-1 border-t border-gunmetal-border/80">
          <button
            type="button"
            onClick={() => setShowWindows((prev) => !prev)}
            className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {showWindows ? (
              <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-sky-400" />
            )}
            <span>
              {showWindows
                ? 'Hide Scoped Itinerary & Payment Text Windows'
                : 'Show Scoped Itinerary & Payment Text Windows'}
            </span>
          </button>

          {showWindows && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
                  Extracted Itinerary Window
                </span>
                <pre className="p-3 rounded-lg bg-gunmetal-nav border border-gunmetal-border text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64 overflow-y-auto whitespace-pre-wrap break-words">
                  {trace.itineraryWindowPreview || '(No scoped itinerary window matched)'}
                </pre>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gunmetal-muted block">
                  Extracted Payment Window
                </span>
                <pre className="p-3 rounded-lg bg-gunmetal-nav border border-gunmetal-border text-[11px] font-mono text-slate-200 overflow-x-auto max-h-64 overflow-y-auto whitespace-pre-wrap break-words">
                  {trace.paymentWindowPreview || '(No explicit payment summary header found in email)'}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}