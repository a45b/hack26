import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseSwagger } from './parser.js';
import { runAgent } from './agent.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

// Parse the Swagger spec once at startup
const swaggerFilePath = path.join(__dirname, 'swagger.json');
let parsedSwagger = null;

try {
  parsedSwagger = parseSwagger(swaggerFilePath);
  console.log('Successfully loaded and parsed swagger.json');
} catch (error) {
  console.error('Error parsing swagger.json:', error);
  process.exit(1);
}

// Endpoint to fetch available endpoints/schemas
app.get('/api/spec', (req, res) => {
  try {
    res.json({
      apiName: parsedSwagger.apiMetadata[Object.keys(parsedSwagger.apiMetadata)[0]]?.baseUrl || 'External API',
      endpoints: parsedSwagger.tools[0].functionDeclarations
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve API specifications' });
  }
});

// Endpoint to run the natural language chat query
app.post('/api/chat', async (req, res) => {
  const { prompt } = req.body;
  const apiKeyHeader = req.headers['x-gemini-key'];

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    const response = await runAgent(prompt, parsedSwagger, apiKeyHeader || null);
    res.json(response);
  } catch (error) {
    console.error('Agent execution error:', error);
    res.status(500).json({ 
      error: error.message || 'An error occurred during agent processing.' 
    });
  }
});

app.listen(PORT, () => {
  console.log(`Express server running on http://localhost:${PORT}`);
});
