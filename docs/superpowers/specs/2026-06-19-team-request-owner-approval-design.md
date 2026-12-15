# Team Request Owner Approval Design

## Goal

Allow both administrators and the owner of a recruiting team to accept or
reject player join requests. Unrelated users remain unauthorized.

## Root Cause

The client transaction verifies that the acting user matches the request's
`ownerId`, but acceptance then reads the candidate's private
`users/{candidateId}` document. Current Firestore rules allow that read only to
an administrator or the candidate, so a non-admin owner receives a permission
error.

After acceptance, the client queries pending requests for the team without an
`ownerId` constraint. That query is broader than the documents a normal owner
is authorized to list and can also fail.

## Authorization Design

Firestore rules authorize a candidate profile read when all these conditions
hold:

- the caller is authenticated;
- the active-edition deterministic join request for the candidate exists;
- the request is pending and identifies the candidate;
- the request identifies the caller as owner;
- the referenced team exists and its actual `ownerId` is the caller.

Existing admin and self-read access remains unchanged.

Join-request updates remain available to an administrator or to the immutable
owner stored on the request. The candidate can still cancel their own request
through the existing cancellation flow.

## Client Transaction

The acceptance transaction continues to update the team, candidate profile,
membership records, and request atomically.

For a normal owner, the cleanup query adds `ownerId == currentUserId`
alongside the existing team and pending-status filters. An administrator
resolving another owner's request uses the broader team-and-status query
permitted by the admin rule.

## Testing

Regression tests verify the narrow owner-to-candidate read authorization, the
existing admin access, the real-team-owner validation, and the constrained
cleanup query. The complete frontend test suite and production build must
remain successful.
