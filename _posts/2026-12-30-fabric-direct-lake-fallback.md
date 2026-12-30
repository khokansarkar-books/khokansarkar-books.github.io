---
title: "It says Direct Lake. Is your report using it?"
description: "A Direct Lake model can switch to DirectQuery without a message, and the only sign is a slow report. Learn what causes the switch and how to find the table responsible."
topic: Power BI
image:
  path: /assets/images/fabric-direct-lake-fallback-social.png
  width: 1200
  height: 630
  alt: "It says Direct Lake. Is your report using it?"
book: fabric-unified-analytics
---

The report was fast in the demo. Now each click takes several seconds. The model still says Direct Lake, the data is about the same size, and nobody has touched the measures.

What changed is that a colleague added row-level security to one table in the warehouse.

## The quiet switch

A Direct Lake model reads Delta files from OneLake into memory, without a scheduled import. That is where the speed comes from.

There are two kinds, and the difference matters here:

- **Direct Lake on SQL** uses the SQL analytics endpoint. If it cannot load a table directly, it [falls back to DirectQuery](https://learn.microsoft.com/en-us/fabric/fundamentals/direct-lake-how-it-works) and sends a SQL query instead.
- **Direct Lake on OneLake** does not have this fallback. If something is not supported, you get an error.

With the first kind and its default setting, the numbers stay right and the report still works. It is only slower, so the change is easy to miss.

## What causes it

These are the usual reasons for Direct Lake on SQL:

| Cause | Typical story |
| --- | --- |
| Row-level security, object-level security or data masking defined in SQL | A security change in the warehouse |
| The table is really a SQL view | Somebody replaced a table with a view |
| Too many rows, files or row groups for the capacity | Many small loads, or a smaller SKU |
| The model was not refreshed after the table changed | A new table, or refresh turned off |

A single table over the size limits is enough to affect the whole model, not only the visuals that use that table.

## Find the table

Open the model in DAX query view and run:

```text
EVALUATE TABLETRAITS()
```

Look at the `DirectLakeFallbackInfo` column. `None` means that the table is in Direct Lake mode. Anything else is the reason for the fallback, one row for each table.

## Make it loud while you develop

The model has a property called **Direct Lake behavior**:

| Value | What happens |
| --- | --- |
| Automatic | Falls back without a message. This is the default |
| DirectLakeOnly | The query fails if Direct Lake is not possible |
| DirectQueryOnly | Always uses DirectQuery |

Set it to `DirectLakeOnly` in development. A problem then shows up as an error in front of you, not as a slow report in front of the finance team.

In production, `Automatic` is usually the better choice, because a slow report is better than a broken one. Use `DirectQueryOnly` once, on purpose, to measure how slow the fallback would be.

## Fix the cause

1. **Security.** Define row-level security in the semantic model, not in the SQL endpoint, if people reach the data only through reports. If they also query with SQL, consider OneLake security with a Direct Lake on OneLake model.
2. **Views.** Save the result as a table, and point the model at that table.
3. **Files.** Compact the table regularly with `OPTIMIZE`, so that many small loads do not leave thousands of small files.
4. **Refresh.** Refresh the model after you create or change a table. For Direct Lake this is normally quick, because it updates references and does not copy the data.

Moving security is a design decision, not a performance setting. Check who can reach the tables by another route before you remove a rule.

## Check your own models

1. Find out which kind of Direct Lake each model uses.
2. Run `TABLETRAITS()` on each Direct Lake on SQL model and note any table that is not `None`.
3. Run it again after each release of the warehouse. The change that causes a fallback is often made by another team.
