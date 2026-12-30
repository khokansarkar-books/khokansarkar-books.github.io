---
title: "Same event, one minute apart: why dropDuplicates lets it through"
description: "Your stream removes duplicates, yet some events are counted twice, or its state never stops growing. The three ways to write it behave very differently. Here is a test that shows it."
topic: Structured Streaming
image:
  path: /assets/images/streaming-duplicates-watermark-social.png
  width: 1200
  height: 630
  alt: "Same event, one minute apart: why dropDuplicates lets it through"
book: databricks-data-engineer-professional
---

A payment service sends an event, gets no reply in time and sends it again a minute later. Both have the same `event_id`, but each has its own `event_time`. Your stream removes duplicates, so this should be harmless.

Whether it is depends on one line of code.

## The test

I sent five small batches through a stream, with a watermark of 10 minutes:

| Batch | Events |
| --- | --- |
| 1 | `e1` at 10:00 |
| 2 | `e1` at 10:01 (sent again), `e2` at 10:02 |
| 3 | `e3` at 12:00 |
| 4 | `e4` at 14:00 |
| 5 | `e1` at 14:01 (sent again, four hours late) |

Then I ran it three times on open-source Spark 4.3, changing only the line that removes duplicates.

| Code | `e1` in the result | Keys in state at the end |
| --- | --- | --- |
| `dropDuplicates(["event_id"])` | once | 4, one for each ID ever seen |
| `dropDuplicates(["event_id", "event_time"])` | **three times** | 2 |
| `dropDuplicatesWithinWatermark(["event_id"])` | twice | 2 |

None of the three gives you everything.

## Version 1: correct, until it runs out of room

```python
events.dropDuplicates(["event_id"])
```

Spark remembers every ID for as long as the stream lives. The result is right, and the state grows with each new event. With millions of events a day, the query slowly gets heavier until it fails.

Adding `withWatermark` before this line looks like the cure. In my test it changed nothing: the state still held all four IDs. The watermark is on `event_time`, and `event_time` is not one of the columns used to find duplicates, so Spark never knows when an ID can be forgotten.

## Version 2: small state, wrong result

```python
(events
  .withWatermark("event_time", "10 minutes")
  .dropDuplicates(["event_id", "event_time"]))
```

Now the state is cleaned up. But a duplicate must match on **both** columns, and the second copy has a new time. This version only works when the copies are identical, for example when a producer resends exactly the same record.

It is a dangerous mistake because the state looks healthy and no error appears.

## Version 3: made for this case

```python
(events
  .withWatermark("event_time", "10 minutes")
  .dropDuplicatesWithinWatermark(["event_id"]))
```

It compares only the ID and still forgets old ones. The copy at 10:01 is removed. The copy at 14:01 is not, because it came long after the 10 minutes.

![A copy one minute later is removed, and a copy four hours later passes through because the ID has left the state](/assets/images/streaming-duplicates-watermark-diagram.png)

This is the trade: you choose how long Spark remembers. Databricks advises setting the watermark [longer than the largest time difference](https://docs.databricks.com/aws/en/structured-streaming/watermarks) between two copies of an event. The method needs Databricks Runtime 13.3 LTS or above, and it [isn't supported in real-time mode](https://docs.databricks.com/gcp/en/error-messages/streaming-real-time-mode-error-class).

## How to choose the time

Don't guess it. Measure it on data you already have:

```sql
SELECT max(gap_seconds) AS longest_gap
FROM (
  SELECT event_id,
         unix_timestamp(max(event_time)) - unix_timestamp(min(event_time)) AS gap_seconds
  FROM bronze_events
  GROUP BY event_id
  HAVING count(*) > 1
);
```

If the longest gap is 40 minutes, a watermark of one hour is reasonable. If it is three days, because a device was offline, a watermark of three days may cost too much memory.

## When a late copy must never pass

For payments, "almost always" isn't enough. Let the stream remove the common duplicates, and let the target table catch the rest:

```python
def write_once(batch_df, batch_id):
    (target.alias("t")
      .merge(batch_df.alias("s"), "t.event_id = s.event_id")
      .whenNotMatchedInsertAll()
      .execute())
```

Used with `foreachBatch`, this inserts an ID only if the table doesn't have it. It costs a lookup for each batch, but it doesn't depend on time. Keep the deduplication before it, because a merge like this doesn't remove two copies that arrive in the same batch.

## Check your own stream

1. Search your code for `dropDuplicates`. Is a time column in the list? Then ask whether resent events keep their original time.
2. Look at `numRowsTotal` under `stateOperators` in the query's progress. If it only ever goes up, nothing is being forgotten.
3. Send the same ID twice with different times in a test. It takes five minutes, and it tells you which of the three versions you have.
