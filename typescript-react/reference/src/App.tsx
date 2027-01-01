import { useEffect } from "react"
import { Link, Navigate, Outlet, Route, Routes, useNavigate, useParams } from "react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { session } from "./api"
import { UserContext, useVideos } from "./useVideos"
import Queue from "./Queue"

export default function App() {
  const client = useQueryClient()
  const navigate = useNavigate()

  // GET returns the active user or null. Wait before deciding which route is allowed.
  const user = useQuery({
    queryKey: ["session"],
    queryFn: ({ signal }) => session("GET", signal),
  })

  const auth = useMutation({
    mutationFn: (method: "POST" | "DELETE") => session(method),
    onSuccess: async name => {
      // An older session read must not overwrite a newer login or logout.
      await client.cancelQueries({ queryKey: ["session"] })
      client.setQueryData(["session"], name)
      client.removeQueries({ queryKey: ["videos"] })
      navigate(name ? "/" : "/login", { replace: true })
    },
  })

  if (user.isPending) return <p>Checking session…</p>
  if (user.isError) return <button onClick={() => user.refetch()}>Retry session</button>

  // Only one button is needed. Its action follows the current session.
  const name = user.data
  const account = (
    <button disabled={auth.isPending} onClick={() => auth.mutate(name ? "DELETE" : "POST")}>
      {name ? "Sign out" : "Demo sign in"}
    </button>
  )
  return (
    <UserContext value={name}>
      {auth.isError && <p role="alert">Session change failed. Try again.</p>}
      {name && <p>{name} {account}</p>}
      <Routes>
        <Route path="/login" element={name ? <Navigate to="/" replace /> : account} />
        {/* Outlet renders the matching child. The API checks the session separately. */}
        <Route element={name ? <Outlet /> : <Navigate to="/login" replace />}>
          <Route path="/" element={<Queue />} />
          <Route path="/videos/:id" element={<Details />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </UserContext>
  )
}

function Details() {
  const { id } = useParams()
  const query = useVideos()
  // URL parameters are strings. Compare IDs by value, never by array position.
  const video = query.data?.find(v => String(v.id) === id)

  // The tab title belongs to the browser. Restore it on unmount or before the next title.
  useEffect(() => {
    if (!video) return
    const previous = document.title
    document.title = video.title
    return () => { document.title = previous }
  }, [video])

  if (query.isPending) return <p>Loading…</p>
  if (query.isError) return <button onClick={() => query.refetch()}>Retry</button>
  return (
    <section>
      <h2>{video?.title ?? "Video not found"}</h2>
      {video && <p>{video.published ? "Published" : "Draft"}</p>}
      <Link to="/">Back to queue</Link>
    </section>
  )
}
