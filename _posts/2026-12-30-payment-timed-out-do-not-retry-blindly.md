---
title: "The payment timed out. Did it go through?"
description: "A timeout tells your agent that no answer came back. It doesn't say whether the money moved. Here is a small working example of the two things that make a retry safe."
topic: Reliable actions
image:
  path: /assets/images/payment-timed-out-do-not-retry-blindly-social.png
  width: 1200
  height: 630
  alt: "The payment timed out. Did it go through?"
book: databricks-production-agents
---

Your customer-service agent refunds 49.00. The payment service is slow, and after ten seconds the call times out. What should the agent do?

If it tries again, it may pay twice. If it gives up, the customer may get nothing. The agent can't tell which, because a timeout means only that **no answer arrived**.

## Three stories, one error

The same timeout can mean that:

1. the request never reached the payment service
2. it arrived and is still being processed
3. the money was sent, and the reply was lost on the way back

A person might look at the bank account and wait. An agent with a retry setting tries again after two seconds. In the third story, that is a second refund.

![A retry with a new request pays twice. A retry with the same key gets the first result back](/assets/images/payment-timed-out-do-not-retry-blindly-diagram.png)

## A key that says "this is the same request"

The fix is to give the **decision** a name, and to send that name with every attempt. The service keeps the names it has seen. If the name is new, it pays. If not, it returns the first result.

Here is a small version that you can run with plain Python:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE refunds (request_key TEXT PRIMARY KEY, order_id TEXT, cents INTEGER)")

def refund(request_key, order_id, cents):
    with db:
        db.execute(
            "INSERT INTO refunds VALUES (?, ?, ?) ON CONFLICT (request_key) DO NOTHING",
            (request_key, order_id, cents),
        )
    row = db.execute(
        "SELECT order_id, cents FROM refunds WHERE request_key = ?", (request_key,)
    ).fetchone()
    if row != (order_id, cents):
        raise ValueError("This key was already used for a different refund")
    return row

def total():
    return db.execute("SELECT sum(cents) FROM refunds").fetchone()[0]

key = "case-881/refund/A-1007"
refund(key, "A-1007", 4900)   # imagine that this reply is lost
refund(key, "A-1007", 4900)   # the retry
assert total() == 4900
```

The second call changes nothing, and it still returns a useful answer. The agent can continue as if the first reply had arrived.

The check in the middle matters too. If the same key comes back with a different amount, something is wrong. It is much better to stop than to guess.

## Where the key comes from

This is where most mistakes happen. The key must be the same for each attempt at one decision, and different for another decision.

- **A random ID made just before the call** is new on each retry. It protects nothing.
- **The order number alone** is too broad. A customer can have two honest refunds for one order.
- **Case, action and order**, as in the example, fits "one refund for this order in this case".

Create the key when the decision is made, and save it before the first attempt. If the agent crashes and starts again, it must find the old key and not invent another one.

And never let the language model write the key. It may word it differently the second time.

## If the service has no keys

Many payment providers support a key like this. Stripe, for example, calls it an [idempotency key](https://docs.stripe.com/api/idempotent_requests). Older internal systems often don't. Then you have to ask before you act:

1. Write down "refund A-1007: started" before the call.
2. After a timeout, mark it as **unknown**. Don't mark it as failed.
3. Look it up in the other system: is there a refund for this order today?
4. Try again only if the answer is a clear no.
5. If nobody can say, pass it to a person.

"Unknown" is the important word. Many systems have only "succeeded" and "failed", and a timeout gets filed under "failed". That single choice is what causes the second payment.

## Test it

Make a fake payment service that does the work and then raises a timeout. Run your agent against it, and count the payments.

It is a five-line test. It checks the case that never appears in a demo, and that will certainly appear in production.
