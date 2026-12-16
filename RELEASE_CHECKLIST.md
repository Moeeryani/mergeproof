# Release checklist

Copy for each milestone into docs/verification with version, SHA, date, owners and evidence links.

- [ ] Record the stage criteria, changes, tests, limitations and outstanding defects. Include regressions for each fix where feasible.
- [ ] Run applicable [tests](TESTING.md). Label unavailable platforms unverified. Record the reason and next milestone for deferred work.
- [ ] Check the exact packed archive, its SHA-512, installation, upgrade and examples. Compare the tag with the tested commit.
- [ ] Publish approved prereleases with matching GitHub prerelease tags and npm alpha, beta or rc tags. Verify latest stayed stable.
- [ ] Before stable, freeze changes, rerun affected checks and document a readiness decision. Resolve critical defects. List outstanding limits, compatibility changes and rollback instructions.
- [ ] After stable publication, verify GitHub, npm latest, archive integrity and a clean public install. Update the changelog.
