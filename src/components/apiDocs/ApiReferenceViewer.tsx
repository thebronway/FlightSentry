'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, ExternalLink, HelpCircle, Search, ShieldCheck } from 'lucide-react';
import { DOCS_LINKS } from '@/utils/docsLinks';
import { ApiEndpointDoc } from './types';
import ApiAuthBar from './ApiAuthBar';
import EndpointCard from './EndpointCard';

interface Props {
  specVersion: string;
  endpoints: ApiEndpointDoc[];
}

const TAG_FILTERS = [
  'All',
  'Flights',
  'Flight Actions',
  'Inbox Emails',
  'Schedule Changes',
  'System',
] as const;

export default function ApiReferenceViewer({ specVersion, endpoints }: Props) {
  const [apiKey, setApiKey] = useState('');
  const [authHeaderMode, setAuthHeaderMode] = useState<'bearer' | 'x-api-key'>('bearer');
  const [selectedTag, setSelectedTag] = useState<(typeof TAG_FILTERS)[number]>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [baseUrl, setBaseUrl] = useState('http://localhost:4000');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const filteredEndpoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (selectedTag !== 'All' && ep.tag !== selectedTag) {
        return false;
      }
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q)
      );
    });
  }, [endpoints, searchQuery, selectedTag]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-sky-400" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-100">
              Public API Reference
            </h1>
            <span className="px-2 py-0.5 rounded-full bg-sky-950/70 border border-sky-700/70 text-[11px] font-mono font-semibold text-sky-300">
              v{specVersion} · OpenAPI 3.1
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gunmetal-muted">
            Versioned REST API (<code className="text-slate-300">/api/v1/*</code>) for external dashboards, widgets, and automation workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center lg:flex-shrink-0">
          <Link
            href="/help#email-security"
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span>API Key FAQ</span>
          </Link>
          <Link
            href="/settings/security"
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-gunmetal-canvas hover:bg-gunmetal-border border border-gunmetal-border text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Settings</span>
          </Link>
          <a
            href={DOCS_LINKS.apiDocs}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-lg bg-slate-800/75 hover:bg-slate-700/85 border border-slate-500/80 hover:border-slate-400 text-xs sm:text-sm font-semibold text-slate-100 hover:text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Full Documentation</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <ApiAuthBar
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
        authHeaderMode={authHeaderMode}
        onAuthHeaderModeChange={setAuthHeaderMode}
        baseUrl={baseUrl}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-gunmetal-card border border-gunmetal-border space-y-1">
          <p className="font-semibold text-slate-100 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Scoped Access</span>
          </p>
          <p className="text-gunmetal-muted leading-relaxed">
            <code className="text-sky-300">read</code> for widgets,{' '}
            <code className="text-amber-300">write</code> for automations, and{' '}
            <code className="text-rose-300">admin</code> for past-flight cleanup.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-gunmetal-card border border-gunmetal-border space-y-1">
          <p className="font-semibold text-slate-100">Sliding-Window Rate Limit</p>
          <p className="text-gunmetal-muted leading-relaxed">
            Default 120 requests/minute per API key with{' '}
            <code className="text-slate-300">X-RateLimit-*</code> and{' '}
            <code className="text-slate-300">Retry-After</code> headers.
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-gunmetal-card border border-gunmetal-border space-y-1">
          <p className="font-semibold text-slate-100">Standard Error Envelope</p>
          <p className="text-gunmetal-muted leading-relaxed">
            Errors return{' '}
            <code className="text-slate-300">
              {`{"error":{"code":"...","message":"..."}}`}
            </code>{' '}
            with HTTP 400, 401, 403, 404, or 429.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {TAG_FILTERS.map((tag) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-gunmetal-border border-slate-500 text-slate-100 shadow-sm'
                    : 'bg-gunmetal-card border-gunmetal-border text-gunmetal-muted hover:text-slate-200'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-gunmetal-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter endpoints..."
            className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 py-1.5 rounded-md bg-gunmetal-card border border-gunmetal-border text-sm sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-slate-500"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filteredEndpoints.length === 0 ? (
          <div className="p-6 rounded-xl bg-gunmetal-card border border-gunmetal-border text-center text-xs text-gunmetal-muted">
            No API endpoints match your current filter.
          </div>
        ) : (
          filteredEndpoints.map((ep) => (
            <EndpointCard
              key={ep.id}
              endpoint={ep}
              apiKey={apiKey}
              authHeaderMode={authHeaderMode}
              baseUrl={baseUrl}
            />
          ))
        )}
      </div>
    </div>
  );
}