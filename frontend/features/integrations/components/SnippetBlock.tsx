'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/**
 * A code block with a copy button. Used for both the custom-site script tag
 * and the REST API curl example. `overflow-x-auto` keeps a long line from
 * pushing the page wide on a 390px phone — the snippet scrolls inside its
 * own box instead.
 */
export function SnippetBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-background">
      {/* The copy button lives in this header row rather than floating over
          the code, so a long first line (the curl example) never renders
          underneath it. */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.22em] text-muted">
          {label ?? 'Snippet'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy snippet"
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-muted transition-colors hover:text-foreground"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="min-w-0 overflow-x-auto px-4 py-4 font-mono text-xs leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}
