// Which addresses this server may reach on a user's behalf.
//
// Several features make the server fetch or open an address somebody typed:
// connectors call it, and the test runner's browsers load it (recording,
// story generation, healing, exploring). On a shared, hosted server that is a
// way in: "http://localhost:5000/api/admin", "http://169.254.169.254/" (the
// cloud's instance metadata, which hands out credentials) or a LAN address
// would be fetched from *inside* the host's network. So private addresses are
// refused unless the operator says this server is self-hosted, where reaching
// localhost and the LAN is the whole point (an app under test running beside
// it, a model in Ollama).
//
// One switch, ALLOW_PRIVATE_NETWORK=true, for every feature: it answers one
// question about the deployment, so two switches would only be two chances to
// set them inconsistently.
const dns = require('dns').promises;
const net = require('net');

/**
 * Whether this deployment may reach private addresses.
 *
 * @returns {boolean}
 */
const allowPrivateNetwork = () => process.env.ALLOW_PRIVATE_NETWORK === 'true';

/** The sentence every refusal ends with, so the fix is never a mystery. */
const HOW_TO_ALLOW = 'To reach addresses on your own machine or network, self-host TestExpress and set ALLOW_PRIVATE_NETWORK=true on its server.';

// Every range that is not a public internet address: loopback, private, link
// local (where cloud metadata lives), carrier-grade NAT, benchmarking,
// multicast and reserved.
const blocked = new net.BlockList();
[
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv4'));
[
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
].forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv6'));

/**
 * Whether an IP address literal is private.
 *
 * An IPv4-mapped IPv6 address (::ffff:127.0.0.1, or its hex form
 * ::ffff:7f00:1) reaches the IPv4 host it embeds, so it is judged as that
 * host; otherwise "[::ffff:127.0.0.1]" would walk round the IPv4 rules.
 *
 * @param {string} ip
 * @returns {boolean}
 */
function isPrivateIp(ip) {
  const address = String(ip || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(address)) return blocked.check(address, 'ipv4');
  if (!net.isIPv6(address)) return false;
  const mapped = address.match(/^(?:0*:)*:?ffff:(.+)$/);
  if (mapped) {
    const tail = mapped[1];
    if (net.isIPv4(tail)) return blocked.check(tail, 'ipv4');
    const hex = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex) {
      const n = (parseInt(hex[1], 16) << 16) | parseInt(hex[2], 16);
      return blocked.check([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'), 'ipv4');
    }
  }
  return blocked.check(address, 'ipv6');
}

/**
 * Whether a host name is private by its name alone, before any DNS lookup.
 *
 * @param {string} host
 * @returns {boolean}
 */
function isPrivateName(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (net.isIP(h)) return isPrivateIp(h);
  return h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa');
}

// Answers for names already looked up. A browser loads dozens of resources
// from the same few hosts, and a lookup per request would be most of the cost.
const LOOKUP_TTL_MS = 60 * 1000;
const lookups = new Map();

async function resolvesPrivate(host) {
  const hit = lookups.get(host);
  if (hit && Date.now() - hit.at < LOOKUP_TTL_MS) return hit.private;
  let answer;
  try {
    const addresses = await dns.lookup(host, { all: true, verbatim: true });
    // Any private answer counts: a name with one public and one private
    // address can be made to reach the private one.
    answer = addresses.some((a) => isPrivateIp(a.address));
  } catch {
    // A name that does not resolve here will not load in the browser either;
    // let it fail there, with the browser's own error.
    answer = false;
  }
  lookups.set(host, { at: Date.now(), private: answer });
  return answer;
}

/**
 * Why the server must not open `url`, or null when it may.
 *
 * Name rules first, then a DNS lookup, so "myapp.example.com" pointed at
 * 127.0.0.1 is caught as well as "localhost". Only http(s) and ws(s) are
 * judged; data:, blob: and about: never leave the browser.
 *
 * A name could still resolve differently between this lookup and the
 * browser's own (DNS rebinding); that needs a hostile DNS server and a race,
 * and closing it fully means pinning the browser's resolver. This stops every
 * address a person could simply type.
 *
 * @param {string} url
 * @returns {Promise<string|null>}
 */
async function addressProblem(url) {
  if (allowPrivateNetwork()) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol === 'file:') return `The server cannot open files on its own disk (${url}).`;
  if (!/^(https?|wss?):$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isPrivateName(host) || (!net.isIP(host) && (await resolvesPrivate(host)))) {
    return `${u.host} is a private address, which this server does not open. ${HOW_TO_ALLOW}`;
  }
  return null;
}

/**
 * Refuses every private request a browser context makes: the first page, each
 * redirect, every image, script, fetch and WebSocket after it. Checking only
 * the typed address would leave a public page free to redirect or fetch
 * inward, so the check sits on the context rather than on the URL field.
 *
 * Does nothing on a self-hosted server. Must be installed before the first
 * page opens. Note that intercepting requests turns off the browser's HTTP
 * cache for this context, which is why it is skipped when not needed.
 *
 * @param {import('playwright').BrowserContext} context
 * @returns {Promise<void>}
 */
async function guardContext(context) {
  if (allowPrivateNetwork()) return;
  await context.route('**/*', async (route) => {
    if (await addressProblem(route.request().url())) return route.abort('blockedbyclient');
    return route.fallback();
  });
  await context.routeWebSocket(/.*/, async (ws) => {
    if (await addressProblem(ws.url())) ws.close({ code: 1008, reason: 'Private address' });
    else ws.connectToServer();
  });
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 20;

/**
 * Sends a request the server makes outside a browser, refusing a private
 * address on every hop.
 *
 * guardContext does not reach these: Playwright's page.request and Node's
 * fetch both bypass the browser's routing, and both follow redirects on their
 * own -- so checking only the first address would let a public URL answer
 * "302 Location: http://169.254.169.254/" and be followed inward. Redirects are
 * therefore followed here, one hop at a time, with the client's own following
 * turned off by `send`.
 *
 * One path whether or not private addresses are allowed: addressProblem
 * simply passes every hop then, so self-hosted and hosted servers follow
 * redirects identically.
 *
 * @template R
 * @param {string} url the first address.
 * @param {(url: string, hop: {asGet: boolean}) => Promise<{status: number, location?: string|null, response: R}>} send
 *   makes one request without following redirects. `asGet` means "repeat as a
 *   GET with no body", which is what a browser does after a 303, or after a
 *   301/302 to anything but GET or HEAD.
 * @param {{method?: string}} [request] the first request's method.
 * @returns {Promise<R>} the final response, or the last redirect if there are
 *   more than MAX_REDIRECTS.
 * @throws {Error} with `status` 400 when any hop is a private address.
 */
async function followSafely(url, send, { method = 'GET' } = {}) {
  let current = url;
  let asGet = false;
  let verb = String(method).toUpperCase();
  for (let hop = 0; ; hop += 1) {
    // eslint-disable-next-line no-await-in-loop
    const refused = await addressProblem(current);
    if (refused) {
      const where = hop ? ` (redirected there from ${url})` : '';
      throw Object.assign(new Error(`${refused}${where}`), { status: 400 });
    }
    // eslint-disable-next-line no-await-in-loop
    const { status, location, response } = await send(current, { asGet });
    if (!REDIRECTS.has(status) || !location || hop >= MAX_REDIRECTS) return response;
    if (status === 303 ? verb !== 'HEAD' : (status === 301 || status === 302) && verb !== 'GET' && verb !== 'HEAD') {
      asGet = true;
      verb = 'GET';
    }
    current = new URL(location, current).href;
  }
}

module.exports = { allowPrivateNetwork, isPrivateIp, isPrivateName, addressProblem, guardContext, followSafely, HOW_TO_ALLOW };
