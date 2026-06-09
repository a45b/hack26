import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import util from 'util';
import { fileURLToPath } from 'url';
import yaml from 'yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const execAsync = util.promisify(exec);

export async function compileTypeSpecToOpenAPI(tspContent) {
  const tmpDir = await fs.mkdtemp(path.join(__dirname, 'typespec-'));
  const mainTspPath = path.join(tmpDir, 'main.tsp');
  
  try {
    let contentToCompile = tspContent;
    if (!contentToCompile.includes('import "@typespec/openapi3"')) {
      contentToCompile = `import "@typespec/openapi3";\\n` + contentToCompile;
    }

    await fs.writeFile(mainTspPath, contentToCompile);
    
    // Run the compiler from the backend directory to resolve node_modules
    await execAsync(`npx tsp compile "${mainTspPath}" --emit @typespec/openapi3 --output-dir "${tmpDir}"`, { cwd: __dirname });
    
    // @typespec/openapi3 generates openapi.yaml by default
    const openApiPath = path.join(tmpDir, '@typespec', 'openapi3', 'openapi.yaml');
    const openApiContent = await fs.readFile(openApiPath, 'utf-8');
    
    return yaml.parse(openApiContent);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
