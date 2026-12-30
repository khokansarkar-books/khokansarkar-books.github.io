---
title: "The 2:30 job that has no 2:30"
description: "Twice a year, local time jumps. A job scheduled in that hour can be skipped or run at a time you didn't expect. Here are the dates for 2027 and a simple rule for choosing a time zone."
topic: Job schedules
image:
  path: /assets/images/job-that-skips-one-night-social.png
  width: 1200
  height: 630
  alt: "The 2:30 job that has no 2:30"
book: databricks-lakeflow
---

Your nightly load runs at 02:30, New York time. On Sunday 14 March 2027, there is no 02:30 in New York. The clock goes from 01:59 to 03:00.

What does your job do?

It is a good question to answer in advance, because it always happens on a Sunday, and the first person to notice is somebody with a Monday report.

## The hour that is missing, and the hour that comes twice

Where clocks change, one night a year has 23 hours and another has 25. You can print them:

```python
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

def show(zone, start_utc):
    start = datetime.fromisoformat(start_utc).replace(tzinfo=timezone.utc)
    times = [start + timedelta(minutes=30 * i) for i in range(6)]
    print(zone, [t.astimezone(ZoneInfo(zone)).strftime("%H:%M") for t in times])

show("America/New_York", "2027-03-14T06:00")
show("America/New_York", "2027-11-07T05:00")
```

```text
America/New_York ['01:00', '01:30', '03:00', '03:30', '04:00', '04:30']
America/New_York ['01:00', '01:30', '01:00', '01:30', '02:00', '02:30']
```

In March, the hour from 02:00 is missing. In November, the hour from 01:00 comes twice. In London, it is 28 March and 31 October 2027, and the hour from 01:00 both times. India doesn't change its clocks, so a schedule in `Asia/Kolkata` has no such night.

The Databricks documentation warns that an hourly job in a zone with daylight saving time [can be skipped, or seem late by an hour or two](https://docs.databricks.com/aws/en/jobs/scheduled), when the clocks change. For jobs that must run every hour, it says to use UTC.

## The simple rule

Ask who is waiting for the result:

- **A machine, or nobody in particular.** Use UTC. Every day has 24 hours, and every hour happens once. Hourly and technical jobs belong here.
- **A person with a clock.** Use their local time, so that the report is ready at 08:00 in summer and in winter. Then avoid the hours between midnight and 04:00.

In a bundle, the choice is one line. Write it even if it is UTC, so that nobody has to guess later:

```yaml
schedule:
  quartz_cron_expression: "0 30 4 * * ?"
  timezone_id: America/New_York
  pause_status: UNPAUSED
```

04:30 exists on every night of the year in New York, and it exists once.

## UTC has its own surprise

If you move everything to UTC, the clock change moves to the other side. A job at 06:00 UTC runs at 07:00 in London in summer and at 06:00 in winter. If a supplier drops a file at 06:30 London time, your job works all summer and starts too early all winter.

So for files, don't use a clock at all. Start the job when the file arrives, with a file arrival trigger, and add an alert for when it hasn't come by a certain time.

## Protect the data as well

The schedule decides when a job starts. It shouldn't decide which data it loads.

If your query says "the last 24 hours", then a skipped run leaves a hole and a double run loads some rows twice. If it says "everything since the last row I loaded", or "replace this date", the odd night makes no difference. The next run catches up by itself.

This is worth doing for its own sake. Clock changes come twice a year, and failed runs come more often.

## Check yours in five minutes

1. List your scheduled jobs with their time zones.
2. Mark any that run between midnight and 04:00 in a zone with summer time.
3. Move them to 04:30, or to UTC.

Then put the two dates in the team calendar anyway. Your jobs will be fine, but somebody else's will be sending you the data.
