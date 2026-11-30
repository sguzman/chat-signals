# Chat Signals 0.5.0 — manual-first acceptance

Use a spare Firefox profile and disposable conversations. Disable duplicate legacy HUDs only in that profile. Download the candidate ZIP from the successful exact-commit Synthetic browser smoke workflow, or archive the exact checkout with `git archive --format=zip --output=chat-signals-0.5.0.zip HEAD manifest.json dashboard.html src icons LICENSE`. Verify with `unzip -t`. Load temporarily via `about:debugging#/runtime/this-firefox`. No signing or production installation required.

| Test | Expected |
|---|---|
| Arm and manually submit a fresh prompt requesting a final CONTINUE marker | Countdown in HUD and title; Ready after deadline; optional unsent continue draft; no submission until user clicks Send |
| Disable draft preparation | Ready reminder without composer mutation |
| Existing draft or attachment | Preserve content; no automatic submission; reminder-only or conservative cancellation on manual interaction |
| WAITING marker | Countdown derived from deadline; Ready at expiry |
| Stop, reload, navigate, terminal marker | No automatic restart or submission; reminder clears |
| Two tabs of same conversation | Exclusive ownership; no cross-tab draft mutation |
| Existing chat and fresh unassigned chat | Verify first manual prompt and subsequent Ready; report failures separately |
| Background completion and title changes | Existing emoji, favicon and notifications remain correct; countdown is independent |

Stop immediately on any unintended submission. Report PASS/FAIL per row with neutral symptoms only. Synthetic CI does not establish authenticated behavior. Historical first-turn issue remains unverified.
