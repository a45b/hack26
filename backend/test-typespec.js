import { compileTypeSpecToOpenAPI } from './typespecHelper.js';
import { parseSwagger } from './parser.js';

const sampleTsp = `
import "@typespec/http";
import "@typespec/rest";
import "@typespec/openapi3";

using TypeSpec.Http;
using TypeSpec.Rest;

@service(#{
  title: "Widget Service"
})
@server("https://example.com", "Single server")
namespace DemoService;

model Widget {
  @key id: string;
  weight: int32;
  color: "red" | "blue";
}

@route("/widgets")
interface Widgets {
  @get list(): Widget[];
  @post create(@body widget: Widget): Widget;
}
`;

async function main() {
  console.log("Compiling TypeSpec...");
  try {
    const openapi = await compileTypeSpecToOpenAPI(sampleTsp);
    console.log("Successfully compiled! OpenAPI Document:");
    console.log(JSON.stringify(openapi, null, 2).substring(0, 500) + '...\\n');
    
    console.log("Parsing Tools...");
    const parsed = parseSwagger(openapi);
    console.log("Parsed Tools:", JSON.stringify(parsed.tools, null, 2));
    
  } catch (err) {
    console.error("Failed:", err);
  }
}

main();
