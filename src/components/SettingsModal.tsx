import { useState } from 'react';
import { AlertCircle, CheckCircle2, Volume2, X } from 'lucide-react';
import { playFastStreamingVoice } from '../utils/audioPlayer';
import {
  TOOL_REGISTRY,
  type ModelId,
  type PermissionPolicy,
  type RoboSettings,
  type ThinkingLevelOption,
  type ToolId,
  type VoiceAssistant,
} from '../types/robo';

interface SettingsModalProps {
  open: boolean;
  settings: RoboSettings;
  assistants: VoiceAssistant[];
  activeAssistant: VoiceAssistant;
  onSelectAssistant: (assistant: VoiceAssistant) => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<RoboSettings>) => void;
  onUpdatePermission: (toolId: ToolId, policy: PermissionPolicy) => void;
}

type SettingsTab = 'models' | 'voice' | 'permissions' | 'appearance';

export function SettingsModal({
  open,
  settings,
  assistants,
  activeAssistant,
  onSelectAssistant,
  onClose,
  onUpdateSettings,
  onUpdatePermission,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('models');
  const [checkStatus, setCheckStatus] = useState<{
    state: 'idle' | 'checking' | 'ok' | 'error';
    message: string;
  }>({ state: 'idle', message: '' });
  const [testingVoice, setTestingVoice] = useState(false);

  if (!open) return null;

  const handleCheckConnection = async () => {
    setCheckStatus({ state: 'checking', message: 'Verifying model connection...' });
    try {
      const res = await fetch(
        `/api/health?check=1&model=${encodeURIComponent(settings.model)}`
      );
      const data = await res.json();
      if (res.ok && data.ok) {
        setCheckStatus({ state: 'ok', message: data.message || 'Connected' });
      } else {
        setCheckStatus({
          state: 'error',
          message: data.message || 'Connection check failed.',
        });
      }
    } catch {
      setCheckStatus({
        state: 'error',
        message: 'Could not reach server endpoint.',
      });
    }
  };

  const handleTestVoice = async () => {
    setTestingVoice(true);
    await playFastStreamingVoice({
      text: activeAssistant.sampleLine,
      voiceName: activeAssistant.voiceName,
      style: activeAssistant.speechStyle,
      onEnd: () => setTestingVoice(false),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto">
          {(
            [
              ['models', 'AI & Knowledge'],
              ['voice', 'Voice Assistants'],
              ['permissions', 'Permissions'],
              ['appearance', 'Appearance'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'models' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Google Search World Knowledge
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Answers any current-world question with live search citations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ useWebSearch: !settings.useWebSearch })}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.useWebSearch
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {settings.useWebSearch ? 'On' : 'Off'}
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  Active AI Model
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      {
                        id: 'gemini-4-hydrogen' as ModelId,
                        name: 'Gemini 4 Hydrogen',
                        desc: 'Balanced reasoning, tool calling, and Google Search grounding.',
                      },
                      {
                        id: 'gemini-3.5-flash-lite' as ModelId,
                        name: 'Gemini 3.5 Flash Lite',
                        desc: 'Ultra-low latency for rapid everyday Q&A.',
                      },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ model: m.id })}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        settings.model === m.id
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {m.name}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {m.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  Thinking Depth
                </label>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['LOW', 'MEDIUM', 'HIGH'] as ThinkingLevelOption[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onUpdateSettings({ thinkingLevel: lvl })}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        settings.thinkingLevel === lvl
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Verify model connectivity.
                </div>
                <button
                  type="button"
                  disabled={checkStatus.state === 'checking'}
                  onClick={handleCheckConnection}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {checkStatus.state === 'checking' ? 'Checking...' : 'Check Connection'}
                </button>
              </div>

              {checkStatus.state !== 'idle' && checkStatus.state !== 'checking' && (
                <div
                  className={`flex items-center gap-2.5 p-3 rounded-lg text-xs border ${
                    checkStatus.state === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
                  }`}
                >
                  {checkStatus.state === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{checkStatus.message}</span>
                </div>
              )}
            </div>
          )}

          {tab === 'voice' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Auto-Speak Replies
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Speaks answers aloud using your chosen assistant&apos;s voice.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.voiceEnabled}
                  onClick={() => onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.voiceEnabled
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {settings.voiceEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Active Voice Assistant
                  </label>
                  <button
                    type="button"
                    disabled={testingVoice}
                    onClick={handleTestVoice}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{testingVoice ? 'Playing...' : `Test ${activeAssistant.name}`}</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {assistants.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onSelectAssistant(a)}
                      className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        a.id === activeAssistant.id
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <img
                        src={a.avatarUrl}
                        alt={a.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {a.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {a.role} · {a.voiceName}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                  Dictate Input Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ speechInputMode: 'browser' })}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      settings.speechInputMode === 'browser'
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Live Browser Dictation
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Fast streaming voice-to-text with Gemini fallback.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ speechInputMode: 'gemini' })}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      settings.speechInputMode === 'gemini'
                        ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Gemini Audio Transcription
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Records speech and transcribes via Gemini 3.5 Transcribe.
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'permissions' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose whether Robo asks before executing each tool in Documents/Robo.
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {TOOL_REGISTRY.map((tool) => (
                  <div
                    key={tool.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 bg-white dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {tool.label}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {tool.id}
                      </div>
                    </div>
                    <select
                      value={settings.permissions[tool.id]}
                      onChange={(e) =>
                        onUpdatePermission(tool.id, e.target.value as PermissionPolicy)
                      }
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                    >
                      <option value="ask">Ask Every Time</option>
                      <option value="allow">Always Allow</option>
                      <option value="deny">Block</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-4">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Theme
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    settings.theme === 'light'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Daylight
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Clean white and soft alabaster feed.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Midnight
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Low-glare dark interface.
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
