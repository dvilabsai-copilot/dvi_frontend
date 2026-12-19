# Elastic Smart Add user interface

The itinerary day action chooses Classic or V2 as before. When available, Elastic V3 uses the server capability and matching wire version. V2 opens a short-lived session and currently treats selected IDs as an unordered set for response matching. Its session storage only restores the IDs from the review just undone. Classic handles a separate day fit workflow. Both routes remain available.

Elastic needs canonical day tabs, stable server-ordered intent, ledger version and hash, saved days, candidate availability and an independent count of eligible requests. The review UI requires an exact diff, measured evidence, day bounds, explicit approvals, application status, and a server-backed way to reload after a save. Preview and recommendation readers can be cancelled. A sent mutation must reconcile its response before later actions proceed.

| State | User-visible behavior |
| --- | --- |
| Loading | Open saved stay and resume draft. |
| Editing | Show requested and available venues separately. |
| Preview | Display the matching version and affected days. |
| Review | Show precise consent and invalidate it on change. |
| Confirmation | Reconcile once, reload the quote and offer Undo. |
| Conflict | Keep visible intent and require a refreshed server snapshot. |
