---
title: "Your Databricks job cost report counts some DBUs four times"
description: "Joining the billing table to the jobs table looks simple, and it can multiply the cost of every job you ever renamed. Here are four mistakes in one small query, and a version that adds up."
topic: Cost monitoring
image:
  path: /assets/images/job-cost-report-wrong-social.png
  width: 1200
  height: 630
  alt: "Your Databricks job cost report counts some DBUs four times"
book: databricks-data-engineer-professional
---

Someone asks which jobs cost the most. Databricks records usage in one system table and job names in another, so you join them:

```sql
SELECT j.name, sum(u.usage_quantity) AS dbus
FROM system.billing.usage u
JOIN system.lakeflow.jobs j
  ON u.usage_metadata.job_id = j.job_id
GROUP BY j.name;
```

It runs, and it gives a neat list. I built two small tables with the same structure to test it. The true usage was 15 DBUs, and this query reported **60**.

## Mistake 1: the jobs table keeps history

[`system.lakeflow.jobs`](https://docs.databricks.com/aws/en/admin/system-tables/jobs) doesn't have one row for each job. It gets a new row each time a job changes. A job that was renamed twice has three rows, so its usage is counted three times, under three names.

Take the latest row for each job before you join.

## Mistake 2: a job ID isn't unique

Job IDs are unique only within one workspace. The system table covers all the workspaces of your account in a region, so job 77 can be a sales load in one and an HR export in another. In my test, each of the two jobs received the other one's DBUs as well.

Always join on `workspace_id` **and** `job_id`.

## Mistake 3: removing the corrections

The usage table has a `record_type` column. When Databricks corrects a record, it [adds rows](https://docs.databricks.com/aws/en/admin/system-tables/billing) and doesn't change the old one:

| record_type | usage_quantity |
| --- | --- |
| ORIGINAL | 10 |
| RETRACTION | -10 |
| RESTATEMENT | 6 |

The correct usage is 6. It looks tidy to filter for `ORIGINAL`, but then you report 10. Don't filter. Add up all three, and the corrections take care of themselves.

## Mistake 4: using one price for all days

Prices change. The price table has a start and an end time for each price, and the end is empty for the one that is valid now. If you join on the product name alone, each usage row is multiplied by every price it ever had.

## A query that adds up

```sql
WITH latest_jobs AS (
  SELECT workspace_id, job_id, name
  FROM system.lakeflow.jobs
  QUALIFY row_number() OVER (
    PARTITION BY workspace_id, job_id ORDER BY change_time DESC
  ) = 1
)
SELECT
  u.workspace_id,
  u.usage_metadata.job_id AS job_id,
  j.name,
  sum(u.usage_quantity) AS dbus,
  sum(u.usage_quantity * p.pricing.default) AS list_cost_usd
FROM system.billing.usage u
JOIN system.billing.list_prices p
  ON  p.cloud = u.cloud
  AND p.sku_name = u.sku_name
  AND p.currency_code = 'USD'
  AND u.usage_start_time >= p.price_start_time
  AND (p.price_end_time IS NULL OR u.usage_start_time < p.price_end_time)
LEFT JOIN latest_jobs j
  ON  j.workspace_id = u.workspace_id
  AND j.job_id = u.usage_metadata.job_id
WHERE u.billing_origin_product = 'JOBS'
  AND u.usage_date >= current_date() - INTERVAL 30 DAYS
GROUP BY u.workspace_id, u.usage_metadata.job_id, j.name
ORDER BY list_cost_usd DESC;
```

The `LEFT JOIN` is on purpose. If a job has no row in the jobs table, its cost still appears, only without a name. An inner join would hide it.

I tested the logic on small tables with open-source Spark, where it returned the correct 15 DBUs. I haven't run it on a live account, so do the check below before you share the numbers.

## What the number doesn't include

- **It uses list prices.** Your contract may have a discount, so use it to compare jobs, not to predict the invoice.
- **It misses jobs on all-purpose compute.** Their usage has no job ID, so they aren't in this list. That is often the most interesting finding: those jobs can usually move to jobs compute.
- **It doesn't include your cloud bill.** For classic compute, your cloud provider charges for the virtual machines and storage separately.

## One check before you share it

Compare the total with the same table without any join:

```sql
SELECT sum(usage_quantity) AS dbus
FROM system.billing.usage
WHERE billing_origin_product = 'JOBS'
  AND usage_date >= current_date() - INTERVAL 30 DAYS;
```

The two DBU totals should match. If yours is higher, a join is repeating rows. If it is lower, a join is losing them.

This check works for any report that joins facts to a lookup table. Add up the facts first, and make sure that no join changes the answer.
