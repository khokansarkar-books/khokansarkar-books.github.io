---
title: '"Could not set lock on file": sharing one DuckDB file'
description: "A dashboard is open and the nightly load fails, or the other way round. Here is what DuckDB allows between processes, and three ways out of the lock error."
topic: Concurrency
image:
  path: /assets/images/duckdb-file-lock-second-process-social.png
  width: 1200
  height: 630
  alt: '"Could not set lock on file": sharing one DuckDB file'
book: duckdb-motherduck-analytics
---

The load script has worked for weeks. Tonight it stops on its first line:

```text
IO Error: Could not set lock on file "shop.duckdb":
Conflicting lock is held in python3 (PID 25530).
```

Nothing is broken. Somebody left a notebook open.

## What DuckDB allows

DuckDB runs inside your program. There is no server in the middle to share the file between programs, so DuckDB protects it with a lock.

Here is what happens when a second process opens the same file, tested on DuckDB 2.0.1 on Linux:

| First process | Second process | Result |
| --- | --- | --- |
| Read and write | Read and write | Lock error |
| Read and write | Read only | Lock error |
| Read only | Read only | Works |
| Read only | Read and write | Lock error |

The second row surprises people. One open writer blocks the readers too. So does the last row: a dashboard that only reads can stop your nightly load.

The rule is [one process that writes, or many that only read](https://duckdb.org/docs/2.0/connect/concurrency.html). It applies to processes. Several threads inside one program can write at the same time.

## Way out 1: hold the file for less time

Many lock errors come from a connection that stays open for no reason. Open it, do the work, close it:

```python
import duckdb

with duckdb.connect("shop.duckdb", read_only=True) as con:
    rows = con.sql("SELECT * FROM orders").fetchall()
```

Always add `read_only=True` when you only read, so that readers do not block each other. Notebooks are the usual cause, because the connection lives until the kernel stops.

## Way out 2: write to a new file, then swap

This lets readers and the load run together. The load never touches the file that is in use:

```python
import os
import duckdb

with duckdb.connect("shop_new.duckdb") as con:
    con.execute("CREATE OR REPLACE TABLE orders AS "
                "SELECT * FROM read_parquet('orders/*.parquet')")

os.replace("shop_new.duckdb", "shop.duckdb")
```

In a test on Linux, a reader that was already connected kept seeing the old data, with no error. It saw the new data after it connected again. Dashboards must therefore reconnect to refresh.

Three conditions apply. Both files must be on the same disk, so that the swap is a single step. The load has to rebuild the whole file. And on Windows, replacing a file that is open normally fails, so test it there first.

## Way out 3: put something in the middle

If several programs must write to the same tables, a single file is the wrong tool, however short the connections are. The usual choices are:

- **Quack**, DuckDB's own remote protocol, which lets other processes connect to one DuckDB
- **DuckLake** with PostgreSQL as its catalog, where each program runs its own DuckDB and the catalog coordinates the changes
- **MotherDuck**, where the database is hosted and people connect to it

## Which one to use

| Situation | Use |
| --- | --- |
| One nightly load, a few people reading | Short connections, or the file swap |
| Readers all day, a full rebuild each night | The file swap |
| Several writers | Quack, DuckLake or MotherDuck |

## Check your own setup

1. The error message gives a process ID. Look it up before you restart anything.
2. Search for `duckdb.connect(` without `read_only=True` in code that never writes.
3. Avoid keeping the file on a network drive that several machines use. The DuckDB documentation warns that locks need extra care there.
