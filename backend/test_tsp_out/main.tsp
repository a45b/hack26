import "@typespec/openapi3";
import "@typespec/http";
import "@typespec/rest";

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
