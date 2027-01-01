---
title: "Associate or Professional: which Databricks exam should you take first?"
description: "You don't need the Data Engineer Associate certificate to take the Professional exam. Here is how the two differ, one scenario asked at both levels, and a two-minute check to choose."
topic: Exam preparation
image:
  path: /assets/images/associate-or-professional-exam-first-social.png
  width: 1200
  height: 630
  alt: "Associate or Professional: which Databricks exam should you take first?"
book: databricks-data-engineer-associate
---

You want a Databricks data engineer certificate. There are two, they cost the same, and neither one requires the other. So which do you book?

The useful question isn't "which comes first?" It is "which one matches the work I already do?"

## The two exams side by side

| | Associate | Professional |
| --- | --- | --- |
| Scored questions | 45 | 60 |
| Time | 90 minutes | 120 minutes |
| Fee, before tax | USD 200 | USD 200 |
| Required certificates | None | None |
| Suggested hands-on experience | About six months | About one year |
| Valid for | Two years | Two years |

These details come from the official guides for the [Associate](https://www.databricks.com/sites/default/files/2026-10/Databricks-Certified-Data-Engineer-Associate-Exam-Guide-August-2026.pdf) and the [Professional](https://www.databricks.com/sites/default/files/2026-10/Databricks-Certified-Data-Engineer-Professional-Exam-Guide-9-Oct-2026.pdf) exam. Both exams give you two minutes a question. The difference is what you have to do with them.

## One scenario, two levels

I wrote this scenario for the post. It isn't a real exam question.

**At Associate level:** a supplier drops one sales file into cloud storage each day, at a time nobody can predict. The job should start soon after the file lands, and not run otherwise. What do you use?

A file arrival trigger. You need to know that the feature exists and what it is for.

**At Professional level:** the supplier now sends about 40 files over ten minutes. The job starts when the first ones land, and the report shows a third of the day's sales. What do you change?

More compute only gives you the wrong number faster. A retry doesn't help either, because nothing failed. The trigger is still the right feature, but it needs a setting: [wait after last change](https://docs.databricks.com/aws/en/jobs/file-arrival-triggers). Each new file restarts that timer, so the job starts only when the files stop coming.

Then comes the question behind the question. What if the supplier pauses for longer than your timer? Now you need a way to know that the delivery is complete, such as an expected file count.

If the second part felt like a normal day at work, think about the Professional exam. If the first part taught you something, start with the Associate.

## A two-minute check

Can you explain each of these without looking anything up?

1. Why a streaming table can show an old total after someone corrects a source row
2. Whether a group with `SELECT` on a schema can read a table that is created in it next week
3. How to finish a failed run without repeating the tasks that worked
4. How to tell whether a slow stage has skew, spill or simply more data
5. How one pipeline reaches production without anyone editing it by hand

| Your score | What I would do |
| --- | --- |
| 4 or 5 | Go straight to the Professional exam |
| 2 or 3 | Take the Associate, and use it to close the gaps |
| 0 or 1 | Build one small pipeline first, then book the Associate |

This is my own rule of thumb, not an official one. Two things can overrule it. If an employer or client asks for a certificate by name, take that one. And if you already run production pipelines every day, the Associate may teach you little for your USD 200.

## If you choose Professional, check the date on your material

The Professional exam changed on 9 October 2026. The new guide has nine sections, and data sharing is now part of ingestion. In the old outline it was a section of its own.

That gives you a quick test for any course or question bank. If it lists ten sections, it was written for the old exam.

## Try both before you pay

There is a free, timed practice exam on this site for the [Associate](/practice/databricks-data-engineer-associate/) and one for the [Professional](/practice/databricks-data-engineer-professional/). Try a few questions from each, and read the explanations even when you were right.

Your score won't predict your result. But if the Professional explanations make sense, you have your answer. If they don't, you have your study list.

I have written [a study guide for each exam](/series/databricks-certification/), and both work as a next step from here.
