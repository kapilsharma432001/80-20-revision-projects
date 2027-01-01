// One-time setup. A single client keeps its cache across renders and route changes.
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SessionExpired } from "./api"
import App from "./App"

// A server restart can remove a session while a protected screen is still open.
// Treat a 401 from a read or a write as sign-out. Other errors stay on the screen.
function handleError(error: Error) {
  if (error instanceof SessionExpired) {
    client.setQueryData(["session"], null)
    client.removeQueries({ queryKey: ["videos"] })
  }
}

const client = new QueryClient({
  queryCache: new QueryCache({ onError: handleError }),
  mutationCache: new MutationCache({ onError: handleError }),
  defaultOptions: {
    // Vite runs locally even when the machine has no Internet connection.
    queries: { networkMode: "always", retry: false, staleTime: 15_000 },
    mutations: { networkMode: "always" },
  },
})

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
