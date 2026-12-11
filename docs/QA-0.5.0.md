# Chat Signals 0.5.0 — A06 manual-first acceptance

## Third candidate — first-turn-only retest

Use [chat-signals-0.5.0-qa-15c0f24756a8](https://github.com/sguzman/chat-signals/actions/runs/48824255115/artifacts/16543639202) at exact commit `15c0f24756a8b2894a9aa00e7e48f6bc74163962`. All three exact-commit workflows passed: checks 48824255085, manifest 48824255112, browser and installed-extension 48824255115. Artifact metadata verified: 93309 bytes, not expired; reported SHA-256 `1eddded10a46195a649c41378583f6aeda6b91d505648bcad5949b9d1d1c777c`. Archive bytes not independently inspected.

Replace the temporary add-on in the disposable QA profile only; reload the test page. Retest Q02 only: open a fresh regular chat, click Start, manually send the existing benign test prompt. No delay before manual Send is required. Expect fresh-response monitoring, then Ready and an optional unsent draft. If verification fails, report the exact fixed HUD diagnostic label; no screenshot, raw DOM or private text needed. Q11/Q12 already passed the focused live retest and need not be repeated. No production installation, automatic submission or legacy-script changes.

## Second rejected candidate (historical)

Historical [chat-signals-0.5.0-qa-47ab6e7dbe7b](https://github.com/sguzman/chat-signals/actions/runs/48816430031/artifacts/16538416901) at exact commit `47ab6e7dbe7b1116387faaf09af5a63320a47a90`. Node checks [48816429816](https://github.com/sguzman/chat-signals/actions/runs/48816429816), manifest [48816429757](https://github.com/sguzman/chat-signals/actions/runs/48816429757), and full browser/installed-extension workflow [48816430031](https://github.com/sguzman/chat-signals/actions/runs/48816430031) passed. Artifact metadata: ID 16538416901, 92840 bytes, not expired, SHA-256 digest reported by GitHub `461ff61ceb10fe8d5535a252660bff7629940b602cb24e1be17cec637194633d`. Archive bytes not independently inspected.

Focused live result: Q11 title drag and compact/expand PASS; Q12 idle dismissal/restore PASS; Q02 first-turn identity ambiguity FAIL after manual submission and assignment. Do not retest this candidate. A new exact candidate must pass CI before another Q02-only retest. No further HUD screenshots or tests required for this remediation unless a regression is demonstrated. If Q02 fails again, report only the fixed diagnostic label; no raw source, IDs or message contents. No production or legacy change.

## Rejected candidate (historical)

The exact unsigned candidate **2ee6464802b8630d692546920485cced335f696d** was installed in live QA but rejected on Q02/Q11/Q12. Do not retest it. The subsequent candidate is recorded above. All three exact-commit workflows passed: [Node checks](https://github.com/sguzman/chat-signals/actions/runs/48806588285), [manifest](https://github.com/sguzman/chat-signals/actions/runs/48806588195), [browser and installed extension](https://github.com/sguzman/chat-signals/actions/runs/48806588276). The latter reports successful staging and upload of [chat-signals-0.5.0-qa-2ee6464802b8](https://github.com/sguzman/chat-signals/actions/runs/48806588276/artifacts/16532089299), 92157 bytes, artifact 16532089299. Artifact metadata/upload verified; archive bytes have not been independently inspected.

## Installation (disposable profile only)

1. Open Firefox Profile Manager with `about:profiles`, create a separate Chat Signals QA profile, and launch that profile. Keep the normal browser and installed legacy scripts unchanged.
2. Download the linked artifact ZIP while signed into GitHub. Use `unzip -t` on the ZIP before use. If unavailable, archive the exact checkout: `git archive --format=zip --output=chat-signals-0.5.0-qa.zip 15c0f24756a8b2894a9aa00e7e48f6bc74163962 manifest.json dashboard.html src icons LICENSE`.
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
