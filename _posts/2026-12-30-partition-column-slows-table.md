---
title: "The partition column that made your table slower"
description: "Partitioning a 300 GB table by store and day sounds sensible. It creates 219,000 folders of 1.4 MB each. Here is the arithmetic to do first, and what to use for most tables."
topic: Table layout
image:
  path: /assets/images/partition-column-slows-table-social.png
  width: 1200
  height: 630
  alt: "The partition column that made your table slower"
book: databricks-data-architect
---

"We always filter by store and date, so let's partition by store and date."

It is one of the most natural sentences in data architecture. For most tables it is also the wrong decision, and it is hard to undo later. You can find out which case you are in with one division.

## Do the arithmetic

Take a sales table with 300 GB of data, 200 stores and three years of history.

- Partitions: 200 stores × 1,095 days = **219,000**
- Data in each: 300 GB ÷ 219,000 = about **1.4 MB**

Databricks advises that each partition should hold [at least 1 GB](https://docs.databricks.com/aws/en/tables/partitions). This design misses that by a factor of about 700.

Now think about what a query does. "Revenue by product last quarter" has to open files from 200 stores on 90 days, which is 18,000 partitions, to read about 25 GB. Most of the effort goes on finding and opening small files.

The pain also grows. Every new store adds 365 small partitions a year.

## What the guidance says now

The same page is unusually direct about sizes:

| Table size | Advice |
| --- | --- |
| Under 1 TB | Don't partition |
| 1 TB to 100 TB | Use liquid clustering |
| Over 100 TB | Partitioning might help. Try liquid clustering first and measure |

Most tables in most companies are in the first row.

## Why teams still do it

On older systems, partitions were the only way to skip data. That experience is real, and it is where the habit comes from.

Delta tables work differently. They keep minimum and maximum values for columns in each file, so a query can skip files that can't contain what it needs. An unpartitioned table is also grouped by the time the data arrived, which already helps with "last week" and "last month".

## What to do instead

For a new table, name the columns that people filter by and let the platform arrange the files:

```sql
CREATE TABLE sales.silver.sales (
  sale_id   BIGINT,
  store_id  INT,
  sale_date DATE,
  amount    DECIMAL(12,2)
)
CLUSTER BY (store_id, sale_date);
```

The big difference for an architect isn't speed. It is that you can change your mind:

```sql
ALTER TABLE sales.silver.sales CLUSTER BY (sale_date, product_id);
```

New data follows the new keys, and no pipeline has to be rewritten. A partition column is a decision you make on day one, with the least information you will ever have. Clustering keys can follow the queries as you learn what people ask.

## When a partition still makes sense

Size isn't the only reason to partition. Some teams need to delete or replace whole blocks of data, or an outside tool expects a folder for each date. If that is your reason, write it down in the design, because "for performance" is what the next person will assume.

Then keep the number small. One date column, perhaps by month, is very different from a date multiplied by a store.

## Check the tables you have

`DESCRIBE DETAIL` shows `partitionColumns`, `numFiles` and `sizeInBytes` for a table. Divide the size by the number of files.

If the answer is a few megabytes, you have found a table that is spending its time opening files. Start with the one that your slowest dashboard reads, because that is where somebody will notice the improvement.
