---
title: "Why Snowflake COPY INTO skips an old file"
description: "You fix a load, run COPY INTO again, and an old file still does not arrive. Snowflake may have stopped knowing whether it was loaded. Here is the 64-day rule and a safe way round it."
topic: Data loading
image:
  path: /assets/images/copy-into-skips-old-files-social.png
  width: 1200
  height: 630
  alt: "Why Snowflake COPY INTO skips an old file"
book: snowflake-data-engineers
---

A file reached your stage in August, but a wrong path meant it was never loaded. In December you find the gap, correct the path and run the same `COPY INTO` as always. The file is still not loaded.

The file may be fine. Snowflake may simply not know whether it has seen it before.

## What Snowflake remembers

For each table, Snowflake keeps a record of the files loaded into it. That record is what lets you run `COPY INTO` repeatedly without loading a file twice. It [expires after 64 days](https://docs.snowflake.com/en/user-guide/data-load-considerations-load).

After that, the status of a file is unknown when all three of these are true:

- The file was last modified, or staged, more than 64 days ago.
- It was not loaded successfully in the last 64 days.
- The table's first load was more than 64 days ago.

By default, `COPY INTO` skips a file with an unknown status. Snowflake would rather leave a file out than load it twice. The August file meets all three conditions, so it is skipped.

A new table behaves differently. Its first load is recent, so old files load normally. That is why the same command can work in a test table and not in production.

## Two options, and their risk

| Option | What it does | Risk |
| --- | --- | --- |
| `LOAD_UNCERTAIN_FILES = TRUE` | Loads files with an unknown status, and still skips those it knows were loaded | Duplicates, if an unknown file was in fact loaded long ago |
| `FORCE = TRUE` | Loads every file and ignores the record | Duplicates of anything already loaded |

Start with the first one. Do not run either over a whole stage, because old files that did load would also have an unknown status.

## A safe way to load the missing file

First check whether the file is already in the table. This is easy if you store the file name with each row, which Snowflake offers as `METADATA$FILENAME`:

```sql
SELECT count(*)
FROM raw.orders
WHERE source_file = 'orders/2026-08-14.csv';
```

If the result is zero, load that one file by name:

```sql
COPY INTO raw.orders (order_id, ordered_on, amount, source_file)
FROM (
  SELECT $1, $2, $3, METADATA$FILENAME
  FROM @raw.landing
)
FILES = ('orders/2026-08-14.csv')
FILE_FORMAT = (TYPE = CSV SKIP_HEADER = 1)
LOAD_UNCERTAIN_FILES = TRUE;
```

`FILES` keeps the exception to one file. Then run the count again and compare it with the number of rows in the file.

The names here are examples. Compare the stored value with the output of `LIST @raw.landing` first, since the path in `source_file` must match exactly.

## Check your own loads

1. Add a `source_file` column to your raw tables if they have none. Without it, you cannot prove whether an old file was loaded.
2. Run `LIST` on your stage and look for files older than 64 days that are not in the table.
3. Alert on missing files each day. A gap found within 64 days needs no special option.
