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
| 2 | [Supabase](https://tashan.sh/capability/pkg-supabase-mcp-server-supabase.html) | 96 | 139k/wk | active |
| 3 | [Dbhub](https://tashan.sh/capability/pkg-bytebase-dbhub.html) | 83 | 343k/wk | active |
| 4 | [Dbx App](https://tashan.sh/capability/pkg-dbx-app-mcp-server.html) | 74 | 11k/wk | active |
| 5 | [NexQL Postgres](https://tashan.sh/capability/pkg-nexql-mcp.html) | 46 | 367/wk | active |
| 6 | [Sap Hana CLI](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-hana-cli.html) | 42 | 1 marketplaces | — |
| 7 | [Sap Sqlscript](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-sqlscript.html) | 42 | 1 marketplaces | — |
| 8 | [Postgres · modelcontextprotocol](https://tashan.sh/capability/pkg-modelcontextprotocol-server-postgres.html) | not scored | 132k/wk | abandoned |
| 9 | [MySQL · benborla29](https://tashan.sh/capability/pkg-benborla29-mcp-server-mysql.html) | 54 | 31k/wk | abandoned |
| 10 | [Infrawise](https://tashan.sh/capability/pkg-infrawise.html) | 65 | 655/wk | active |
| 11 | [Mssql](https://tashan.sh/capability/pkg-mssql-mcp.html) | 51 | 792/wk | active |
| 12 | [Mssql · vicagbasi](https://tashan.sh/capability/pkg-mssql-mcp-server.html) | 44 | 4k/wk | active |
| 13 | [Read Only Local Postgres](https://tashan.sh/capability/pkg-hovecapital-read-only-postgres-mcp-server.html) | 44 | 163/wk | active |
| 14 | [Infino AI](https://tashan.sh/capability/pkg-infino-ai-mcp-server.html) | 39 | 180/wk | active |
| 15 | [Run402](https://tashan.sh/capability/pkg-run402-mcp.html) | 71 | 6k/wk | active |
| 16 | [Postgres](https://tashan.sh/capability/pkg-henkey-postgres-mcp-server.html) | 58 | 2k/wk | active |
| 17 | [SQLite](https://tashan.sh/capability/pkg-mcp-sqlite.html) | 54 | 758/wk | stable |
| 18 | [Read Only Local MySQL](https://tashan.sh/capability/pkg-hovecapital-read-only-mysql-mcp-server.html) | 50 | 203/wk | active |
| 19 | [Redash · seob717](https://tashan.sh/capability/pkg-redash-mcp.html) | 47 | 305/wk | active |
| 20 | [Dm8](https://tashan.sh/capability/pkg-mcp-dm8-server.html) | 44 | 409/wk | active |
| 21 | [Sqemo](https://tashan.sh/capability/pkg-sqemo-mcp.html) | 44 | 316/wk | active |
| 22 | [Mssql · connorbritain](https://tashan.sh/capability/pkg-connorbritain-mssql-mcp-server.html) | 44 | 251/wk | active |
| 23 | [PostgreSQL (hardened, read-only)](https://tashan.sh/capability/pkg-postgres-mcp-hardened.html) | 44 | 189/wk | active |
| 24 | [DB Connect](https://tashan.sh/capability/pkg-mcp-db-connect.html) | 41 | 142/wk | active |
| 25 | [TinyPivot — Data Analysis Studio for AI Agents](https://tashan.sh/capability/pkg-smallwebco-tinypivot-mcp.html) | 72 | 6k/wk | active |
| 26 | [Spacetimedb](https://tashan.sh/capability/plugin-clockworklabs-spacetimedb-spacetimedb.html) | 71 | 25k ★ | active |
| 27 | [SAP HANA CLI](https://tashan.sh/capability/pkg-hana-cli.html) | 71 | 4k/wk | active |
| 28 | [Multi Dbs](https://tashan.sh/capability/pkg-multi-dbs-mcp.html) | 69 | 3k/wk | active |
| 29 | [MySQL](https://tashan.sh/capability/pkg-berthojoris-mcp-mysql-server.html) | 67 | 1k/wk | active |
| 30 | [Viberaven](https://tashan.sh/capability/pkg-viberaven-mcp.html) | 67 | 831/wk | active |
| 31 | [Pgboxdb](https://tashan.sh/capability/plugin-pgrundev-pgboxdb-pgboxdb.html) | 66 | 755 ★ | active |
| 32 | [Querydig](https://tashan.sh/capability/pkg-querydig.html) | 65 | 1k/wk | active |
| 33 | [Backwrite PostgreSQL 19](https://tashan.sh/capability/pkg-backwrite-mcp.html) | 65 | 1k/wk | active |
| 34 | [SqlWard SQL Lineage & Security Guardrail](https://tashan.sh/capability/pkg-szdatatalk-sqlward-mcp.html) | 64 | 1k/wk | active |
| 35 | [Rebase](https://tashan.sh/capability/pkg-rebasepro-mcp.html) | 64 | 745/wk | active |
| 36 | [Nuthatch](https://tashan.sh/capability/pkg-nuthatch-indexer.html) | 64 | 600/wk | active |
| 37 | [Neosql](https://tashan.sh/capability/pkg-neosql-mcp.html) | 64 | 595/wk | active |
| 38 | [Sqlcraft](https://tashan.sh/capability/pkg-mcp-sqlcraft.html) | 63 | 833/wk | active |
| 39 | [Sashido](https://tashan.sh/capability/pkg-sashido-mcp-server.html) | 63 | 226/wk | active |
| 40 | [Querith](https://tashan.sh/capability/pkg-querith.html) | 62 | 790/wk | active |

Showing the top 40 of 83. The full ranked shelf is at https://tashan.sh/task/database-access.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
