# Video Queue • Practice brief

Build the same video queue from memory. Use the local HTTP API that starts with Vite. The first pass is untimed. On later passes, start a 40-minute timer when you begin typing the feature. Record your actual finish time, even if you go over.

## The experience

1. Open the app signed out. Both the queue and a direct visit to a video URL require sign-in. Show a demo sign-in button at `/login`. While checking an existing session, avoid flashing the wrong screen.
2. Sign in. Show the user name and a sign-out button. A refresh must restore the session. Sign-out must return to login and hide the previous list, including after pressing Back.
3. At `/`, show videos newest first. Each row displays its title, Draft or Published status, and actions to change its status and delete it. Show pending, empty, failed and successful reads as separate cases. Offer a retry after a failed read.
4. Add a draft using Enter or Add. Trim the title, reject blanks and allow duplicate titles. Clear and refocus the title input only after success. Failed writes should keep the title and allow retry.
5. Publish a draft, reopen a published video or delete exactly one record. Keep any unrelated unfinished title. Prevent conflicting writes while waiting. Preserve the order of unaffected rows.
6. Combine a case-insensitive title search with a drafts-only checkbox. Trim the search term. Reset both controls with one button. Filters should never cause a network call. Show global draft and total counts even when no rows match.
7. Clicking a title opens `/videos/:id`. Show the matching item and change the browser tab title to its name. Restore the old tab title on leaving. Support direct reload, a missing ID and a link back to the queue.
8. After a successful add or delete, reload the list. After a successful status edit, reflect the new value without a second GET. A failed status edit must leave the previous status on screen.
9. Treat HTTP 401 as session loss. A failed login, failed read or failed save must offer a way to recover. Keep the interface simple. No CSS is required.

## Supplied API

All requests use the same origin. Vite keeps one demo account and an in-memory queue. Browser reloads preserve the data. Restarting Vite resets the queue and all sessions. All successful video writes return 204 with an empty body.

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/api/session` | None | User name or JSON null |
| POST | `/api/session` | None | Starts demo session, returns user name |
| DELETE | `/api/session` | None | Ends session, returns JSON null |
| GET | `/api/videos` | None | Array of videos |
| POST | `/api/videos` | `{"title":"Saga"}` | Creates a draft |
| PATCH | `/api/videos/:id` | `{"published":true}` or `{"published":false}` | Updates the status |
| DELETE | `/api/videos/:id` | None | Removes the record |

A video has a numeric ID named `id`, a string `title` and a boolean `published`. Invalid payloads return 400. Unauthenticated video requests return 401. Missing video IDs return 404 on edits.

## Acceptance run

Add Saga, then CAP. Type Caching without submitting it. Search for cap, check Drafts only and publish CAP. The view should be empty, with one draft and two total. Reset the filters. Caching should still be in the input. Open CAP, reload, go back and reopen it. Delete Saga, sign out and press Back. Sign in again. CAP should be the only video, in Draft status.

## Only after the original is automatic

Keep the original for your first weekly session. Repeat it in the second session too until you can rebuild it cleanly. Later, try one substitution.

- **Duplicate prevention.** Reject a repeated title after trimming and ignoring case. Show an inline message and skip the request.
- **Three views.** Replace Drafts only with All, Drafts and Published. Reset must return to All.
- **Delete from details.** Move Delete from the row to the details page. Return to the refreshed list only after a successful deletion.
