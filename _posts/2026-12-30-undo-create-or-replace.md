---
title: "You ran CREATE OR REPLACE on the wrong table"
description: "The table still exists, but your data is gone and Time Travel on it does not help. The old table is still there under the same name. Here is how to bring it back safely."
topic: Time Travel
image:
  path: /assets/images/undo-create-or-replace-social.png
  width: 1200
  height: 630
  alt: "You ran CREATE OR REPLACE on the wrong table"
book: snowflake-data-engineers
---

You meant to run the script in development. The worksheet was still pointing at production. `CREATE OR REPLACE TABLE orders` finished in under a second, and `orders` is now empty.

Stop, and do not run the script again. You can probably get everything back in two commands.

## Why the usual Time Travel query fails

After a bad `DELETE`, you can query the table as it was before the statement. So this is the natural first try:

```sql
SELECT count(*) FROM orders
  AT (OFFSET => -60 * 10);
```

It does not bring your rows back. `orders` is now a **new table**, and ten minutes ago that table did not exist.

`CREATE OR REPLACE` drops the old table and creates another with the same name. The old one is not destroyed. It is [kept in Time Travel](https://docs.snowflake.com/en/sql-reference/sql/create-table) like any other dropped table, but a new table is now using its name.

## The fix: move the new one away, then undrop

`UNDROP TABLE` fails while another table has the name. So rename that one first:

```sql
ALTER TABLE orders RENAME TO orders_wrong;
UNDROP TABLE orders;

SELECT count(*) FROM orders;
```

Rename the wrong table, do not drop it. If you drop it, it becomes the most recently dropped `orders`, and `UNDROP` will bring back the wrong one.

A pipeline may also have loaded new rows into the wrong table before you noticed. They are safe in `orders_wrong`, and you can copy them across.

## If the script ran twice

Now there are two dropped tables called `orders`: the real one, and the empty one from the first run. `UNDROP` returns the latest, which is the empty one.

Look at them all first:

```sql
SHOW TABLES HISTORY LIKE 'orders';
```

Each version has its own row, with `created_on`, `dropped_on` and a row count. Your real table is the one with the old creation date.

Then repeat the same two steps until you reach it:

```sql
ALTER TABLE orders RENAME TO orders_wrong_2;
UNDROP TABLE orders;
```

You can also [restore a table by its ID](https://docs.snowflake.com/en/sql-reference/sql/undrop-table), which is easier if there are many versions. The ID is in the `TABLES` view in Account Usage, but new entries take time to appear there.

## How long you have

| Table | Time to undrop it |
| --- | --- |
| Permanent, default setting | 1 day |
| Permanent, Enterprise Edition or higher | Up to 90 days, if you set it |
| Transient or temporary | 1 day at most |
| Any table with retention set to 0 | None |

These are the [Time Travel limits](https://docs.snowflake.com/en/user-guide/data-time-travel). Check yours today, not on the day you need it:

```sql
SHOW PARAMETERS LIKE 'DATA_RETENTION_TIME_IN_DAYS' IN TABLE orders;
```

## What else to check afterwards

- **Streams.** Replacing a table makes the streams on it stale. Check each one, and be ready to recreate it.
- **Grants.** The new table did not get the old one's explicit grants, unless the script used `COPY GRANTS`. Run `SHOW GRANTS ON TABLE orders` after the restore, and test with a normal user's role.
- **Tables built from it.** Anything that refreshed in between may have read an empty table. Run those jobs again.

## Make it harder to do again

1. For a script that sets up tables, use `CREATE TABLE IF NOT EXISTS`. Running it twice does no harm.
2. To change the columns of a table, use `CREATE OR ALTER TABLE`. It keeps the data where it can, but dropping a column still loses that column.
3. Use full names, such as `dev.sales.orders`. A script with a short name goes wherever the worksheet is pointing.
4. Do not give your everyday role ownership of production tables.
5. Practise the recovery once on a test table. It takes two minutes, and you will be calmer when it matters.
