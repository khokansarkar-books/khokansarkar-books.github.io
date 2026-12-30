---
title: "Deleting ten customers took 643 milliseconds. With an index, 0.4"
description: "Postgres checks a foreign key every time you delete a parent row, but it doesn't create the index that makes the check fast. Here is a test with two million orders, and a query that finds the missing ones."
topic: Postgres performance
image:
  path: /assets/images/foreign-key-without-index-social.png
  width: 1200
  height: 630
  alt: "Deleting ten customers took 643 milliseconds. With an index, 0.4"
book: databricks-lakebase
---

A clean-up job deletes a few customers who never ordered anything. It should be instant. Each delete takes longer than the last month's, and nobody can explain it, because the table of customers is small and has a primary key.

The time isn't spent on the customers. It is spent on the orders.

## The check you can't see

```sql
CREATE TABLE customers (
  customer_id bigint PRIMARY KEY,
  name        text
);

CREATE TABLE orders (
  order_id    bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers,
  amount      numeric(10,2)
);
```

The `REFERENCES` line is a promise: no order without a customer. So before Postgres deletes a customer, it has to ask, "Does any order still use this one?"

To answer that, it searches `orders` by `customer_id`. There is no index on that column, so it reads the whole table, and it does so again for each customer you delete.

Many people expect the index to exist. Postgres creates one for a primary key and for a unique constraint. For a foreign key it doesn't, and [the documentation says so](https://www.postgresql.org/docs/current/ddl-constraints.html), in a sentence that is easy to miss.

## Measure it

I made 200,100 customers and two million orders in PostgreSQL 16, and deleted ten customers who had no orders. `EXPLAIN ANALYZE` shows the hidden part on a line of its own:

```text
Trigger for constraint orders_customer_id_fkey: time=642.511 calls=10
Execution Time: 642.595 ms
```

Finding and deleting the ten customers took a twentieth of a millisecond. All the rest was the check.

Then I added the index:

```sql
CREATE INDEX orders_customer_id_idx ON orders (customer_id);
```

```text
Trigger for constraint orders_customer_id_fkey: time=0.364 calls=10
Execution Time: 0.410 ms
```

That is about 1,500 times faster. Your numbers will differ. The first one grows with the size of `orders`, and the second one hardly does.

## Find the others

This query lists the foreign keys that have no index to support them:

```sql
SELECT c.conrelid::regclass AS table_name, c.conname AS foreign_key
FROM pg_constraint c
WHERE c.contype = 'f'
  AND NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid = c.conrelid
      AND i.indpred IS NULL
      AND (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
  );
```

It accepts an index only if the columns of the foreign key come first in it. An index on `(order_date, customer_id)` doesn't help here, just as a phone book sorted by surname doesn't help you to find everyone called Maria.

## Do you need all of them?

No. An index takes space and makes each insert a little slower. Add one if you:

- delete rows from the parent table, or change its key
- use `ON DELETE CASCADE`, which has to find the child rows as well
- often ask for the children of one parent, such as "all orders of this customer"

The third applies to most tables in most apps, so the usual answer is yes. A small lookup table, such as a list of countries that nobody ever deletes from, can do without.

## On a live table

A plain `CREATE INDEX` stops writes to the table until it has finished. On a busy system, use this:

```sql
CREATE INDEX CONCURRENTLY orders_customer_id_idx ON orders (customer_id);
```

It takes longer and lets the app continue. It can't run inside a transaction, so check how your migration tool handles that. If it fails halfway, it leaves an invalid index behind. Drop that and try again.

Lakebase is Postgres, so all of this applies there too. I ran the test on an ordinary PostgreSQL server and not on Lakebase. With a branch of your database, you can try it on a copy of your own data, which will convince your team more than my table does.
