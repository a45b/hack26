import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseSwagger, mergeParsedSwaggers } from './parser.js';
import { runAgent } from './agent.js';
import { compileTypeSpecToOpenAPI } from './typespecHelper.js';
import { initDb, query } from './db.js';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

// Initialize Database
initDb().then(() => {
  console.log('Database initialized successfully');
}).catch(err => {
  console.error('Failed to initialize database:', err);
});

// Parse the default Swagger spec once at startup for legacy compatibility if no project provided
const swaggerFilePath = path.join(__dirname, 'swagger.json');
let legacyParsedSwagger = null;
try {
  legacyParsedSwagger = parseSwagger(swaggerFilePath);
} catch (error) {
  console.warn('Could not load default swagger.json, relying on DB projects instead.');
}

// --- PROJECT ENDPOINTS ---

app.get('/api/projects', async (req, res) => {
  try {
    const projects = await query('SELECT * FROM projects ORDER BY created_at DESC');
    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects', async (req, res) => {
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const id = uuidv4();
  try {
    await query('INSERT INTO projects (id, name, description) VALUES ($1, $2, $3)', [id, name, description || '']);
    res.json({ id, name, description });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/projects/:id/swagger', async (req, res) => {
  const { id } = req.params;
  try {
    const specs = await query('SELECT id, name, spec_content, created_at FROM swagger_specs WHERE project_id = $1', [id]);
    res.json(specs.map(s => ({...s, spec_content: JSON.parse(s.spec_content)})));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/swagger', async (req, res) => {
  const { id } = req.params;
  const { name, spec_content } = req.body;
  if (!name || !spec_content) return res.status(400).json({ error: 'Name and spec_content are required' });
  const specId = uuidv4();
  try {
    const contentStr = typeof spec_content === 'string' ? spec_content : JSON.stringify(spec_content);
    await query('INSERT INTO swagger_specs (id, project_id, name, spec_content) VALUES ($1, $2, $3, $4)', [specId, id, name, contentStr]);
    res.json({ id: specId, project_id: id, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CHAT ENDPOINT ---

app.post('/api/chat', async (req, res) => {
  const { prompt, projectId, provider } = req.body;
  const apiKeyHeader = req.headers['x-gemini-key'];
  const providerHeader = req.headers['x-llm-provider'];

  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  try {
    let activeSwagger = legacyParsedSwagger;

    // Load project-specific swaggers
    if (projectId) {
      const dbSpecs = await query('SELECT spec_content FROM swagger_specs WHERE project_id = $1', [projectId]);
      if (dbSpecs.length > 0) {
        const parsedArray = dbSpecs.map(row => parseSwagger(JSON.parse(row.spec_content)));
        activeSwagger = mergeParsedSwaggers(parsedArray);
      }
    }

    if (!activeSwagger) {
      return res.status(400).json({ error: 'No Swagger specs found for this project and no default provided.' });
    }

    const response = await runAgent(
      prompt,
      activeSwagger,
      apiKeyHeader || null,
      provider || providerHeader || null
    );
    res.json(response);
  } catch (error) {
    console.error('Agent execution error:', error);
    res.status(500).json({ 
      error: error.message || 'An error occurred during agent processing.' 
    });
  }
});

// --- TYPESPEC ENDPOINT ---

app.post('/api/typespec', async (req, res) => {
  const { typespec, projectId, name } = req.body;
  if (!typespec) {
    return res.status(400).json({ error: 'TypeSpec content is required' });
  }

  try {
    const openapiJson = await compileTypeSpecToOpenAPI(typespec);
    
    // If projectId provided, save it automatically
    if (projectId) {
      const specId = uuidv4();
      const specName = name || `TypeSpec-${Date.now()}`;
      await query('INSERT INTO swagger_specs (id, project_id, name, spec_content) VALUES ($1, $2, $3, $4)', [specId, projectId, specName, JSON.stringify(openapiJson)]);
    }

    // Just parsing to verify it works
    const parsedSwagger = parseSwagger(openapiJson);
    
    res.json({
      success: true,
      apiName: parsedSwagger.apiMetadata[Object.keys(parsedSwagger.apiMetadata)[0]]?.baseUrl || 'New TypeSpec API',
      endpoints: parsedSwagger.tools[0].functionDeclarations,
      openapi: openapiJson // Return raw OpenAPI for UI to use
    });
  } catch (error) {
    console.error('Error parsing TypeSpec:', error);
    res.status(500).json({ error: error.message || 'Failed to process TypeSpec' });
  }
});

app.listen(PORT, () => {
  console.log(`Express server running on http://localhost:${PORT}`);
});
