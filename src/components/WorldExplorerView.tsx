import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  ExternalLink,
  Globe,
  Search,
  Square,
  Volume2,
} from 'lucide-react';
import type { GroundingSource, VoiceAssistant, WorldKnowledgeCard } from '../types/robo';
import { playFastStreamingVoice, type StreamingPlaybackController } from '../utils/audioPlayer';

interface WorldExplorerViewProps {
  activeAssistant: VoiceAssistant;
  onSaveToMemory: (
    title: string,
    content: string,
    sources?: GroundingSource[],
    assistantId?: string
  ) => void;
  onAskAssistant: (prompt: string) => void;
}

const QUICK_TOPICS = [
  'Tokyo weather',
  'Japan',
  'Artificial intelligence',
  'USD currency exchange rate',
  'Solar eclipse',
  'Paris weather',
];

export function WorldExplorerView({
  activeAssistant,
  onSaveToMemory,
  onAskAssistant,
}: WorldExplorerViewProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [cards, setCards] = useState<WorldKnowledgeCard[]>([]);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const playbackRef = useRef<StreamingPlaybackController | null>(null);

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setSearchedQuery(trimmed);

    try {
      const res = await fetch(`/api/world?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'World search failed.');
      }
      setCards(data.cards || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch worldwide data.');
      setCards([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const handleSpeak = async (card: WorldKnowledgeCard) => {
    if (speakingId === card.id) {
      playbackRef.current?.stop();
      playbackRef.current = null;
      setSpeakingId(null);
      return;
    }

    playbackRef.current?.stop();
    setSpeakingId(card.id);
    playbackRef.current = await playFastStreamingVoice({
      text: `${card.title}. ${card.summary}`,
      voiceName: activeAssistant.voiceName,
      style: activeAssistant.speechStyle,
      onEnd: () => {
        setSpeakingId(null);
        playbackRef.current = null;
      },
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 md:p-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-50">
            Explore Worldwide Knowledge
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Instant facts powered by free global APIs: Wikipedia, Open-Meteo Weather, REST Countries, and ExchangeRate Open Access.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any topic, city weather, country, or currency..."
              className="w-full pl-10 pr-4 py-3 text-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-5 py-3 text-sm font-medium rounded-2xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Searching...' : 'Search World'}
          </button>
        </form>

        {/* Quick Topic Buttons */}
        <div className="flex flex-wrap gap-2">
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setQuery(topic);
                void runSearch(topic);
              }}
              className="px-3.5 py-1.5 text-xs font-medium rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-blue-600 hover:text-blue-600 transition-colors cursor-pointer"
            >
              {topic}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 animate-pulse"
              >
                <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-full" />
                <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-4/5" />
              </div>
            ))}
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Globe className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {searchedQuery
                ? `No free API cards matched "${searchedQuery}"`
                : 'Search anything in the world'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Try a country (&ldquo;Brazil&rdquo;), city weather (&ldquo;London weather&rdquo;), currency (&ldquo;EUR exchange rate&rdquo;), or any Wikipedia subject.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cards.map((card) => {
              const isSpeaking = speakingId === card.id;
              const isSaved = Boolean(savedIds[card.id]);
              return (
                <article
                  key={card.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                        {card.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {card.subtitle} · {card.sourceName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSpeak(card)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSpeaking
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3 h-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-5 space-y-4">
                    <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                      {card.summary}
                    </p>

                    {card.metrics.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                        {card.metrics.map((m, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3"
                          >
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {m.label}
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                              {m.value}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-4">
                      <a
                        href={card.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <span>Open Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          onAskAssistant(`Tell me more about ${card.title}`)
                        }
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <span>Ask {activeAssistant.name}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onSaveToMemory(
                          card.title,
                          card.summary,
                          [{ title: card.sourceName, uri: card.sourceUrl }],
                          activeAssistant.id
                        );
                        setSavedIds((prev) => ({ ...prev, [card.id]: true }));
                      }}
                      className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                        isSaved
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      <span>{isSaved ? 'Saved to Memory' : 'Save to Memory'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
