// Write useVideos.ts in this order
// 1. Import the React and React Query hooks, API functions and Video type.
// 2. Create UserContext, then write useVideoKey to build a cache key for the current user.
// 3. Write useVideos to fetch the list with useQuery and that key.
// 4. Write useSaveVideo with useMutation and changeVideo.
// 5. In onSuccess, refetch after adding or deleting and update the cache directly for status changes.

import { createContext, useContext } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { changeVideo, getVideos, type Video } from "./api"

// Context lets App share the signed-in name with nested components without
// passing it through every component as a prop. The fallback value is null.
export const UserContext = createContext<string | null>(null)

// A query key identifies a cache entry. Including the user gives each account
// its own list. This demo has one name. A multi-user app should use a stable ID.
function useVideoKey() {
  const user = useContext(UserContext)
  if (!user) throw new Error("Sign in before reading videos")
  return ["videos", user]
}

// This custom hook packages the same read for Queue and Details. useQuery
// returns cached data and loading/error state, and runs queryFn when it needs data.
export function useVideos() {
  const queryKey = useVideoKey()
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => getVideos(signal),
  })
}

// useQueryClient gets the client provided in main.tsx. Use the same key as
// useVideos so a successful edit updates the list that both screens read.
export function useSaveVideo() {
  const client = useQueryClient()
  const queryKey = useVideoKey()

  // Calling save.mutate(change) in Queue passes that change to changeVideo.
  return useMutation({
    mutationFn: changeVideo,
    // The first argument (_) is the unused result. The second is the original change.
    onSuccess: async (_, change) => {
      // Adding or deleting changes which videos exist. Invalidation marks the
      // list stale and refetches it if in use, including any new server-assigned ID.
      if (change.type !== "status") {
        await client.invalidateQueries({ queryKey })
        return
      }

      // We already know the saved status. Cancel any older read so its response
      // can't overwrite the edit, then update the cache without another request.
      await client.cancelQueries({ queryKey })
      // map builds a new list. The spread copies the matching video so we can
      // replace its published field without changing the original object.
      client.setQueryData<Video[]>(queryKey, old =>
        old?.map(v => v.id === change.id ? { ...v, published: change.published } : v)
      )
    },
  })
}
