'use strict';

// Long AI requests as background jobs.
//
// Generating a test, planning cases and healing a step each crawl a page and
// then wait on an AI, which can take minutes. A single HTTP request held open
// that long is cut by the proxy in front of the server (Cloudflare closes it at
// about 100 seconds) and the browser, getting an answer without CORS headers,
// reports "cannot reach the server" while the work carries on unseen. So a
// client that asks for it with `Prefer: respond-async` gets 202 and a job id at
// once, and fetches the outcome from GET /jobs/:id until it is there.
//
// The handlers are not rewritten for this: asyncJob runs the same handler
// against a stand-in response that records its status and JSON. A client that
// does not ask, or an older one, gets the ordinary synchronous answer.

const crypto = require('crypto');

// How long a finished job's answer is kept for its owner to collect. Polling
// collects it within seconds; this only bounds memory if nobody does.
const KEEP_MS = 10 * 60 * 1000;

/** @type {Map<string, {owner: string, done: boolean, status: number, body: *, at: number}>} */
const jobs = new Map();

const ownerOf = (req) => String((req.account && (req.account.email || req.account.id)) || '').toLowerCase();

function sweep(now = Date.now()) {
  for (const [id, job] of jobs) if (job.done && now - job.at > KEEP_MS) jobs.delete(id);
}
setInterval(sweep, 60 * 1000).unref();

/**
 * A response stand-in for a handler run as a job: records the status and JSON
 * the handler sends instead of writing them to a socket.
 */
function captureInto(job) {
  const res = {
    statusCode: 200,
    headersSent: false,
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(body) {
      job.status = res.statusCode;
      job.body = body;
      job.done = true;
      job.at = Date.now();
      res.headersSent = true;
      return res;
    },
    set() {
      return res;
    },
  };
  return res;
}

/**
 * Wraps a route handler so a client can run it as a background job.
 *
 * Must be the last thing in the route's chain, after authentication and any
 * credential middleware: the handler is called from here, inside their request
 * context, so the AI key they chose stays in force for the whole job.
 *
 * @param {(req: object, res: object) => Promise<void>} handler answers with res.status().json().
 * @returns {(req: object, res: object) => Promise<void>}
 */
function asyncJob(handler) {
  return async (req, res) => {
    if (!/respond-async/i.test(String(req.get('prefer') || ''))) return handler(req, res);
    const id = crypto.randomUUID();
    const job = { owner: ownerOf(req), done: false, status: 0, body: null, at: Date.now() };
    jobs.set(id, job);
    res.status(202).json({ jobId: id });
    try {
      await handler(req, captureInto(job));
      if (!job.done) Object.assign(job, { done: true, status: 500, body: { error: 'The job ended without an answer.' }, at: Date.now() });
    } catch (err) {
      Object.assign(job, { done: true, status: 500, body: { error: err.message }, at: Date.now() });
    }
  };
}

/**
 * GET handler for /jobs/:id. Only the person who started a job may read it;
 * anyone else, an unknown id and an expired one all get the same 404, so ids
 * cannot be probed.
 */
function jobStatus(req, res) {
  const job = jobs.get(req.params.id);
  if (!job || job.owner !== ownerOf(req)) {
    res.status(404).json({ error: 'That job is unknown or has expired. The server may have restarted: try again.' });
    return;
  }
  if (!job.done) {
    res.json({ done: false });
    return;
  }
  // Collected once: the answer is in the client's hands now.
  jobs.delete(req.params.id);
  res.json({ done: true, status: job.status, body: job.body });
}

module.exports = { asyncJob, jobStatus };
