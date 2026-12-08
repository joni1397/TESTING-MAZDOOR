# Six-Agent Studio Skills

These are standalone, Anthropic-style role skills in compact `SKILL.md` format. Load the matching skill for each agent; do not load all six into every model call. Keep only the approved prior-stage artifact and the current task in context.

## Mapping

| Agent | Skill | Primary deliverable | Theme |
|---|---|---|---|
| 1 Researcher | [`agent-01-researcher/SKILL.md`](agent-01-researcher/SKILL.md) | `01-spec.md` | Indigo / Blue |
| 2 Designer | [`agent-02-designer/SKILL.md`](agent-02-designer/SKILL.md) | `02-ui.md` | Emerald / Teal |
| 3 Logic Builder | [`agent-03-logic-builder/SKILL.md`](agent-03-logic-builder/SKILL.md) | `03-code/` | Amber / Gold |
| 4 QA & Debugger | [`agent-04-qa-debugger/SKILL.md`](agent-04-qa-debugger/SKILL.md) | `04-qa-report.md`, `04-qa-code/` | Coral / Orange |
| 5 Security | [`agent-05-security/SKILL.md`](agent-05-security/SKILL.md) | `05-security-report.md`, `05-secure-code/` | Crimson / Red |
| 6 Software Packager | [`agent-06-packager/SKILL.md`](agent-06-packager/SKILL.md) | `06-package/` | Royal Purple |

## Integration note

The six-agent application source was not present when these skills were added. These files are ready to connect, but runtime wiring, UI verification, Ollama request/timeout tuning, and end-to-end testing must wait for the app files. Do not claim those integrations are complete until verified in the application.

The app should preserve its unified layout, per-agent color/number/name/avatar, English-default UI with multilingual input/output, text/image/file/voice support, animated working indicator, and revision box with a Continue approval gate after each stage. UI animation should be client-side and independent of model streaming. Ollama cannot guarantee zero latency; use bounded context/output, non-blocking requests, cancellation, and explicit timeouts to keep the UI responsive.
