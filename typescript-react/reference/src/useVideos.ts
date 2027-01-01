import { createContext, useContext } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { changeVideo, getVideos, type Video } from "./api"

// Both routes read the same user. In a multi-user system use a stable account ID.
export const UserContext = createContext<string | null>(null)

function useVideoKey() {
  const user = useContext(UserContext)
  if (!user) throw new Error("Sign in before reading videos")
  return ["videos", user]
}

// A shared key lets the list and details reuse a single cached collection.
export function useVideos() {
  const queryKey = useVideoKey()
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => getVideos(signal),
  })
}

export function useSaveVideo() {
  const client = useQueryClient()
  const queryKey = useVideoKey()

  return useMutation({
    mutationFn: changeVideo,
    onSuccess: async (_, change) => {
      // POST generates a new ID. After adding or deleting, ask for the authoritative list.
      if (change.type !== "status") {
        await client.invalidateQueries({ queryKey })
        return
      }

      // PATCH accepted the exact boolean. Stop an older GET from replacing the edit.
      await client.cancelQueries({ queryKey })
      client.setQueryData<Video[]>(queryKey, old =>
        old?.map(v => v.id === change.id ? { ...v, published: change.published } : v)
      )
    },
  })
}
