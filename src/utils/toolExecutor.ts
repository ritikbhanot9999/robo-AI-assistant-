import type {
  DocumentSection,
  MemoryItem,
  PendingFunctionCall,
  SlideData,
  SpreadsheetSheet,
  ToolId,
  WorkspaceFile,
  WorkspaceFormat,
} from '../types/robo';

export function sanitizeWorkspaceFilename(raw: string, ext: WorkspaceFormat): string {
  const cleaned = (raw || 'untitled')
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\.\.+/g, '.')
    .trim();
  const base = cleaned.replace(/\.(pptx|docx|xlsx|pdf|txt)$/i, '') || 'robo-file';
  return `${base}.${ext}`;
}

export function describePendingCall(call: {
  id: string;
  name: string;
  args: Record<string, unknown>;
}): PendingFunctionCall {
  const name = call.name as ToolId;
  const args = call.args || {};

  switch (name) {
    case 'create_presentation': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'presentation'), 'pptx');
      const slides = Array.isArray(args.slides) ? args.slides : [];
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Create a ${slides.length}-slide PowerPoint presentation titled "${String(args.title || filename)}".`,
      };
    }
    case 'create_document': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'document'), 'docx');
      const sections = Array.isArray(args.sections) ? args.sections : [];
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Write a Word document (${sections.length} sections) titled "${String(args.title || filename)}".`,
      };
    }
    case 'create_spreadsheet': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'workbook'), 'xlsx');
      const sheets = Array.isArray(args.sheets) ? args.sheets : [];
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Create an Excel workbook (${sheets.length} sheet${sheets.length === 1 ? '' : 's'}) titled "${String(args.title || filename)}".`,
      };
    }
    case 'create_pdf': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'report'), 'pdf');
      const sections = Array.isArray(args.sections) ? args.sections : [];
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Generate a PDF report (${sections.length} sections) titled "${String(args.title || filename)}".`,
      };
    }
    case 'open_scratchpad': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'notepad'), 'txt');
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Open "${String(args.title || filename)}" in Robo Scratchpad.`,
      };
    }
    case 'open_website': {
      const url = String(args.url || '');
      const label = String(args.label || url);
      return {
        id: call.id,
        name,
        args,
        targetLabel: url,
        description: `Prepare external link to ${label}.`,
      };
    }
    case 'read_workspace_file': {
      const filename = String(args.filename || '');
      return {
        id: call.id,
        name,
        args,
        targetLabel: `Documents/Robo/${filename}`,
        description: `Read contents of "${filename}" from your workspace.`,
      };
    }
    default:
      return {
        id: call.id,
        name,
        args,
        targetLabel: name,
        description: `Run tool ${name}.`,
      };
  }
}

export interface ToolExecutionContext {
  memories: MemoryItem[];
  files: WorkspaceFile[];
  onAddMemory: (item: MemoryItem) => void;
  onUpsertFile: (file: WorkspaceFile) => void;
  onOpenFileInWorkspace: (fileId: string) => void;
}

export interface ToolExecutionResult {
  responsePayload: Record<string, unknown>;
  summary: string;
  fileId?: string;
  filename?: string;
  url?: string;
}

export function executeRoboTool(
  call: { id: string; name: string; args: Record<string, unknown> },
  ctx: ToolExecutionContext
): ToolExecutionResult {
  const args = call.args || {};
  const now = new Date().toISOString();

  switch (call.name as ToolId) {
    case 'remember_fact': {
      const content = String(args.fact || '').trim();
      const rawCat = String(args.category || 'preference');
      const category = (['preference', 'context', 'project', 'general'].includes(rawCat)
        ? rawCat
        : 'general') as MemoryItem['category'];

      if (!content) {
        return {
          responsePayload: { ok: false, error: 'Fact cannot be empty.' },
          summary: 'Skipped empty memory entry',
        };
      }

      const duplicate = ctx.memories.find(
        (m) => m.content.toLowerCase() === content.toLowerCase()
      );
      if (!duplicate) {
        ctx.onAddMemory({
          id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          content,
          category,
          createdAt: now,
        });
      }
      return {
        responsePayload: { ok: true, saved: content, category },
        summary: `Remembered: "${content}"`,
      };
    }

    case 'recall_memory': {
      const query = String(args.query || '').toLowerCase().trim();
      const matches = ctx.memories.filter(
        (m) =>
          !query ||
          m.content.toLowerCase().includes(query) ||
          m.category.toLowerCase().includes(query)
      );
      return {
        responsePayload: {
          ok: true,
          count: matches.length,
          memories: matches.map((m) => ({ category: m.category, content: m.content })),
        },
        summary: `Searched memory (${matches.length} match${matches.length === 1 ? '' : 'es'})`,
      };
    }

    case 'list_workspace_files': {
      const formatFilter = String(args.format || 'all').toLowerCase();
      const filtered = ctx.files.filter(
        (f) => formatFilter === 'all' || !formatFilter || f.format === formatFilter
      );
      return {
        responsePayload: {
          ok: true,
          directory: 'Documents/Robo',
          files: filtered.map((f) => ({
            filename: f.filename,
            format: f.format,
            title: f.title,
            updatedAt: f.updatedAt,
          })),
        },
        summary: `Listed ${filtered.length} workspace file${filtered.length === 1 ? '' : 's'}`,
      };
    }

    case 'read_workspace_file': {
      const target = String(args.filename || '').toLowerCase().trim();
      const found = ctx.files.find((f) => f.filename.toLowerCase() === target);
      if (!found) {
        return {
          responsePayload: { ok: false, error: `File "${args.filename}" not found in Documents/Robo.` },
          summary: `File not found: ${args.filename}`,
        };
      }
      return {
        responsePayload: {
          ok: true,
          filename: found.filename,
          title: found.title,
          format: found.format,
          content: found.content,
        },
        summary: `Read ${found.filename}`,
        fileId: found.id,
        filename: found.filename,
      };
    }

    case 'create_presentation': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'presentation'), 'pptx');
      const title = String(args.title || filename);
      const summary = String(args.summary || 'PowerPoint presentation');
      const rawSlides = Array.isArray(args.slides) ? args.slides : [];
      const slides: SlideData[] = rawSlides.map((s: any, idx: number) => ({
        title: String(s?.title || `Slide ${idx + 1}`),
        subtitle: s?.subtitle ? String(s.subtitle) : undefined,
        layout: s?.layout === 'title' || idx === 0 ? 'title' : 'content',
        bullets: Array.isArray(s?.bullets) ? s.bullets.map((b: unknown) => String(b)) : [],
        speakerNotes: s?.speakerNotes ? String(s.speakerNotes) : undefined,
      }));
      const jsonSize = new Blob([JSON.stringify(slides)]).size + 14200;
      const existing = ctx.files.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      const file: WorkspaceFile = {
        id: existing?.id || `file_${Date.now()}`,
        filename,
        format: 'pptx',
        title,
        summary,
        sizeBytes: jsonSize,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        content: { slides },
      };
      ctx.onUpsertFile(file);
      return {
        responsePayload: {
          ok: true,
          path: `Documents/Robo/${filename}`,
          slideCount: slides.length,
        },
        summary: `Created ${filename} (${slides.length} slides)`,
        fileId: file.id,
        filename: file.filename,
      };
    }

    case 'create_document': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'document'), 'docx');
      const title = String(args.title || filename);
      const summary = String(args.summary || 'Word document');
      const rawSections = Array.isArray(args.sections) ? args.sections : [];
      const sections: DocumentSection[] = rawSections.map((sec: any) => ({
        heading: String(sec?.heading || 'Section'),
        paragraphs: Array.isArray(sec?.paragraphs) ? sec.paragraphs.map((p: unknown) => String(p)) : [],
        bullets: Array.isArray(sec?.bullets) ? sec.bullets.map((b: unknown) => String(b)) : undefined,
      }));
      const jsonSize = new Blob([JSON.stringify(sections)]).size + 6800;
      const existing = ctx.files.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      const file: WorkspaceFile = {
        id: existing?.id || `file_${Date.now()}`,
        filename,
        format: 'docx',
        title,
        summary,
        sizeBytes: jsonSize,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        content: { sections },
      };
      ctx.onUpsertFile(file);
      return {
        responsePayload: {
          ok: true,
          path: `Documents/Robo/${filename}`,
          sectionCount: sections.length,
        },
        summary: `Created ${filename} (${sections.length} sections)`,
        fileId: file.id,
        filename: file.filename,
      };
    }

    case 'create_spreadsheet': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'workbook'), 'xlsx');
      const title = String(args.title || filename);
      const summary = String(args.summary || 'Excel workbook');
      const rawSheets = Array.isArray(args.sheets) ? args.sheets : [];
      const sheets: SpreadsheetSheet[] = rawSheets.map((sh: any, idx: number) => ({
        name: String(sh?.name || `Sheet ${idx + 1}`),
        columns: Array.isArray(sh?.columns) ? sh.columns.map((c: unknown) => String(c)) : [],
        rows: Array.isArray(sh?.rows)
          ? sh.rows.map((r: unknown[]) =>
              Array.isArray(r) ? r.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? ''))) : []
            )
          : [],
      }));
      const jsonSize = new Blob([JSON.stringify(sheets)]).size + 5400;
      const existing = ctx.files.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      const file: WorkspaceFile = {
        id: existing?.id || `file_${Date.now()}`,
        filename,
        format: 'xlsx',
        title,
        summary,
        sizeBytes: jsonSize,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        content: { sheets },
      };
      ctx.onUpsertFile(file);
      return {
        responsePayload: {
          ok: true,
          path: `Documents/Robo/${filename}`,
          sheetCount: sheets.length,
        },
        summary: `Created ${filename} (${sheets.length} sheet${sheets.length === 1 ? '' : 's'})`,
        fileId: file.id,
        filename: file.filename,
      };
    }

    case 'create_pdf': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'report'), 'pdf');
      const title = String(args.title || filename);
      const summary = String(args.summary || 'PDF document');
      const rawSections = Array.isArray(args.sections) ? args.sections : [];
      const sections: DocumentSection[] = rawSections.map((sec: any) => ({
        heading: String(sec?.heading || 'Section'),
        paragraphs: Array.isArray(sec?.paragraphs) ? sec.paragraphs.map((p: unknown) => String(p)) : [],
        bullets: Array.isArray(sec?.bullets) ? sec.bullets.map((b: unknown) => String(b)) : undefined,
      }));
      const jsonSize = new Blob([JSON.stringify(sections)]).size + 4200;
      const existing = ctx.files.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      const file: WorkspaceFile = {
        id: existing?.id || `file_${Date.now()}`,
        filename,
        format: 'pdf',
        title,
        summary,
        sizeBytes: jsonSize,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        content: { sections },
      };
      ctx.onUpsertFile(file);
      return {
        responsePayload: {
          ok: true,
          path: `Documents/Robo/${filename}`,
          sectionCount: sections.length,
        },
        summary: `Created ${filename}`,
        fileId: file.id,
        filename: file.filename,
      };
    }

    case 'open_scratchpad': {
      const filename = sanitizeWorkspaceFilename(String(args.filename || args.title || 'notepad'), 'txt');
      const title = String(args.title || 'Scratchpad Note');
      const text = String(args.content || '');
      const existing = ctx.files.find((f) => f.filename.toLowerCase() === filename.toLowerCase());
      const file: WorkspaceFile = {
        id: existing?.id || `file_${Date.now()}`,
        filename,
        format: 'txt',
        title,
        summary: 'Plain-text scratchpad note',
        sizeBytes: Math.max(128, new Blob([text]).size),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        content: { text },
      };
      ctx.onUpsertFile(file);
      ctx.onOpenFileInWorkspace(file.id);
      return {
        responsePayload: {
          ok: true,
          opened: true,
          path: `Documents/Robo/${filename}`,
        },
        summary: `Opened Scratchpad: ${filename}`,
        fileId: file.id,
        filename: file.filename,
      };
    }

    case 'open_website': {
      const rawUrl = String(args.url || '').trim();
      const label = String(args.label || rawUrl);
      let validUrl = '';
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          validUrl = parsed.toString();
        }
      } catch {
        validUrl = '';
      }
      if (!validUrl) {
        return {
          responsePayload: { ok: false, error: 'Only valid http/https URLs are permitted.' },
          summary: `Blocked invalid URL: ${rawUrl}`,
        };
      }
      return {
        responsePayload: { ok: true, url: validUrl, label },
        summary: `Prepared link: ${label}`,
        url: validUrl,
      };
    }

    default:
      return {
        responsePayload: { ok: false, error: `Unknown tool: ${call.name}` },
        summary: `Unknown tool: ${call.name}`,
      };
  }
}

export async function downloadWorkspaceFile(file: WorkspaceFile): Promise<void> {
  const res = await fetch('/api/files/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(file),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Failed to download file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
