---
title: "The late update that brought back an old address"
description: "Change events don't always arrive in the order they happened. If your pipeline trusts arrival order, a customer can move back to a house they left. Here is what SEQUENCE BY does, and how to choose its column."
topic: Change data capture
image:
  path: /assets/images/late-update-overwrites-new-address-social.png
  width: 1200
  height: 630
  alt: "The late update that brought back an old address"
book: databricks-lakeflow
---

A customer moves from Pune to Nashik, and soon after to Mumbai. Your customer table says Nashik.

The source system is right, and every event reached you. They just came in a different order:

| Arrived | City | Event number in the source |
| --- | --- | --- |
| 1st | Pune | 101 |
| 2nd | Mumbai | 103 |
| 3rd | Nashik | 102 |

A network retry held up event 102 for a few seconds. If your pipeline writes whatever comes last, Nashik wins.

![Events happened in the order Pune, Nashik, Mumbai, but Nashik arrived last. Sorting by sequence number keeps Mumbai](/assets/images/late-update-overwrites-new-address-diagram.png)

## Arrival time isn't event time

It is easy to miss this in testing, because in a test you send events one after another and they arrive that way. In production there are several partitions, retries and files that are picked up in parallel. Order is lost quietly and only sometimes.

"Only sometimes" makes it hard to find. One customer in ten thousand has an old address, and support blames the customer.

## Tell the pipeline what "newer" means

`AUTO CDC` in Lakeflow has a clause for this:

```sql
CREATE OR REFRESH STREAMING TABLE silver.customers;

CREATE FLOW customers_changes AS AUTO CDC INTO silver.customers
FROM stream(bronze.customer_events)
KEYS (customer_id)
APPLY AS DELETE WHEN operation = 'DELETE'
SEQUENCE BY event_number
COLUMNS * EXCEPT (operation, event_number)
STORED AS SCD TYPE 1;
```

`SEQUENCE BY` names the column that gives the true order. When event 102 arrives after 103, the pipeline sees that it already has something newer and [leaves the late one out](https://docs.databricks.com/aws/en/ldp/cdc).

If you use `STORED AS SCD TYPE 2` to keep history, the late event isn't ignored. It takes its proper place between Pune and Mumbai.

## Choose the column with care

This is the decision that matters, and the syntax can't help you with it.

| Column | Good choice? |
| --- | --- |
| Log position or transaction number from the source database | Yes, the best one |
| A version number that the application increases with each change | Yes |
| `updated_at` from the source | Often. Two changes can have the same time |
| The time when your pipeline read the event | No. That is arrival order again |

The last one is a common mistake, because the column is always there. A pipeline with `SEQUENCE BY ingested_at` looks correct in review and does nothing useful.

If you only have `updated_at`, add a second column to decide ties:

```sql
SEQUENCE BY STRUCT(updated_at, event_number)
```

It compares the first field, and uses the second when the first is equal. The sequence column can't be `NULL`, so check that before you rely on it.

## If you use MERGE

The same idea works without `AUTO CDC`. Store the sequence number in the target, and update only when the new one is higher:

```sql
WHEN MATCHED AND s.event_number > t.event_number THEN UPDATE SET ...
```

Deletes are the difficult part. When you delete the row, you also delete the number that you wanted to compare with, so a late update can bring the customer back to life. You can mark rows as deleted and remove them later. `AUTO CDC` takes care of this for you, which is a good reason to use it.

## Test it with three rows

Send your pipeline the three events from the table above, in that order. Then look at the customer.

If you see Mumbai, it works. If you see Nashik, you know what your support team has been seeing.

I checked the ordering rule with a small query in Spark. The `AUTO CDC` code follows the documentation, and I haven't run it in a pipeline for this post.
