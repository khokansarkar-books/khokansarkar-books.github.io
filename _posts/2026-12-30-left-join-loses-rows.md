---
title: "Your LEFT JOIN is an inner join, and the plan says so"
description: "You ask for every customer with their December orders, and two customers vanish. The usual repair still loses one of them. Here is why, and a short answer to give in an interview."
topic: SQL and Spark
image:
  path: /assets/images/left-join-loses-rows-social.png
  width: 1200
  height: 630
  alt: "Your LEFT JOIN is an inner join, and the plan says so"
book: databricks-data-engineer-interview
---

"Show me every customer, with the number of orders they placed in December. Include the customers with none."

Most candidates reach for a `LEFT JOIN`, which is right. Then they add the December filter in the wrong place, and the customers with none disappear.

## Try it

This runs as it is in Databricks SQL or Spark SQL:

```sql
CREATE OR REPLACE TEMP VIEW customers AS
SELECT * FROM VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen'), (4, 'Dina')
  AS t(customer_id, name);

CREATE OR REPLACE TEMP VIEW orders AS
SELECT * FROM VALUES
  (101, 1, DATE'2026-12-03'), (102, 1, DATE'2026-12-19'),
  (103, 2, DATE'2026-10-08'), (104, 3, DATE'2026-12-11')
  AS t(order_id, customer_id, order_date);

SELECT c.name, count(o.order_id) AS orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.order_date >= DATE'2026-12-01'
GROUP BY c.name;
```

You asked for four customers. You get Asha with 2 and Chen with 1.

## What happened to Ben and Dina

`WHERE` runs after the join. By then, Dina has no order, so her `order_date` is `NULL`. A comparison with `NULL` is never true, and `WHERE` removes her. Ben's only order is from October, so he goes too.

Spark knows this. Run `EXPLAIN` on the join and look at its type:

```text
BroadcastHashJoin [customer_id], [customer_id], Inner, BuildRight
```

You wrote `LEFT JOIN`. Spark saw that the filter throws away every unmatched row, and planned an inner join.

## The repair that is still wrong

A common fix is to let the empty rows back in:

```sql
WHERE o.order_date >= DATE'2026-12-01' OR o.order_date IS NULL
```

| Customer | Expected | With `OR ... IS NULL` |
| --- | --- | --- |
| Asha | 2 | 2 |
| Ben | 0 | missing |
| Chen | 1 | 1 |
| Dina | 0 | 0 |

Dina is back, and that makes the query look correct. Ben is still missing. He did match an order, so his date is not `NULL`, it is simply in October. Customers who bought before but not this month are often the ones the report is about.

## The fix

Make the date part of the match, not a filter on the result:

```sql
SELECT c.name, count(o.order_id) AS orders
FROM customers c
LEFT JOIN orders o
  ON o.customer_id = c.customer_id
 AND o.order_date >= DATE'2026-12-01'
GROUP BY c.name;
```

Now all four customers come back, with 2, 0, 1 and 0.

One more detail: count `o.order_id`, not `*`. An unmatched customer still has one row, so `count(*)` would report one order for Ben and Dina.

## A 30-second answer

> "The filter belongs in the `ON` clause. In `WHERE`, it runs after the join and removes every customer without a December order, so the left join behaves like an inner join. Adding `OR IS NULL` only brings back customers with no orders at all. I'd also count the order ID, because `count(*)` gives 1 for a customer with no match."

## Follow-ups to expect

- **What about a filter on the left table?** That one can stay in `WHERE`. In `ON`, a condition such as `c.country = 'IN'` would keep every customer and only stop the others from matching.
- **Does it matter for an inner join?** Not for the result. The two places are equivalent there.
- **How would you test it?** Compare `count(DISTINCT customer_id)` in the result with the number of customers. They should be equal.

## Check your own code

Search for `LEFT JOIN`, then read the `WHERE` below it. If it names a column from the right-hand table, ask whether losing the unmatched rows was the plan. Sometimes it was. Then write `JOIN`, so the next reader knows.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HV2236TZ) helps other readers find it.*
