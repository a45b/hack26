# Phase 2: The "Wow" UI (The Adaptive Renderer)

We will build the second phase of the hackathon project as described in [mvp.md](file:///Users/kamaldev/Front-End/hackton/mvp.md).
The goal is to stop showing raw JSON printouts for final outputs and instead render structured UI components (such as Data Tables and detail Cards) using the style guidelines defined in [DESIGN.md](file:///Users/kamaldev/Front-End/hackton/DESIGN.md).

## User Review Required

> [!IMPORTANT]
> - **Git Branching:** We will checkout a new branch `phase-2` from `phase-1` for this implementation.
> - **Structured AI Responses:** We will configure the Gemini model in the backend to return JSON format (`responseMimeType: "application/json"`) for its final summaries.
> - **Vanilla CSS UI:** Instead of importing Tailwind/shadcn libraries, we will expand our custom Vanilla CSS stylesheet with components that match `DESIGN.md`'s typography and color schemes.

## Open Questions

> [!NOTE]
> None. The design guidelines are fully specified in [DESIGN.md](file:///Users/kamaldev/Front-End/hackton/DESIGN.md). We will use a Fixed-Fluid layout, Indigo accents, Slate containers, and monospaced Data cells.

---

## Proposed Changes

We will modify existing files in `/backend` and `/frontend`.

### Backend Component

#### [MODIFY] [agent.js](file:///Users/kamaldev/Front-End/hackton/backend/agent.js)
- Update model creation with `generationConfig: { responseMimeType: "application/json" }`.
- Modify system instructions to mandate JSON output structure:
  ```json
  {
    "message": "Conversational explanation of results",
    "ui_type": "table" | "card" | "text",
    "ui_data": [...] | {...} | null
  }
  ```
- Parse the JSON response from Gemini before sending it to the frontend.

---

### Frontend Component

#### [MODIFY] [index.css](file:///Users/kamaldev/Front-End/hackton/frontend/src/index.css)
- Implement CSS classes for the adaptive rendering system:
  - `.data-table-container` & `.data-table`: Beautiful slate-colored tables with monospaced data, hover highlights, and headers.
  - `.data-card`: Sleek details card with Indigo accent outlines, category badges, and typography conforming to `DESIGN.md`.
  - `.data-card-grid`: Grid layouts for multi-field cards.

#### [MODIFY] [App.jsx](file:///Users/kamaldev/Front-End/hackton/frontend/src/App.jsx)
- Update state structure to handle structured JSON messages.
- Build the **Component Switcher** in the message list:
  - If `ui_type === 'table'`, dynamically inspect headers and render `.data-table`.
  - If `ui_type === 'card'`, render the fields as a `.data-card`.
  - If `ui_type === 'text'`, render conversational text as before.

---

## Verification Plan

### Automated Tests
- None needed; UI changes will be verified manually.

### Manual Verification
- Query *"List 5 products"* -> Verify a clean, styled Data Table renders.
- Query *"Find iPhone 9"* or *"Get product with ID 1"* -> Verify a detailed product card renders with price formats.
- Query *"Hello"* -> Verify conversational text renders without tables or cards.
