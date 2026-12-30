---
title: "The app that works for an hour, then can't log in"
description: "Lakebase login tokens expire after one hour, but open connections keep working. That mix makes a bug that hides in testing and appears in production. Here is how to get a new token at the right moment."
topic: Connections
image:
  path: /assets/images/app-works-for-one-hour-social.png
  width: 1200
  height: 630
  alt: "The app that works for an hour, then can't log in"
book: databricks-lakebase
---

You deploy an app on Lakebase in the morning. It works. You test it, your colleague tests it, and you go to lunch. When you come back, some requests fail with a login error, and others are fine.

You restart the app, and everything works again. For an hour.

## Two clocks

Lakebase lets an app log in with an OAuth token in place of a password. The token [expires after one hour](https://docs.databricks.com/aws/en/oltp/projects/authentication). That is good for security, because a stolen token is soon worthless.

The detail that causes the confusion is this: the expiry is checked **only when a connection logs in**. A connection that is already open simply goes on working.

![At 09:00 the token is created. At 10:00 it expires, but open connections continue. At 10:20 the pool needs a new connection and the login fails](/assets/images/app-works-for-one-hour-diagram.png)

So nothing happens at the moment when the token expires. The failure comes later, when the pool needs a new connection. That may be when:

- traffic goes up and the pool grows
- an old connection is closed and replaced
- the database restarts, or wakes up after it was idle

That is why only some requests fail, and why it looks like a network problem.

## The line that causes it

Usually, it looks something like this:

```python
token = get_token()
pool = ConnectionPool(f"host={host} dbname=shop user={user} password={token}")
```

The token is fetched once, when the app starts, and becomes part of a text that the pool uses for ever. After an hour, the pool is trying to open doors with an old key.

## Get the token when you connect

Give the pool a way to ask for a new token each time it opens a connection. In `psycopg_pool` 3.3 and later, `kwargs` can be a function, and the pool calls it for every new connection:

```python
from databricks.sdk import WorkspaceClient
from psycopg_pool import ConnectionPool

workspace = WorkspaceClient()
endpoint = "projects/<project>/branches/<branch>/endpoints/<endpoint>"

def login():
    fresh = workspace.postgres.generate_database_credential(endpoint=endpoint)
    return {"password": fresh.token}

pool = ConnectionPool(
    "host=<host> dbname=shop user=<user> sslmode=require",
    kwargs=login,
    min_size=1,
    max_size=10,
    open=True,
)
```

There is no timer and nothing to remember. A connection is opened with a token that is seconds old, and after that the token doesn't matter.

If your app opens many connections in a short time, keep the token and use it again until a few minutes before it expires. The answer also contains `expire_time`, so you don't have to guess.

## Don't switch to a password to avoid this

Lakebase can also use normal Postgres passwords, which don't expire by themselves. They are switched off by default in new projects. They have a place, for example with an old tool that can't work with tokens.

As a quick way out, though, it is a poor exchange. You remove a bug that you can fix in ten lines and get a secret that lives for years and that somebody has to change by hand.

## Your connections don't live for ever either

Even without the token problem, a connection gets closed at some point. Lakebase ends one after 24 hours without activity, and after three days in any case. Networks and restarts do the same without asking.

So your app should expect to lose a connection. Let the pool check a connection before it hands it out, and retry a **read** once if the connection has gone. Be careful with writes. If a connection breaks during a write, you may not know whether it was saved, so use a key that makes the repeat safe.

## Test it without waiting an hour

You don't have to sit and watch the clock. Replace the token function with one that returns a wrong token on the second call, and then close the pool's connections. If your app reports a login error, you know that it really asks for a new token each time. If it carries on happily, find out where the old one was stored.

Then do the slow test once: leave the app alone over lunch, send it 20 requests at the same moment, and see whether all of them come back.

I took the token rules and the SDK call from the documentation and haven't run this against a live Lakebase project.
