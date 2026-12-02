'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Globe, Coffee, BookOpen, HelpCircle, Terminal } from 'lucide-react';
import packageInfo from '../../../package.json';
import { DOCS_LINKS } from '@/utils/docsLinks';
import VersionPill from '../common/VersionPill';
import { UPDATES_CHANGED_EVENT } from './SystemBanners';

interface FooterProps {
  initialLatestVersion?: string | null;
}

export default function Footer({ initialLatestVersion = null }: FooterProps) {
  const [latestVersion, setLatestVersion] = useState<string | null>(initialLatestVersion);

  useEffect(() => {
    setLatestVersion(initialLatestVersion);
  }, [initialLatestVersion]);

  useEffect(() => {
    const syncLatestVersion = async () => {
      try {
        const res = await fetch('/api/updates', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setLatestVersion(data?.latestVersion ?? null);
        }
      } catch {
        // Silent offline fallback
      }
    };

    window.addEventListener(UPDATES_CHANGED_EVENT, syncLatestVersion);
    return () => {
      window.removeEventListener(UPDATES_CHANGED_EVENT, syncLatestVersion);
    };
  }, []);

  return (
    <footer className="mt-auto py-6 border-t border-gunmetal-border bg-gunmetal-nav transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between text-sm text-gunmetal-muted">
        
        <div className="mb-4 md:mb-0">
          <VersionPill
            prefix="FlightSentry"
            version={packageInfo.version}
            latestVersion={latestVersion}
            href="/settings/general"
            size="sm"
          />
        </div>

        <div className="flex flex-col items-center md:items-end gap-2.5">
          <div className="flex flex-wrap justify-center md:justify-end items-center gap-x-6 gap-y-2">
            <Link
              href="/guide"
              className="hover:text-sky-400 transition-colors flex items-center gap-1.5 font-medium"
            >
              <BookOpen className="w-4 h-4" />
              <span>Guide</span>
            </Link>
            <Link
              href="/help"
              className="hover:text-sky-400 transition-colors flex items-center gap-1.5 font-medium"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Help &amp; FAQ</span>
            </Link>
            <Link
              href="/api-docs"
              className="hover:text-sky-400 transition-colors flex items-center gap-1.5 font-medium"
            >
              <Terminal className="w-4 h-4" />
              <span>API Docs</span>
            </Link>
          </div>

          <div className="flex flex-wrap justify-center md:justify-end items-center gap-x-6 gap-y-2">
            <a 
              href={DOCS_LINKS.developerWebsite} 
              target="_blank" 
              rel="noopener noreferrer" 
              title="Developer's Website & Projects"
              className="hover:text-emerald-400 transition-colors flex items-center gap-1.5 font-medium"
            >
              <Globe className="w-4 h-4" />
              <span>Developer&apos;s Website</span>
            </a>
            <a 
              href={DOCS_LINKS.support} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="hover:text-amber-400 transition-colors flex items-center gap-1.5 font-medium"
            >
              <Coffee className="w-4 h-4" />
              <span>Support FlightSentry</span>
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
}