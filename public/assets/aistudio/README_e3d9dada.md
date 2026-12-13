# Robo

A desktop AI assistant for Windows 10/11 in Java 21: chat by text or voice with OpenAI, Gemini,
Claude or local Ollama models, and let it work on files with your permission.

## Start
Install JDK 21 and Maven 3.9+, then in PowerShell from this folder:
```
powershell -ExecutionPolicy Bypass -File scripts\build.ps1
powershell -ExecutionPolicy Bypass -File scripts\run-desktop.ps1
```
Then open Settings, AI models: add a key (or point to Ollama), press Check, pick a model, Save.

## Things to try
- "Explain recursion with an example"
- "Create a presentation about artificial intelligence"  (saved in Documents\Robo)
- "Remember that I prefer short answers"
- "Open notepad"  (asks first)
- Press Talk and speak

More: [setup](docs/setup.md), [architecture](docs/architecture.md), [tools](docs/api-reference.md),
[status and limits](PROJECT_STATUS.md), [roadmap](docs/roadmap.md).
