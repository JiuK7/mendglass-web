import { getServerEnv } from "@/lib/env";
import { sinkFromEnvironment } from "@/lib/integrations/enquiry-sink";
import { createEnquiryHandler } from "./handler";

// Answers POST /api/enquiry under `pnpm dev` only. A static export cannot
// contain an endpoint, so next.config.ts leaves *.server.ts files out of the
// build, and worker/index.ts does this job on Cloudflare.
export const POST = createEnquiryHandler(sinkFromEnvironment(getServerEnv));
