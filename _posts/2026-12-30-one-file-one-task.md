---
title: "You asked for one file. Spark gave you one task"
description: "Adding coalesce(1) before a write looks harmless, and it can make the whole job several times slower. Here is a small test that shows it, and what to use instead."
topic: Spark performance
image:
  path: /assets/images/one-file-one-task-social.png
  width: 1200
  height: 630
  alt: "You asked for one file. Spark gave you one task"
book: databricks-data-engineer-interview
---

A partner wants one CSV file, not eight. You add `.coalesce(1)` before the write. It works, and the job that took five minutes now takes twenty.

Interviewers like this one, because the code looks like a change to the output. It is really a change to everything before it.

## A small test

The test below has eight partitions of slow work on four cores. The function sleeps in proportion to the rows it gets, and records which task ran it:

```python
import time
from pyspark import TaskContext

def slow(batches):
    for b in batches:
        time.sleep(len(b) / 500)
        b["task"] = TaskContext.get().taskAttemptId()
        yield b

df = (spark.range(0, 8000, 1, 8)
      .mapInPandas(slow, "id long, task long"))

df.coalesce(1).write.mode("overwrite").parquet("/tmp/one_file")
```

The same write, run three ways on open-source Spark 4.0:

| Write | Tasks doing the slow work | Files | Time |
| --- | --- | --- | --- |
| as it is | 8 | 8 | 4.5 s |
| `coalesce(1)` | 1 | 1 | 16.3 s |
| `repartition(1)` | 8 | 1 | 4.5 s |

Your times will differ. The task counts are the point.

## Why it happens

Spark splits a job into stages, and a new stage starts only where data is shuffled. `coalesce` avoids a shuffle on purpose. It tells one task to read several partitions, one after the other.

With no shuffle there is no boundary, so the slow work sits in the same stage as the write. One output partition means one task, and that task does all of it. The other cores wait.

`repartition(1)` adds a shuffle. The slow work stays in its own stage with eight tasks, and only the last step, writing the file, runs alone.

![With coalesce(1), one task does the slow work and the write. With repartition(1), eight tasks do the slow work and one task writes](/assets/images/one-file-one-task-diagram.png)

The [Spark documentation](https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.DataFrame.coalesce.html) warns about this for a drastic `coalesce`, and suggests `repartition` for the same reason.

## So is coalesce bad?

No. It is a good choice when the reduction is small, or when the work before it is cheap:

- 200 small partitions down to 50, on a cluster with 40 cores: still enough tasks for every core.
- A simple read and filter, where a shuffle would cost more than it saves.

The question to ask is not "how many files do I want?" but "how many tasks will the work before this have?"

## Do you need one file at all?

For a file you send to somebody, often yes. Use `repartition(1)`, and only if the data fits comfortably through one task.

For a Delta table, usually no. Nobody opens the files by hand, and combining small ones is a maintenance job. On Unity Catalog managed tables, predictive optimization [runs `OPTIMIZE` for you](https://docs.databricks.com/aws/en/optimizations/predictive-optimization).

## A 30-second answer

> "`coalesce` doesn't shuffle, so it doesn't start a new stage. With `coalesce(1)`, the transformations before it also run in a single task. `repartition(1)` pays for a shuffle, but the earlier work stays parallel. I'd use `coalesce` for a modest reduction after cheap work, and for a Delta table I'd leave file sizes to `OPTIMIZE`."

## Follow-ups to expect

- **Can `coalesce` increase the number of partitions?** No. Ask for more than you have and the number stays the same.
- **How would you spot this in the Spark UI?** Look for a long stage with one task, next to idle cores.
- **What if there is already a shuffle just before it?** Then only the work after that shuffle is squeezed into one task. That can still hurt: after a big join, it is the join itself.

## Check your own code

Search for `coalesce(1)`. For each one, look at the lines above it. If there is a join, a Python function or a parse step in the same stage, try `repartition(1)` and compare the run times.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HV2236TZ) helps other readers find it.*
