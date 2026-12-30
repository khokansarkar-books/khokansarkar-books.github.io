---
title: "ReplacingMergeTree kept both rows. It may keep them forever"
description: "ReplacingMergeTree removes old versions of a row, but not when you insert, and never across partitions. Here is how to see both effects and get one correct row per key."
topic: Table engines
image:
  path: /assets/images/clickhouse-replacingmergetree-duplicates-social.png
  width: 1200
  height: 630
  alt: "ReplacingMergeTree kept both rows. It may keep them forever"
book: clickhouse-real-time-analytics
---

You choose `ReplacingMergeTree` so that each driver has one current row. A driver is suspended, you insert the new row, and the dashboard still counts that driver as active.

There are two different causes. One goes away by itself. The other does not.

## See it happen

```sql
CREATE TABLE drivers
(
    driver_id  UInt32,
    status     String,
    updated_at DateTime
)
ENGINE = ReplacingMergeTree(updated_at)
PARTITION BY toYYYYMM(updated_at)
ORDER BY driver_id;

INSERT INTO drivers VALUES
    (1, 'active', '2026-11-20 09:00:00'),
    (2, 'active', '2026-11-21 09:00:00');
INSERT INTO drivers VALUES (1, 'suspended', '2026-12-05 10:00:00');
INSERT INTO drivers VALUES (2, 'on leave',  '2026-11-25 10:00:00');
```

Nobody is active now. Yet until a merge happens, this returns **2**:

```sql
SELECT count() FROM drivers WHERE status = 'active';
```

## Cause 1: the merge has not happened yet

An insert only adds rows. Old versions are dropped later, when ClickHouse merges data in the background, and [you cannot know when that will be](https://clickhouse.com/docs/engines/table-engines/mergetree-family/replacingmergetree).

Force a merge in this small test, and look again:

```sql
OPTIMIZE TABLE drivers FINAL;
SELECT * FROM drivers ORDER BY driver_id, updated_at;
```

| driver_id | status | updated_at |
| --- | --- | --- |
| 1 | active | 2026-11-20 09:00:00 |
| 1 | suspended | 2026-12-05 10:00:00 |
| 2 | on leave | 2026-11-25 10:00:00 |

Driver 2 is fixed. Driver 1 still has two rows, even after a forced merge.

## Cause 2: the versions are in different partitions

The table is partitioned by the month of `updated_at`. Driver 1 has one version in November and one in December. ClickHouse never merges parts from different partitions, so those two rows never meet.

![Driver 2 has both versions in the November partition, so a merge keeps one. Driver 1 has versions in November and December, so both stay](/assets/images/clickhouse-replacingmergetree-duplicates-diagram.png)

Waiting will not help. The table design is the problem: the partition depends on a column that changes with every update.

## Fix the query

Add `FINAL`. It applies the replacing logic while the query runs, across partitions too:

```sql
SELECT count() FROM drivers FINAL WHERE status = 'active';
```

This returns **0**, which is correct. It does more work than a plain read, so measure it on your own table.

You can also ask for the latest version yourself:

```sql
SELECT driver_id, argMax(status, updated_at) AS status
FROM drivers
GROUP BY driver_id;
```

## Fix the table

Partition by something that never changes for a given key, such as the date the driver joined. If the table is small, leave out `PARTITION BY`. All versions of a row then share a partition, and merges can remove the old ones.

## One setting to treat with care

`do_not_merge_across_partitions_select_final = 1` makes `FINAL` faster by [handling each partition on its own](https://clickhouse.com/docs/concepts/features/operations/update/replacing-merge-tree). On the table above it brings the wrong answer back: driver 1 returns two rows again. Use it only when a key can never appear in two partitions.

## Check your own tables

1. Find every `ReplacingMergeTree` table and compare `PARTITION BY` with `ORDER BY`. Can the partition value change for the same key?
2. Count the keys that still have more than one version:

```sql
SELECT count() AS keys_with_old_versions
FROM (SELECT driver_id FROM drivers GROUP BY driver_id HAVING count() > 1);
```

3. Search your dashboards for reads of these tables without `FINAL` or `argMax`.
