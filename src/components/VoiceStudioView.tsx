import { useRef, useState, type FormEvent } from 'react';
import { Check, PhoneCall, Play, Plus, Square, Trash2 } from 'lucide-react';
import type { VoiceAssistant, VoiceName } from '../types/robo';
import { playFastStreamingVoice, type StreamingPlaybackController } from '../utils/audioPlayer';
import { VoiceVisualizer } from './VoiceVisualizer';

interface VoiceStudioViewProps {
  assistants: VoiceAssistant[];
  activeAssistantId: string;
  onSelectAssistant: (assistant: VoiceAssistant) => void;
  onStartLiveCall: (assistant: VoiceAssistant) => void;
  onAddCustomAssistant: (assistant: VoiceAssistant) => void;
  onDeleteCustomAssistant: (id: string) => void;
}

const VOICE_OPTIONS: { id: VoiceName; label: string }[] = [
  { id: 'Zephyr', label: 'Zephyr (Warm & Clear)' },
  { id: 'Charon', label: 'Charon (Deep & Grounded)' },
  { id: 'Kore', label: 'Kore (Crisp Studio)' },
  { id: 'Puck', label: 'Puck (Bright & Expressive)' },
  { id: 'Fenrir', label: 'Fenrir (Calm & Steady)' },
];

export function VoiceStudioView({
  assistants,
  activeAssistantId,
  onSelectAssistant,
  onStartLiveCall,
  onAddCustomAssistant,
  onDeleteCustomAssistant,
}: VoiceStudioViewProps) {
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [showDesigner, setShowDesigner] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [customVoice, setCustomVoice] = useState<VoiceName>('Zephyr');
  const [customStyle, setCustomStyle] = useState('');
  const [customPersonality, setCustomPersonality] = useState('');

  const playbackRef = useRef<StreamingPlaybackController | null>(null);

  const stopPreview = () => {
    playbackRef.current?.stop();
    playbackRef.current = null;
    setPreviewingId(null);
  };

  const handlePreview = async (assistant: VoiceAssistant) => {
    if (previewingId === assistant.id) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewingId(assistant.id);

    playbackRef.current = await playFastStreamingVoice({
      text: assistant.sampleLine,
      voiceName: assistant.voiceName,
      style: assistant.speechStyle,
      onEnd: () => {
        setPreviewingId(null);
        playbackRef.current = null;
      },
    });
  };

  const handleCreateCustom = (e: FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;

    const newAssistant: VoiceAssistant = {
      id: `custom_${Date.now()}`,
      name,
      handle: `@${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'custom'}`,
      role: customRole.trim() || 'Custom Assistant',
      voiceName: customVoice,
      speechStyle:
        customStyle.trim() || 'Clear, expressive custom voice assistant',
      personalityPrompt:
        customPersonality.trim() ||
        'Be helpful, friendly, and conversational.',
      sampleLine: `Hi! I am ${name}. Ready to answer anything and work with you.`,
      avatarUrl: assistants[0]?.avatarUrl || '',
      accentColor: '#2563EB',
      isCustom: true,
    };

    onAddCustomAssistant(newAssistant);
    onSelectAssistant(newAssistant);
    setCustomName('');
    setCustomRole('');
    setCustomStyle('');
    setCustomPersonality('');
    setShowDesigner(false);
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 md:p-8 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-50">
              Voice Assistants
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              Choose a studio voice personality, preview how they sound, or start a live voice call.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDesigner((v) => !v)}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Custom Voice</span>
          </button>
        </div>

        {showDesigner && (
          <form
            onSubmit={handleCreateCustom}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Design Your Own Voice Assistant
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Assistant Name
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Elena"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Role
                </label>
                <input
                  type="text"
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="e.g. Travel & News Guide"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Base Voice Timbre
                </label>
                <select
                  value={customVoice}
                  onChange={(e) => setCustomVoice(e.target.value as VoiceName)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Vocal Delivery Style (like ElevenLabs Voice Design)
                </label>
                <input
                  type="text"
                  value={customStyle}
                  onChange={(e) => setCustomStyle(e.target.value)}
                  placeholder="e.g. Warm podcast host, relaxed pacing, gentle smile"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Answer Style
                </label>
                <input
                  type="text"
                  value={customPersonality}
                  onChange={(e) => setCustomPersonality(e.target.value)}
                  placeholder="e.g. Explain things simply with everyday examples"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowDesigner(false)}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium rounded-xl bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                Save Voice Persona
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {assistants.map((assistant) => {
            const isSelected = assistant.id === activeAssistantId;
            const isPreviewing = previewingId === assistant.id;
            return (
              <div
                key={assistant.id}
                className={`rounded-2xl border bg-white dark:bg-slate-900 overflow-hidden flex flex-col transition-colors ${
                  isSelected
                    ? 'border-blue-600 ring-1 ring-blue-600/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="p-5 space-y-4 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={assistant.avatarUrl}
                        alt={assistant.name}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-display text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                          {assistant.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {assistant.role} · {assistant.voiceName}
                        </div>
                      </div>
                    </div>
                    {assistant.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomAssistant(assistant.id)}
                        aria-label={`Delete ${assistant.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {assistant.speechStyle}
                  </p>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3 py-2">
                    <VoiceVisualizer
                      mode={isPreviewing ? 'speaking' : 'idle'}
                      color={assistant.accentColor}
                      barCount={22}
                      height={34}
                    />
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePreview(assistant)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPreviewing ? (
                      <>
                        <Square className="w-3.5 h-3.5 text-blue-600" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Preview</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartLiveCall(assistant)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectAssistant(assistant)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Active' : 'Use Voice'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
