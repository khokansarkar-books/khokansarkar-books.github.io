---
title: "The audit task that hides your failed Databricks job"
description: "A logging task at the end of a job can turn a failed run into a successful one, and your failure email never arrives. Here is why, and two ways to fix it."
topic: Lakeflow Jobs
image:
  path: /assets/images/audit-task-social.png
  width: 1200
  height: 630
  alt: "The audit task that hides your failed Databricks job"
book:
  title: Mastering Databricks Lakeflow
  text: "Build one complete data platform with ingestion, pipelines, jobs, tests and monitoring."
  amazon: https://www.amazon.com/dp/B0GZ46MK6C
  code: https://github.com/khokansarkar-books/databricks-lakeflow-book
  cover: https://raw.githubusercontent.com/khokansarkar-books/databricks-lakeflow-book/main/docs/images/cover.jpg
---

Recording every job run in an audit table is good practice. So you add one last task, set it to run whatever happens, and let it write a row with the result.

That task can also switch off your failure alerts, without any warning.

## What goes wrong

Take a job with four tasks: `ingest`, `transform`, `reconcile` and `write_audit`. The audit task must run even when something breaks, so its **Run if** setting is **All done**.

One night `transform` fails, so `reconcile` never starts. `write_audit` runs, records the failure and finishes successfully.

![The transform task fails and reconcile never starts, but the audit task succeeds, so the run ends as Succeeded with failures](/assets/images/audit-task-diagram.png)

Databricks decides the result of a run from its **leaf tasks**, the ones that nothing else depends on. Here the only leaf is `write_audit`, and it succeeded. The run therefore ends as [Succeeded with failures](https://docs.databricks.com/aws/en/jobs/monitor).

For notifications, that state [counts as a success](https://docs.databricks.com/aws/en/jobs/notifications). If your job only sends email on failure, nobody hears about it. The audit table knows, but it doesn't call anyone.

## Fix 1: put the alert on each task

Set failure notifications on the tasks that do the work, not only on the job. A failed task then sends its own alert, however the run ends.

```yaml
tasks:
  - task_key: transform
    depends_on:
      - task_key: ingest
    email_notifications:
      on_failure: [data-oncall@example.com]
    pipeline_task:
      pipeline_id: ${resources.pipelines.transform.id}
```

This is the smallest change. The run itself still shows as successful, though, which matters if another tool checks the job's result.

## Fix 2: let the audit task fail too

Record the row first, then fail on purpose if any earlier task did not succeed. Pass the results in as parameters:

{% raw %}
```yaml
  - task_key: write_audit
    depends_on:
      - task_key: ingest
      - task_key: transform
      - task_key: reconcile
    run_if: ALL_DONE
    sql_task:
      warehouse_id: ${var.warehouse_id}
      file:
        path: ../src/write_audit.sql
      parameters:
        run_id: "{{job.run_id}}"
        ingest: "{{tasks.ingest.result_state}}"
        transform: "{{tasks.transform.result_state}}"
        reconcile: "{{tasks.reconcile.result_state}}"
```
{% endraw %}

```sql
INSERT INTO ops.job_run_audit
VALUES (:run_id, :ingest, :transform, :reconcile, current_timestamp());

SELECT assert_true(
  lower(:ingest) = 'success'
  AND lower(:transform) = 'success'
  AND lower(:reconcile) = 'success',
  'An earlier task did not succeed. See ops.job_run_audit.'
);
```

The leaf task now fails when the work failed, so the run is marked **Failed** and your normal job alert fires.

## Which one to use

| You need | Use |
| --- | --- |
| An alert that names the broken task | Fix 1 |
| The run marked as failed for dashboards and other tools | Fix 2 |
| Both | Both. They work together |

## Check your own jobs

1. Look for any final task set to **All done**. Clean-up, logging and "send a message" tasks are the usual ones.
2. In the job's run history, look for runs marked **Succeeded with failures**.
3. Break a task on purpose in development and confirm that the alert arrives.

Only the third step proves that your alerts work.
