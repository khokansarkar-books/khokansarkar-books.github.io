---
title: "The checkout retry that returns nothing"
description: "ON CONFLICT DO NOTHING stops a double order. It also gives your app an empty answer the second time, and the customer sees an error for an order that exists. Here is the fix, and the race inside the popular one."
topic: Idempotent writes
image:
  path: /assets/images/checkout-retry-returns-nothing-social.png
  width: 1200
  height: 630
  alt: "The checkout retry that returns nothing"
book: databricks-lakebase
---

A customer presses **Pay**. The network drops, and the app sends the request again. You have prepared for this. Each checkout has a key, and the key is unique:

```sql
CREATE TABLE checkouts (
  checkout_key text PRIMARY KEY,
  order_id     bigint GENERATED ALWAYS AS IDENTITY,
  amount       numeric(10,2) NOT NULL
);

INSERT INTO checkouts (checkout_key, amount)
VALUES ('k-81', 49.00)
ON CONFLICT (checkout_key) DO NOTHING
RETURNING order_id;
```

There is only one order. The customer still sees "Something went wrong".

## DO NOTHING returns nothing

I ran that statement twice in PostgreSQL 16. The first time it returned `order_id = 1`. The second time it returned no rows at all.

It makes sense once you know it. `RETURNING` [gives you the rows that the statement wrote](https://www.postgresql.org/docs/current/sql-insert.html), and the second one wrote none. But the app was written for one row. It gets an empty list, raises an error, and tells the customer that the order failed. The customer orders again, with a new key.

So the protection against double orders has caused a double order.

## The popular fix

A search will bring you to something like this. It inserts the row, or finds the one that is there:

```sql
WITH new_row AS (
  INSERT INTO checkouts (checkout_key, amount)
  VALUES ('k-82', 20.00)
  ON CONFLICT (checkout_key) DO NOTHING
  RETURNING order_id
)
SELECT order_id FROM new_row
UNION ALL
SELECT order_id FROM checkouts WHERE checkout_key = 'k-82'
LIMIT 1;
```

One request after another, it works well. Then I ran it from two connections at the same time. The first had inserted its row and hadn't committed yet. The second one waited, as it should, and returned **no rows** again.

The reason is the snapshot. A statement sees the table as it was when the statement **started**. The second one started before the first had committed. The insert part notices the conflict, but the select part still can't see the row.

This is a nasty bug. It passes every test on your laptop, and it happens in production exactly when two requests arrive together, which is the case you were trying to handle.

## The simple fix: ask again

Use two statements. If the insert returns nothing, look the row up:

```python
def checkout(connection, key, amount):
    with connection.cursor() as cur:
        cur.execute(
            """INSERT INTO checkouts (checkout_key, amount) VALUES (%s, %s)
               ON CONFLICT (checkout_key) DO NOTHING
               RETURNING order_id""",
            (key, amount),
        )
        row = cur.fetchone()
        if row is None:
            cur.execute(
                "SELECT order_id FROM checkouts WHERE checkout_key = %s", (key,)
            )
            row = cur.fetchone()
    connection.commit()
    return row[0]
```

At Postgres's default isolation level, `READ COMMITTED`, [each statement gets a new snapshot](https://www.postgresql.org/docs/current/transaction-iso.html), so it sees the row that the other request has just committed. I repeated the test with two connections, and the lookup found the order.

If your app uses `REPEATABLE READ`, the snapshot belongs to the whole transaction. In that case, run the lookup in a new transaction.

## On PostgreSQL 19

Version 19 has [an option for exactly this case](https://www.postgresql.org/docs/current/sql-insert.html). It returns the row that is already there:

```sql
INSERT INTO checkouts (checkout_key, amount)
VALUES ('k-81', 49.00)
ON CONFLICT (checkout_key) DO SELECT
RETURNING order_id;
```

According to the documentation, it also waits for the other request to commit. I haven't tested it. On older versions, use the two statements above.

## Why not DO UPDATE?

You will also see `DO UPDATE SET checkout_key = EXCLUDED.checkout_key`. It does return the row, because it writes it again. For a small table that is fine. But each repeat then creates a new version of the row, runs your update triggers, and appears as a change if you send this table to the lakehouse. A repeated request should leave no trace.

## Check that it is the same request

One more line of defence. If a key comes back with a **different** amount, it isn't a retry. The app has used a key twice.

Return the stored amount as well, and compare it. If the two differ, refuse the request. If you simply return the old order, the customer pays 20 for a basket of 200, and you will hear about it from finance.

## Don't expect numbers without gaps

If you try this, you will notice that the next new order may skip a number. A failed insert can use one up. That is [normal in Postgres](https://www.postgresql.org/docs/current/sql-createsequence.html), and `order_id` only promises to be unique. If the law in your country requires invoices without gaps, number them in a separate step.
