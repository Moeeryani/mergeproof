# MergeProof Review

Review committed HEAD against the inferred local integration branch. Install a matching MergeProof CLI on PATH, restart the editor and open the root of one trusted local Git checkout with full history. The extension runs only when invoked. There is no telemetry or automatic posting.

- **MergeProof: Review Current Branch** writes the deep audit to Output.
- **MergeProof: Show Evidence in Problems** adds impact analysis and places active findings in Problems. Review Output for conflicts, gaps and findings without a safe local path. If a file has no reported line the diagnostic starts at the top. Dirty worktrees, multiple merge bases and target edits prevent reliable placement. Save edits and rerun after switching branches.
- **MergeProof: Clear Diagnostics** clears the results. Text changes also clear diagnostics.

PASS covers the selected checks only. Verify the inferred target and check uncommitted work separately. This is a development build. See the [project guide](https://github.com/Moeeryani/mergeproof/blob/feature/v0.4.0/docs/guide.md).
