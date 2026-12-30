---
title: "Same DuckDB query, different daily totals on the server"
description: "Your laptop says one total for 1 December and the server says another. The data is the same. The time zone setting is not. Here is how to make the day explicit."
topic: Dates and times
image:
  path: /assets/images/duckdb-daily-totals-time-zone-social.png
  width: 1200
  height: 630
  alt: "Same DuckDB query, different daily totals on the server"
book: duckdb-motherduck-analytics
---

You check yesterday's revenue on your laptop, then the scheduled job writes a different number. It is the same file, the same query and the same DuckDB version.

Before you look for missing rows, compare the time zones of the two machines.

## See it happen

Three payments, stored with their time zone:

```sql
CREATE TABLE payments (id INTEGER, paid_at TIMESTAMPTZ, amount INTEGER);

INSERT INTO payments VALUES
  (1, '2026-12-01 03:00:00+00', 100),
  (2, '2026-12-01 20:00:00+00', 250),
  (3, '2026-12-02 10:00:00+00', 80);

SELECT paid_at::DATE AS day, sum(amount) AS total
FROM payments
GROUP BY day
ORDER BY day;
```

Run it three times, changing only `SET timezone = '...'` before it:

| Day | UTC | Asia/Kolkata | America/New_York |
| --- | --- | --- | --- |
| 30 November | | | 100 |
| 1 December | 350 | 100 | 250 |
| 2 December | 80 | 330 | 80 |

Every column adds up to 430. No row is lost, so a check on the grand total passes in all three.

## Why the day moves

A `TIMESTAMPTZ` value is a moment in time. Despite the name, it [does not store a time zone](https://duckdb.org/docs/2.0/sql/data_types/timestamp). When you turn that moment into a date, DuckDB has to choose a calendar, and it uses the session's `TimeZone` setting. If you never set it, that comes from the computer.

Payment 2 was made at 20:00 in London. At that moment it was already 01:30 on 2 December in Kolkata. Both dates are right. They answer different questions.

`date_trunc('day', paid_at)` behaves the same way. So does comparing `paid_at` with a plain date.

## The fix: name the calendar in the query

Decide which day the business means, then write it down:

```sql
SELECT (paid_at AT TIME ZONE 'Asia/Kolkata')::DATE AS day,
       sum(amount) AS total
FROM payments
GROUP BY day
ORDER BY day;
```

`AT TIME ZONE` converts the moment to local clock time first, so the cast no longer depends on the session. This returns 100 and 330 on every machine.

Use a full name such as `Asia/Kolkata` or `Europe/London`, not a fixed offset. Names follow the clock changes in spring and autumn.

## Or fix it for the whole script

If a job has many queries, set the time zone once, at the top:

```sql
SET timezone = 'Asia/Kolkata';
```

This is less typing, but it protects only that session. A colleague who copies one query from the script takes the problem with them. For anything shared, put the time zone in the query or in a view.

## Which one to use

| Situation | Use |
| --- | --- |
| A report, a view, or a query others will copy | `AT TIME ZONE` in the SQL |
| One script that you control from start to end | `SET timezone` on the first line |
| Raw data | Keep `TIMESTAMPTZ`. Do not store only the date |

## Check your own code

1. Run `SELECT current_setting('TimeZone');` on your laptop and on the server.
2. Search for `::DATE`, `date_trunc` and `CAST(... AS DATE)` on time zone columns.
3. Run one daily report twice, under `UTC` and under `Asia/Tokyo`. If the results differ, the query depends on the machine.
