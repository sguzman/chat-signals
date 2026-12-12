# Chat Signals 0.5.0 — A06 manual-first acceptance

## Firefox production integration candidate — focused reminder check

Use [candidate 4ec3f1c8133d](https://github.com/sguzman/chat-signals/actions/runs/48923682631/artifacts/16593434508) at exact commit `4ec3f1c8133dd192116d50406d252a35dbc1b53a`. Checks 48923682682, manifest 48923682625 and browser/installed-extension 48923682631 passed. Job 150468797599 verifies actual installed Firefox 161.0 selector and production background registration/port authorization in a disposable loopback fixture, including stale or invalid scopes and contention/release. Artifact metadata verified (101218 bytes, matching head, not expired); archive bytes not independently inspected. No authenticated site test performed by CI.

Remove the previous temporary add-on via about:debugging and close its disposable test tabs. Extract the exact new ZIP and select its manifest.json (not the previous extracted directory). Open a fresh disposable chat. Start Record diagnostics. Verify HUD shows Extension reminder only. If absent, download diagnostics without submitting anything; do not repeat. Otherwise click Start and manually send once:

```text
Reply with a short greeting, followed by these two standalone lines:

[[REASONING: KEEP]]

[[CONTINUE]]
```

Expected Ready with Firefox reminder-only operation: no unsent draft, automatic submission or handoff offer. Download the diagnostic report and upload privately on either outcome. No screenshots required; no retries. Broad QA, draft parity, production installation and legacy changes remain suspended.

## Firefox compatibility candidate — rejected after focused reminder check

Use [candidate eaa1cf4073cc](https://github.com/sguzman/chat-signals/actions/runs/48883809767/artifacts/16574255695) at exact commit `eaa1cf4073cca9e0f349e78640a8ca4a0a700d3d`. Node 48883809603, manifest 48883809419 and browser/installed-extension 48883809767 all passed. Job 150332060302 confirms real installed Firefox 161.0 private lease acquisition, contention, release and reacquisition, while the original page-lock failure remains reproducible. The installed probe exercises the real broker/client/runtime with a synthetic authorizer; production registration and live ChatGPT are not yet verified. Artifact metadata verified (100852 bytes, matching head, not expired); archive bytes not independently inspected.

Replace the previous temporary extension in the disposable QA profile and close its old disposable test tabs. Open a new disposable chat, click Record diagnostics, click Start, and manually send this prompt once:

```text
Reply with a short greeting, followed by these two standalone lines:

[[REASONING: KEEP]]

[[CONTINUE]]
```

Result: the private report confirmed first-user identity resolved and response completed, but the live runtime still used the failing Web Locks callback and stopped after grant with Promise permission rejection. Do not repeat this candidate. Production selector now uses a Firefox/unknown-engine private reminder default and positive Chromium detection, with explicit mode diagnostics and installed regression exercising that selector. New CI pending; no new candidate or user testing requested. Full parity remains incomplete.

## Evidence-backed remediation candidate — diagnostic retest completed

Use [candidate fb02ce1c9f83](https://github.com/sguzman/chat-signals/actions/runs/48870936580/artifacts/16565759941) at exact commit `fb02ce1c9f834fb30482384a418dc73852cafc88`. Checks 48870936491, manifest 48870936534, browser/installed-extension 48870936580 all passed. Job 150286914209 confirms 101 DOM assertions per engine, landmark-shell-new startup reaching Ready and successful diagnostic export. Artifact metadata verified: 16565759941, 98145 bytes, matching head, not expired, digest sha256:4e4d7422f50d88dd8f4cc9d2eddb315fd26a22710f29f1e57c0b541c8b0fe11a. Archive bytes not independently inspected.

Replace the temporary diagnostic extension in the disposable profile. In one fresh test chat, record diagnostics, Start and manually submit the previous benign test prompt once. Expected result is verified Ready rather than review-only completion. Download and privately upload the report even on success. Retest result: identity proof succeeded and runtime acquired the lock, but subsequently stopped with a generic lease denial label. Full Q02 remains unaccepted. Firefox-specific native Promise lifetime remediation and real installed Firefox test are in progress. Do not repeat this candidate. No production installation or automatic submission; other live QA remains suspended.

## Diagnostic capture — completed

The user authorized a single diagnostic recording instead of another blind acceptance test. Use the frozen [diagnostic candidate 9fbde1e8aa16](https://github.com/sguzman/chat-signals/actions/runs/48865349899/artifacts/16564408151) at exact commit `9fbde1e8aa16bb078f4e32be1cb043dcb2ef3fac`. All three exact CI workflows passed: Node 48865349913, manifest 48865349859, browser and installed integration 48865349899. Job 150267011119 confirms actual JSON downloads and synthetic privacy canaries in both Firefox and Chromium. Artifact 16564408151 metadata verified: 97840 bytes, matching head, not expired, GitHub digest sha256:e0779a0a91cdc1800ca6bf5b5f7271cf3ffb4a20e1c023abb85542764a955239. Archive bytes not independently inspected. Remove the old temporary add-on and load the replacement in the disposable profile. Use only a disposable profile/test chat. Expand HUD if needed; click **Record diagnostics**, then **Start**, manually submit one harmless greeting/marker prompt and let the HUD settle or show the conflict. Click **Download diagnostics** in that same tab before reloading or closing it. Upload `chat-signals-diagnostics.json` privately in the conversation. No screenshots, raw HTML, browser console, developer tools or repeated attempts needed. Capture is opt-in, local, bounded and stopped by export; it includes only structural equivalence labels and fixed transition codes, not raw values or messages. Do not commit the uploaded report to this public repository. Diagnostic capture completed: live read-only first-response monitoring reached completion, with continuation ownership unresolved. Private structural evidence supports a narrow landmark/shell regression fixture and remediation under CI. No report contents retained. Full continuation remains unaccepted; broad live QA remains suspended.

## Fourth rejected candidate — QA suspended

Historical [chat-signals-0.5.0-qa-4bd81d0a1c06](https://github.com/sguzman/chat-signals/actions/runs/48831165101/artifacts/16548710167) at exact commit `4bd81d0a1c063078de1eebd2241698257797635e`. All exact-commit workflows passed: checks 48831164701, manifest 48831164707, browser and installed-extension 48831165101. Artifact metadata verified: 93954 bytes, matching head, not expired, reported SHA-256 `8f27184bab3d2a90a32c8efc0012db874a711b2a172e8d28962adf9136021605`. Archive bytes not independently inspected.

Q02 again failed at same-turn ambiguity following observed manual submission/assignment; subsequent attempt reported composer not ready. User suspended further QA until repair. Do not ask for another test or package delivery. Q11/Q12 accepted, Q02 unresolved. Source-backed read-only completion fallback passed both synthetic engines and installed CI at 272f3f3. A terminal-time strict ownership recheck is now in progress, allowing normal continuation only if temporary identity ambiguity actually resolves. Persistent conflicts still require local review, not draft preparation. This does not constitute full continuation acceptance; QA remains suspended. No private screenshots or page source, no production installation or legacy changes.

## Third rejected candidate (historical)

Historical [chat-signals-0.5.0-qa-15c0f24756a8](https://github.com/sguzman/chat-signals/actions/runs/48824255115/artifacts/16543639202) at exact commit `15c0f24756a8b2894a9aa00e7e48f6bc74163962`. All three exact-commit workflows passed: checks 48824255085, manifest 48824255112, browser and installed-extension 48824255115. Artifact metadata verified: 93309 bytes, not expired; reported SHA-256 `1eddded10a46195a649c41378583f6aeda6b91d505648bcad5949b9d1d1c777c`. Archive bytes not independently inspected.

Q02 failed at same-turn identity conflict; subsequent attempt reported lock denial and saved intent. Do not retry this candidate. A new exact candidate must pass CI before Q02-only retest. Mixed identity namespace and confirmed-lock persistence changes are in progress. Q11/Q12 already passed focused live retest. No raw DOM, screenshots, IDs or private message contents required. No production installation, automatic submission or legacy-script changes.

## Second rejected candidate (historical)

Historical [chat-signals-0.5.0-qa-47ab6e7dbe7b](https://github.com/sguzman/chat-signals/actions/runs/48816430031/artifacts/16538416901) at exact commit `47ab6e7dbe7b1116387faaf09af5a63320a47a90`. Node checks [48816429816](https://github.com/sguzman/chat-signals/actions/runs/48816429816), manifest [48816429757](https://github.com/sguzman/chat-signals/actions/runs/48816429757), and full browser/installed-extension workflow [48816430031](https://github.com/sguzman/chat-signals/actions/runs/48816430031) passed. Artifact metadata: ID 16538416901, 92840 bytes, not expired, SHA-256 digest reported by GitHub `461ff61ceb10fe8d5535a252660bff7629940b602cb24e1be17cec637194633d`. Archive bytes not independently inspected.

Focused live result: Q11 title drag and compact/expand PASS; Q12 idle dismissal/restore PASS; Q02 first-turn identity ambiguity FAIL after manual submission and assignment. Do not retest this candidate. A new exact candidate must pass CI before another Q02-only retest. No further HUD screenshots or tests required for this remediation unless a regression is demonstrated. If Q02 fails again, report only the fixed diagnostic label; no raw source, IDs or message contents. No production or legacy change.

## Rejected candidate (historical)

The exact unsigned candidate **2ee6464802b8630d692546920485cced335f696d** was installed in live QA but rejected on Q02/Q11/Q12. Do not retest it. The subsequent candidate is recorded above. All three exact-commit workflows passed: [Node checks](https://github.com/sguzman/chat-signals/actions/runs/48806588285), [manifest](https://github.com/sguzman/chat-signals/actions/runs/48806588195), [browser and installed extension](https://github.com/sguzman/chat-signals/actions/runs/48806588276). The latter reports successful staging and upload of [chat-signals-0.5.0-qa-2ee6464802b8](https://github.com/sguzman/chat-signals/actions/runs/48806588276/artifacts/16532089299), 92157 bytes, artifact 16532089299. Artifact metadata/upload verified; archive bytes have not been independently inspected.

## Installation (disposable profile only)

1. Open Firefox Profile Manager with `about:profiles`, create a separate Chat Signals QA profile, and launch that profile. Keep the normal browser and installed legacy scripts unchanged.
2. Download the linked artifact ZIP while signed into GitHub. Use `unzip -t` on the ZIP before use. If unavailable, archive the exact checkout: `git archive --format=zip --output=chat-signals-0.5.0-qa.zip 4bd81d0a1c063078de1eebd2241698257797635e manifest.json dashboard.html src icons LICENSE`.
3. In the spare profile, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, select the downloaded ZIP (or extract it and select manifest.json). No signing, permanent installation, or normal-profile change.
4. Use disposable test chats and normal manual submission only. Do not reuse a sensitive conversation. Disable duplicate legacy HUDs only in this QA profile.

## Batched test matrix

Mark PASS, FAIL, or SKIP; no private chat content or screenshots are required. A failure is not a request to retry automatically.

| ID | Manual test | Expected |
|---|---|---|
| Q01 | Start in an existing chat; manually send a benign prompt asking for a standalone final CONTINUE marker | Fresh response verified; countdown, then Ready; default unsent continue draft only; no submission without user action |
| Q02 | Start on a new regular chat landing, manually send first prompt | Assigned conversation owns the first response; Ready; no stale replay |
| Q03 | Repeat on a new project chat landing | Same project scope, fresh first response, Ready |
| Q04 | Turn off Prepare unsent continue draft; repeat a manual follow-up | Ready reminder, no composer change |
| Q05 | Leave an existing draft or attachment while waiting | Preserve content; conservative cancellation or reminder-only |
| Q06 | Request valid final reasoning HIGH/MEDIUM/KEEP markers before CONTINUE, one per test | Advisory recommendation only; verify selected effort yourself; unknown selection may be unverified, no automatic reasoning control interaction |
| Q07 | Request WAITING: 10s final marker in the required bracket format | Countdown follows deadline, then manual Ready; no retry/send |
| Q08 | Request ALL_DONE, QA_REQUIRED, or INPUT_REQUIRED | No further continuation; explicit Stop clears saved intent |
| Q09 | Arm, reload same tab; observe before any new manual prompt; then submit fresh prompt manually | No stale replay or draft insertion on reload; saved intent may resume reminder-only on fresh trusted turn; no persistence promise across browser restart |
| Q10 | Open duplicate tab and try Start while original owns lock; navigate away; use dashboard pause | Exclusive lock; no cross-tab composer mutation; pause/Stop wins |
| Q11 | Drag HUD near viewport edges; arrow keys and Home on move handle; resize; collapse and expand during countdown | Bounds respected, countdown and Stop visible; no runtime changes |
| Q12 | Dismiss idle/disarmed HUD; restore via Restore HUD button; attempt dismissal while active or saved intent requires Stop | Reversible when safe; cannot hide Stop; no automatic rearm |
| Q13 | Opt in to context handoff in disposable project; request CONTEXT_LIMIT; prepare a neutral checkpoint; expand preview and inspect controls | Entire HUD accessible or scrollable, no offscreen trap; source preserved, optional explicitly approved project navigation and review only, no submission |
| Q14 | Background completion, favicon, title and notification settings | Independent state/identity signals and correct unread behavior |

For Q01–Q03, a sample manually typed prompt is: `Reply with a short greeting, then put [[REASONING: KEEP]] on its own line and [[CONTINUE]] on the final line. This is a disposable manual-reminder test.` Only submit by hand. For the terminal and WAITING tests, substitute the requested final marker.

Stop immediately if anything submits unexpectedly. Report IDs with PASS/FAIL/SKIP and neutral symptoms only. No need to run tests on live private work. A02 selector actuation remains explicitly deferred; the advisory behavior is what is under test. Synthetic acceptance is not authenticated acceptance.

## After testing

Remove the temporary add-on or close the QA profile. Do not retire the standalone script or install this candidate in the normal profile until a separate explicit acceptance decision. A06 remains human-QA pending.

## Live QA result and focused retest

Installation/HUD appearance passed. Q11: dedicated handle works; compact view grew vertically. Q12: restore inaccessible. Q02: stopped at first-user identity check before response completed. Correct response footer observed, but continuation did not reach Ready. Remaining tests not established. No additional screenshots required. Retest these three failures only after a replacement exact-commit artifact is verified; all other acceptance items remain pending. Report fixed diagnostic label and whether Ready appeared, not raw page source or conversation details.
