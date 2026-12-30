---
title: "Run yesterday's load twice. Do you get the same answer?"
description: "Retries, backfills and nervous colleagues all run a job again. If the job only appends, the second run doubles the day. Here are three ways to make a rerun safe, and what each one risks."
topic: Reliable loads
image:
  path: /assets/images/rerun-yesterdays-load-social.png
  width: 1200
  height: 630
  alt: "Run yesterday's load twice. Do you get the same answer?"
book: databricks-data-engineering
---

Here is a small test for any daily pipeline. Take yesterday's run, press **Run now** again, and compare the totals.

If they are the same, you can retry, backfill and recover at any hour without thinking. If they have doubled, the pipeline works only as long as nothing goes wrong.

## How the second run happens

Nobody plans to load a day twice. It happens like this:

- The write succeeded, a later step failed, and the retry started from the beginning.
- A supplier sent a corrected file, and you need that day again.
- Somebody wasn't sure whether the job had run, so they ran it.

With a plain `INSERT INTO`, each of these adds another copy of the day. No error appears. The revenue chart just has a very good Tuesday.

## Option 1: replace the day

If each run produces all the rows for one day, tell the table exactly that:

```sql
INSERT INTO TABLE sales.gold.daily_store_sales
REPLACE WHERE sale_date = :run_date
SELECT store_id, sale_date, sum(amount) AS revenue
FROM sales.silver.orders
WHERE sale_date = :run_date
GROUP BY store_id, sale_date;
```

Delta removes the rows that match the condition and adds the new ones in [a single atomic step](https://docs.databricks.com/aws/en/delta/selective-overwrite). A reader sees the old day or the new day, and never an empty one. The table doesn't need to be partitioned by `sale_date`.

There is also a safety check. If your query produces a row for a different date, the command fails and doesn't write it.

**The risk:** if the source is empty by mistake, the day can be replaced by nothing. Check that the source has rows before you run it.

## Option 2: replace the keys you have

`REPLACE USING` works from the incoming data. It replaces the rows whose key columns match, and leaves the rest alone:

```sql
INSERT INTO TABLE sales.gold.daily_store_sales
REPLACE USING (sale_date)
SELECT store_id, sale_date, revenue
FROM corrected_days;
```

This suits a backfill of three separate days, because you don't have to list them. It needs Databricks Runtime 16.3 or later. An empty source changes nothing, so it can't wipe a day by accident.

**The risk:** the other side of the same rule. If a corrected day should now have no rows, the old ones stay.

## Option 3: merge by key

When rows arrive one at a time and can change later, use `MERGE` on the business key. The second run finds the rows already there and updates them to the same values.

**The risk:** `MERGE` doesn't remove rows that have vanished from the source, unless you add a rule for it. Use it for things that change, such as orders. A summary table is easier to replace.

## Which one?

| Your run produces | Use |
| --- | --- |
| Every row for a known period | `REPLACE WHERE` |
| Every row for some periods, listed in the data | `REPLACE USING` |
| New and changed records | `MERGE` |
| Events that never change, loaded once each | `INSERT`, with something that remembers what was loaded, such as Auto Loader |

## One more thing to look for

Search your job for `current_date()`. A load that asks "what is today?" gives a different answer when you rerun it on Thursday for Tuesday.

Pass the date in as a parameter, as `:run_date` does above. A rerun then means "do Tuesday again", which is what the person pressing the button expects.

I checked the commands here against the documentation; I haven't run them on a workspace for this post. Your own test is better anyway: a copy of one table, one day, two runs.
