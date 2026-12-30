import { metadataCorsOptionsRequestHandler, protectedResourceHandler } from "mcp-handler";
import type { NextRequest } from "next/server";
import { AUTH_ISSUER } from "@/lib/mcp/auth";

/**
 * RFC 9728 metadata for the connector, at /.well-known/oauth-protected-resource and …/mcp (clients try either):
 * Supabase Auth issues the tokens. The resource is built from the public site address, not the request, because
 * behind Cloud Run the request URL is the container's own (http://0.0.0.0:8080).
 */
export function GET(req: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const site = (process.env.NEXT_PUBLIC_APP_URL || "https://teachers.vikidemyhub.com").replace(/\/$/, "");
  return params.then(({ path }) => {
    const rest = (path ?? []).map(encodeURIComponent).join("/");
    return protectedResourceHandler({ authServerUrls: [AUTH_ISSUER()], resourceUrl: rest ? `${site}/${rest}` : site })(req);
  });
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
