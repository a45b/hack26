import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function parseSwagger(swaggerInput) {
  let spec;
  if (typeof swaggerInput === 'string') {
    const swaggerRaw = fs.readFileSync(swaggerInput, 'utf8');
    spec = JSON.parse(swaggerRaw);
  } else {
    spec = swaggerInput;
  }
  
  const functionDeclarations = [];
  const apiMetadata = {}; // Maps functionName -> request formatting details

  const paths = spec.paths || {};
  let baseUrl = 'https://dummyjson.com';
  if (spec.servers?.[0]?.url) {
    baseUrl = spec.servers[0].url;
  } else if (spec.host) {
    const scheme = spec.schemes?.[0] || 'https';
    const basePath = spec.basePath || '';
    baseUrl = `${scheme}://${spec.host}${basePath}`;
  }

  for (const [route, methods] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (method === 'parameters') continue; // Skip path-level params for simplicity

      const operationId = operation.operationId || `${method}_${route.replace(/[{}]/g, '').replace(/\//g, '_')}`;
      const name = operationId;
      const description = operation.description || operation.summary || `Execute ${method.toUpperCase()} request on ${route}`;

      const properties = {};
      const required = [];
      const paramMapping = {}; // parameterName -> 'query' | 'path' | 'body'

      // 1. Process parameters (query, path, etc.)
      if (operation.parameters) {
        for (const p of operation.parameters) {
          const type = p.schema?.type || 'string';
          let geminiType = 'STRING';
          if (type === 'integer') geminiType = 'INTEGER';
          else if (type === 'number') geminiType = 'NUMBER';
          else if (type === 'boolean') geminiType = 'BOOLEAN';
          else if (type === 'object') geminiType = 'OBJECT';
          else if (type === 'array') geminiType = 'ARRAY';

          properties[p.name] = {
            type: geminiType,
            description: p.description || `Parameter ${p.name}`
          };

          if (p.required) {
            required.push(p.name);
          }

          paramMapping[p.name] = {
            in: p.in
          };
        }
      }

      // 2. Process requestBody (if POST/PUT/PATCH)
      let hasBody = false;
      const bodySchema = operation.requestBody?.content?.['application/json']?.schema;
      if (bodySchema) {
        hasBody = true;
        if (bodySchema.properties) {
          for (const [key, val] of Object.entries(bodySchema.properties)) {
            const type = val.type || 'string';
            let geminiType = 'STRING';
            if (type === 'integer') geminiType = 'INTEGER';
            else if (type === 'number') geminiType = 'NUMBER';
            else if (type === 'boolean') geminiType = 'BOOLEAN';
            else if (type === 'object') geminiType = 'OBJECT';
            else if (type === 'array') geminiType = 'ARRAY';

            properties[key] = {
              type: geminiType,
              description: val.description || `Field ${key}`
            };

            paramMapping[key] = {
              in: 'body'
            };
          }
        }
        if (bodySchema.required) {
          required.push(...bodySchema.required);
        }
      }

      // 3. Register Gemini Tool Declaration
      functionDeclarations.push({
        name,
        description,
        parameters: {
          type: 'OBJECT',
          properties,
          required: [...new Set(required)] // deduplicate
        }
      });

      // 4. Register Request Metadata
      apiMetadata[name] = {
        method: method.toUpperCase(),
        route,
        baseUrl,
        paramMapping,
        hasBody
      };
    }
  }

  return {
    tools: [{ functionDeclarations }],
    apiMetadata
  };
}

export function mergeParsedSwaggers(parsedArray) {
  const functionDeclarations = [];
  const apiMetadata = {};
  
  for (const parsed of parsedArray) {
    if (parsed.tools && parsed.tools[0] && parsed.tools[0].functionDeclarations) {
      functionDeclarations.push(...parsed.tools[0].functionDeclarations);
    }
    Object.assign(apiMetadata, parsed.apiMetadata);
  }
  
  return {
    tools: [{ functionDeclarations }],
    apiMetadata
  };
}

// Simple test helper if run directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const swaggerFilePath = path.join(__dirname, 'swagger.json');
  const parsed = parseSwagger(swaggerFilePath);
  console.log('Parsed Tools:', JSON.stringify(parsed.tools, null, 2));
  console.log('Parsed Metadata:', JSON.stringify(parsed.apiMetadata, null, 2));
}
