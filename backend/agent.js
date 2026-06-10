import axios from 'axios';
import dotenv from 'dotenv';
import { loadDataAndGetSchema, executeSql } from './duckdbHelper.js';

dotenv.config();

/**
 * Executes the actual API request against the DummyJSON server
 */
async function executeApiCall(name, args, apiMetadata) {
  const meta = apiMetadata[name];
  if (!meta) {
    throw new Error(`Unknown API endpoint mapping for tool: ${name}`);
  }

  const { method, route, baseUrl, paramMapping, hasBody } = meta;
  
  // 1. Interpolate path parameters and collect query/body params
  let url = `${baseUrl}${route}`;
  const queryParams = {};
  const bodyData = {};

  for (const [key, value] of Object.entries(args)) {
    const mapping = paramMapping[key];
    if (mapping) {
      if (mapping.in === 'path') {
        url = url.replace(`{${key}}`, encodeURIComponent(String(value)));
      } else if (mapping.in === 'query') {
        queryParams[key] = value;
      } else if (mapping.in === 'body') {
        bodyData[key] = value;
      }
    }
  }

  // 2. Perform request using axios
  const config = {
    method,
    url,
    params: queryParams,
    data: hasBody ? bodyData : undefined,
    headers: {
      'Content-Type': 'application/json'
    }
  };

  const startTime = Date.now();
  try {
    const response = await axios(config);
    return {
      success: true,
      url,
      method,
      status: response.status,
      durationMs: Date.now() - startTime,
      data: response.data
    };
  } catch (error) {
    return {
      success: false,
      url,
      method,
      status: error.response?.status || 500,
      durationMs: Date.now() - startTime,
      error: error.response?.data || error.message
    };
  }
}

/**
 * Handles the complete Agent Loop:
 * 1. Sends prompt + tools to Gemini
 * 2. If Gemini requests a tool execution, performs it
 * 3. Sends results back to Gemini for final summary
 * 4. Returns structured results to the client
 */
export async function runAgent(userPrompt, parsedSwagger) {
  const { tools, apiMetadata } = parsedSwagger;

  const OLLAMA_URL = 'http://localhost:11434/api/chat';
  const OLLAMA_MODEL = 'qwen3-vl:2b'; // Using qwen3-vl:2b for fast local testing

  // Convert Gemini tools schema to OpenAI/Ollama schema
  const ollamaTools = tools[0].functionDeclarations.map(fn => ({
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: fn.parameters
    }
  }));

  const systemInstruction = `You are an API Gateway Assistant helping users orchestrate APIs based on their uploaded Swagger specifications.
Guidelines:
1. Review the provided tool definitions (APIs).
2. If the user's intent requires an API, call the appropriate tool.
3. CRITICAL: If a required parameter is missing from the user's prompt, DO NOT guess it. Ask the user for the missing parameter.
4. You may chain API calls. If the first API returns data needed for the second API, use it and make the second tool call in your next turn.
5. Once you have all the data you need, generate your final JSON response.

CRITICAL: When you are NOT making a tool call, you MUST format your final text response as a valid JSON object matching this schema:
{
  "message": "A polite, conversational explanation of the API results or your answer",
  "ui_type": "table" | "card" | "text",
  "ui_data": <array of objects if ui_type is 'table', or a single object if 'card', or null if 'text'>
}

Rules for ui_type selection:
- Use "table" if the API response contains a list/array of items. Extract the array of items from the payload.
- Use "card" if the API response is a single object.
- Use "text" if you are just answering a question, greeting the user, or asking for missing parameters.

Always output ONLY valid JSON when completing the conversation.`;

  let messages = [
    { role: 'system', content: systemInstruction },
    { role: 'user', content: userPrompt }
  ];

  const toolExecutions = [];

  // Step 1: Send user prompt to Ollama
  let response = await axios.post(OLLAMA_URL, {
    model: OLLAMA_MODEL,
    messages: messages,
    tools: ollamaTools,
    format: 'json',
    stream: false
  });

  let msgResponse = response.data.message;

  // Step 2: Loop to handle multi-step tool calling
  let iterations = 0;
  const maxIterations = 5;

  while (msgResponse.tool_calls && msgResponse.tool_calls.length > 0 && iterations < maxIterations) {
    iterations++;
    messages.push(msgResponse); // Append assistant's tool call message

    for (const toolCall of msgResponse.tool_calls) {
      const { name, arguments: args } = toolCall.function;
      
      // Execute API Call
      const execResult = await executeApiCall(name, args, apiMetadata);
      
      let finalDataToReturn = execResult.data;

      // Phase 3: DuckDB Intercept
      if (execResult.success && execResult.data) {
        let arrayToProcess = null;
        if (Array.isArray(execResult.data)) {
          arrayToProcess = execResult.data;
        } else {
          for (const key of Object.keys(execResult.data)) {
            if (Array.isArray(execResult.data[key]) && execResult.data[key].length > 0) {
              arrayToProcess = execResult.data[key];
              break;
            }
          }
        }

        if (arrayToProcess) {
          try {
            console.log(`[DuckDB] Intercepted array of length ${arrayToProcess.length}. Loading into DuckDB...`);
            const schema = await loadDataAndGetSchema(arrayToProcess, 'api_data');
            
            const sqlPrompt = `
You are a SQL generator. The user asked: "${userPrompt}"
I have loaded the API data into a DuckDB table named \`api_data\`.
The schema of \`api_data\` is:
${schema}

Based on the user's request, generate a valid SQL query to run against this DuckDB table to answer their question. 
Only output the raw SQL query, nothing else. Do not use markdown formatting like \`\`\`sql ... \`\`\`.
`;
            
            const sqlResponse = await axios.post(OLLAMA_URL, {
              model: OLLAMA_MODEL,
              messages: [{ role: 'user', content: sqlPrompt }],
              stream: false
            });
            const sqlQuery = sqlResponse.data.message.content.replace(/\`\`\`sql|\`\`\`/g, '').trim();
            
            console.log("[DuckDB] Generated SQL:", sqlQuery);
            const duckDbResult = await executeSql(sqlQuery);
            console.log(`[DuckDB] Execution returned ${duckDbResult.length} rows.`);
            
            finalDataToReturn = { sql_executed: sqlQuery, result: duckDbResult };
            
          } catch (err) {
            console.error("[DuckDB] Intercept Error:", err);
          }
        }
      }

      toolExecutions.push({
        name,
        args,
        ...execResult,
        data: finalDataToReturn
      });

      // Append tool result to messages
      messages.push({
        role: 'tool',
        content: JSON.stringify(execResult.success ? finalDataToReturn : { error: execResult.error })
      });
    }

    // Step 3: Send function call response back to Ollama to get next step or final JSON
    response = await axios.post(OLLAMA_URL, {
      model: OLLAMA_MODEL,
      messages: messages,
      tools: ollamaTools, // keep sending tools so it can chain
      format: 'json',
      stream: false
    });
    msgResponse = response.data.message;
  }

  // Parse final response
  const rawText = msgResponse.content;
  try {
    const parsed = JSON.parse(rawText);
    return {
      message: parsed.message || 'Results processed.',
      ui_type: parsed.ui_type || 'text',
      ui_data: parsed.ui_data || null,
      toolCalls: toolExecutions
    };
  } catch (e) {
    return {
      message: rawText,
      ui_type: 'text',
      ui_data: null,
      toolCalls: toolExecutions
    };
  }
}
