---
title: "Your MERGE ran for months. Then one duplicate row stopped it"
description: "A MERGE that updates a table fails when two source rows match the same target row. Here is why the usual quick fix can load the wrong value, and how to pick one row on purpose."
topic: MERGE
image:
  path: /assets/images/merge-duplicate-source-rows-social.png
  width: 1200
  height: 630
  alt: "Your MERGE ran for months. Then one duplicate row stopped it"
book: databricks-data-engineering
---

A nightly job applies order updates with `MERGE`. It has worked since spring. Tonight it fails, because the source has two rows for order 501: one says `shipped`, the other says `delivered`.

Nothing is wrong with the table, and nothing changed in your code. The order simply moved twice in one day.

## Why MERGE refuses

You asked for one update to order 501 and supplied two. `MERGE` has no rule for choosing between them, so Delta Lake [stops with an error](https://docs.databricks.com/aws/en/delta/merge) when several source rows try to change the same target row.

That is the helpful outcome. A tool that picked one silently would leave some orders at `shipped` for ever.

## Why DISTINCT does not help

The first thing many people try is `SELECT DISTINCT`. It removes rows that are the same in every column. These two are different:

| order_id | status | updated_at | event_id |
| --- | --- | --- | --- |
| 501 | shipped | 2026-12-28 10:00 | 11 |
| 501 | delivered | 2026-12-28 16:30 | 12 |

`dropDuplicates(["order_id"])` does make the error go away, and it is worse. It keeps one row for each order, but you don't say which. The job turns green and the status may be old.

## Pick the row on purpose

Decide what "latest" means, then write it down in the query:

```sql
MERGE INTO sales.silver.orders AS t
USING (
  SELECT order_id, status, updated_at
  FROM updates
  QUALIFY row_number() OVER (
    PARTITION BY order_id
    ORDER BY updated_at DESC, event_id DESC
  ) = 1
) AS s
ON t.order_id = s.order_id
WHEN MATCHED AND s.updated_at > t.updated_at THEN
  UPDATE SET status = s.status, updated_at = s.updated_at
WHEN NOT MATCHED THEN
  INSERT (order_id, status, updated_at)
  VALUES (s.order_id, s.status, s.updated_at);
```

I ran the inner query in Spark on the rows above, plus one for order 502. It returned one row for each order, with 501 as `delivered`.

Two details do the real work:

- **`event_id` breaks ties.** Two updates can share a timestamp. Without a second column, a rerun could choose the other one.
- **`s.updated_at > t.updated_at` protects the target.** A late file with yesterday's status can't overwrite today's.

## The duplicates that raise no error

There is a quieter version of this problem. Suppose order 600 is new and appears twice in the source. Nothing in the target matches, so there is nothing to conflict. Both rows are inserted, and you have a duplicate order.

The same subquery prevents this too. That is a good reason to remove duplicates in every `MERGE`, and not only in those that have failed.

## Find out before the job does

Run this on the source of your most important merge:

```sql
SELECT order_id, count(*) AS copies
FROM updates
GROUP BY order_id
HAVING count(*) > 1;
```

If it returns rows, look at a few before you fix them. Two real changes to one order are normal. Two copies of the same event mean that something upstream is sending data twice, and that is worth a separate conversation.
