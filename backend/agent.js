import { GoogleGenerativeAI } from '@google/generative-ai';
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
export async function runAgent(userPrompt, parsedSwagger, apiKeyOverride = null) {
  const apiKey = apiKeyOverride || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is not configured. Please set GEMINI_API_KEY in .env or pass it in headers.');
  }

  const { tools, apiMetadata } = parsedSwagger;

  // Initialize Gemini SDK
  const genAI = new GoogleGenerativeAI(apiKey);
  const modelName = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
  
  const model = genAI.getGenerativeModel({
    model: modelName,
    tools: tools, // Array containing the tool declarations
    generationConfig: {
      responseMimeType: 'application/json'
    },
    systemInstruction: 
      "You are an API Gateway Assistant. Your job is to help non-technical users interact with a system using its underlying API.\n" +
      "Guidelines:\n" +
      "1. Review the provided tool definitions.\n" +
      "2. If the user's intent matches an available tool, call that tool with the appropriate parameters.\n" +
      "3. If required parameters are missing, ask the user for those specific fields in a polite manner.\n" +
      "4. Once you receive the tool execution results (or if no tool call is needed), generate your final response.\n\n" +
      "CRITICAL: You MUST format your final text response as a valid JSON object matching this schema:\n" +
      "{\n" +
      "  \"message\": \"A polite, conversational explanation of the API results or your answer\",\n" +
      "  \"ui_type\": \"table\" | \"card\" | \"text\",\n" +
      "  \"ui_data\": <array of objects if ui_type is 'table', or a single object if 'card', or null if 'text'>\n" +
      "}\n\n" +
      "Rules for ui_type selection:\n" +
      "- Use \"table\" if the API response contains a list/array of items (e.g., list of products, search results). Make sure to extract the array of products from the API payload (e.g. dummyjson returns { products: [...] } so extract the array itself and put it in ui_data).\n" +
      "- Use \"card\" if the API response is a single object (e.g. details of a single product, or the newly added product).\n" +
      "- Use \"text\" if you are just answering a question, greeting the user, or asking for missing parameters."
  });

  // Start chat session
  const chat = model.startChat();
  
  // Step 1: Send user prompt to Gemini
  const result = await chat.sendMessage(userPrompt);
  const response = result.response;
  
  const functionCalls = response.functionCalls;
  const toolExecutions = [];

  // Step 2: Check if tool calling is requested
  if (functionCalls && functionCalls.length > 0) {
    for (const call of functionCalls) {
      const { name, args } = call;
      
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
            
            const sqlModel = genAI.getGenerativeModel({ model: modelName });
            const sqlResult = await sqlModel.generateContent(sqlPrompt);
            const sqlQuery = sqlResult.response.text().replace(/\`\`\`sql|\`\`\`/g, '').trim();
            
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
        data: finalDataToReturn // update tool execution with modified data
      });

      // Step 3: Send function call response back to Gemini
      const functionResponseParts = [
        {
          functionResponse: {
            name: name,
            response: { content: execResult.success ? finalDataToReturn : { error: execResult.error } }
          }
        }
      ];

      // Send the output back to get a final conversational answer in JSON format
      const finalResult = await chat.sendMessage(functionResponseParts);
      const rawText = finalResult.response.text();
      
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
  }

  // If no tool was called, return conversational text directly
  const rawText = response.text();
  try {
    const parsed = JSON.parse(rawText);
    return {
      message: parsed.message || 'Results processed.',
      ui_type: parsed.ui_type || 'text',
      ui_data: parsed.ui_data || null,
      toolCalls: []
    };
  } catch (e) {
    return {
      message: rawText,
      ui_type: 'text',
      ui_data: null,
      toolCalls: []
    };
  }
}
