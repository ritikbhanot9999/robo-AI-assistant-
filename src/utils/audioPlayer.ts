export interface StreamingPlaybackController {
  stop: () => void;
}

export async function playFastStreamingVoice(params: {
  text: string;
  voiceName: string;
  style?: string;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<StreamingPlaybackController> {
  let cancelled = false;
  let audioCtx: AudioContext | null = null;
  const activeSources: AudioBufferSourceNode[] = [];
  const abortController = new AbortController();

  const stop = () => {
    cancelled = true;
    abortController.abort();
    activeSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSources.length = 0;
    if (audioCtx) {
      void audioCtx.close();
      audioCtx = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    params.onEnd?.();
  };

  const run = async () => {
    try {
      const res = await fetch('/api/tts/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: params.text,
          voiceName: params.voiceName,
          style: params.style,
        }),
        signal: abortController.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error('Streaming TTS unavailable');
      }

      audioCtx = new AudioContext({ sampleRate: 24000 });
      await audioCtx.resume();
      let nextStartTime = audioCtx.currentTime;
      let started = false;
      let leftoverByte: number | null = null;

      const reader = res.body.getReader();

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        let pcmBytes: Uint8Array;
        if (leftoverByte !== null) {
          pcmBytes = new Uint8Array(value.byteLength + 1);
          pcmBytes[0] = leftoverByte;
          pcmBytes.set(value, 1);
          leftoverByte = null;
        } else {
          pcmBytes = value;
        }

        // Ensure 16-bit alignment (2 bytes per sample)
        if (pcmBytes.byteLength % 2 !== 0) {
          leftoverByte = pcmBytes[pcmBytes.byteLength - 1];
          pcmBytes = pcmBytes.subarray(0, pcmBytes.byteLength - 1);
        }

        if (pcmBytes.byteLength < 2) continue;

        const sampleCount = pcmBytes.byteLength / 2;
        const float32 = new Float32Array(sampleCount);
        const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
        for (let i = 0; i < sampleCount; i++) {
          float32[i] = view.getInt16(i * 2, true) / 0x8000;
        }

        const buffer = audioCtx.createBuffer(1, float32.length, 24000);
        buffer.copyToChannel(float32, 0);

        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(audioCtx.destination);

        const startAt = Math.max(audioCtx.currentTime + 0.02, nextStartTime);
        source.start(startAt);
        nextStartTime = startAt + buffer.duration;
        activeSources.push(source);

        if (!started) {
          started = true;
          params.onStart?.();
        }
      }

      if (!cancelled && audioCtx) {
        const remainingMs = Math.max(0, (nextStartTime - audioCtx.currentTime) * 1000) + 120;
        setTimeout(() => {
          if (!cancelled) {
            if (audioCtx) {
              void audioCtx.close();
              audioCtx = null;
            }
            params.onEnd?.();
          }
        }, remainingMs);
      }
    } catch {
      if (cancelled) return;
      // Instant fallback to native browser speech synthesis so voice never fails or stalls
      if ('speechSynthesis' in window) {
        const clean = params.text
          .replace(/```[\s\S]*?```/g, 'Code omitted.')
          .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/[*_#`>]/g, '');
        const utter = new SpeechSynthesisUtterance(clean);
        utter.onstart = () => params.onStart?.();
        utter.onend = () => params.onEnd?.();
        utter.onerror = () => params.onEnd?.();
        params.onStart?.();
        window.speechSynthesis.speak(utter);
      } else {
        params.onEnd?.();
      }
    }
  };

  void run();
  return { stop };
}
