import { TOOL_REGISTRY, type PermissionPolicy, type ToolId } from '../types/robo';

interface ToolRegistryViewProps {
  permissions: Record<ToolId, PermissionPolicy>;
  onUpdatePolicy: (toolId: ToolId, policy: PermissionPolicy) => void;
  onResetDefaults: () => void;
}

export function ToolRegistryView({
  permissions,
  onUpdatePolicy,
  onResetDefaults,
}: ToolRegistryViewProps) {
  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-10 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              Tool Registry
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Every action Robo takes is routed through this registry and bounded to Documents/Robo.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Default Policies
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                <th className="px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Tool
                </th>
                <th className="px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Category
                </th>
                <th className="px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Description
                </th>
                <th className="px-5 py-3 text-xs font-semibold text-slate-600 dark:text-slate-400 text-right">
                  Permission Policy
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {TOOL_REGISTRY.map((tool) => {
                const policy = permissions[tool.id] || tool.defaultPolicy;
                return (
                  <tr key={tool.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5 align-top">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {tool.label}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {tool.id}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 align-top text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {tool.category} · {tool.riskLevel}
                    </td>
                    <td className="px-5 py-3.5 align-top text-sm text-slate-600 dark:text-slate-300 max-w-md">
                      {tool.description}
                    </td>
                    <td className="px-5 py-3.5 align-top text-right">
                      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                        {(
                          [
                            ['ask', 'Ask'],
                            ['allow', 'Allow'],
                            ['deny', 'Block'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => onUpdatePolicy(tool.id, val)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              policy === val
                                ? val === 'deny'
                                  ? 'bg-red-600 text-white'
                                  : val === 'allow'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
