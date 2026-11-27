// Fails if nl/fr dictionaries do not have exactly the same keys as en.
import { readFileSync } from "node:fs";

const dir = new URL("../src/app/[lang]/dictionaries/", import.meta.url);
const keys = (o, p = "") =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`],
  );
const load = (l) => keys(JSON.parse(readFileSync(new URL(`${l}.json`, dir), "utf8"))).sort();
const en = load("en");
let bad = false;
for (const l of ["nl", "fr"]) {
  const k = load(l);
  const missing = en.filter((x) => !k.includes(x));
  const extra = k.filter((x) => !en.includes(x));
  if (missing.length || extra.length) {
    bad = true;
    console.error(l, "missing:", missing, "extra:", extra);
  } else console.log(l, "ok", k.length, "keys");
}
process.exit(bad ? 1 : 0);
