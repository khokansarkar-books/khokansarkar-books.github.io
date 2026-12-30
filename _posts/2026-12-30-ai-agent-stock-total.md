---
title: "Your AI agent added up the stock and got it three times too high"
description: "The SQL is valid, the data is right and the answer is wrong. Some numbers must never be added across days. Here is how to tell your semantic view, so the agent cannot get it wrong."
topic: Semantic views
image:
  path: /assets/images/ai-agent-stock-total-social.png
  width: 1200
  height: 630
  alt: "Your AI agent added up the stock and got it three times too high"
book: snowflake-cortex-ai-agents
---

A store manager asks your new agent: "How many units did we have in stock this week?" The agent writes clean SQL, runs it and answers **168**.

There were 55. Nobody notices until someone walks into the stockroom.

## Why it happens

A stock table usually has one row for each store and each day:

| store | 1 Dec | 2 Dec | 3 Dec |
| --- | --- | --- | --- |
| A | 40 | 35 | 30 |
| B | 20 | 18 | 25 |

The agent sees a column called `quantity` and a question that starts with "how many". So it writes `SUM(quantity)`, which is 168. But that counts the same box once for every day it sat on the shelf.

You can add stock across **stores**, because a box is in only one store. You cannot add it across **days**. The right answer is the last day: 30 + 25 = 55.

With three days, the answer is about three times too high. With a month, it is about thirty times.

Bank balances, open tickets, staff numbers and active subscriptions all work this way. They are often called semi-additive measures.

## A better prompt is not the fix

You could add "never sum stock over time" to the agent's instructions. It will often work. But the agent has to remember the rule in every question, and you have to remember it in every agent.

The rule belongs to the metric. Put it there.

## Put the rule in the semantic view

```sql
CREATE OR REPLACE SEMANTIC VIEW stock_sv
  TABLES (
    stock AS stock_daily
      PRIMARY KEY (store_id, snapshot_date)
  )
  DIMENSIONS (
    stock.store_id AS store_id,
    stock.snapshot_date AS snapshot_date
  )
  METRICS (
    stock.units_on_hand
      NON ADDITIVE BY (stock.snapshot_date)
      AS SUM(quantity)
      COMMENT = 'Units in stock on the last day of the period'
  );
```

[`NON ADDITIVE BY`](https://docs.snowflake.com/en/sql-reference/sql/create-semantic-view) tells Snowflake not to add this metric across dates. It sorts by the date and uses the last one. Stores still add up as normal.

```sql
SELECT *
FROM SEMANTIC_VIEW(
  stock_sv
  METRICS stock.units_on_hand
);
```

This should return 55. Now the agent only has to choose the right metric. It no longer has to know how stock works.

Write the comment with care too. The agent reads it, and "on the last day of the period" also helps it explain the answer.

## The trap: a store that did not report

Suppose store B sends no data on 3 December. What is the stock now?

- **Use the last date in the table:** only store A has a row, so the answer is 30. Store B has disappeared.
- **Use the last date of each store:** 30 from A and 18 from B, so 48. One of the numbers is a day old.

Neither is wrong, but they answer different questions. In plain SQL, the choice is one line:

```sql
SELECT SUM(quantity) AS units_on_hand
FROM (
  SELECT store_id, snapshot_date, quantity
  FROM stock_daily
  QUALIFY snapshot_date = MAX(snapshot_date)
          OVER (PARTITION BY store_id)
);
```

Remove `PARTITION BY store_id` to use one date for all stores.

Delete a row from a test table and see which answer your semantic view gives. Better still, make every store send a row each day, even when nothing changed. Then the question never comes up.

## Test it like a manager

Ask your agent these, and work out the answers yourself first:

1. "How much stock do we have?"
2. "How much stock did we have last week?"
3. "What was our **average** stock last week?" This one does need every day, so the metric above cannot answer it. For our table, the daily totals are 60, 53 and 55, and the average is 56. Add a separate metric if people ask for it.
4. "How much stock did we **sell**?" This should come from sales, not from stock.

## Check your own metrics

1. List every metric in your semantic view that is a level and not a flow: stock, balance, headcount, anything "open" or "active".
2. For each one, ask for a single day and then for a month. If the month is about 30 times bigger, you have found the problem.
3. Fix the metric, not the prompt.
