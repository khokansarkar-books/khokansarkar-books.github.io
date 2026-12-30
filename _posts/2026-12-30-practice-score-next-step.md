---
title: "You scored 64% in a practice exam. What should you study next?"
description: "Most people go back to their lowest section. The numbers often point somewhere else. Here is a five-minute calculation for the Databricks Data Engineer Associate exam, and a way to sort your mistakes."
topic: Exam preparation
image:
  path: /assets/images/practice-score-next-step-social.png
  width: 1200
  height: 630
  alt: "You scored 64% in a practice exam. What should you study next?"
book: databricks-data-engineer-associate
---

You finish a practice exam for the Databricks Data Engineer Associate certification and get 29 out of 45. Then you take another one, and another. The score moves up and down, and you don't know why.

The score is the least useful part of the result. What you need is a decision: what do I do tomorrow evening?

## Your lowest section is not always the best place to start

The seven sections don't count equally. These are the [official weights](https://www.databricks.com/learn/certification/data-engineer-associate), and about how many of the 45 scored questions each one gives you, rounded:

| Section | Weight | Questions |
| --- | --- | --- |
| Databricks Intelligence Platform | 6% | 3 |
| Data ingestion and loading | 21% | 9 |
| Data transformation and modeling | 22% | 10 |
| Working with Lakeflow Jobs | 16% | 7 |
| Implementing CI/CD | 10% | 5 |
| Troubleshooting, monitoring and optimization | 10% | 5 |
| Governance and security | 15% | 7 |

Now look at one person's results in three sections:

| Section | Correct | Score | Points lost |
| --- | --- | --- | --- |
| Implementing CI/CD | 2 of 5 | 40% | 3 |
| Governance and security | 3 of 7 | 43% | 4 |
| Data ingestion and loading | 4 of 9 | 44% | **5** |

CI/CD has the lowest percentage, but ingestion costs the most points. An evening on ingestion can win back more than an evening on CI/CD.

So sort your sections by **points lost**, not by percentage.

![CI/CD has the lowest score, but ingestion loses the most points](/assets/images/practice-score-next-step-diagram.png)

## One exam is a small sample

A section with five questions is a weak measurement. One lucky answer moves it by 20 points.

Add up two or three attempts before you decide that a section is weak or safe. This only works with new questions. If you see the same ones again, you are testing how well you remember the answers.

## Sort your mistakes by cause

Go through the wrong answers once more, and give each one a letter:

| Letter | What happened | What helps |
| --- | --- | --- |
| K | I didn't know the feature | Read about it, then use it once in a workspace |
| C | I confused two similar features | Write one sentence that separates them |
| R | I knew it, but misread the question | Slow down. More study won't help |
| T | I ran out of time | Practise with a timer |

Do the same for correct answers that you weren't sure about. They count as points today, and they may not next time.

The letters matter because the cures are different. Ten mistakes marked K need a week of study. Ten marked R need an evening of careful reading.

## The confused pairs

For most people the C list is the most valuable, because each entry is small and quick to fix. One sentence is enough:

- A **streaming table** processes each new row once. A **materialized view** gives the result that its query would give on the current data, as of the last refresh.
- **Repairing** a run continues the same run with its failed tasks. **Run now** starts a new one.
- A **row filter** decides which rows you see. A **column mask** decides what you see inside a column.

Write your own sentences, and don't copy these. If you can't finish one, you have found tomorrow's topic.

## A plan for the week

1. **Day 1:** take a full practice exam with the timer on.
2. **Day 2:** give every mistake a letter, and work out the points lost for each section.
3. **Days 3 to 5:** work on the section that loses the most points. Build something small each day.
4. **Day 6:** answer new questions in that section only.
5. **Day 7:** take another full exam, and compare the points lost, not the total.

## What score is enough?

Nobody outside Databricks can tell you exactly, because [the passing score isn't published](https://www.databricks.com/learn/certification/data-analyst-associate). Be careful with any site that promises one. A steady result over several exams with new questions tells you more than one high score.

The free [Associate practice exam](/practice/databricks-data-engineer-associate/) on this site works with this plan. It has a timer, shows your result by section, lets you study a single section, and gives you unseen questions first. The questions are written for practice and don't come from the real exam.
