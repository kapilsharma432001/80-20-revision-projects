// Local practice server, shared by Vite dev and preview. No database or second process.
// Anyone can start the single demo account. Never deploy this as an identity service.
import { randomUUID } from "node:crypto"
import { json } from "node:stream/consumers"
import react from "@vitejs/plugin-react"
import { defineConfig, type Connect } from "vite"

function installApi(server: { middlewares: Connect.Server }) {
  // A Set lets us check whether a session ID is valid. Both sessions and
  // videos live in memory, so restarting Vite clears them.
  const sessions = new Set<string>()
  let videos: { id: number; title: string; published: boolean }[] = []
  let nextId = 1
  const cookie = "queue_demo"
  // The browser sends this cookie on /api requests. HttpOnly keeps it out
  // of page scripts and SameSite=Strict limits it to same-site requests.
  const attributes = "Path=/api; HttpOnly; SameSite=Strict"

  // Middleware handles a request before Vite serves files. Mounting it at
  // /api means a request to /api/videos arrives here with the path /videos.
  server.middlewares.use("/api", async (req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname
    // Extract our cookie from the header and check that the server still
    // recognizes it. A browser can keep an old cookie after a server restart.
    const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookie + "="))?.split("=")[1]
    const signedIn = token && sessions.has(token)
    // Skip the browser's HTTP cache. TanStack Query manages its own copy in memory.
    res.setHeader("Cache-Control", "no-store")

    // Send JSON that api.ts can read with response.json().
    function send(data: unknown) {
      res.setHeader("Content-Type", "application/json")
      res.end(JSON.stringify(data))
    }

    // Reject writes that the browser identifies as coming from another site.
    if (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site") {
      res.writeHead(403).end()
      return
    }

    if (path === "/session") {
      // Checking the session is allowed before login. null means signed out.
      if (req.method === "GET") return send(signedIn ? "Kapil" : null)
      // Signing in creates a fresh ID. Set-Cookie asks the browser to keep it.
      if (req.method === "POST") {
        if (token) sessions.delete(token)
        const id = randomUUID()
        sessions.add(id)
        res.setHeader("Set-Cookie", cookie + "=" + id + "; " + attributes)
        return send("Kapil")
      }
      // Signing out invalidates the ID here and expires the browser cookie.
      if (req.method === "DELETE") {
        if (token) sessions.delete(token)
        res.setHeader("Set-Cookie", cookie + "=; Max-Age=0; " + attributes)
        return send(null)
      }
      res.writeHead(405).end()
      return
    }

    // Check access even if someone calls the API directly. A 401 here causes
    // api.ts to throw SessionExpired, which main.tsx handles for the whole app.
    if (!signedIn) {
      res.writeHead(401).end()
      return
    }

    if (req.method === "GET" && path === "/videos") return send(videos)
    // PATCH and DELETE identify one video by the number in /videos/7.
    const id = Number(path.match(/^\/videos\/(\d+)$/)?.[1])
    const video = videos.find(v => v.id === id)

    try {
      // json(req) parses incoming text. Check its fields before changing the
      // list because the TypeScript types in api.ts only check the client code.
      if (req.method === "POST" && path === "/videos") {
        const body = await json(req)
        if (!body || typeof body !== "object" || !("title" in body) ||
            typeof body.title !== "string" || !body.title.trim()) {
          res.writeHead(400).end()
          return
        }
        // Put the new draft first and reserve the next ID for the next add.
        videos.unshift({ id: nextId++, title: body.title.trim(), published: false })
      } else if (req.method === "PATCH" && video) {
        const body = await json(req)
        if (!body || typeof body !== "object" || !("published" in body) ||
            typeof body.published !== "boolean") {
          res.writeHead(400).end()
          return
        }
        video.published = body.published
      } else if (req.method === "DELETE" && video) {
        videos = videos.filter(v => v.id !== id)
      } else {
        res.writeHead(404).end()
        return
      }
      // 204 tells the client the write succeeded without sending a response body.
      res.writeHead(204).end()
    } catch {
      res.writeHead(400).end()
    }
  })
}

export default defineConfig({
  // The React plugin supports component updates during development. The
  // second plugin installs the same local API for npm run dev and npm run preview.
  plugins: [
    react(),
    { name: "video-api", configureServer: installApi, configurePreviewServer: installApi },
  ],
})
