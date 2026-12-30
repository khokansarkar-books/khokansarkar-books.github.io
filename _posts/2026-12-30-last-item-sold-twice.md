---
title: "One mug in stock, two happy customers"
description: "Read the stock, check it, write it back. It is the obvious way, and it sells the last item twice. Here is the test with two connections and the single statement that prevents it."
topic: Concurrency
image:
  path: /assets/images/last-item-sold-twice-social.png
  width: 1200
  height: 630
  alt: "One mug in stock, two happy customers"
book: databricks-lakebase
---

There is one mug left. Ana and Ben both press **Buy** in the same second. Both get a confirmation.

The stock table says 0, which looks perfect. Nothing in the database shows that anything went wrong. You find out when somebody goes to the shelf.

## The code everyone writes first

```python
cur.execute("SELECT on_hand FROM stock WHERE sku = 'MUG'")
on_hand = cur.fetchone()[0]

if on_hand >= 1:
    cur.execute("UPDATE stock SET on_hand = %s WHERE sku = 'MUG'", (on_hand - 1,))
    connection.commit()
```

There is a gap between the first line and the update. In that gap, another customer can do the same.

I ran it with two connections to PostgreSQL 16. Both read 1. Both wrote 0. Two mugs were sold, and `on_hand` was 0 at the end.

![Both customers read a stock of 1 and both write 0. With one statement, the second customer gets no row](/assets/images/last-item-sold-twice-diagram.png)

A transaction around the code doesn't change this at the default isolation level. Each of the two transactions is correct by itself, and neither can see that the other is in the middle of the same thing.

## Let the database do the check

Put the question and the change into one statement:

```sql
UPDATE stock
SET on_hand = on_hand - 1
WHERE sku = 'MUG' AND on_hand >= 1
RETURNING on_hand;
```

Two things are different. The new value is calculated from the row as it is **now**, and not from a number that your app read earlier. And the condition is tested on the same row, at the same moment.

I ran the test again. The first connection got one row back, with `on_hand = 0`. The second waited until the first had committed, [checked the condition again](https://www.postgresql.org/docs/current/transaction-iso.html), and got no rows.

So the app has a simple rule: one row means sold, and no row means sorry. Remember to check it. An `UPDATE` that changes nothing isn't an error, and an app that ignores this will confirm the order anyway.

## Add a safety net

Someday, somebody will write another piece of code that forgets the condition. Give the table a rule of its own:

```sql
ALTER TABLE stock ADD CONSTRAINT stock_not_negative CHECK (on_hand >= 0);
```

Now `SET on_hand = on_hand - 1` fails if there is nothing left. It doesn't protect you from the first version of the code, which writes 0 and never goes below it. That is why you need both.

## When there is more to decide

Sometimes one statement isn't enough. Perhaps you must check a discount, a limit for each customer and the stock together. Then lock the row while you think:

```sql
BEGIN;
SELECT on_hand FROM stock WHERE sku = 'MUG' FOR UPDATE;
-- check the other rules here
UPDATE stock SET on_hand = on_hand - 1 WHERE sku = 'MUG';
COMMIT;
```

[`FOR UPDATE`](https://www.postgresql.org/docs/current/explicit-locking.html) makes the second customer wait at the `SELECT`. Two warnings go with it:

- **Be quick.** Everybody who wants a mug is waiting. Never call a payment service or an AI model while you hold the lock.
- **Use the same order.** If one basket locks the mug and then the plate, and another locks the plate and then the mug, they can block each other. Sort the items by their code before you lock them.

## Reserve first, pay later

A payment takes seconds, so it can't happen inside the lock. The usual way is to split the purchase:

1. Take one from the stock and write a reservation that is valid for ten minutes.
2. Commit, and let the customer pay.
3. If the payment succeeds, turn the reservation into an order. If the time runs out, put the item back.

Do step 3 carefully too. "Put it back" must happen once, even if the clean-up job runs twice.

## Test it with two connections

A test with one connection will never find this. Open two, let both read, then let both write, and count what you sold.

Look for the same pattern elsewhere in your code: read a number, calculate in the app, write it back. Loyalty points, account balances, seats and voucher codes all have it. In each of them, somebody will press the button at the same moment as somebody else.
