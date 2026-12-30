---
title: "The days with no sales are missing from your average"
description: "A sales table has no row for a day when nothing was sold, so the average skips it. In this example that turns 6.9 units a day into 12. Here is how to put the empty days back."
topic: Time series
image:
  path: /assets/images/days-with-no-sales-missing-social.png
  width: 1200
  height: 630
  alt: "The days with no sales are missing from your average"
book: databricks-ai-bi
---

You want to know how many units of a product to keep in stock. The daily average says 12. You order for 12 a day, and the storeroom slowly fills up.

The average is correct, for the days on which something was sold.

## Seven days, four rows

```sql
CREATE OR REPLACE TEMP VIEW daily_sales AS
SELECT * FROM VALUES
  (DATE'2026-12-01', 12),
  (DATE'2026-12-02',  9),
  (DATE'2026-12-04', 15),
  (DATE'2026-12-07', 12)
  AS t(sale_date, units);

SELECT avg(units) FROM daily_sales;
```

The result is 12.0. It is 48 units divided by 4 rows.

The week had seven days, though. On three of them nobody bought the product, and a sales table doesn't record things that didn't happen. The real figure is 48 ÷ 7, which is 6.9.

## Put the empty days back

Start from a list of all days, and attach the sales to it:

```sql
WITH calendar AS (
  SELECT explode(sequence(DATE'2026-12-01', DATE'2026-12-07')) AS day
)
SELECT
  count(*)                               AS days,
  sum(coalesce(s.units, 0))              AS units,
  round(avg(coalesce(s.units, 0)), 1)    AS average_units
FROM calendar c
LEFT JOIN daily_sales s ON s.sale_date = c.day;
```

This returns 7 days, 48 units and 6.9.

Look at the `coalesce`. Without it, the empty days have a missing value, and `avg` [ignores missing values](https://spark.apache.org/docs/latest/sql-ref-null-semantics.html). You would get 12.0 again, from a query that looks as if it had solved the problem. I tried it, and it does.

## The filter that takes them away again

Now add a store and filter by it:

```sql
LEFT JOIN daily_sales s ON s.sale_date = c.day
WHERE s.store = 'S1'
```

The three empty days have no store, so the filter removes them. You are back to four rows. Put the condition in the join, and the days stay:

```sql
LEFT JOIN daily_sales s ON s.sale_date = c.day AND s.store = 'S1'
```

For many stores and products, build the full list first: every day × every store × every product that the store sells. The last part matters. A shop that doesn't sell umbrellas shouldn't have 365 days of zero umbrellas.

## Zero, or unknown?

Before you fill every gap with zero, ask why the row is missing:

| Reason | Fill with |
| --- | --- |
| Open, and nobody bought it | 0 |
| The shop was closed | Leave it out |
| It was out of stock | Unknown. People may have wanted it |
| The data didn't arrive | Unknown. Repair the load |

The third is the expensive one. If a product sold out on Wednesday, then zero sales on Thursday doesn't mean zero demand. If you count it as zero, you order less, and it sells out sooner next time.

So for stock decisions, keep a stock table next to the sales, and mark the days on which there was nothing to sell.

## Where else to look

The same gap affects more than averages:

- **"Compared with the day before."** `lag()` returns the previous **row**. For 4 December, it returned 2 December. After a gap, the comparison covers two or three days.
- **Seven-day averages** that count rows cover more than seven days.
- **Line charts** draw a straight line over the gap, and it looks as if something was sold.
- **Forecasts** learn that the product sells every day.

All of them are fixed by the same step: one row per day, with a clear reason for each zero. Do it once in the gold layer.

## Test it now

Pick your slowest product, and count its rows for last month. If there are fewer than the days in the month, look at the average that your team uses for it.

Popular products hide this problem, because they sell every day. The slow ones are where the stock piles up.
