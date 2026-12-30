---
title: 'SHACL says "Conforms: True". It checked nothing'
description: "A validation report can pass because the data is good, or because no data was looked at. Here is how one wrong letter does it, and a query that catches it."
topic: SHACL validation
image:
  path: /assets/images/shacl-conforms-true-checked-nothing-social.png
  width: 1200
  height: 630
  alt: 'SHACL says "Conforms: True". It checked nothing'
book: ontology-knowledge-graphs
---

You add a rule: every product needs a part number. You run the validator and it answers `Conforms: True`. The rule goes into the nightly check, which stays green for months.

The data has a product with no part number. The rule has never looked at it.

## See it happen

The data has one pump, and its part number is missing:

```turtle
@prefix ex: <https://example.com/> .

ex:pump-1 a ex:Product .
```

The rule:

```turtle
@prefix ex: <https://example.com/> .
@prefix sh: <http://www.w3.org/ns/shacl#> .

ex:ProductShape a sh:NodeShape ;
    sh:targetClass ex:product ;
    sh:property [
        sh:path ex:partNumber ;
        sh:minCount 1 ;
        sh:message "A product needs a part number."
    ] .
```

Run it in Python with pySHACL:

```python
from pyshacl import validate
from rdflib import Graph

data = Graph().parse("data.ttl")
shapes = Graph().parse("shapes.ttl")

conforms, _, report = validate(data, shacl_graph=shapes)
print(report)
```

```text
Validation Report
Conforms: True
```

Look at the target again: `ex:product`, with a small p. The class in the data is `ex:Product`. RDF names are case-sensitive, so they are two different classes, and the first one has no members.

Change that one letter and the report fails, as it should: "A product needs a part number."

## Why there is no warning

A shape selects the nodes to check through its target. If the target selects nothing, there is nothing to report, and [a report with no results conforms](https://www.w3.org/TR/shacl/#conforms).

By the standard, that is correct. A graph with no products has no broken products. So "no problems found" and "nothing was checked" look exactly the same.

![A shape aimed at the class product finds no nodes and passes. A shape aimed at the class Product finds one node and fails](/assets/images/shacl-conforms-true-checked-nothing-diagram.png)

A typing mistake is only one way to get there. The same happens when:

- a class is renamed in the ontology and the shape is not
- the wrong namespace is used, for example `http` where the data has `https`
- the data file is empty because an earlier step failed
- the data uses a subclass, but the `rdfs:subClassOf` triple is not in the graph being checked

The last one is hard to see. A shape for `ex:Product` also covers `ex:Pump`, but only if the validator can read the statement that a pump is a product.

## The fix: count what each shape selects

Run this query over the data and the shapes together:

```sparql
PREFIX sh: <http://www.w3.org/ns/shacl#>

SELECT ?shape ?class (COUNT(?node) AS ?nodes)
WHERE {
  ?shape sh:targetClass ?class .
  OPTIONAL { ?node a ?class }
}
GROUP BY ?shape ?class
```

With the mistake, `ex:ProductShape` has **0** nodes. After the correction it has **1**.

In the nightly check, treat zero as a failure:

```python
combined = data + shapes
empty = [row.shape for row in combined.query(COUNT_QUERY) if int(row.nodes) == 0]

if empty:
    raise SystemExit(f"Shapes that checked nothing: {empty}")
```

This simple version counts direct members only, and only for `sh:targetClass`. If your data relies on subclasses, replace `a` with `a/rdfs:subClassOf*` and add the `rdfs:` prefix.

## Test the rule, not only the data

Keep a small file of deliberately bad data beside each shape: a product without a part number, an order without a customer. In your tests, assert that validation **fails** on it. A rule that has never failed has not been tested.

## Check your own shapes

1. Run the counting query against real data today.
2. Print the number of nodes checked beside the word "Conforms" in your reports.
3. After each rename in the ontology, run the counts again.
