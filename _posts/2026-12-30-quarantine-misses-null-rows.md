---
title: "Three good rows, two bad rows, and one that vanished"
description: "You split a table into valid rows and quarantined rows, and the two no longer add up. A missing value fits neither side. Here is the cause and a filter that catches every row."
topic: Data quality
image:
  path: /assets/images/quarantine-misses-null-rows-social.png
  width: 1200
  height: 630
  alt: "Three good rows, two bad rows, and one that vanished"
book: databricks-data-engineering
---

A quarantine table is a good habit. Rows that pass the rule go to the clean table, and rows that fail go somewhere you can look at them. No row is ever lost.

Except that some are. It depends on one word: `NOT`.

## Six payments

```sql
CREATE OR REPLACE TEMP VIEW payments AS
SELECT * FROM VALUES
  (1, 120.00, 'EUR'), (2, -5.00, 'EUR'), (3, NULL, 'EUR'),
  (4,  80.00, 'EUR'), (5, 60.00, NULL),  (6, 45.00, 'XXX')
  AS t(payment_id, amount, currency);
```

The rule is simple: the amount must be positive and the currency must be one you accept. So you write the rule once for the clean table, and put `NOT` in front of it for the quarantine:

```sql
SELECT * FROM payments
WHERE amount > 0 AND currency IN ('EUR', 'USD');

SELECT * FROM payments
WHERE NOT (amount > 0 AND currency IN ('EUR', 'USD'));
```

I ran both in Spark. The first returned payments 1 and 4. The second returned payments 2 and 6.

Payments 3 and 5 are in neither.

![Six rows go in. Two pass the rule, two are quarantined, and two with missing values go to neither table](/assets/images/quarantine-misses-null-rows-diagram.png)

## Where they went

In SQL, a comparison with a missing value isn't true or false. [It is unknown](https://spark.apache.org/docs/latest/sql-ref-null-semantics.html). The opposite of unknown is still unknown, and `WHERE` keeps only rows that are true.

So for payment 3, both queries give the same answer: "I don't know". Both leave it out.

These are the rows you most wanted to catch. A missing amount is a bigger problem than a negative one, and it is the one that disappears.

## Turn "unknown" into "failed"

Wrap the rule in `coalesce`, so that anything that isn't clearly true counts as a failure. While you are there, record the reason:

```sql
SELECT *,
  concat_ws('; ',
    CASE WHEN amount IS NULL THEN 'amount is missing'
         WHEN amount <= 0 THEN 'amount is not positive' END,
    CASE WHEN currency IS NULL THEN 'currency is missing'
         WHEN currency NOT IN ('EUR', 'USD') THEN 'currency is not accepted' END
  ) AS reason
FROM payments
WHERE NOT coalesce(amount > 0 AND currency IN ('EUR', 'USD'), false);
```

| payment_id | amount | currency | reason |
| --- | --- | --- | --- |
| 2 | -5.00 | EUR | amount is not positive |
| 3 | NULL | EUR | amount is missing |
| 5 | 60.00 | NULL | currency is missing |
| 6 | 45.00 | XXX | currency is not accepted |

Two good rows and four quarantined rows make six. `concat_ws` skips empty parts, so a row with two problems shows both reasons.

The reason column costs little and saves a lot. "Four bad rows" starts an investigation. "Two missing values from the same supplier" nearly finishes one.

## The one test to keep

Add this check after the split, and fail the job if it isn't zero:

```sql
SELECT (SELECT count(*) FROM payments)
     - (SELECT count(*) FROM payments_clean)
     - (SELECT count(*) FROM payments_quarantine) AS lost_rows;
```

It knows nothing about nulls, currencies or amounts. It only insists that every row ends up somewhere, so it will also catch the next mistake, whatever that turns out to be.
