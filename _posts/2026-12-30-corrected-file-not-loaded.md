---
title: "You corrected the file. Databricks still has the old numbers"
description: "A supplier sends the same file again with the right figures, and nothing changes in your table. Here is why ingestion skips it, and how to load corrections without counting a day twice."
topic: Data ingestion
image:
  path: /assets/images/corrected-file-not-loaded-social.png
  width: 1200
  height: 630
  alt: "You corrected the file. Databricks still has the old numbers"
book: databricks-data-engineer-associate
---

A shop sends the wrong sales figures for 14 December. The next day it corrects the file and uploads it again under the same name. Your ingestion job runs, reports success, and the table still shows the old numbers.

## What goes wrong

Incremental loading works by remembering which files it has already seen. That memory is what stops a file from being loaded twice. It is also what ignores your correction.

- **COPY INTO** skips a file it has already loaded, [even if the file has changed since](https://docs.databricks.com/aws/en/sql/language-manual/delta-copy-into).
- **Auto Loader** identifies a file [by its path](https://docs.databricks.com/aws/en/ingestion/cloud-object-storage/auto-loader/faq), and by default processes each path once.

Same name, same path, so there is nothing new to load.

## The switches that look right

Both tools have an option to load the file again. Both add rows. Neither removes the old ones.

| Option | What it does | What you must handle |
| --- | --- | --- |
| `COPY_OPTIONS ('force' = 'true')` | Loads files again, whether they were loaded or not | Every file in the folder comes in again |
| `cloudFiles.allowOverwrites` set to `true` | Processes a file again when it changes | The whole file comes in again, so duplicates are yours to remove |

Databricks recommends keeping the Auto Loader default and loading only files that never change.

## A better agreement: a new name for each version

Ask the sender to keep the first file and send the correction as a new one:

```text
sales_2026-12-14.csv
sales_2026-12-14_v2.csv
```

The second file has a new path, so either tool loads it without any special option. You also keep the original as evidence of what was sent.

Bronze stores both versions, along with the file name:

```python
from pyspark.sql import functions as F

bronze = (
    spark.readStream.format("cloudFiles")
    .option("cloudFiles.format", "csv")
    .option("cloudFiles.schemaLocation", "/Volumes/shop/ops/schemas/sales")
    .option("header", "true")
    .load("/Volumes/shop/landing/sales/")
    .select("*", F.col("_metadata.file_name").alias("source_file"))
)
```

From the file name, silver works out a `business_date` and a `file_version`, where a name without `_v` counts as version 1.

## Choose the newest file, not the newest row

This is the step where many pipelines go wrong. Suppose version 1 has three shops for 14 December, and version 2 has two:

| Shop | Version 1 | Version 2 |
| --- | --- | --- |
| S1 | 500 | 500 |
| S2 | 900 | 700 |
| S9 | 40 | not in the file |

S9 was a mistake, and the sender removed it. The right total is **1,200**.

If you keep the newest row for each shop, S9 has only one row, so it stays. The total is 1,240. Instead, keep every row that belongs to the newest file of the day:

```sql
SELECT business_date, sum(amount) AS sales
FROM (
  SELECT *
  FROM bronze_sales
  QUALIFY rank() OVER (
    PARTITION BY business_date ORDER BY file_version DESC
  ) = 1
)
GROUP BY business_date;
```

![Keeping the newest row per shop gives 1,240, but keeping the newest file gives the correct 1,200](/assets/images/corrected-file-not-loaded-diagram.png)

`rank()` gives all rows of the same file the same position, so the whole file is kept or dropped together. `row_number()` with the same window would keep a single row for the day.

This works when each file contains the complete day. If a correction holds only the changed rows, you need a `MERGE` on the key, and the sender must tell you about deletions.

## Check your own pipeline

1. Upload a test file, run the load, then change the file and run it again. Now you know what your pipeline does.
2. Look for `force` in your `COPY INTO` statements. A setting added for one emergency often stays.
3. Ask each supplier one question: when you correct a file, does it get a new name?

The third question costs nothing, and it prevents most of these cases.
