// Which country a landing-page visit came from, for the analytics map.
//
// Looked up here, on this server, from an offline database (DB-IP's free
// IP-to-Country Lite, CC BY 4.0) bundled as an npm package, so no visitor's
// address is sent anywhere to be placed. Only the two-letter country code is
// kept; the IP itself is never stored.
//
// The database is read once, synchronously, the first time it is needed: it is
// an 8 MB file, and opening it per request would cost more than the lookup.
const fs = require('fs');
const { Reader, validate } = require('maxmind');

let reader;

/** The opened database, or null if it is missing or unreadable. */
function db() {
  if (reader === undefined) {
    try {
      reader = new Reader(fs.readFileSync(require.resolve('@ip-location-db/dbip-country-mmdb/dbip-country.mmdb')));
    } catch (err) {
      // Analytics must never take the landing page down with it: no database
      // means visits are recorded without a country, not refused.
      console.warn('[visitorCountry] country lookup disabled:', err.message);
      reader = null;
    }
  }
  return reader;
}

/**
 * The address a request came from.
 *
 * The leftmost X-Forwarded-For entry when there is one, because the backend is
 * reached through the host's proxy and the socket address is the proxy's. That
 * entry is whatever the client claims, so a visitor can forge their country;
 * that is acceptable only because the events endpoint is open anyway and anyone
 * can already post an arbitrary row to it.
 *
 * @param {import('express').Request} req
 * @returns {string|null}
 */
function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = forwarded || (req.socket && req.socket.remoteAddress) || '';
  // An IPv4 client on a dual-stack socket arrives as ::ffff:1.2.3.4.
  const ip = raw.replace(/^::ffff:/i, '');
  return ip || null;
}

/**
 * The ISO 3166-1 alpha-2 country of a request's address.
 *
 * @param {import('express').Request} req
 * @returns {string|null} e.g. "IN"; null for a private, loopback or unknown address.
 */
function countryOf(req) {
  const ip = clientIp(req);
  const lookup = db();
  if (!ip || !lookup || !validate(ip)) return null;
  const hit = lookup.get(ip);
  return (hit && hit.country_code) || null;
}

module.exports = { countryOf, clientIp };
