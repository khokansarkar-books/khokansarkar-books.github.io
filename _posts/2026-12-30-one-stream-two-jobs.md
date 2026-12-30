---
title: "Two jobs read one Snowflake stream. One gets nothing"
description: "The first job works. The second job runs without an error and finds no changes. Here is what moves a stream forward, why a WHERE clause does not protect you, and how to get the lost changes back."
topic: Streams and tasks
image:
  path: /assets/images/one-stream-two-jobs-social.png
  width: 1200
  height: 630
  alt: "Two jobs read one Snowflake stream. One gets nothing"
book: snowflake-data-engineers
---

You have a stream on the `orders` table. At 02:00 a job reads it to update the finance table. It works well, so a colleague points a second job at the same stream to update loyalty points.

The finance numbers are right. The loyalty table does not move. Both jobs report success.

## A stream is a bookmark, not a queue for everyone

A stream does not hold a copy of the changes for each reader. It holds one position in the history of the table, called the offset. Reading the stream shows you everything after that position.

The [offset moves when the stream is used in a DML transaction](https://docs.snowflake.com/en/user-guide/streams-intro) that commits, such as an `INSERT` or a `MERGE`. A plain `SELECT` does not move it.

| Time | What runs | Rows seen |
| --- | --- | --- |
| 01:55 | You run `SELECT` to look at the stream | 500 |
| 02:00 | Finance job runs a `MERGE` from the stream | 500 |
| 02:10 | Loyalty job runs an `INSERT` from the stream | 0 |

This is why the problem is hard to find. When you test with `SELECT`, the changes are always there.

![The finance job moves the only bookmark, so the loyalty job finds no changes](/assets/images/one-stream-two-jobs-diagram.png)

## The filter that throws changes away

The same rule causes a second surprise, even with one job:

```sql
INSERT INTO orders_eu
SELECT order_id, amount
FROM orders_stream
WHERE region = 'EU';
```

It looks as if the other regions stay in the stream for later. They do not. The statement consumes the **whole** stream, including the rows that the `WHERE` clause left out.

## The fix: one stream for each job

```sql
CREATE STREAM orders_stream_finance ON TABLE orders;
CREATE STREAM orders_stream_loyalty ON TABLE orders;
```

Each stream has its own bookmark, so the jobs no longer affect each other. Name the stream after the job that owns it. Then nobody borrows it by accident.

## When both writes belong together

Sometimes two tables must always change together. In that case, use one stream inside one transaction:

```sql
BEGIN;

INSERT INTO finance_orders (order_id, amount)
SELECT order_id, amount FROM orders_stream
WHERE METADATA$ACTION = 'INSERT';

INSERT INTO loyalty_points (order_id, points)
SELECT order_id, FLOOR(amount) FROM orders_stream
WHERE METADATA$ACTION = 'INSERT';

COMMIT;
```

Inside the transaction, every statement sees the same changes. The offset moves once, at `COMMIT`. If you roll back, it does not move.

To keep it short, this example treats every inserted row as a new order. An update also reaches the stream as a delete and an insert, so check `METADATA$ISUPDATE` if your orders can change.

## Getting the lost changes back

A new stream starts from now, so it will not show the 500 changes that the loyalty job missed. You can [create it at a point in the past](https://docs.snowflake.com/en/sql-reference/sql/create-stream) instead:

```sql
CREATE STREAM orders_stream_loyalty ON TABLE orders
  AT (TIMESTAMP => '2026-12-29 02:00:00 +0530'::TIMESTAMP_TZ);
```

Choose the time of the last change that the loyalty table really received. This works only while the table still has change data for that moment. If it does not, the command fails, and you need to rebuild the loyalty table from `orders`.

## Check your own streams

1. For each stream, list the jobs that use it. More than one means trouble, unless they share a transaction.
2. Look for `WHERE` clauses on a stream, and ask where the other rows go.
3. Run `SHOW STREAMS` and look at `stale_after`. A new stream that no job reads yet will go stale too.
4. Test with the real `INSERT` or `MERGE`, run twice. The second run should find nothing.
