// Generates src/assets/worldMap.json: one SVG path per country, keyed by its
// ISO 3166-1 alpha-2 code, for the HomePage analytics map.
//
// Generated once and committed rather than drawn at run time, because the map
// never changes: shipping d3-geo, topojson-client and the atlas to the browser
// would add three dependencies to draw one fixed picture. The output is plain
// path strings the panel renders like its other hand-drawn SVG charts.
//
// Country outlines: world-atlas (Natural Earth 1:110m, public domain).
// Codes: i18n-iso-countries maps the atlas's numeric ids to alpha-2, the form
// the backend's country lookup returns.
//
// The four packages are build-time only, so they are not in package.json.
// To regenerate:
//   npm i --no-save world-atlas topojson-client d3-geo i18n-iso-countries
//   node scripts/build-world-map.js
const fs = require('fs');
const path = require('path');
const { feature } = require('topojson-client');
const { geoEqualEarth, geoPath } = require('d3-geo');
const countries = require('i18n-iso-countries');

const WIDTH = 960;
const HEIGHT = 470;

const atlas = require('world-atlas/countries-110m.json');
const world = feature(atlas, atlas.objects.countries);
// Antarctica is dropped: nobody visits from it, and it takes a fifth of the
// frame along the bottom for nothing.
world.features = world.features.filter((f) => f.properties.name !== 'Antarctica');

// Equal Earth keeps each country's area true, so a large shaded country reads
// as large because it is, not because a Mercator projection inflated it.
const projection = geoEqualEarth().fitSize([WIDTH, HEIGHT], world);
const toPath = geoPath(projection).digits(1);

const out = {
  width: WIDTH,
  height: HEIGHT,
  countries: world.features
    .map((f) => ({
      // A few atlas features (Kosovo, Northern Cyprus) have no ISO code; they
      // are kept so the map has no holes, and are never shaded.
      id: f.id != null ? countries.numericToAlpha2(String(f.id).padStart(3, '0')) || null : null,
      name: f.properties.name,
      d: toPath(f),
    }))
    .filter((c) => c.d),
};

const file = path.join(__dirname, '..', 'src', 'assets', 'worldMap.json');
fs.writeFileSync(file, JSON.stringify(out));
const unmapped = out.countries.filter((c) => !c.id).map((c) => c.name);
console.log(`wrote ${out.countries.length} countries, ${fs.statSync(file).size} bytes; without a code: ${unmapped.join(', ') || 'none'}`);
