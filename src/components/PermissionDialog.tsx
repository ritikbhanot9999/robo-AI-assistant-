import { ShieldAlert, FileOutput, Globe, FileText } from 'lucide-react';
import type { PendingFunctionCall } from '../types/robo';

interface PermissionDialogProps {
  pendingCall: PendingFunctionCall | null;
  queueLength: number;
  onDecision: (decision: 'allow_once' | 'always_allow' | 'deny') => void;
}

export function PermissionDialog({
  pendingCall,
  queueLength,
  onDecision,
}: PermissionDialogProps) {
  if (!pendingCall) return null;

  const isWeb = pendingCall.name === 'open_website';
  const isNote = pendingCall.name === 'open_scratchpad';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-dialog-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
              {isWeb ? (
                <Globe className="w-5 h-5" />
              ) : isNote ? (
                <FileText className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="permission-dialog-title"
                  className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
                >
                  Permission Required
                </h2>
                {queueLength > 1 && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    1 of {queueLength} pending
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {pendingCall.description}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Tool</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">
                {pendingCall.name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span className="shrink-0">Target</span>
              <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                {pendingCall.targetLabel}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Refusing keeps your workspace files unchanged. You can adjust default rules anytime in{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">Settings · Permissions</span>.
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onDecision('deny')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Deny
            </button>
            <button
              type="button"
              onClick={() => onDecision('always_allow')}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Always Allow
            </button>
            <button
              type="button"
              onClick={() => onDecision('allow_once')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileOutput className="w-4 h-4" />
              <span>Allow Once</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
