# What to use for database access

> Connecting to a database and getting data out — distinct from tuning it. Six independent graders all routed plain Postgres/Mongo/BigQuery connectors into `query-optimization`, whose label reads as EXPLAIN-plan work; that mismatch is what surfaced this gap.

Source: https://tashan.sh/task/database-access.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [MongoDB](https://tashan.sh/capability/pkg-mongodb-mcp-server.html) | 85 | 256k/wk | active |
| 2 | [Supabase](https://tashan.sh/capability/pkg-supabase-mcp-server-supabase.html) | 98 | 139k/wk | active |
| 3 | [Dbhub](https://tashan.sh/capability/pkg-bytebase-dbhub.html) | 85 | 343k/wk | active |
| 4 | [Dbx App](https://tashan.sh/capability/pkg-dbx-app-mcp-server.html) | 72 | 8k/wk | active |
| 5 | [NexQL Postgres](https://tashan.sh/capability/pkg-nexql-mcp.html) | 48 | 367/wk | active |
| 6 | [Sap Hana CLI](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-hana-cli.html) | 42 | 1 marketplaces | — |
| 7 | [Sap Sqlscript](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-sqlscript.html) | 42 | 1 marketplaces | — |
| 8 | [Postgres · modelcontextprotocol](https://tashan.sh/capability/pkg-modelcontextprotocol-server-postgres.html) | not scored | 140k/wk | abandoned |
| 9 | [MySQL](https://tashan.sh/capability/pkg-benborla29-mcp-server-mysql.html) | 56 | 31k/wk | active |
| 10 | [Mssql](https://tashan.sh/capability/pkg-mssql-mcp.html) | 53 | 792/wk | active |
| 11 | [Infrawise](https://tashan.sh/capability/pkg-infrawise.html) | 49 | 416/wk | active |
| 12 | [Mssql · vicagbasi](https://tashan.sh/capability/pkg-mssql-mcp-server.html) | 45 | 4k/wk | active |
| 13 | [Read Only Local Postgres](https://tashan.sh/capability/pkg-hovecapital-read-only-postgres-mcp-server.html) | 45 | 163/wk | active |
| 14 | [Infino AI](https://tashan.sh/capability/pkg-infino-ai-mcp-server.html) | 41 | 180/wk | active |
| 15 | [Run402](https://tashan.sh/capability/pkg-run402-mcp.html) | 73 | 6k/wk | active |
| 16 | [Postgres](https://tashan.sh/capability/pkg-henkey-postgres-mcp-server.html) | 59 | 2k/wk | active |
| 17 | [SQLite](https://tashan.sh/capability/pkg-mcp-sqlite.html) | 53 | 488/wk | stable |
| 18 | [Read Only Local MySQL](https://tashan.sh/capability/pkg-hovecapital-read-only-mysql-mcp-server.html) | 51 | 203/wk | active |
| 19 | [Redash · seob717](https://tashan.sh/capability/pkg-redash-mcp.html) | 49 | 305/wk | active |
| 20 | [Sqemo](https://tashan.sh/capability/pkg-sqemo-mcp.html) | 46 | 316/wk | active |
| 21 | [Dm8](https://tashan.sh/capability/pkg-mcp-dm8-server.html) | 45 | 409/wk | active |
| 22 | [Mssql · connorbritain](https://tashan.sh/capability/pkg-connorbritain-mssql-mcp-server.html) | 45 | 251/wk | active |
| 23 | [PostgreSQL (hardened, read-only)](https://tashan.sh/capability/pkg-postgres-mcp-hardened.html) | 45 | 189/wk | active |
| 24 | [DB Connect](https://tashan.sh/capability/pkg-mcp-db-connect.html) | 42 | 142/wk | active |
| 25 | [Spacetimedb](https://tashan.sh/capability/plugin-clockworklabs-spacetimedb-spacetimedb.html) | 73 | 25k ★ | active |
| 26 | [TinyPivot — Data Analysis Studio for AI Agents](https://tashan.sh/capability/pkg-smallwebco-tinypivot-mcp.html) | 73 | 6k/wk | active |
| 27 | [Pgboxdb](https://tashan.sh/capability/plugin-pgrundev-pgboxdb-pgboxdb.html) | 68 | 755 ★ | active |
| 28 | [Querydig](https://tashan.sh/capability/pkg-querydig.html) | 68 | 1k/wk | active |
| 29 | [SqlWard SQL Lineage & Security Guardrail](https://tashan.sh/capability/pkg-szdatatalk-sqlward-mcp.html) | 67 | 1k/wk | active |
| 30 | [Nuthatch](https://tashan.sh/capability/pkg-nuthatch-indexer.html) | 67 | 1k/wk | active |
| 31 | [Neosql](https://tashan.sh/capability/pkg-neosql-mcp.html) | 65 | 595/wk | active |
| 32 | [Querith](https://tashan.sh/capability/pkg-querith.html) | 64 | 790/wk | active |
| 33 | [Zektor](https://tashan.sh/capability/pkg-zektor.html) | 63 | 356/wk | active |
| 34 | [Dbmcp](https://tashan.sh/capability/pkg-haymon-ai-dbmcp.html) | 59 | 377/wk | active |
| 35 | [Rowstile](https://tashan.sh/capability/pkg-rowstile.html) | 59 | 319/wk | active |
| 36 | [Dbmastermind](https://tashan.sh/capability/pkg-dbmastermind-mcp.html) | 57 | 254/wk | active |
| 37 | [Tusk](https://tashan.sh/capability/pkg-tusk-mcp.html) | 56 | 200/wk | active |
| 38 | [Monacloud](https://tashan.sh/capability/pkg-monacloud-mcp.html) | 53 | 419/wk | active |
| 39 | [Databases (read-only, switchable)](https://tashan.sh/capability/pkg-shibbirweb-mcp-db-read-only.html) | 49 | 537/wk | active |
| 40 | [Seedfast](https://tashan.sh/capability/pkg-seedfast.html) | 49 | 221/wk | active |

Showing the top 40 of 73. The full ranked shelf is at https://tashan.sh/task/database-access.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
