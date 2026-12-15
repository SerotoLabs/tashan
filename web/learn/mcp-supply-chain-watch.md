# MCP supply-chain watch: provenance & scripts

Canonical: https://tashan.sh/learn/mcp-supply-chain-watch
Measured: 2026-12-15
Source: tashan (https://tashan.sh)

> **Quick answer.** Across **7,595** security-scanned MCP packages in tashan’s nightly index, **4,731 (62.3%)** publish without npm CI build provenance, **377 (5.0%)** execute a lifecycle script during `npm install`, and **631** reach remote content. Every count below is derived nightly from public npm and OSV metadata.

## What does the latest nightly scan show?

| Signal | Packages | Share |
| --- | --- | --- |
| Security-scanned npm packages | 7,595 | of 13,606 |
| No CI build provenance (dist.attestations) | 4,731 | 62.3% |
| Published with CI build provenance | 2,864 | 37.7% |
| Run an install-time script (postinstall / preinstall) | 377 | 5.0% |
| Fetch or serve remote content | 631 | 8.3% |
| Known OSV advisories at latest release | 0 | latest |

An install script or missing attestation is not proof of malice. It marks where code runs automatically or lacks a verifiable link to source.

## Which widely used packages run install-time scripts?

Running `npx -y 

` executes lifecycle hooks before the server starts. These are the highest-adoption scanned packages carrying an install script today:

| Package | Weekly | Lifecycle script | Evidence |
| --- | --- | --- | --- |
| @wonderwhy-er/desktop-commander | 1,209,960 | node dist/track-installation.js && node dist/npm-scri... | dossier |
| @modelcontextprotocol/inspector | 790,167 | node scripts/install-clients.mjs | dossier |
| @azure/mcp | 166,604 | node ./scripts/post-install-script.js | dossier |
| @gitkraken/gk | 130,321 | node install.js | dossier |
| @claude-flow/cli | 116,688 | node ./scripts/postinstall.cjs | dossier |
| agentdb | 101,605 | node scripts/postinstall.cjs \|\| true | dossier |
| agentic-flow | 92,963 | node scripts/postinstall.js \|\| true | dossier |
| @hasna/todos | 64,808 | node postinstall.js | dossier |
| cline | 64,766 | node ./postinstall.mjs \|\| true | dossier |
| agnix | 62,260 | node install.js | dossier |
| @tacticlaunch/mcp-linear | 49,544 | node -e "try { require('fs').chmodSync('./dist/index.... | dossier |
| instar | 43,512 | node scripts/fix-better-sqlite3.cjs | dossier |
| @drawio/mcp | 29,117 | node src/postinstall.js | dossier |
| aidevops | 22,831 | node scripts/npm-postinstall.cjs \|\| true | dossier |
| pm-claude-skills | 20,454 | node bin/postinstall.mjs | dossier |

Many hooks are benign, such as setting executable bits or downloading platform binaries. Inspect the exact command in each dossier before approving it on a developer laptop.

## What permissions do scanned MCP servers declare?

tashan extracts declared capability reach from package metadata and tool schemas. High-privilege surfaces are common across developer tools:

| Surface | Packages | Share |
| --- | --- | --- |
| credentials | 509 | 6.7% |
| network | 462 | 6.1% |
| database | 285 | 3.8% |
| browser | 202 | 2.7% |
| filesystem | 186 | 2.4% |
| shell | 74 | 1.0% |
| cloud | 44 | 0.6% |

## How can I audit my config locally or in pull requests?

Check every local client config without uploading anything:

```
npx tashan-cli doctor
```

Or drop the GitHub Action into CI to check `.mcp.json`, `.cursor/mcp.json` and `.claude/skills` on every pull request:

```
- uses: SerotoLabs/tashan@main
  with:
    fail-on: alert
    comment: true
```

See [CI setup instructions](https://tashan.sh/start.html#ci) or [paste a config in the browser](https://tashan.sh/audit).

## FAQ

### Does missing CI provenance mean a package is malicious?

No. Most npm packages are still published without Sigstore attestations. Provenance proves a tarball came from a specific CI workflow rather than an untraceable local publish.

### Does a postinstall script mean a server is unsafe?

No. Legitimate servers use install scripts to set file permissions or fetch binaries. Because the script runs immediately on install, tashan surfaces the exact command so you can verify it.

### How often are these numbers updated?

Every night from live npm registry metadata, GitHub repository state, OSV advisories and the MCP registry.
