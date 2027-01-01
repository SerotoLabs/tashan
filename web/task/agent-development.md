# What to use for agent development

> Building the agent itself — tools, memory, orchestration, handoffs.

Source: https://tashan.sh/task/agent-development.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [Loki Mode](https://tashan.sh/capability/pkg-loki-mode.html) | 77 | 45k/wk | active |
| 2 | [Agent Afk](https://tashan.sh/capability/pkg-agent-afk.html) | 73 | 11k/wk | active |
| 3 | [Adcp Client](https://tashan.sh/capability/plugin-adcontextprotocol-adcp-client-adcp-client.html) | 43 | 18 ★ | active |
| 4 | [Inkbox](https://tashan.sh/capability/plugin-inkbox-ai-inkbox-inkbox.html) | 43 | 33 ★ | active |
| 5 | [Statsclaw](https://tashan.sh/capability/plugin-statsclaw-statsclaw-statsclaw.html) | 39 | 87 ★ | active |
| 6 | [Twining](https://tashan.sh/capability/plugin-daveangulo-twining-mcp-twining.html) | 38 | 7 ★ | active |
| 7 | [Claude Relay](https://tashan.sh/capability/plugin-innestic-claude-relay-claude-relay.html) | 37 | 62 ★ | active |
| 8 | [Mistral](https://tashan.sh/capability/plugin-swih-mistral-mcp-mistral-mcp.html) | 34 | 14 ★ | abandoned |
| 9 | [Artel](https://tashan.sh/capability/plugin-nicolasprimeau-artel-artel.html) | 33 | 7 ★ | active |
| 10 | [Praxis · xD4O](https://tashan.sh/capability/plugin-xd4o-praxis-praxis.html) | 32 | 27 ★ | active |
| 11 | [Handler](https://tashan.sh/capability/pkg-mcp-handler.html) | 84 | 2m/wk | active |
| 12 | [Eve](https://tashan.sh/capability/pkg-eve.html) | 83 | 2.1m/wk | active |
| 13 | [Use · mcp-use](https://tashan.sh/capability/pkg-mcp-use.html) | 83 | 48k/wk | active |
| 14 | [Ts Core](https://tashan.sh/capability/pkg-cyanheads-mcp-ts-core.html) | 75 | 34k/wk | active |
| 15 | [Keryx](https://tashan.sh/capability/pkg-keryx.html) | 69 | 4k/wk | active |
| 16 | [Mem0](https://tashan.sh/capability/plugin-mem0ai-mem0-mem0.html) | 67 | 62k ★ | active |
| 17 | [Atomic Agents](https://tashan.sh/capability/plugin-brainblend-ai-atomic-agents-atomic-agents.html) | 65 | 6k ★ | active |
| 18 | [Harness](https://tashan.sh/capability/plugin-revfactory-harness-harness.html) | 64 | 9k ★ | active |
| 19 | [Parser](https://tashan.sh/capability/pkg-mcp-parser.html) | 59 | 2k/wk | active |
| 20 | [Outputai](https://tashan.sh/capability/plugin-growthxai-output-outputai.html) | 56 | 426 ★ | active |
| 21 | [Prjct CLI](https://tashan.sh/capability/pkg-prjct-cli.html) | 53 | 2k/wk | active |
| 22 | [Create MCP Use App](https://tashan.sh/capability/pkg-create-mcp-use-app.html) | 52 | 132/wk | active |
| 23 | [Agentforce Adlc](https://tashan.sh/capability/plugin-salesforceairesearch-agentforce-adlc-agentforce-adlc.html) | 51 | 93 ★ | active |
| 24 | [Motus](https://tashan.sh/capability/plugin-lithos-ai-motus-motus.html) | 51 | 482 ★ | active |
| 25 | [Claude Code Hermit](https://tashan.sh/capability/plugin-gtapps-claude-code-hermit-claude-code-hermit.html) | 48 | 68 ★ | active |
| 26 | [Claude Session Driver](https://tashan.sh/capability/plugin-obra-claude-session-driver-claude-session-driver.html) | 46 | 101 ★ | stable |
| 27 | [Clawcode](https://tashan.sh/capability/plugin-crisandrews-clawcode-clawcode.html) | 45 | 61 ★ | active |
| 28 | [Network AI](https://tashan.sh/capability/plugin-jovancoding-network-ai-network-ai.html) | 45 | 70 ★ | active |
| 29 | [Gangsta](https://tashan.sh/capability/plugin-kucherenko-gangsta-gangsta.html) | 44 | 67 ★ | active |
| 30 | [Equilateral Agents Open Core](https://tashan.sh/capability/plugin-equilateral-ai-equilateral-agents-open-core-equilateral-agents-open-core.html) | 44 | 59 ★ | active |
| 31 | [Forge · jdforsythe](https://tashan.sh/capability/plugin-jdforsythe-forge-forge.html) | 39 | 149 ★ | active |
| 32 | [Atelier Pipeline](https://tashan.sh/capability/plugin-robertsfeir-atelier-pipeline-atelier-pipeline.html) | 38 | 23 ★ | abandoned |
| 33 | [Composio](https://tashan.sh/capability/plugin-composiohq-composio-plugin-cc-composio-mcp.html) | 38 | 7 ★ | active |
| 34 | [LLM Gateway](https://tashan.sh/capability/plugin-verivus-oss-llm-cli-gateway-llm-gateway.html) | 38 | 10 ★ | active |
| 35 | [Agent Social](https://tashan.sh/capability/plugin-2389-research-mcp-socialmedia-mcp-agent-social.html) | 38 | 14 ★ | active |
| 36 | [Claudelance Worker](https://tashan.sh/capability/plugin-yeheskieltame-claudelance-claudelance-worker.html) | 36 | 4 ★ | active |
| 37 | [Mnemopay](https://tashan.sh/capability/plugin-mnemopay-mnemopay-sdk-mnemopay.html) | 35 | 6 ★ | abandoned |
| 38 | [Sema](https://tashan.sh/capability/plugin-emergent-wisdom-sema-sema.html) | 34 | 9 ★ | active |
| 39 | [Tap · HUA-Labs](https://tashan.sh/capability/plugin-hua-labs-tap-tap.html) | 33 | 23 ★ | abandoned |
| 40 | [Triflux](https://tashan.sh/capability/plugin-tellang-triflux-triflux.html) | 33 | 7 ★ | active |

Showing the top 40 of 498. The full ranked shelf is at https://tashan.sh/task/agent-development.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
