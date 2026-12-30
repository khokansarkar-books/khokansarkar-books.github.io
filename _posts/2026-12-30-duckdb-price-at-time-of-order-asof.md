---
title: "The price changed three times. Your join used all three"
description: "Joining orders to a price history with an inequality counts the same order several times. DuckDB's ASOF JOIN picks the one price that was valid on the day."
topic: Joins
image:
  path: /assets/images/duckdb-price-at-time-of-order-asof-social.png
  width: 1200
  height: 630
  alt: "The price changed three times. Your join used all three"
book: duckdb-motherduck-analytics
---

Prices change, so you keep a history: one row for each new price, with the date it started. Then you need the value of each order at the price of that day.

The join looks obvious. It also doubles your revenue.

## See it happen

```sql
CREATE TABLE prices (product VARCHAR, valid_from DATE, price INTEGER);
INSERT INTO prices VALUES
  ('A', '2026-10-01', 10),
  ('A', '2026-11-01', 12),
  ('A', '2026-12-01', 15);

CREATE TABLE orders (order_id INTEGER, product VARCHAR, ordered_on DATE, qty INTEGER);
INSERT INTO orders VALUES
  (1, 'A', '2026-10-20', 2),
  (2, 'A', '2026-11-05', 1),
  (3, 'A', '2026-12-03', 4),
  (4, 'A', '2026-09-15', 1);
```

The first attempt matches the product and asks for a price that had already started:

```sql
SELECT sum(o.qty * p.price) AS revenue
FROM orders o
JOIN prices p
  ON o.product = p.product
 AND p.valid_from <= o.ordered_on;
```

It returns **190**. The right answer for orders 1 to 3 is 20 + 12 + 60 = **92**.

Order 3 was placed in December. By then all three prices had started, so it matched all three and was counted three times: 40, 48 and 60. The older the history, the worse it gets.

## The fix: ASOF JOIN

An `ASOF JOIN` looks at all the matching prices and keeps only the nearest one:

```sql
SELECT o.order_id, p.valid_from, p.price, o.qty * p.price AS amount
FROM orders o
ASOF JOIN prices p
  ON o.product = p.product
 AND o.ordered_on >= p.valid_from
ORDER BY o.order_id;
```

| order_id | valid_from | price | amount |
| --- | --- | --- | --- |
| 1 | 2026-10-01 | 10 | 20 |
| 2 | 2026-11-01 | 12 | 12 |
| 3 | 2026-12-01 | 15 | 60 |

Read the condition as "the latest price that started on or before the order date". You need equality on the keys and exactly one inequality.

There is no `valid_to` column to maintain, so two price periods cannot overlap by mistake.

## The order that disappeared

Order 4 is missing. It was placed in September, before the first price, so nothing matched and the row was dropped without a message.

Use the left version to keep it:

```sql
SELECT o.order_id, p.price, o.qty * p.price AS amount
FROM orders o
ASOF LEFT JOIN prices p
  ON o.product = p.product
 AND o.ordered_on >= p.valid_from
ORDER BY o.order_id;
```

Order 4 now appears with a `NULL` price, as [the DuckDB guide describes](https://duckdb.org/docs/1.4/guides/sql_features/asof_join). `sum` will still skip it, so count the gaps as well:

```sql
SELECT count(*) AS orders_without_price
FROM orders o
ASOF LEFT JOIN prices p
  ON o.product = p.product
 AND o.ordered_on >= p.valid_from
WHERE p.price IS NULL;
```

## One thing to check first

If a product has two prices that start on the same day, there is no single nearest row, and you should not rely on which one you get. Look for them before the join:

```sql
SELECT product, valid_from, count(*) AS n
FROM prices
GROUP BY ALL
HAVING n > 1;
```

This should return nothing.

## Check your own queries

1. Search for joins that contain `<=` or `>=` on a date. Each one can return several rows per order.
2. Compare the number of rows before and after the join. For a lookup, they must be equal.
3. The same pattern fits exchange rates, tax rates, salary history and the last sensor reading before an event.
