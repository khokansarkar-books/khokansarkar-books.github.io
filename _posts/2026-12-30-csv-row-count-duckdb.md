---
title: "One CSV, three row counts in DuckDB"
description: "Skip the bad lines in a CSV and DuckDB can report 6 rows, 5 rows or 4 rows from the same file. Here is why, and how to load it so nothing disappears quietly."
topic: CSV loading
image:
  path: /assets/images/csv-row-count-duckdb-social.png
  width: 1200
  height: 630
  alt: "One CSV, three row counts in DuckDB"
book: duckdb-motherduck-analytics
---

A CSV file fails to load, so you add `ignore_errors = true` and it works. That option skips the lines DuckDB cannot read. It does not tell you how many it skipped, and a row count will not always tell you either.

## See it happen

Save this as `orders.csv`. Order 3 has no usable amount, and order 5 has its date in another format.

```text
order_id,ordered_on,amount
1,2026-12-01,120.00
2,2026-12-01,80.00
3,2026-12-02,n/a
4,2026-12-02,45.50
5,31/12/2026,60.00
6,2026-12-03,15.00
```

Now read it with the types you want and bad lines ignored:

```sql
SELECT count(*)
FROM read_csv('orders.csv',
  columns = {'order_id': 'INTEGER', 'ordered_on': 'DATE',
             'amount': 'DECIMAL(10,2)'},
  ignore_errors = true);
```

I ran three queries over that same `read_csv` call in DuckDB 2.0.1:

| Query | Rows used |
| --- | --- |
| `SELECT count(*)` | 6 |
| `SELECT count(*), sum(amount)` | 5 |
| `CREATE TABLE ... AS SELECT *` | 4 |

## Why the number changes

DuckDB reads only the columns a query needs. A value that is never converted can never fail to convert, so its line counts as good. The DuckDB documentation describes this effect of [projection pushdown on faulty files](https://duckdb.org/docs/current/data/csv/reading_faulty_csv_files.html).

`count(*)` needs no column, so all six lines pass. Adding `sum(amount)` converts the amounts, and order 3 drops out. Loading every column also converts the dates, and order 5 goes too.

So the usual check, counting the rows in the file and comparing, can be misleading. The count says 6, the table has 4, and no error appears.

## The fix: keep the rejected lines

Use `store_rejects` in place of `ignore_errors`. It still skips bad lines, but it records each one in a temporary table called `reject_errors`.

```sql
CREATE TABLE orders AS
SELECT *
FROM read_csv('orders.csv',
  columns = {'order_id': 'INTEGER', 'ordered_on': 'DATE',
             'amount': 'DECIMAL(10,2)'},
  store_rejects = true);

SELECT line, column_name, error_type, csv_line
FROM reject_errors;
```

| line | column_name | error_type | csv_line |
| --- | --- | --- | --- |
| 4 | amount | CAST | 3,2026-12-02,n/a |
| 6 | ordered_on | CAST | 5,31/12/2026,60.00 |

Line numbers include the header, so order 3 is on line 4. A line with two errors gets two entries, so count distinct lines, not entries.

## Stop the load when too much is rejected

Run this straight after the load. It fails the script if any line was rejected:

```sql
SELECT CASE WHEN count(DISTINCT line) > 0
  THEN error(count(DISTINCT line) || ' lines rejected. See reject_errors.')
END
FROM reject_errors;
```

Change the `0` if a few bad lines are acceptable. The table is temporary, so copy the rows somewhere permanent if you need them after the session ends.

## Check your own loads

1. Search your code for `ignore_errors`. Each use is a place where rows can vanish.
2. Compare the file with the **loaded table**, not with a `count(*)` over the file reader.
3. Add one bad line to a test file and confirm that your script stops.
