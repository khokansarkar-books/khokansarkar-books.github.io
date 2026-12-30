---
title: "Your ClickHouse materialized view stores the wrong average"
description: "A materialized view that saves avg() is correct after the first insert and wrong after the second. See why averages cannot be combined, and how to store them so they can."
topic: Materialized views
image:
  path: /assets/images/clickhouse-materialized-view-wrong-average-social.png
  width: 1200
  height: 630
  alt: "Your ClickHouse materialized view stores the wrong average"
book: clickhouse-real-time-analytics
---

A materialized view keeps the average fare per city ready for a dashboard. On test day it matches the raw table exactly. A week later it does not, and nobody has changed the SQL.

The view worked on test day because you made one insert.

## See it happen

```sql
CREATE TABLE fares (city String, fare Float64)
ENGINE = MergeTree ORDER BY city;

CREATE TABLE city_avg (city String, avg_fare Float64)
ENGINE = ReplacingMergeTree ORDER BY city;

CREATE MATERIALIZED VIEW city_avg_mv TO city_avg AS
SELECT city, avg(fare) AS avg_fare
FROM fares
GROUP BY city;

INSERT INTO fares VALUES ('Pune', 10), ('Pune', 10), ('Pune', 10), ('Pune', 10);
INSERT INTO fares VALUES ('Pune', 60);
```

Five fares, 100 in total, so the average is 20. Now ask the view's table:

| Query | Result |
| --- | --- |
| `avg(fare)` on the raw table | **20** |
| `avg(avg_fare)` on `city_avg` | 35 |
| `avg_fare` from `city_avg FINAL` | 60 |

## Why it goes wrong

A ClickHouse materialized view is not a saved query that refreshes. It acts [like a trigger](https://clickhouse.com/docs/use-cases/observability/clickstack/materialized_views): it runs on each block of new rows and never looks at the older ones.

![The first insert stores an average of 10 and the second stores 60, so the view's table has two averages and no way to combine them](/assets/images/clickhouse-materialized-view-wrong-average-diagram.png)

So the table holds two numbers, 10 and 60. Averaging them gives 35, because the four small fares now weigh the same as the one large fare. Keeping only the latest gives 60, which is just the last insert.

No query can repair this. To combine two averages you must know how many rows are behind each one, and that was thrown away.

## The fix: store the parts, not the answer

ClickHouse can save the unfinished calculation. For an average, that is the sum and the count. Use `avgState` to write it and `avgMerge` to finish it:

```sql
CREATE TABLE city_avg_ok
(
    city     String,
    avg_fare AggregateFunction(avg, Float64)
)
ENGINE = AggregatingMergeTree ORDER BY city;

CREATE MATERIALIZED VIEW city_avg_ok_mv TO city_avg_ok AS
SELECT city, avgState(fare) AS avg_fare
FROM fares
GROUP BY city;
```

After the same two inserts:

```sql
SELECT city, avgMerge(avg_fare) AS avg_fare
FROM city_avg_ok
GROUP BY city;
```

This returns **20**. Always keep the `GROUP BY` in that query. The table may still hold several rows per city that have not been merged yet.

A new view only sees rows inserted after it was created. Load the history yourself, once:

```sql
INSERT INTO city_avg_ok
SELECT city, avgState(fare) FROM fares GROUP BY city;
```

Do this while no new rows are arriving, or limit it to rows from before the view existed. Otherwise some rows are counted twice.

## Which functions are safe to store as plain numbers?

| Function | Can you combine stored results? |
| --- | --- |
| `sum`, `count` | Yes, by adding them |
| `min`, `max` | Yes, by taking the min or max again |
| `avg` | No. Store the state, or the sum and count |
| `uniq` | No. The same user can be in both blocks |
| `quantile`, median | No. Store the state |

## Check your own views

1. List your materialized views and look for `avg`, `uniq` or `quantile` without `State` at the end.
2. Compare one closed day in the view with the same day in the raw table.
3. Test with at least two inserts of different sizes. One insert proves nothing.
