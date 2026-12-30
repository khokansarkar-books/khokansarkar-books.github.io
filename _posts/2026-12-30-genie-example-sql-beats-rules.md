---
title: "Don't tell Genie the rule. Show it the query"
description: "When Genie gets an answer wrong, most people add another sentence to the instructions. After fifty sentences it gets worse. Here is what to add instead, and in which order."
topic: Genie Agents
image:
  path: /assets/images/genie-example-sql-beats-rules-social.png
  width: 1200
  height: 630
  alt: "Don't tell Genie the rule. Show it the query"
book: databricks-genie-ontology
---

Genie forgets to leave out cancelled orders. So you add a sentence: "Always exclude cancelled orders when calculating revenue." It helps.

Next week it gets the financial year wrong, and you add another. Then one about refunds, one about the northern region, and one about rounding. A few months later there are fifty sentences. Two of them disagree, and Genie has started to ignore some.

You are writing a manual. What it needs is examples.

## Why sentences are weak

"Exclude cancelled orders" sounds clear. But is it `status = 'cancelled'`, or `status = 'CANCELED'`, or `cancelled_at IS NOT NULL`? And what about an order that was partly cancelled?

You know the answer. The sentence doesn't contain it, so Genie still has to guess the part that matters.

A query has no such gaps. It names the table, the column, the value and the join.

The Databricks guidance is clear about this as well: prefer SQL, and use [text instructions as a last resort](https://docs.databricks.com/aws/en/genie/best-practices), for things that SQL can't express.

## Which tool for which problem

**1. A business word with a fixed meaning: a SQL expression.** Define the word once, with its formula:

```sql
-- Net revenue
SUM(CASE WHEN orders.cancelled_at IS NULL THEN orders.amount ELSE 0 END)
```

Now "net revenue by region" and "net revenue last month" use the same rule, and Genie builds the rest.

**2. A question with a difficult shape: an example query.** Some questions need several steps that nobody could guess from the tables. Save the question and its query together:

```sql
-- Question: Which customers ordered last year but not this year?
SELECT c.customer_name
FROM sales.gold.customers c
WHERE EXISTS (
    SELECT 1 FROM sales.gold.orders o
    WHERE o.customer_id = c.customer_id
      AND year(o.order_date) = year(current_date()) - 1)
  AND NOT EXISTS (
    SELECT 1 FROM sales.gold.orders o
    WHERE o.customer_id = c.customer_id
      AND year(o.order_date) = year(current_date()));
```

Genie learns the pattern, and it can use it for "ordered in spring but not in summer".

**3. Everything else: text.** This is right for things such as "Answer in short sentences" or "If someone asks about salaries, tell them to contact HR".

## Fix the tables first

Many instructions exist only to explain a bad table. "Use `amt_2`, not `amt`" is a sign that `amt` shouldn't be there.

So before you write anything:

- **Give it fewer tables.** Databricks suggests five or fewer to start with, although many more are allowed. Each extra table is another way to be wrong.
- **Hide columns** that nobody should use.
- **Join in advance** if two tables are always used together.
- **Write comments** on the columns that remain, with the unit and the possible values.

A good table needs no instruction. That work also helps every person who uses it, and not just Genie.

## Clean up what you have

Take your list of sentences and sort them:

| The sentence | Move it to |
| --- | --- |
| Explains a formula | A SQL expression |
| Explains how to answer one type of question | An example query |
| Explains a column | The column's comment |
| Warns about a column | Remove the column |
| Repeats another one | Delete it |
| Disagrees with another one | Ask the owner, then delete one |
| Is about tone or format | Keep it |

Expect only a few sentences to survive. That is a good sign.

## Don't make a change without a test

Each correction can break something that worked. Before you tidy up, collect 15 or 20 questions with known answers and save them as a benchmark. Run it before and after.

If the score stays the same with ten sentences in place of fifty, you have made your agent easier to maintain at no cost. If it goes down, you know which change to look at, because you made them one at a time.
