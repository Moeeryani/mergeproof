# Product vision

> Git says your branches merge cleanly. MergeProof checks whether they still work together.

A maintainer sees two green PRs. One raises the checkout charge to 106. The other lowers the provider limit to 102. Before either lands, the maintainer needs to know which combination breaks the rule, what evidence supports that conclusion and how to check a fix.

## Who gets value first

| User and moment | First useful result | Reason to come back |
| --- | --- | --- |
| Maintainer integrating changes across files | See the two edits and a broken invariant in a local report | Turn the invariant into a repeatable contract |
| Developer coordinating agents on separate branches | Audit two committed tips before integration | Repeat on a new pair after a repair |
| Platform engineer investigating green CI followed by a regression | Compare a recorded resolution with both parents | Add a scoped check alongside existing CI |

Start with repositories where someone can state a concrete rule. A team primarily struggling with textual conflicts should start with a merge driver. A team needing runtime assurance should keep its application tests.

## Direction and boundaries

Today, compare the base, parents and candidate locally. Make the evidence inspectable without requiring a hosted account. Default static inspection should leave project code unexecuted. Show gaps even when no finding fires. Keep execution, posting and data sharing explicit.

Follow the [release plan](RELEASE_PLAN.md) in order. Stabilize 0.3.1 first. The [0.4.0 stages](docs/releases/v0.4.0.md) move from verdict quality to cross-file reasoning, parallel changes, repairs and performance, then integration, independent measurement and external trials. A credible long-term outcome is a maintainer who can explain and reproduce an interaction before shipping it. Automated repair and continuous worktree monitoring remain future work.

## Sustainability hypotheses

Preserve the MIT core and reproducible offline checks. First test whether users return and contribute verified cases. Budget maintainer time for triage and releases before adding channels. Explore sponsorship for public benchmarks and paid training for teams writing rules. Publish funding relationships and keep sponsors out of labeling decisions.

After stable, interview ten repeat users about rollout work, procurement and data restrictions. If three independent teams request the same administrative feature and two will pilot it, cost a self-hosted policy and reporting service. Estimate support hours, infrastructure and security review per team against willingness to pay. Require owner approval and separate privacy and licensing review before offering any pilot. Stop if support consumes core maintenance time or users need to upload code for ordinary checks. No commercial edition, pricing or release date is committed.

See [Product vision and audience](MARKETING.md#1-product-vision-and-audience) in the standalone marketing plan.
