# How many MCP servers charge agents per call?

Canonical: https://tashan.sh/learn/mcp-servers-that-charge-agents
Measured: 2026-12-18
Source: tashan (https://tashan.sh)

> **Quick answer.** **252** of the **13,628** capabilities tashan tracks mention **x402** in their own npm description, and **294** advertise per-call payment in some form — USDC, micropayments, or pay-per-tool-call. That is what the authors *say*, counted from the text they published. It is not a verified integration, and this page does not claim it is.

## Which ones, by adoption?

| package | weekly | what it says | evidence |
| --- | --- | --- | --- |
| shinjuku-shield | 10,217 | Private x402 payments on Solana: shield, pay, and unshield USDC with optional spending lim | measured |
| run402-mcp | 6,024 | x402 pay-per-call infra for agents: $0.03 image generation, Postgres, auth, storage, funct | measured |
| @agent402-dev/pay-mcp | 3,589 | Pay x402 APIs (USDC, PREQ) and run Agent402 Bond deals from your own wallet. Refuses by de | measured |
| agent402-mcp | 3,152 | Agentic Finance: your AI acts on live pages, market data, images and voice, paid by card o | measured |
| @paystage/preflight | 2,942 | x402 payment safety: agent spend policy enforced before the wallet signs. | measured |
| agentwallet-mcp | 2,462 | Wallet infrastructure for Ai agents. EVM + Solana. x402 payments. No KYC. | measured |
| @blockrun/mcp | 2,415 | Web search, deep research, prediction markets & crypto data for AI agents. Pay per call vi | measured |
| foundry-x402 | 2,172 | Auto-paying x402 MCP wallet bridge, honeypot & wash-trade oracle, route failover & ICP gua | measured |
| @paywithtender/mcp | 2,088 | Let AI agents pay x402 APIs with any token on Robinhood Chain. Merchants get exact USDG. | measured |
| agentcash | 1,922 | Generic MCP server for calling x402-protected APIs with automatic payment handling | measured |
| shinjuku-shielded | 1,562 | Private x402 payments on Solana: shield, pay, and unshield USDC under caps you set. | measured |
| @paystage/mcp | 1,535 | x402 payment safety: judge a payment against your policy before signing. No keys, never si | measured |
| latam-market-mcp | 1,300 | Real-time LATAM FX rates (ARS, BRL, MXN, CLP) & KYB credit risk checks via x402 on Base. | measured |
| x402-domain-trust-mcp | 1,135 | Audit domain trust, DNS posture, and HTTP redirects (10 free calls/day, then x402 USDC). | measured |
| aegis-swap-mcp | 1,074 | Zero-custody DeFi rug scanner, KKT split router, MEV shield & local calldata firewall via | measured |

## Why does the distinction between 'says' and 'does' matter here?

Because money is involved. A keyword in a description costs an author nothing — this index already had to stop trusting npm keywords when a Yahoo Finance client turned out to declare `mcp`, `agent` and `skill`. tashan can tell you how many packages make the claim, and what their upkeep, advisories and provenance look like. It cannot tell you a payment endpoint honours what it charges for.

## Is anyone worried about this already?

Yes, and it is in the corpus: at least one server exists purely to “verify x402 payment endpoints before an AI agent pays”, with scam scoring. A market that has grown its own fraud-checking layer is a market with fraud in it.

## How do I check one before my agent pays it?

```
curl -s 'https://tashan.sh/v0.1/lookup?name=

'
```

Free, no account. You get the score, the advisories at the version you would install, whether it was built in CI with attestation, and what it declares it can reach. None of that is a guarantee about a payment endpoint — it is the public evidence about the package serving it.

## FAQ

### Does tashan take agent payments?

Request a paid operation to get its current HTTP 402 quote. When settlement is available, the response includes the accepted network, asset and amount. Lookups are free.

### Is this list current?

It is recounted from npm descriptions every night, and the page does not render at all below 25 — a table of six would be noise dressed as a trend.
