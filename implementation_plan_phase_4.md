# Phase 4: The Developer Expansion

This phase expands our market reach by targeting developers. We will introduce a lightweight VS Code extension and enable dynamic parsing of Microsoft's TypeSpec API specifications.

## User Review Required

> [!IMPORTANT]
> The VS Code extension will be generated inside a new `/vscode-ext` folder within your workspace. We will use the standard `vscode` Yeoman generator to scaffold the extension. 

## Open Questions

> [!WARNING]
> 1. When the user uploads a TypeSpec string to the backend, do we want to completely *replace* the active `dummyjson` specification with the new one, or just parse it and return the OpenAPI structure for them to see? (I assume we will replace it dynamically so the agent can start calling the new APIs).
> 2. Should we install `@typespec/openapi3` as well, since `@typespec/compiler` usually requires it to generate OpenAPI JSON?

## Proposed Changes

### 1. VS Code Extension (`/vscode-ext`)
#### [NEW] `/vscode-ext`
- Scaffold a new VS Code Extension using standard TS/JS.
- Create a `WebviewViewProvider` to render a sidebar panel.
- The sidebar will contain a simple chat UI (input box + message list).
- The extension acts as a thin client: when the user types a prompt, it sends an HTTP POST request to your existing `http://localhost:5001/api/chat` backend and renders the response in the sidebar.

### 2. TypeSpec Ingestion (`/backend`)
#### [MODIFY] `backend/package.json`
- Install `@typespec/compiler` and `@typespec/openapi3` to support compiling `.tsp` files to OpenAPI.

#### [NEW] `backend/typespecHelper.js`
- Create a helper module that takes a raw TypeSpec string, writes it to a temporary `.tsp` file, compiles it to an OpenAPI JSON document, and parses it using our existing `parser.js`.

#### [MODIFY] `backend/server.js`
- Add a new endpoint: `POST /api/typespec`.
- The endpoint will accept raw TypeSpec text, run it through `typespecHelper.js`, and overwrite the globally active `parsedSwagger` variable, dynamically teaching the agent a brand-new API on the fly.

## Verification Plan

### Automated Tests
- Create a script `test-typespec.js` that submits a basic "Hello World" TypeSpec string to the backend and verifies that the agent correctly parses the new tools.

### Manual Verification
- Run the VS Code extension host locally (`F5` in VS Code) to verify the sidebar loads.
- Submit a chat prompt in the sidebar and ensure it successfully hits the backend and returns the response.
