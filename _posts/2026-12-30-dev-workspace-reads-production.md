---
title: "Your development workspace can probably read production"
description: "Separate workspaces look like separate worlds. In Unity Catalog, a grant follows the person, not the workspace. Here is the default, how to test it, and how to close the gap."
topic: Governance
image:
  path: /assets/images/dev-workspace-reads-production-social.png
  width: 1200
  height: 630
  alt: "Your development workspace can probably read production"
book: databricks-data-architect-interview
---

The architecture slide shows two boxes, development and production, each with its own workspace. Someone on the panel asks: "What stops an engineer from querying production data in the development workspace?"

"They are separate workspaces" is the answer they are waiting to challenge.

## The default is open

Workspaces in the same region usually share one Unity Catalog metastore. By default, [every catalog in it can be reached from every attached workspace](https://docs.databricks.com/aws/en/data-governance/unity-catalog/access-control/workspace-catalog-binding).

Permissions still apply. But a permission belongs to a person or a group, not to a place. If Priya may read `shop_prod` for her support work, she can read it from the production workspace, and from a notebook in development too.

That matters because the two workspaces rarely have the same rules. Development often has wider access to compute, more libraries, looser review and more people who can see a notebook's output.

One exception: the catalog that is created automatically with a new workspace is limited to that workspace.

## Two questions, two controls

| Question | Control |
| --- | --- |
| **Who** may use this data? | Grants |
| **From where** may it be used? | Workspace binding |

A binding lists the workspaces that may use a catalog. From any other workspace, access is refused, even for someone with an explicit grant. Both answers must be yes.

![A user with a grant on shop_prod is allowed from the production workspace, read-only from the support workspace and refused from development](/assets/images/dev-workspace-reads-production-diagram.png)

## Set it up

You can do this in Catalog Explorer, on the catalog's **Workspaces** tab. With the CLI it takes two steps. First close the catalog, then list who may come in:

```bash
databricks catalogs update shop_prod --isolation-mode ISOLATED

databricks workspace-bindings update-bindings catalog shop_prod --json '{
  "add": [
    {"workspace_id": 1001, "binding_type": "BINDING_TYPE_READ_WRITE"},
    {"workspace_id": 1002, "binding_type": "BINDING_TYPE_READ_ONLY"}
  ]
}'
```

Here 1001 is production. 1002 is a support workspace that may read and never write.

Check what already uses the catalog before you do this in a live account. A forgotten report in another workspace will stop working, and that is how you will learn about it.

## The gap people leave

Closing the catalog protects the tables. The files underneath have their own way in: external locations and storage credentials. Those are also open to every workspace by default, and they can be bound in the same way.

So if you bind `shop_prod` and leave its external location open, someone with file permissions there can still read the files directly from development. Bind both.

## What to say in the interview

> "Separate workspaces alone don't isolate data, because workspaces on one metastore can see the same catalogs. I'd use grants for who, and workspace bindings for where. Production catalogs are bound to production workspaces, with read-only bindings where there's a real need. I'd bind the external locations and storage credentials too, and manage all of it as code."

## Follow-ups to expect

- **Why not a separate metastore for production?** It isolates more than you want. Shared governance, lineage and access to common data get harder, and binding already solves this problem.
- **How do developers test with realistic data?** Give them a development catalog with masked or generated data. A read-only binding is the next option, and it needs a reason and an owner.
- **Who can change a binding?** Metastore admins, the catalog owner, and anyone with `MANAGE` on the catalog. Keep that list short, or the lock is only a suggestion.

## Check your own account

Open a notebook in development and run `SHOW CATALOGS`. If production is on the list, try a small `SELECT`. The result tells you more than the architecture slide does.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HTC3R7JG) helps other readers find it.*
