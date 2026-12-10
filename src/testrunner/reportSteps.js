// Run results reduced to what a shareable report may carry. Shared by the
// workspace report (Reports) and the single-test report the Jira flow attaches
// to its pull request, so both drop the same things for the same reasons.
//
// CommonJS and free of React and the DOM, like ./reportDoc.

/**
 * A REST step's response, reduced to what a shareable document may carry.
 *
 * Two things are deliberately dropped rather than trimmed. `extracted` goes
 * entirely: the values a recording chooses to capture are overwhelmingly
 * credentials — that is what extraction is *for* — and a bearer token pasted
 * into a report that gets emailed around is a leak nobody notices until it is
 * used. And the response body is kept only for a step that failed, where it is
 * the diagnosis, and capped shorter than the runner holds it: a passing call's
 * body is never read and may be a page of somebody's personal data.
 */
const plainApi = (api) => {
  if (!api) return null;
  return {
    method: api.method || null,
    url: api.url || null,
    status: api.status == null ? null : api.status,
    statusText: api.statusText || null,
    ms: api.ms == null ? null : api.ms,
    ok: !!api.ok,
    checks: (api.results || []).map((r) => ({ ok: !!r.ok, text: r.ok ? r.text : r.detail })),
    body: api.ok ? null : String(api.bodyPreview || '').slice(0, 600) || null,
  };
};

/**
 * One recorded step result, reduced to what a report needs to show.
 * Deliberately lossy: a run also carries screenshots and healed-locator detail,
 * and neither belongs in a document that gets emailed around.
 */
const plainStep = (st) => ({
  verb: st.verb || null,
  label: st.label || null,
  status: st.status || null,
  durationMs: st.durationMs == null ? null : st.durationMs,
  error: st.error || null,
  api: plainApi(st.api),
});

module.exports = { plainStep, plainApi };
