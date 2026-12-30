---
title: "You masked the email. Now the company has one customer"
description: "A column mask protects data and can change the results of a query without any error. Counts collapse and joins multiply. Here is a small test that shows both, and how to design a mask that doesn't."
topic: Column masks
image:
  path: /assets/images/masked-email-breaks-counts-social.png
  width: 1200
  height: 630
  alt: "You masked the email. Now the company has one customer"
book: databricks-unity-catalog
---

You add a mask to the email column, so that analysts see `***` where the address was. Security is happy. The next morning, the dashboard says that you have one customer.

The mask is working. It is doing exactly what you asked.

## The mask comes first

A column mask is a function that runs [when somebody queries the table](https://docs.databricks.com/aws/en/data-governance/unity-catalog/filters-and-masks/). The user never gets to see the values from before the mask. Neither do the parts of their query that count, group and join.

So this is a normal question with a strange answer:

```sql
SELECT count(DISTINCT email) FROM customers;
```

If every address becomes `***`, there is one distinct value.

## The join is worse

A wrong count is easy to notice. This isn't:

```sql
SELECT sum(o.amount)
FROM orders o
JOIN customers c ON c.email = o.email;
```

If both email columns are masked in the same way, every order matches every customer. I imitated this in Spark with three customers and four orders, by replacing the email with a fixed text:

| Email column | Customers counted | Rows after the join | Total amount |
| --- | --- | --- | --- |
| Not masked | 3 | 4 | 170 |
| Masked as `***` | 1 | 12 | 510 |
| Masked as a hash | 3 | 4 | 170 |

The revenue is three times too high, with no error. With 100,000 customers, the query would probably never finish.

And people with more rights see the correct number. So the same dashboard shows different totals to different people, and both have screenshots.

## Choose a mask for the question

Ask what the analyst needs from the column:

| They need | Give them |
| --- | --- |
| Nothing | Don't put the column in the table they use |
| To know if it is filled in | A fixed text such as `***` |
| A rough group | A part of the value, such as the email domain |
| To count or join | A stable replacement: a different code for each person, the same every time |

A hash looks like an easy way to do the last one, and it gave the right totals above. Be careful, though. Anyone who has a list of email addresses can hash them all and compare. A plain hash of an email isn't anonymous. Mixing in a secret value helps, if you can keep it secret.

## The better design

The real problem is that an email address is doing two jobs. It is personal data, and it is also the key.

Give each customer a meaningless `customer_id`, and use it for counting and joining everywhere. The email stays in one table, as a description. Then you can mask it as strictly as you like:

```sql
CREATE FUNCTION governance.policies.mask_email(email STRING)
RETURNS STRING
RETURN CASE
  WHEN is_account_group_member('customer-support') THEN email
  ELSE '***'
END;

ALTER TABLE sales.silver.customers
  ALTER COLUMN email SET MASK governance.policies.mask_email;
```

Nothing that counts or joins depends on the column any more.

## Before you switch it on

1. Search your queries, views and dashboards for joins, `GROUP BY` and `DISTINCT` on the column. Lineage in Unity Catalog helps you find them.
2. Run your five most important reports as a member of the masked group, and compare the totals. Testing as an admin proves nothing, because you see everything.
3. Check any job that reads the table and writes a copy. If it runs as a user who is masked, it will write `***` to the new table for ever.

The third is the only one that you can't undo by removing the mask. Check it first.
