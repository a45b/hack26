# Phase 1: The Walking Skeleton (The MVP)

We will build the first phase of the hackathon project as described in [mvp.md](file:///Users/kamaldev/Front-End/hackton/mvp.md).
The goal is to prove the AI can read an API spec, understand the user's natural language query, run the tool-calling loop, make the actual API call, and return the response to a basic React chat UI.

## User Review Required

> [!IMPORTANT]
> - **Git Branching:** We will create a new branch `phase-1` for this phase, commit our changes there, and prepare for subsequent phases.
> - **API Choice:** We will use [dummyjson.com/products](https://dummyjson.com/products) as our target API. A local, minified OpenAPI Swagger spec file (`swagger.json`) will be stored in the backend folder.
> - **LLM Integration:** We will use the Gemini API (with `@google/generative-ai`) as the orchestration engine. We will expect the Gemini API key to be set in a `.env` file in the backend directory.

## Open Questions

> [!IMPORTANT]
> 1. Do you have a Gemini API key we can use, or would you prefer we design the backend to accept an API key from the UI? (We will default to loading it from `.env` or allowing it to be supplied via request headers/UI).
> 2. Is there any specific port preference for the backend (e.g., `5001`) and frontend (e.g., `5173`)?

---

## Proposed Changes

We will create a multi-folder project structure:
- `/backend`: A Node.js Express server to handle API parsing, Gemini orchestration, and proxying requests.
- `/frontend`: A Vite + React application using Vanilla CSS following the design system in [DESIGN.md](file:///Users/kamaldev/Front-End/hackton/DESIGN.md).

### Backend Component

We will initialize a Node.js project in `/backend` with standard dependencies (`express`, `cors`, `dotenv`, `axios`, `@google/generative-ai`).

#### [NEW] [package.json](file:///Users/kamaldev/Front-End/hackton/backend/package.json)
Contains project configuration and dependencies.

#### [NEW] [swagger.json](file:///Users/kamaldev/Front-End/hackton/backend/swagger.json)
The hardcoded Swagger spec representing the subset of the [dummyjson.com/products](https://dummyjson.com/products) API.

#### [NEW] [parser.js](file:///Users/kamaldev/Front-End/hackton/backend/parser.js)
A utility to parse `swagger.json` and convert it into a Gemini-compatible tool schema format.

#### [NEW] [agent.js](file:///Users/kamaldev/Front-End/hackton/backend/agent.js)
The orchestration loop. It will take the user's query, send it along with the parsed tool schema to Gemini, execute the returned tool call using `axios`, and return the raw output.

#### [NEW] [server.js](file:///Users/kamaldev/Front-End/hackton/backend/server.js)
Express server entry point. Exposes `POST /api/chat` to orchestrate tool calling.

---

### Frontend Component

We will initialize a Vite + React project in `/frontend` using `npx -y create-vite@latest ./frontend --template react`.

#### [NEW] [index.css](file:///Users/kamaldev/Front-End/hackton/frontend/src/index.css)
The global stylesheet implementing the dark-themed design system from [DESIGN.md](file:///Users/kamaldev/Front-End/hackton/DESIGN.md) (surfaces, backgrounds, colors, typography pairing, and spacing).

#### [NEW] [App.jsx](file:///Users/kamaldev/Front-End/hackton/frontend/src/App.jsx)
The core React UI featuring the sidebar (showing active Swagger endpoints) and a chat window displaying message streams and raw `<pre>` JSON blocks.

---

## Verification Plan

### Automated Tests
- We will run a validation script `node test-agent.js` in `/backend` to test the parser and tool calling loop against the live API without the frontend.

### Manual Verification
- Run the Express server (`node server.js`) and Vite app (`npm run dev`) and test various natural queries:
  - *"Search for iPhone"* (should hit `/products/search?q=iPhone`)
  - *"List 5 products"* (should hit `/products?limit=5`)
  - *"Show products in smart-home category"* (should hit `/products/category/smart-home`)
  - Verify that the raw JSON responses are printed in `<pre>` blocks inside the chat.
