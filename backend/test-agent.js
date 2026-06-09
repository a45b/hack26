import { parseSwagger } from './parser.js';
import { runAgent } from './agent.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const swaggerPath = path.join(__dirname, 'swagger.json');
  console.log('--- TESTING PARSER ---');
  const spec = parseSwagger(swaggerPath);
  console.log('Parser successfully extracted', spec.tools[0].functionDeclarations.length, 'tools');
  
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.log('\n[INFO] GEMINI_API_KEY not found in environment. Skipping agent integration test.');
    console.log('To run full integration tests, create a backend/.env file with GEMINI_API_KEY=your_key');
    process.exit(0);
  }

  console.log('\n--- TESTING AGENT LOOP ---');
  console.log('Prompt: "Show me 3 products"');
  try {
    const result = await runAgent('Show me 3 products', spec);
    console.log('\nAgent Response:');
    console.log(result.message);
    console.log('\nExecuted Tool Calls:');
    console.log(JSON.stringify(result.toolCalls, null, 2));
  } catch (error) {
    console.error('Agent execution failed:', error.message);
  }
}

main();
