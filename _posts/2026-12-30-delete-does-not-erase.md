---
title: "You deleted the customer. The data is still there"
description: "A DELETE on a Delta table hides the rows long before it removes them. If you promised erasure within 30 days, the clock starts later than you think. Here is the timeline and how to plan it."
topic: Privacy
image:
  path: /assets/images/delete-does-not-erase-social.png
  width: 1200
  height: 630
  alt: "You deleted the customer. The data is still there"
book: databricks-data-engineer-professional
---

A customer asks you to erase their data. You run a `DELETE`, a `SELECT` finds nothing, and you close the ticket.

The name and email address are still in your cloud storage. For a while, anyone with access to the table can also read them with one line of SQL:

```sql
SELECT * FROM crm.silver.customers VERSION AS OF 88
WHERE customer_id = 4711;
```

## What DELETE really does

A Delta table never changes a data file. It has two ways to delete a row, and both leave the old file behind:

- **It writes a new file** without the row, and stops using the old one.
- **It adds a small marker**, called a [deletion vector](https://docs.databricks.com/aws/en/delta/deletion-vectors), that says "ignore this row". The row stays in a file that the table still uses.

The second way is fast, and it is also the one that catches people. `VACUUM` removes only files that the table no longer uses. It leaves this file alone, however long you wait.

## Three steps, in this order

```sql
-- 1. Remove the row from the current version
DELETE FROM crm.silver.customers WHERE customer_id = 4711;

-- 2. Rewrite files that still hold deleted rows
REORG TABLE crm.silver.customers APPLY (PURGE);

-- 3. After the retention period, remove the old files
VACUUM crm.silver.customers;
```

`OPTIMIZE` may also rewrite such a file, but only if it chooses that file for compaction. Databricks gives no guarantee, so use `REORG` when you must be sure.

## The clock starts at the purge

By default, `VACUUM` keeps old files for 7 days. The question is: 7 days from when?

The answer is from the moment [the purge finished](https://docs.databricks.com/aws/en/delta/deletion-vectors), not from the `DELETE`. The purge is what makes the file unused.

![The row is deleted on day 0, purged on day 5, and can be removed by VACUUM from day 12, not day 7](/assets/images/delete-does-not-erase-diagram.png)

Suppose you delete on day 0, and your weekly maintenance runs the purge on day 5. A `VACUUM` on day 7 leaves this customer’s file in place. Day 12 is the earliest day that works.

So plan backwards. This is the longest time from request to erasure:

| Step | Example |
| --- | --- |
| Wait for the next deletion run | 7 days |
| Wait for the purge | 0 days, if it runs in the same job |
| Retention period | 7 days |
| Wait for the next `VACUUM` | 7 days |
| **Total** | **21 days** |

With a 30-day promise, that leaves nine days for failures and holidays. If the purge also waits a week, you have two.

Now look at the table's retention setting. A team that raised it to 30 days for safer recovery can't keep a 30-day promise at all. Long time travel and quick erasure pull in opposite directions, so decide this for each table that holds personal data.

## The other copies

The row in silver came from somewhere, and it went somewhere. Databricks recommends that you [start with the bronze layer](https://docs.databricks.com/aws/en/security/privacy/gdpr-delta). If you don't, a full refresh can bring the customer back.

- **Source files** in a landing folder, and messages in Kafka, are outside Delta. Delete them there.
- **Materialized views** follow the deletion after a refresh, but their old files need the same clean-up.
- **Streaming tables** don't pass on deletions from their source. Delete the rows in each one, and set `skipChangeCommits` on the streams that read them. Otherwise, those streams can fail.
- **Copies you forgot**: deep clones, exports, test tables and files that people downloaded.

## Prove it

Before you tell anyone that the data is gone, check three things and save the results:

1. `DESCRIBE HISTORY` shows the `DELETE`, then the purge, then a completed `VACUUM` that ran after the retention period.
2. A query for a version from before the deletion fails.
3. Lineage in Unity Catalog lists no table that you haven't cleaned.

Whether these steps meet a particular law is a question for your privacy team. What you can give them is an exact date, and proof.
