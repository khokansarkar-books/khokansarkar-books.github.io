---
title: "Who came third? SQL has three answers"
description: "Two sellers tie for second place. Ask SQL who came third and you get Chen, nobody or Dina, depending on one function name. Here is how to choose, and what to say in an interview."
topic: SQL and Spark
image:
  path: /assets/images/who-came-third-social.png
  width: 1200
  height: 630
  alt: "Who came third? SQL has three answers"
book: databricks-data-engineer-interview
---

"Show me the top sellers in each region." It is one of the most common SQL questions in an interview. Many candidates write a window function in two minutes and look relieved.

Then the interviewer changes the data so that two sellers have the same amount, and asks who came third.

## Try it

This runs as it is in Databricks SQL or Spark SQL:

```sql
CREATE OR REPLACE TEMP VIEW store_sales AS
SELECT * FROM VALUES
  ('North', 'Asha', 900), ('North', 'Ben', 700),
  ('North', 'Chen', 700), ('North', 'Dina', 400)
  AS t(region, seller, amount);

SELECT seller, amount,
  row_number() OVER (PARTITION BY region ORDER BY amount DESC, seller) AS row_num,
  rank()       OVER (PARTITION BY region ORDER BY amount DESC) AS rnk,
  dense_rank() OVER (PARTITION BY region ORDER BY amount DESC) AS dense_rnk
FROM store_sales
ORDER BY amount DESC, seller;
```

| Seller | Amount | `row_number` | `rank` | `dense_rank` |
| --- | --- | --- | --- | --- |
| Asha | 900 | 1 | 1 | 1 |
| Ben | 700 | 2 | 2 | 2 |
| Chen | 700 | 3 | 2 | 2 |
| Dina | 400 | 4 | 4 | 3 |

So who came third?

- `row_number` says **Chen**, who sold exactly as much as Ben.
- `rank` says **nobody**. Two people share second place, so the next one is fourth, as in a race.
- `dense_rank` says **Dina**. She has the third-highest amount.

None of these is a bug. They answer three different questions.

## The version that changes its mind

There is a worse problem hiding in `row_number`. Suppose you leave the seller's name out of the ordering:

```sql
row_number() OVER (PARTITION BY region ORDER BY amount DESC)
```

Ben and Chen are now equal in every way the query can see. One of them gets number 2, and nothing says which. In a small test, changing only the order of the input rows was enough to change the winner.

If you keep the top two for a bonus, Ben is paid on Monday and Chen on Tuesday, from the same sales. Nobody edited the query, so nobody knows where to look.

Always end the `ORDER BY` with something unique. Then the choice is at least the same every time.

## Pick the question first

| The business says | Use |
| --- | --- |
| "Exactly two rows for each region" | `row_number`, with a tie-breaker you can defend |
| "Everyone who finished in the top two places" | `rank` |
| "Everyone with one of the two highest amounts" | `dense_rank` |

In our data, the last two give the same three people for the top two. They separate at the top three: `rank` still returns three sellers, and `dense_rank` returns all four.

The tie-breaker is a business decision too. Sorting by name is stable, and it also means that Ben always beats Chen. For a bonus, "who reached the amount first" may be fairer. Ask.

## A 30-second answer

> "First I'd ask what should happen with ties. If I need exactly N rows, I use `row_number` with a unique tie-breaker, so the result doesn't change between runs. If tied people should all be included, I use `rank`, which leaves gaps after a tie. If the question is about the N highest values, I use `dense_rank`, which leaves no gaps."

## Follow-ups to expect

- **"Find the second-highest salary."** This is a question about values, so use `dense_rank() = 2`. With `row_number`, two people who share the top salary would take places 1 and 2, and you would return the highest salary again.
- **Can you put the function in `WHERE`?** No. `WHERE` runs before window functions. Put the query in a subquery and filter outside it, or use `QUALIFY` in Databricks SQL.
- **What about sellers with a missing amount?** Spark puts `NULL` last when you sort descending, but first when you sort ascending. If a missing value could win, say what you want with `NULLS LAST`.

## Check your own code

Search for `row_number()` and read each `ORDER BY`. If two rows could be equal on those columns, you have a result that can change without anyone changing the code. Add a unique column at the end.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HV2236TZ) helps other readers find it.*
