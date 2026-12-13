import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Mic,
  MicOff,
  PhoneCall,
  Plus,
  Send,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  ChatMessage,
  GroundingSource,
  RoboSettings,
  VoiceAssistant,
  WorkspaceFile,
} from '../types/robo';
import { formatRelativeTime } from '../utils/storage';
import { downloadWorkspaceFile } from '../utils/toolExecutor';
import { playFastStreamingVoice, type StreamingPlaybackController } from '../utils/audioPlayer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { VoiceVisualizer } from './VoiceVisualizer';

interface ChatViewProps {
  messages: ChatMessage[];
  isSending: boolean;
  useWebSearch: boolean;
  onToggleWebSearch: () => void;
  settings: RoboSettings;
  activeAssistant: VoiceAssistant;
  assistants: VoiceAssistant[];
  onSelectAssistant: (assistant: VoiceAssistant) => void;
  onOpenVoiceStudio: () => void;
  onStartLiveCall: () => void;
  onSaveAnswerToMemory: (title: string, content: string, sources?: GroundingSource[], assistantId?: string) => void;
  workspaceFiles: WorkspaceFile[];
  onSendMessage: (text: string) => void;
  onOpenFileInWorkspace: (fileId: string) => void;
}

const STARTER_PROMPTS = [
  {
    title: 'What are the biggest breakthroughs in clean energy this year?',
    subtitle: 'Uses live Google & Wikipedia knowledge to answer anything',
  },
  {
    title: 'Create a presentation about artificial intelligence',
    subtitle: 'Builds a 16:9 PowerPoint deck after your permission',
  },
  {
    title: 'What is the weather in Tokyo right now?',
    subtitle: 'Live worldwide weather via Open-Meteo free API',
  },
  {
    title: 'Remember that I prefer short, direct answers',
    subtitle: 'Saves your preference permanently into Memory',
  },
];

export function ChatView({
  messages,
  isSending,
  useWebSearch,
  onToggleWebSearch,
  settings,
  activeAssistant,
  assistants,
  onSelectAssistant,
  onOpenVoiceStudio,
  onStartLiveCall,
  onSaveAnswerToMemory,
  workspaceFiles,
  onSendMessage,
  onOpenFileInWorkspace,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [recordingState, setRecordingState] = useState<'idle' | 'listening' | 'transcribing'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const playbackControllerRef = useRef<StreamingPlaybackController | null>(null);
  const lastAutoSpokenIdRef = useRef<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
  }, [input]);

  // Auto-speak newest assistant reply when voiceEnabled is on
  useEffect(() => {
    if (!settings.voiceEnabled || isSending || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (
      last.role === 'assistant' &&
      !last.isError &&
      last.text.trim() &&
      lastAutoSpokenIdRef.current !== last.id
    ) {
      lastAutoSpokenIdRef.current = last.id;
      const cardAssistant =
        assistants.find((a) => a.id === last.assistantId) || activeAssistant;
      void handleSpeakMessage(last.id, last.text, cardAssistant);
    }
  }, [messages, isSending, settings.voiceEnabled]);

  const stopAudio = () => {
    playbackControllerRef.current?.stop();
    playbackControllerRef.current = null;
    setSpeakingMessageId(null);
  };

  const handleSpeakMessage = async (
    messageId: string,
    text: string,
    persona: VoiceAssistant
  ) => {
    if (speakingMessageId === messageId) {
      stopAudio();
      return;
    }
    stopAudio();
    setSpeakingMessageId(messageId);

    playbackControllerRef.current = await playFastStreamingVoice({
      text,
      voiceName: persona.voiceName,
      style: persona.speechStyle,
      onEnd: () => {
        setSpeakingMessageId(null);
        playbackControllerRef.current = null;
      },
    });
  };

  const handleToggleTalk = async () => {
    setVoiceError(null);

    if (recordingState === 'listening') {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (settings.speechInputMode === 'browser' && SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.continuous = false;
        const baseText = input.trim();

        recognition.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          setInput(baseText ? `${baseText} ${transcript.trim()}` : transcript.trim());
        };
        recognition.onerror = (event: any) => {
          setVoiceError(
            event.error === 'not-allowed'
              ? 'Microphone permission was denied in your browser.'
              : `Voice input stopped (${event.error}).`
          );
          setRecordingState('idle');
        };
        recognition.onend = () => {
          setRecordingState('idle');
          recognitionRef.current = null;
        };

        recognitionRef.current = recognition;
        setRecordingState('listening');
        recognition.start();
        return;
      } catch {
        // Fallback to MediaRecorder
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone recording is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 200) {
          setRecordingState('idle');
          return;
        }
        setRecordingState('transcribing');
        try {
          const reader = new FileReader();
          const base64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const result = String(reader.result || '');
              resolve(result.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = await res.json();
          if (res.ok && data.text) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text));
          } else {
            setVoiceError(data.error || 'Could not transcribe audio.');
          }
        } catch {
          setVoiceError('Audio transcription failed.');
        } finally {
          setRecordingState('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      setRecordingState('listening');
      recorder.start();
    } catch {
      setVoiceError('Could not access microphone. Check browser permissions.');
      setRecordingState('idle');
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleBookmark = (msg: ChatMessage, idx: number) => {
    const prevUser = [...messages].slice(0, idx).reverse().find((m) => m.role === 'user');
    const title = prevUser
      ? prevUser.text.slice(0, 72)
      : 'Saved Answer';
    onSaveAnswerToMemory(title, msg.text, msg.groundingSources, msg.assistantId);
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const submitPrompt = () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt();
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Instagram-Style Assistant Story Bar */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 py-3">
        <div className="max-w-3xl mx-auto flex items-center gap-4 overflow-x-auto pb-0.5">
          {assistants.map((assistant) => {
            const isActive = assistant.id === activeAssistant.id;
            return (
              <button
                key={assistant.id}
                type="button"
                onClick={() => onSelectAssistant(assistant)}
                className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
              >
                <div
                  className={`w-14 h-14 rounded-full p-0.5 transition-transform group-hover:scale-105 ${
                    isActive
                      ? 'ring-2 ring-blue-600 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={assistant.avatarUrl}
                    alt={assistant.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>
                <span
                  className={`text-xs whitespace-nowrap ${
                    isActive
                      ? 'font-semibold text-slate-900 dark:text-slate-50'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {assistant.name}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenVoiceStudio}
            className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
          >
            <div className="w-14 h-14 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 group-hover:border-blue-600 group-hover:text-blue-600 transition-colors">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Voices
            </span>
          </button>
        </div>
      </div>

      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-6">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto pt-4 md:pt-8 space-y-6">
            {/* Active Voice Visual Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <img
                    src={activeAssistant.avatarUrl}
                    alt={activeAssistant.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <h1 className="font-display text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-50 text-balance">
                      Talk or ask {activeAssistant.name} anything
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      {activeAssistant.role} · Google Knowledge &amp; Personal Memory
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartLiveCall}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-full bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Start Live Call</span>
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800 px-4 py-3">
                <VoiceVisualizer
                  mode={recordingState === 'listening' ? 'listening' : 'idle'}
                  color={activeAssistant.accentColor}
                  barCount={36}
                  height={44}
                />
              </div>
            </div>

            {/* Easy Visual Prompt Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSendMessage(item.title)}
                  className="group text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-600/60 transition-colors flex items-start justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0 mt-0.5" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-5 pb-4">
            {messages.map((msg, idx) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-slate-900 dark:bg-blue-600 text-white px-4 py-3 text-[15px] leading-relaxed">
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      <div className="mt-1 text-[11px] text-slate-300 dark:text-blue-100 text-right tabular-nums">
                        {formatRelativeTime(msg.timestamp)}
                      </div>
                    </div>
                  </div>
                );
              }

              const cardPersona =
                assistants.find((a) => a.id === msg.assistantId) || activeAssistant;
              const isSpeakingThis = speakingMessageId === msg.id;
              const isSaved = Boolean(savedIds[msg.id]);

              return (
                <article
                  key={msg.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  {/* Instagram-Style Card Header */}
                  <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={cardPersona.avatarUrl}
                        alt={cardPersona.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cardPersona.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {cardPersona.role} · {formatRelativeTime(msg.timestamp)}
                        </div>
                      </div>
                    </div>

                    {!msg.isError && msg.text && (
                      <button
                        type="button"
                        onClick={() => void handleSpeakMessage(msg.id, msg.text, cardPersona)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSpeakingThis
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isSpeakingThis ? (
                          <>
                            <Square className="w-3 h-3" />
                            <span>Stop Voice</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Live Voice Waveform Strip when speaking this card */}
                  {isSpeakingThis && (
                    <div className="px-5 py-2 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-100 dark:border-slate-800">
                      <VoiceVisualizer
                        mode="speaking"
                        color={cardPersona.accentColor}
                        barCount={32}
                        height={28}
                      />
                    </div>
                  )}

                  {/* Card Content */}
                  <div className="p-5 space-y-4">
                    {msg.toolRecords && msg.toolRecords.length > 0 && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-slate-950/60">
                        {msg.toolRecords.map((rec) => {
                          const linkedFile = rec.fileId
                            ? workspaceFiles.find((f) => f.id === rec.fileId)
                            : undefined;
                          return (
                            <div
                              key={rec.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {rec.status === 'denied' ? (
                                  <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                )}
                                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                  {rec.summary}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {linkedFile && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenFileInWorkspace(linkedFile.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Preview</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void downloadWorkspaceFile(linkedFile)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>.{linkedFile.format}</span>
                                    </button>
                                  </>
                                )}
                                {rec.url && (
                                  <a
                                    href={rec.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Open</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {msg.isError ? (
                      <div className="text-sm text-red-700 dark:text-red-400">
                        {msg.text}
                      </div>
                    ) : (
                      <MarkdownRenderer content={msg.text} />
                    )}

                    {msg.groundingSources && msg.groundingSources.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Google Knowledge Sources
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {msg.groundingSources.map((src, sIdx) => (
                            <a
                              key={sIdx}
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
                      </div>
                    )}
                  </div>

                  {/* Instagram-Style Card Action Row */}
                  {!msg.isError && msg.text && (
                    <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.text)}
                          className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleBookmark(msg, idx)}
                        className={`inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer ${
                          isSaved
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                        <span>{isSaved ? 'Saved to Memory' : 'Save to Memory'}</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}

            {isSending && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src={activeAssistant.avatarUrl}
                    alt={activeAssistant.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {activeAssistant.name} is thinking...
                  </span>
                </div>
                <VoiceVisualizer
                  mode="thinking"
                  color={activeAssistant.accentColor}
                  barCount={28}
                  height={28}
                />
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Friendly Composer Dock */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 md:px-6 py-3.5">
        <div className="max-w-2xl mx-auto space-y-2">
          {voiceError && (
            <div className="text-xs text-red-600 dark:text-red-400">{voiceError}</div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20 transition-all">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                recordingState === 'listening'
                  ? 'Listening... tap Stop when finished'
                  : recordingState === 'transcribing'
                    ? 'Transcribing speech...'
                    : `Ask ${activeAssistant.name} anything in the world...`
              }
              className="w-full resize-none bg-transparent px-2 py-1.5 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-40"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 mt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleToggleTalk()}
                  disabled={recordingState === 'transcribing'}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    recordingState === 'listening'
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {recordingState === 'listening' ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>
                        {recordingState === 'transcribing' ? 'Transcribing...' : 'Dictate'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onStartLiveCall}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-blue-600" />
                  <span>Live Call</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleWebSearch}
                  aria-pressed={useWebSearch}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    useWebSearch
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Google Knowledge</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!input.trim() || isSending}
                onClick={submitPrompt}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
