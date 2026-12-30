---
title: "One DataFrame, three actions, three times the work"
description: "You compute a column once in your code, and Spark computes it three times. A counter makes it visible. Here is the test, the fix, and what changes on serverless compute."
topic: Spark performance
image:
  path: /assets/images/same-work-three-times-social.png
  width: 1200
  height: 630
  alt: "One DataFrame, three actions, three times the work"
book: databricks-data-engineer-interview
---

The notebook reads well. One cell calculates a risk score, the next counts the high ones, another takes the average, and the last writes the table. The score is calculated once, in one place.

In your code, yes. On the cluster, it was calculated three times.

## Make it visible

An accumulator is a counter that tasks can add to. Put one inside the function and it shows how often the function really runs. This needs classic compute, because it uses `SparkContext`:

```python
from pyspark.sql import functions as F

calls = spark.sparkContext.accumulator(0)

def score(order_id):
    calls.add(1)
    return order_id % 10

score_udf = F.udf(score, "int")

scored = (spark.range(1000)
          .withColumnRenamed("id", "order_id")
          .withColumn("score", score_udf("order_id")))
```

Now use the DataFrame three times, and read `calls.value` after each step:

| Step | Rows | Function calls so far |
| --- | --- | --- |
| `scored.filter("score >= 8").count()` | 1,000 | 1,000 |
| `scored.agg(F.avg("score")).collect()` | 1,000 | 2,000 |
| `scored.write.parquet(path)` | 1,000 | 3,000 |

With 1,000 rows nobody notices. With a slow function and 200 million rows, it is most of your bill.

## Why

`scored` holds no data. It holds a plan: the steps needed to produce the data. `count`, `collect` and `write` are actions, and each action runs the plan from the start. Spark's own guide says a result [may be recomputed each time](https://spark.apache.org/docs/latest/rdd-programming-guide.html) unless you ask Spark to keep it.

This is not a fault. Because Spark waits for the action, it can skip work that the action does not need. Try a plain `scored.count()` and the counter stays at 0. The number of rows doesn't depend on the score, so Spark never calls the function.

That is also why testing with `count()` misleads people. A quick `count()` does not prove that your transformation is fast, or that it works at all.

## Two fixes

**Write once, then read the result.** This is the safer habit for a pipeline:

```python
scored.write.mode("overwrite").saveAsTable("dev.risk.scored_orders")

result = spark.table("dev.risk.scored_orders")
result.filter("score >= 8").count()
result.agg(F.avg("score")).collect()
```

The function runs once for each row. The table also survives a restart, and you can look at it when something goes wrong.

**Keep it in memory.** This suits exploration:

```python
scored = scored.cache()
```

With `cache()`, the counter in the same test stopped at 1,000. Call `unpersist()` when you finish.

On serverless compute, check first. DataFrame caching there [depends on the environment version and a preview setting](https://docs.databricks.com/aws/en/compute/serverless/limitations), and `CACHE TABLE` is not supported. Writing a table works everywhere.

## A 30-second answer

> "A DataFrame is a plan, not a result. Every action runs that plan again, so three actions can mean three times the work. If I need an expensive result more than once, I write it to a table and read it back, or cache it while I'm exploring. I don't cache everything, because it takes memory from the rest of the job."

## Follow-ups to expect

- **Does Spark ever reuse work by itself?** Sometimes. It can reuse shuffle files, or an identical part inside one query. Don't design around it.
- **Is a cached DataFrame guaranteed to stay?** No. Spark can drop blocks when memory is short, and then it computes them again.
- **What if the function calls a paid service?** Then this is a cost problem and a correctness problem, because the second call may return something different. Save the answer the first time.

## Check your own code

Look for a DataFrame that is used by more than one action, and trace back to its last saved table. Everything between the two runs again each time. Progress messages such as `print(df.count())` are the usual suspects.

*Already read the book? A short, [honest review on Amazon](https://www.amazon.com/review/create-review?asin=B0HV2236TZ) helps other readers find it.*
