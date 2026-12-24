'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronRight, CheckCircle2, Loader2, XCircle, Terminal } from 'lucide-react';
import type { ToolTraceItem } from '@/lib/types';

export function ToolTracePanel({ traces }: { traces: ToolTraceItem[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!traces || traces.length === 0) return null;

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-stone-200 bg-stone-50/90 text-xs">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left font-medium text-stone-700 hover:bg-stone-100"
      >
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-orange-600" />
          <span>
            MCP Tool Trace ({traces.length} call{traces.length > 1 ? 's' : ''})
          </span>
          <div className="hidden items-center gap-1 sm:flex">
            {traces.map((t) => (
              <span
                key={t.id}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                  t.status === 'success'
                    ? 'bg-emerald-100 text-emerald-800'
                    : t.status === 'error'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {t.toolName}
              </span>
            ))}
          </div>
        </div>
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {expanded && (
        <div className="divide-y divide-stone-200 border-t border-stone-200 bg-white">
          {traces.map((t) => (
            <div key={t.id} className="space-y-1 p-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono font-semibold text-stone-800">
                  {t.status === 'success' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  ) : t.status === 'error' ? (
                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                  ) : (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
                  )}
                  {t.toolName}
                </div>
                {typeof t.durationMs === 'number' && (
                  <span className="text-[10px] text-stone-500">{t.durationMs}ms</span>
                )}
              </div>
              <pre className="overflow-x-auto rounded bg-stone-50 p-1.5 text-[10px] text-stone-600">
                input: {JSON.stringify(t.inputSummary)}
              </pre>
              {t.outputSummary && (
                <pre className="overflow-x-auto rounded bg-emerald-50/60 p-1.5 text-[10px] text-emerald-900">
                  output: {JSON.stringify(t.outputSummary)}
                </pre>
              )}
              {t.errorMessage && (
                <div className="rounded bg-red-50 p-1.5 text-[10px] text-red-700">{t.errorMessage}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
