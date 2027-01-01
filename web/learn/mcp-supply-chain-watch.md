# MCP supply-chain watch: provenance & scripts

Canonical: https://tashan.sh/learn/mcp-supply-chain-watch
Measured: 2027-01-01
Source: tashan (https://tashan.sh)

> **Quick answer.** Across **7,938** security-scanned MCP packages in tashan’s nightly index, **4,877 (61.4%)** publish without npm CI build provenance, **362 (4.6%)** execute a lifecycle script during `npm install`, and **593** reach remote content. Every count below is derived nightly from public npm and OSV metadata.

## What does the latest nightly scan show?

| Signal | Packages | Share |
| --- | --- | --- |
| Security-scanned npm packages | 7,938 | of 13,704 |
| No CI build provenance (dist.attestations) | 4,877 | 61.4% |
| Published with CI build provenance | 3,061 | 38.6% |
| Run an install-time script (postinstall / preinstall) | 362 | 4.6% |
| Fetch or serve remote content | 593 | 7.5% |
| Known OSV advisories at latest release | 0 | latest |

An install script or missing attestation is not proof of malice. It marks where code runs automatically or lacks a verifiable link to source.

## Which widely used packages run install-time scripts?

Running `npx -y 

` executes lifecycle hooks before the server starts. These are the highest-adoption scanned packages carrying an install script today:

| Package | Weekly | Lifecycle script | Evidence |
| --- | --- | --- | --- |
| @wonderwhy-er/desktop-commander | 1,091,876 | node dist/track-installation.js && node dist/npm-scri... | dossier |
| @modelcontextprotocol/inspector | 735,904 | node scripts/install-clients.mjs | dossier |
| instar | 225,380 | node scripts/fix-better-sqlite3.cjs | dossier |
| @azure/mcp | 107,428 | node ./scripts/post-install-script.js | dossier |
| @claude-flow/cli | 104,008 | node ./scripts/postinstall.cjs | dossier |
| agentic-flow | 103,806 | node scripts/postinstall.js \|\| true | dossier |
| agentdb | 93,641 | node scripts/postinstall.cjs \|\| true | dossier |
| @gitkraken/gk | 88,970 | node install.js | dossier |
| @hasna/todos | 85,388 | node postinstall.js | dossier |
| cline | 77,375 | node ./postinstall.mjs \|\| true | dossier |
| @drawio/mcp | 68,355 | node src/postinstall.js | dossier |
| @tacticlaunch/mcp-linear | 49,544 | node -e "try { require('fs').chmodSync('./dist/index.... | dossier |
| @meta-quest/metavr | 48,851 | node postinstall.js | dossier |
| loki-mode | 44,586 | node bin/loki-postinstall.js \|\| exit 0 | dossier |
| @bike4mind/cli | 29,372 | node -e "try { require('better-sqlite3') } catch (e) ... | dossier |

Many hooks are benign, such as setting executable bits or downloading platform binaries. Inspect the exact command in each dossier before approving it on a developer laptop.

## What permissions do scanned MCP servers declare?

tashan extracts declared capability reach from package metadata and tool schemas. High-privilege surfaces are common across developer tools:

| Surface | Packages | Share |
| --- | --- | --- |
| credentials | 455 | 5.7% |
| network | 409 | 5.2% |
| database | 269 | 3.4% |
| browser | 219 | 2.8% |
| filesystem | 170 | 2.1% |
| shell | 77 | 1.0% |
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
