import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
  Presentation,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type { WorkspaceFile, WorkspaceFormat } from '../types/robo';
import { formatBytes } from '../utils/storage';
import { downloadWorkspaceFile } from '../utils/toolExecutor';

interface WorkspaceViewProps {
  files: WorkspaceFile[];
  selectedFileId: string | null;
  onSelectFile: (id: string | null) => void;
  onUpsertFile: (file: WorkspaceFile) => void;
  onDeleteFile: (id: string) => void;
  onAskRoboToCreate: (prompt: string) => void;
}

type FormatFilter = 'all' | 'pptx' | 'docx' | 'xlsx' | 'pdf' | 'txt';

function FormatIcon({ format }: { format: WorkspaceFormat }) {
  switch (format) {
    case 'pptx':
      return <Presentation className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'xlsx':
      return <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    default:
      return <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />;
  }
}

export function WorkspaceView({
  files,
  selectedFileId,
  onSelectFile,
  onUpsertFile,
  onDeleteFile,
  onAskRoboToCreate,
}: WorkspaceViewProps) {
  const [filter, setFilter] = useState<FormatFilter>('all');
  const [search, setSearch] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [draftText, setDraftText] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return files.filter((f) => {
      if (filter !== 'all' && f.format !== filter) return false;
      if (!q) return true;
      return (
        f.filename.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
      );
    });
  }, [files, filter, search]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) || filteredFiles[0] || null,
    [files, filteredFiles, selectedFileId]
  );

  useEffect(() => {
    setSlideIdx(0);
    setSheetIdx(0);
    setStatusMessage(null);
    if (activeFile?.format === 'txt') {
      setDraftText(activeFile.content.text ?? '');
    }
  }, [activeFile?.id]);

  const handleDownload = async (file: WorkspaceFile) => {
    setDownloading(true);
    setStatusMessage(null);
    try {
      await downloadWorkspaceFile(file);
      setStatusMessage(`Exported ${file.filename}`);
    } catch (err: any) {
      setStatusMessage(err?.message || 'Export failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveNote = () => {
    if (!activeFile || activeFile.format !== 'txt') return;
    const now = new Date().toISOString();
    onUpsertFile({
      ...activeFile,
      sizeBytes: Math.max(64, new Blob([draftText]).size),
      updatedAt: now,
      content: { text: draftText },
    });
    setStatusMessage('Saved note changes.');
  };

  const handleCreateBlankNote = () => {
    const now = new Date().toISOString();
    const num = files.filter((f) => f.format === 'txt').length + 1;
    const newNote: WorkspaceFile = {
      id: `file_${Date.now()}`,
      filename: `note-${num}.txt`,
      format: 'txt',
      title: `Scratchpad Note ${num}`,
      summary: 'Plain-text scratchpad note',
      sizeBytes: 64,
      createdAt: now,
      updatedAt: now,
      content: { text: '' },
    };
    onUpsertFile(newNote);
    onSelectFile(newNote.id);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950">
      {/* Left File Explorer */}
      <div className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0 max-h-72 lg:max-h-none">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Documents / Robo
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {files.length} file{files.length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateBlankNote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Note</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter files..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['pptx', 'Slides'],
                ['docx', 'Docs'],
                ['xlsx', 'Sheets'],
                ['pdf', 'PDF'],
                ['txt', 'Notes'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredFiles.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No workspace files yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Ask Robo in Chat to build a presentation, Word report, Excel workbook, or PDF.
              </p>
            </div>
          ) : (
            filteredFiles.map((file) => {
              const isSelected = activeFile?.id === file.id;
              return (
                <div
                  key={file.id}
                  onClick={() => onSelectFile(file.id)}
                  className={`group flex items-center justify-between gap-2 px-4 py-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <FormatIcon format={file.format} />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {file.filename}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        {file.format.toUpperCase()} · {formatBytes(file.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${file.filename}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFile(file.id);
                    }}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Preview / Editor Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        {!activeFile ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
                <FolderOpen className="w-6 h-6" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Your safe file workspace is ready
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Files Robo creates with your permission appear here for instant inspection and export to
                native <span className="font-mono">.pptx</span>, <span className="font-mono">.docx</span>,{' '}
                <span className="font-mono">.xlsx</span>, or <span className="font-mono">.pdf</span>.
              </p>
              <button
                type="button"
                onClick={() =>
                  onAskRoboToCreate('Create a presentation about artificial intelligence')
                }
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Presentation className="w-4 h-4" />
                <span>Try Sample AI Presentation</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FormatIcon format={activeFile.format} />
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeFile.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                  Documents/Robo/{activeFile.filename} · {formatBytes(activeFile.sizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {statusMessage && (
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    {statusMessage}
                  </span>
                )}
                {activeFile.format === 'txt' && (
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Note</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => handleDownload(activeFile)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {downloading
                      ? 'Exporting...'
                      : `Download .${activeFile.format}`}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {activeFile.format === 'pptx' && (
                <PresentationPreview
                  file={activeFile}
                  slideIdx={slideIdx}
                  onSelectSlide={setSlideIdx}
                />
              )}

              {(activeFile.format === 'docx' || activeFile.format === 'pdf') && (
                <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 md:p-10 space-y-6">
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {activeFile.format.toUpperCase()} DOCUMENT
                    </div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 mt-1">
                      {activeFile.title}
                    </h1>
                    {activeFile.summary && (
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                        {activeFile.summary}
                      </p>
                    )}
                  </div>
                  {(activeFile.content.sections ?? []).map((sec, idx) => (
                    <section key={idx} className="space-y-3">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        {sec.heading}
                      </h2>
                      {sec.paragraphs.map((p, pIdx) => (
                        <p key={pIdx} className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                          {p}
                        </p>
                      ))}
                      {sec.bullets && sec.bullets.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1.5 text-[15px] text-slate-700 dark:text-slate-300">
                          {sec.bullets.map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              )}

              {activeFile.format === 'xlsx' && (
                <SpreadsheetPreview
                  file={activeFile}
                  sheetIdx={sheetIdx}
                  onSelectSheet={setSheetIdx}
                />
              )}

              {activeFile.format === 'txt' && (
                <div className="max-w-3xl mx-auto h-full flex flex-col">
                  <textarea
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Start typing in Robo Scratchpad..."
                    className="w-full min-h-[420px] flex-1 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PresentationPreview({
  file,
  slideIdx,
  onSelectSlide,
}: {
  file: WorkspaceFile;
  slideIdx: number;
  onSelectSlide: (idx: number) => void;
}) {
  const slides = file.content.slides ?? [];
  const current = slides[slideIdx] || slides[0];
  if (!current) {
    return <p className="text-sm text-slate-500">No slides found in this presentation.</p>;
  }

  const isTitleSlide = slideIdx === 0 || current.layout === 'title';

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* 16:9 Slide Canvas */}
      <div
        className={`aspect-video w-full rounded-xl border overflow-hidden flex flex-col justify-between p-8 md:p-12 transition-colors ${
          isTitleSlide
            ? 'bg-slate-900 border-slate-800 text-slate-50'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
        }`}
      >
        <div className="space-y-4">
          <div className="w-12 h-1 bg-blue-600 rounded-full" />
          <h3
            className={`font-display font-bold tracking-tight ${
              isTitleSlide ? 'text-2xl md:text-4xl mt-6' : 'text-xl md:text-2xl'
            }`}
          >
            {current.title}
          </h3>
          {current.subtitle && (
            <p
              className={`text-sm md:text-base ${
                isTitleSlide ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {current.subtitle}
            </p>
          )}
        </div>

        {current.bullets.length > 0 && (
          <ul
            className={`space-y-2.5 my-auto pt-4 ${
              isTitleSlide ? 'text-slate-300 text-sm md:text-base' : 'text-slate-700 dark:text-slate-300 text-sm md:text-base'
            }`}
          >
            {current.bullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center justify-between pt-4 text-xs opacity-60 font-mono tabular-nums">
          <span>{file.title}</span>
          <span>
            {slideIdx + 1} / {slides.length}
          </span>
        </div>
      </div>

      {/* Controls & Thumbnails */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto py-1">
          {slides.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectSlide(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                idx === slideIdx
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {idx + 1}. {s.title.slice(0, 22)}
              {s.title.length > 22 ? '...' : ''}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={slideIdx <= 0}
            onClick={() => onSelectSlide(Math.max(0, slideIdx - 1))}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={slideIdx >= slides.length - 1}
            onClick={() => onSelectSlide(Math.min(slides.length - 1, slideIdx + 1))}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Next slide"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {current.speakerNotes && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Speaker Notes
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {current.speakerNotes}
          </p>
        </div>
      )}
    </div>
  );
}

function SpreadsheetPreview({
  file,
  sheetIdx,
  onSelectSheet,
}: {
  file: WorkspaceFile;
  sheetIdx: number;
  onSelectSheet: (idx: number) => void;
}) {
  const sheets = file.content.sheets ?? [];
  const activeSheet = sheets[sheetIdx] || sheets[0];
  if (!activeSheet) {
    return <p className="text-sm text-slate-500">No worksheets found.</p>;
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {sheets.length > 1 && (
        <div className="flex items-center gap-1 p-1 bg-slate-200/60 dark:bg-slate-800/80 rounded-lg w-fit">
          {sheets.map((sh, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectSheet(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                idx === sheetIdx
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {sh.name}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              {activeSheet.columns.map((col, idx) => (
                <th
                  key={idx}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {activeSheet.rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                {row.map((cell, cIdx) => {
                  const isNumeric =
                    typeof cell === 'number' ||
                    (typeof cell === 'string' && /^[$€£]?-?[\d,.]+%?$/.test(cell.trim()));
                  return (
                    <td
                      key={cIdx}
                      className={`px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 ${
                        isNumeric ? 'font-mono tabular-nums text-right' : ''
                      }`}
                    >
                      {cell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
