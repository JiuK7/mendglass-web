import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";

/**
 * A stand-in for a slow connection: a server between the browser and the site.
 * Open the site at its `url`. An enquiry waits here until `release()`, then goes
 * on to the site unless the browser has cancelled it. Page data (.txt) is cut
 * off, so a link between pages becomes a full page load.
 *
 * The whole site goes through it, so for the browser every request is to the
 * same origin, as it is for a visitor. Changing only the enquiry's address with
 * Playwright made Firefox and WebKit ask permission first (a CORS preflight).
 */
export async function slowConnection(site: string) {
  const enquiries = { arrivals: 0, answers: [] as number[] };
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));

  const server = createServer(async (request, response) => {
    if (request.url!.split("?")[0].endsWith(".txt")) {
      response.destroy();
      return;
    }
    const isEnquiry =
      request.method === "POST" && request.url === "/api/enquiry";
    const body = await buffer(request);
    if (isEnquiry) {
      enquiries.arrivals++;
      await held;
      if (response.destroyed) return;
    }
    const answer = await forward(site, request, body);
    if (isEnquiry) enquiries.answers.push(answer.status);

    const headers = new Headers(answer.headers);
    // fetch has already unpacked the body, so these no longer describe it.
    headers.delete("content-encoding");
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    response.writeHead(answer.status, Object.fromEntries(headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  });
  // Port 0: any free port, so test runs cannot collide.
  await new Promise<void>((resolve) => server.listen(0, resolve));

  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    enquiries,
    release,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

function forward(site: string, request: IncomingMessage, body: Buffer) {
  const type = request.headers["content-type"];
  return fetch(site + request.url, {
    method: request.method,
    headers: type ? { "Content-Type": type } : {},
    body: body.length > 0 ? new Uint8Array(body) : undefined,
    redirect: "manual",
  });
}
