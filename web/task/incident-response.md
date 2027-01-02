# What to use for incident response

> 'On-call', 'incident', 'postmortem' — SRE vocabulary.

Source: https://tashan.sh/task/incident-response.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [Sentry CLI](https://tashan.sh/capability/plugin-getsentry-cli-sentry-cli.html) | 51 | 101 ★ | active |
| 2 | [Graylog Log Search](https://tashan.sh/capability/plugin-pranavj17-mcp-server-graylog-graylog-log-search.html) | 35 | 6 ★ | abandoned |
| 3 | [Grafana · grafana](https://tashan.sh/capability/plugin-grafana-ai-marketplace-grafana-mcp.html) | 48 | 3 marketplaces | — |
| 4 | [Monte Carlo Agent Toolkit](https://tashan.sh/capability/plugin-monte-carlo-data-mc-agent-toolkit-monte-carlo-agent-toolkit.html) | 46 | 90 ★ | active |
| 5 | [Honeycomb](https://tashan.sh/capability/plugin-honeycombio-agent-skill-honeycomb.html) | 46 | 18 ★ | active |
| 6 | [Debugbundle](https://tashan.sh/capability/pkg-debugbundle-mcp.html) | 40 | 190/wk | active |
| 7 | [Cloud Sre](https://tashan.sh/capability/plugin-beginwithu-agent-skills-cloud-sre.html) | 42 | 1 marketplaces | active |

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
