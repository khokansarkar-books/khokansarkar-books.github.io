---
title: "The new column DuckDB never showed you"
description: "Read a folder of Parquet files and DuckDB takes the columns from the first one. A column added later is left out with no warning. Here is how to find it and fix it."
topic: Parquet files
image:
  path: /assets/images/duckdb-parquet-new-column-missing-social.png
  width: 1200
  height: 630
  alt: "The new column DuckDB never showed you"
book: duckdb-motherduck-analytics
---

In November the shop starts sending a `discount` column. The files arrive, the load runs and the row counts match. In January somebody asks why every discount is missing.

The data was in the files all along.

## See it happen

Create three monthly files. Only the last two have a discount:

```sql
COPY (SELECT 1 AS order_id, 100 AS amount)
  TO 'sales/2026-10.parquet';
COPY (SELECT 2 AS order_id, 200 AS amount, 20 AS discount)
  TO 'sales/2026-11.parquet';
COPY (SELECT 3 AS order_id, 300 AS amount, 30 AS discount)
  TO 'sales/2026-12.parquet';

SELECT * FROM read_parquet('sales/*.parquet');
```

Create the `sales` folder first. The query returns:

| order_id | amount |
| --- | --- |
| 1 | 100 |
| 2 | 200 |
| 3 | 300 |

Three files, three rows, no warning, and no `discount`.

## Why it is left out

By default DuckDB [takes the schema from the first file](https://duckdb.org/docs/2.0/data/multiple_files/combining_schemas.html) and matches the other files to it by column name. The October file is first in the folder, and it has two columns. Extra columns in later files are ignored.

The opposite case is loud. If the first file has a column that a later file lacks, the query stops with a schema mismatch error. So you hear about a column that was **removed**, but not about one that was **added**, and adding a column is what most suppliers do.

## The fix

```sql
SELECT *
FROM read_parquet('sales/*.parquet', union_by_name = true);
```

| order_id | amount | discount |
| --- | --- | --- |
| 1 | 100 | NULL |
| 2 | 200 | 20 |
| 3 | 300 | 30 |

DuckDB now collects the column names from every file and fills the gaps with `NULL`. The documentation warns that this uses more memory, so measure it on a folder with thousands of files.

## NULL now has two meanings

A missing discount in October means "we did not record it". In December it could mean "there was no discount". Keep the file name if the difference matters:

```sql
SELECT *
FROM read_parquet('sales/*.parquet',
                  union_by_name = true,
                  filename = true);
```

Do not turn those values into 0 without asking. An average over zeros is a different number.

## Find out when the files changed

This reads only the file descriptions, not the data. It lists each different set of columns and the first file that has it:

```sql
WITH files AS (
  SELECT file_name, list_sort(list(name)) AS cols
  FROM parquet_schema('sales/*.parquet')
  WHERE type IS NOT NULL
  GROUP BY file_name
)
SELECT cols, count(*) AS files, min(file_name) AS first_file
FROM files
GROUP BY cols
ORDER BY first_file;
```

| cols | files | first_file |
| --- | --- | --- |
| [amount, order_id] | 1 | sales/2026-10.parquet |
| [amount, discount, order_id] | 2 | sales/2026-11.parquet |

More than one row means the layout has changed. Run it before a load and you will know on the first day, not in January.

## Check your own loads

1. Run the query above on each folder you read with `*`.
2. Decide what should happen when a column appears: accept it, or stop the load and ask.
3. Add a file with an extra column to a test folder, and confirm that your pipeline notices.
