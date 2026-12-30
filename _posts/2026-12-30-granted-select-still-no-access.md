---
title: "You granted SELECT. They still can't read the table"
description: "The most common Unity Catalog support ticket has a short answer. Reading a table takes three privileges on three different objects. Here is how they fit together and how to grant them so the ticket doesn't come back."
topic: Permissions
image:
  path: /assets/images/granted-select-still-no-access-social.png
  width: 1200
  height: 630
  alt: "You granted SELECT. They still can't read the table"
book: databricks-unity-catalog
---

An analyst asks for access to one table. You run the grant and close the ticket:

```sql
GRANT SELECT ON TABLE sales.gold.daily_revenue TO `analysts`;
```

Ten minutes later the ticket is open again. "Still permission denied."

You check. The grant is there. Both of you are right.

## A key to the room, but not to the building

A table lives in a schema, and a schema lives in a catalog. `SELECT` lets someone read the table. It doesn't let them in through the two doors before it. For that, [they also need](https://docs.databricks.com/aws/en/data-governance/unity-catalog/access-control/permissions-concepts) `USE CATALOG` on the catalog and `USE SCHEMA` on the schema.

![To reach a table you need USE CATALOG on the catalog, USE SCHEMA on the schema and SELECT on the table](/assets/images/granted-select-still-no-access-diagram.png)

So the complete answer to the ticket is:

```sql
GRANT USE CATALOG ON CATALOG sales TO `analysts`;
GRANT USE SCHEMA  ON SCHEMA  sales.gold TO `analysts`;
GRANT SELECT      ON TABLE   sales.gold.daily_revenue TO `analysts`;
```

## Isn't that a security risk?

People sometimes hesitate at `USE CATALOG`, because it sounds like access to everything. By itself, it gives no data at all. Someone with `USE CATALOG` and `USE SCHEMA` but no `SELECT` still can't read a single row.

The doors are useful to you, too. The owner of a table may grant `SELECT` on it to anyone, perhaps without much thought. If that person has no `USE SCHEMA`, the grant does nothing. Whoever controls the schema has the last word.

## Grant higher up, where it is safe

Privileges flow down. `SELECT` on a schema covers every table in it, including the tables that you create next month:

```sql
GRANT USE SCHEMA, SELECT ON SCHEMA sales.gold TO `analysts`;
```

This is what stops the tickets. If your gold schema is meant for analysts, say so once at the level of the schema.

The same feature is a danger one level up. `SELECT` on the whole catalog includes the bronze schema, with its raw personal data, and any schema that somebody adds later. Ask yourself: "Would I be happy for this group to read a table that doesn't exist yet?" For gold, probably yes. For the catalog, probably not.

## Let people see what they can't read

Much of the confusion comes from people who don't know whether a table exists. `BROWSE` on a catalog lets them find tables and read their descriptions without seeing any data:

```sql
GRANT BROWSE ON CATALOG sales TO `account users`;
```

"Please give me the customer table" then becomes "please give me `sales.gold.customers`", and you can answer in one step. Check that your table names and comments contain nothing secret before you do this.

## Three checks when it still fails

1. **Who is asking?** A job often runs as a service principal, and not as the person who wrote it. The person may have access while the job has none.
2. **Which group?** Grant to account-level groups. Then check that the person is really in the group.
3. **What does the platform say?** Look at each level in turn:

```sql
SHOW GRANTS `analysts` ON CATALOG sales;
SHOW GRANTS `analysts` ON SCHEMA  sales.gold;
SHOW GRANTS `analysts` ON TABLE   sales.gold.daily_revenue;
```

If all three are there and a query returns no rows without an error, permission isn't the problem. Look for a row filter. That is a different ticket.
