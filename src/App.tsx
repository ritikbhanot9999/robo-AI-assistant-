import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Bookmark,
  Compass,
  FileText,
  FolderOpen,
  Home,
  MessageSquarePlus,
  Moon,
  PhoneCall,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PERMISSIONS,
  VOICE_ASSISTANTS,
  type ChatMessage,
  type Conversation,
  type ExecutedToolRecord,
  type GroundingSource,
  type MemoryItem,
  type PendingFunctionCall,
  type PermissionPolicy,
  type RoboSettings,
  type ToolId,
  type VoiceAssistant,
  type WorkspaceFile,
} from './types/robo';
import {
  loadActiveConversationId,
  loadConversations,
  loadCustomAssistants,
  loadMemories,
  loadSettings,
  loadWorkspaceFiles,
  saveActiveConversationId,
  saveConversations,
  saveCustomAssistants,
  saveMemories,
  saveSettings,
  saveWorkspaceFiles,
} from './utils/storage';
import { describePendingCall, executeRoboTool } from './utils/toolExecutor';
import { ChatView } from './components/ChatView';
import { WorldExplorerView } from './components/WorldExplorerView';
import { VoiceStudioView } from './components/VoiceStudioView';
import { WorkspaceView } from './components/WorkspaceView';
import { MemoryView } from './components/MemoryView';
import { ToolRegistryView } from './components/ToolRegistryView';
import { SettingsModal } from './components/SettingsModal';
import { PermissionDialog } from './components/PermissionDialog';
import { LiveVoiceModal } from './components/LiveVoiceModal';

type NavView = 'home' | 'explore' | 'voices' | 'files' | 'memory' | 'tools';

interface PendingTurnState {
  conversationId: string;
  contentsSoFar: any[];
  modelContent: any;
  allCalls: { id: string; name: string; args: Record<string, unknown> }[];
  askQueue: PendingFunctionCall[];
  resolvedResponses: {
    id: string;
    name: string;
    response: Record<string, unknown>;
  }[];
  toolRecords: ExecutedToolRecord[];
  groundingSources: GroundingSource[];
  modelUsed: string;
}

export default function App() {
  const [navView, setNavView] = useState<NavView>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [liveCallOpen, setLiveCallOpen] = useState(false);

  const [settings, setSettings] = useState<RoboSettings>(() => loadSettings());
  const [customAssistants, setCustomAssistants] = useState<VoiceAssistant[]>(() =>
    loadCustomAssistants()
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadMemories());
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>(() =>
    loadWorkspaceFiles()
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadConversations()
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    () => loadActiveConversationId()
  );
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [pendingTurn, setPendingTurn] = useState<PendingTurnState | null>(null);

  const allAssistants = useMemo(
    () => [...VOICE_ASSISTANTS, ...customAssistants],
    [customAssistants]
  );

  const activeAssistant = useMemo(
    () =>
      allAssistants.find((a) => a.id === settings.activeAssistantId) ||
      allAssistants[0],
    [allAssistants, settings.activeAssistantId]
  );

  // Refs for synchronous access during tool execution loops
  const memoriesRef = useRef(memories);
  memoriesRef.current = memories;
  const filesRef = useRef(workspaceFiles);
  filesRef.current = workspaceFiles;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const assistantRef = useRef(activeAssistant);
  assistantRef.current = activeAssistant;

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveCustomAssistants(customAssistants);
  }, [customAssistants]);

  useEffect(() => {
    saveMemories(memories);
  }, [memories]);

  useEffect(() => {
    saveWorkspaceFiles(workspaceFiles);
  }, [workspaceFiles]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveConversationId(activeConversationId);
  }, [activeConversationId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const handleAddMemory = useCallback((item: MemoryItem) => {
    setMemories((prev) => {
      const next = [item, ...prev];
      memoriesRef.current = next;
      return next;
    });
  }, []);

  const handleDeleteMemory = useCallback((id: string) => {
    setMemories((prev) => {
      const next = prev.filter((m) => m.id !== id);
      memoriesRef.current = next;
      return next;
    });
  }, []);

  const handleUpsertFile = useCallback((file: WorkspaceFile) => {
    setWorkspaceFiles((prev) => {
      const idx = prev.findIndex((f) => f.id === file.id);
      const next =
        idx >= 0
          ? prev.map((f) => (f.id === file.id ? file : f))
          : [file, ...prev];
      filesRef.current = next;
      return next;
    });
    setSelectedFileId(file.id);
  }, []);

  const handleDeleteFile = useCallback((id: string) => {
    setWorkspaceFiles((prev) => {
      const next = prev.filter((f) => f.id !== id);
      filesRef.current = next;
      return next;
    });
    setSelectedFileId((curr) => (curr === id ? null : curr));
  }, []);

  const handleOpenFileInWorkspace = useCallback((fileId: string) => {
    setSelectedFileId(fileId);
    setNavView('files');
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<RoboSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      settingsRef.current = next;
      return next;
    });
  }, []);

  const handleSelectAssistant = useCallback((assistant: VoiceAssistant) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        activeAssistantId: assistant.id,
        voiceName: assistant.voiceName,
      };
      settingsRef.current = next;
      return next;
    });
  }, []);

  const handleUpdatePermission = useCallback(
    (toolId: ToolId, policy: PermissionPolicy) => {
      setSettings((prev) => {
        const next = {
          ...prev,
          permissions: {
            ...prev.permissions,
            [toolId]: policy,
          },
        };
        settingsRef.current = next;
        return next;
      });
    },
    []
  );

  const appendAssistantMessage = useCallback(
    (conversationId: string, msg: ChatMessage) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                updatedAt: msg.timestamp,
                messages: [...c.messages, msg],
              }
            : c
        )
      );
    },
    []
  );

  const processModelResponse = useCallback(
    async (params: {
      conversationId: string;
      data: any;
      accumulatedRecords: ExecutedToolRecord[];
      accumulatedSources: GroundingSource[];
    }) => {
      const { conversationId, data, accumulatedRecords, accumulatedSources } = params;
      const mergedSources = [
        ...accumulatedSources,
        ...((data.groundingSources as GroundingSource[]) || []),
      ];

      const calls = Array.isArray(data.functionCalls) ? data.functionCalls : [];
      if (calls.length === 0) {
        appendAssistantMessage(conversationId, {
          id: `msg_${Date.now()}`,
          role: 'assistant',
          text: data.text || 'Done.',
          timestamp: new Date().toISOString(),
          assistantId: assistantRef.current.id,
          toolRecords: accumulatedRecords.length > 0 ? accumulatedRecords : undefined,
          groundingSources: mergedSources.length > 0 ? mergedSources : undefined,
          modelUsed: data.modelUsed,
        });
        setIsSending(false);
        return;
      }

      const resolvedResponses: {
        id: string;
        name: string;
        response: Record<string, unknown>;
      }[] = [];
      const newRecords: ExecutedToolRecord[] = [...accumulatedRecords];
      const askQueue: PendingFunctionCall[] = [];

      for (const call of calls) {
        const toolId = call.name as ToolId;
        const policy = settingsRef.current.permissions[toolId] || 'ask';

        if (policy === 'deny') {
          newRecords.push({
            id: `rec_${Date.now()}_${call.id}`,
            name: toolId,
            status: 'denied',
            summary: `Blocked by policy (${toolId})`,
            timestamp: new Date().toISOString(),
          });
          resolvedResponses.push({
            id: call.id,
            name: call.name,
            response: {
              ok: false,
              denied: true,
              reason: 'Blocked by user tool policy. No file was created or changed.',
            },
          });
        } else if (policy === 'allow') {
          const result = executeRoboTool(call, {
            memories: memoriesRef.current,
            files: filesRef.current,
            onAddMemory: handleAddMemory,
            onUpsertFile: handleUpsertFile,
            onOpenFileInWorkspace: handleOpenFileInWorkspace,
          });
          newRecords.push({
            id: `rec_${Date.now()}_${call.id}`,
            name: toolId,
            status: 'auto',
            summary: result.summary,
            fileId: result.fileId,
            filename: result.filename,
            url: result.url,
            timestamp: new Date().toISOString(),
          });
          resolvedResponses.push({
            id: call.id,
            name: call.name,
            response: result.responsePayload,
          });
        } else {
          askQueue.push(describePendingCall(call));
        }
      }

      if (askQueue.length > 0) {
        setPendingTurn({
          conversationId,
          contentsSoFar: data.contentsSoFar || [],
          modelContent: data.modelContent,
          allCalls: calls,
          askQueue,
          resolvedResponses,
          toolRecords: newRecords,
          groundingSources: mergedSources,
          modelUsed: data.modelUsed || settingsRef.current.model,
        });
        return;
      }

      await continueAfterTools({
        conversationId,
        contentsSoFar: data.contentsSoFar || [],
        modelContent: data.modelContent,
        resolvedResponses,
        toolRecords: newRecords,
        groundingSources: mergedSources,
      });
    },
    [
      appendAssistantMessage,
      handleAddMemory,
      handleOpenFileInWorkspace,
      handleUpsertFile,
    ]
  );

  const continueAfterTools = async (params: {
    conversationId: string;
    contentsSoFar: any[];
    modelContent: any;
    resolvedResponses: {
      id: string;
      name: string;
      response: Record<string, unknown>;
    }[];
    toolRecords: ExecutedToolRecord[];
    groundingSources: GroundingSource[];
  }) => {
    try {
      const nextContents = [
        ...params.contentsSoFar,
        ...(params.modelContent ? [params.modelContent] : []),
        {
          role: 'user',
          parts: params.resolvedResponses.map((r) => ({
            functionResponse: {
              id: r.id,
              name: r.name,
              response: r.response,
            },
          })),
        },
      ];

      const res = await fetch('/api/chat/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: nextContents,
          memories: memoriesRef.current,
          workspaceFiles: filesRef.current.map((f) => ({
            filename: f.filename,
            format: f.format,
            title: f.title,
            updatedAt: f.updatedAt,
          })),
          model: settingsRef.current.model,
          thinkingLevel: settingsRef.current.thinkingLevel,
          useWebSearch: settingsRef.current.useWebSearch,
          assistant: assistantRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to continue conversation.');
      }

      await processModelResponse({
        conversationId: params.conversationId,
        data,
        accumulatedRecords: params.toolRecords,
        accumulatedSources: params.groundingSources,
      });
    } catch (err: any) {
      appendAssistantMessage(params.conversationId, {
        id: `msg_${Date.now()}`,
        role: 'assistant',
        text: err?.message || 'An error occurred while finishing the task.',
        timestamp: new Date().toISOString(),
        assistantId: assistantRef.current.id,
        toolRecords: params.toolRecords.length > 0 ? params.toolRecords : undefined,
        isError: true,
      });
      setIsSending(false);
    }
  };

  const handlePermissionDecision = async (
    decision: 'allow_once' | 'always_allow' | 'deny'
  ) => {
    if (!pendingTurn || pendingTurn.askQueue.length === 0) return;

    const [currentCall, ...restQueue] = pendingTurn.askQueue;
    const nextRecords = [...pendingTurn.toolRecords];
    const nextResponses = [...pendingTurn.resolvedResponses];

    if (decision === 'always_allow') {
      handleUpdatePermission(currentCall.name, 'allow');
    }

    if (decision === 'deny') {
      nextRecords.push({
        id: `rec_${Date.now()}_${currentCall.id}`,
        name: currentCall.name,
        status: 'denied',
        summary: `Declined: ${currentCall.targetLabel} (kept unchanged)`,
        timestamp: new Date().toISOString(),
      });
      nextResponses.push({
        id: currentCall.id,
        name: currentCall.name,
        response: {
          ok: false,
          denied: true,
          reason: 'User declined permission. File was not created or modified.',
        },
      });
    } else {
      const result = executeRoboTool(
        { id: currentCall.id, name: currentCall.name, args: currentCall.args },
        {
          memories: memoriesRef.current,
          files: filesRef.current,
          onAddMemory: handleAddMemory,
          onUpsertFile: handleUpsertFile,
          onOpenFileInWorkspace: handleOpenFileInWorkspace,
        }
      );
      nextRecords.push({
        id: `rec_${Date.now()}_${currentCall.id}`,
        name: currentCall.name,
        status: 'approved',
        summary: result.summary,
        fileId: result.fileId,
        filename: result.filename,
        url: result.url,
        timestamp: new Date().toISOString(),
      });
      nextResponses.push({
        id: currentCall.id,
        name: currentCall.name,
        response: result.responsePayload,
      });
    }

    if (restQueue.length > 0) {
      setPendingTurn({
        ...pendingTurn,
        askQueue: restQueue,
        resolvedResponses: nextResponses,
        toolRecords: nextRecords,
      });
      return;
    }

    const finishedTurn = pendingTurn;
    setPendingTurn(null);

    await continueAfterTools({
      conversationId: finishedTurn.conversationId,
      contentsSoFar: finishedTurn.contentsSoFar,
      modelContent: finishedTurn.modelContent,
      resolvedResponses: nextResponses,
      toolRecords: nextRecords,
      groundingSources: finishedTurn.groundingSources,
    });
  };

  const handleSendMessage = async (text: string) => {
    const now = new Date().toISOString();
    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      text,
      timestamp: now,
    };

    let targetConvId = activeConversationId;
    let updatedMessages: ChatMessage[] = [];

    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      const newConvId = `conv_${Date.now()}`;
      const title = text.length > 42 ? `${text.slice(0, 42)}...` : text;
      const newConv: Conversation = {
        id: newConvId,
        title,
        createdAt: now,
        updatedAt: now,
        messages: [userMessage],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newConvId);
      targetConvId = newConvId;
      updatedMessages = [userMessage];
    } else {
      const existing = conversations.find((c) => c.id === targetConvId)!;
      updatedMessages = [...existing.messages, userMessage];
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                title:
                  c.messages.length === 0
                    ? text.length > 42
                      ? `${text.slice(0, 42)}...`
                      : text
                    : c.title,
                updatedAt: now,
                messages: updatedMessages,
              }
            : c
        )
      );
    }

    setNavView('home');
    setIsSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({ role: m.role, text: m.text })),
          memories: memoriesRef.current,
          workspaceFiles: filesRef.current.map((f) => ({
            filename: f.filename,
            format: f.format,
            title: f.title,
            updatedAt: f.updatedAt,
          })),
          model: settingsRef.current.model,
          thinkingLevel: settingsRef.current.thinkingLevel,
          useWebSearch: settingsRef.current.useWebSearch,
          assistant: assistantRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response from Robo.');
      }

      await processModelResponse({
        conversationId: targetConvId,
        data,
        accumulatedRecords: [],
        accumulatedSources: [],
      });
    } catch (err: any) {
      appendAssistantMessage(targetConvId, {
        id: `msg_${Date.now()}`,
        role: 'assistant',
        text: err?.message || 'Unable to connect to Robo backend.',
        timestamp: new Date().toISOString(),
        assistantId: assistantRef.current.id,
        isError: true,
      });
      setIsSending(false);
    }
  };

  const handleSaveAnswerToMemory = (
    title: string,
    content: string,
    sources?: GroundingSource[],
    assistantId?: string
  ) => {
    handleAddMemory({
      id: `mem_${Date.now()}`,
      title,
      content: content.slice(0, 1200),
      category: 'knowledge',
      sources,
      assistantId,
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <div className="h-screen w-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="h-14 shrink-0 px-5 md:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-8 z-30">
        <button
          type="button"
          onClick={() => setNavView('home')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Robo
        </button>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
          {(
            [
              ['home', 'Home'],
              ['explore', 'Explore'],
              ['voices', 'Voices'],
              ['files', 'Files'],
              ['memory', 'Memory'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setNavView(id)}
              className={`py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                navView === id
                  ? 'border-blue-600 text-slate-900 dark:text-slate-50'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="px-4 py-2 text-xs font-medium rounded-full bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      </header>

      {/* Main Content Layout: Instagram-Web Left Rail + Center Canvas */}
      <div className="flex-1 min-h-0 flex">
        {/* Desktop Left Rail */}
        <aside className="hidden lg:flex w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col">
          <div className="p-4 space-y-2 border-b border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setActiveConversationId(null);
                setNavView('home');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>New Topic</span>
            </button>
            <button
              type="button"
              onClick={() => setLiveCallOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-blue-600" />
              <span>Talk Live ({activeAssistant.name})</span>
            </button>
          </div>

          {/* Rail Quick Nav */}
          <div className="p-3 space-y-1 border-b border-slate-100 dark:border-slate-800">
            {(
              [
                ['home', 'Home Feed', Home],
                ['explore', 'Explore World', Compass],
                ['voices', 'Voice Studio', AudioLines],
                ['memory', 'Saved Memory', Bookmark],
                ['files', 'Documents / Robo', FolderOpen],
                ['tools', 'Tool Permissions', SlidersHorizontal],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setNavView(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${
                  navView === id
                    ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {/* History & Files */}
          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            <div className="space-y-1">
              <div className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Recent Topics
              </div>
              {conversations.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-slate-400">No topics yet.</p>
              ) : (
                conversations.slice(0, 8).map((conv) => (
                  <div
                    key={conv.id}
                    onClick={() => {
                      setActiveConversationId(conv.id);
                      setNavView('home');
                    }}
                    className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                      conv.id === activeConversationId && navView === 'home'
                        ? 'bg-slate-100 dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-50'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="truncate">{conv.title}</span>
                    <button
                      type="button"
                      aria-label={`Delete ${conv.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setConversations((prev) => prev.filter((c) => c.id !== conv.id));
                        if (activeConversationId === conv.id) setActiveConversationId(null);
                      }}
                      className="p-1 rounded text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {workspaceFiles.length > 0 && (
              <div className="space-y-1">
                <div className="px-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  Saved Files
                </div>
                {workspaceFiles.slice(0, 5).map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => handleOpenFileInWorkspace(file.id)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate font-mono">{file.filename}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={activeAssistant.avatarUrl}
                alt={activeAssistant.name}
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-full object-cover shrink-0"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                {activeAssistant.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label="Toggle theme"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </aside>

        {/* Active Viewport */}
        <main className="flex-1 min-w-0 flex flex-col min-h-0 pb-14 md:pb-0">
          {navView === 'home' && (
            <ChatView
              messages={activeConversation?.messages ?? []}
              isSending={isSending}
              useWebSearch={settings.useWebSearch}
              onToggleWebSearch={() =>
                handleUpdateSettings({ useWebSearch: !settings.useWebSearch })
              }
              settings={settings}
              activeAssistant={activeAssistant}
              assistants={allAssistants}
              onSelectAssistant={handleSelectAssistant}
              onOpenVoiceStudio={() => setNavView('voices')}
              onStartLiveCall={() => setLiveCallOpen(true)}
              onSaveAnswerToMemory={handleSaveAnswerToMemory}
              workspaceFiles={workspaceFiles}
              onSendMessage={(text) => void handleSendMessage(text)}
              onOpenFileInWorkspace={handleOpenFileInWorkspace}
            />
          )}

          {navView === 'explore' && (
            <WorldExplorerView
              activeAssistant={activeAssistant}
              onSaveToMemory={handleSaveAnswerToMemory}
              onAskAssistant={(prompt) => void handleSendMessage(prompt)}
            />
          )}

          {navView === 'voices' && (
            <VoiceStudioView
              assistants={allAssistants}
              activeAssistantId={activeAssistant.id}
              onSelectAssistant={(a) => {
                handleSelectAssistant(a);
                setNavView('home');
              }}
              onStartLiveCall={(a) => {
                handleSelectAssistant(a);
                setLiveCallOpen(true);
              }}
              onAddCustomAssistant={(a) =>
                setCustomAssistants((prev) => [...prev, a])
              }
              onDeleteCustomAssistant={(id) => {
                setCustomAssistants((prev) => prev.filter((a) => a.id !== id));
                if (activeAssistant.id === id) {
                  handleSelectAssistant(VOICE_ASSISTANTS[0]);
                }
              }}
            />
          )}

          {navView === 'files' && (
            <WorkspaceView
              files={workspaceFiles}
              selectedFileId={selectedFileId}
              onSelectFile={setSelectedFileId}
              onUpsertFile={handleUpsertFile}
              onDeleteFile={handleDeleteFile}
              onAskRoboToCreate={(prompt) => void handleSendMessage(prompt)}
            />
          )}

          {navView === 'memory' && (
            <MemoryView
              memories={memories}
              onAddMemory={handleAddMemory}
              onDeleteMemory={handleDeleteMemory}
              onClearAll={() => setMemories([])}
              onAskFollowUp={(prompt) => void handleSendMessage(prompt)}
            />
          )}

          {navView === 'tools' && (
            <ToolRegistryView
              permissions={settings.permissions}
              onUpdatePolicy={handleUpdatePermission}
              onResetDefaults={() =>
                handleUpdateSettings({ permissions: DEFAULT_PERMISSIONS })
              }
            />
          )}
        </main>
      </div>

      {/* Mobile Instagram-Style Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {(
          [
            ['home', 'Home', Home],
            ['explore', 'Explore', Compass],
            ['voices', 'Voices', AudioLines],
            ['files', 'Files', FolderOpen],
            ['memory', 'Memory', Bookmark],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = navView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setNavView(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <LiveVoiceModal
        open={liveCallOpen}
        assistant={activeAssistant}
        allAssistants={allAssistants}
        memories={memories}
        onSwitchAssistant={handleSelectAssistant}
        onSaveTranscriptToMemory={(summary) =>
          handleSaveAnswerToMemory('Live Voice Call Note', summary, undefined, activeAssistant.id)
        }
        onClose={() => setLiveCallOpen(false)}
      />

      <PermissionDialog
        pendingCall={pendingTurn?.askQueue[0] ?? null}
        queueLength={pendingTurn?.askQueue.length ?? 0}
        onDecision={(decision) => void handlePermissionDecision(decision)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        assistants={allAssistants}
        activeAssistant={activeAssistant}
        onSelectAssistant={handleSelectAssistant}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onUpdatePermission={handleUpdatePermission}
      />
    </div>
  );
}
