---
title: "Same table, same query, 1,221 granules or 245"
description: "The order of the columns in a ClickHouse ORDER BY decides how much data each filter can skip. Compare two tables with the same 10 million rows, and learn to check your own."
topic: Performance
image:
  path: /assets/images/clickhouse-order-by-column-order-social.png
  width: 1200
  height: 630
  alt: "Same table, same query, 1,221 granules or 245"
book: clickhouse-real-time-analytics
---

A query filters on one city out of five and still reads the whole table. The city is in the `ORDER BY` key, so the index should help.

It is in the key. It is in the wrong place.

## The test

Two tables hold the same 10 million events. Only the order of the key columns differs:

```sql
CREATE TABLE events_time_first
(
    city    LowCardinality(String),
    ts      DateTime,
    user_id UInt32
)
ENGINE = MergeTree ORDER BY (ts, city);

INSERT INTO events_time_first
SELECT
    ['Pune', 'Delhi', 'Mumbai', 'Chennai', 'Kolkata'][1 + number % 5],
    toDateTime('2026-01-01 00:00:00') + number,
    cityHash64(number) % 100000
FROM numbers(10000000);

CREATE TABLE events_city_first AS events_time_first
ENGINE = MergeTree ORDER BY (city, ts);

INSERT INTO events_city_first SELECT * FROM events_time_first;

OPTIMIZE TABLE events_time_first FINAL;
OPTIMIZE TABLE events_city_first FINAL;
```

`EXPLAIN` shows how much each query must read, without running it:

```sql
EXPLAIN indexes = 1
SELECT count() FROM events_city_first WHERE city = 'Pune';
```

Look for the `Granules` line. A granule is a block of about 8,192 rows, and it is the smallest amount ClickHouse reads. Each table has 1,221 of them:

| Filter | Key `(ts, city)` | Key `(city, ts)` |
| --- | --- | --- |
| One city | **1,221** | 245 |
| One day | 11 | 20 |
| One city and one day | 11 | **3** |
| One user | 1,221 | 1,221 |

## Why the order matters

The rows are stored sorted by the key, like names in a phone book. A phone book is quick for a surname and useless for a first name, because every page contains every first name.

With `(ts, city)`, each granule covers a couple of hours, and all five cities appear in it. Nothing can be skipped. With `(city, ts)`, all of Pune is stored together, so about four fifths of the table is never read.

## Why one day is still cheap in the second table

The city-first table has no filter on its first column in the "one day" row, yet it reads only 20 granules. ClickHouse can still use a later key column, by excluding granules that cannot match. This [works well when the earlier column has few different values](https://clickhouse.com/docs/guides/best-practices/sparse-primary-indexes). There are five cities here, so the day is found in five short places.

Put `user_id` first, with 100,000 values, and that advantage is gone.

## A way to choose

1. Write down the filters in your most frequent queries.
2. Put the columns that are nearly always filtered first.
3. Among those, put the ones with fewer different values first.
4. Time usually comes after them.

For these four queries, `(city, ts)` is the better choice. It is a little slower for one day, 20 granules against 11, and much faster for a city.

## What a key cannot do

The last row of the table shows it. `user_id` is not in either key, so both tables read everything. If that query matters, it needs its own answer: a projection, or a second table sorted by user. Adding the column to the end of the key rarely helps, because by then the users are scattered everywhere.

## Check your own tables

1. Run `EXPLAIN indexes = 1` on your five slowest queries.
2. Compare the two numbers in `Granules: x/y`. If they are equal, the key is not helping that query.
3. You cannot reorder the key of an existing table. Create a new table, copy the data, and compare the two before you switch.
