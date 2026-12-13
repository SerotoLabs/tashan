# What to use for agent development

> Building the agent itself — tools, memory, orchestration, handoffs.

Source: https://tashan.sh/task/agent-development.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [Loki Mode](https://tashan.sh/capability/pkg-loki-mode.html) | 75 | 14k/wk | active |
| 2 | [Agent Afk](https://tashan.sh/capability/pkg-agent-afk.html) | 74 | 12k/wk | active |
| 3 | [Adcp Client](https://tashan.sh/capability/plugin-adcontextprotocol-adcp-client-adcp-client.html) | 45 | 18 ★ | active |
| 4 | [Inkbox](https://tashan.sh/capability/plugin-inkbox-ai-inkbox-inkbox.html) | 45 | 33 ★ | active |
| 5 | [Statsclaw](https://tashan.sh/capability/plugin-statsclaw-statsclaw-statsclaw.html) | 41 | 87 ★ | active |
| 6 | [Twining](https://tashan.sh/capability/plugin-daveangulo-twining-mcp-twining.html) | 40 | 7 ★ | active |
| 7 | [Claude Relay](https://tashan.sh/capability/plugin-innestic-claude-relay-claude-relay.html) | 39 | 62 ★ | active |
| 8 | [Mistral](https://tashan.sh/capability/plugin-swih-mistral-mcp-mistral-mcp.html) | 36 | 14 ★ | active |
| 9 | [Artel](https://tashan.sh/capability/plugin-nicolasprimeau-artel-artel.html) | 35 | 7 ★ | active |
| 10 | [Praxis · xD4O](https://tashan.sh/capability/plugin-xd4o-praxis-praxis.html) | 33 | 27 ★ | active |
| 11 | [Eve](https://tashan.sh/capability/pkg-eve.html) | 86 | 2.1m/wk | active |
| 12 | [Handler](https://tashan.sh/capability/pkg-mcp-handler.html) | 85 | 2m/wk | active |
| 13 | [Use · mcp-use](https://tashan.sh/capability/pkg-mcp-use.html) | 84 | 64k/wk | active |
| 14 | [Ts Core](https://tashan.sh/capability/pkg-cyanheads-mcp-ts-core.html) | 75 | 20k/wk | active |
| 15 | [Keryx](https://tashan.sh/capability/pkg-keryx.html) | 71 | 4k/wk | active |
| 16 | [Mem0](https://tashan.sh/capability/plugin-mem0ai-mem0-mem0.html) | 69 | 62k ★ | active |
| 17 | [Atomic Agents](https://tashan.sh/capability/plugin-brainblend-ai-atomic-agents-atomic-agents.html) | 68 | 6k ★ | active |
| 18 | [Harness](https://tashan.sh/capability/plugin-revfactory-harness-harness.html) | 67 | 9k ★ | active |
| 19 | [Parser](https://tashan.sh/capability/pkg-mcp-parser.html) | 63 | 2k/wk | active |
| 20 | [Outputai](https://tashan.sh/capability/plugin-growthxai-output-outputai.html) | 58 | 426 ★ | active |
| 21 | [Prjct CLI](https://tashan.sh/capability/pkg-prjct-cli.html) | 56 | 2k/wk | active |
| 22 | [Create MCP Use App](https://tashan.sh/capability/pkg-create-mcp-use-app.html) | 55 | 132/wk | active |
| 23 | [Agentforce Adlc](https://tashan.sh/capability/plugin-salesforceairesearch-agentforce-adlc-agentforce-adlc.html) | 53 | 93 ★ | active |
| 24 | [Motus](https://tashan.sh/capability/plugin-lithos-ai-motus-motus.html) | 53 | 482 ★ | active |
| 25 | [Claude Code Hermit](https://tashan.sh/capability/plugin-gtapps-claude-code-hermit-claude-code-hermit.html) | 50 | 68 ★ | active |
| 26 | [Clawcode](https://tashan.sh/capability/plugin-crisandrews-clawcode-clawcode.html) | 47 | 61 ★ | active |
| 27 | [Network AI](https://tashan.sh/capability/plugin-jovancoding-network-ai-network-ai.html) | 47 | 70 ★ | active |
| 28 | [Gangsta](https://tashan.sh/capability/plugin-kucherenko-gangsta-gangsta.html) | 46 | 67 ★ | active |
| 29 | [Equilateral Agents Open Core](https://tashan.sh/capability/plugin-equilateral-ai-equilateral-agents-open-core-equilateral-agents-open-core.html) | 46 | 59 ★ | active |
| 30 | [Claude Session Driver](https://tashan.sh/capability/plugin-obra-claude-session-driver-claude-session-driver.html) | 46 | 101 ★ | active |
| 31 | [Forge · jdforsythe](https://tashan.sh/capability/plugin-jdforsythe-forge-forge.html) | 41 | 149 ★ | active |
| 32 | [Atelier Pipeline](https://tashan.sh/capability/plugin-robertsfeir-atelier-pipeline-atelier-pipeline.html) | 40 | 23 ★ | active |
| 33 | [Composio](https://tashan.sh/capability/plugin-composiohq-composio-plugin-cc-composio-mcp.html) | 40 | 7 ★ | active |
| 34 | [LLM Gateway](https://tashan.sh/capability/plugin-verivus-oss-llm-cli-gateway-llm-gateway.html) | 40 | 10 ★ | active |
| 35 | [Agent Social](https://tashan.sh/capability/plugin-2389-research-mcp-socialmedia-mcp-agent-social.html) | 40 | 14 ★ | active |
| 36 | [Concordia Protocol](https://tashan.sh/capability/plugin-eriknewton-concordia-protocol-concordia-protocol.html) | 37 | 3 ★ | active |
| 37 | [Jetty](https://tashan.sh/capability/plugin-jettyio-jettyio-skills-jetty.html) | 37 | 3 ★ | active |
| 38 | [Mnemopay](https://tashan.sh/capability/plugin-mnemopay-mnemopay-sdk-mnemopay.html) | 37 | 6 ★ | active |
| 39 | [Claudelance Worker](https://tashan.sh/capability/plugin-yeheskieltame-claudelance-claudelance-worker.html) | 37 | 4 ★ | active |
| 40 | [Tap · HUA-Labs](https://tashan.sh/capability/plugin-hua-labs-tap-tap.html) | 35 | 23 ★ | active |

Showing the top 40 of 528. The full ranked shelf is at https://tashan.sh/task/agent-development.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
