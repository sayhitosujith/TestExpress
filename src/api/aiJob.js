import axios from "axios";

const API_BASE = process.env.REACT_APP_API_URL || "";

// Every few seconds is plenty for work that takes a minute or more, and slow
// enough not to look like a flood to the proxy in front of the server, which
// rate-limits bursts.
const POLL_MS = 3000;
// The server gives the AI five minutes; this allows for the page crawl too.
const MAX_WAIT_MS = 6 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** An Error shaped like axios's, so apiMessage reads it as the server's own answer. */
function serverError(status, body) {
  const err = new Error((body && body.error) || `The server answered ${status}`);
  err.response = { status, data: body };
  return err;
}

/**
 * POSTs to an AI route as a background job and resolves with its answer.
 *
 * Long AI work held in one request is cut by the proxy in front of the server
 * at about 100 seconds, which the browser reports as "cannot reach the
 * server". Asked with `Prefer: respond-async`, the server answers at once with
 * a job id and the outcome is fetched from /api/testrunner/jobs/:id. A server
 * without job support answers the POST normally, and that answer is used.
 *
 * Throws axios-shaped errors (with `response`), so callers keep turning them
 * into messages with apiMessage exactly as before.
 *
 * @param {string} path e.g. "/api/testrunner/story".
 * @param {object} body the request body.
 * @returns {Promise<*>} what the route answered.
 */
export async function postAiJob(path, body) {
  const started = await axios.post(`${API_BASE}${path}`, body, { headers: { Prefer: "respond-async" } });
  const jobId = started.status === 202 && started.data && started.data.jobId;
  if (!jobId) return started.data;

  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop
    await sleep(POLL_MS);
    let r;
    try {
      // eslint-disable-next-line no-await-in-loop
      r = await axios.get(`${API_BASE}/api/testrunner/jobs/${jobId}`, { timeout: 30000 });
    } catch (err) {
      // A failed poll is not a failed job: the work is still running on the
      // server, so try again on the next tick. That covers no answer at all,
      // 5xx (a database blip in the sign-in check, the proxy during a deploy)
      // and 429. Any other answer (404 for a job lost to a restart, 401) is final.
      const status = err.response && err.response.status;
      if (!status || status >= 500 || status === 429) continue;
      throw err;
    }
    if (!r.data || !r.data.done) continue;
    if (r.data.status >= 400) throw serverError(r.data.status, r.data.body);
    return r.data.body;
  }
  throw serverError(504, { error: `The server was still working after ${MAX_WAIT_MS / 60000} minutes. Try again` });
}
