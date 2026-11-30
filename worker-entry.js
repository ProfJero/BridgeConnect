// Cloudflare Worker entry for BridgeConnect: the OpenNext app plus a scheduled push-notification sender.
// `fetch` is OpenNext's handler unchanged; `scheduled` runs every minute (wrangler.jsonc → triggers.crons).
import app from "./.open-next/worker.js";
import { dispatchPush } from "./src/lib/push/dispatch";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const worker = {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      dispatchPush(env).catch((error) => {
        console.error("push dispatch failed", error instanceof Error ? error.message : "unknown error");
      }),
    );
  },
};

export default worker;
