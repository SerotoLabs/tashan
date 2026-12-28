# MCP supply-chain watch: provenance & scripts

Canonical: https://tashan.sh/learn/mcp-supply-chain-watch
Measured: 2026-12-28
Source: tashan (https://tashan.sh)

> **Quick answer.** Across **7,664** security-scanned MCP packages in tashan’s nightly index, **4,718 (61.6%)** publish without npm CI build provenance, **356 (4.6%)** execute a lifecycle script during `npm install`, and **587** reach remote content. Every count below is derived nightly from public npm and OSV metadata.

## What does the latest nightly scan show?

| Signal | Packages | Share |
| --- | --- | --- |
| Security-scanned npm packages | 7,664 | of 13,689 |
| No CI build provenance (dist.attestations) | 4,718 | 61.6% |
| Published with CI build provenance | 2,946 | 38.4% |
| Run an install-time script (postinstall / preinstall) | 356 | 4.6% |
| Fetch or serve remote content | 587 | 7.7% |
| Known OSV advisories at latest release | 0 | latest |

An install script or missing attestation is not proof of malice. It marks where code runs automatically or lacks a verifiable link to source.

## Which widely used packages run install-time scripts?

Running `npx -y 

` executes lifecycle hooks before the server starts. These are the highest-adoption scanned packages carrying an install script today:

| Package | Weekly | Lifecycle script | Evidence |
| --- | --- | --- | --- |
| @wonderwhy-er/desktop-commander | 1,091,876 | node dist/track-installation.js && node dist/npm-scri... | dossier |
| @modelcontextprotocol/inspector | 735,904 | node scripts/install-clients.mjs | dossier |
| @azure/mcp | 225,785 | node ./scripts/post-install-script.js | dossier |
| @claude-flow/cli | 116,688 | node ./scripts/postinstall.cjs | dossier |
| agentdb | 93,641 | node scripts/postinstall.cjs \|\| true | dossier |
| agentic-flow | 92,963 | node scripts/postinstall.js \|\| true | dossier |
| @gitkraken/gk | 88,970 | node install.js | dossier |
| instar | 78,094 | node scripts/fix-better-sqlite3.cjs | dossier |
| cline | 77,375 | node ./postinstall.mjs \|\| true | dossier |
| @drawio/mcp | 68,355 | node src/postinstall.js | dossier |
| gitnexus | 66,398 | node scripts/build-tree-sitter-grammars.cjs | dossier |
| @hasna/todos | 64,808 | node postinstall.js | dossier |
| @tacticlaunch/mcp-linear | 49,544 | node -e "try { require('fs').chmodSync('./dist/index.... | dossier |
| @meta-quest/metavr | 46,917 | node postinstall.js | dossier |
| loki-mode | 44,586 | node bin/loki-postinstall.js \|\| exit 0 | dossier |

Many hooks are benign, such as setting executable bits or downloading platform binaries. Inspect the exact command in each dossier before approving it on a developer laptop.

## What permissions do scanned MCP servers declare?

tashan extracts declared capability reach from package metadata and tool schemas. High-privilege surfaces are common across developer tools:

| Surface | Packages | Share |
| --- | --- | --- |
| credentials | 455 | 5.9% |
| network | 411 | 5.4% |
| database | 264 | 3.4% |
| browser | 210 | 2.7% |
| filesystem | 174 | 2.3% |
| shell | 76 | 1.0% |
| cloud | 42 | 0.5% |

## How can I audit my config locally or in pull requests?

Check every local client config without uploading anything:

```
npx tashan-cli doctor
```

Or drop the GitHub Action into CI to check `.mcp.json`, `.cursor/mcp.json` and `.claude/skills` on every pull request:

```
- uses: SerotoLabs/tashan@v0.4.4   # or pin to a full commit SHA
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
