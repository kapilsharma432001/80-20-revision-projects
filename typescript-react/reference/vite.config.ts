// Local practice server, shared by Vite dev and preview. No database or second process.
// Anyone can start the single demo account. Never deploy this as an identity service.
import { randomUUID } from "node:crypto"
import { json } from "node:stream/consumers"
import react from "@vitejs/plugin-react"
import { defineConfig, type Connect } from "vite"

function installApi(server: { middlewares: Connect.Server }) {
  const sessions = new Set<string>()
  let videos: { id: number; title: string; published: boolean }[] = []
  let nextId = 1
  const cookie = "queue_demo"
  const attributes = "Path=/api; HttpOnly; SameSite=Strict"

  server.middlewares.use("/api", async (req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname
    const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookie + "="))?.split("=")[1]
    const signedIn = token && sessions.has(token)
    res.setHeader("Cache-Control", "no-store")

    function send(data: unknown) {
      res.setHeader("Content-Type", "application/json")
      res.end(JSON.stringify(data))
    }

    // These checks keep the mock focused on browser requests from the same app.
    if (req.method !== "GET" && req.headers["sec-fetch-site"] === "cross-site") {
      res.writeHead(403).end()
      return
    }

    if (path === "/session") {
      if (req.method === "GET") return send(signedIn ? "Kapil" : null)
      if (req.method === "POST") {
        if (token) sessions.delete(token)
        const id = randomUUID()
        sessions.add(id)
        res.setHeader("Set-Cookie", cookie + "=" + id + "; " + attributes)
        return send("Kapil")
      }
      if (req.method === "DELETE") {
        if (token) sessions.delete(token)
        res.setHeader("Set-Cookie", cookie + "=; Max-Age=0; " + attributes)
        return send(null)
      }
      res.writeHead(405).end()
      return
    }

    // React can hide screens. Only the server can enforce access to this API.
    if (!signedIn) {
      res.writeHead(401).end()
      return
    }

    if (req.method === "GET" && path === "/videos") return send(videos)
    const id = Number(path.match(/^\/videos\/(\d+)$/)?.[1])
    const video = videos.find(v => v.id === id)

    try {
      if (req.method === "POST" && path === "/videos") {
        const body = await json(req)
        if (!body || typeof body !== "object" || !("title" in body) ||
            typeof body.title !== "string" || !body.title.trim()) {
          res.writeHead(400).end()
          return
        }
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
      res.writeHead(204).end()
    } catch {
      res.writeHead(400).end()
    }
  })
}

export default defineConfig({
  plugins: [
    react(),
    { name: "video-api", configureServer: installApi, configurePreviewServer: installApi },
  ],
})
