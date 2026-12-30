---
title: "The late-night sale that landed on the wrong day"
description: "Daily totals can move when nothing in the data has changed, because a timestamp has no date until you choose a time zone. Here is how to choose it once, and a common function that makes things worse."
topic: Dates and time zones
image:
  path: /assets/images/sale-lands-on-wrong-day-social.png
  width: 1200
  height: 630
  alt: "The late-night sale that landed on the wrong day"
book: databricks-data-engineering
---

A shop in Mumbai sells something for 60 rupees at one o'clock in the morning on 31 December. Your daily report puts it on the 30th.

The shop's own till says 140 for the 30th. Your report says 200. Both are adding up the same sales.

## A timestamp has no date

A Spark `TIMESTAMP` stores a moment, the same moment everywhere in the world. "Which day was that?" has no answer until you say where you are standing. Spark answers it with the time zone of the **session**, and on Databricks SQL [the system default is UTC](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-aux-conf-mgmt-set-timezone).

India is five and a half hours ahead of UTC. Every sale between midnight and 05:30 in Mumbai is still "yesterday" in UTC.

```sql
CREATE OR REPLACE TEMP VIEW sales AS
SELECT * FROM VALUES
  (1, TIMESTAMP'2026-12-30 17:00:00Z', 100.00),
  (2, TIMESTAMP'2026-12-30 18:15:00Z',  40.00),
  (3, TIMESTAMP'2026-12-30 19:30:00Z',  60.00),
  (4, TIMESTAMP'2026-12-31 05:00:00Z',  25.00)
  AS t(sale_id, sold_at, amount);

SELECT to_date(sold_at) AS sale_date, sum(amount) AS total
FROM sales
GROUP BY 1
ORDER BY 1;
```

I ran that query twice and changed only the session time zone:

| Session | 30 December | 31 December |
| --- | --- | --- |
| UTC | 200 | 25 |
| Asia/Kolkata | 140 | 85 |

So an analyst who sets a time zone in a notebook and a job that doesn't will disagree, and neither has made a mistake in the SQL.

## The function that seems right

A search for this problem usually leads to `from_utc_timestamp`:

```sql
to_date(from_utc_timestamp(sold_at, 'Asia/Kolkata'))
```

In a UTC session it gives the right answer. I then ran it in a session that was already set to `Asia/Kolkata`. All four sales moved to 31 December, for a total of 225. The function shifts the time by five and a half hours, and then the session shifts it again.

Code that is right only under one setting is a trap for whoever changes the setting.

## Name the zone, and the starting point

This version says both where the time is coming from and where it is going:

```sql
to_date(
  convert_timezone(
    current_timezone(),
    'Asia/Kolkata',
    CAST(sold_at AS TIMESTAMP_NTZ)
  )
) AS sale_date
```

It returned 140 and 85 in sessions set to UTC, India and New York. The result no longer depends on who runs it.

## Do it once

Don't repeat that expression in every report. Calculate `sale_date` in the silver layer, store it as a `DATE`, and let everyone group by the column. Keep `sold_at` next to it for anyone who needs the exact moment.

If you have shops in several countries, "the day" belongs to the shop. Store the time zone in the shop table and use it in place of the fixed `'Asia/Kolkata'`.

## A quick test

Pick a sale that happened shortly after local midnight. Find it in your source system and in your daily table, and compare the dates.

If your business is in London you may see nothing wrong all winter. Test it with a sale from July, when the clocks are an hour away from UTC.
