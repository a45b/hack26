import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import dotenv from 'dotenv';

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
    systemInstruction: 
      "You are an API Gateway Assistant. Your job is to help non-technical users interact with a system using its underlying API.\n" +
      "Guidelines:\n" +
      "1. Review the provided tool definitions.\n" +
      "2. If the user's intent matches an available tool, call that tool with the appropriate parameters.\n" +
      "3. If required parameters are missing, ask the user for those specific fields in a polite manner.\n" +
      "4. Once you receive the tool execution results, provide a helpful summary of the response."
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
      
      toolExecutions.push({
        name,
        args,
        ...execResult
      });

      // Step 3: Send function call response back to Gemini
      const functionResponseParts = [
        {
          functionResponse: {
            name: name,
            response: { content: execResult.success ? execResult.data : { error: execResult.error } }
          }
        }
      ];

      // Send the output back to get a final conversational answer
      const finalResult = await chat.sendMessage(functionResponseParts);
      return {
        message: finalResult.response.text(),
        toolCalls: toolExecutions
      };
    }
  }

  // If no tool was called, return conversational text directly
  return {
    message: response.text(),
    toolCalls: []
  };
}
