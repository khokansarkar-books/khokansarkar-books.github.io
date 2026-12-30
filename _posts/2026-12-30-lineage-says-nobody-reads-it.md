---
title: "Lineage says nobody reads this table. Can you drop it?"
description: "An empty lineage graph means that Unity Catalog saw no readers. That isn't the same as no readers. Here is what it can't see, and a careful way to retire a table without a surprise."
topic: Lineage
image:
  path: /assets/images/lineage-says-nobody-reads-it-social.png
  width: 1200
  height: 630
  alt: "Lineage says nobody reads this table. Can you drop it?"
book: databricks-unity-catalog
---

You inherit a catalog with 4,000 tables, and somebody wants the storage bill to go down. You open a table that looks old. The lineage tab shows nothing downstream.

It is tempting to drop it. Wait a little, because "no readers seen" and "no readers" are different statements.

## What lineage can't show you

Unity Catalog collects lineage by itself when queries run, and it is very good. It also has [documented limits](https://docs.databricks.com/aws/en/data-governance/unity-catalog/data-lineage), and several of them make a busy table look quiet:

- **It was renamed.** Lineage doesn't follow a table, schema or catalog to its new name. A table renamed last week can look as if nobody has ever used it.
- **You aren't allowed to see the reader.** Objects that you have no access to appear as masked nodes. Something is there, and you can't tell what.
- **The reader is outside.** A tool that isn't registered in Unity Catalog doesn't appear as an object in the graph.
- **It is read by path.** Column lineage in Catalog Explorer isn't shown for code that uses a storage path in place of a table name.
- **It is rare.** The system tables keep about 13 months by default. A report that ran 14 months ago has left no trace there.

The last one catches annual jobs. The tax report and the yearly audit read tables that nobody else touches.

## Ask the system tables

The graph is good for exploring. For a decision, query the history:

```sql
SELECT
  entity_type,
  count(*)        AS reads,
  max(event_time) AS last_read
FROM system.access.table_lineage
WHERE source_table_full_name = 'sales.gold.region_summary'
GROUP BY entity_type
ORDER BY last_read DESC;
```

If `entity_type` is empty, the read didn't come from a job, notebook, dashboard or pipeline that the platform knows. Look at who ran it before you decide that it doesn't matter.

If the table was ever renamed, run the query for the old name too.

## Retire it in steps

Don't look for certainty. Make the mistake cheap instead:

**1. Say it.** Change the table comment to "Will be retired on 1 March. Contact the data team if you use this." People and tools that read descriptions will see it.

**2. Take away access.** Revoke `SELECT` from the groups that have it, and wait. If somebody needs the table, you will hear within a day, and one `GRANT` brings it back:

```sql
REVOKE SELECT ON TABLE sales.gold.region_summary FROM `analysts`;
```

Access can also come from a grant on the schema or the catalog. In that case, revoking it on the table changes nothing. Move the table to a schema that only your team can read. Remember that a move is a rename, so its lineage starts again. Save the results of your query first.

**3. Wait for a full cycle.** For most tables, that means the end of a month. For anything in finance, wait for the end of a quarter, and ask about the year end.

**4. Drop it.** With a managed table, you normally have seven more days to change your mind with `UNDROP`.

Step 2 is the real test. It asks the question of everyone at once, including the people whose tools lineage can't see.

## Start with the big ones

You don't have to do this 4,000 times. Sort the tables by size and take the first 20. They probably hold most of the bytes, and so most of the savings.

For the thousands of tiny ones, the cost isn't storage. It is people choosing the wrong table because five have similar names. A clear comment, or a separate schema for old tables, solves that without deleting anything.
