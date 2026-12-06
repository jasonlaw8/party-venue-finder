import { McpServer } from "npm:@modelcontextprotocol/sdk@1.32.2/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "npm:@modelcontextprotocol/sdk@1.32.2/server/webStandardStreamableHttp.js";
import { z } from "npm:zod@3.25.76";
const base = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const photo = z.object({
  url: z
    .string()
    .url()
    .describe("HTTPS link to an image the operator may use."),
  caption: z.string().min(1).max(180),
  source_url: z.string().url(),
  rights: z.enum(["owned", "licensed", "permission", "public-domain"]),
  credit: z.string().max(160).optional(),
});
const venue = z.object({
  external_id: z
    .string()
    .min(1)
    .max(120)
    .describe("Stable ID for this venue in this workspace. Reuse for retries."),
  name: z.string().min(1).max(160),
  city: z.string().min(1).max(120),
  capacity: z.number().int().min(1).max(100000),
  website: z.string().url(),
  description: z.string().max(1600).optional(),
  amenities: z.array(z.string().max(80)).max(25).optional(),
  events: z
    .array(
      z.enum([
        "Group dinner",
        "Birthday or celebration",
        "Company outing",
        "Wedding-related event",
        "Meeting or workshop",
        "Other gathering",
      ]),
    )
    .max(6)
    .optional(),
  photos: z.array(photo).max(12).optional(),
});
function error(status: number, msg: string) {
  return Response.json(
    { error: msg },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (
    origin &&
    ![
      "https://partyvenuefinder.com",
      "https://grok.com",
      "https://api.x.ai",
    ].includes(origin)
  )
    return error(403, "Unrecognized origin");
  if (req.method !== "POST")
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer pvfi_[a-f0-9]{48}$/.test(authorization))
    return error(401, "A venue import key is required");
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(authorization.slice(7)),
  );
  const digest = Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const check = await fetch(base + "/rest/v1/rpc/pvf_gate", {
    method: "POST",
    headers: {
      apikey: service,
      Authorization: "Bearer " + service,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action: "key-owner", payload: { digest } }),
  });
  if (!check.ok) return error(503, "Import service unavailable");
  if (!(await check.json()))
    return error(401, "Import key is expired or revoked");
  const reader = req.body?.getReader();
  if (!reader) return error(400, "A JSON-RPC message is required");
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.length;
    if (size > 512000) {
      await reader.cancel();
      return error(413, "Use a batch smaller than 512 KB");
    }
    chunks.push(next.value);
  }
  const raw = new Blob(chunks);

  const server = new McpServer({
    name: "party-venue-finder",
    version: "1.0.0",
  });
  server.registerTool(
    "import_venue_drafts",
    {
      title: "Import private venue drafts",
      description:
        "Create or update up to 25 operator-owned venue drafts including sourced photo URLs. No public listing or venue outreach is triggered.",
      inputSchema: { venues: z.array(venue).min(1).max(25) },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const result = await fetch(
        base + "/functions/v1/marketplace/venues/import",
        {
          method: "POST",
          headers: {
            Authorization: authorization,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(args),
        },
      );
      const data = await result
        .json()
        .catch(() => ({ error: "Import service unavailable" }));
      return {
        isError: !result.ok,
        content: [{ type: "text", text: JSON.stringify(data) }],
      };
    },
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    const response = await transport.handleRequest(
      new Request(req.url, { method: "POST", headers: req.headers, body: raw }),
    );
    const buf = await response.arrayBuffer();
    const h = new Headers(response.headers);
    h.set("Cache-Control", "no-store");
    return new Response(
      response.status === 202 || response.status === 204 ? null : buf,
      { status: response.status, headers: h },
    );
  } finally {
    await server.close();
  }
});
