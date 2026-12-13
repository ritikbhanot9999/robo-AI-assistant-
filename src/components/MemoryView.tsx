import { useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, Brain, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import type { MemoryItem } from '../types/robo';

interface MemoryViewProps {
  memories: MemoryItem[];
  onAddMemory: (item: MemoryItem) => void;
  onDeleteMemory: (id: string) => void;
  onClearAll: () => void;
  onAskFollowUp: (prompt: string) => void;
}

type CategoryFilter = 'all' | MemoryItem['category'];

export function MemoryView({
  memories,
  onAddMemory,
  onDeleteMemory,
  onClearAll,
  onAskFollowUp,
}: MemoryViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('knowledge');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (filter !== 'all' && m.category !== filter) return false;
      if (!q) return true;
      return (
        m.content.toLowerCase().includes(q) ||
        (m.title || '').toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [memories, filter, search]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    onAddMemory({
      id: `mem_${Date.now()}`,
      title: title.trim() || undefined,
      content: trimmed,
      category,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setContent('');
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 md:p-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50">
              World &amp; Personal Memory
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Everything saved here—personal preferences or world answers—helps your voice assistants answer accurately.
            </p>
          </div>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Clear All Memory
            </button>
          )}
        </div>

        {/* Add Memory Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Topic title (optional)"
              className="sm:col-span-2 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="knowledge">World Knowledge</option>
              <option value="preference">Preference</option>
              <option value="project">Project</option>
              <option value="context">Context</option>
              <option value="general">General</option>
            </select>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Add a fact, answer, or personal preference to remember..."
              className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Save Memory</span>
            </button>
          </div>
        </form>

        {/* Filter & Search */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-xl overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['knowledge', 'World Knowledge'],
                ['preference', 'Preferences'],
                ['project', 'Projects'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search memory..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Cards */}
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Brain className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {memories.length === 0 ? 'No saved memories yet' : 'No matching memories'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap &ldquo;Save to Memory&rdquo; on any answer in Home or add your own fact above.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    {item.title && (
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                    )}
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {item.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete memory"
                    onClick={() => onDeleteMemory(item.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {item.sources && item.sources.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1">
                    {item.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <span>{src.title}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    {item.category === 'knowledge' ? 'World Knowledge' : item.category} ·{' '}
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onAskFollowUp(
                        `Tell me more or update me on: ${item.title || item.content.slice(0, 80)}`
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <span>Ask follow-up</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
