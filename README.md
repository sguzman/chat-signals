# Chat Signals

A Firefox-first, cross-browser WebExtension for observing the **state of a ChatGPT conversation** and representing its identity and state in the browser tab. This is a new implementation, not a relocation of the legacy extension.

**Current status:** v0.4.0 QA candidate in preparation. Native Auto Continue, dashboard, review-only context handoff and three optional convenience controls have passed synthetic installed Chromium tests at 628ba3f. Latest browser-context safeguard and packaging gates must pass before spare-profile Firefox testing. No signed release; do not retire legacy scripts.

## Scope

- **State:** distinguish idle (⚪), submitted (📤), generating (⏳), verifying (🔎), finished (✅), interrupted, length-limited, failed, and unknown (❔). A newly visible assistant turn can establish generation even when Stop is missed; completion still needs fresh reply actions. Preserve observed evidence and uncertainty; never infer response completion from HTTP success or an absent Stop control alone.
- **Identity:** derive a stable, scope-aware conversation key; use color-distance selection in OKLab among allocated open chats. Use a filled square for a normal chat and a circle for project chats. Colors represent identity, **not** response state.
- **Display:** a small state emoji prefix on the tab title. A narrowly bounded observer of the existing title element can restore an active emoji after ChatGPT overwrites the title; it never changes the observed response state.
- **Event alerts:** confirmed completion, connection interruption, response/conversation failure, and conversation-length limit produce distinct short sounds and desktop notification categories. Routine states and 🔔 unread → ✅ viewed remain silent. Notifications never include chat text or titles. Browser audio may be blocked, especially in background tabs.
- **Optional Chat Queue bridge (unreleased):** publishes only versioned phase, epoch, route and freshness metadata through Firefox-attested extension messaging. Missing Queue never disrupts Signals, and no transcript or draft text is shared. Source-to-consumer delivery has passed a disposable Firefox two-addon synthetic-site test; real authenticated ChatGPT behavior remains unverified.
- **Automation:** explicitly armed continuation, bounded sends, adaptive waits, conversation locks and stop-on-uncertainty recovery.
- **Dashboard:** browser toolbar popup with registered-tab counts, countdowns, focus and stop-only Pause all.
- **Optional tools:** current-message navigation, native block Copy and clipboard-to-text attachment (independently disabled by default).
- **Context handoff (review only):** explicit checkpoint, source preserved, same-project destination verification where possible. No automatic submission or rearm. Full-chat export remains in the separate userscript.

## Documents

- [QA checklist](docs/QA-0.4.0.md): temporary install, test prompts, expected outcomes and known limitations.
- [Automation roadmap and verification](docs/AUTOMATION-ROADMAP.md): native Auto Continue, session rollover, recovery, dashboard and migration gates.
- [Convenience-tool migration](docs/QOL-MIGRATION.md): implemented controls and remaining parity boundaries.
- [Historical failure autopsy](docs/AUTOPSY.md): symptoms, evidence, causes known or unknown, counterexamples and regression gates.
- [State and evidence model](docs/STATE-MODEL.md): observer boundaries, transition semantics, unresolved cases.
- [Detailed observability roadmap](docs/OBSERVABILITY.md): additional chat-state dimensions, evidence discipline, and Viewsource-backed research targets.
- [Architecture and QA](docs/ARCHITECTURE.md): strict separation of capture, inference, identity and presentation.
- [Optional Queue publisher](docs/QUEUE-PUBLISHER.md): versioned metadata contract, browser-attested route, historical restore, startup resampling and acceptance limits.
- [Development protocol](AGENTS.md): public-output protection, minimal regression fixes and browser safety.
- [Reference sources](docs/SOURCES.md): original project history, provenance, Viewsource methodology, Mozilla WebExtension references.

## Permanent Firefox installation (unlisted signing)

Firefox Release requires a Mozilla-signed add-on. No listing in the public add-on directory is required.

1. Update local checkout of `main`: `git pull --ff-only`.
2. From the repo root, package **only required extension files**, preserving directory paths:
   `git archive --format=zip --output=chat-signals-0.4.0.zip HEAD manifest.json dashboard.html src icons LICENSE`.
   Verify the entries with `unzip -t chat-signals-0.4.0.zip` and `unzip -l chat-signals-0.4.0.zip`: `manifest.json` and `dashboard.html` must be at the archive root and JavaScript entries must retain their `src/` prefixes (including `src/background.js` and `src/content.js`). Do **not** use `python3 -m zipfile -c` for this archive: it flattens paths and causes missing-script errors. `bsdtar` is supplied by Arch's `libarchive` package and retains the `src/` directory.
3. Sign into [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/developers/) and submit a new add-on. Select **On your own** (unlisted / self-distribution), not **On this site**. Upload the generated ZIP and follow the validation/signing steps.
4. When signing is complete, download the **signed XPI** from the add-on's version page in the Developer Hub. **Do not** rename the unsigned ZIP to XPI and expect Firefox Release to accept it.
5. In the Firefox profile where Chat Signals will live, open `about:addons`, click the gear icon, select **Install Add-on From File**, select the signed XPI and accept permissions. Remove the temporary Chat Signals instance first if installing into the same spare profile.
6. Open a new ChatGPT tab and check the favicon, status, completion chime and desktop notification.

The add-on declares `data_collection_permissions.required=["none"]`: it does not transmit user data outside the local browser. It uses session storage for currently registered hashed chat identities and local extension storage for up to 2048 hashed identity-to-color assignments plus up to 512 recent per-tab response-state snapshots (14-day expiry). No raw conversation URLs, titles or text are saved, and there is no telemetry.

Unlisted/sideloaded releases **do not automatically update** from this GitHub repo. Unless a supported signed update URL is configured later, new releases must be signed and installed manually. Do not commit AMO account credentials or signing keys to this repository.

## Development installation

**Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select this repository's `manifest.json`. This lasts until Firefox restarts; permanent installation normally requires signing. No script touches an existing browser profile automatically.

**Chromium/Edge:** use the browser's extensions page, enable developer mode, and select **Load unpacked** on this repository directory. These are developer-only installation instructions; no published store release exists.

Disable the historical ChatGPT Tab Signal extension before trying Chat Signals in the same browser profile. Running both would create competing title and favicon writers. Already-open ChatGPT tabs are not automatically updated or reloaded after installing/reloading Chat Signals; open a new chat page for an unambiguous test.

Chat Signals requests desktop notifications using Firefox/Chromium's `notifications` permission and plays short Web Audio cues on confirmed events, in foreground and background tabs. A notification preserves the **conversation's color and shape**, with a small contrasting severity emblem: checkmark for success, exclamation for warnings (including limit), and cross for errors. The tab favicon never receives this emblem. An invalid supplied icon falls back to the bundled icon. Notifications never include chat titles or message text.

| Event | Category | Sound | Message |
| --- | --- | --- | --- |
| ✅ or 🔔 response finished | Success | Two ascending notes | Response finished. |
| 🔌 connection interrupted | Warning | Two descending notes | Connection interrupted. |
| ⚠️ response/conversation failure | Error | Two simultaneous, mildly dissonant notes | A response or conversation failed. |
| 🛑 conversation length limit | Warning | Three descending notes | Conversation length limit reached. |
| ⚪ idle, 📤 submitted, ⏳ generating, 🔎 verifying, ❔ unknown | Neutral | Silent | None |
| 🔔 unread → ✅ viewed | Neutral (read acknowledgment) | Silent | None |
| Interrupted → generating/verifying (recovery) | Neutral | Silent by default | None |

Each **event kind is emitted once per response epoch**, even if the UI re-renders the same error. A later distinct response may generate a new event. A confirmed completion after an earlier interruption can produce a single success cue. Errors and limits detected on an already-open page without an active response attempt do not trigger alerts.

The categories live in Chat Signals; Firefox/Chromium basic notifications do not provide reliable OS-wide severity coloring. The chime volume and motifs are currently fixed; preferences can be added after the events prove reliable in live use. Firefox's OS notification service and browser audio/autoplay policy determine whether you actually see or hear the cues. A scheduled sound is **not** proof of audible playback.

The chimes are synthesized inside the extension; no external sound files or changes to `config-store` are required. Web Audio is unlocked by the user's normal Send action where permitted. If the browser suspends or blocks Web Audio in a background tab, it may be silent; the notification is a separate channel. The current diagnostics expose non-sensitive `data-chat-signals-sound` (`scheduled` or `blocked`) and `data-chat-signals-notification` (`requested` or `unavailable`), but these do not prove OS delivery. There is no background keep-alive, auto-popup, or chat data logging.

**After updating the development extension**, Firefox may require accepting the new `notifications` permission, and a page reload may be needed for the new content script.

Run `node scripts/check.cjs && node --test tests/*.test.cjs` for dependency-free unit/safety tests. CI tests the observer on synthetic Firefox and Chromium pages, and separately loads the **actual unpacked extension** with its Manifest V3 background worker in a disposable Chromium profile. Firefox add-on manifest lint also runs. These checks do **not** demonstrate installed-extension behavior in Firefox or authenticated live ChatGPT compatibility; those remain the purpose of spare-profile dogfooding.

## Status and limits

This repository starts with **independent MIT-licensed code**. The historical extension in [script-monkey](https://github.com/sguzman/script-monkey/tree/main/extensions/chatgpt-tab-signal) was adapted from an AGPL-3.0 upstream; its source has **not** been copied here. Past failure findings are technical, independently written descriptions.

No real ChatGPT profile, conversation text, cookies, authentication, screenshots or private captures are committed, logged, transmitted or used as fixtures. Synthetic tests are not a claim of live-site compatibility.

Develop directly on `main`. Do not bulk-inject into existing tabs or refresh them during upgrades. An ordinary install may require Firefox extension signing; unpacked/temporary testing is separate from a signed release.


### v0.3.3 — Firefox Developer Edition hardening

- A *visible, exact* "Connection interrupted. Waiting for the complete answer" banner is recognized as 🔌 even when ChatGPT renders it as a plain div without an alert role. Detection remains bounded and excludes assistant message bodies. When the banner disappears, Chat Signals enters 🔎 verifying unless the reply resumes with observable generation evidence; recovery alone is not completion.
- Completion cannot override an outstanding interruption banner. Repeated appearances of the same interruption during one response epoch do not produce repeated alerts.
- Chime gain increased by about 7 dB, maintaining the same short motifs and per-event deduplication. Actual audibility still depends on the browser's audio policy and the system audio output.
- Clicking a Chat Signals desktop notification now selects the **existing source tab** and asks Firefox to focus its **existing window**, without opening another tab or navigating to a private URL. On Hyprland, the `config-store` `machine/eosbox` focus rule additionally needs to match the `firefox-developer-edition` class. Window managers may apply their own focus policies.
- No change to the conversation color allocator, favicon rendering or data collection permissions.

### v0.3.4 — Notification severity visibility

The OS notification API exposes basic notifications, not native success/warning/error urgency levels. To make the existing event categories distinguishable, the extension now overlays a small, high-contrast **check / exclamation / cross** on the *notification-only* 32px conversation-color icon. Limit reached remains a **warning**, following the existing event classification. No changes to tab favicon/color allocation, notification deduplication, sounds, event-state transitions, or required permissions. A focused browser test asserts that every event receives an emblem while the tab favicon stays unchanged.

### v0.3.5 — Direct notification click activation

When a notification is clicked, Chat Signals dispatches `tabs.update({active:true})` and `windows.update({focused:true})` for the existing originating tab as soon as the browser supplies that tab's window ID. Unlike v0.3.4, this path no longer waits for the serialized storage chain, which could delay the focus request beyond Wayland's click activation window. `isClickable:true` is explicit in the notification options. The handler ignores unrecognized IDs, closed tabs, and tabs known to have navigated off chatgpt.com; it never creates a new tab or reads chat content. This is an extension-side mitigation, **not a guarantee** that the Linux notification daemon forwards a click event or Hyprland honors cross-workspace activation. If live clicks still fail, check the active Mako click binding and whether eosbox has loaded its Firefox Developer Edition `focus_on_activate` rule rather than broadening permissions or adding unrelated functionality.

### v0.3.6 — Independent in-page favicon recovery

A loaded ChatGPT conversation can retain the correct title/state emoji while ChatGPT independently rewrites, appends, or replaces its favicon links. Title updates are **not** a reliable trigger for repairing favicon drift. Chat Signals now watches only relevant favicon link changes inside `document.head`, coalesces repaint requests, reasserts the already allocated color without modifying title/state, and caps repairs at 12 per minute per document with a deferred retry when that limit is reached. The observer and timers are disconnected on unload. Tests exercise favicon-only overwrites and late icon insertion in both Firefox/Chromium synthetic pages, and in the installed-extension smoke test. This does not forcibly load Firefox's lazily restored background tabs; their initial icons remain constrained by Firefox's on-demand restoration.

### v0.3.7 — Recognize generation after restoring an active conversation

When an already-generating conversation is opened/reloaded, the content script must classify the **live** Stop control rather than depend on the original Send gesture. The October 2026 ChatGPT composer can represent Stop using an unlabeled button with a specific square SVG path, so previous named-button-only detection could incorrectly leave an active response at ⚪ idle. Detection now includes the observed composer-scoped SVG path and a Stop streaming label. Limited compositor-control attribute observation catches in-place Stop-to-Send glyph changes as well as the existing structural changes. Tests cover active-on-load, in-place completion of the Stop control, and the same icon outside the composer not counting. No saved transcript/response data, new permissions, or changes to notification navigation, favicon logic, or audio. A conversation with no live Stop or other trustworthy activity evidence still cannot be asserted to be generating merely because an earlier session was busy.

### v0.3.8 — Explicit input-stream failures

A visible, unlabelled `Error in input stream` status beside Retry is now classified as a failed response (⚠️), not a successfully completed unread response (🔔). A bounded exact-phrase search inspects only short status-like elements outside transcript bodies; normal assistant content containing those words is ignored. A new stream-failure notice outranks a fresh Copy control and may correct an earlier inferred completion. Notices already present when Retry is submitted are treated as stale for that response attempt. Existing favicon identity, notification categories, sounds, browser permissions, and tab navigation are unchanged. Unit and synthetic browser coverage are not substitutes for live Firefox verification.

### v0.3.9 — Grace period for recoverable connection interruptions

The page continues to show 🔌 immediately when the exact ChatGPT connection-interruption banner is visible, but the extension waits five seconds before issuing a desktop warning or warning sound. It issues that warning only when the same conversation, response epoch and visible interruption still exist. If the banner clears, the response resumes, or the conversation changes, the pending warning is canceled. An interruption that remains visible beyond the grace period still warns once per response epoch. Confirmed failures, conversation-length limits and successful completion keep their existing immediate notification behavior. No changes to identity colors, favicon behavior, notification click focus, browser permissions or message data collection. The warning subtype in the reported live example was not captured; the change addresses a known transient-interruption warning path without claiming that it explains every possible warning.

### v0.3.10 — Stable color assignment without losing active-chat separation

Previously the content script immediately painted a provisional hash-derived swatch, then repainted with the background's per-session OKLab allocation. On extension reload the session-only allocation could change with the order in which Firefox restored chats, so colors appeared unstable. The content script now waits for the registered allocation and paints the assigned favicon only once, falling back to a deterministic swatch if registration fails. The background remembers the assigned palette swatch by hashed, scope-aware conversation identity in `storage.local`, retaining the most recently added 2048 identities. Previously allocated colors survive extension reloads and browser restarts; first-time assignments continue maximizing OKLab distance from currently registered conversations. Eviction when the cap is exceeded, clearing extension storage, or failures of persistent storage can permit reallocation. Colors are identities, not response states. No changes to sound, notification, state inference, tab navigation, or permissions.

### v0.3.11 — Find terminal controls in deeply formatted replies

Some long responses contain more than the bounded reverse DOM walk of 768 elements between the final Copy control and the inner assistant marker. On such pages, even an available terminal Copy control can be missed, leaving the tab in 🔎 verifying after Stop disappears. The observer now recognizes the containing conversation-turn wrapper directly from any descendant near the tail and checks for a contained assistant marker, without reading answer text, walking arbitrarily long messages or searching the entire page for Copy controls. User-only turn wrappers are skipped. A synthetic regression includes 1,200 descendants, a stale Copy control in the previous reply, and a new final Copy control. This does not change completion criteria, colors, alerts or background behavior. The precise live DOM cause of the reported stuck 🔎 state has not been captured, so this release addresses a confirmed susceptible code path rather than claiming full live-site verification.

### v0.3.12 — Background-tab completion observation

Some completed responses remained ⏳ or 🔎 until their tab was visited. The observer's 250 ms setTimeout scheduling can be throttled in background tabs, and its mutation filter missed certain completion transitions: removed composer Stop buttons whose scoped selector no longer matches after detachment, in-place toolbar relabeling/visibility changes, and CSS-hidden yet mounted Copy controls.

While a response is active, relevant composer-control and assistant-action-footer mutations now trigger one coalesced microtask reconciliation, independent of the ordinary timer. The observer examines only scoped DOM structure/control attributes, not message text. A Copy control structurally owned by the latest assistant turn is considered even if CSS hides it pending hover; it still cannot establish completion while Stop is present, and fresh-reply, baseline, and visible-error safeguards remain in place. Nonterminal streaming text remains ignored.

Synthetic Firefox/Chromium smoke coverage includes hidden-page completion, Copy made available before or after Stop disappears, unread 🔔 before focus and viewed ✅ after focus, without duplicate sounds. No new permissions, cross-tab injections, reloads, network interception, favicon or notification behavior changes. This fix cannot observe content in Firefox tabs that the browser has genuinely suspended/discarded, nor certify a response if the site does not expose terminal controls in its DOM.

### v0.3.13 — Restore last-known response states after extension reload

Previously only conversation favicon colors were persisted; the in-memory response tracker reset every conversation to ⚪ on a new extension document, losing recent ✅/🔔/⚠️/🛑/🔎 state and unread status. Chat Signals now saves the last observed phase, unread/viewed flag and response epoch in a small local extension storage ledger keyed by browser tab ID and hashed conversation identity. Its records contain no titles, transcript text, raw URLs or DOM tokens; they are bounded to 512 tabs and expire after 14 days. Closed tabs are cleaned up, and mismatched conversation identity/document tokens cannot update another tab's record.

On registration, the page waits for the stored snapshot before publishing a fresh title, rather than briefly painting a fabricated ⚪. A restored terminal result (including an unread 🔔) remains a last-known state without replaying desktop alerts or sounds. A previously generating or submitted response without a currently visible Stop control is restored as 🔎 verifying rather than falsely claiming ongoing work; a live Stop control or explicit failure notice takes precedence. A foreground tab may acknowledge restored 🔔 as ✅. New user submissions replace the restored historical state. Unloaded tabs cannot run the content script, and tab-ID reuse across a browser restart cannot be treated as reliable state continuity.

**Migration limit:** v0.3.12 did not save prior response snapshots, so the first update cannot recover states already lost in an earlier extension reload. Later reloads can recover observations saved by v0.3.13. Unit and synthetic browser fixtures do not substitute for live Firefox testing.

### v0.4.0 — Consolidated automation QA candidate

Native Auto Continue, shared session registry, recovery, toolbar dashboard and three optional convenience tools. Context handoff supports review-only checkpoint delivery where project and browser context are verified; automatic resumption and lineage are not implemented. Full-chat copying remains separate. The candidate is intentionally unsigned and not a production replacement until [spare-profile QA](docs/QA-0.4.0.md) passes. CI uploads the extension files directly as one installable ZIP after synthetic browser tests pass; no nested archive. Artifact filenames include the manifest version and a 12-character commit hash (`chat-signals-<version>-qa-<commit>.zip`). No new extension permissions.
