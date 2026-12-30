---
title: "Your Fabric warehouse has a primary key, and duplicates"
description: "In a Fabric warehouse a primary key is a note, not a rule. The same load can run twice and nothing stops it. Here is a load pattern that is safe to repeat."
topic: Data warehouse
image:
  path: /assets/images/fabric-warehouse-primary-key-duplicates-social.png
  width: 1200
  height: 630
  alt: "Your Fabric warehouse has a primary key, and duplicates"
book: fabric-unified-analytics
---

A pipeline activity times out and Fabric runs it again. The next morning, sales for that day are exactly double.

You check the table. It has a primary key on `sale_id`. How can the same sale be there twice?

## The key is not enforced

In SQL Server, a second row with the same key is rejected. In a Fabric warehouse, the syntax itself tells you that it is not:

```sql
CREATE TABLE dbo.fact_sales
(
    sale_id    BIGINT         NOT NULL,
    sale_date  DATE           NOT NULL,
    store_id   INT            NOT NULL,
    amount     DECIMAL(10, 2) NOT NULL
);

ALTER TABLE dbo.fact_sales
ADD CONSTRAINT pk_fact_sales
PRIMARY KEY NONCLUSTERED (sale_id) NOT ENFORCED;
```

A primary key must be [declared as `NOT ENFORCED`](https://learn.microsoft.com/en-us/fabric/data-warehouse/table-constraints), and the same goes for unique and foreign keys. The constraint describes the table for people and tools. It does not check a single row.

So this load is only correct if it runs exactly once:

```sql
INSERT INTO dbo.fact_sales
SELECT sale_id, sale_date, store_id, amount
FROM staging.sales;
```

Retries, a manual re-run and a file that arrives twice all break it, and none of them produces an error.

## Make the load safe to repeat

Assume that every load will run twice one day. For daily data, replace the whole day inside one transaction:

```sql
BEGIN TRANSACTION;

DELETE FROM dbo.fact_sales
WHERE sale_date IN (SELECT sale_date FROM staging.sales);

INSERT INTO dbo.fact_sales
SELECT sale_id, sale_date, store_id, amount
FROM staging.sales;

COMMIT TRANSACTION;
```

Run it once or five times, and the result is the same. The transaction matters: readers never see the day while it is empty.

This assumes that staging holds **complete** days. If it can hold part of a day, the delete removes sales that are not coming back. In that case add only what is missing:

```sql
INSERT INTO dbo.fact_sales
SELECT s.sale_id, s.sale_date, s.store_id, s.amount
FROM staging.sales AS s
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.fact_sales AS f
    WHERE f.sale_id = s.sale_id
);
```

This version ignores corrections to sales that are already loaded, so choose with care.

## Check staging before you load

Neither pattern helps if staging itself contains the same sale twice. Stop there, before the target is touched:

```sql
IF EXISTS (
    SELECT sale_id
    FROM staging.sales
    GROUP BY sale_id
    HAVING COUNT(*) > 1
)
    THROW 50001, 'staging.sales contains duplicate sale_id values.', 1;
```

This is the check that an enforced key would have done for you.

## Which one to use

| Your staging data | Use |
| --- | --- |
| Complete days | Delete and insert in one transaction |
| New rows only, never corrected | Insert with `NOT EXISTS` |
| New rows and corrections | `MERGE`, or delete by `sale_id` and insert |

Keep the declared key as well. It tells the next developer what one row means. Just don't let it be your only protection.

## Check your own warehouse

1. Run the `GROUP BY ... HAVING` query on each table that has a declared key.
2. Do the same for foreign keys: count the fact rows whose store is missing from the store table.
3. In a development workspace, run last night's load a second time. If the row count changes, a retry will change it too.
