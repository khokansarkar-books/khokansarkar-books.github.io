---
title: "You gave a supplier an employee number. The graph agreed"
description: "In RDF Schema, rdfs:domain does not reject bad data. It draws a conclusion from it. Learn what domain really means, and which tool to use when you want an error."
topic: Ontology design
image:
  path: /assets/images/rdfs-domain-does-not-validate-social.png
  width: 1200
  height: 630
  alt: "You gave a supplier an employee number. The graph agreed"
book: ontology-knowledge-graphs
---

You define a property, `employeeNumber`, and say that its domain is `Employee`. It reads like a column in a database: only employees can have an employee number.

Then a faulty import gives one to a supplier. There is no error. Worse, the graph now says that the supplier is an employee.

## See it happen

```turtle
@prefix ex: <https://example.com/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

ex:employeeNumber rdfs:domain ex:Employee .

ex:acme a ex:Supplier ;
    ex:employeeNumber "4471" .
```

Apply the standard reasoning rules and ask for the types of `ex:acme`:

```python
import owlrl
from rdflib import RDF, Graph, URIRef

g = Graph().parse("data.ttl")
owlrl.DeductiveClosure(owlrl.OWLRL_Semantics).expand(g)

for t in g.objects(URIRef("https://example.com/acme"), RDF.type):
    print(t)
```

```text
https://example.com/Supplier
https://example.com/Employee
```

Any query that lists employees now includes a company.

## Domain is a conclusion, not a condition

People with a database background read `rdfs:domain` as "allowed on". The standard says something else: if a thing has this property, then [it is a member of this class](https://www.w3.org/TR/rdf-schema/#ch_domain).

So the reasoner did its job. You told it that whatever has an employee number is an employee. Acme has one. Therefore Acme is an employee.

`rdfs:range` works in the same way for the value at the other end.

## The trap with two domains

Suppose that both employees and suppliers have a `name`, and you write:

```turtle
ex:name rdfs:domain ex:Employee, ex:Supplier .
```

It looks like "employees or suppliers". It means **both**. Anything with a name becomes an employee and a supplier at the same time.

For a property as general as a name, the best domain is often none at all.

## When you want an error, use SHACL

Rules about what the data must look like belong in a shape:

```turtle
@prefix ex: <https://example.com/> .
@prefix sh: <http://www.w3.org/ns/shacl#> .

ex:EmployeeNumberShape a sh:NodeShape ;
    sh:targetSubjectsOf ex:employeeNumber ;
    sh:class ex:Employee ;
    sh:message "Only an employee may have an employee number." .
```

This selects everything that has an employee number and checks that it is declared as an employee. For the data above, the report fails and names `ex:acme`.

## The order matters

Now run the same check **after** reasoning. It passes.

The reasoner has already added "Acme is an employee", so the shape finds nothing wrong. The mistake has been turned into a fact.

Validate the incoming data first, and reason afterwards. If a check needs some inference, for example over subclasses, run it separately and know which facts were added.

## Let the ontology object too

You can also state that nothing is both an employee and a supplier:

```turtle
@prefix owl: <http://www.w3.org/2002/07/owl#> .

ex:Employee owl:disjointWith ex:Supplier .
```

A reasoner can then report a contradiction. Be careful with this one: a person who works for you and also sells to you is possible in real life, and the ontology would call it impossible.

## Which one to use

| You want to say | Use |
| --- | --- |
| "If it has X, conclude that it is a Y" | `rdfs:domain` |
| "Reject X on anything that is not a Y" | A SHACL shape |
| "Nothing can be both Y and Z" | `owl:disjointWith` |

## Check your own ontology

1. List each property that has more than one `rdfs:domain`. Each one is probably a mistake.
2. Load your data with reasoning on, and count the things that belong to two unrelated classes.
3. Check whether validation runs before or after reasoning.
