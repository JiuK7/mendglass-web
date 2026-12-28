import { createEnquiryHandler } from "@/app/api/enquiry/handler";
import { parseServerEnv } from "@/lib/env";
import { sinkFor, sinkFromEnvironment } from "@/lib/integrations/enquiry-sink";

// The only code that runs on Cloudflare. Pages and files are served without
// it: wrangler.jsonc sends this Worker one path, /api/enquiry.
// See docs/decisions/006-static-export.md.

/**
 * A Worker is always a built copy of the site, so SITE_ENV must be set.
 * "production" says only that (src/lib/env.ts). NODE_ENV is not used, because
 * Wrangler copies it from the machine that deploys.
 */
function readEnv() {
  return parseServerEnv(process.env, "production");
}

const receiveEnquiry = createEnquiryHandler(sinkFromEnvironment(readEnv));

/**
 * GET /api/enquiry says whether the settings can be used: 204 if they can, 503
 * if a variable is wrong or the chosen sink is not built. It takes the place of
 * a server's start-up check, for use after a deploy and for uptime monitoring.
 * It sends nothing, and only the log says what is wrong.
 */
function reportReadiness(): Response {
  try {
    sinkFor(readEnv());
    return new Response(null, { status: 204 });
  } catch (error) {
    // Names the variable or sink and the problem, never a value.
    console.error(String(error));
    return new Response(null, { status: 503 });
  }
}

const worker = {
  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== "/api/enquiry") {
      return new Response("Not found", { status: 404 });
    }

    switch (request.method) {
      case "POST":
        return receiveEnquiry(request);
      case "GET":
      case "HEAD":
        return reportReadiness();
      default:
        return new Response(null, {
          status: 405,
          headers: { Allow: "GET, HEAD, POST" },
        });
    }
  },
};

export default worker;
