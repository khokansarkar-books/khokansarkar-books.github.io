---
title: "Three claims, no shared details, one fraud ring"
description: "The first claim and the third have nothing in common, except the one in between. Here is how to follow the links in plain SQL, and the mistake that makes the query run for ever."
topic: Graphs in SQL
image:
  path: /assets/images/fraud-ring-recursive-sql-social.png
  width: 1200
  height: 630
  alt: "Three claims, no shared details, one fraud ring"
book: databricks-genie-ontology
---

An insurance team checks each new claim against the old ones: same phone, same bank account, same garage. Claim C1 and claim C3 share nothing, so both are paid.

Look at claim C2. It has the phone number of C1 and the bank account of C3.

![Claim C1 shares a phone with C2, and C2 shares a bank account with C3, so all three are connected](/assets/images/fraud-ring-recursive-sql-diagram.png)

No pair of claims shows the full picture. You have to follow the links.

## The data

Store the details with one row for each fact. New types of detail then need no new columns:

```sql
CREATE OR REPLACE TEMP VIEW claim_details AS
SELECT * FROM VALUES
  ('C1', 'phone',  '555-0101'), ('C1', 'garage', 'G7'),
  ('C2', 'phone',  '555-0101'), ('C2', 'bank',   'B-22'),
  ('C3', 'bank',   'B-22'),     ('C3', 'phone',  '555-0142'),
  ('C4', 'garage', 'G9'),       ('C5', 'phone',  '555-0199')
  AS t(claim_id, kind, value);
```

Two claims are linked if they share a value of the same kind:

```sql
CREATE OR REPLACE TEMP VIEW links AS
SELECT DISTINCT a.claim_id AS from_claim, b.claim_id AS to_claim
FROM claim_details a
JOIN claim_details b
  ON a.kind = b.kind AND a.value = b.value AND a.claim_id <> b.claim_id;
```

This gives C1–C2 and C2–C3, in both directions.

## Follow the links

A recursive query starts at one claim, finds its neighbours, then their neighbours, and so on. This was my first version:

```sql
WITH RECURSIVE ring(claim_id) AS (
  SELECT 'C1'
  UNION ALL
  SELECT l.to_claim
  FROM ring r JOIN links l ON l.from_claim = r.claim_id
)
SELECT DISTINCT claim_id FROM ring;
```

It failed after a million rows with `RECURSION_ROW_LIMIT_EXCEEDED`. Databricks documents [the same limit](https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-qry-select-cte). From C1 it goes to C2, from C2 back to C1, and round again. Links go both ways, so every link is already a circle.

The `DISTINCT` doesn't help. It runs at the end, and there is no end.

## Remember where you have been

Carry the path along, and don't visit a claim twice:

```sql
WITH RECURSIVE ring(claim_id, path) AS (
  SELECT 'C1', array('C1')
  UNION ALL
  SELECT l.to_claim, array_append(r.path, l.to_claim)
  FROM ring r JOIN links l ON l.from_claim = r.claim_id
  WHERE NOT array_contains(r.path, l.to_claim)
)
SELECT
  claim_id,
  min(size(path) - 1)                          AS steps,
  min_by(array_join(path, ' > '), size(path))  AS route
FROM ring
GROUP BY claim_id
ORDER BY steps;
```

| claim_id | steps | route |
| --- | --- | --- |
| C1 | 0 | C1 |
| C2 | 1 | C1 > C2 |
| C3 | 2 | C1 > C2 > C3 |

I ran both versions in Spark 4.3. C4 and C5 are correctly left out.

The route is worth more than it seems. An investigator can't act on "C3 is suspicious". They can act on "C3 is connected to C1 through C2, by a phone and a bank account".

## The phone number that connects everyone

On real data, something strange will happen: thousands of claims form one enormous ring. Usually the cause is a value that isn't personal at all:

- the phone number `000-0000`
- the bank account of a large car-hire company
- the garage that half of the town uses

Count how many claims have each value before you link them, and leave out the ones that are too common:

```sql
SELECT kind, value, count(DISTINCT claim_id) AS claims
FROM claim_details
GROUP BY kind, value
ORDER BY claims DESC;
```

Think about strength as well. A shared bank account means a lot, and a shared garage means very little. Start with the strong kinds only.

## When SQL is no longer enough

Remembering the path means following every possible route. In a tightly connected group, the number of routes explodes. So limit the steps. Three or four are normally enough, because a connection over ten steps tells you nothing.

If you need to group all claims at once, and not just explore from one, use a tool that is made for graphs. The `links` table you have built is the input that it needs, so nothing is wasted.

## And be fair

A ring is a reason to look, and not proof of fraud. Families share phones. Flatmates share addresses. Let the query choose which claims a person reads first, and let the person decide.
