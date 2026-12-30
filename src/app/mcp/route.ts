import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { verifySupabaseToken } from "@/lib/mcp/auth";
import { MCP_INSTRUCTIONS, registerTools } from "@/lib/mcp/tools";

/**
 * The Claude / ChatGPT connector: https://teachers.vikidemyhub.com/mcp (MCP over streamable HTTP).
 * Every request needs a Supabase user token (Supabase Auth is the OAuth 2.1 server; consent at /oauth/consent).
 * Without one: 401 pointing at /.well-known/oauth-protected-resource/mcp, and the client starts the sign-in.
 */
const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "vikidemy-teachers", version: "1.1.0" },
  instructions: MCP_INSTRUCTIONS,
});

const authHandler = withMcpAuth(handler, verifySupabaseToken, {
  required: true,
  // The public address (never the Cloud Run container's own), so the 401 points clients at the right metadata.
  resourceUrl: (process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com").replace(/\/$/, ""),
  resourceMetadataPath: "/.well-known/oauth-protected-resource/mcp",
});

export { authHandler as GET, authHandler as POST, authHandler as DELETE };
