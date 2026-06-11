import axios from 'axios';
import dotenv from 'dotenv';
import { loadDataAndGetSchema, executeSql } from './duckdbHelper.js';
import { GoogleGenerativeAI } from '@google/generative-ai';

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
  let requestBody = undefined;

  for (const [key, value] of Object.entries(args)) {
    const mapping = paramMapping[key];
    if (mapping) {
      if (mapping.in === 'path') {
        url = url.replace(`{${key}}`, encodeURIComponent(String(value)));
      } else if (mapping.in === 'query') {
        queryParams[key] = value;
      } else if (mapping.in === 'body') {
        if (key === 'body') {
          try {
            requestBody = typeof value === 'string' ? JSON.parse(value) : value;
          } catch (e) {
            requestBody = value;
          }
        } else {
          if (!requestBody || typeof requestBody !== 'object') {
            requestBody = {};
          }
          requestBody[key] = value;
        }
      }
    }
  }

  const isPostOrPut = ['POST', 'PUT', 'PATCH'].includes(method);

  // 2. Perform request using axios
  const config = {
    method,
    url,
    params: queryParams,
    data: isPostOrPut ? requestBody : undefined,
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
 * 1. Sends prompt + tools to Gemini (or Ollama if no API key)
 * 2. If the model requests a tool execution, performs it
 * 3. Sends results back to model for final summary
 * 4. Returns structured results to the client
 */
async function runGeminiAgent(userPrompt, parsedSwagger, apiKey = null) {
  const { tools, apiMetadata } = parsedSwagger;
  const finalApiKey = apiKey || process.env.GEMINI_API_KEY || null;

  if (!finalApiKey) {
    throw new Error('Gemini API Key is required but not provided. Please set GEMINI_API_KEY in your environment or enter it in the settings panel.');
  }

  const genAI = new GoogleGenerativeAI(finalApiKey);

  const systemInstruction = `You are an API Gateway Assistant helping users orchestrate APIs based on their uploaded Swagger specifications.
CRITICAL: Keep your internal thoughts/thinking extremely concise. Explain your reasoning in 1-2 sentences max before calling a tool or returning final JSON.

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

  // Initialize generative model
  const modelConfig = {
    model: 'gemini-1.5-flash',
    systemInstruction: systemInstruction
  };

  // If there are functions, provide them to the model
  if (tools && tools[0] && tools[0].functionDeclarations && tools[0].functionDeclarations.length > 0) {
    modelConfig.tools = tools;
  }

  const model = genAI.getGenerativeModel(modelConfig);

  console.log('[Gemini Agent] Starting Gemini agent loop...');
  const chat = model.startChat();
  let response = await chat.sendMessage(userPrompt);
  
  let functionCalls = response.functionCalls();
  const toolExecutions = [];
  let iterations = 0;
  const maxIterations = 5;

  while (functionCalls && functionCalls.length > 0 && iterations < maxIterations) {
    iterations++;
    const functionResponses = [];

    for (const call of functionCalls) {
      const { name, args } = call;
      console.log(`[Gemini Agent] Executing tool: ${name} with args:`, args);

      const execResult = await executeApiCall(name, args, apiMetadata);
      let finalDataToReturn = execResult.data;

      // DuckDB Interception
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
            console.log(`[Gemini Agent DuckDB] Intercepted array of length ${arrayToProcess.length}. Loading into DuckDB...`);
            const schema = await loadDataAndGetSchema(arrayToProcess, 'api_data');
            
            const sqlPrompt = `
You are a SQL generator. The user asked: "${userPrompt}"
I have loaded the API data into a DuckDB table named \`api_data\`.
The schema of \`api_data\` is:
${schema}

Based on the user's request, generate a valid SQL query to run against this DuckDB table to answer their question. 
Only output the raw SQL query, nothing else. Do not use markdown formatting like \`\`\`sql ... \`\`\`.
`;
            // Get SQL query from Gemini (no tools model instance)
            const sqlModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
            const sqlResult = await sqlModel.generateContent(sqlPrompt);
            const sqlQuery = sqlResult.response.text().replace(/\`\`\`sql|\`\`\`/g, '').trim();
            
            console.log("[Gemini Agent DuckDB] Generated SQL:", sqlQuery);
            const duckDbResult = await executeSql(sqlQuery);
            console.log(`[Gemini Agent DuckDB] Execution returned ${duckDbResult.length} rows.`);
            
            finalDataToReturn = { sql_executed: sqlQuery, result: duckDbResult };
            
          } catch (err) {
            console.error("[Gemini Agent DuckDB] Intercept Error:", err);
          }
        }
      }

      toolExecutions.push({
        name,
        args,
        ...execResult,
        data: finalDataToReturn
      });

      functionResponses.push({
        functionResponse: {
          name: name,
          response: { result: finalDataToReturn }
        }
      });
    }

    console.log('[Gemini Agent] Sending tool results back to Gemini chat...');
    response = await chat.sendMessage(functionResponses);
    functionCalls = response.functionCalls();
  }

  let rawText = response.text();
  console.log('[Gemini Agent] Final raw response:', rawText);

  // Clean Markdown JSON wrapping if any
  if (rawText.includes('```')) {
    rawText = rawText.replace(/```json|```/g, '').trim();
  }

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

export async function runAgent(userPrompt, parsedSwagger, apiKey = null, provider = null) {
  const finalProvider = provider || process.env.LLM_PROVIDER || 'ollama';

  if (finalProvider === 'gemini') {
    return runGeminiAgent(userPrompt, parsedSwagger, apiKey);
  }

  const { tools, apiMetadata } = parsedSwagger;

  // Use the key from request, or env fallback, or check if it starts with valid key
  const finalApiKey = apiKey || process.env.GEMINI_API_KEY || null;

  const OLLAMA_URL = 'http://localhost:11434/api/chat';
  const OLLAMA_MODEL = 'qwen3-vl:2b'; 

  // Convert tools for Ollama
  const ollamaTools = tools[0].functionDeclarations.map(fn => ({
    type: 'function',
    function: {
      name: fn.name,
      description: fn.description,
      parameters: fn.parameters
    }
  }));

  const systemInstruction = `You are an API Gateway Assistant helping users orchestrate APIs based on their uploaded Swagger specifications.
CRITICAL: Keep your internal thoughts/thinking extremely concise. Explain your reasoning in 1-2 sentences max before calling a tool or returning final JSON.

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
  console.log('[Agent] Sending prompt to Ollama:', userPrompt);
  console.log('[Agent] Number of tools:', ollamaTools.length);
  
  let response;
  try {
    response = await axios.post(OLLAMA_URL, {
      model: OLLAMA_MODEL,
      messages: messages,
      tools: ollamaTools,
      format: 'json',
      stream: false,
      options: {
        num_predict: 4096,
        num_ctx: 8192
      }
    });
  } catch (err) {
    console.error('[Agent] Ollama API error:', err.response?.data || err.message);
    throw err;
  }

  console.log('[Agent] Ollama raw response:', JSON.stringify(response.data, null, 2));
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
        tool_call_id: toolCall.id,
        name: name,
        content: JSON.stringify(execResult.success ? finalDataToReturn : { error: execResult.error })
      });
    }

    // Step 3: Send function call response back to Ollama to get next step or final JSON
    console.log('[Agent] Sending history back to Ollama for next step...');
    console.log('[Agent] History messages:', JSON.stringify(messages, null, 2));
    
    try {
      response = await axios.post(OLLAMA_URL, {
        model: OLLAMA_MODEL,
        messages: messages,
        tools: ollamaTools, // keep sending tools so it can chain
        format: 'json',
        stream: false,
        options: {
          num_predict: 4096,
          num_ctx: 8192
        }
      });
    } catch (err) {
      console.error('[Agent] Ollama second turn error:', err.response?.data || err.message);
      throw err;
    }
    
    console.log('[Agent] Ollama second turn raw response:', JSON.stringify(response.data, null, 2));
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
