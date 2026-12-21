# MergeProof RC.3 · Offline installation check

Use a fresh extraction of the trusted ZIP. Before opening any script, compare
the whole ZIP's SHA-256 with the maintainer's separately supplied value.
A digest inside the ZIP cannot authenticate the ZIP itself. Review the code
before running it. No account, token, administrator rights or project is needed.

Extract outside source checkouts or npm projects. A parent node_modules folder
can override Node during npm scripts. Use a short, writable local path. Install Node with npm, Git 2.38+
and Python 3.10+ with SQLite. On Windows make sure python.exe is on PATH.
On macOS use python3 and install Git before disconnecting. Use the native shell.
The check works offline. Leave credentials out of the environment.

## Windows PowerShell

Run the first command in the download folder. Compare the hash, extract the ZIP
with Explorer and open PowerShell in the folder containing verify-windows.ps1.

```powershell
Get-FileHash .\mergeproof-rc3.zip -Algorithm SHA256
```

```powershell
.\verify-windows.ps1
```

If local policy blocks scripts, keep the policy in place. After verifying and
reviewing the kit, run `node .\verify.mjs win32` directly if permitted.
WSL produces Linux results only.

## macOS Terminal

Check the download first. Extract with Finder and open Terminal in the folder
containing verify-macos.sh.

```sh
shasum -a 256 mergeproof-rc3.zip
```

```sh
sh ./verify-macos.sh
```

## What to return

Run once per available Node major (20, 22, 24 and 26), switching to the intended
version before each run. Check the reported platform, Node and architecture.
Record any emulation such as Rosetta separately. A missing version stays untested.

The kit verifies both package hashes, then runs offline installs with npm
lifecycle hooks disabled. It runs the installed code against disposable Git
fixtures. The global installation uses a temporary prefix with spaces. It
tests the launcher, local clean install, local upgrade from 0.4.0-rc.2 to
0.4.0-rc.3, packaged files, CLI, demo, API, MCP initialization and the editor
adapter. Normal runs remove the temporary prefixes. npm may use its local cache.

Exit 0 and a new verification-*.json with status `passed` cover those checks
only. A failure exits nonzero. Record failedAt if a report exists. A wrong
platform or failure to start can leave no report. Keep failures and retries
separate. A fresh run creates a new file.

Review the JSON before sharing it privately with the maintainer by agreement.
It contains platform, architecture, tool versions, verified digests and outcome.
Keep raw diagnostics, private paths, machine names and credentials local.
Nothing is uploaded. Delete the extraction when finished.

Full source tests, a live VS Code session, production validation and reviewer
approval are separate. This kit cannot clear the 0.3.1 stable checks.
