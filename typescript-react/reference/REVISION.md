# Video Queue • Recall notes

Use this after trying the exercise. If you can explain a decision and change the behavior without looking up the original, the repetition is working.

## Suggested 40-minute budget

| Time | Milestone |
| --- | --- |
| 0–8 min | Restore the session. Wire sign-in, sign-out, redirects and the protected route group. |
| 8–15 min | Define user context, shared query keys and custom hooks. Choose how each successful mutation updates the cache. |
| 15–23 min | Build the controlled title, submission guard, focus, search and drafts reducer. |
| 23–31 min | Render counts, filters, keyed rows, callbacks and loading, empty and error states. |
| 31–36 min | Read the dynamic ID, handle missing videos, link back and synchronize the tab title. |
| 36–40 min | Run the main scenario, check the build and note mistakes. |

This budget assumes familiarity and the standard starter. A full rewrite from five blank source files also includes HTTP, providers and session-expiry wiring. Record that time separately.

## Where does each value live?

| Requirement | Tool | Reason |
| --- | --- | --- |
| Unsubmitted title | `useState` | One independent value the user edits |
| Search and drafts-only | `useReducer` | Both have individual actions and one shared reset |
| Focus | `useRef<HTMLInputElement>(null)` | React attaches the input node after rendering |
| Signed-in name | Session query and context | The query owns the value. Context makes it available to descendants. |
| Session and videos | `useQuery` | Their source is the HTTP API. Both routes share one list key. |
| Add, edit or delete | `useMutation` | Each operation can succeed or fail independently of a read. |
| Visible rows and counts | `filter`, `length` | Existing data already contains the answer. |
| Selected video ID | `useParams` | The URL must still work after refresh. |
| Browser title | `useEffect` with cleanup | It is browser state outside React. |

## Follow three actions

**Add.** Prevent the form reload, trim the input, guard against a second submit and send POST. The mock returns 204. Invalidate the active list query and wait for GET to obtain the new server-generated ID. The per-call success callback clears and focuses the title. Failure preserves what the user typed.

**Publish.** The child emits a typed action. PATCH sends the intended boolean. On success, cancel an older list read and use `setQueryData` with `map`. Copy only the matching object with spread. A draft disappears from the filtered view automatically. This is a confirmed update, not an optimistic change.

**Sign out.** DELETE ends the server session. Cancel an older session read, cache null, remove private video queries and replace the current history entry. Protected children cannot mount without a session. A 401 from another request follows the shared expiry handler.

## Syntax to be able to reconstruct

| Pattern | Example |
| --- | --- |
| Form submission | `event: SubmitEvent<HTMLFormElement>` imported from React |
| Controlled text and checkbox | `e.target.value` and `e.target.checked` |
| Typed child callback | `onChange: (change: Change) => void` |
| Defer a callback | `onClick={() => onChange({ type: "delete", id })}` |
| Narrow a union | `if (change.type === "status")` exposes its ID and desired status |
| Update an object | `{ ...state, search: action.text }` |
| Focus | `input.current?.focus()` |
| Query cancellation | `queryFn: ({ signal }) => getVideos(signal)` |
| Invalidation | `await client.invalidateQueries({ queryKey })` |
| Manual update | `client.setQueryData<Video[]>(queryKey, old => old?.map(...))` |
| Protected children | `name ? <Outlet /> : <Navigate to="/login" replace />` |
| Dynamic lookup | `videos.find(v => String(v.id) === id)` |

## Mistakes to catch

- A 404 can resolve `fetch`. Check `response.ok`. A 204 has no JSON body.
- A TypeScript interface describes data during development. Pydantic-style runtime validation requires a separate check.
- Keep hooks above conditional returns. An effect that changes a browser resource should undo its change.
- A failed refresh after a successful write requires retrying the read. Sending the write twice could duplicate the record.
- The list cache is an array. Never replace it with one edited video or mutate an existing object in place.
- A title and a filtered position can change. Use the server ID as the row key.
- The name is unique in this one-account demo. Use a stable account ID for real per-user cache keys.

## References

[React effects](https://react.dev/reference/react/useEffect) · [Reducers](https://react.dev/reference/react/useReducer) · [Context](https://react.dev/reference/react/useContext) · [Refs](https://react.dev/reference/react/useRef) · [React Router](https://reactrouter.com/start/declarative/routing) · [TanStack Query cache](https://tanstack.com/query/latest/docs/reference/QueryClient) · [Invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations) · [Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
