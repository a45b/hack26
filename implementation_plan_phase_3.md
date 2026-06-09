# Phase 3: The Data Cruncher (DuckDB Integration)

This phase introduces an in-memory DuckDB instance to handle analytical, math, and aggregation queries over large JSON arrays fetched from the API, rather than sending the raw arrays straight to the UI or passing huge payloads back to the LLM.

## User Review Required

> [!IMPORTANT]
> Please review the approach for the DuckDB intercept logic. We will be adding `duckdb` as a dependency and executing a secondary LLM call to generate SQL when the API returns an array.

## Open Questions

> [!WARNING]
> 1. Should DuckDB be invoked for *every* API response that returns an array, or only when we detect the user is asking an analytical/math question?
> 2. For the table name in DuckDB, we can use a generic name like `api_data` for the session, or attempt to name it based on the endpoint (e.g., `products`). I propose using a generic `api_data` table to keep the SQL generation prompt simple. Does this sound good?

## Proposed Changes

### Backend Dependencies
We will install the `duckdb` package.

### `backend/duckdbHelper.js`
#### [NEW] backend/duckdbHelper.js
Create a new module to:
1. Initialize an in-memory DuckDB database.
2. Accept a JSON array and dynamically load it into a DuckDB table (e.g., `api_data`).
3. Extract the schema (column names and types) from the table.
4. Execute SQL queries and return the results.

### `backend/agent.js`
#### [MODIFY] backend/agent.js
Update the agent loop (`runAgent`):
1. **The Intercept**: After `executeApiCall` runs, if the result data contains a large array (e.g., `execResult.data.products`), we intercept it.
2. **Memory Map**: Dump this array into DuckDB using `duckdbHelper.js`.
3. **The Second LLM Call**: 
   - Prompt Gemini with the user's original query and the extracted DuckDB table schema.
   - Ask Gemini to output a raw SQL query to answer the user's question.
4. **Execute**: Run the generated SQL query against DuckDB.
5. **Return**: Pass the smaller, aggregated SQL result back to the primary Gemini chat (in step 3 of the existing loop) instead of the massive raw array. Gemini will then generate the final structured JSON (`ui_type`, `ui_data`) for the frontend.

## Verification Plan

### Automated Tests
- Run `node test-agent.js` with a query like `"What is the total price of all products?"` to verify DuckDB loads the data, executes `SUM(price)`, and returns a single value.

### Manual Verification
- Start the backend and frontend.
- Ask in the UI: "What is the average rating of the products?"
- Verify the UI displays the correct aggregated number in a text or card format instead of attempting to list 30 products.
