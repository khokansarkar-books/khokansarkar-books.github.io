---
title: "You fixed the logic. Last month still has the old numbers"
description: "Change the query of a streaming table and only new rows follow the new rule. The table now holds two versions of the truth. Here is why, and how to decide between a full refresh and a materialized view."
topic: Streaming tables
image:
  path: /assets/images/changed-the-rule-old-rows-stayed-social.png
  width: 1200
  height: 630
  alt: "You fixed the logic. Last month still has the old numbers"
book: databricks-lakeflow
---

Finance finds a mistake: delivery fees were counted as revenue. You correct one line in the pipeline, the update runs without errors, and today's numbers are right.

At the end of the month, somebody compares this month with last month. Revenue seems to have dropped by 6%. It hasn't. Last month still includes the delivery fees.

## Each row is read once

The table is a streaming table. It reads each row from its source one time, applies the query, stores the result and moves on. That is why it is fast and cheap: yesterday's rows aren't read again.

It also means that yesterday's rows don't know about your correction. After a change, [only the rows that come later](https://docs.databricks.com/aws/en/ldp/streaming-tables) follow the new logic. Nothing warns you, because this is how it is designed to work.

You now have one column with two meanings, and the border between them is the moment you deployed.

## The same thing happens with joins

Here is a version that surprises more people. A streaming table joins orders to a product table to add the category. In June, a product moves from "Audio" to "Accessories".

Orders that have already been processed keep "Audio". Nobody changed any code this time. The dimension changed, and the stored rows didn't notice.

Sometimes that is exactly right, because an order from May was an Audio order. But it should be a decision and not an accident.

## Three ways to repair it

**1. A full refresh.** The pipeline clears the table and reads all of the source again with the new logic. The result is clean and consistent.

Check one thing before you press the button: **does the source still have everything?** If the raw files were deleted after 90 days, or the message queue keeps only seven, a full refresh gives you a perfect table with a few days of data in it. The old rows are gone.

This is the best argument for a bronze table that keeps raw data unchanged. While you have it, every later table can be rebuilt.

For a table that must never be cleared by accident, set this property:

```sql
CREATE OR REFRESH STREAMING TABLE bronze.orders
TBLPROPERTIES ('pipelines.reset.allowed' = 'false')
AS SELECT * FROM STREAM read_files('/Volumes/sales/raw/orders/');
```

**2. Correct the old rows.** If a full refresh takes too long, you can sometimes repair the affected period with a normal `UPDATE`. Write down what you did. The next full refresh will do it again from the source, and the two should agree.

**3. Leave them.** If the rule really did change on a date, such as a new tax rate, the old rows are correct. Put the rule's start date in the query, so that a later full refresh gives the same result.

## Or don't store it in a stream

Ask which of these you want:

| | Streaming table | Materialized view |
| --- | --- | --- |
| Reads a source row | Once | As often as the result requires |
| After you change the query | New rows only | Everything is brought up to date |
| After a dimension changes | Old rows stay | Everything is brought up to date |
| Good for | Raw events, large volumes | Business rules, joins, totals |

A simple pattern follows from this. Use streaming tables to bring data in and clean it, where rules rarely change. Use materialized views for the layer with the business logic, where they change all the time.

Delivery fees are business logic. If that sum had been in a materialized view, last month would have been corrected as well.

## Before your next change

When you change a query in a pipeline, ask two questions in the review:

1. Is this a streaming table?
2. If so, what should happen to the rows that are already there?

"Nothing" is an acceptable answer to the second one, as long as somebody has said it.
