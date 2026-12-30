---
title: "A primary key that accepts duplicates, and the word that makes it risky"
description: "Databricks does not enforce primary keys. That is easy to live with, until someone adds RELY to make queries faster. Here is what changes, and the check to put in place first."
topic: Data modelling
image:
  path: /assets/images/primary-key-accepts-duplicates-social.png
  width: 1200
  height: 630
  alt: "A primary key that accepts duplicates, and the word that makes it risky"
book: databricks-data-architect-interview
---

"We have a primary key on that table, so there can't be duplicates."

On most transactional databases that is true. On Databricks it is closer to a comment. In an architect interview, the follow-up is usually: "So why would you declare one at all?"

## What is enforced, and what is not

| Constraint | Does Databricks reject bad rows? |
| --- | --- |
| `NOT NULL` | Yes |
| `CHECK` | Yes |
| `PRIMARY KEY` | No |
| `FOREIGN KEY` | No |
| `UNIQUE` (Public Preview) | No |

The last three are [informational](https://docs.databricks.com/aws/en/tables/constraints). You can declare a primary key, insert the same key twice, and nothing complains.

They still earn their place. A declared key tells people and tools which column identifies a row and how tables join. That is worth having, and without `RELY`, a wrong key does not change how your queries run.

## Then someone adds RELY

```sql
ALTER TABLE shop.gold.stores
  ADD CONSTRAINT stores_pk PRIMARY KEY (store_id) RELY;
```

`RELY` is a promise to the query optimizer: this key really is unique, so plan around it. In return it can [skip work](https://docs.databricks.com/aws/en/sql/user/queries/query-optimization-constraints), such as a `DISTINCT` on the key, or a join that adds nothing to the result.

That is a real gain when a reporting tool writes the SQL and joins every table whether it needs it or not.

But look at what happens if the promise is false. Say `stores` holds four rows, with IDs 1, 2, 2 and 3:

```sql
SELECT DISTINCT store_id FROM shop.gold.stores;
```

| | Rows returned |
| --- | --- |
| `DISTINCT` runs | 3 |
| `DISTINCT` is skipped, because the key is trusted | 4 |

You wrote `DISTINCT` and duplicates can come back. No error, and nothing odd in the SQL. The documentation says plainly that relying on a constraint that isn't satisfied can give incorrect results.

It is also hard to reproduce. These rewrites need a pro or serverless SQL warehouse, or serverless compute. The same query on a classic warehouse can give a different answer, and two people will argue about which one is broken.

## The design decision

The question isn't "keys or no keys?" It is "who proves the key is unique, and when?"

| Situation | Declare the key? | Add `RELY`? |
| --- | --- | --- |
| The load guarantees one row per key, and a test checks it | Yes | Yes |
| You believe it is unique, but nothing checks | Yes | Not yet |
| You know there are duplicates | Fix the data first | No |

The test is short. Run it after each load, and fail the job if it returns a row:

```sql
SELECT store_id, count(*) AS copies
FROM shop.gold.stores
GROUP BY store_id
HAVING count(*) > 1;
```

Where you run it matters as much as what it says. A check that runs after the table is published tells you about wrong answers that people have already seen. Load into a staging table, test there, then publish.

## What to say in the interview

> "Primary and foreign keys on Databricks are informational, so I don't count on them for quality. I declare them because they document the model for people and tools. I add `RELY` only where the pipeline proves uniqueness before publishing, because the optimizer will trust it, and a false key can change results without an error."

## Follow-ups to expect

- **Who is allowed to add `RELY`?** Treat it like a change to the pipeline: in code, with a review, next to the test that supports it.
- **What if a duplicate gets in anyway?** Drop the constraint first, so that queries stop trusting it. Then clean the data, and add the constraint back.
- **Does a foreign key stop orphan rows?** No. That needs its own check.

## Check your own tables

List the tables where somebody has used `RELY`. For each one, find the test that proves the key. If you can't find it, you have a promise that nobody is keeping.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HTC3R7JG) helps other readers find it.*
