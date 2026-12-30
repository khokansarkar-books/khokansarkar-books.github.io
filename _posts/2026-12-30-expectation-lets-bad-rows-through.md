---
title: "The quality rule that found 4,000 bad rows and kept them all"
description: "By default, an expectation in a Lakeflow pipeline counts bad rows and lets them through. That is often what you want, if you know it. Here is how to choose between warn, drop and fail."
topic: Expectations
image:
  path: /assets/images/expectation-lets-bad-rows-through-social.png
  width: 1200
  height: 630
  alt: "The quality rule that found 4,000 bad rows and kept them all"
book: databricks-lakeflow
---

You add a rule to your pipeline: every order must have a customer. The update runs and turns green. Next week, an analyst finds 4,000 orders without a customer.

"But we have a check for that!"

You do. It counted all 4,000.

## The default is to warn

```sql
CREATE OR REFRESH STREAMING TABLE silver.orders (
  CONSTRAINT has_customer EXPECT (customer_id IS NOT NULL)
)
AS SELECT * FROM STREAM bronze.orders;
```

The word `CONSTRAINT` makes this look strict. In a database, a constraint refuses bad rows. Here, an expectation without an action [writes the row and records the violation](https://docs.databricks.com/aws/en/ldp/expectations).

You choose something stricter by adding a few words:

| Rule ends with | Bad row | Pipeline |
| --- | --- | --- |
| nothing | Written | Continues |
| `ON VIOLATION DROP ROW` | Left out | Continues |
| `ON VIOLATION FAIL UPDATE` | Not written | The update stops and is rolled back |

## Don't just change everything to DROP

After a surprise like this, it is tempting to drop every bad row. That exchanges a visible problem for an invisible one.

If 4,000 orders have no customer, those orders may still be real. Drop them, and revenue is too low, with nothing in the table to show why. The number of dropped rows is recorded, but somebody has to go and look.

Ask what each choice does to the person who reads the table:

- **Warn**, when the row is still useful. A missing phone number doesn't make an order worthless.
- **Drop**, when the row can't be used by anyone, such as an empty line or a test record.
- **Fail**, when continuing would do harm. If the currency column is suddenly empty in every row, stop. Yesterday's correct report is better than today's wrong one.

Be careful with fail on data from other people. One bad row from a supplier will stop your pipeline until somebody deals with it, and it will happen at night.

## A fourth choice: keep it elsewhere

Often you want to protect the table **and** keep the row. Then send bad rows to a table of their own. Define the rule once and use it on both sides:

```sql
CREATE OR REFRESH STREAMING TABLE silver.orders
AS SELECT * FROM STREAM bronze.orders
WHERE coalesce(customer_id IS NOT NULL AND amount > 0, false);

CREATE OR REFRESH STREAMING TABLE silver.orders_quarantine
AS SELECT * FROM STREAM bronze.orders
WHERE NOT coalesce(customer_id IS NOT NULL AND amount > 0, false);
```

`coalesce` matters here. If `amount` is missing, `amount > 0` is neither true nor false, and without `coalesce` the row could be left out of both tables.

Now each bad row has a place, and someone can repair it.

## A warning needs a reader

The default isn't a bad choice. Its weakness is that the result sits on a page that nobody opens. If you use warn, connect it to something:

1. Decide how many bad rows are normal. "None" is rarely true. Perhaps it is 0.1%.
2. Have an alert that compares each run with that number. The pipeline's event log contains the counts for every expectation.
3. Give the alert to a person who can call the source team.

A sudden change tells you more than the number itself. A rule that fails for 0.1% of rows each day is life. One that goes from 0.1% to 6% on a Tuesday is a new release in somebody else's system.

## Read your own rules once

Search your pipeline code for `EXPECT`, or for `@dp.expect` in Python. For each one without an action, ask: "If this fails tonight, do I want the row in the table?"

If yes, leave it, and check that somebody will see the count. If no, you have just found your next 4,000 rows, before the analyst did.
