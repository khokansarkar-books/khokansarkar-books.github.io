---
title: "The manager approved 49. The agent paid 490"
description: "An approval that says only \"yes\" can be used for something nobody agreed to. Here is how to tie a yes to the exact action, with a short example you can run."
topic: Approvals
image:
  path: /assets/images/approval-for-something-else-social.png
  width: 1200
  height: 630
  alt: "The manager approved 49. The agent paid 490"
book: databricks-production-agents
---

Your agent asks for approval before every refund. A manager reads "Refund 49.00 for order A-1007" and presses **Approve**. The database stores `approved = true` for the case.

An hour later the customer adds another complaint. The agent looks at the case again and works out a new amount, 490.00. It checks the case, finds `approved = true`, and pays.

Every step worked. The manager said yes to one thing, and the system remembered only the yes.

## An approval needs a subject

A signature on paper is on the same page as the text. If someone changes the text, the signature is no good. A true/false column has no text next to it.

So store what was approved. An easy way is to make a fingerprint of the action, and to save it with the decision:

```python
import hashlib
import json
from datetime import datetime, timedelta, timezone

def fingerprint(action):
    text = json.dumps(action, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode()).hexdigest()

def approve(action, manager, now):
    return {
        "fingerprint": fingerprint(action),
        "approved_by": manager,
        "expires_at": now + timedelta(hours=4),
        "used": False,
    }

def check(action, approval, now):
    if approval["fingerprint"] != fingerprint(action):
        return "refused: this is not what was approved"
    if now >= approval["expires_at"]:
        return "refused: the approval has expired"
    if approval["used"]:
        return "refused: the approval was already used"
    return "ok"

now = datetime.now(timezone.utc)
refund = {"action": "refund", "order_id": "A-1007", "amount": "49.00", "currency": "EUR"}
approval = approve(refund, "manager-17", now)

assert check(refund, approval, now) == "ok"
assert check({**refund, "amount": "490.00"}, approval, now).startswith("refused")
assert check(refund, approval, now + timedelta(hours=5)).startswith("refused")
```

One more zero gives a completely different fingerprint, so the changed refund is refused. The agent has to ask again, which is what the manager would expect.

Write amounts as text or in cents. With decimal numbers, `49.0` and `49.00` can turn into different text, and a correct approval would be refused.

## Why it should expire, and be used once

**Time.** The manager agreed with what was true at 10:00. By the evening, the order may have been returned, or refunded by a colleague. A limit of a few hours means that a yes can't wait in a queue for a week.

**Use.** Without `used`, one approval works for the same refund again and again. Mark it as used in the same database transaction that records the action, so that two workers can't both use it. The short example above leaves that out.

## Check the world as well

The fingerprint proves that the action is the one that was approved. It doesn't prove that the action is still sensible. Just before you act, read the facts again:

- Is the order still open for a refund?
- Has somebody already refunded it?
- Does the manager still have the right to approve this amount?

If one of them has changed, ask again. It is a little annoying and much cheaper than an apology.

## What the person sees

All this is worth little if the manager can't tell what they are agreeing to. "Approve action? Yes / No" teaches people to press Yes.

Show the action in words, from the **same data** that you use for the fingerprint: "Refund EUR 49.00 to the original card for order A-1007. Reason: arrived damaged. Total refunds for this customer this year: EUR 120.00."

Don't show a summary written by the model. If the model writes "small refund" and the data says 490.00, the person has approved the sentence and the system will do the number.

## One question for your own system

Take one approval from last month and ask: can I prove exactly what this person agreed to?

If the answer is a true/false column and a guess, start there. It is one more column and one more check.
