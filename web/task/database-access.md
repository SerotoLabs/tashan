# What to use for database access

> Connecting to a database and getting data out — distinct from tuning it. Six independent graders all routed plain Postgres/Mongo/BigQuery connectors into `query-optimization`, whose label reads as EXPLAIN-plan work; that mismatch is what surfaced this gap.

Source: https://tashan.sh/task/database-access.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [MongoDB](https://tashan.sh/capability/pkg-mongodb-mcp-server.html) | 84 | 256k/wk | active |
| 2 | [Supabase](https://tashan.sh/capability/pkg-supabase-mcp-server-supabase.html) | 97 | 139k/wk | active |
| 3 | [Dbhub](https://tashan.sh/capability/pkg-bytebase-dbhub.html) | 84 | 343k/wk | active |
| 4 | [Dbx App](https://tashan.sh/capability/pkg-dbx-app-mcp-server.html) | 72 | 8k/wk | active |
| 5 | [NexQL Postgres](https://tashan.sh/capability/pkg-nexql-mcp.html) | 47 | 367/wk | active |
| 6 | [Sap Hana CLI](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-hana-cli.html) | 42 | 1 marketplaces | — |
| 7 | [Sap Sqlscript](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-sqlscript.html) | 42 | 1 marketplaces | — |
| 8 | [Postgres · modelcontextprotocol](https://tashan.sh/capability/pkg-modelcontextprotocol-server-postgres.html) | not scored | 140k/wk | abandoned |
| 9 | [MySQL · benborla29](https://tashan.sh/capability/pkg-benborla29-mcp-server-mysql.html) | 54 | 31k/wk | active |
| 10 | [Infrawise](https://tashan.sh/capability/pkg-infrawise.html) | 66 | 655/wk | active |
| 11 | [Mssql](https://tashan.sh/capability/pkg-mssql-mcp.html) | 51 | 792/wk | active |
| 12 | [Read Only Local Postgres](https://tashan.sh/capability/pkg-hovecapital-read-only-postgres-mcp-server.html) | 45 | 163/wk | active |
| 13 | [Mssql · vicagbasi](https://tashan.sh/capability/pkg-mssql-mcp-server.html) | 44 | 4k/wk | active |
| 14 | [Infino AI](https://tashan.sh/capability/pkg-infino-ai-mcp-server.html) | 40 | 180/wk | active |
| 15 | [Run402](https://tashan.sh/capability/pkg-run402-mcp.html) | 72 | 6k/wk | active |
| 16 | [Postgres](https://tashan.sh/capability/pkg-henkey-postgres-mcp-server.html) | 59 | 2k/wk | active |
| 17 | [SQLite](https://tashan.sh/capability/pkg-mcp-sqlite.html) | 54 | 758/wk | stable |
| 18 | [Read Only Local MySQL](https://tashan.sh/capability/pkg-hovecapital-read-only-mysql-mcp-server.html) | 50 | 203/wk | active |
| 19 | [Redash · seob717](https://tashan.sh/capability/pkg-redash-mcp.html) | 48 | 305/wk | active |
| 20 | [Sqemo](https://tashan.sh/capability/pkg-sqemo-mcp.html) | 45 | 316/wk | active |
| 21 | [Dm8](https://tashan.sh/capability/pkg-mcp-dm8-server.html) | 44 | 409/wk | active |
| 22 | [Mssql · connorbritain](https://tashan.sh/capability/pkg-connorbritain-mssql-mcp-server.html) | 44 | 251/wk | active |
| 23 | [PostgreSQL (hardened, read-only)](https://tashan.sh/capability/pkg-postgres-mcp-hardened.html) | 44 | 189/wk | active |
| 24 | [DB Connect](https://tashan.sh/capability/pkg-mcp-db-connect.html) | 41 | 142/wk | active |
| 25 | [Spacetimedb](https://tashan.sh/capability/plugin-clockworklabs-spacetimedb-spacetimedb.html) | 72 | 25k ★ | active |
| 26 | [TinyPivot — Data Analysis Studio for AI Agents](https://tashan.sh/capability/pkg-smallwebco-tinypivot-mcp.html) | 72 | 6k/wk | active |
| 27 | [SAP HANA CLI](https://tashan.sh/capability/pkg-hana-cli.html) | 72 | 4k/wk | active |
| 28 | [Pgboxdb](https://tashan.sh/capability/plugin-pgrundev-pgboxdb-pgboxdb.html) | 67 | 755 ★ | active |
| 29 | [MySQL](https://tashan.sh/capability/pkg-berthojoris-mcp-mysql-server.html) | 67 | 1k/wk | active |
| 30 | [Querydig](https://tashan.sh/capability/pkg-querydig.html) | 66 | 1k/wk | active |
| 31 | [SqlWard SQL Lineage & Security Guardrail](https://tashan.sh/capability/pkg-szdatatalk-sqlward-mcp.html) | 65 | 1k/wk | active |
| 32 | [Backwrite PostgreSQL 19](https://tashan.sh/capability/pkg-backwrite-mcp.html) | 65 | 1k/wk | active |
| 33 | [Nuthatch](https://tashan.sh/capability/pkg-nuthatch-indexer.html) | 65 | 1k/wk | active |
| 34 | [Rebase](https://tashan.sh/capability/pkg-rebasepro-mcp.html) | 65 | 745/wk | active |
| 35 | [Neosql](https://tashan.sh/capability/pkg-neosql-mcp.html) | 64 | 595/wk | active |
| 36 | [Querymoat](https://tashan.sh/capability/pkg-querymoat-mcp.html) | 63 | 944/wk | active |
| 37 | [Querith](https://tashan.sh/capability/pkg-querith.html) | 63 | 790/wk | active |
| 38 | [Sashido](https://tashan.sh/capability/pkg-sashido-mcp-server.html) | 63 | 226/wk | active |
| 39 | [Stoolap](https://tashan.sh/capability/pkg-stoolap-mcp.html) | 61 | 415/wk | active |
| 40 | [Gatekeeper](https://tashan.sh/capability/pkg-gldywn-gatekeeper-mcp-server.html) | 61 | 375/wk | active |

Showing the top 40 of 84. The full ranked shelf is at https://tashan.sh/task/database-access.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
