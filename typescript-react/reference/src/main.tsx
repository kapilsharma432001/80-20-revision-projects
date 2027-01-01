// Write main.tsx in this order
// 1. Import React's StrictMode, createRoot, BrowserRouter, the React Query tools, SessionExpired and App.
// 2. Write handleError to clear the session and cached videos when the session expires.
// 3. Create one QueryClient and connect handleError to both the query and mutation caches.
// 4. Call createRoot on #root and render App inside StrictMode, BrowserRouter and QueryClientProvider.

// This file runs when the page loads. It sets up the services that App will use.
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SessionExpired } from "./api"
import App from "./App"

// api.ts throws SessionExpired when the server responds with HTTP 401.
// instanceof checks the error type so a network failure won't sign the user out.
// This function runs later, after the client below has been created.
function handleError(error: Error) {
  if (error instanceof SessionExpired) {
    // The first argument identifies the cached entry. The second sets its value.
    // App reads null as signed out and redirects to the login screen.
    client.setQueryData(["session"], null)
    // This key matches every video list whose key starts with "videos".
    // Removing local copies leaves the videos on the server intact.
    client.removeQueries({ queryKey: ["videos"] })
  }
}

// QueryClient manages the app's local copies of server data. Creating it outside
// React components lets every screen reuse the same cache across renders.
const client = new QueryClient({
  // QueryCache stores the data and status of reads, such as loading the queue.
  queryCache: new QueryCache({ onError: handleError }),
  // MutationCache tracks writes, such as adding a video, and whether they succeeded.
  // Both reads and writes can fail with a 401, so both call the same error handler.
  mutationCache: new MutationCache({ onError: handleError }),
  // Individual queries and mutations can override these defaults.
  defaultOptions: {
    // Vite serves our API on this computer, so it can work without internet access.
    // "always" lets reads and writes start even when the browser reports being offline.
    // retry: false lets the user decide when to retry a failed read.
    // staleTime keeps data fresh for 15 seconds. Expiry alone doesn't trigger a fetch.
    queries: { networkMode: "always", retry: false, staleTime: 15_000 },
    mutations: { networkMode: "always" },
  },
})

// createRoot gives React control of the #root element in index.html.
// render displays App inside three wrappers, each with a different job.
// StrictMode runs extra checks during development.
// BrowserRouter keeps the current screen in sync with the browser URL.
// QueryClientProvider lets hooks like useQueryClient() access the client above.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={client}>
        <main>
          <h1>Video Queue</h1>
          <App />
        </main>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
