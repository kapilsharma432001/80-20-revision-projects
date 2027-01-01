// Write App.tsx in this order
// 1. Import the hooks, routing components, session API, user context and Queue.
// 2. Start App with useQueryClient and useNavigate, then restore the session with useQuery.
// 3. Use useMutation for sign-in and sign-out. Handle loading and errors before showing the account.
// 4. Set up the login route and provide the user to the protected queue and details routes.
// 5. Write Details to find the video by URL ID and useEffect to set and restore the tab title.

import { useEffect } from "react"
import { Link, Navigate, Outlet, Route, Routes, useNavigate, useParams } from "react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { session } from "./api"
import { UserContext, useVideos } from "./useVideos"
import Queue from "./Queue"

export default function App() {
  // These hooks give us the shared cache manager and a function for changing
  // the URL from code, such as after a successful login.
  const client = useQueryClient()
  const navigate = useNavigate()

  // On page reload, the session cookie can still be valid. useQuery checks
  // with the server and stores the result under the ["session"] key.
  const user = useQuery({
    queryKey: ["session"],
    queryFn: ({ signal }) => session("GET", signal),
  })

  // A mutation changes server data. The button below calls auth.mutate
  // with POST to sign in or DELETE to sign out.
  const auth = useMutation({
    mutationFn: (method: "POST" | "DELETE") => session(method),
    onSuccess: async name => {
      // An older session read must not overwrite a newer login or logout.
      await client.cancelQueries({ queryKey: ["session"] })
      // Save the returned name or null and discard video lists from the old session.
      client.setQueryData(["session"], name)
      client.removeQueries({ queryKey: ["videos"] })
      // replace overwrites the current history entry so Back skips this redirect.
      navigate(name ? "/" : "/login", { replace: true })
    },
  })

  // Wait for a successful check before treating a missing name as signed out.
  if (user.isPending) return <p>Checking session…</p>
  if (user.isError) return <button onClick={() => user.refetch()}>Retry session</button>

  // Disable the button while the request runs to prevent duplicate submissions.
  const name = user.data
  const account = (
    <button disabled={auth.isPending} onClick={() => auth.mutate(name ? "DELETE" : "POST")}>
      {name ? "Sign out" : "Demo sign in"}
    </button>
  )
  // UserContext shares the name with the video hooks inside the matched route.
  return (
    <UserContext value={name}>
      {auth.isError && <p role="alert">Session change failed. Try again.</p>}
      {name && <p>{name} {account}</p>}
      {/* Routes chooses a screen by URL. Navigate redirects as soon as it renders. */}
      <Routes>
        <Route path="/login" element={name ? <Navigate to="/" replace /> : account} />
        {/* Both child routes share this check. Outlet shows the matching screen
            for a signed-in user. The API also checks access on every video request. */}
        <Route element={name ? <Outlet /> : <Navigate to="/login" replace />}>
          <Route path="/" element={<Queue />} />
          <Route path="/videos/:id" element={<Details />} />
        </Route>
        {/* The wildcard catches unknown URLs and sends the user home. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </UserContext>
  )
}

function Details() {
  // useParams reads :id from the route. For /videos/7, id is the string "7".
  const { id } = useParams()
  const query = useVideos()
  // ?. skips the search until the list is available. Convert numeric IDs to
  // strings for comparison because a video's position can change after a delete.
  const video = query.data?.find(v => String(v.id) === id)

  // useEffect updates the browser tab after rendering. [video] tells React to
  // repeat the effect when the video changes. The returned function restores
  // the previous title before the next effect or when we leave this screen.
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
