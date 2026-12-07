# F03: peer concerns on pr 241 code are out of scope for the #252 route

## the fork

5.1's peer lanes scope `since-main`. this branch is stacked on pr 241, so they read 72 files and raise 19 blockers and 25 nitpicks on 241's code: `git.stage.del`, `lint.cycles.unmasked`, `useKeyrack`, `useWakeOfTestdb`, `useWakeOfLivedb`, `useTestdbPortOverride`, `probeTestDb`, the jest setup modules, `report-slow-tests`, the readme. one nitpick (r8 nitpick.1) is on the #252 diff.

- A. fix 241's code inside the #252 route
- B. dispute each 241 concern as out of scope; fix the one #252 concern

## taken

B, ruled by the director. #252's bound is the `--from` name derivation and its printed name; 241 is a separate pr under its own review, clean and 18/18 green, and goes to the commander. a fix to 241's code here would smuggle an unrelated change into a live-fire pr and fork 241's review across two routes.

## rework

clean: a dispute changes no code. if the commander's review of 241 wants any of these, they land in 241.

## confidence

95%: the director ruled it, and every disputed concern names a file the #252 diff does not touch (check: `git diff --stat` of the staged fix lists only `aws.ssm.param.check.*`, this route, and `.dream/`).

## where

`.behavior/v2026_12_07.fix-ssm-param-check-from-slash/.reviews/peer/5.1.execution.from_vision._.review.i001.*`
