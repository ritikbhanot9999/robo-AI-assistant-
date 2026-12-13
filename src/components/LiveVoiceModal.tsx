import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bookmark, Mic, MicOff, PhoneOff, Send, Sparkles } from 'lucide-react';
import type { MemoryItem, VoiceAssistant } from '../types/robo';
import { VoiceVisualizer } from './VoiceVisualizer';

interface LiveVoiceModalProps {
  open: boolean;
  assistant: VoiceAssistant;
  allAssistants: VoiceAssistant[];
  memories: MemoryItem[];
  onSwitchAssistant: (assistant: VoiceAssistant) => void;
  onSaveTranscriptToMemory: (summary: string) => void;
  onClose: () => void;
}

function resampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000) return input;
  const ratio = sourceRate / 16000;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    output[i] = a + (b - a) * frac;
  }
  return output;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function LiveVoiceModal({
  open,
  assistant,
  allAssistants,
  memories,
  onSwitchAssistant,
  onSaveTranscriptToMemory,
  onClose,
}: LiveVoiceModalProps) {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [userCaption, setUserCaption] = useState('');
  const [assistantCaption, setAssistantCaption] = useState('');
  const [quickText, setQuickText] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const memoriesRef = useRef(memories);
  memoriesRef.current = memories;

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speakingTimerRef = useRef<number | null>(null);

  const cleanupSession = () => {
    if (speakingTimerRef.current) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore stopped source
      }
    });
    activeSourcesRef.current = [];
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setStatus('connecting');
    setErrorMsg(null);
    setUserCaption('');
    setAssistantCaption('');
    setSavedNotice(false);
    nextStartTimeRef.current = 0;

    const startLive = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone access is not available in this browser.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const inputCtx = new AudioContext();
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        await inputCtx.resume();
        await outputCtx.resume();
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/live?assistantId=${encodeURIComponent(
          assistant.id
        )}&voiceName=${encodeURIComponent(assistant.voiceName)}`;

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setStatus('connected');
            if (memoriesRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'context', memories: memoriesRef.current }));
            }
          } else if (msg.type === 'error') {
            setStatus('error');
            setErrorMsg(msg.message || 'Live voice session failed.');
          } else if (msg.type === 'inputTranscript') {
            setUserCaption((prev) => `${prev}${msg.text}`.slice(-200));
          } else if (msg.type === 'outputTranscript') {
            setAssistantCaption((prev) => `${prev}${msg.text}`.slice(-320));
          } else if (msg.type === 'interrupted') {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = outputCtx.currentTime;
            setIsSpeaking(false);
          } else if (msg.type === 'audio' && msg.data) {
            const floatData = base64ToFloat32(msg.data);
            const buffer = outputCtx.createBuffer(1, floatData.length, 24000);
            buffer.copyToChannel(new Float32Array(floatData), 0);

            const source = outputCtx.createBufferSource();
            source.buffer = buffer;
            source.connect(outputCtx.destination);

            const now = outputCtx.currentTime;
            const startAt = Math.max(now + 0.01, nextStartTimeRef.current);
            source.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;
            activeSourcesRef.current.push(source);

            setIsSpeaking(true);
            if (speakingTimerRef.current) window.clearTimeout(speakingTimerRef.current);
            speakingTimerRef.current = window.setTimeout(() => {
              setIsSpeaking(false);
            }, Math.max(250, (nextStartTimeRef.current - outputCtx.currentTime) * 1000 + 100));
          }
        };

        ws.onerror = () => {
          if (!cancelled) {
            setStatus('error');
            setErrorMsg('WebSocket connection to live voice service failed.');
          }
        };

        const source = inputCtx.createMediaStreamSource(stream);
        const analyser = inputCtx.createAnalyser();
        analyser.fftSize = 256;
        // 2048 buffer for fast, low-latency turn taking
        const processor = inputCtx.createScriptProcessor(2048, 1, 1);

        source.connect(analyser);
        analyser.connect(processor);
        processor.connect(inputCtx.destination);

        const freqData = new Uint8Array(analyser.frequencyBinCount);

        processor.onaudioprocess = (ev) => {
          if (mutedRef.current || ws.readyState !== WebSocket.OPEN) {
            setMicLevel(0);
            return;
          }
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          setMicLevel(Math.min(1, sum / freqData.length / 75));

          const rawChannel = ev.inputBuffer.getChannelData(0);
          const resampled = resampleTo16k(rawChannel, inputCtx.sampleRate);
          const b64 = pcmFloat32ToBase64(resampled);
          ws.send(JSON.stringify({ type: 'audio', data: b64 }));
        };
      } catch (err: any) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(err?.message || 'Unable to start voice call.');
        }
      }
    };

    void startLive();

    return () => {
      cancelled = true;
      cleanupSession();
    };
  }, [open, assistant.id]);

  if (!open) return null;

  const handleSave = () => {
    const snippet = [userCaption ? `Asked: ${userCaption}` : '', assistantCaption]
      .filter(Boolean)
      .join(' — ');
    if (!snippet) return;
    onSaveTranscriptToMemory(snippet);
    setSavedNotice(true);
  };

  const handleSendText = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed || wsRef.current?.readyState !== WebSocket.OPEN) return;
    setUserCaption(trimmed);
    setAssistantCaption('');
    wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
    setQuickText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live Voice Call"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              {assistant.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {assistant.role} ·{' '}
              {status === 'connecting'
                ? 'Connecting live audio...'
                : status === 'error'
                  ? 'Connection error'
                  : isSpeaking
                    ? 'Speaking'
                    : muted
                      ? 'Microphone muted'
                      : 'Listening'}
            </div>
          </div>
          {(assistantCaption || userCaption) && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{savedNotice ? 'Saved' : 'Save to Memory'}</span>
            </button>
          )}
        </div>

        <div className="px-6 py-7 flex flex-col items-center text-center space-y-5">
          <div
            className="w-28 h-28 rounded-full p-1 transition-transform duration-150"
            style={{
              background: `linear-gradient(135deg, ${assistant.accentColor}, #3B82F6)`,
              transform: `scale(${isSpeaking ? 1.06 : 1 + micLevel * 0.08})`,
            }}
          >
            <img
              src={assistant.avatarUrl}
              alt={assistant.name}
              referrerPolicy="no-referrer"
              className="w-full h-full rounded-full object-cover border-4 border-white dark:border-slate-900"
            />
          </div>

          <div className="w-full max-w-xs">
            <VoiceVisualizer
              mode={
                status === 'connecting'
                  ? 'thinking'
                  : isSpeaking
                    ? 'speaking'
                    : muted
                      ? 'idle'
                      : 'listening'
              }
              level={micLevel}
              color={assistant.accentColor}
              barCount={28}
              height={48}
            />
          </div>

          {errorMsg ? (
            <div className="w-full rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3.5 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          ) : (
            <div className="w-full space-y-2 min-h-[64px]">
              {userCaption && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  You: &ldquo;{userCaption}&rdquo;
                </p>
              )}
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                {assistantCaption ||
                  (status === 'connecting'
                    ? 'Connecting real-time voice...'
                    : `Speak or type below—${assistant.name} answers instantly.`)}
              </p>
            </div>
          )}

          {status === 'connected' && (
            <form onSubmit={handleSendText} className="w-full flex gap-2">
              <input
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={`Ask ${assistant.name} by text during call...`}
                className="flex-1 px-3.5 py-2 text-xs rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!quickText.trim()}
                aria-label="Send prompt"
                className="p-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>

        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            <span>Switch Voice Assistant</span>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {allAssistants.map((item) => {
              const active = item.id === assistant.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSwitchAssistant(item)}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-full border text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <img
                    src={item.avatarUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border transition-colors cursor-pointer ${
              muted
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{muted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}
