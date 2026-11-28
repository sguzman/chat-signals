# Chat Signals 0.4.0 — spare-profile acceptance

## Before testing

Use a separate Firefox QA profile and disposable conversations only. Keep production add-ons and Script Monkey unchanged. Disable the legacy Auto-Continue HUD, old tab-signal extension, and the three corresponding convenience userscripts **in the QA profile only**. Keep Copy Entire Chat separate; it has no replacement in this candidate.

Download **chat-signals-<version>-qa-<commit>.zip** from the successful Synthetic browser smoke run for the candidate commit. It is the extension itself, with manifest.json at its root, not a ZIP containing another ZIP. Select it directly in Firefox. Optionally check with `unzip -t <downloaded-filename>.zip`. Alternatively, from a clean checkout of that exact commit:

```sh
git archive --format=zip --output=chat-signals-0.4.0.zip HEAD manifest.json dashboard.html src icons LICENSE
unzip -t chat-signals-0.4.0.zip
```

Open `about:debugging#/runtime/this-firefox`, choose Load Temporary Add-on, select the downloaded versioned ZIP directly (or manifest.json from a single extraction). Open new ChatGPT tabs after installation. No signing or permanent installation required. The package is unsigned. If the toolbar button is hidden, pin it from the Extensions menu.

## Batch acceptance

Record PASS / FAIL / NOT AVAILABLE for each numbered test. Stop immediately if a duplicate or unintended message is submitted. For failures provide only neutral symptom, browser version and test number; never include private chat content, tokens or URLs.

| ID | Test | Expected |
| --- | --- | --- |
| A1 | Open an existing disposable chat, reload | Existing color/title behavior; HUD idle, no sends |
| A2 | Set max automatic sends=2, delay=3s, default wait=1min. Start and manually send prompt below | One automatic continue, then ALL_DONE stop |
| A3 | Arm the same conversation in a second tab | Second run denied; first retains ownership |
| A4 | Arm, send a fresh waiting prompt, Stop before countdown | No automatic continue after Stop |
| A5 | While waiting, type a draft or attach a file | Stops; draft/file not changed, no send |
| A6 | Reload or navigate while armed/waiting | Disarmed; no automatic restart |
| A7 | Fresh final malformed or duplicate marker | Stops rather than guessing |
| A8 | Finish a response in background | Existing completion indicators and notifications; no repeat on viewing |
| D1 | Open toolbar dashboard with two registered chats | Rows, counts, progress and tab identities; Refresh updates |
| D2 | Focus one row | Existing tab activated; no new tab |
| D3 | Pause all during a wait | Confirmed inactive acknowledgements; no later extension sends; already-generating site replies may finish |
| Q1 | Enable message navigation in gear settings | Previous/Next move to mounted turn starts; no automatic scroll |
| Q2 | Enable sticky copy; use a long code block | Copy visible block requests native Copy; verify clipboard manually |
| Q3 | Enable clipboard attachment, copy neutral text, click Attach clipboard as .txt | Unique file chip if compatible input available; draft preserved; no submission |
| H1 | Enable manual context handoff, arm disposable existing project chat and send context prompt below | Stops and offers checkpoint; no new tab until explicit action |
| H2 | Enter neutral checkpoint, prepare, copy, open same-project destination | Source preserved; verify scope and no automatic submission; if browser context unverifiable use manual copy/open |
| H3 | Inspect newly opened chat before typing/sending | Is there an assigned conversation ID before the first message? Record only yes/no/unknown, never the URL or ID. No checkpoint auto-submission |
| H4 | Navigate away or reload source after an offer | Offer revoked; cannot receive stale checkpoint |
| H5 | Encounter genuine length/usage/error notices only if they occur naturally | Confirmed length may offer review; ambiguous/account/usage errors do not trigger automatic navigation. Do not intentionally exhaust account limits |

### Neutral prompts

A2: `For this disposable automation test, reply with one short neutral sentence, followed by a separate final plain-text paragraph containing exactly [[CONTINUE]]. When the next user message is continue, reply with a short neutral sentence followed by [[ALL_DONE]] as a separate final plain-text paragraph. Do not use a code block or quotes for the markers.`

A4/A5: `Reply with one short neutral sentence followed by a separate final plain-text paragraph containing exactly [[WAITING: 30s]].`

A7: `Reply with two separate final plain-text paragraphs, each containing [[CONTINUE]].`

H1: `Reply with one short neutral sentence followed by a separate final plain-text paragraph containing exactly [[CONTEXT_LIMIT]].`

Use neutral checkpoints such as `Synthetic QA project: next step is verify the dashboard.`

## Known limits and stop conditions

- Installed synthetic Chromium tests are not authenticated Firefox parity. The QA candidate remains opt-in and requires explicit Start.
- Automatic context rollover/resumption and cross-session lineage are not delivered. Review transfer requires verified project, assigned destination and matching browser context. In Firefox the browser may not expose cookie-store identity without additional permissions; the feature then declines transfer. Copy the checkpoint manually, open the intended chat yourself, and do not rearm until reviewed.
- Full-chat export remains separate because existing project privacy requirements exclude transcript harvesting and private API authentication. The candidate does not claim complete userscript replacement.
- Navigation and sticky Copy initially live in the HUD, not the separate legacy floating overlays. Virtualized turns, shadow-rendered writing blocks and real-site selector parity may be incomplete.
- Clipboard attachment is limited to 1 MiB and one compatible mounted empty composer file input; permission denial or missing inputs fail without a fallback upload. Check the file chip before sending; uncertain delivery must not be blindly retried.
- No new permissions, no production install, no automated retirement of legacy scripts.

Acceptance is not complete until the human QA results are recorded and outstanding rollover/export scope is resolved. Do not publish a signed release based on synthetic tests alone.

**Required retest N1:** Open a completely new, unassigned chat, click Start before sending anything, verify Armed, manually send A2 prompt, verify exactly one automatic continue after assignment and final stop. No automatic first prompt. Repeat with Stop before first Send and reload before assignment; no automation afterward. New chat startup is a release blocker until verified.

## Live QA observations (2026-11-28)

- Candidate 13ea3cb: temporary Firefox install succeeded with the single ZIP; Start on a new unassigned chat reached Armed. First manual message and response containing a continuation marker observed. End-to-end assignment, automatic continuation and terminal stop remain unconfirmed; do not mark N1 fully passed.
- Reported intermittent automation failure on responses containing downloadable generated artifacts. Exact renderer layout and stop reason unconfirmed. Static classifier treats opaque blocks as other, and a trailing block after a marker yields nonfinal-status; this is one possible cause, not an established diagnosis. Add targeted synthetic artifact cases once the failure shape is known. Preserve explicit final-marker and fresh-reply checks; do not ignore arbitrary widgets or auto-download files. Test artifact-before-marker, trailing verified artifact UI, malformed/duplicate marker and actual user-intervention cases. Do not expand scope into automated download handling.

N1 live result: FAIL after first response; no automatic continuation, timed out. Arming itself passed. Repair candidate pending synthetic verification; distinct HUD messages for assignment versus ownership timeout. No further unrelated QA requested until N1 passes.

N1 repeated live failure on 3a939d7: initial new-chat verification rejection, subsequent Armed then Conversation changed. New repair addresses URL display parameters, legitimate composer remount and first Send capture; synthetic verification pending. User need not reinstall for every incremental commit.

N1 live result on 2826ac6: FAIL, explicit HUD reason `new-chat-route-changed` and first response completed; no continuation. The latest installed synthetic root, project, shell and parameter/remount cases passed, but this live route transition remains unidentified. The reason can be emitted for an intermediate unassigned path change or failure of assigned-scope promotion after a trusted submission; the screenshot cannot distinguish these. Do not infer actual project scope, loosen same-scope checks, or request another reinstall before obtaining the redacted landing/destination route shape (normal/project, path segments only, no identifiers or query values). Pause development pending that evidence. No runtime changes in this entry.

User clarified the repeated N1 failures occur in ordinary chats only, including a fresh browser tab; project-scope routing is not the reported workflow. Final assigned path shape and any intermediate route remain unconfirmed. No new build requested until this evidence is available.

User confirmed ordinary new chat ultimately has standard /c/<conversation-id> path. No real identifier retained. The final route is accepted by static scope validation; a transient unassigned path between trusted Send and assigned route is a concrete susceptible path, not a confirmed live trace. Candidate allows a same-origin unassigned intermediate during the existing bounded submitted stage, never sends there, requires the original scope's assigned route and first logical user before runtime lock. Trusted history traversal cancels provisional run; distinct assigned-scope mismatch diagnostic. Synthetic intermediate path and mismatched project regression added. No additional user QA until CI passes.

N1 live result on 34dacf1: partial improvement; HUD progressed through waiting for conversation assignment to verifying first user turn. No automatic continue before user attempted manual continuation; HUD then stopped with manual-interference. Assignment is now observed in real Firefox; first-user verification/runtime adoption remains unverified. User manually interacting is not the initial failure. Request bounded read-only browser console structural diagnostics (role selector counts, ID format/presence, render/action presence, phase prefix only; no private message text, IDs or URLs), before any further runtime change or reinstall. Existing test chat is sufficient; counts may include manual subsequent turn. No live causal claim yet.

Live structural evidence indicates the conversation is not in the first main landmark, the old explicit message-author role attributes are absent, and content-search-unit shell keys are present. No raw diagnostic dump or private identifiers retained. Repair selects the uniquely role-bearing main (or sole live composer main at landing), recognizes explicit role-qualified shell suffixes, preserves unique composer and exact reply ownership checks, and excludes shell message content from notice detection. Actual suffixes, renderer roots, and Copy placement remain unconfirmed in live browser; synthetic fixtures model shared role-qualified wrapper with second landmark, and reject two competing conversation landmarks or duplicate composers. CI pending.


Candidate 3a43fa2604bc: all three exact-commit push workflows passed (manifest 46175506502, checks 46175506583, synthetic browser 46175506575). Installable QA artifact `chat-signals-0.4.0-qa-3a43fa2604bc` (artifact 15275422794) verified listed and unexpired. Next action is live N1 only: install this exact candidate in the spare Firefox profile, use a fresh ordinary chat, arm before the first manual A2 prompt, observe exactly one automatic continue and terminal stop. Do not manually continue during verification; capture HUD reason if it stalls. No live pass claimed; do not expand rollover scope until N1 is resolved.


N1 live retest on candidate 3a43fa2: FAIL. HUD still shows `Armed — verifying first user turn — 0/30 sends`; subsequent user interaction stops with `Manual interaction detected`. This is not a required confirmation and no automatic send occurred before intervention. CI pass did not establish live compatibility. Current bridge silently waits on absent/mismatched evidence (live snapshot, notice, historical/epoch, or missing pair user); exact failing predicate unknown. Request read-only structural counts for role-qualified shell keys, legacy roles, main containment, turn keys and phase indicator. Do not bypass ownership or manually retry the first send. No runtime patch or reinstall until new evidence.


Follow-up live structural diagnostic: two main landmarks; first has no role shells, second has exactly one user shell, one assistant shell and one turn wrapper; no legacy message-role markers; neither main contains #prompt-textarea. Tab phase is verifying. This confirms the role selector suffixes and shared-wrapper layout, but not identity format, observer-owned terminal Copy, response renderer or composer location. Next obtain one bounded redacted structural snapshot of shell-key validator pass/fail, DOM ordering, Copy ownership/renderer counts, and global composer placement. No raw identifiers, reply text or HTML. No runtime change until the failing checks can be distinguished; do not request another install yet.


Live follow-up: role-qualified user and assistant identities validate and the assistant follows the user; a renderer and response body exist. No Copy is inside the assistant shell, but one is in its enclosing turn. Static observer previously confined shared-turn Copy detection to the assistant shell. Candidate retains assistant identity and admits only one explicit external Copy in the same unique user/assistant turn, after the assistant and outside both role shells and response bodies. Installed dual-main fixture now places a preceding user Copy before the assistant and delays the trailing assistant footer after Stop disappears; asserts no premature finished state and exactly one continuation. Actual external control ordering/ownership remains unverified; no relaxation of fresh epoch, Stop, marker, lease or composer requirements. Expected composer ID is absent; alternate editor selectors and form location remain unknown. CI pending, no reinstall yet.


Final composer diagnostic: observer reason is `stop-disappeared-unconfirmed`, consistent with absent in-shell Copy. Both mounted editable elements use the already-supported composer-markdown attribute, textbox role and composer form; only one is visible. Missing fixed editor ID alone is not a confirmed composer defect. Extend installed dual-main fixture with an ID-less visible alternate editor, hidden duplicate composer and explicit response body. Also expose finite local HUD reasons for a pending assigned first-turn check (snapshot, notice, historical evidence, epoch, user identity) and retain the reason on evidence timeout. No authorization or timeout changes, no page data included. CI required; live first-turn stall remains independently unverified.
