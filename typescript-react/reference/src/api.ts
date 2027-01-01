// Write api.ts in this order
// 1. Define Video and the three operations in Change.
// 2. Create SessionExpired, then write request to handle HTTP errors, including 401.
// 3. Write session to check, start or end a session.
// 4. Write getVideos to fetch the list and pass along the cancellation signal.
// 5. Write changeVideo to choose the URL, method and body for each operation.

// An interface describes the fields each video must have. readonly tells
// TypeScript to flag attempts to reassign the ID that the server chose.
export interface Video {
  readonly id: number
  title: string
  published: boolean
}

// The | joins three possible shapes into a union. Checking change.type lets
// TypeScript figure out which fields exist, such as title for an add.
export type Change =
  | { type: "add"; title: string }
  | { type: "status"; id: number; published: boolean }
  | { type: "delete"; id: number }

// Extending Error gives us a message and a distinct type that handleError
// in main.tsx can recognize with instanceof, even with an empty class body.
export class SessionExpired extends Error {}

// RequestInit describes fetch options such as the HTTP method and request body.
// A relative URL sends requests to the same Vite server that served the page,
// so the browser includes the session cookie when one is available.
async function request(path: string, options: RequestInit) {
  const response = await fetch("/api" + path, options)

  // fetch can return a response even for HTTP errors. Throwing rejects the
  // promise so TanStack Query runs its error handler. Only 401 means sign in again.
  if (response.status === 401) throw new SessionExpired("Sign in again")
  if (!response.ok) throw new Error("Request failed (" + response.status + ")")
  return response
}

// GET checks the session, POST starts it and DELETE ends it. The returned
// promise resolves to the user's name or null when signed out.
export async function session(method: "GET" | "POST" | "DELETE", signal?: AbortSignal): Promise<string | null> {
  const response = await request("/session", { method, signal })
  // unknown makes us check the JSON value before using it as a name.
  const user: unknown = await response.json()
  if (user === null || typeof user === "string") return user
  throw new Error("Invalid session response")
}

// An AbortSignal lets TanStack Query tell fetch to stop an outdated request.
export async function getVideos(signal: AbortSignal): Promise<Video[]> {
  const response = await request("/videos", { signal })
  // This exercise controls the mock API. A type annotation alone cannot validate JSON.
  return response.json()
}

// Promise<void> lets the caller wait for the write without expecting data back.
export async function changeVideo(change: Change): Promise<void> {
  if (change.type === "delete") {
    await request("/videos/" + change.id, { method: "DELETE" })
    return
  }

  // POST adds a new draft to the collection. PATCH changes just the
  // published field of the video identified by the ID in the URL.
  const adding = change.type === "add"
  const path = adding ? "/videos" : "/videos/" + change.id
  const body = adding ? { title: change.title } : { published: change.published }

  // JSON.stringify turns the object into text. The header tells the server
  // how to read that text.
  await request(path, {
    method: adding ? "POST" : "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  // Video writes return 204 (success with no body). Parsing empty JSON would fail.
}
