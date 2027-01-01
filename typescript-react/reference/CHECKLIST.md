# Score the attempt

Stop the timer before opening this page. Record unfinished behavior honestly. Keep time spent debugging separate if you continue after the timer.

## Quick acceptance run

- [ ] A new visitor opening `/videos/1` must sign in. The sign-in button works.
- [ ] Add Saga with Enter, then CAP with the button. CAP appears first. Blank titles are blocked and extra outer spaces are removed.
- [ ] The input clears and regains focus after an add. Two identical titles can be changed separately.
- [ ] Type Caching without submitting. Search for ` cap `, show drafts only and publish CAP. The empty view shows one draft and two total.
- [ ] Reset filters. Both videos return and Caching remains in the title input.
- [ ] Open CAP. Reload the detail URL. The title, status and browser tab agree. Return to the queue. The original browser tab title returns.
- [ ] Reopen CAP. Delete Saga. Visiting the deleted ID shows a missing record and a way back.
- [ ] Sign out and press Back. The protected queue remains hidden.

## After the timer

- [ ] Run `npm run build` from this attempt. Resolve any type errors.
- [ ] In Network → Fetch/XHR, check that filters send no requests. A successful publish uses PATCH alone. Add and delete refresh the active list.
- [ ] Block requests matching `*/api/videos*` in DevTools, then attempt an add. The title survives and the save error appears. Unblock and retry.
- [ ] Block the video request again, reload the list, then unblock and retry the read. Restore normal browser settings.
- [ ] Delete the local `queue_demo` cookie, then try a protected action. The expired session returns you to sign-in.

## Explain in your own words

- [ ] Which values belong in local state, in context, in the query cache and in the server?
- [ ] Why are the counts and visible rows calculated during rendering?
- [ ] Why does a reducer help when resetting two filters together?
- [ ] What does the ref hold? Why is the input read-only while saving?
- [ ] When does the effect clean up? What happens if the route changes to another ID?
- [ ] Why can the details page load correctly after a refresh?
- [ ] Why does a successful PATCH permit a manual cache update? Which array and object references change?
- [ ] Why must the API check the session even with a protected route?
- [ ] How do you distinguish a failed write from a successful write followed by a failed GET?

## Log

| Date | Mode | Minutes | Lookups | First hesitation | One piece to repeat |
| --- | --- | ---: | ---: | --- | --- |
| | | | | | |

Aim for two consecutive unaided passes with working behavior. A run that needs a hint still tells you what to practise next.
