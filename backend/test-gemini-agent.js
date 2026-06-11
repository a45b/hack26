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
  console.log('--- TESTING GEMINI PARSER ---');
  const spec = parseSwagger(swaggerPath);
  console.log('Parser successfully extracted', spec.tools[0].functionDeclarations.length, 'tools');

  console.log('\n--- TESTING GEMINI AGENT LOOP ---');
  console.log('Prompt: "Show me 3 products"');
  try {
    // Explicitly pass 'gemini' as the provider
    const result = await runAgent('Show me 3 products', spec, process.env.GEMINI_API_KEY, 'gemini');
    console.log('\nGemini Agent Response:');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Gemini Agent execution failed:', error.message);
  }
}

main();
