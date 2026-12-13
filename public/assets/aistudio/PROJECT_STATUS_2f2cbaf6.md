# Status (2026-12-12)

## Checked (Linux, Java 21, JavaFX 11)
- All modules except robo-backend compile with no warnings; each also with only its declared dependencies
- 21 tests pass: provider adapters against local stand-in servers, routing and fallback, permissions,
  path safety, memory, voice-detection logic, and one full task through the window (creates a .pptx)
- Generated docx, xlsx, pptx and pdf opened with independent libraries
- Settings window and permission dialog opened; refusing kept the file

## Not checked
- `mvn clean install` (Maven Central was blocked), so build files and versions are unproven
- JavaFX 21, Windows, the PowerShell scripts and packaging
- Real OpenAI, Gemini, Claude, Ollama or Tavily calls (no keys); request formats written from
  knowledge of the APIs, not checked against current documentation
- Microphone, speakers, Windows speech, wake word, OpenAI speech
- Opening apps, files and websites
- robo-backend

See docs/roadmap.md for features not built.
