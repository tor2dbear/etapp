#!/usr/bin/env node
// Would anything unintended be published?
//
// The served bundle *is* the repo root — wrangler uploads the directory and
// `.assetsignore` names what to leave out. That makes it an exclusion list, which
// fails in the one direction nobody notices: a file nobody thought about is not
// left out, it is published. It has happened twice — the test suite itself, and a
// scratch probe — both caught in review rather than by anything running.
//
// So this turns the exclusion list around: every file has to be *either* something
// the board serves on purpose, or excluded. Anything else is reported.
//
// A plain script, not a test, on purpose. It runs from `predeploy` and from CI, and
// it is copied into the exported product — which has neither a test runner nor a
// browser. Node builtins only; nothing to install.
//
// This file is the instance's half: what *this* repo serves on purpose. The rules — the
// matcher, the walk, the three readings, the report — are `scripts/lib/bundle-guard.mjs`,
// one copy shared with the product and the site (see the note there).
import { bundleGuard, runGuard, matcher, lines, report } from "./lib/bundle-guard.mjs";

// What the board serves, and what may live inside each of it. Patterns over *paths*,
// not a set of top-level names: `data` and `fonts` are directories, and a name-only
// rule passes anything dropped inside them — `data/notes.txt` publishes just as
// readily as a file in the root. Naming the contents is also the only way the list
// says what it means.
// Nothing here is required to exist: an instance without `_headers`, or a fresh
// checkout before the first harvest, is not broken. This asks what may ship, not
// what must.
export const SERVED = {
  "index.html": /^index\.html$/,
  "app.js": /^app\.js$/,
  // Served because the board imports it. `.js`, not `.mjs`: every other served file
  // is `.js` and `.mjs` is the convention for the scripts/ that are not served — and
  // one fewer extension is one fewer thing a host has to map to text/javascript. The spelling rules have to be reachable from
  // the browser as well as from Node, and `scripts/` is excluded — which is precisely
  // how app.js came to carry its own divergent copy of them.
  "format.js": /^format\.js$/,
  "styles.css": /^styles\.css$/,
  _headers: /^_headers$/,
  "ROADMAP.md": /^ROADMAP\.md$/,
  data: /^data\/roadmap\.(json|js)$/,
  // LICENSE.md belongs in the bundle and is not an oversight: Geist is OFL-1.1,
  // which requires the licence to travel with the font files.
  fonts: /^fonts\/([\w.-]+\.woff2|LICENSE\.md)$/,
};
const guard = bundleGuard(SERVED);
export const served = guard.served;
export const auditBundle = guard.auditBundle;
export { matcher, lines, report };

await runGuard(import.meta.url, guard);
