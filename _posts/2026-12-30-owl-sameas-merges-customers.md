---
title: "One wrong sameAs link merged two customers"
description: "owl:sameAs does not mean similar. It means that everything true of one record is true of the other, and it spreads. Here is how one bad link moves money between customers."
topic: Entity resolution
image:
  path: /assets/images/owl-sameas-merges-customers-social.png
  width: 1200
  height: 630
  alt: "One wrong sameAs link merged two customers"
book: ontology-knowledge-graphs
---

Orion Mills is in the finance system. "Orion Mills Ltd" is in the CRM. They are the same company, so you link them with `owl:sameAs`. A matching job then adds one more link, to "Orion Hills Hotel".

The next report shows both customers with the same revenue, and one of them with two credit limits.

## See it happen

```turtle
@prefix ex: <https://example.com/> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .

ex:erp-100 ex:name "Orion Mills" ;       ex:creditLimit 50000 .
ex:crm-7   ex:name "Orion Mills Ltd" .
ex:crm-9   ex:name "Orion Hills Hotel" ; ex:creditLimit 5000 .

ex:order-1 ex:customer ex:erp-100 ; ex:value 900 .
ex:order-2 ex:customer ex:crm-9 ;   ex:value 100 .

ex:erp-100 owl:sameAs ex:crm-7 .
ex:crm-7   owl:sameAs ex:crm-9 .    # the wrong one
```

Now add up the orders for each customer, with reasoning on:

```sparql
PREFIX ex: <https://example.com/>

SELECT ?customer (SUM(?value) AS ?total)
WHERE { ?order ex:customer ?customer ; ex:value ?value }
GROUP BY ?customer
```

| customer | total |
| --- | --- |
| ex:erp-100 | 1000 |
| ex:crm-7 | 1000 |
| ex:crm-9 | 1000 |

The real figures are 900 for the mill and 100 for the hotel. Add up the column and you get 3000, from orders worth 1000.

Ask for the credit limit of `ex:erp-100` and you get two answers: 50000 and 5000.

## Why one link does so much

`owl:sameAs` is a strong statement. It says that two names stand for **the same thing**. A reasoner may then copy every fact from one to the other, in both directions.

It also forms chains. Nobody ever compared the mill with the hotel. They were joined through `ex:crm-7`, because A is B and B is C.

![Orion Mills is linked to Orion Mills Ltd, which is wrongly linked to Orion Hills Hotel, so the mill and the hotel become one customer](/assets/images/owl-sameas-merges-customers-diagram.png)

The W3C authors of SKOS, a standard for vocabularies, chose not to use `owl:sameAs` for mappings [for this reason](https://www.w3.org/TR/skos-primer/): linked resources are treated as one, and their statements are merged.

## A safer way: a master record

Give each real customer an identity of its own, and point the source records at it with your own property:

```turtle
ex:customer-1 a ex:Customer ; ex:name "Orion Mills" .
ex:customer-2 a ex:Customer ; ex:name "Orion Hills Hotel" .

ex:erp-100 ex:resolvedTo ex:customer-1 .
ex:crm-7   ex:resolvedTo ex:customer-1 .
ex:crm-9   ex:resolvedTo ex:customer-2 .
```

`ex:resolvedTo` is an ordinary property, so nothing is copied. The query asks for the grouping when it wants it:

```sparql
PREFIX ex: <https://example.com/>

SELECT ?master (SUM(?value) AS ?total)
WHERE {
  ?order ex:customer ?record ; ex:value ?value .
  ?record ex:resolvedTo ?master .
}
GROUP BY ?master
```

This gives 900 and 100. If a match turns out to be wrong, you change one link. With merged facts, you first have to find out which facts came from where.

You can also store who made the match, when, and how sure they were.

## If you already have sameAs links

Without reasoning, this query finds how many records each one is joined to, through any number of steps:

```sparql
PREFIX owl: <http://www.w3.org/2002/07/owl#>

SELECT ?record (COUNT(DISTINCT ?other) AS ?group_size)
WHERE { ?record (owl:sameAs|^owl:sameAs)+ ?other }
GROUP BY ?record
ORDER BY DESC(?group_size)
```

The count includes the record itself, so all three records above show 3. If you have two source systems with no duplicates inside them, no group should be larger than 2.

## Check your own graph

1. Run the query above and read the largest groups by hand. Bad links make large groups.
2. Look inside each group for facts that should be single: two tax numbers, two credit limits, two countries.
3. Turn reasoning off and on, and compare one total. If it changes, find out which links caused it.
