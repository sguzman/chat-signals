# Quality-of-life migration (M6)

Scope: independently implement the approved four ChatGPT convenience tools in Chat Signals. Keep Script Monkey unchanged. Each feature separately opt-in, with trusted gestures, no duplicate controls, no private content in storage/logs and no new broad permissions. Existing automation safety remains authoritative.

## Audited source baseline

| Script | Version | Source blob |
| --- | --- | --- |
| [chatgpt-copy-entire-chat](https://github.com/sguzman/script-monkey/blob/main/userscripts/chatgpt.com/chatgpt-copy-entire-chat/chatgpt-copy-entire-chat.user.js) | 0.3.0 | `12ee9d85b79a19d647b7b44a8609e627ab00e6c8` |
| [chatgpt-current-message-jump](https://github.com/sguzman/script-monkey/blob/main/userscripts/chatgpt.com/chatgpt-current-message-jump/chatgpt-current-message-jump.user.js) | 0.8.2 | `e8a82cff5235060b918c98f0de85197479a73f7e` |
| [chatgpt-force-text-attachment](https://github.com/sguzman/script-monkey/blob/main/userscripts/chatgpt.com/chatgpt-force-text-attachment/chatgpt-force-text-attachment.user.js) | 0.6.2 | `7824d344f2d7747469c14f183fa21afd5a2b51b2` |
| [chatgpt-sticky-copy](https://github.com/sguzman/script-monkey/blob/main/userscripts/chatgpt.com/chatgpt-sticky-copy/chatgpt-sticky-copy.user.js) | 0.3.2 | `4254644f6174b408d48dab37f175aabbc453de16` |

No explicit @license in these source headers was observed. Do not copy implementation; treat behavior as factual reference. The repository-level license was not established in this audit.

## Migration order and acceptance

1. **Current-message jump** — previous/next mounted logical user/assistant turn, safe non-overlapping controls, no reading reply text, no automatic scroll on load, bounded traversal and no virtualization probing loop. Legacy has safe-gutter arrows, split-shell logical turn grouping and bounded virtualization attempts; native initial implementation may not handle every virtualized layout. Verify synthetic tall turns, route changes, offscreen targets and no overlay over composer. Default off.
2. **Sticky copy** — make native Copy action accessible for a long currently visible code/writing block; only invoke a unique verified native Copy control after trusted click. No text fallback or whole-page shadow-root indexing. Avoid composer, never claim clipboard success without evidence. Legacy includes rich shadow DOM and text fallback; those are not assumed available. Default off.
3. **Force text attachment** — trusted user requests clipboard read, bounded text-to-file conversion, one unique composer file input, no send, no duplicate upload fallback after any attempted effect. Revalidate composer/route after asynchronous clipboard read, clear volatile text references. Legacy uses clipboard, input discovery and drop fallback; no extra permission until demonstrated necessary. Default off.
4. **Copy entire chat** — legacy 0.3.0 uses authenticated private API and access token plus DOM capture/scroll fallback. Those mechanisms conflict with Chat Signals AGENTS.md and approved privacy invariants. Do not port private API access, token handling, transcript collection or scrolling harvest. Document supported native export/manual copy alternative; if a privacy-compatible explicit export is later approved, distinguish mounted content from complete conversation. This is a known parity blocker, not a completed migration.

## Shared integration boundary

Use closed shadow UI with independently persisted boolean preferences, scoped lifecycle and explicit trusted actions. Do not share transcript/clipboard data with the background or registry. No forced scroll or clipboard access while automation is sending. Test with synthetic content, then include each enabled feature in spare-profile QA; leave legacy scripts installed until user validates parity.

## Status

Three opt-in convenience actions passed installed synthetic Chromium QA at 628ba3f; authenticated Firefox QA pending. Full-chat copying remains a parity blocker. M5 installed focus/pause passed at 8609882; automatic lineage remains deferred.

M6 current-message jump initial implementation: independent default-off boolean, trusted previous/next buttons inside the existing HUD (rather than adding a separate floating overlay), disabled during active automation, legacy class conflict detection, bounded sibling traversal of mounted turn wrappers and nearest vertical start selection without reading reply text. No virtualization probing, automatic scroll, or new permission. Synthetic model assertions cover tall turns/boundaries; installed/live geometry QA still needed. Full legacy safe-gutter and split-shell parity not asserted. Next sticky copy.

M6 sticky-copy initial implementation: independent default-off preference, persistent HUD Copy visible block action, disabled during automation; bounded DOM traversal only on click, explicit code/writing native controls, viewport overlap selection with tie rejection, composer exclusion, one native click, no fallback extraction or clipboard success assertion. Legacy overlay conflict detection. Synthetic selection tests pass in isolation; installed and live writing/code selector parity not yet verified. No extra permissions. Next force text attachment.

M6 clipboard attachment: independent default-off HUD action, explicit clipboard permission gesture, 1 MiB UTF-8 limit, one unique compatible empty composer file input, route/document/editor/input and trusted external gesture revision revalidation after clipboard read. No draft edits, no synthetic submit, no automatic upload fallback, no data in storage/messages/logs; uncertainty reported, not retried. If no compatible input is mounted, use native attachment control. No permission changes. Unit effect-path fixtures added; actual clipboard permission and site attachment rendering require QA. Next batch installed QoL tests and resolve full-copy boundary.

Installed QoL fixture added: trusted default-off preference toggles, navigation both directions on tall synthetic turns, native code Copy delegation, real browser clipboard permission scoped to intercepted synthetic origin, one FileList change, preserved draft, no send, no second attachment when file present and no clipboard text persistence. Navigation alignment corrected so a message aligned to viewport top is not selected again by Previous. CI pending; fixture is not authenticated site parity. Full-copy limitation unchanged.

M6 synthetic installed gate passed: https://github.com/sguzman/chat-signals/actions/runs/46164456591. Copy-entire-chat decision for this QA candidate: keep the existing script separate; do not add a misleading incomplete export or private API/token retrieval. Manual native copy/export remains the alternative. A later scope decision would be required to permit explicit local transcript extraction under revised privacy rules; no such change has been approved. This is an incomplete parity item, not a success. No additional code migration is in scope before QA packaging.
