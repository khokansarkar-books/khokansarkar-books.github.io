---
title: "Delta history shows 30 days, but time travel stops at 7"
description: "A version listed in DESCRIBE HISTORY is not always one you can query. Two settings decide it, and the shorter one wins. A common trap in exams and in real recoveries."
topic: Delta Lake
image:
  path: /assets/images/delta-time-travel-seven-days-social.png
  width: 1200
  height: 630
  alt: "Delta history shows 30 days, but time travel stops at 7"
book: databricks-data-engineer-associate
---

Someone runs a bad `UPDATE` on a table, and you find out two weeks later. `DESCRIBE HISTORY` still lists the version from before the mistake. So you can restore it, right?

With the default settings, probably not. This catches people in exam questions, and it hurts more in a real recovery.

## Two clocks, not one

A Delta table keeps two things, each for its own length of time:

| What is kept | Setting | Default |
| --- | --- | --- |
| The log, which records each version | `delta.logRetentionDuration` | 30 days |
| Data files the current version no longer uses | `delta.deletedFileRetentionDuration` | 7 days |

`DESCRIBE HISTORY` reads the log. Querying an old version needs [both the log and the data files](https://docs.databricks.com/aws/en/delta/history). In between, a version can appear in the history when its files are gone.

`VACUUM` is what deletes those files. You may never have run it yourself: predictive optimization [runs it automatically](https://docs.databricks.com/aws/en/delta/vacuum) on Unity Catalog managed tables.

## The newer rule

It used to be possible to get lucky. If nobody had run `VACUUM`, a 14-day-old version still worked.

On Databricks Runtime 18.0 and above, a query for a version older than `deletedFileRetentionDuration` is blocked, whether or not the files still exist. For Unity Catalog managed tables, the same limit applies from Databricks Runtime 12.2 LTS.

So treat 7 days as the real limit unless you have changed it.

## Set the window you need

Decide how long it takes your team to notice a bad change, then set both properties:

```sql
ALTER TABLE sales.silver.orders SET TBLPROPERTIES (
  'delta.logRetentionDuration' = 'interval 30 days',
  'delta.deletedFileRetentionDuration' = 'interval 30 days'
);
```

From Runtime 18.0, the log setting must be equal to or longer than the file setting.

Do this before you need it. A longer setting cannot bring back files that are already deleted. It also has a cost, because you store old files for longer, so use it on the tables that matter.

## When you do need to recover

Look at the old version before you restore it:

```sql
DESCRIBE HISTORY sales.silver.orders;

SELECT count(*) FROM sales.silver.orders VERSION AS OF 412;

RESTORE TABLE sales.silver.orders TO VERSION AS OF 412;
```

If the `SELECT` works, the version is still there. Remember that a restore also undoes every good change made after that version.

## How an exam might ask it

> A table uses default settings and is vacuumed daily. An engineer needs the data as it was 10 days ago. `DESCRIBE HISTORY` lists that version. What happens?

The query fails. The log entry is within its 30 days, but the data files passed their 7 days. An answer that says "it works, because history is kept for 30 days" is the trap.

Time travel is for recent mistakes. For anything you must keep longer, make a real copy.
