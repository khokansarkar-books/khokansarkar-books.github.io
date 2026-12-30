---
title: "The unrated trip that scored zero in ClickHouse"
description: "A LEFT JOIN in ClickHouse fills missing values with 0 or an empty string, not NULL. Averages drop and IS NULL finds nothing. Here is the reason and three ways to handle it."
topic: Joins
image:
  path: /assets/images/clickhouse-left-join-zero-not-null-social.png
  width: 1200
  height: 630
  alt: "The unrated trip that scored zero in ClickHouse"
book: clickhouse-real-time-analytics
---

Average trip rating: 2.25 stars. The product team is worried, until somebody opens the ratings table and finds a five and a four, and nothing else.

Nobody gave a low score. The join did.

## See it happen

Four trips, and two of them have a rating:

```sql
CREATE TABLE trips (trip_id UInt32, rider_id UInt32)
ENGINE = MergeTree ORDER BY trip_id;

CREATE TABLE ratings (trip_id UInt32, stars UInt8)
ENGINE = MergeTree ORDER BY trip_id;

INSERT INTO trips VALUES (1, 10), (2, 11), (3, 12), (4, 13);
INSERT INTO ratings VALUES (1, 5), (3, 4);

SELECT t.trip_id, r.stars
FROM trips AS t
LEFT JOIN ratings AS r ON t.trip_id = r.trip_id
ORDER BY t.trip_id;
```

| trip_id | stars |
| --- | --- |
| 1 | 5 |
| 2 | **0** |
| 3 | 4 |
| 4 | **0** |

In most databases trips 2 and 4 would show `NULL`, and `avg` would skip them. Here the zeros are ordinary numbers. The average becomes (5 + 0 + 4 + 0) / 4 = 2.25, when the real one is 4.5.

## Why ClickHouse does this

Columns in ClickHouse cannot hold `NULL` unless you declare them `Nullable`. When a join finds no match, it has to put something in the column, and by default it uses [the default value of the type](https://clickhouse.com/docs/reference/statements/select/join): 0 for numbers, an empty string for text, 1970-01-01 for dates.

This is a deliberate choice that avoids the cost of tracking nulls. It also breaks a habit many of us have:

```sql
SELECT t.trip_id
FROM trips AS t
LEFT JOIN ratings AS r ON t.trip_id = r.trip_id
WHERE r.trip_id IS NULL;
```

You expect the unrated trips. You get no rows and no error, because the missing `trip_id` is 0.

## Fix 1: ask for standard behaviour

```sql
SELECT
    avg(r.stars)             AS avg_stars,
    countIf(r.stars IS NULL) AS unrated
FROM trips AS t
LEFT JOIN ratings AS r ON t.trip_id = r.trip_id
SETTINGS join_use_nulls = 1;
```

This returns **4.5** and **2**. The setting applies to the whole query, and the joined columns become `Nullable`. Test it before you turn it on for every user, because existing queries may depend on the zeros.

## Fix 2: use an anti join to find what is missing

When the question is "which trips have no rating?", say that directly:

```sql
SELECT t.trip_id
FROM trips AS t
LEFT ANTI JOIN ratings AS r ON t.trip_id = r.trip_id
ORDER BY t.trip_id;
```

It returns trips 2 and 4, whatever the setting is.

## Fix 3: average before you join

If you only need the average rating, the join is not needed:

```sql
SELECT avg(stars) FROM ratings;
```

It is worth asking this first. Many wrong averages come from a join that added nothing to the answer.

## Which one to use

| You need | Use |
| --- | --- |
| Correct averages and counts over a left join | `join_use_nulls = 1` |
| Rows with no match | `LEFT ANTI JOIN` |
| A figure from one table only | No join |

## Check your own queries

1. Search for `LEFT JOIN` together with `IS NULL`. Without the setting, and with columns that are not `Nullable`, that filter finds nothing.
2. Look for `avg` and `min` over columns from the right side of a left join.
3. In reports, look for 1970-01-01. It is often a missing date that came through a join.
