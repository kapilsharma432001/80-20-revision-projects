# Video Queue · React + TypeScript

Build a video queue with demo sign-in, filtering, publishing and a details page. Read the [feature brief](reference/PRACTICE.md) before you start. Use Node.js 24 and npm.

Work in **practice/**. The [reference app](#run-the-reference-app) has its own dependencies and lockfile. Start each set of instructions from the repository root.

## 1. Start a fresh attempt

```sh
cd typescript-react/practice

# Create package.json with npm's defaults
npm init -y

# Render React components in the browser
npm install react react-dom

# Navigate between login, queue and video details
npm install react-router

# Cache API responses and manage writes
npm install @tanstack/react-query

# Type-check the code and run a React development server
npm install -D typescript vite @vitejs/plugin-react

# Give TypeScript definitions for React, the browser renderer and Node APIs
npm install -D @types/react @types/react-dom @types/node

# Catch common coding mistakes
npm install -D oxlint
```

npm saves application packages under `dependencies`. The `-D` flag saves tools and type definitions under `devDependencies`.

| Package | What it does here |
| --- | --- |
| `react` / `react-dom` | React provides components and hooks. React DOM mounts the app into the page. |
| `react-router` | Matches URLs to screens and reads the video ID from the URL. |
| `@tanstack/react-query` | Tracks loading and errors, caches the queue and refreshes it after edits. |
| `typescript` | Checks component props, API data and function calls before the build. |
| `vite` / `@vitejs/plugin-react` | Vite serves and builds the app. The plugin enables React Fast Refresh while editing. |
| `@types/react` / `@types/react-dom` | Describe JSX, hooks and the React DOM APIs to TypeScript. |
| `@types/node` | Describes Node APIs used by the mock server in Vite. |
| `oxlint` | Flags suspicious code such as unused expressions. |

## 2. Configure the project in VS Code

Open `practice/package.json`. Replace the existing `type` and `scripts` fields with the ones below. Keep the other fields, including both dependency lists. Setting `type` to `module` tells Node to use ES modules.

```json
{
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "oxlint src vite.config.ts",
    "preview": "vite preview"
  }
}
```

Create these files beside `package.json`. The links show the working versions.

| File | What to configure |
| --- | --- |
| [tsconfig.json](reference/tsconfig.json) | Use `"files": []` and put both TypeScript projects in `references` so `tsc -b` checks them together. |
| [tsconfig.app.json](reference/tsconfig.app.json) | Include `src`. Enable DOM types, `strict` checks, `react-jsx` and `bundler` module resolution. Use `noEmit` because Vite produces the JavaScript. |
| [tsconfig.node.json](reference/tsconfig.node.json) | Include `vite.config.ts`. Use Node types and `nodenext` because Vite runs its configuration outside the browser. |
| [vite.config.ts](reference/vite.config.ts) | Register the React plugin and the local API for development and preview. |
| [index.html](reference/index.html) | Give React a mount point and load the entry module. |

Start with this inside the HTML body.

```html
<div id="root"></div>
<script type="module" src="/src/main.tsx"></script>
```

For your first render, this minimal Vite configuration is enough.

```ts
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({ plugins: [react()] })
```

**Before testing sign-in**, use the full [Vite configuration](reference/vite.config.ts) in your practice folder. It includes the in-memory API. You can copy that file while learning React or implement the endpoints yourself from the [API table](reference/PRACTICE.md#supplied-api).

## 3. Build the app

Create a `src` folder in VS Code. Start with a heading in `App.tsx` and mount it from `main.tsx`. Run `npm run dev` and check that the heading appears before adding features.

| File | What to build |
| --- | --- |
| `main.tsx` | Mount React with `createRoot`. Wrap the app in the router and a single query client provider. |
| `App.tsx` | Add login, protected routes, session restoration, sign-out and the details screen. |
| `api.ts` | Define the video type and write typed HTTP functions. Handle errors and empty responses. |
| `useVideos.ts` | Share query keys and hooks for reading and updating the queue. |
| `Queue.tsx` | Build the add form, search, filters, counts, status changes and delete action. |

## 4. Check your work

Run these in `practice/`. Stop the current server with Ctrl+C before switching servers.

```sh
# Open the local URL printed by Vite and test the app
npm run dev

# Check for coding mistakes
npm run lint

# Check TypeScript, then build into dist/
npm run build

# Try the finished build locally
npm run preview
```

Use the [checklist](reference/CHECKLIST.md), compare your code with [the solution](reference/src/), then review the [revision notes](reference/REVISION.md).

**To repeat**, stop the server and manually clear only the contents of `typescript-react/practice/` in VS Code. Keep `.gitkeep`. Git ignores your practice work, so save anything you want to keep elsewhere first. Start again at step 1 and try using fewer hints.

## Run the reference app

From the repository root in a fresh terminal, run the following.

```sh
cd typescript-react/reference

# Install the versions recorded in this project's package-lock.json
npm ci

# Start the app and its local API together
npm run dev
```

Open the URL Vite prints and click **Demo sign in**. No credentials or database are needed. Restarting the server clears the session and queue.

Once manual setup feels familiar, you can scaffold a separate project with `npm create vite@latest my-app -- --template react-ts` and spend more time practicing React.
