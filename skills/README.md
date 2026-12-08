# Six-Agent Studio Skills

Each workflow stage loads only its matching compact skill. These are Anthropic-style role skills authored for this local Ollama app; they are not copied official Anthropic files.

| Agent | Skill | Output | Theme |
|---|---|---|---|
| 1 Researcher | `01-researcher.md` | `01-spec.md` | Indigo / Blue |
| 2 Designer | `02-designer.md` | `02-ui.md` | Emerald / Teal |
| 3 Logic Builder | `03-logic-builder.md` | `03-code/` | Amber / Gold |
| 4 QA & Debugger | `04-qa-debugger.md` | `04-qa-report.md`, `04-qa-code/` | Coral / Orange |
| 5 Security | `05-security.md` | `05-security-report.md`, `05-secure-code/` | Crimson / Red |
| 6 Software Packager | `06-packager.md` | `06-package/` | Royal Purple |

The app source and skill wiring live in `server.js`; each request reads only the current skill. See the root README for setup, limits, and workflow details.
