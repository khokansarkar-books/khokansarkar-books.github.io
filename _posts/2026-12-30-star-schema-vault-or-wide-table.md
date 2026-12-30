---
title: "Star schema, Data Vault or one wide table? Ask who will change it"
description: "Arguments about data models usually compare query speed. A better question is what will change next year, and who will have to do the work. Three small examples that make the choice clearer."
topic: Data modelling
image:
  path: /assets/images/star-schema-vault-or-wide-table-social.png
  width: 1200
  height: 630
  alt: "Star schema, Data Vault or one wide table? Ask who will change it"
book: databricks-data-architect
---

Ask three architects how to model the gold layer and you may get three answers. Each of them has seen their choice work.

They are usually all right, about different companies. The models differ less in what they can answer than in what happens when something changes. So before you compare them, write down three changes that you expect next year, and walk each one through.

## Change 1: a product moves to another category

Headphones move from "Audio" to "Accessories" on 1 March.

- **One wide table.** The category is written on every sales row. To correct history, you rewrite millions of rows. To keep history, you do nothing, and last year's rows say "Audio". Either is fine if you chose it. The trouble starts when half of the table has been rewritten.
- **Star schema.** You change one row in the product dimension, or add a new version of it if you want reports to show the category as it was at the time.
- **Data Vault.** You add a row to the product's satellite. Nothing is overwritten. Somebody still has to decide which version the reports show, in the layer above.

If descriptions change often and people compare years, a wide table alone will hurt.

## Change 2: you buy another company

Its customers have their own numbers, and some of them are also your customers.

- **One wide table.** You need a new version of the whole load.
- **Star schema.** You must agree on one customer dimension before anything can be loaded properly. That is the right work to do, and it can take months.
- **Data Vault.** You load the new source next to the old one and connect the customers as you find the matches. This is what the model was made for.

If you add source systems every year and must show where each value came from, Data Vault earns its extra tables. If you have three sources and expect three next year, you will pay for that flexibility and not use it.

## Change 3: a new team wants the numbers

Marketing would like to combine sales with campaign data.

- **One wide table.** It was built for one report. Marketing asks for four more columns, then finance for six. A year later it has 300 columns and nobody dares to remove any.
- **Star schema.** Marketing adds its own fact table and uses the product, store and date dimensions that already exist. Its totals agree with yours, because the dimensions are the same.
- **Data Vault.** The data is there, but the many small tables aren't meant for analysts. You build a star schema or a wide table on top.

This is why a star schema is still the usual answer for the layer that people query.

## You don't have to choose one

Many platforms end up like this:

| Layer | Model | Why |
| --- | --- | --- |
| Silver | Tables close to the source, or Data Vault if you have many sources | Keeps history and origin |
| Gold | Star schema | Shared by many teams |
| For one heavy dashboard or one ML model | A wide table built from gold | Simple and fast, and safe to throw away |

The last two words matter. A wide table is excellent as an output that you can rebuild at any time. It causes trouble when it becomes the only place where a fact is stored.

## Questions for the meeting

1. Which descriptions will change, and should last year's report change with them?
2. How many new source systems do we expect in two years?
3. How many teams will use this, and do their totals have to agree?
4. Who will maintain it, and have they built this kind of model before?

The fourth one often decides. A plain star schema that your team understands will outlive an elegant model that only one person can explain.
