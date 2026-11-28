# Chat Signals automation consolidation

## Status and source of truth

Approved scope: consolidate the existing Auto-Continue HUD into Chat Signals, add bounded session rollover and recovery, a multi-agent dashboard, and migrate the existing ChatGPT-specific quality-of-life tools. Firefox spare-profile QA is required before retiring any legacy userscript. Work directly on main per AGENTS.md. No production browser changes or signing are implied.

M0 audit: complete. M1 foundation in progress: pure marker/wait parsing and continuation decision policy implemented and persisted; HUD, browser adapter and integration tests remain pending. M2–M7 pending. No browser changes or live QA yet. Resume at M1 HUD/adapter. Update this document after each milestone with commit/test evidence and outstanding gaps.

## Baseline

- Chat Signals 0.3.13: Manifest V3, Firefox background scripts and Chromium worker; storage/notifications permissions; local per-tab state snapshots, hashed identity, current document token, response epoch, confidence, reason and terminal evidence. See [observer](../src/content.js), [manifest](../manifest.json), [architecture](ARCHITECTURE.md). Existing state inference is authoritative; don't reimplement it or use page-writable attributes as authorization.
- [Auto-Continue 0.1.13](https://github.com/sguzman/script-monkey/tree/main/userscripts/chatgpt.com/chatgpt-auto-continue): existing standalone HUD, per-conversation Web Lock, fresh user/assistant pairing, observed submission/generation, completion settling, exact plain marker checks, manual gesture cancellation, empty composer/attachment validation, send latch, stop on ambiguous failure, and adaptive waiting. GM storage and notifications are userscript-specific. Rebuild independently in the MIT extension unless source licensing is established. Do not import the legacy AGPL-derived tab-signal implementation.
- Existing HUD defaults: 30 automatic sends (1–100), 3-second delay (1–60), 3-minute fallback wait (1–60), per-event desktop and sound controls. Explicit WAITING durations 1 second–24 hours. Reload is not authorization to restart. Preserve all stop conditions and default behavior.
- [Script Monkey catalog](https://github.com/sguzman/script-monkey#current-userscripts) also identifies force-text-attachment, sticky-copy, current-message-jump and copy-entire-chat. Evaluate each separately at M6. Do not modify other sites or retire legacy scripts before parity QA.
- Existing documentation has historical inconsistencies about favicon observation; unrelated to this campaign. Do not change the observer or favicon behavior incidentally.

## Milestones and gates

| ID | Deliverable | Acceptance |
| --- | --- | --- |
| M0 | Audit and durable plan | Source baselines and integration boundaries recorded |
| M1 | Native Auto-Continue HUD | Opt-in Start/Stop, settings parity, marker parser and adaptive countdown; disabled unless armed; legacy HUD conflict detection; unit and synthetic browser tests |
| M2 | Shared automation state | Internal trusted observer feed, one lease per conversation, finite run budget, local settings and metadata, deterministic lifecycle and reload/disarm behavior |
| M3 | Session rollover | Distinguish confirmed conversation-length limit / explicit CONTEXT_LIMIT from rate, usage, subscription, account, network or ambiguous errors; preserve original chat; bounded handoff with explicit opt-in and verified destination; no duplicate continuation |
| M4 | Error recovery | Cancel pending sends on errors, navigation, user interaction or uncertain delivery; only explicitly safe retries, no blind sends; finite budget shared across lineage |
| M5 | Dashboard | Registry of self-registering loaded tabs, current state, counts, countdown, lineage, global pause and focus existing tab; no tab enumeration or background injection |
| M6 | Quality-of-life migration | Separate toggles for existing ChatGPT-specific tools, user-triggered clipboard/export actions; assess compatibility, privacy and licensing before each |
| M7 | Release readiness | Dependency-free checks, disposable synthetic Firefox/Chromium tests, spare-profile human QA, documentation, packaged build; no automatic install or retirement |

M1 can use an in-memory lease and observer subscription, then M2 hardens the cross-tab registry. Do not ship an active automatic-send path before all its safeguards are wired. Prefer direct node commands over npm; existing checks remain compatible.

## Invariants

- Separate observation, interpretation, automation decisions, effects and presentation. Keep current state semantics, colors, alerts, Queue metadata and other features independent.
- Strict final standalone status markers: CONTINUE; WAITING or WAITING: Ns/Nm/Nh; ALL_DONE, QA_REQUIRED, INPUT_REQUIRED, BLOCKED, CONTEXT_LIMIT. Optional separate MILESTONE. Multiple, malformed, ambiguous or stale markers stop the run. Never authorize a send from restored state, quoted examples or code blocks.
- Only explicitly armed runs may send. One in-flight send, matching fresh reply/route/document, no draft or attachment, stable completion, revalidate immediately before effects. Stop always wins. Never retry an uncertain send. Keep original total send budget and a separate rollover cap (proposed default five); do not reset budgets on rollover.
- Default no automatic restart after reload, discard or browser restart. Persistent metadata may aid recovery, but rearming requires a verified live transfer or explicit user action. Dashboard controls address registered tabs only.
- No network telemetry, private API interception, cookie access, account-limit bypass or forced refresh. No private content in logs, fixtures, commits, notifications or dashboard messages. Use only synthetic test data.
- Existing AGENTS.md prohibits transcript capture and persistent raw text. M3 must explicitly resolve the handoff privacy boundary before implementing it: prefer an assistant-produced bounded handoff and repository checkpoint, ephemeral transfer, opt-in only; durable local storage contains metadata and repository references rather than raw transcript by default. Do not silently introduce raw transcript retention or broad page scraping. Provide a manual copy/paste fallback. Programmatic output extraction may be restricted by the service terms; supported programmatic workflows should use the API. Do not treat a context rollover as a way around usage limits.
- A new chat must be confirmed in the intended project scope before submitting context. If project placement cannot be verified, stop for human review. Keep source conversation intact. No automatic handoff on terminal completion, human QA/input, blocked, or unclassified failures.

## QA and migration

Development QA uses a separate Firefox profile, temporary unpacked extension and a disposable chat. No live profile automation by the development agent. Disable the old Auto-Continue userscript in that QA profile before native HUD testing; leave the production script untouched. Start with a two-send budget. Test exact markers, malformed/multiple markers, stale completion, waiting/default duration, manual Stop, composer draft/attachment, two tabs for the same chat, errors, background completion, route changes, reload, rollover scope and exhausted budgets. Verify existing color/emoji and notification regressions. Only request batched human QA after the implementation and available automated checks are ready.

## Handoff

M1 foundation checkpoint: [automation-core.js](../src/automation-core.js) (057d6baa) and [policy tests](../tests/automation-core.test.cjs) (9e11be50). 74 exact assertions passed in an isolated JavaScript runtime using the same function bodies persisted to source and tests; both files were read back at their commits and matched. Node test runner, full repository checks and browser QA have not been run; direct GitHub checkout was unavailable in the execution environment. No manifest wiring or executable browser behavior changed. The pure core proposes preparation only, not a Send effect. Its inputs must come from trusted in-extension evidence and a bounded structural adapter; a later insertion/send adapter must synchronously latch, revalidate after insertion, and cancel on manual interaction.

Next: M1 HUD and extension storage adapter, then internal observer snapshot wiring without altering inference. The block adapter must classify every top-level reply block and never flatten formatted or quoted content into marker candidates. Keep a fresh-terminal latch across the observer's unread-to-viewed transition; restored observations are never fresh. Before activation, ensure per-conversation lock, matching fresh reply, legacy HUD exclusion, settings parity, bounded scheduling and final composer revalidation. Read AGENTS.md and required observer documents before modifying any detection. Check the legacy userscript's current source when implementing parity. Record actual verification and distinguish isolated tests from authenticated browser QA.
