# Multi-provider collaboration and native parity campaign

## Approved scope and release invariant

Extend Chat Signals, not the historical extension or standalone Script Monkey userscript. Work on main, Firefox first, dependency-free, independent MIT implementation. The default and only continuation mode is manual dry run: explicitly arm, observe, remind, optionally prepare an unsent draft, and let the user submit. No automatic prompt submission, simulated Send/Enter, unattended provider-to-provider exchanges, automatic retry, account-limit bypass, or automatic rollover. Read-only reminders must remain available. No production installation, signing or retirement of existing scripts without acceptance and explicit user action. Manual submission alone does not establish compliance with provider terms; evaluate current terms and supported interfaces before new provider integrations.

Keep existing observation, identity, alerts, Queue metadata, state trust boundaries, and privacy protections independent. No raw transcript collection, background clipboard reading, persistent message text, telemetry, private endpoints or credential access. Review transfers are explicitly user-selected/pasted material, previewed with source and destination, ephemeral and individually approved; no implicit extraction or transmission. Do not relax AGENTS.md to implement this plan. Persist opaque provider-scoped associations and non-content review metadata only. A later API-based automated workflow is not approved by this campaign.

## Baseline and A01 audit — complete (static evidence)

Native v0.5.0 at [5e17bc6](https://github.com/sguzman/chat-signals/commit/5e17bc600eb2efdcb695de21ebf59f0241ad7de5): checks, manifest validation and synthetic browser smoke all reported success for exact commit. Authenticated Firefox QA remains open. First-turn diagnostics were added, not verified against a live first turn. No installed version or signed artifact was inspected.

Reference: standalone [manual dry run v0.2.15](https://github.com/sguzman/script-monkey/tree/main/userscripts/chatgpt.com/chatgpt-auto-continue), whose README records December 9 reasoning acceptance (High to Medium, Medium to High and KEEP) and 110 synthetic regressions. This is documented historical evidence, not a new test run.

| Capability | Native evidence | Gap / disposition |
| --- | --- | --- |
| Manual-only continuation | automation-controller.js: ready/prepare/confirm; automation-runtime.js: draft insertion and confirmation only | Maintain no-submit invariant; core authorizeSend name and old comments are misleading, not evidence of a click path. Audit effects and rename carefully when touching core. |
| Default draft and read-only mode | automation-settings.js: prepareDraft=true; runtime: unsafe composer -> Ready | Preserve text/attachments and test zero mutation in read-only mode. |
| Reasoning footer | automation-core.js: status/milestone parser; automation-dom.js: bounded candidate blocks | No dedicated reasoning recommendation path in inspected modules. A02: strict parser, exact Medium/High/KEEP, malformed/duplicate/stale rejection, user-reviewed recommendation first; any optional supported selector change must be independently verified and never submit. |
| Persistent armed intent | runtime/controller explicit lock and arm; bridge cancels/reacquires on route transitions | A03: reconcile standalone pause/resume UX with native trust boundaries. Restore intent only, not authority; require fresh manual turn, never stale replay. Explicit Stop/Kill wins. |
| HUD | automation-hud.js fixed lower-right panel, Start/Stop/settings | A04: draggable/collapsible/dismissible, accessible restoration, no duplicate panel, no global focus theft; compare standalone behavior. |
| Marker attachments | automation-dom.js: bounded neutral wrappers, unknown output opaque; core requires status final | A02/A05: compare standalone trailing attachment fixture; accept only positively classified neutral file-card structure, reject arbitrary trailing prose. |
| First-turn ownership | bridge startup gesture, scope assignment, timeout and diagnostics | A05: validate with existing and fresh chat fixtures; unresolved authenticated behavior batched at A06. Never weaken evidence to clear a timeout. |
| Version/install | manifest 0.5.0, docs/QA-0.5.0.md | A06/A07: exact-commit CI, disposable Firefox profile, explicit acceptance; package/signing process separate from production install. |

## Campaigns and acceptance gates

| ID | Deliverable | State |
| --- | --- | --- |
| A01 | Baseline, native parity audit and durable roadmap | Complete |
| A02 | Reasoning footer and recommendation parity; attachment marker regression | Advisory/attachment automated gates passed; selector actuation deferred, live QA pending |
| A03 | Persistent armed intent with safe pause/resume | Implemented; automated gates passed; reminder-only restore, live QA at A06 |
| A04 | HUD usability parity | Collapse, movement and reversible dismissal implemented; browser gate pending |
| A05 | First-turn detection and diagnostics regression | Pending |
| A06 | Exact candidate checks and batched authenticated spare-profile QA | Pending |
| A07 | Reproducible packaging and signed-install candidate; signing requires user action if needed | Pending |
| B01 | Provider contract and isolated ChatGPT adapter, unchanged semantics | Pending |
| B02 | Gemini identity and route scoping | Pending |
| B03 | Gemini supported/allowed response-state observation, conservative uncertainty | Pending |
| B04 | Gemini favicon/state display | Pending |
| B05 | Gemini notification/chime events | Pending |
| B06 | Unified dashboard with provider namespaces | Pending |
| B07 | Isolation, lifecycle and browser regression checks | Pending |
| C01 | Explicitly link two existing registered conversations | Pending |
| C02 | Primary/reviewer role metadata | Pending |
| C03 | Persistent opaque associations, unlink/delete controls | Pending |
| C04 | Manual user-selected review material handoff, preview and confirmation | Pending |
| C05 | Ephemeral commentary staging with provenance | Pending |
| C06 | Freshness, duplicate and stale-review guards | Pending |
| C07 | Privacy and conversation isolation acceptance | Pending |
| D01 | Configurable reviewer instructions | Pending |
| D02 | Proofreading, adversarial review, alternative approaches | Pending |
| D03 | Configurable review reminders, not automatic dispatch | Pending |
| D04 | Explicitly approved commentary included in unsent continuation draft or manual copy | Pending |
| D05 | Milestone and negative-result review reminder policies | Pending |
| D06 | Multiple reviewers per primary, independently confirmed transfers | Pending |
| D07 | Content-free review history and diagnostics | Pending |
| D08 | End-to-end acceptance and release documentation | Pending |

## Verification and handoff

Use synthetic fixtures and pinned CI; do not publish private inputs. Test no submission, read-only behavior, nonempty drafts, attachments, cancellation, reload, route changes, locks, provider isolation, stale/duplicate reviews, explicit transfer approval, and no content persistence. Reviewer output is untrusted advisory text, not a command, authorization marker, or source of automation state. No changes to browser behavior in this documentation checkpoint. Next: A04 HUD usability; A02 selector actuation remains explicitly open. Read AGENTS.md and applicable state/architecture docs before altering detection. Update this file with exact commit, test and QA evidence at each milestone. Existing manual-first roadmap and QA remain authoritative for historical gates; latest exact-commit CI corrects their older pending-CI notes.


### A02 checkpoint

- Strict optional reasoning footer, bound to the same schedule and fresh reply: 9eb54c5, 430e437. Isolated policy harness: 98 assertions passed.
- Native advisory recommendation retained through Ready and cleared on next fresh turn or Stop; allowlisted HUD presentation: 4d01f60, 8ac00f8, df9d955, 900bd5a. Isolated controller/HUD harness: 144 assertions passed.
- Narrow trailing attachment classification, inspired by the documented standalone structural fixture (not copied code): 2cfa3cc, 3cd6335, 60a05f5, 398ab55. Isolated core and structural DOM harness: 131 assertions passed, including extra prose, unknown shapes, mismatched extension, duplicate markers and footer placement. Only a content-free attachment kind crosses into policy; no filename storage or publication. Supported shape is deliberately narrower than the standalone parser: nested DIV/SPAN flex card, overflow evidence, titled/truncated filename and allowlisted matching type; other variants remain fail-closed.
- All source/test writes above were read back at their exact commits and matched. Exact-commit workflow query at 398ab55 returned no runs yet; full Node and synthetic browser gates are unverified. No authenticated acceptance, production install, or new browser permission.
- Remaining: inspect exact CI and fix any regressions; test attachment behavior in real synthetic renderer and review bounded card recognition; assess reasoning-control parity against supported interface and existing user-reviewed dry-run invariant. No automatic submission or selector effects added. Keep recommendations advisory unless a supported, explicitly authorized selector operation is established. Advance to A03 only after the A02 automated gates are satisfied; batch live acceptance at A06.

### A02 advisory selector verification checkpoint

- The expanded browser fixture at 63a684a adds 16 actual DOM assertions for file-card and reasoning footer parsing. Exact-commit CI observation: Firefox extension manifest validation: success (run 48705068861); Synthetic browser smoke: in_progress (run 48705068942); Chat Signals checks: success (run 48705069083).
- Added read-only native reasoning selection verification: 8aba11f, a4da56c, b75bbfc, f5d4805, 9ebad2b. Only a unique visible enabled reasoning button within the unique active composer is eligible; only exact Medium/High values are recognized. Ready HUD reports match, mismatch or unverified; KEEP leaves selection alone. No control clicks, focus changes or submission, and no new permissions or retained effort history. Selection is advisory and checked during existing Ready HUD updates, not a new timer.
- Isolated HUD harness: 106 assertions passed; all five changes read back exactly; eight additional disposable-browser assertions authored, not yet executed in this checkpoint. Browser syntax checked. Automated selection parity remains open; do not claim live verification of the native selector. The historical standalone implementation is unchanged.
- Next: review the newest exact CI, then resolve whether selector actuation can be provided within the approved manual-first constraints. Batch live acceptance at A06. No production deployment.


### A02 automated gate result and A03 foundation

All three workflows passed at 63a684a, 9ebad2b and 2734d54 (latest runs: checks 48705423695, manifest 48705423761, browser 48705423744). Advisory recommendation and selection verification plus narrow attachment support are verified in synthetic CI, not authenticated Firefox. Automatic reasoning selector actuation is not implemented; preserve advisory manual selection and evaluate supported options separately without delaying independent A03 work. No claim of full Tampermonkey parity.

A03 policy foundation: src/automation-intent.js (7c52be2), tests/automation-intent.test.cjs (b7ca2e9), 37 isolated assertions passed, exact commit readback verified. Record is only version and hashed conversation key, one per browser tab's extension session. No raw URL, transcript, document token, epoch, timer, lease, draft or prior completion is persisted in the intent. A matching route returns await-manual, another route returns suspended; no record can restore run authority. Explicit arm/clear requests require current registered key, document token, scope and browser-owned live route. Stale caller, cross-route arm and unknown fields rejected. Clearing the tab intent also clears suspended intent. No manifest/background/bridge integration yet; no executable browser behavior changed.

Next: wire the policy into the serialized browser-owned session registry; validate senders and live routes, preserve intent on registration replacement, clear on explicit Stop and global pause, remove on tab close. Test navigation and reload, stale document/scope, duplicate tab and storage failure. Only an explicitly observed fresh manual turn can begin a new live monitored cycle; never use restored intent as permission to adopt historical work, prepare a draft or submit a prompt. Keep intent presentation distinct from lease/active state. Batch live acceptance at A06. Full Node and browser CI for the new foundation pending.

### A03 background integration checkpoint

Wired intent policy into the background manifest and worker (6f3a1af, 1c8ab7b), static safety inventory (6217e80), and actual background-handler fixture (68214d8). Chose a separate strict extension session ledger indexed by browser tab ID, instead of putting intent inside the existing best-effort color registry: unrelated color/state writes cannot resurrect intent, and failed intent storage writes are not acknowledged. The existing registry still gates all intent messages by extension sender, top frame, current document/scope and browser-owned live route. Registration returns only a finite advisory intent status; no run state. Global dashboard pause clears the ledger before sending stop messages and reports whether clearing succeeded; tab removal attempts cleanup. Existing tab session only, no persistence across browser restart promised. Content bridge and HUD do not yet consume this endpoint, so no restored behavior is enabled. Syntax and exact readback passed; new background fixture authored but not executed in this turn. Next: verify CI, add storage failure and cross-tab tests, wire explicit local Start/Stop and dashboard clear-result handling, then add fresh-turn-only resume. No automatic submission or provider interactions added.

### A03 storage and CI repair checkpoint

At 22f0eba, browser smoke (48770997139) and manifest validation (48770997017) passed; Node checks (48770997062) failed solely because the exact expected background script list in tests/manifest.test.cjs omitted the newly added intent module. Fixed the assertion at 686322b without relaxing permission or host checks. New changes: strict persisted registry reads and positive scope validation for intent requests, truthful global clear failure result (e83f8d0); regression fixtures for rejected storage reads/writes, duplicate-tab isolation, sender/frame rejection and failed global clear (1e3400f6); dashboard reports clearing acknowledgment separately and permits explicit global pause even when the current registered report list is empty (7494d0d). Corrected progress accessibility label to manual follow-ups. All four files passed syntax checks and exact-commit readback; new Node and installed-browser results pending. A failed clear is not claimed successful. No content bridge Start/Stop persistence or restored-intent execution is wired yet; next implement explicit local controls, guard delayed acknowledgments against navigation/disposal/global pause, and then test fresh-manual-turn lifecycle. Keep dry run sole mode and no automatic submission. A02 automatic reasoning selector remains outstanding.

### A03 local controls checkpoint

Exact CI at cf52786 passed all three workflows (checks 48774480409, manifest 48774480425, browser 48774480379). Explicit Start on an existing registered chat now requests advisory intent persistence when the existing runtime accepts the start request; Stop stops the runtime synchronously and requests clearing; global pause passes its actual clear acknowledgment. Registration and HUD display intent separately from execution state. Late intent write replies are ignored after a newer operation, route change, global pause or disposal. Restored intent is displayed only; explicit Start is still required. Suspended intent can be cleared before arming a different registered chat. Fresh unassigned-chat persistence, automatic fresh-manual-turn monitoring and race integration tests remain open. Failed storage acknowledgments remain visible; existing manual run does not depend on persistence. Changes b12181a, cfdf5e0, 5817ee7, b722845, 9775fac; exact readbacks and syntax checks passed; isolated HUD harness 116 assertions passed. Full CI and authenticated QA of these changes pending. Next: add actual bridge lifecycle race fixtures and repair any issues before enabling fresh-turn restoration. No automatic submission or selector interaction.

### A03 cancellation race verification

All three exact-commit workflows at ec1158a passed (checks 48775542780, manifest 48775542807, browser 48775542802). Added an actual bridge fixture with injected runtime/HUD and controlled deferred storage acknowledgments at db94d7a. The isolated bridge harness passed 37 assertions including existing completion-witness tests: restoration is advisory, explicit Stop wins against a late arm acknowledgment, global pause wins, old-route acknowledgment ignored, failed clear reported unverified, disposal ignores delayed replies. Exact commit readback verified. This proves local presentation/callback behavior, not all background concurrency cases or authenticated behavior. Next: fresh manual turn monitoring and assigned-new-chat persistence, with fresh registration/read checks and no execution authority from historical responses. Keep existing explicit Start fallback until the new path is verified. No production behavior changed this slice. Full CI for db94d7a pending.

### A03 fresh-manual-turn restoration

Implemented restored-intent reminder monitoring (runtime c035ebd, bridge 7d54d3a, content fe886ce, HUD ffd6b7f). A trusted gesture on the unique live composer is captured before tracker submission recording; the saved intent is rechecked with the background and preferences read. A new observed epoch exactly one greater than the captured baseline, same route/document/lease key, nonhistorical activity and a bounded 9-second check are required. The runtime rechecks the baseline at lock acquisition. Stop, explicit Start, navigation, global pause and disposal invalidate pending reads. Restoration is deliberately reminder-only (prepareDraft and rolloverOffer false); explicit Start remains the separate path to enable unsent draft preparation. No historical completion is adopted and no submission effect exists. Isolated runtime/bridge/HUD harness passed 342 assertions, including restored baseline rejection, lock cancellation, no insert/submit, trusted gesture, and late global pause. Test files persisted (runtime blob 867c1c82cf0468d4ebe1a479b8484657ceab6fbf; HUD da886f7; bridge 42bad2d). Source and final test readbacks verified; full exact-commit CI and authenticated acceptance still pending. Remaining A03: assigned-new-chat intent persistence, review actual Firefox behavior and integration edge cases, then finish automated gate before A04. A02 selector actuation remains deferred. No production installation.

### A03 assigned-new-chat persistence checkpoint

Exact CI at 8b60bb6 passed all three workflows (checks 48778085429, manifest 48778085372, browser 48778085376). Assigned-new-chat intent persistence implemented at 4acaea6, 1a5f362, 085a9cb, with fixture 5d17597. The explicit landing Start and trusted first Send remain required; no intent is stored for the landing itself. After same-scope assignment and existing first-user/epoch evidence, wait for the assigned registration within the existing first-turn deadline; if registration explicitly fails, retain the ordinary first-turn monitoring path without claiming persistence. Only a successful start request on a registered assigned conversation initiates the intent write. The fixture checks pending registration, successful registration, unavailable registration, Stop, global pause and navigation. Isolated bridge harness passed 102 assertions (using a narrow synthetic URL shim because the JS harness lacks URL); all four files passed syntax checks and exact commit readback. New exact CI and authenticated acceptance are pending. A03 remains open until CI and review of registration/first-turn interactions pass; batch live acceptance at A06. A02 automatic selector actuation remains deferred. No automatic submission, new permissions or production installation.

### A03 automated gate and A04 compact HUD

All three exact-commit workflows at d5437f1 passed: Node checks 48779924983, manifest validation 48779924851, synthetic browser smoke 48779924744. A03 implementation and automated gates are closed; authenticated Firefox acceptance remains at A06. Restored monitoring is reminder-only, and session intent is not promised across browser restart. A02 selector actuation remains deferred.

A04 begins with a document-local, trusted compact/expand control, accessible name and expanded state, no stored preference or run mutation. Status, Start and Stop remain visible and update while compact; optional details/settings are hidden without destroying current state. No automatic submission or new permissions. Regression fixture exercises mounted HUD, trusted/untrusted toggles, live countdown, Stop, duplicate guard and disposal. Isolated HUD harness 134 assertions passed. Full CI pending. Next: viewport-bounded dragging and a reversible, safe dismissal control, browser fixture and final A04 gates.

### A04 movable HUD checkpoint

Implemented viewport-bounded movement (9f52e6e), with a dedicated trusted pointer-capture handle, arrow-key movement (Shift for larger increments), Home and an explicit settings reset button. The HUD clamps to the current viewport on resize and rendering; the details area scrolls on short screens while the header, Stop and status remain visible. Only extension-owned UI moves; no page DOM content, runtime, preferences or storage are modified. Placement remains document-local, intentionally reset on reload. Pointer capture and the resize listener are cleaned up on disposal. Isolated HUD harness passed 161 assertions (fixture f86230f), including wrong pointer, untrusted input, clamping, keyboard focus, reset, resize, disposal and unchanged runtime/storage. Added trusted pointer/keyboard Firefox and Chromium browser smoke fixture (373e9f1), which retains the closed shadow reference only in disposable synthetic tests. Source/test exact-commit readbacks verified. At the start of this iteration all three compact-HUD workflows at 78ad38c were queued (48783897710, 48783897695, 48783897608); no pass claimed. New browser tests await CI. Next: reversible dismissal with an always-accessible restoration path; then review all A04 exact-commit CI. A02 selector actuation remains deferred; A06 authenticated acceptance remains pending. No production installation.

### A04 reversible dismissal and browser regression checkpoint

Compact HUD exact CI at 78ad38c passed all three workflows (48783897695, 48783897608, 48783897710). Movement checkpoint 72319cf browser smoke 48788342804 failed in Firefox at the Home reset assertion (job 149994458948, browser-smoke.mjs:77); all 60 prior DOM assertions passed. The assertion compared restored compact geometry with the earlier expanded HUD geometry, which can differ due to wrapping. Replaced it with a check of the current default anchor (right 12 px, bottom 96 px at the fixture viewport), including actual bounds in any future failure. This is a suspected fixture defect; successful real-browser rerun is required to distinguish it from a layout defect. Other workflows at 72319cf were queued at initial check.

Implemented reversible idle HUD dismissal (e942391): an explicitly clicked close button hides the panel and exposes a keyboard-accessible Chat Signals restore button, with focus transfer only on explicit user action. Dismissal is prohibited while active, busy, or an intent requires Stop. State changes that require Stop restore the panel without stealing focus. Dismissal and placement remain document-local; no runtime or storage mutations, no additional permissions. Added isolated mounted-HUD tests at 92dcbb7 and trusted real-browser interaction tests at cbe5c93. Isolated HUD harness passed 180 assertions; exact commit readback verified for all three changes. New browser CI pending. Next: verify the exact CI, fix any actual layout or fixture regressions, and close A04 automated gate before A05; batch authenticated Firefox QA at A06. A02 selector actuation remains open. No production installation or automatic submission.
