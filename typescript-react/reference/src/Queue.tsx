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

// The two filters reset together. The reducer is pure and leaves the old object intact.
const initial = { search: "", draftsOnly: false }
type Action = { type: "search"; text: string } | { type: "toggle" } | { type: "reset" }

function filters(state: typeof initial, action: Action) {
  if (action.type === "reset") return initial
  if (action.type === "search") return { ...state, search: action.text }
  return { ...state, draftsOnly: !state.draftsOnly }
}

export default function Queue() {
  const [title, setTitle] = useState("")
  const [filter, dispatch] = useReducer(filters, initial)
  const input = useRef<HTMLInputElement>(null)
  const query = useVideos()
  const save = useSaveVideo()

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = title.trim()
    if (!text || save.isPending) return

    // Only a successful add clears the title. A failed request leaves it ready to retry.
    save.mutate({ type: "add", title: text }, {
      onSuccess: () => {
        setTitle("")
        input.current?.focus()
      },
    })
  }

  if (query.isPending) return <p>Loading…</p>
  if (query.isError) {
    return (
      <p role="alert">
        Could not load videos. <button onClick={() => query.refetch()}>Retry</button>
      </p>
    )
  }

  // Always count the full list. Filtering changes the view without changing the cache.
  const drafts = query.data.filter(v => !v.published)
  const term = filter.search.trim().toLowerCase()
  const visible = (filter.draftsOnly ? drafts : query.data).filter(v =>
    v.title.toLowerCase().includes(term)
  )

  return (
    <>
      <form onSubmit={submit}>
        {/* readOnly prevents edits while saving and still allows focus after success. */}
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
          {visible.map(video => (
            <VideoRow key={video.id} video={video} onChange={save.mutate} />
          ))}
        </ul>
      </fieldset>
      {save.isError && <p role="alert">Could not save. Try again.</p>}
    </>
  )
}

interface Props {
  video: Video
  onChange: (change: Change) => void
}

// The row reports intent. Its parent owns the mutation and the pending state.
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
