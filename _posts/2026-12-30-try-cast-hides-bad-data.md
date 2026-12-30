---
title: "try_cast fixed the error and hid the problem"
description: "One bad price stops your load, so you change cast to try_cast and it runs. The total is now wrong and nobody knows. Here is how to keep the load running and still see the bad rows."
topic: Data quality
image:
  path: /assets/images/try-cast-hides-bad-data-social.png
  width: 1200
  height: 630
  alt: "try_cast fixed the error and hid the problem"
book: databricks-data-engineer-associate
---

A load fails at two in the morning with `CAST_INVALID_INPUT`. One supplier wrote `1,250.00` in the price column. You change `cast` to `try_cast`, the load passes, and everyone is happy.

The biggest sale of the day has just disappeared from the total.

## What goes wrong

Five rows arrive, with the price as text:

| id | price |
| --- | --- |
| 1 | `19.90` |
| 2 | `1,250.00` |
| 3 | `n/a` |
| 4 | `NULL` |
| 5 | `12.50` |

`cast(price AS DECIMAL(10,2))` stops at row 2, because of the comma. [`try_cast`](https://docs.databricks.com/aws/en/sql/language-manual/functions/try_cast) returns `NULL` in place of the error, so the query finishes:

```sql
SELECT sum(try_cast(price AS DECIMAL(10,2))) AS total
FROM raw_sales;
```

The answer is **32.40**. A sale of 1,250.00 is missing, and `sum` ignores nulls without a word.

Three rows now have an empty price, for three different reasons. Row 4 never had one. Row 3 has a word where a number should be. Row 2 has a perfectly good price in another format. After `try_cast`, they all look the same.

## The same code can behave differently

You may have seen `cast` return `NULL` without any error. That depends on ANSI mode. It is on by default from [Databricks Runtime 17.0](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-ansi-compliance) and on [serverless compute](https://docs.databricks.com/aws/en/compute/serverless/migration). On older classic compute it is off unless you changed it, and a failed cast gives `NULL`.

So a job can run for years, move to new compute and start to fail. The new compute didn't break it. The bad values were always there, and now you can see them.

Turning ANSI mode off brings back the silence. It is better to find the rows.

## Count what you lost

A value is bad when there was text, and the cast gave nothing:

```sql
SELECT
  count(*) AS all_rows,
  count_if(price IS NULL) AS missing,
  count_if(price IS NOT NULL
    AND try_cast(price AS DECIMAL(10,2)) IS NULL) AS unreadable
FROM raw_sales;
```

This returns 5 rows, 1 missing and 2 unreadable. The last number is the one to watch.

## Keep the bad rows

Send good rows on, and store the others with their original text:

```sql
CREATE OR REPLACE TABLE sales_rejected AS
SELECT *, 'price is not a number' AS reason
FROM raw_sales
WHERE price IS NOT NULL
  AND try_cast(price AS DECIMAL(10,2)) IS NULL;
```

When you open this table, you see at once that row 2 only needs its comma removed:

```sql
try_cast(replace(price, ',', '') AS DECIMAL(10,2))
```

With that change, row 2 becomes 1250.00 and only `n/a` stays unreadable. Be careful with this one, though. In many countries the comma is the decimal sign, and `12,50` would become 1250. Check with the supplier before you clean a format you did not expect.

## Which one to use

| Situation | Use |
| --- | --- |
| A bad value must stop the load, such as an account number | `cast` |
| Some bad values are normal, and you store and count them | `try_cast` with a reject table |
| You want the error to go away | Neither. Look at the rows first |

## How an exam might ask it

> A pipeline must load all valid rows, and the team must be able to investigate the invalid ones. Which approach fits?

Look for the option that keeps the invalid rows somewhere. An answer that only uses `try_cast` meets the first half of the sentence and fails the second.

`try_cast` is a good tool. Just never use it without a count beside it.
