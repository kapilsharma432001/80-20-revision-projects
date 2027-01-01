// Write api.ts in this order
// 1. Define Video and the three operations in Change.
// 2. Create SessionExpired, then write request to handle HTTP errors, including 401.
// 3. Write session to check, start or end a session.
// 4. Write getVideos to fetch the list and pass along the cancellation signal.
// 5. Write changeVideo to choose the URL, method and body for each operation.

// All paths use the Vite origin, so the browser sends the session cookie.
export interface Video {
  readonly id: number
  title: string
  published: boolean
}

// The operation tells TypeScript which other fields must exist.
export type Change =
  | { type: "add"; title: string }
  | { type: "status"; id: number; published: boolean }
  | { type: "delete"; id: number }

export class SessionExpired extends Error {}

async function request(path: string, options: RequestInit) {
  const response = await fetch("/api" + path, options)

  // A failed HTTP status still resolves fetch. Throw so Query sees an error.
  if (response.status === 401) throw new SessionExpired("Sign in again")
  if (!response.ok) throw new Error("Request failed (" + response.status + ")")
  return response
}

// A missing session is an ordinary signed-out state. A network failure is different.
export async function session(method: "GET" | "POST" | "DELETE", signal?: AbortSignal): Promise<string | null> {
  const response = await request("/session", { method, signal })
  const user: unknown = await response.json()
  if (user === null || typeof user === "string") return user
  throw new Error("Invalid session response")
}

export async function getVideos(signal: AbortSignal): Promise<Video[]> {
  const response = await request("/videos", { signal })
  // This exercise controls the mock API. A type annotation alone cannot validate JSON.
  return response.json()
}

export async function changeVideo(change: Change): Promise<void> {
  if (change.type === "delete") {
    await request("/videos/" + change.id, { method: "DELETE" })
    return
  }

  const adding = change.type === "add"
  const path = adding ? "/videos" : "/videos/" + change.id
  const body = adding ? { title: change.title } : { published: change.published }

  await request(path, {
    method: adding ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  // All writes return 204. Parsing an empty response as JSON would throw.
}
