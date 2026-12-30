---
title: "Six customers on the dashboard, three in the shop"
description: "A daily summary table is fast and correct, until someone adds up the days. Here is which numbers survive that and which do not, and how an architect designs for it."
topic: Data modelling
image:
  path: /assets/images/distinct-counts-do-not-add-up-social.png
  width: 1200
  height: 630
  alt: "Six customers on the dashboard, three in the shop"
book: databricks-data-architect-interview
---

Finance opens the sales dashboard and picks three days. It shows 6 customers. The shop's own system says 3.

Every table is correct and every job is green. The mistake is in the design, and architect interviews often go looking for it: "Your summary table is right for each day. Is it right for the month?"

## Three days of sales

| Day | Customer | Revenue | Margin |
| --- | --- | --- | --- |
| 1 Dec | A | 100 | 20 |
| 1 Dec | B | 50 | 10 |
| 2 Dec | A | 30 | 3 |
| 2 Dec | C | 20 | 2 |
| 3 Dec | A | 200 | 60 |
| 3 Dec | B | 100 | 10 |

To keep the dashboard quick, a job stores one row for each day:

| Day | Customers | Revenue | Margin rate |
| --- | --- | --- | --- |
| 1 Dec | 2 | 150 | 20.0% |
| 2 Dec | 2 | 50 | 10.0% |
| 3 Dec | 2 | 300 | 23.3% |

Now someone selects all three days, and the dashboard combines the rows:

| Measure | From the summary | From the sales |
| --- | --- | --- |
| Revenue | 500 | 500 |
| Customers | 6 | **3** |
| Margin rate | 17.8% | **21.0%** |

## Why only revenue survives

**Revenue adds up.** Each sale belongs to one day, so the days can be summed.

**Customers do not.** Customer A came on all three days and is counted three times. Once you store the number 2, you no longer know who the two were.

**Rates do not average.** The average treats 2 December, with 50 of revenue, as equal to 3 December, with 300. The right way is total margin divided by total revenue: 105 / 500.

So sort your measures before you design the table:

| Type | Examples | Can you combine stored results? |
| --- | --- | --- |
| Adds up | Revenue, units, number of orders | Yes, sum them |
| Ratio | Margin rate, average order value | Store both parts, divide at the end |
| Distinct | Customers, active users | No, go back to the detail |

## Three designs

1. **One summary for each question.** Daily, weekly and monthly customer tables, each calculated from the sales. Fast and correct, but every new filter needs another table.
2. **Calculate from the detail each time.** Always right, and simple to explain. On a well laid out table it is often fast enough, so measure it before you build anything else.
3. **Define the measure once and let the engine do the grouping.** On Databricks this is a metric view:

```sql
CREATE VIEW shop.gold.sales_metrics
WITH METRICS LANGUAGE YAML AS $$
version: 1.1
source: shop.gold.sales
fields:
  - name: sale_date
    expr: sale_date
measures:
  - name: customers
    expr: COUNT(DISTINCT customer_id)
  - name: margin_rate
    expr: SUM(margin) / SUM(revenue)
$$;

SELECT MEASURE(customers), MEASURE(margin_rate)
FROM shop.gold.sales_metrics
WHERE sale_date BETWEEN '2026-12-01' AND '2026-12-03';
```

The view stores the formula, not the result. Ask for one day or for three, and the measure is calculated from the sales of exactly that period. Add fields such as region or product, and people can group by those too. Databricks gives [ratios and distinct counts](https://learn.microsoft.com/azure/databricks/metric-views) as the reason to use one instead of a standard view. In older definitions, `fields` is called `dimensions`. Both work.

## What to say in the interview

> "I'd ask how people will filter and group it. Sums can be stored by day and added up. Ratios need both parts stored. Distinct counts can't be rebuilt from daily totals, so I'd calculate them from the detail, through one shared definition. I'd add a stored summary only where we've measured that we need the speed, and I'd label the level it is valid for."

A good follow-up to expect: "The distinct count is too slow on two billion rows. Now what?" Ask whether the number must be exact. `approx_count_distinct` is much cheaper, and for a trend line a small error is usually fine. For an invoice it is not.

## Check your own dashboards

Pick one tile that shows customers, users or a percentage. Compare one day with the source, then compare a whole month. If the day matches and the month does not, you have found this problem.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HTC3R7JG) helps other readers find it.*
