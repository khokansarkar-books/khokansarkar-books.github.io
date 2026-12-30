---
title: "The interview question NOT IN gets wrong"
description: "Find the customers with no orders. The obvious SQL returns nothing at all, and raises no error. Here is the reason, the fix, and a short answer to give in an interview."
topic: SQL and Spark
image:
  path: /assets/images/not-in-null-interview-question-social.png
  width: 1200
  height: 630
  alt: "The interview question NOT IN gets wrong"
book: databricks-data-engineer-interview
---

"Write a query to find the customers who have never placed an order."

It sounds like a warm-up. Many candidates write `NOT IN`, and the interviewer then asks: "What if the orders table has a missing customer ID?" That follow-up is the real question.

## Try it

This runs as it is in Databricks SQL or Spark SQL:

```sql
CREATE OR REPLACE TEMP VIEW customers AS
SELECT * FROM VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen')
  AS t(customer_id, name);

CREATE OR REPLACE TEMP VIEW orders AS
SELECT * FROM VALUES (101, 1), (102, 1), (103, NULL)
  AS t(order_id, customer_id);

SELECT name
FROM customers
WHERE customer_id NOT IN (SELECT customer_id FROM orders);
```

Ben and Chen have no orders, so you expect two names. You get no rows, and no error.

## Why it returns nothing

SQL has three answers to a comparison: true, false and unknown. Comparing anything with `NULL` gives unknown.

For Ben, the query asks: is 2 different from 1, and different from 1, and different from `NULL`? The last part is unknown, so the whole answer is unknown. `WHERE` keeps only rows that are true, so Ben is dropped. The same happens to every other customer.

One missing value is enough. The Spark documentation [states the rule directly](https://spark.apache.org/docs/latest/sql-ref-null-semantics.html): with a `NULL` in the list, `NOT IN` is always unknown.

## The fix

Use `NOT EXISTS`. It asks whether a matching row exists, and the answer to that is only ever true or false:

```sql
SELECT c.name
FROM customers c
WHERE NOT EXISTS (
  SELECT 1
  FROM orders o
  WHERE o.customer_id = c.customer_id
);
```

This returns Ben and Chen. In Spark you can write the same thing as an anti join:

```sql
SELECT c.name
FROM customers c
LEFT ANTI JOIN orders o ON o.customer_id = c.customer_id;
```

You could also filter the missing values out inside the `NOT IN`. That works, but only until somebody copies the query without the filter.

## A 30-second answer

> "I'd use `NOT EXISTS` or an anti join, not `NOT IN`. If the subquery returns even one `NULL`, `NOT IN` can never be true, so the query returns no rows and doesn't fail. `NOT EXISTS` isn't affected by nulls, and Spark can run it as a plain anti join."

## Follow-ups to expect

- **Is `IN` affected too?** Less visibly. A match is still found. A value with no match gives unknown rather than false, and `WHERE` drops both.
- **Is there a performance difference?** Often. Spark needs no special null handling for `NOT EXISTS`, so it is normally the faster form.
- **How would you catch this in a pipeline?** Test for missing keys in `orders`. An order with no customer is a data quality problem, whatever the query does.

## Check your own code

Search your repository for `NOT IN (SELECT`. For each one, ask whether that column can ever be missing. If you are not certain, change it.
