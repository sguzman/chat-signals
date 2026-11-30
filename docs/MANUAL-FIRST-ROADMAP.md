# Manual-first continuation campaign

## Status

Baseline: v0.4.0, 24ca6dba421f765d3eaae949b32ee697bbc50448. All exact-commit workflows passed: [checks](https://github.com/sguzman/chat-signals/actions/runs/46178993890), [manifest](https://github.com/sguzman/chat-signals/actions/runs/46178993905), [synthetic browser](https://github.com/sguzman/chat-signals/actions/runs/46178993867). Authenticated first-turn acceptance remains unresolved; see QA-0.4.0.md. Prior QA instructions expecting automatic sends are historical and must not be used for new live testing. The baseline still contains an automatic click path. Do not arm or recommend installing it for continuation.

The standalone Script Monkey dry-run userscript v0.2.1 demonstrated countdown, unsent literal draft, manual submission, repeated cycles and terminal stop in user live QA. Use its behavior as a functional reference only; preserve independent implementation and the native observer's ownership safeguards.

## Scope

Make the integrated extension manual-first. Dry run is the sole continuation mode for this campaign, explicitly armed by the user. No automatic submission, retry, rearm or rollover. Native colors, state semantics, notifications, and unrelated QoL features stay intact. No private content or identifiers in fixtures. No automatic installation. Do not change Script Monkey.

| ID | Deliverable | Status |
| --- | --- | --- |
| M8.0 | Baseline audit and revised roadmap | Complete |
| M8.1 | Remove automatic Send effect from native controller/runtime/bridge, including all production entry points; retain explicit arming and fresh completion checks | Pending |
| M8.2 | Ready state, optional unsent literal draft enabled by default, preserve existing drafts/attachments, no focus theft when another control is active; count only observed new manual turns, never auto-resume | Pending |
| M8.3 | Reuse native HUD countdown/deadline for tab title and dashboard; one owner, no new continuous timer; clear countdown on ready/stop/navigation/error | Pending |
| M8.4 | Rewrite historical auto-send expectations in unit and synthetic installed tests; zero submission invariant, both countdown types, draft preservation, manual continuation, readiness, terminal stop, title cleanup, cross-tab isolation | Pending |
| M8.5 | Build candidate and run exact-commit checks, manifest, disposable Firefox/Chromium integration; update QA instructions; one batched live acceptance after green CI | Pending |

## Title design

Keep the authoritative response emoji first (including unread vs viewed); append an independent, purely presentational countdown or READY indicator before the site title. Examples: `✅ ⏱ 2:30 · Project`, `🔔 ⏱ 0:10 · Project`, `✅ READY · Project`. Countdown never indicates generation or changes favicon color. Retain the existing title-owner equality guard, single-title-node observer, and strict twelve writes per minute maximum; do not introduce a second writer. Use coarse rounded-up time buckets (e.g. ten seconds) and reserve room for state transitions/cleanup; the HUD may continue to show exact seconds. Verify background throttling by deriving remaining time from the deadline rather than decrementing a counter. Timer changes never authorize effects.

## Release gate

Existing v0.4.0 automation is not a manual-only release. Until M8.1–M8.4 are implemented and checked, use the separately verified manual workflow instead. Do not claim that draft preparation or local observation guarantees compliance with service terms. Retire duplicate HUDs only after manual acceptance. Automatic session rollover and full-transcript capture are outside this campaign; preserve user-triggered checkpoint review.

Next action: implement M8.1 and M8.2 together, including regression updates, before offering any new installed candidate. 

## M8.1 implementation checkpoint

Native controller now transitions to Ready without granting a click decision. Runtime and bridge no longer accept or implement an automatic Send effect. Manual follow-up budget advances on a new observed epoch, not draft preparation. Ready state added to metadata, dashboard and HUD; settings and notification vocabulary include a ready alert. Source and selected fixture changes are staged together. Remaining work: optional read-only mode, robust draft-preserving fallback, complete test audit, title countdown, and CI/live QA. Do not install this intermediate candidate.

Read-only preference checkpoint: optional draft preparation is enabled by default; disabling it bypasses composer access and uses the same fresh-marker revalidation before Ready. Existing unsafe-composer behavior still stops conservatively. Prior CI: manifest passed, unit and browser gates failed; diagnosis pending. No release yet.

CI repair checkpoint: updated stale alert vocabulary and Ready metadata fixtures; scoped synthetic manual Send locators to forms after strict-mode duplicate failure. Added read-only lifecycle assertions. Browser selector repair remains subject to CI.

Title countdown checkpoint: existing title writer now renders a route-scoped Ready or rounded ten-second countdown from native metadata, without adding a timer. Existing twelve-write budget retained. Syntax checked only; title cleanup, budget saturation and installed behavior require regression verification.

## Candidate checkpoint

Manual-only implementation, composer fallback and title ownership/write-budget safeguards passed all three CI workflows at `2b8759d`. Candidate version 0.5.0; exact-candidate CI and live spare-profile QA pending. Historical authenticated first-turn issue remains unverified. No signed release or production installation authorized.
