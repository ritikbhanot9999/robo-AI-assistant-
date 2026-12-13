export type ModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type ThinkingLevelOption = 'LOW' | 'MEDIUM' | 'HIGH';

export type PermissionPolicy = 'ask' | 'allow' | 'deny';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface VoiceAssistant {
  id: string;
  name: string;
  handle: string;
  role: string;
  voiceName: VoiceName;
  speechStyle: string;
  personalityPrompt: string;
  sampleLine: string;
  avatarUrl: string;
  accentColor: string;
  isCustom?: boolean;
}

export interface WorldKnowledgeCard {
  id: string;
  kind: 'encyclopedia' | 'weather' | 'country' | 'currency';
  title: string;
  subtitle: string;
  summary: string;
  metrics: { label: string; value: string }[];
  sourceName: string;
  sourceUrl: string;
}

export const VOICE_ASSISTANTS: VoiceAssistant[] = [
  {
    id: 'aria',
    name: 'Aria',
    handle: '@aria.voice',
    role: 'Warm Companion',
    voiceName: 'Zephyr',
    speechStyle: 'Warm, clear, friendly conversational studio voice with natural pacing',
    personalityPrompt:
      'Speak with warmth, clarity, and approachable everyday language. Keep explanations crystal clear and easy to follow.',
    sampleLine: 'Hey! I am Aria. Ask me anything in the world or tap Live Call to talk.',
    avatarUrl: '/src/assets/images/voice_avatar_aria_1797142544098.jpg',
    accentColor: '#2563EB',
  },
  {
    id: 'marcus',
    name: 'Marcus',
    handle: '@marcus.deep',
    role: 'World Researcher',
    voiceName: 'Charon',
    speechStyle: 'Deep, authoritative documentary narrator voice, measured and resonant',
    personalityPrompt:
      'Deliver well-researched, authoritative answers grounded in verified facts, context, and clear takeaways.',
    sampleLine: 'I am Marcus. Let us explore history, science, and live global knowledge together.',
    avatarUrl: '/src/assets/images/voice_avatar_marcus_1797142543964.jpg',
    accentColor: '#0F172A',
  },
  {
    id: 'nova',
    name: 'Nova',
    handle: '@nova.exec',
    role: 'Executive Strategist',
    voiceName: 'Kore',
    speechStyle: 'Crisp, articulate news-anchor and executive briefing voice, confident and concise',
    personalityPrompt:
      'Be crisp, structured, and executive-ready. Ideal for presentations, memos, spreadsheets, and decision briefs.',
    sampleLine: 'Hello, I am Nova. Tell me what deck, report, or strategy you need built.',
    avatarUrl: '/src/assets/images/voice_avatar_nova_1797142544390.jpg',
    accentColor: '#4F46E5',
  },
  {
    id: 'leo',
    name: 'Leo',
    handle: '@leo.studio',
    role: 'Creative Coach',
    voiceName: 'Puck',
    speechStyle: 'Upbeat, energetic, expressive creative storyteller with lively inflection',
    personalityPrompt:
      'Be imaginative, upbeat, and inspiring. Help brainstorm bold ideas, stories, scripts, and visual concepts.',
    sampleLine: 'What is up! I am Leo—ready to brainstorm big ideas and turn them into reality.',
    avatarUrl: '/src/assets/images/voice_avatar_leo_1797142544055.jpg',
    accentColor: '#D97706',
  },
  {
    id: 'atlas',
    name: 'Atlas',
    handle: '@atlas.tech',
    role: 'Tech Architect',
    voiceName: 'Fenrir',
    speechStyle: 'Calm, steady, analytical engineering mentor voice, clear and composed',
    personalityPrompt:
      'Explain technical topics, coding, math, and systems step by step with concrete, practical examples.',
    sampleLine: 'I am Atlas. Let us break down complex systems and code step by step.',
    avatarUrl: '/src/assets/images/voice_avatar_atlas_1797142544429.jpg',
    accentColor: '#0D9488',
  },
  {
    id: 'maya',
    name: 'Maya',
    handle: '@maya.tutor',
    role: 'Study & Language Tutor',
    voiceName: 'Kore',
    speechStyle: 'Gentle, patient, encouraging teacher voice with warm articulation',
    personalityPrompt:
      'Teach patiently with friendly analogies, encouraging tone, and simple step-by-step clarity for learners of any level.',
    sampleLine: 'Hi, I am Maya! We can learn any subject at your pace—just ask.',
    avatarUrl: '/src/assets/images/voice_avatar_maya_1797142545130.jpg',
    accentColor: '#16A34A',
  },
];

export type ToolId =
  | 'create_presentation'
  | 'create_document'
  | 'create_spreadsheet'
  | 'create_pdf'
  | 'remember_fact'
  | 'recall_memory'
  | 'list_workspace_files'
  | 'read_workspace_file'
  | 'open_scratchpad'
  | 'open_website'
  | 'lookup_world_knowledge'
  | 'get_world_weather'
  | 'get_country_info'
  | 'get_currency_rates';

export interface ToolDefinition {
  id: ToolId;
  label: string;
  description: string;
  category: 'Files' | 'Memory' | 'Knowledge' | 'System';
  defaultPolicy: PermissionPolicy;
  riskLevel: 'Safe' | 'Confirmation Recommended';
}

export interface MemoryItem {
  id: string;
  title?: string;
  content: string;
  category: 'preference' | 'knowledge' | 'context' | 'project' | 'general';
  sources?: GroundingSource[];
  assistantId?: string;
  createdAt: string;
}

export interface SlideData {
  title: string;
  subtitle?: string;
  bullets: string[];
  speakerNotes?: string;
  layout?: 'title' | 'content' | 'two_column';
}

export interface DocumentSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface SpreadsheetSheet {
  name: string;
  columns: string[];
  rows: (string | number)[][];
}

export type WorkspaceFormat = 'pptx' | 'docx' | 'xlsx' | 'pdf' | 'txt';

export interface WorkspaceFileContent {
  slides?: SlideData[];
  sections?: DocumentSection[];
  sheets?: SpreadsheetSheet[];
  text?: string;
}

export interface WorkspaceFile {
  id: string;
  filename: string;
  format: WorkspaceFormat;
  title: string;
  summary: string;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
  content: WorkspaceFileContent;
}

export interface ExecutedToolRecord {
  id: string;
  name: ToolId;
  status: 'approved' | 'denied' | 'auto';
  summary: string;
  fileId?: string;
  filename?: string;
  url?: string;
  timestamp: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  assistantId?: string;
  toolRecords?: ExecutedToolRecord[];
  groundingSources?: GroundingSource[];
  modelUsed?: string;
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface RoboSettings {
  model: ModelId;
  thinkingLevel: ThinkingLevelOption;
  theme: 'light' | 'dark';
  activeAssistantId: string;
  voiceEnabled: boolean;
  voiceName: VoiceName;
  speechInputMode: 'browser' | 'gemini';
  useWebSearch: boolean;
  permissions: Record<ToolId, PermissionPolicy>;
}

export interface PendingFunctionCall {
  id: string;
  name: ToolId;
  args: Record<string, unknown>;
  targetLabel: string;
  description: string;
}

export const TOOL_REGISTRY: ToolDefinition[] = [
  {
    id: 'lookup_world_knowledge',
    label: 'Wikipedia World Knowledge',
    description: 'Searches free Wikipedia encyclopedia summaries for worldwide topics and people.',
    category: 'Knowledge',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'get_world_weather',
    label: 'Open-Meteo World Weather',
    description: 'Fetches live temperature, wind, and weather conditions for any city worldwide.',
    category: 'Knowledge',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'get_country_info',
    label: 'REST Countries Data',
    description: 'Looks up population, capital, languages, and currency for any country.',
    category: 'Knowledge',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'get_currency_rates',
    label: 'World Currency Rates',
    description: 'Retrieves free daily global currency exchange rates.',
    category: 'Knowledge',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'create_presentation',
    label: 'Create Presentation (.pptx)',
    description: 'Generates a 16:9 PowerPoint deck in Documents/Robo with slides and speaker notes.',
    category: 'Files',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
  {
    id: 'create_document',
    label: 'Create Word Document (.docx)',
    description: 'Writes a structured Word document with headings, prose, and bullet lists.',
    category: 'Files',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
  {
    id: 'create_spreadsheet',
    label: 'Create Excel Workbook (.xlsx)',
    description: 'Creates a multi-sheet Excel workbook with tabular columns and numeric rows.',
    category: 'Files',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
  {
    id: 'create_pdf',
    label: 'Create PDF Report (.pdf)',
    description: 'Compiles a paginated PDF document ready for sharing or printing.',
    category: 'Files',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
  {
    id: 'read_workspace_file',
    label: 'Read Workspace File',
    description: 'Reads the contents of an existing file inside Documents/Robo.',
    category: 'Files',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'list_workspace_files',
    label: 'List Workspace Files',
    description: 'Lists saved files inside Documents/Robo to avoid duplicates or check existing work.',
    category: 'Files',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'remember_fact',
    label: 'Save to Memory',
    description: 'Stores a user preference, world knowledge note, or fact in persistent memory.',
    category: 'Memory',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'recall_memory',
    label: 'Search Memory',
    description: 'Searches previously saved user preferences and knowledge facts.',
    category: 'Memory',
    defaultPolicy: 'allow',
    riskLevel: 'Safe',
  },
  {
    id: 'open_scratchpad',
    label: 'Open Scratchpad / Notepad',
    description: 'Opens a plain-text note inside Robo Scratchpad (Documents/Robo).',
    category: 'System',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
  {
    id: 'open_website',
    label: 'Prepare Website Link',
    description: 'Validates an HTTPS URL and surfaces a safe launch link after confirmation.',
    category: 'System',
    defaultPolicy: 'ask',
    riskLevel: 'Confirmation Recommended',
  },
];

export const DEFAULT_PERMISSIONS: Record<ToolId, PermissionPolicy> = {
  lookup_world_knowledge: 'allow',
  get_world_weather: 'allow',
  get_country_info: 'allow',
  get_currency_rates: 'allow',
  create_presentation: 'ask',
  create_document: 'ask',
  create_spreadsheet: 'ask',
  create_pdf: 'ask',
  read_workspace_file: 'allow',
  list_workspace_files: 'allow',
  remember_fact: 'allow',
  recall_memory: 'allow',
  open_scratchpad: 'ask',
  open_website: 'ask',
};

export const DEFAULT_SETTINGS: RoboSettings = {
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'LOW',
  theme: 'light',
  activeAssistantId: 'aria',
  voiceEnabled: false,
  voiceName: 'Zephyr',
  speechInputMode: 'browser',
  useWebSearch: true,
  permissions: DEFAULT_PERMISSIONS,
};
