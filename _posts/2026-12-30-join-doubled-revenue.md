---
title: "Your join did not fail. It inflated your revenue"
description: "One repeated key in a lookup table can count the same sale twice, with no error and no warning. Here is how to find it, why DISTINCT makes it worse, and the check that stops it."
topic: Joins
image:
  path: /assets/images/join-doubled-revenue-social.png
  width: 1200
  height: 630
  alt: "Your join did not fail. It inflated your revenue"
book: databricks-data-engineer-associate
---

A report shows revenue of 780. The finance system says 530. Every task in the job is green, and the query is four lines long.

The first place to look is the join.

## What goes wrong

Here are four orders, worth 530 in total:

| order_id | customer_id | amount |
| --- | --- | --- |
| 1 | C1 | 100 |
| 2 | C2 | 250 |
| 3 | C3 | 80 |
| 4 | C1 | 100 |

The report needs the city, so it joins to `customers`:

```sql
SELECT count(*) AS orders, sum(o.amount) AS revenue
FROM orders o
JOIN customers c ON o.customer_id = c.customer_id;
```

This returns **5 orders and 780**. Customer C2 moved from Delhi to Mumbai, and the table kept both rows. Order 2 matches each of them, so its 250 is added twice.

![Order 2 matches two rows for customer C2, so 250 is counted twice and revenue becomes 780](/assets/images/join-doubled-revenue-diagram.png)

Nothing is broken from Spark's point of view. A join returns one row for each matching pair, and there were two pairs.

## The fix that makes it worse

The tempting repair is `DISTINCT`:

```sql
SELECT sum(DISTINCT o.amount) AS revenue
FROM orders o
JOIN customers c ON o.customer_id = c.customer_id;
```

Now the answer is **430**, which is also wrong. Orders 1 and 4 are different sales that happen to have the same amount, and `DISTINCT` keeps only one of them.

`SELECT DISTINCT *` does not help either. The two copies of order 2 have different cities, so they are not duplicates.

## Find the repeated key

Ask the lookup table directly:

```sql
SELECT customer_id, count(*) AS copies
FROM customers
GROUP BY customer_id
HAVING count(*) > 1;
```

If this returns any row, a join on that key can multiply your data.

## Fix it before the join

Decide which row you want, then join. Here it is the newest address:

```sql
WITH latest AS (
  SELECT *
  FROM customers
  QUALIFY row_number() OVER (
    PARTITION BY customer_id ORDER BY updated_at DESC
  ) = 1
)
SELECT count(*) AS orders, sum(o.amount) AS revenue
FROM orders o
JOIN latest c ON o.customer_id = c.customer_id;
```

The result is 4 orders and 530.

"Newest" is a business decision, not a technical one. If a sale should stay with the city where the customer lived at the time, you need the dates in the join condition.

And if you only want orders whose customer exists, you don't need the customer's columns at all. A [`LEFT SEMI JOIN`](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-qry-select-join) never repeats a row from the left table.

## Stop it from coming back

Add one check to the job, before the join runs. [`assert_true`](https://docs.databricks.com/aws/en/sql/language-manual/functions/assert_true) raises an error if the condition is false:

```sql
SELECT assert_true(
  count(*) = count(DISTINCT customer_id),
  'customers has repeated keys'
)
FROM customers;
```

With the data above, this fails with your message, and the wrong number never reaches the report. It also fails if a key is `NULL`, because `count(DISTINCT ...)` [ignores nulls](https://spark.apache.org/docs/latest/sql-ref-null-semantics.html). For a key column, that is what you want.

## How an exam might ask it

> A silver table has 10,000 orders. After a left join to a product table, the result has 10,240 rows. What is the most likely cause?

Some product keys appear more than once. A left join keeps every order, but it doesn't promise to return each one only once. An answer about missing products is the trap, because missing products would give `NULL` values and not extra rows.

Before you trust any join, compare the row count before and after. It takes a minute, and it is the cheapest test in data engineering.
