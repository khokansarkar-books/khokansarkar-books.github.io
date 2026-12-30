---
title: "The notebook finished. The Fabric report still shows yesterday"
description: "A lakehouse table is updated, but a query through the SQL analytics endpoint returns old rows. Learn why the two can differ for a short time, and how to close the gap in a pipeline."
topic: Lakehouse
image:
  path: /assets/images/fabric-notebook-done-report-old-social.png
  width: 1200
  height: 630
  alt: "The notebook finished. The Fabric report still shows yesterday"
book: fabric-unified-analytics
---

The pipeline runs a notebook that updates a lakehouse table. The next activity runs a SQL query on that table and emails the total. Every step is green, and the total is yesterday's.

Run the same query five minutes later and it is right.

## Two ways into the same table

A lakehouse table is a set of Delta files in OneLake. You can reach it in two ways:

- **Spark**, in a notebook, reads the Delta files and their log directly.
- **The SQL analytics endpoint** answers T-SQL queries. It keeps its own description of each table, and a background process [updates that description from the Delta log](https://learn.microsoft.com/en-us/fabric/data-engineering/sql-analytics-endpoint-metadata-sync).

When the notebook ends, the files are ready. The endpoint may not know about them yet. Until it does, it returns the previous version of the table: complete, consistent and old.

Microsoft says the delay is [normally under a minute](https://learn.microsoft.com/en-us/fabric/data-engineering/sql-analytics-endpoint-performance), but it can be longer. A person rarely notices. A pipeline that asks two seconds later does.

## The wrong fix

The usual repair is a Wait activity: pause for two minutes, then query. It works until the day the sync takes three minutes, and on every other day it wastes time.

It also hides the assumption. The next person sees a Wait and does not know why it is there.

## The fix: ask for the sync

Fabric has a pipeline activity made for this, called [Refresh SQL analytics endpoint](https://learn.microsoft.com/en-us/fabric/data-factory/refresh-sql-endpoint-activity). Put it between the notebook and the query:

```text
Notebook  ->  Refresh SQL analytics endpoint  ->  Script (your query)
```

From code, call the REST API instead:

```text
POST https://api.fabric.microsoft.com/v1/workspaces/{workspaceId}/sqlEndpoints/{sqlEndpointId}/refreshMetadata
```

This can be a long-running operation. Wait for it to finish before you query, or you have only moved the problem.

Dataflow Gen2 is different. When it writes to a lakehouse, it refreshes the endpoint as part of its own run, unless somebody has turned that option off.

## Check which kind of sync you have

There is now a newer metadata sync, in which a query can trigger a refresh when it finds the table is out of date. New endpoints use it if the workspace setting is on. **Existing endpoints have to be upgraded separately**, so an older lakehouse can still behave the old way.

To see it, open the item details from the endpoint's header. If it says "Legacy", you have the older sync.

With the newer one, you can refresh a single table in T-SQL:

```sql
EXEC sys.sp_dw_refresh_ext_table "dbo.daily_sales";
```

## Prove the data is new

A refresh step makes old data unlikely. A check makes it visible. Before the email goes out, ask the endpoint for the newest date:

```sql
IF NOT EXISTS (
    SELECT 1
    FROM dbo.daily_sales
    WHERE sales_date = CAST(DATEADD(day, -1, GETDATE()) AS date)
)
    THROW 50001, 'daily_sales has no rows for yesterday.', 1;
```

The activity fails, and the wrong total is not sent. Fabric's clock runs in UTC, so adjust the date if your business day is not.

## Check your own pipelines

1. Look for a notebook or copy activity followed directly by a Script, a stored procedure or an export that reads the same lakehouse.
2. Look for Wait activities, and ask what each one is waiting for.
3. When a number looks old, run the same count in a notebook and through the endpoint. If they differ, it is the sync, not your code.
