import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import {
  Modality,
  type Content,
  type LiveServerMessage,
} from '@google/genai';
import {
  buildSystemInstruction,
  executeServerKnowledgeTool,
  getAiClient,
  getV1BetaClient,
  isSupportedModel,
  ROBO_TOOL_DECLARATIONS,
  runModelTurn,
  SERVER_KNOWLEDGE_TOOL_NAMES,
} from './server/geminiAgent.ts';
import { generateExportBuffer } from './server/fileGenerators.ts';
import { searchWorldwideFreeApis } from './server/worldKnowledge.ts';
import {
  VOICE_ASSISTANTS,
  type MemoryItem,
  type ModelId,
  type ThinkingLevelOption,
  type VoiceAssistant,
  type WorkspaceFile,
} from './src/types/robo.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', async (req, res) => {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  const verifyLive = req.query.check === '1';

  if (!hasKey) {
    res.json({
      ok: false,
      configured: false,
      message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  if (!verifyLive) {
    res.json({ ok: true, configured: true, message: 'Ready' });
    return;
  }

  try {
    const ai = getAiClient();
    const model: ModelId = isSupportedModel(String(req.query.model || ''))
      ? (req.query.model as ModelId)
      : 'gemini-4-hydrogen';
    const response = await ai.models.generateContent({
      model,
      contents: 'Reply with OK.',
    });
    res.json({
      ok: true,
      configured: true,
      model,
      message: `Connected (${model}: ${(response.text || 'OK').trim().slice(0, 24)})`,
    });
  } catch (err: any) {
    res.status(502).json({
      ok: false,
      configured: true,
      message: err?.message || 'Unable to verify Gemini API connection.',
    });
  }
});

// Free Worldwide Information API (Wikipedia, Open-Meteo, REST Countries, ExchangeRate)
app.get('/api/world', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ cards: [] });
      return;
    }
    const cards = await searchWorldwideFreeApis(q);
    res.json({ cards });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'World lookup failed.', cards: [] });
  }
});

app.post('/api/chat', async (req, res) => {
  try {
    const {
      messages = [],
      memories = [],
      workspaceFiles = [],
      model = 'gemini-4-hydrogen',
      thinkingLevel = 'LOW',
      useWebSearch = true,
      assistant,
    } = req.body as {
      messages: { role: 'user' | 'assistant'; text: string }[];
      memories: MemoryItem[];
      workspaceFiles: Pick<WorkspaceFile, 'filename' | 'format' | 'title' | 'updatedAt'>[];
      model: ModelId;
      thinkingLevel: ThinkingLevelOption;
      useWebSearch: boolean;
      assistant?: Partial<VoiceAssistant>;
    };

    const activeModel: ModelId = isSupportedModel(model) ? model : 'gemini-4-hydrogen';
    const contents: Content[] = messages
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

    if (contents.length === 0) {
      res.status(400).json({ error: 'Message list cannot be empty.' });
      return;
    }

    const systemInstruction = buildSystemInstruction(memories, workspaceFiles, assistant);
    const result = await runModelTurn({
      model: activeModel,
      thinkingLevel,
      systemInstruction,
      contents,
      useWebSearch: Boolean(useWebSearch),
    });

    res.json({
      text: result.text,
      functionCalls: result.functionCalls,
      modelContent: result.modelContent,
      contentsSoFar: result.contentsSoFar,
      groundingSources: result.groundingSources,
      modelUsed: activeModel,
    });
  } catch (err: any) {
    const status = err?.status === 403 || err?.status === 400 ? err.status : 500;
    res.status(status).json({
      error: err?.message || 'Failed to generate Robo response.',
    });
  }
});

app.post('/api/chat/continue', async (req, res) => {
  try {
    const {
      contents = [],
      memories = [],
      workspaceFiles = [],
      model = 'gemini-4-hydrogen',
      thinkingLevel = 'LOW',
      useWebSearch = true,
      assistant,
    } = req.body as {
      contents: Content[];
      memories: MemoryItem[];
      workspaceFiles: Pick<WorkspaceFile, 'filename' | 'format' | 'title' | 'updatedAt'>[];
      model: ModelId;
      thinkingLevel: ThinkingLevelOption;
      useWebSearch: boolean;
      assistant?: Partial<VoiceAssistant>;
    };

    const activeModel: ModelId = isSupportedModel(model) ? model : 'gemini-4-hydrogen';
    const systemInstruction = buildSystemInstruction(memories, workspaceFiles, assistant);

    const result = await runModelTurn({
      model: activeModel,
      thinkingLevel,
      systemInstruction,
      contents,
      useWebSearch: Boolean(useWebSearch),
    });

    res.json({
      text: result.text,
      functionCalls: result.functionCalls,
      modelContent: result.modelContent,
      contentsSoFar: result.contentsSoFar,
      groundingSources: result.groundingSources,
      modelUsed: activeModel,
    });
  } catch (err: any) {
    res.status(500).json({
      error: err?.message || 'Failed to continue after tool execution.',
    });
  }
});

app.post('/api/files/export', async (req, res) => {
  try {
    const file = req.body as WorkspaceFile;
    if (!file || !file.format || !file.filename) {
      res.status(400).json({ error: 'Invalid file payload.' });
      return;
    }

    const { buffer, mimeType, filename } = await generateExportBuffer(file);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to export file.' });
  }
});

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, 'Code block omitted.')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_#`>]/g, '')
    .trim()
    .slice(0, 1200);
}

// Fast Streaming TTS: streams raw 24kHz 16-bit LE PCM chunks as they arrive
app.post('/api/tts/stream', async (req, res) => {
  try {
    const {
      text,
      voiceName = 'Zephyr',
      style = 'Clear, warm, natural studio assistant voice',
    } = req.body as { text: string; voiceName?: string; style?: string };

    const cleanText = cleanTextForSpeech(text || '');
    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
    const selectedVoice = allowedVoices.has(voiceName) ? voiceName : 'Zephyr';

    const ttsAi = getV1BetaClient();
    const responseStream = await ttsAi.models.generateContentStream({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: String(style).slice(0, 160),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');

    for await (const chunk of responseStream) {
      const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (data) {
        res.write(Buffer.from(data, 'base64'));
      }
    }
    res.end();
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Failed to stream speech.' });
    } else {
      res.end();
    }
  }
});

// Fast Unary TTS fallback using gemini-3.8-flash-lite-tts
app.post('/api/tts', async (req, res) => {
  try {
    const {
      text,
      voiceName = 'Zephyr',
      style = 'Clear, warm, natural studio assistant voice',
    } = req.body as { text: string; voiceName?: string; style?: string };

    const cleanText = cleanTextForSpeech(text || '');
    if (!cleanText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
    const selectedVoice = allowedVoices.has(voiceName) ? voiceName : 'Zephyr';

    const ttsAi = getV1BetaClient();
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: String(style).slice(0, 160),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'No audio returned from speech model.' });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to synthesize speech.' });
  }
});

app.post('/api/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body as {
      audioBase64: string;
      mimeType?: string;
    };
    if (!audioBase64) {
      res.status(400).json({ error: 'Audio data is required.' });
      return;
    }

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          { text: 'Transcribe this spoken user command accurately as plain text.' },
        ],
      },
    });

    res.json({ text: (response.text || '').trim() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to transcribe audio.' });
  }
});

async function startServer() {
  const PORT = 3000;
  const server = http.createServer(app);

  // Real-time bidirectional voice server via Gemini 4 Live (fast default mode)
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', async (clientWs, req) => {
    let session: any = null;
    try {
      const url = new URL(req.url || '/live', 'http://localhost');
      const assistantId = url.searchParams.get('assistantId') || 'aria';
      const voiceParam = url.searchParams.get('voiceName') || '';
      const persona =
        VOICE_ASSISTANTS.find((a) => a.id === assistantId) || VOICE_ASSISTANTS[0];

      const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
      const voiceName = allowedVoices.has(voiceParam) ? voiceParam : persona.voiceName;

      const liveAi = getV1BetaClient();
      const knowledgeTools = ROBO_TOOL_DECLARATIONS.filter((d) =>
        SERVER_KNOWLEDGE_TOOL_NAMES.has(d.name || '')
      );

      const systemInstruction = [
        `You are ${persona.name}, a fast real-time voice assistant (${persona.role}).`,
        persona.personalityPrompt,
        'Speak concisely and naturally. Use the worldwide knowledge tools (Wikipedia, Open-Meteo Weather, REST Countries, Currency Rates) whenever asked about facts, weather, countries, or rates.',
      ].join(' ');

      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          tools: [{ functionDeclarations: knowledgeTools }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onmessage: async (message: LiveServerMessage) => {
            if (clientWs.readyState !== 1) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ type: 'inputTranscript', text: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ type: 'outputTranscript', text: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ type: 'audio', data: part.inlineData.data }));
              }
            }
            if (message.toolCall?.functionCalls?.length) {
              const responses = await Promise.all(
                message.toolCall.functionCalls.map(async (call) => {
                  const res = await executeServerKnowledgeTool(
                    call.name || '',
                    (call.args ?? {}) as Record<string, unknown>
                  );
                  return {
                    id: call.id,
                    name: call.name,
                    response: res.payload,
                  };
                })
              );
              session?.sendToolResponse({ functionResponses: responses });
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ type: 'turnComplete' }));
            }
          },
          onerror: (err: any) => {
            if (clientWs.readyState === 1) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: err?.message || 'Live voice session encountered an error.',
                })
              );
            }
          },
        },
      });

      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify({ type: 'ready', assistantId: persona.id, voiceName }));
      }
    } catch (err: any) {
      if (clientWs.readyState === 1) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            message: err?.message || 'Unable to start Gemini Live voice session.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const payload = JSON.parse(raw.toString());
        if (payload.type === 'audio' && payload.data) {
          session.sendRealtimeInput({
            audio: { data: payload.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (payload.type === 'text' && payload.text) {
          session.sendRealtimeInput({ text: String(payload.text) });
        } else if (payload.type === 'context' && Array.isArray(payload.memories)) {
          const memorySnippet = payload.memories
            .slice(0, 15)
            .map((m: any) => `- ${m.content}`)
            .join('\n');
          if (memorySnippet) {
            session.sendContextUpdate({
              systemInstruction: `Saved user memory for context:\n${memorySnippet}`,
            });
          }
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore close cleanup errors
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Robo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
