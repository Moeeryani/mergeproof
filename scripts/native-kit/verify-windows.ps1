$ErrorActionPreference = 'Stop'
& node (Join-Path $PSScriptRoot 'verify.mjs') win32
exit $LASTEXITCODE
