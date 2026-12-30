---
title: "A 5-second query that costs 13 times what it should"
description: "A small query runs every two minutes on the smallest warehouse. It needs 1 credit a day and uses 13. Here is where the rest goes, and why a shorter auto-suspend hardly helps."
topic: Cost control
image:
  path: /assets/images/five-second-query-warehouse-cost-social.png
  width: 1200
  height: 630
  alt: "A 5-second query that costs 13 times what it should"
book: snowflake-data-engineers
---

A dashboard needs fresh numbers, so you schedule a query every two minutes. It takes five seconds on an X-Small warehouse, the cheapest there is. What could it cost?

More than you would guess, because you pay for the time the warehouse is **on**, not the time the query runs.

## Do the sum

An X-Small standard warehouse uses 1 credit an hour. The query runs 30 times an hour for five seconds. That is 150 seconds of work an hour, or one hour a day: **1 credit a day**.

Now add what happens around each run. Suppose `AUTO_SUSPEND` is 60 seconds:

1. The query wakes the warehouse and runs for 5 seconds.
2. The warehouse waits 60 seconds for more work, then suspends.
3. Just under a minute later, the next run wakes it again.

Each run keeps the warehouse on for about 65 seconds. Over a day that is 13 hours: **13 credits**, for one credit of work.

![Each two-minute cycle has 5 seconds of work, 60 seconds idle and 55 seconds off](/assets/images/five-second-query-warehouse-cost-diagram.png)

## Why a shorter auto-suspend hardly helps

The obvious idea is to suspend sooner. But Snowflake bills [at least 60 seconds each time a warehouse starts](https://docs.snowflake.com/en/user-guide/warehouses-overview). So a run of 5 seconds is billed as 60, however fast you suspend.

| Setup | On per hour | Credits a day |
| --- | --- | --- |
| `AUTO_SUSPEND = 600`, the default in `CREATE WAREHOUSE` | 60 minutes | 24 |
| `AUTO_SUSPEND = 60` | about 33 minutes | about 13 |
| `AUTO_SUSPEND = 30` | billed as 30 minutes | about 12 |
| `AUTO_SUSPEND = 60`, one run every 15 minutes | about 4 minutes | about 1.7 |

Going from 600 to 60 saves almost half. Going from 60 to 30 saves very little. Running the query less often saves the most.

These are estimates for one query on its own. Snowflake checks for idle warehouses [about every 30 seconds](https://docs.snowflake.com/en/sql-reference/sql/create-warehouse), so real times will be slightly longer.

## Three ways to fix it

**Ask how fresh the data must be.** This is the cheapest fix, and it needs no code. If people open the dashboard twice a day, a run every 15 minutes is generous.

**Share a warehouse that is already on.** If another job keeps a warehouse busy all day, five more seconds of work there adds almost nothing. Ten small jobs with ten warehouses pay for ten idle periods.

**Run small jobs together.** Five jobs that start at the same time share one start and one idle period. Spread over the hour, they pay for five.

Do not make the warehouse bigger. The query might finish in three seconds, but each size up doubles the price of the 60 idle ones.

## Find your idle warehouses

Snowflake records the credits each warehouse used, and the credits that went to queries. The difference is idle time:

```sql
SELECT
  warehouse_name,
  ROUND(SUM(credits_used_compute), 1) AS used,
  ROUND(SUM(credits_attributed_compute_queries), 1) AS for_queries,
  ROUND(100 * (1 - SUM(credits_attributed_compute_queries)
    / NULLIF(SUM(credits_used_compute), 0))) AS idle_pct
FROM snowflake.account_usage.warehouse_metering_history
WHERE start_time >= DATEADD(day, -14, CURRENT_DATE())
  AND start_time < CURRENT_DATE()
GROUP BY warehouse_name
ORDER BY used DESC;
```

Your role needs access to the `SNOWFLAKE` database. The query column can be [up to six hours behind](https://docs.snowflake.com/en/sql-reference/account-usage/warehouse_metering_history), so this leaves out today. It is also empty for adaptive warehouses.

Our example would show about 92% idle. Some idle time is normal, and it keeps data cached for the next query. Look first at warehouses with a high percentage **and** a high number of credits. Fixing 90% of nothing saves nothing.

## Check your own account

1. Run the query above and pick the top three.
2. For each one, find the job that wakes it most often.
3. Ask the owner how fresh the data must be, then change the schedule before you change the warehouse.
