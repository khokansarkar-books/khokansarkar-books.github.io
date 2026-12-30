---
title: "One timestamp column makes Snowflake pay for every AI call again"
description: "You classify reviews with AI in a dynamic table and add a column for when it happened. That column can turn 50 AI calls into 200,000. Here is the cause and the fix."
topic: AI cost
image:
  path: /assets/images/ai-dynamic-table-full-refresh-social.png
  width: 1200
  height: 630
  alt: "One timestamp column makes Snowflake pay for every AI call again"
book: snowflake-cortex-ai-agents
---

You have 20,000 customer reviews, and about 50 new ones arrive each day. You put an AI function in a dynamic table, so each new review gets a topic. It works on the first day.

Then you look at the AI cost, and it looks as if you classify every review again and again. You may be doing just that.

## The table

```sql
CREATE OR REPLACE DYNAMIC TABLE review_topics
  TARGET_LAG = '1 hour'
  WAREHOUSE = ai_wh
AS
SELECT
  review_id,
  AI_CLASSIFY(review_text,
    ['delivery', 'quality', 'price', 'other']
  ):labels[0]::STRING AS topic,
  CURRENT_TIMESTAMP() AS classified_at
FROM reviews;
```

It looks harmless. The problem is the last column.

## What goes wrong

A dynamic table can refresh in two main ways. An **incremental** refresh works only on the rows that changed. A **full** refresh works out the whole table again.

`CURRENT_TIMESTAMP()` gives a different answer each time it runs, so Snowflake cannot treat old rows as finished. In the `SELECT` list, it [rules out an incremental refresh](https://docs.snowflake.com/en/user-guide/dynamic-tables-supported-queries). If you did not ask for a mode, Snowflake uses a full refresh and carries on.

For ordinary SQL, that means a slower refresh. With an AI function in the query, it means a new AI call for every row.

Say the 50 reviews arrive in ten different hours of the day:

| Refresh | AI calls in a day |
| --- | --- |
| Incremental | 50 |
| Full, ten times | 200,000 or more |

The results look the same, so no test will catch it. Only the bill is different.

## Find out which one you have

```sql
SHOW DYNAMIC TABLES LIKE 'review_topics';
```

Look at [`refresh_mode` and `refresh_mode_reason`](https://docs.snowflake.com/en/sql-reference/sql/show-dynamic-tables). If the first says `FULL`, the second usually tells you why.

## The fix

Make two changes. First, ask for the mode you want:

```sql
REFRESH_MODE = INCREMENTAL
```

With this line, the table above cannot be created at all. That is what you want. An error today is better than a surprise at the end of the month.

Then replace the timestamp. Snowflake can record [when each row was last committed](https://docs.snowflake.com/en/user-guide/data-engineering/row-timestamps), and that value stays the same between refreshes:

```sql
ALTER TABLE reviews SET ROW_TIMESTAMP = TRUE;

CREATE OR REPLACE DYNAMIC TABLE review_topics
  TARGET_LAG = '1 hour'
  WAREHOUSE = ai_wh
  REFRESH_MODE = INCREMENTAL
AS
SELECT
  review_id,
  AI_CLASSIFY(review_text,
    ['delivery', 'quality', 'price', 'other']
  ):labels[0]::STRING AS topic,
  METADATA$ROW_LAST_COMMIT_TIME AS review_saved_at
FROM reviews;
```

I changed the column name because the meaning changed. It now says when the **review** was saved, not when the AI read it. Reviews that were there before you turned the setting on will show `NULL`.

## Three more ways to pay twice

**Creating the table again.** `CREATE OR REPLACE` starts from nothing, so all 20,000 reviews go through the AI once more. Test a new version on a small copy first.

**An AI function in the wrong place.** For an incremental refresh, AI functions are supported in the `SELECT` list only. Do not put one in `WHERE`, `GROUP BY` or `QUALIFY`. Work out the topic in one table, and filter on it in the next.

**Rows that change for no reason.** If a job updates every review each night, every review counts as changed. Update only the rows that are really different.

If you want full control over when a row is processed, Snowflake recommends a custom incremental dynamic table for AI functions. There you write the `INSERT` or `MERGE` yourself.

## Check your own tables

1. Run `SHOW DYNAMIC TABLES` and find every table with an AI function and `FULL` in `refresh_mode`.
2. Add `REFRESH_MODE = INCREMENTAL` to each AI table, so a later edit cannot change the mode quietly.
3. Add one row to the source, let the table refresh, and check that the AI cost is for one row.
