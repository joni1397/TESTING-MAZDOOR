# Six-Agent Software Studio

A dependency-free local web app for a six-stage software workflow through Ollama. Requests go to your configured local Ollama server; no cloud model API is used. Generated code is shown/downloadable, never executed by this app.

## Requirements and start

- Node.js 18+
- Ollama running at `http://localhost:11434`
- A locally pulled chat model (`ollama pull qwen2.5:1.5b`, or use a model already installed)

Run `npm start`, then open **http://127.0.0.1:4173**. Configure `defaultModel`, optional `visionModel`, request timeout, and limits in `config.json`. Use `ollama list` to see installed models. Vision attachments use `visionModel` when configured; without it, image context is omitted with a visible notice.

## Workflow

Enter a request in any language. The interface defaults to English and asks agents to respond in the request language. Process stages in order; each stage has the same layout with its own color, number, name, and robot. While Ollama works, the UI shows an animated indicator and suppresses partial token dumps. Review the result, optionally enter revision guidance, and press **Continue** to revise the current stage or advance. Text files and images can be selected or pasted; browser voice input/read-aloud are optional and degrade gracefully if unsupported or denied.

Skills are in `skills/01-researcher.md` through `skills/06-packager.md`; only the current role skill is loaded into each call. Generated code is returned as files when the model uses fenced blocks with `name=relative/path` (or `path/to/file` as the fence label). Stage 1 and 2 responses are saved as `01-spec.md` and `02-ui.md`. The app does not execute generated code.

## Build ZIP

- Windows: double-click `build.bat`
- macOS/Linux: `sh build.sh`
- Or run `node server.js --build`

The deterministic application archive is written to `dist/six-agent-software-studio.zip`. The in-app **Build ZIP** action packages generated workflow files using the same real ZIP writer. Private environment files, dependencies, caches, and the output archive itself are excluded from the application ZIP.

## Local limits and safety

The server binds to loopback only. Calls use bounded request size, output length, and an abort timeout; model speed still depends on your hardware/model, so zero latency cannot be guaranteed. No generated source is written to disk or run by the server. Keep Ollama available before starting agent work.
