import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import type {
  GroundingSource,
  MemoryItem,
  ModelId,
  ThinkingLevelOption,
  VoiceAssistant,
  WorkspaceFile,
} from '../src/types/robo.ts';
import {
  lookupCountryInfo,
  lookupCurrencyRates,
  lookupWorldWeather,
  searchWikipedia,
} from './worldKnowledge.ts';

let cachedAi: GoogleGenAI | null = null;
let cachedV1BetaAi: GoogleGenAI | null = null;

export function getAiClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export function getV1BetaClient(): GoogleGenAI {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
  }
  if (!cachedV1BetaAi) {
    cachedV1BetaAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedV1BetaAi;
}

export const SERVER_KNOWLEDGE_TOOL_NAMES = new Set([
  'lookup_world_knowledge',
  'get_world_weather',
  'get_country_info',
  'get_currency_rates',
]);

export const ROBO_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'lookup_world_knowledge',
    description:
      'Queries the free Wikipedia Worldwide Encyclopedia API for verified facts, biographies, history, science, places, and events.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Topic or question to look up' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_world_weather',
    description:
      'Queries the free Open-Meteo Worldwide Weather API for real-time temperature, conditions, humidity, and wind for any city in the world.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: { type: Type.STRING, description: 'City name, e.g. Tokyo, London, New York' },
      },
      required: ['city'],
    },
  },
  {
    name: 'get_country_info',
    description:
      'Queries the free REST Countries Worldwide API for capital, population, region, languages, and currency.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        country: { type: Type.STRING, description: 'Country name, e.g. Japan, Brazil, France' },
      },
      required: ['country'],
    },
  },
  {
    name: 'get_currency_rates',
    description:
      'Queries the free ExchangeRate Open Access API for live global currency conversion rates.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        baseCurrency: { type: Type.STRING, description: '3-letter currency code such as USD, EUR, INR, GBP' },
      },
      required: ['baseCurrency'],
    },
  },
  {
    name: 'create_presentation',
    description:
      'Creates a structured 16:9 PowerPoint presentation (.pptx) saved in Documents/Robo. Use whenever the user asks to create slides, a deck, or a presentation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Presentation title' },
        filename: { type: Type.STRING, description: 'Safe filename ending in .pptx, e.g. ai-overview.pptx' },
        summary: { type: Type.STRING, description: 'One-sentence summary of the deck' },
        slides: {
          type: Type.ARRAY,
          description: 'Array of 4 to 8 well-structured slides',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Slide heading' },
              subtitle: { type: Type.STRING, description: 'Optional concise subtitle' },
              layout: { type: Type.STRING, description: 'title or content' },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 concise bullet points for the slide',
              },
              speakerNotes: { type: Type.STRING, description: 'Brief presenter notes' },
            },
            required: ['title', 'bullets'],
          },
        },
      },
      required: ['title', 'filename', 'summary', 'slides'],
    },
  },
  {
    name: 'create_document',
    description:
      'Creates a structured Word document (.docx) saved in Documents/Robo. Use when the user asks for a Word doc, memo, report, or essay saved as .docx.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Document title' },
        filename: { type: Type.STRING, description: 'Safe filename ending in .docx' },
        summary: { type: Type.STRING, description: 'Brief description of the document' },
        sections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['heading', 'paragraphs'],
          },
        },
      },
      required: ['title', 'filename', 'summary', 'sections'],
    },
  },
  {
    name: 'create_spreadsheet',
    description:
      'Creates an Excel workbook (.xlsx) saved in Documents/Robo. Use when the user asks for a spreadsheet, table, budget, tracker, or Excel file.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Workbook title' },
        filename: { type: Type.STRING, description: 'Safe filename ending in .xlsx' },
        summary: { type: Type.STRING, description: 'One-sentence summary of the workbook' },
        sheets: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'Worksheet tab name' },
              columns: { type: Type.ARRAY, items: { type: Type.STRING } },
              rows: {
                type: Type.ARRAY,
                items: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                description: 'Data rows matching the column count',
              },
            },
            required: ['name', 'columns', 'rows'],
          },
        },
      },
      required: ['title', 'filename', 'summary', 'sheets'],
    },
  },
  {
    name: 'create_pdf',
    description:
      'Creates a formatted PDF report (.pdf) saved in Documents/Robo. Use when the user explicitly requests a PDF.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'PDF document title' },
        filename: { type: Type.STRING, description: 'Safe filename ending in .pdf' },
        summary: { type: Type.STRING, description: 'One-sentence summary of the PDF' },
        sections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['heading', 'paragraphs'],
          },
        },
      },
      required: ['title', 'filename', 'summary', 'sections'],
    },
  },
  {
    name: 'remember_fact',
    description:
      'Saves a user preference, world knowledge takeaway, or fact to persistent memory. Call whenever the user says "remember that...", states a preference, or asks you to save knowledge.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING, description: 'Clear statement of the fact, knowledge, or preference to remember' },
        category: {
          type: Type.STRING,
          description: 'One of: preference, knowledge, context, project, general',
        },
      },
      required: ['fact', 'category'],
    },
  },
  {
    name: 'recall_memory',
    description: 'Searches persistent memory for relevant user preferences and saved world knowledge.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Keyword or topic to look up in memory' },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_workspace_files',
    description: 'Lists files currently saved inside Documents/Robo.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        format: { type: Type.STRING, description: 'Optional filter: pptx, docx, xlsx, pdf, txt, or all' },
      },
    },
  },
  {
    name: 'read_workspace_file',
    description: 'Reads the full structured contents of a file in Documents/Robo.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filename: { type: Type.STRING, description: 'Exact filename in Documents/Robo' },
      },
      required: ['filename'],
    },
  },
  {
    name: 'open_scratchpad',
    description:
      'Opens a plain-text Scratchpad / Notepad file inside Documents/Robo. Use when the user asks to open notepad, scratchpad, or write a quick plain-text note.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Note title' },
        filename: { type: Type.STRING, description: 'Safe filename ending in .txt' },
        content: { type: Type.STRING, description: 'Initial plain-text content for the note' },
      },
      required: ['title', 'filename', 'content'],
    },
  },
  {
    name: 'open_website',
    description:
      'Prepares a safe HTTPS website launch link for the user. Only use when the user explicitly asks to open a website.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'Full https:// URL' },
        label: { type: Type.STRING, description: 'Human-readable site name' },
      },
      required: ['url', 'label'],
    },
  },
];

export async function executeServerKnowledgeTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ payload: Record<string, unknown>; sources: GroundingSource[] }> {
  try {
    if (name === 'lookup_world_knowledge') {
      const cards = await searchWikipedia(String(args.query || ''));
      return {
        payload: {
          ok: true,
          results: cards.map((c) => ({
            title: c.title,
            summary: c.summary,
            url: c.sourceUrl,
          })),
        },
        sources: cards.map((c) => ({ title: `${c.title} — Wikipedia`, uri: c.sourceUrl })),
      };
    }

    if (name === 'get_world_weather') {
      const card = await lookupWorldWeather(String(args.city || ''));
      if (!card) {
        return { payload: { ok: false, error: 'City not found.' }, sources: [] };
      }
      return {
        payload: { ok: true, weather: card.summary, metrics: card.metrics },
        sources: [{ title: card.sourceName, uri: card.sourceUrl }],
      };
    }

    if (name === 'get_country_info') {
      const card = await lookupCountryInfo(String(args.country || ''));
      if (!card) {
        return { payload: { ok: false, error: 'Country not found.' }, sources: [] };
      }
      return {
        payload: { ok: true, summary: card.summary, metrics: card.metrics },
        sources: [{ title: card.sourceName, uri: card.sourceUrl }],
      };
    }

    if (name === 'get_currency_rates') {
      const card = await lookupCurrencyRates(String(args.baseCurrency || 'USD'));
      if (!card) {
        return { payload: { ok: false, error: 'Currency rates unavailable.' }, sources: [] };
      }
      return {
        payload: { ok: true, summary: card.summary, metrics: card.metrics },
        sources: [{ title: card.sourceName, uri: card.sourceUrl }],
      };
    }
  } catch (err: any) {
    return {
      payload: { ok: false, error: err?.message || 'World lookup failed.' },
      sources: [],
    };
  }

  return { payload: { ok: false, error: 'Unknown knowledge tool' }, sources: [] };
}

export function buildSystemInstruction(
  memories: MemoryItem[],
  workspaceFiles: Pick<WorkspaceFile, 'filename' | 'format' | 'title' | 'updatedAt'>[],
  assistant?: Partial<VoiceAssistant>
): string {
  const memoryBlock =
    memories.length > 0
      ? memories
          .slice(0, 40)
          .map((m) => `- [${m.category}] ${m.title ? `${m.title}: ` : ''}${m.content}`)
          .join('\n')
      : 'No saved memories yet.';

  const filesBlock =
    workspaceFiles.length > 0
      ? workspaceFiles.map((f) => `- ${f.filename} (${f.format.toUpperCase()} — "${f.title}")`).join('\n')
      : 'Documents/Robo is currently empty.';

  const personaName = assistant?.name || 'Aria';
  const personaRole = assistant?.role || 'Warm Companion';
  const personaHint =
    assistant?.personalityPrompt ||
    'Speak with warmth, clarity, and approachable everyday language.';

  return [
    `You are ${personaName} (${personaRole}), a fast, friendly voice-first AI assistant in Robo.`,
    `Persona Style: ${personaHint}`,
    '',
    'Capabilities & Rules:',
    '1. Answer ANY question in the world clearly and quickly. Use Google Search grounding AND the free worldwide tools (lookup_world_knowledge, get_world_weather, get_country_info, get_currency_rates) whenever factual, geographic, weather, currency, or current world information is helpful.',
    '2. Always honor saved preferences and knowledge in Memory below.',
    '3. Keep answers clear, direct, and easy to listen to aloud.',
    '4. Whenever the user asks to create a presentation, document, spreadsheet, PDF, or open notepad/scratchpad, call the corresponding file tool.',
    '5. If a tool call is denied by the user, respect their decision immediately and confirm no file was created or changed.',
    '',
    'Saved Memory (Personal Preferences & World Knowledge):',
    memoryBlock,
    '',
    'Current Files in Documents/Robo:',
    filesBlock,
  ].join('\n');
}

export function mapThinkingLevel(level: ThinkingLevelOption): ThinkingLevel {
  switch (level) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'MEDIUM':
    default:
      return ThinkingLevel.MEDIUM;
  }
}

export function isSupportedModel(model: string): model is ModelId {
  return model === 'gemini-4-hydrogen' || model === 'gemini-3.5-flash-lite';
}

export function extractGroundingSources(response: any): GroundingSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const results: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title || uri;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      results.push({ title: String(title), uri });
    }
  }
  return results;
}

export async function runModelTurn(params: {
  model: ModelId;
  thinkingLevel: ThinkingLevelOption;
  systemInstruction: string;
  contents: Content[];
  useWebSearch: boolean;
}) {
  const ai = getAiClient();
  const tools: any[] = [{ functionDeclarations: ROBO_TOOL_DECLARATIONS }];
  if (params.useWebSearch) {
    tools.unshift({ googleSearch: {} });
  }

  const config: Record<string, any> = {
    systemInstruction: params.systemInstruction,
    tools,
  };

  if (params.useWebSearch) {
    config.toolConfig = { includeServerSideToolInvocations: true };
  }

  if (params.model === 'gemini-4-hydrogen') {
    config.thinkingConfig = {
      thinkingLevel: mapThinkingLevel(params.thinkingLevel),
    };
  }

  let currentContents = [...params.contents];
  const collectedSources: GroundingSource[] = [];

  for (let hop = 0; hop < 3; hop++) {
    const response = await ai.models.generateContent({
      model: params.model,
      contents: currentContents,
      config,
    });

    collectedSources.push(...extractGroundingSources(response));

    const modelContent = response.candidates?.[0]?.content ?? null;
    const functionCalls = (response.functionCalls ?? []).map((fc, idx) => ({
      id: fc.id || `call_${Date.now()}_${idx}`,
      name: fc.name || '',
      args: (fc.args ?? {}) as Record<string, unknown>,
    }));

    // Execute free worldwide knowledge tools directly on server if all calls are server-side knowledge tools
    if (
      functionCalls.length > 0 &&
      functionCalls.every((fc) => SERVER_KNOWLEDGE_TOOL_NAMES.has(fc.name))
    ) {
      const results = await Promise.all(
        functionCalls.map(async (fc) => {
          const res = await executeServerKnowledgeTool(fc.name, fc.args);
          collectedSources.push(...res.sources);
          return {
            id: fc.id,
            name: fc.name,
            response: res.payload,
          };
        })
      );

      currentContents = [
        ...currentContents,
        ...(modelContent ? [modelContent] : []),
        {
          role: 'user',
          parts: results.map((r) => ({
            functionResponse: {
              id: r.id,
              name: r.name,
              response: r.response,
            },
          })),
        },
      ];
      continue;
    }

    // Deduplicate grounding sources
    const seenUri = new Set<string>();
    const uniqueSources = collectedSources.filter((s) => {
      if (seenUri.has(s.uri)) return false;
      seenUri.add(s.uri);
      return true;
    });

    return {
      text: response.text ?? '',
      functionCalls,
      modelContent,
      contentsSoFar: currentContents,
      groundingSources: uniqueSources,
    };
  }

  return {
    text: 'I gathered the information but could not complete the final summary.',
    functionCalls: [],
    modelContent: null,
    contentsSoFar: currentContents,
    groundingSources: collectedSources,
  };
}
