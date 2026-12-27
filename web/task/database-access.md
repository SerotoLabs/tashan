# What to use for database access

> Connecting to a database and getting data out — distinct from tuning it. Six independent graders all routed plain Postgres/Mongo/BigQuery connectors into `query-optimization`, whose label reads as EXPLAIN-plan work; that mismatch is what surfaced this gap.

Source: https://tashan.sh/task/database-access.html
Ranked by fit for the task, then how well it documents itself, then the tashan score
  (upkeep and freshness, gated by real adoption). Public evidence only — nothing paid can
  change a rank. Method: https://tashan.sh/methodology.html

## Ranked

| # | Capability | tashan score | Adoption evidence | Activity |
|---|---|---|---|---|
| 1 | [MongoDB](https://tashan.sh/capability/pkg-mongodb-mcp-server.html) | 85 | 457k/wk | active |
| 2 | [Supabase](https://tashan.sh/capability/pkg-supabase-mcp-server-supabase.html) | 99 | 190k/wk | active |
| 3 | [Dbhub](https://tashan.sh/capability/pkg-bytebase-dbhub.html) | 87 | 1m/wk | active |
| 4 | [Dbx App](https://tashan.sh/capability/pkg-dbx-app-mcp-server.html) | 74 | 11k/wk | active |
| 5 | [NexQL Postgres](https://tashan.sh/capability/pkg-nexql-mcp.html) | 45 | 367/wk | active |
| 6 | [Sap Hana CLI](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-hana-cli.html) | 42 | 1 marketplaces | — |
| 7 | [Sap Sqlscript](https://tashan.sh/capability/plugin-andreafusar-https-github-com-secondsky-sap-skills-sap-sqlscript.html) | 42 | 1 marketplaces | — |
| 8 | [Postgres · modelcontextprotocol](https://tashan.sh/capability/pkg-modelcontextprotocol-server-postgres.html) | not scored | 132k/wk | abandoned |
| 9 | [MySQL · benborla29](https://tashan.sh/capability/pkg-benborla29-mcp-server-mysql.html) | 53 | 35k/wk | abandoned |
| 10 | [Infrawise](https://tashan.sh/capability/pkg-infrawise.html) | 64 | 655/wk | active |
| 11 | [Mssql](https://tashan.sh/capability/pkg-mssql-mcp.html) | 50 | 792/wk | active |
| 12 | [Read Only Local Postgres](https://tashan.sh/capability/pkg-hovecapital-read-only-postgres-mcp-server.html) | 44 | 163/wk | active |
| 13 | [Mssql · vicagbasi](https://tashan.sh/capability/pkg-mssql-mcp-server.html) | 43 | 4k/wk | active |
| 14 | [Infino AI](https://tashan.sh/capability/pkg-infino-ai-mcp-server.html) | 39 | 180/wk | active |
| 15 | [Postgres](https://tashan.sh/capability/pkg-henkey-postgres-mcp-server.html) | 79 | 4k/wk | active |
| 16 | [Run402](https://tashan.sh/capability/pkg-run402-mcp.html) | 74 | 8k/wk | active |
| 17 | [SQLite](https://tashan.sh/capability/pkg-mcp-sqlite.html) | 54 | 758/wk | stable |
| 18 | [Read Only Local MySQL](https://tashan.sh/capability/pkg-hovecapital-read-only-mysql-mcp-server.html) | 49 | 203/wk | active |
| 19 | [Redash · seob717](https://tashan.sh/capability/pkg-redash-mcp.html) | 46 | 305/wk | active |
| 20 | [Sqemo](https://tashan.sh/capability/pkg-sqemo-mcp.html) | 44 | 316/wk | active |
| 21 | [Dm8](https://tashan.sh/capability/pkg-mcp-dm8-server.html) | 44 | 156/wk | active |
| 22 | [Mssql · connorbritain](https://tashan.sh/capability/pkg-connorbritain-mssql-mcp-server.html) | 43 | 251/wk | active |
| 23 | [PostgreSQL (hardened, read-only)](https://tashan.sh/capability/pkg-postgres-mcp-hardened.html) | 43 | 189/wk | active |
| 24 | [DB Connect](https://tashan.sh/capability/pkg-mcp-db-connect.html) | 40 | 142/wk | active |
| 25 | [Cga](https://tashan.sh/capability/pkg-cga-mcp.html) | 72 | 4k/wk | active |
| 26 | [Spacetimedb](https://tashan.sh/capability/plugin-clockworklabs-spacetimedb-spacetimedb.html) | 71 | 25k ★ | active |
| 27 | [SAP HANA CLI](https://tashan.sh/capability/pkg-hana-cli.html) | 70 | 4k/wk | active |
| 28 | [Postgresai](https://tashan.sh/capability/pkg-postgresai.html) | 70 | 2k/wk | active |
| 29 | [Multi Dbs](https://tashan.sh/capability/pkg-multi-dbs-mcp.html) | 68 | 3k/wk | active |
| 30 | [Aegis](https://tashan.sh/capability/pkg-syates-sys-aegis-mcp.html) | 68 | 2k/wk | active |
| 31 | [TinyPivot — Data Analysis Studio for AI Agents](https://tashan.sh/capability/pkg-smallwebco-tinypivot-mcp.html) | 68 | 961/wk | active |
| 32 | [Rls Check](https://tashan.sh/capability/pkg-rls-check-cli.html) | 66 | 1k/wk | active |
| 33 | [MySQL](https://tashan.sh/capability/pkg-berthojoris-mcp-mysql-server.html) | 65 | 1k/wk | active |
| 34 | [Viberaven](https://tashan.sh/capability/pkg-viberaven-mcp.html) | 65 | 831/wk | active |
| 35 | [Pgboxdb](https://tashan.sh/capability/plugin-pgrundev-pgboxdb-pgboxdb.html) | 64 | 755 ★ | active |
| 36 | [Querydig](https://tashan.sh/capability/pkg-querydig.html) | 64 | 1k/wk | active |
| 37 | [Backwrite PostgreSQL 19](https://tashan.sh/capability/pkg-backwrite-mcp.html) | 63 | 1k/wk | active |
| 38 | [Nuthatch](https://tashan.sh/capability/pkg-nuthatch-indexer.html) | 63 | 600/wk | active |
| 39 | [Rebase](https://tashan.sh/capability/pkg-rebasepro-mcp.html) | 62 | 745/wk | active |
| 40 | [Neosql](https://tashan.sh/capability/pkg-neosql-mcp.html) | 62 | 595/wk | active |

Showing the top 40 of 87. The full ranked shelf is at https://tashan.sh/task/database-access.html.

## What these numbers are not

- The tashan score measures upkeep, freshness and adoption. It is **not** a security
  verdict and **not** a measure of whether the capability works well.
- `not scored` means too little public evidence to rank, never that something is bad.
- The security audit is separate and free per capability, on each page above.
