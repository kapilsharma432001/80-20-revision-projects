// Write Queue.tsx in this order
// 1. Import the hooks, Link and API types. Define initial, Action and the filters reducer.
// 2. Start Queue with the title state, filter reducer, input ref and video hooks.
// 3. Write submit to validate the title, save the draft and reset the input on success.
// 4. Handle loading and errors, then calculate the draft count and visible videos.
// 5. Render the form, filters, counts and list of VideoRow components.
// 6. Define Props and write VideoRow with a details link, status toggle and delete button.

import { useReducer, useRef, useState, type SubmitEvent } from "react"
import { Link } from "react-router"
import type { Change, Video } from "./api"
import { useSaveVideo, useVideos } from "./useVideos"

// Keep search and draftsOnly together so one reset action can clear both.
// Action lists the allowed events. Only a search needs extra text.
const initial = { search: "", draftsOnly: false }
type Action = { type: "search"; text: string } | { type: "toggle" } | { type: "reset" }

// A reducer takes the current state and an action and returns the next state.
// typeof initial reuses the object's type. The spread keeps the other filter intact.
function filters(state: typeof initial, action: Action) {
  if (action.type === "reset") return initial
  if (action.type === "search") return { ...state, search: action.text }
  return { ...state, draftsOnly: !state.draftsOnly }
}

export default function Queue() {
  // useState remembers the typed title between renders. setTitle updates it.
  const [title, setTitle] = useState("")
  // dispatch sends an action to the filters reducer. React renders the result.
  const [filter, dispatch] = useReducer(filters, initial)
  // A ref gives us the actual input element so we can focus it after saving.
  const input = useRef<HTMLInputElement>(null)
  // The hooks in useVideos.ts handle server data. The title and filters above
  // belong to this screen and stay local.
  const query = useVideos()
  const save = useSaveVideo()

  function submit(event: SubmitEvent<HTMLFormElement>) {
    // Keep the browser from reloading the page on form submission.
    event.preventDefault()
    const text = title.trim()
    if (!text || save.isPending) return

    // mutate starts the write. This onSuccess callback runs only for this add,
    // so a failed request leaves the title ready to retry.
    save.mutate({ type: "add", title: text }, {
      onSuccess: () => {
        setTitle("")
        input.current?.focus()
      },
    })
  }

  // Handle loading and failure first so the code below can use the video list.
  if (query.isPending) return <p>Loading…</p>
  if (query.isError) {
    return (
      <p role="alert">
        Could not load videos. <button onClick={() => query.refetch()}>Retry</button>
      </p>
    )
  }

  // Derive counts from the full list so a search only changes the visible rows.
  // Lowercase both sides so "React" also matches "react".
  const drafts = query.data.filter(v => !v.published)
  const term = filter.search.trim().toLowerCase()
  const visible = (filter.draftsOnly ? drafts : query.data).filter(v =>
    v.title.toLowerCase().includes(term)
  )

  return (
    <>
      <form onSubmit={submit}>
        {/* React controls the input. value shows the saved state and onChange
            updates it as you type. readOnly prevents edits during a save. */}
        <label>
          Title <input ref={input} value={title} readOnly={save.isPending}
            onChange={e => setTitle(e.target.value)} />
        </label>
        <button disabled={!title.trim() || save.isPending}>Add</button>
      </form>
      <fieldset disabled={save.isPending}>
        <legend>Drafts {drafts.length} · Total {query.data.length}</legend>
        <label>
          Search <input value={filter.search}
            onChange={e => dispatch({ type: "search", text: e.target.value })} />
        </label>
        <label>
          <input type="checkbox" checked={filter.draftsOnly}
            onChange={() => dispatch({ type: "toggle" })} /> Drafts only
        </label>
        <button onClick={() => dispatch({ type: "reset" })}>Reset filters</button>
        {visible.length === 0 && <p>No videos to show.</p>}
        <ul>
          {/* map renders one row per video. A stable key lets React track each
              row even when filtering or deleting changes its position. */}
          {visible.map(video => (
            <VideoRow key={video.id} video={video} onChange={save.mutate} />
          ))}
        </ul>
      </fieldset>
      {save.isError && <p role="alert">Could not save. Try again.</p>}
    </>
  )
}

// Props are inputs from the parent. Each row gets a video and a callback
// that accepts a Change, so Queue can handle all writes in one place.
interface Props {
  video: Video
  onChange: (change: Change) => void
}

// Link opens the details route without reloading the page. The buttons pass
// functions to onClick so the change runs only when the user clicks.
function VideoRow({ video, onChange }: Props) {
  const { id, title, published } = video
  return (
    <li>
      <Link to={`/videos/${id}`}>{title}</Link> ({published ? "Published" : "Draft"}){" "}
      <button onClick={() => onChange({ type: "status", id, published: !published })}>
        {published ? "Reopen" : "Publish"}
      </button>{" "}
      <button onClick={() => onChange({ type: "delete", id })}>Delete</button>
    </li>
  )
}
