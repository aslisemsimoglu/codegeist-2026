$ErrorActionPreference = "Stop"

$portableNode = Join-Path $env:LOCALAPPDATA `
    "AA-DevelopmentTools\node-v24.23.0-win-x64"

$toolsRoot = Join-Path $env:LOCALAPPDATA "DecisionDrift"
$npmGlobal = Join-Path $toolsRoot "npm-global"
$npmCache = Join-Path $toolsRoot "npm-cache"

New-Item -ItemType Directory -Force `
    -Path $npmGlobal, $npmCache | Out-Null

if (Test-Path (Join-Path $portableNode "node.exe")) {
    $env:Path = "$portableNode;$env:Path"
}

$env:Path = "$npmGlobal;$env:Path"
$env:npm_config_prefix = $npmGlobal
$env:npm_config_cache = $npmCache

Remove-Item Env:NODE_ENV -ErrorAction SilentlyContinue

$nodeVersion = [version]((node --version).TrimStart("v"))

if ($nodeVersion.Major -ne 24 -or
    $nodeVersion -lt [version]"24.22.1") {
    throw "A compatible Node.js 24 LTS runtime is required."
}

Write-Host "Decision Drift development runtime activated." `
    -ForegroundColor Green

node --version
npm.cmd --version

if (Get-Command forge.cmd -ErrorAction SilentlyContinue) {
    forge.cmd --version
} else {
    Write-Host "Forge CLI is not installed."
    Write-Host "Run: npm.cmd install -g @forge/cli@16.1.0"
}
