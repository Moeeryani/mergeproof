# Launch playbook

This is a rehearsal until authorized. RC evaluation and stable launch have separate decisions. Follow the [checklist](RELEASE_CHECKLIST.md) at each stage. The broad launch belongs to [0.4 stable](docs/releases/v0.4.0.md).

## One week before

- Release lead pins commit, package digest and fallback. Verify the platform matrix, upgrades, examples, distribution links and open limitations. Hold on failed checks. Leave main and npm latest unchanged during prereleases.
- Demo owner uses a clean checkout and records both examples below. Check the [assets, local page and bilingual copy](docs/launch.md) on desktop and mobile. Have another reader follow instructions without help.
- Community lead prepares a response rotation, case template, private security route and [baseline](SUCCESS_METRICS.md). Confirm each community's current rules and obtain owner authorization for each external submission. One maintainer can fill all roles by staggering channels.

## Two-minute rehearsal

1. Show 100 ≤ 108. Raise the charge to 106 on one branch and lower the limit to 102 on the other. Ask which parent fails. Neither does.
2. Run `node skills/mergeproof/scripts/cli.mjs demo`. Show zero Git conflicts and REVIEW for the inferred source constraint. Explain what was skipped or left for manual review.
3. Run `npm run demo` from source. Show the explicit JSON rule, BLOCK and the repair to 108. Explain why the evidence differs. Show the [safe control](COMPETITIVE_BENCHMARKS.md).
4. Invite one synthetic pair with expected and observed behavior. Never solicit private code.

## Launch day and staggered follow-up

Release lead verifies the public tag SHA, registry integrity, clean public install and correct channels before announcing. Stop if either service is incomplete. Check existing state before retrying. Keep one log of URL, time, owner, responses and fixes.

| Channel | Draft hook | Execution after approval |
| --- | --- | --- |
| Show HN | Show HN: MergeProof checks what breaks when two green branches meet | Link directly to runnable source with no signup. Explain authorship, the two demos and misses in the first comment. Reserve two hours for technical replies. Follow [Show HN guidance](https://news.ycombinator.com/showhn.html) |
| Reddit | Which test catches 106 against a limit of 102? | Choose one relevant Git or testing community, check promotion rules and ask moderators if unclear. Include the complete example inline, disclose authorship, link only where allowed. Ask for counterexamples. Avoid duplicate posts |
| DEV Community | A clean Git merge broke checkout | Publish the walkthrough with original canonical URL, commands, safe case and limitations. Answer with reproducible fixes |
| Product Hunt | Check combined branch behavior before merging | Prepare icon, captioned clip, gallery of both reports, verified install link and maker comment. Preview mobile listing. Explain local operation and coverage. Schedule when support is staffed. Ask for feedback without vote requests |

Within 24 hours reproduce reports, correct misleading claims in place and log install failures. For a broken release pause promotion, recommend the [verified fallback](HANDOVER.md), notify the owner and follow the release checklist. Never overwrite an npm version. At days 7, 14, 21 and 30 follow the [first-month plan](docs/launch.md). Publish only consented examples and aggregate outcomes. Decide which channel earns another trial by repeat projects per support hour.

See [Launch playbook](MARKETING.md#6-launch-playbook) in the standalone marketing plan.
