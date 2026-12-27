# State invariants

## Identity and credentials

- Authentication state lives only in the Better Auth session cookie. Auth tokens and WebSocket admission permits are never placed in the URL or local storage.
- `/match/<match-id>` is a resumability hint, not a credential. Room membership is revalidated before admission.
- Concurrent anonymous sign-in recovery is single-flight; API requests from one page share one guest bootstrap attempt.

## Lobby and match ownership

- `MatchmakerDO` owns at most one ticket per player key. A player can be in at most one waiting, hosted, offered or playing state.
- Non-terminal offers are reciprocal: both tickets have the same reservation id and point at each other. A cancelled private offer removes both sides; a cancelled public offer returns the other side to waiting.
- `playing` tickets never expire silently. Pending initialization is retried by the lobby alarm with the same match ID and immutable payload. Tickets are released after the room reports terminal state or through reconciliation of a legacy ticket without a match payload.
- Cancelling after `playing` is never treated as silent requeue; ending a live match requires the room's explicit `leave` transition.

## Room state machine

- Each seat has at most one active gameplay WebSocket. A reconnect from the same in-memory connection ID may replace its half-open socket. Another connection ID requires explicit takeover. The previous connection is revoked before admitting the replacement. Revoked connections cannot submit commands or receive snapshots. Reconnects preserve the server clock and accepted answers. Heartbeats use the Durable Object automatic response.

- `end === 0` iff `phase` is `open` or `reveal`; `end > 0` iff `phase` is `completed`, `void`, or `abandoned`.
- `index` stays in `0..9`; question `i` opens at `start + i * 10000`, accepts answers for 8 seconds, then reveals until the next question.
- The first accepted answer locks each `(seat, index)`. Client message IDs are idempotency keys; replay with identical payload returns the original result and replay with different payload is rejected.
- Correct answers and opponent choices are absent from snapshots until the question is revealed.
- Snapshot scores derive only from accepted answers. Before a question is revealed only revealed questions count; once the match is terminal every accepted answer counts.
- `GameRoomDO.init(match)` is idempotent for the same immutable match payload and fails fast on id/mode/seed/player/question-snapshot conflicts.

## Ordering, persistence and recovery

- API calls from a page are serialized, so a stale response cannot overwrite a newer ticket/match state.
- The server is authoritative for ticket and room state. The match route is entered when the server returns a playing match and exited when the user leaves or the room rejects admission. Returning to the home route does not automatically reopen the dismissed match.
- Every room mutation is persisted before acknowledgement/broadcast, and the room alarm is scheduled for the earliest due event.
- Terminal summaries are immutable per match ID. Queue delivery may duplicate; D1 receipt comparison guards history writes and acknowledgement. A reopened result page polls until its receipt is confirmed.
- Newly generated internal IDs use UUIDv7. Existing UUIDv4 and other persisted ID formats remain valid.

## Growth rankings

- The human all-time leaderboard includes completed public/private games only. Competitive bot games (`fallback`) use their own all-time leaderboard; practice stays unranked.
- A daily deck is pinned by WIB day. The daily leaderboard uses a player's first non-void terminal attempt, and only completed attempts with eligible registered-player history rank. A repeat cannot replace the first score. Current-day daily decks cannot be retrieved through score challenge links.
- Daily streaks count consecutive WIB days on which the player completed a daily quiz, including today or ending yesterday while today's quiz is pending. Bot names, avatars and skill profiles are disclosed and pinned in room state.

- Starting competitive, daily, and social matches requires a registered account. Guests can start practice only; the server rejects competitive admission commands even if called directly.
