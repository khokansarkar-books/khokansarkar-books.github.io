---
title: "The supplier with no risk rating vanished from the report"
description: "In SPARQL, a filter on an optional value also removes everything that has no value at all. The rows you lose are often the ones you most need to see."
topic: SPARQL
image:
  path: /assets/images/sparql-filter-hides-missing-values-social.png
  width: 1200
  height: 630
  alt: "The supplier with no risk rating vanished from the report"
book: ontology-knowledge-graphs
---

"List our suppliers and their risk rating, but leave out the low-risk ones."

Three suppliers: one high, one low, one that nobody has rated yet. The report should have two lines. It has one, and the missing supplier is the one that nobody has looked at.

## See it happen

```turtle
@prefix ex: <https://example.com/> .

ex:s1 a ex:Supplier ; ex:name "Alto" ;  ex:risk "high" .
ex:s2 a ex:Supplier ; ex:name "Brix" ;  ex:risk "low" .
ex:s3 a ex:Supplier ; ex:name "Corin" .
```

You know that some ratings are missing, so you make them optional:

```sparql
PREFIX ex: <https://example.com/>

SELECT ?name ?risk
WHERE {
  ?s a ex:Supplier ; ex:name ?name .
  OPTIONAL { ?s ex:risk ?risk }
  FILTER(?risk != "low")
}
ORDER BY ?name
```

| name | risk |
| --- | --- |
| Alto | high |

Remove the filter and all three suppliers are there, Corin with an empty rating. So the `OPTIONAL` works. The filter takes Corin away again.

## Why it happens

For Corin, `?risk` has no value. Comparing something that does not exist with "low" is neither true nor false. It is an error, and [a filter keeps a row only when the result is true](https://www.w3.org/TR/sparql11-query/#evaluation).

If you know SQL, this is the same trap as a `NULL` in a `WHERE` clause. A condition on the optional side quietly turns the optional part into a required one.

## The tempting fix that is worse

Move the filter inside the `OPTIONAL`:

```sparql
  OPTIONAL { ?s ex:risk ?risk FILTER(?risk != "low") }
```

| name | risk |
| --- | --- |
| Alto | high |
| Brix | |
| Corin | |

Corin is back, but so is Brix, the low-risk supplier you wanted to leave out. And Brix now looks as if it has no rating. The filter applied to the rating, not to the supplier.

## The fix

Say what you mean: remove the suppliers that **are** rated low.

```sparql
PREFIX ex: <https://example.com/>

SELECT ?name ?risk
WHERE {
  ?s a ex:Supplier ; ex:name ?name .
  FILTER NOT EXISTS { ?s ex:risk "low" }
  OPTIONAL { ?s ex:risk ?risk }
}
ORDER BY ?name
```

| name | risk |
| --- | --- |
| Alto | high |
| Corin | |

You can also keep the first query and allow the missing case:

```sparql
  FILTER(!BOUND(?risk) || ?risk != "low")
```

For this data it gives the same answer. The two differ when a supplier has **two** ratings, for example "low" from one assessor and "high" from another. `NOT EXISTS` removes the supplier completely. The `BOUND` version keeps the "high" row. Decide which one your report needs.

## Show the gap

An empty cell is easy to overlook, so give it a name:

```sparql
SELECT ?name (COALESCE(?risk, "not rated") AS ?rating)
```

"Corin, not rated" gets a question in the meeting. A blank does not.

This matters even more when an AI agent reads the result. If the row is absent, the agent cannot know that a supplier is unrated. It will report, with confidence, that there is one supplier to look at.

## Check your own queries

1. Search for each `OPTIONAL` that is followed by a `FILTER` on the same variable, outside the braces.
2. Count the results with and without the filter, then account for the difference.
3. Add one incomplete record to your test data, and check that it appears where it should.
