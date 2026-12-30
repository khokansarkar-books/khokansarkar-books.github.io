---
title: "Your stores average 34% margin. The company makes 20%"
description: "Averaging percentages gives a kiosk the same weight as a flagship store. Here is the difference in one small table, and how to define a ratio once so that no dashboard can get it wrong."
topic: Metrics
image:
  path: /assets/images/average-of-averages-margin-social.png
  width: 1200
  height: 630
  alt: "Your stores average 34% margin. The company makes 20%"
book: databricks-ai-bi
---

Two dashboards show the margin for the same three stores in the same month. One says 34.3% and the other 20.4%. Both read the same table, and neither has a bug that you can point at.

One of them would lead you to a very bad decision.

## Three stores

```sql
CREATE OR REPLACE TEMP VIEW store_sales AS
SELECT * FROM VALUES
  ('Flagship', 900000, 162000),
  ('Airport',   60000,  24000),
  ('Kiosk',     40000,  18000)
  AS t(store, revenue, margin);

SELECT
  round(avg(100 * margin / revenue), 1)      AS average_of_stores,
  round(100 * sum(margin) / sum(revenue), 1) AS company_margin
FROM store_sales;
```

| Store | Revenue | Margin | Margin % |
| --- | --- | --- | --- |
| Flagship | 900,000 | 162,000 | 18.0% |
| Airport | 60,000 | 24,000 | 40.0% |
| Kiosk | 40,000 | 18,000 | 45.0% |
| **Average of the percentages** | | | **34.3%** |
| **Total margin ÷ total revenue** | 1,000,000 | 204,000 | **20.4%** |

I ran the query in Spark and got both numbers from the same three rows.

The first one treats every store as equal, so a kiosk with 4% of the revenue counts as much as the flagship with 90%. The second one answers the question that people usually mean: of each 100 we sold, how much did we keep?

## How it gets into a dashboard

Nobody writes `avg(margin_percent)` because they believe in it. It happens in two steps:

1. Someone builds a table with one row for each store and day, and adds a helpful `margin_percent` column.
2. Someone else puts that column on a chart. The tool asks how to combine the rows and offers "average".

By then, the revenue that was needed for the right answer may not even be in the table.

The same thing happens with conversion rate, average order value, stockout rate and cost per customer. If the name contains "rate", "per" or "%", be careful.

## The rule

> Add up the top. Add up the bottom. Divide last.

That works for one store, a region or the whole company, for a day or a year. So store the parts, `margin` and `revenue`, and don't store the percentage.

## Define it in one place

A rule that every analyst has to remember will be forgotten. In Databricks, a metric view keeps the formula next to the data:

```sql
CREATE VIEW retail.gold.store_metrics
WITH METRICS
LANGUAGE YAML
AS $$
version: 1.1
source: retail.gold.store_sales
fields:
  - name: store
    expr: store
measures:
  - name: revenue
    expr: SUM(revenue)
  - name: margin_rate
    expr: SUM(margin) / SUM(revenue)
$$;
```

People then ask for [the measure](https://docs.databricks.com/aws/en/uc-semantics/metric-views/basic-modeling) and choose how to group it:

```sql
SELECT store, MEASURE(margin_rate) FROM retail.gold.store_metrics GROUP BY store;
SELECT MEASURE(margin_rate) FROM retail.gold.store_metrics;
```

The division is done after the grouping each time, so the second query gives the company figure. There is no `margin_percent` column to average by mistake.

I haven't run the metric view on a workspace for this post. The arithmetic above is what it has to reproduce, so use those three rows as your test.

## When the simple average is right

Sometimes you do want each store to count once. "What does a typical store manager achieve?" is a fair question, and the kiosk's manager is a person too.

Then say so in the name: "Average store margin (each store counts equally)". The number is fine. It was the label that made it wrong.

## A quick check for your dashboards

Find a chart that shows a percentage as a total. Work out the same figure from the raw sums. If they differ, look at which one was in last month's board report.
