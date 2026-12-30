---
title: "You dropped the wrong table. You have seven days"
description: "One command brings a dropped table back in Unity Catalog, but not quite all of it. Here is what returns, what doesn't, and the mistake that makes recovery harder."
topic: Recovery
image:
  path: /assets/images/dropped-table-seven-days-social.png
  width: 1200
  height: 630
  alt: "You dropped the wrong table. You have seven days"
book: databricks-unity-catalog
---

You are cleaning up a schema. You have two windows open, and one of them is production. You press Enter in the wrong one.

Take a breath, and don't create anything. In Unity Catalog this is usually a two-minute problem.

## First, look

```sql
SHOW TABLES DROPPED IN sales.gold;
```

This lists the tables that you can still get back, with an ID for each one.

## Then bring it back

```sql
UNDROP TABLE sales.gold.daily_revenue;
```

By default, you can do this for [seven days after the drop](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-ddl-undrop-table). A catalog or schema owner can set a different period, so check what yours is before you need it.

## The mistake people make in a panic

The natural reaction is to run the pipeline again, so that the table exists and the dashboard works. Now there is a new table with the old name, and it has only today's data in it. `UNDROP` can't put the old one back while the name is taken.

It can still be fixed. Move the new one out of the way first:

```sql
ALTER TABLE sales.gold.daily_revenue RENAME TO sales.gold.daily_revenue_new;
UNDROP TABLE sales.gold.daily_revenue;
```

Then compare the two, and copy across anything that arrived in the meantime.

If a job drops and creates the table every night, there may be several dropped tables with the same name. In that case, restore the right one by its ID:

```sql
UNDROP TABLE WITH ID '<table-id-from-the-list>';
```

## What comes back, and what doesn't

| | After `UNDROP` |
| --- | --- |
| Rows, columns and table properties | Back |
| Grants on the table | Back |
| Owner | The previous owner |
| Primary and foreign keys | **Gone.** Add them again |

The keys are easy to forget, because nothing fails without them. On Databricks they are information for people and tools, and aren't enforced. But if your BI tool or Genie uses them to understand how tables join, it has now lost that. Keep the `ALTER TABLE ... ADD CONSTRAINT` statements in your repository.

Two kinds of table need extra care:

- **Materialized views and streaming tables** can come back only if they were made by a pipeline and that pipeline still exists. Don't delete the pipeline in the same clean-up.
- **External tables** also need your right to create external tables at that location.

## Who can do it at two in the morning?

The person on call may not be allowed to. The owner of the schema or the catalog can run `UNDROP`. So can the owner of the table, or someone with `MANAGE` on it, but they also need the right to create tables in that schema.

Find out now, and not during the incident. The best owner for a production schema is a group, because groups don't go on holiday.

## UNDROP isn't for bad data

A dropped table and a damaged table are different accidents:

- **The table is gone.** Use `UNDROP`.
- **The table is there with wrong rows**, after a bad `UPDATE` or `DELETE`. Use `RESTORE TABLE` with an earlier version.

Both have a time limit, and neither replaces a real copy of the data that you can't afford to lose.

## Practise once

```sql
CREATE TABLE sandbox.test.undrop_me AS SELECT 1 AS id;
DROP TABLE sandbox.test.undrop_me;
SHOW TABLES DROPPED IN sandbox.test;
UNDROP TABLE sandbox.test.undrop_me;
```

It takes a minute, and it shows whether your own account has the rights. I wrote these commands from the documentation and haven't run them on a workspace, so that minute is worth spending before you need them.

Better still, give people read-only access to production by default. The fastest recovery is a `DROP` that was refused.
