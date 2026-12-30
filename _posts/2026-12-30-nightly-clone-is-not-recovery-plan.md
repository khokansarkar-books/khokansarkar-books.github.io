---
title: "A nightly copy is not a disaster recovery plan"
description: "A deep clone to a second region is cheap to set up and easy to trust. It can still lose almost a day of data, and it copies your mistakes too. Four questions to ask before you rely on it."
topic: Disaster recovery
image:
  path: /assets/images/nightly-clone-is-not-recovery-plan-social.png
  width: 1200
  height: 630
  alt: "A nightly copy is not a disaster recovery plan"
book: databricks-data-architect
---

"What happens if we lose the region?"

"We're fine. Every table is cloned to the second region at two in the morning."

It is a good start. Deep clones copy the data as well as the metadata, and after the first run [each sync adds only what has changed](https://docs.databricks.com/aws/en/delta/clone), so they are cheap to keep up to date. But the sentence "we're fine" contains four questions, and the clone answers only part of one.

## 1. How much can we lose?

The copy contains the table as it was when the clone started. If it starts at 02:00 and the region fails at 01:50 the next night, you lose 23 hours and 50 minutes of data.

So the honest promise for a nightly clone is "up to a day". For a monthly finance report, that may be perfectly acceptable. For orders, ask the people who take them.

If the answer has to be smaller, run the clone more often for the tables that need it. You don't have to treat every table in the same way, and the bill will be kinder if you don't.

## 2. How long until people can work?

Data in the second region isn't a working platform. Someone also needs:

- a workspace, with compute that is allowed to start
- the catalogs, schemas and grants
- jobs, pipelines and dashboards
- secrets and connections, and network access to the sources
- a way to tell users and applications to go to the new address

A clone brings the table and leaves nearly all of this behind. It doesn't even bring everything about the table: descriptions, history and Unity Catalog tags aren't copied. If your access policies depend on tags, a recovered table may have no protection until the tags are back.

This is the strongest practical argument for keeping your platform in Terraform and bundles. Rebuilding from code takes an afternoon. Rebuilding from memory takes a week, during the worst week of the year.

## 3. What if the disaster is us?

Losing a region is rare. A bad deployment that overwrites a column with zeros isn't.

If that happens at 23:00, the clone at 02:00 faithfully copies the zeros. Now both regions agree, and both are wrong.

Protection against mistakes needs older versions, not more places. Use Delta time travel for recent errors, and set its retention to match how long it really takes you to notice. Remember that a clone has its own history. You can't travel back on the copy to a version that existed only on the source.

For data that you could never rebuild, keep a separate dated copy as well, for example one each month.

## 4. Has anyone tried it?

This is the question that decides whether the other three matter.

Pick one important table and one report. On a quiet morning, pretend the main region is gone. Bring the report up in the second region, and write down two numbers: how old the data was, and how long it took.

The first attempt usually fails on something small, such as an expired password, a missing grant or a hard-coded address. Those are the best failures you will ever have, because nobody was waiting.

## Write it on one page

| Data | We can lose | Back within | Method | Last tested |
| --- | --- | --- | --- | --- |
| Orders | 1 hour | 4 hours | Hourly clone, workspace from code | |
| Finance marts | 1 day | 2 days | Nightly clone, workspace from code | |
| Web logs | Everything | 1 week | None. Reload from the source | |

The numbers are examples. The last row matters as much as the first: deciding that some data doesn't need protection is what pays for the data that does.

And if the last column is empty, you have a copy. The plan starts when there is a date in it.
