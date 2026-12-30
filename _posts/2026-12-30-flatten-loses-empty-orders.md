---
title: "FLATTEN lost the orders with no items"
description: "Four orders go in, two come out, and Snowflake reports no error. One argument to FLATTEN brings the missing orders back, and one careless filter loses them again."
topic: Semi-structured data
image:
  path: /assets/images/flatten-loses-empty-orders-social.png
  width: 1200
  height: 630
  alt: "FLATTEN lost the orders with no items"
book: snowflake-data-engineers
---

Your app sends each order as a JSON document with a list of items inside. You flatten the list to get one row per item. Later, someone counts the orders and finds fewer than the app sent.

Nothing failed. The missing orders had no items to flatten.

## See it happen

Here are four orders. A102 has an empty list, perhaps because the customer removed everything. A103 has no `items` field at all.

```sql
CREATE OR REPLACE TEMPORARY TABLE raw_orders AS
SELECT PARSE_JSON(column1) AS doc
FROM VALUES
  ('{"id":"A101","items":[{"sku":"P1","qty":2},{"sku":"P2","qty":1}]}'),
  ('{"id":"A102","items":[]}'),
  ('{"id":"A103"}'),
  ('{"id":"A104","items":[{"sku":"P3","qty":4}]}');

SELECT o.doc:id::STRING    AS order_id,
       i.value:sku::STRING AS sku,
       i.value:qty::INT    AS qty
FROM raw_orders o,
     LATERAL FLATTEN(input => o.doc:items) i;
```

| order_id | sku | qty |
| --- | --- | --- |
| A101 | P1 | 2 |
| A101 | P2 | 1 |
| A104 | P3 | 4 |

A102 and A103 are gone. `FLATTEN` makes one row per element, so a list with no elements makes no rows. By default, Snowflake [leaves such an input row out](https://docs.snowflake.com/en/sql-reference/functions/flatten) of the result.

It behaves like an inner join between the order and its own items.

## The fix: OUTER => TRUE

```sql
SELECT o.doc:id::STRING    AS order_id,
       i.value:sku::STRING AS sku,
       i.value:qty::INT    AS qty
FROM raw_orders o,
     LATERAL FLATTEN(input => o.doc:items, OUTER => TRUE) i;
```

Now there are five rows. A102 and A103 each get one row, with `NULL` in `sku` and `qty`. All four orders are present.

## Two ways to get it wrong again

**A filter on the item.** Add `WHERE i.value:qty::INT > 0` and both orders vanish once more, because `NULL > 0` is not true. If you need the filter and the empty orders, keep both on purpose:

```sql
WHERE i.value:qty::INT > 0
   OR i.value IS NULL
```

**`COUNT(*)` as the number of items.** The two extra rows are orders, not items. Count the right thing:

| Expression | Result | What it counts |
| --- | --- | --- |
| `COUNT(*)` | 5 | Rows, including the two placeholders |
| `COUNT(i.value)` | 3 | Items |
| `COUNT(DISTINCT o.doc:id::STRING)` | 4 | Orders |

## Should you always use OUTER?

It depends on what one row of the result means.

- **A table of order lines** has no place for an order without lines. The default is right. Keep the order itself in a separate `orders` table, built without `FLATTEN`.
- **A report by order** must show every order. Use `OUTER => TRUE`.

The separate table is the better habit. It gives the order a home that does not depend on its items, and you can always compare the two.

## Empty and missing are different problems

A102 says "no items". A103 says nothing, which may mean a bug in the app. `ARRAY_SIZE` tells them apart:

```sql
SELECT doc:id::STRING AS order_id,
       CASE
         WHEN ARRAY_SIZE(doc:items) = 0  THEN 'empty list'
         WHEN ARRAY_SIZE(doc:items) IS NULL THEN 'no list'
       END AS problem
FROM raw_orders
WHERE COALESCE(ARRAY_SIZE(doc:items), 0) = 0;
```

It returns A102 as an empty list and A103 as no list. If the second group starts to grow, tell the app team. A field that was renamed at the source looks exactly like this.

## Check your own pipeline

1. Search your code for `FLATTEN` without `OUTER`. For each one, decide whether losing a parent row is acceptable.
2. Compare `COUNT(DISTINCT id)` before and after the flatten. If they differ, look at the missing ids.
3. Put an order with an empty list, and one with no list, in your test data.
