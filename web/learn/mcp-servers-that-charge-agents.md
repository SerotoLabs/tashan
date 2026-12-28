# How many MCP servers charge agents per call?

Canonical: https://tashan.sh/learn/mcp-servers-that-charge-agents
Measured: 2026-12-28
Source: tashan (https://tashan.sh)

> **Quick answer.** **249** of the **13,689** capabilities tashan tracks mention **x402** in their own npm description, and **292** advertise per-call payment in some form — USDC, micropayments, or pay-per-tool-call. That is what the authors *say*, counted from the text they published. It is not a verified integration, and this page does not claim it is.

## Which ones, by adoption?

| package | weekly | what it says | evidence |
| --- | --- | --- | --- |
| run402-mcp | 8,113 | x402 pay-per-call infra for agents: $0.03 image generation, Postgres, auth, storage, funct | measured |
| shinjuku-shield | 4,821 | Private x402 payments on Solana: shield, pay, and unshield USDC with optional spending lim | measured |
| agentcash | 4,540 | Generic MCP server for calling x402-protected APIs with automatic payment handling | measured |
| mcp-server-feraterra | 3,876 | 32-tool Polymarket, Kalshi & Hyperliquid L2 arb, UMA traps, macro hedge & whale MCP ($0.01 | measured |
| agent402-mcp | 3,152 | Agentic Finance: your AI acts on live pages, market data, images and voice, paid by card o | measured |
| skdatalabs-b2b-mcp | 3,124 | 46 B2B lead registries, FMCSA/Form D CSVs & 9-chain USDT/IBAN/OFAC KYB ($0.01 x402, $5 500 | measured |
| @paystage/preflight | 2,942 | x402 payment safety: agent spend policy enforced before the wallet signs. | measured |
| agentwallet-mcp | 2,337 | Wallet infrastructure for Ai agents. EVM + Solana. x402 payments. No KYC. | measured |
| moni-watch-cli | 1,626 | Free DevOps MCP + in-band x402 Pro: Mock JSON APIs, webhook bin, URL-to-Markdown, HTTP/DNS | measured |
| @paystage/mcp | 1,535 | x402 payment safety: judge a payment against your policy before signing. No keys, never si | measured |
| @aqb-foundation/trade-mcp | 1,249 | Quantum-safe Base MCP: x402 USDC audit, QuoterV2 live quotes, honeypot sim & ML-DSA-65. | measured |
| aegis-swap-mcp | 1,074 | Zero-custody DeFi rug scanner, KKT split router, MEV shield & local calldata firewall via | measured |
| rpc402-mcp | 1,009 | RPC402: composed on-chain reads (balances, chain status, tx, logs) - $0.002 USDC per call | measured |
| @gattycheng/gatty-agent-mcp | 949 | x402 Base USDC ($0.005+): HK SFC crypto check, HKEX filings, WeChat scraper & scanned PDF | measured |
| x402apis-mcp | 945 | Find pay-per-call x402 APIs by task, compare prices and health, and get payment details. | measured |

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
