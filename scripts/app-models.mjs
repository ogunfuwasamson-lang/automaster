// writes the apps' types from the server's own (src/lib/app/contract.ts), the iPhone's or Android's by the file's name:
//   node scripts/app-models.mjs ../ivyward-ios/Packages/IvywardCore/Sources/IvywardCore/API.swift
//   node scripts/app-models.mjs ../ivyward-android/core/src/main/kotlin/com/ivyward/core/API.kt
// a text the app doesn't know reads as .unknown, and a field that's gone reads as empty: an older app on someone's
// phone keeps opening its screens when the server moves on
import ts from "typescript";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const out = process.argv[2];
const KOTLIN = /\.kt$/.test(out ?? "");
const contract = resolve("src/lib/app/contract.ts");
const config = ts.parseJsonConfigFileContent(ts.readConfigFile("tsconfig.json", ts.sys.readFile).config, ts.sys, ".");
const program = ts.createProgram([contract], { ...config.options, noEmit: true, incremental: false });
const checker = program.getTypeChecker();
const file = program.getSourceFile(contract);

// numbers that can have a part after the point. the rest are whole
const PARTS = new Set(["gpa", "gpa_scale", "years"]);
const WORDS = new Set("associatedtype class deinit enum extension func import init inout internal let operator private protocol public static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil rethrows super self throw throws true try".split(" "));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const pascal = (s) => s.split(/[^A-Za-z0-9]+/).filter(Boolean).map(cap).join("");
const caseOf = (s) => { const c = low(pascal(s)) || "none"; return /^\d/.test(c) ? `n${c}` : WORDS.has(c) ? `\`${c}\`` : c; };
const camel = (s) => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const nameOf = (s) => (WORDS.has(s) ? `\`${s}\`` : camel(s));
const single = (s) => (/ies$/.test(s) ? s.replace(/ies$/, "y") : /(ss|us|is)$/.test(s) ? s : /(ch|sh|x)es$/.test(s) ? s.replace(/es$/, "") : s.replace(/s$/, ""));
const F = ts.TypeFlags;
let taken = new Set(); // names of types shared by several answers: a type inside an answer never hides one of them

const shared = new Map(); // a type with a name of its own, by that name: its Swift text
const named = new Map(); // ts type -> name
const roots = new Map();
const pieces = new Map(); // a piece's fields -> its name
for (const n of file.statements) if (ts.isTypeAliasDeclaration(n) && n.modifiers) roots.set(n.name.text, checker.getTypeAtLocation(n));

const free = (name) => (taken.has(name) ? `${name}Item` : name);
const strings = (parts) => parts.length > 0 && parts.every((t) => t.flags & F.StringLiteral);
const own = (t) => {
  const s = t.aliasSymbol;
  if (s && !t.aliasTypeArguments?.length && !/node_modules/.test(s.declarations?.[0]?.getSourceFile().fileName ?? "node_modules")) return s.name;
  const o = t.symbol;
  if (o && o.flags & ts.SymbolFlags.Interface && !/node_modules/.test(o.declarations[0].getSourceFile().fileName)) return o.name;
  return null;
};

const HARD = new Set("as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while".split(" "));
const ktName = (s) => (HARD.has(camel(s)) ? `\`${camel(s)}\`` : camel(s));
const ktType = (t) => /\?$/.test(t) ? `${ktType(t.slice(0, -1))}?` : t.replace(/^\[String: (.*)\]$/, (_, x) => `Map<String, ${ktType(x)}>`).replace(/^\[(.*)\]$/, (_, x) => `List<${ktType(x)}>`).replace(/^Bool$/, "Boolean").replace(/^Int$/, "Whole").replace(/^Double$/, "Part").replace(/^JSON$/, "JsonElement");
// a piece that can say nothing at all (whatever is in it may be missing, or is a list, or a yes or no) reads as that when
// it's gone: a phone with a newer app than the server still signs in. a school or a price has no such thing: the answer
// isn't one without it
const bare = (t) => {
  const props = checker.getPropertiesOfType(t);
  return props.length > 0 && props.every((s) => {
    const x = checker.getTypeOfSymbolAtLocation(s, file);
    const all = x.isUnion() ? x.types : [x];
    return !!(s.flags & ts.SymbolFlags.Optional) || all.some((y) => y.flags & (F.Null | F.Undefined)) || all.every((y) => y.flags & F.BooleanLike || checker.isArrayType(y) || checker.isTupleType(y));
  });
};
// what a field reads as when it's gone
const ktEmpty = (f) => (f.opt ? " = null" : { text: ' = ""', bool: " = false", int: " = 0", part: " = 0.0", many: " = emptyList()", holes: " = emptyList()", map: " = emptyMap()", word: ` = ${f.type}.Unknown`, bare: ` = ${ktType(f.type)}()` }[f.read] ?? "");

function enumText(name, values, pad) {
  const xs = [...new Set(values)].filter((v) => v !== "unknown");
  if (KOTLIN) return `${pad}@Serializable enum class ${name} { ${xs.map((v) => `@SerialName(${JSON.stringify(v)}) ${cap(caseOf(v).replace(/`/g, ""))}`).join(", ")}, @SerialName("unknown") Unknown }`;
  return [`${pad}public enum ${name}: String, Codable, Hashable, Sendable, CaseIterable, OpenWord {`, `${pad}    case ${xs.map((v) => (caseOf(v).replace(/`/g, "") === v ? caseOf(v) : `${caseOf(v)} = ${JSON.stringify(v)}`)).join(", ")}`, `${pad}    case unknown`, `${pad}    public init(from d: any Decoder) throws { self = Self(rawValue: (try? d.singleValueContainer().decode(String.self)) ?? "") ?? .unknown }`, `${pad}}`].join("\n");
}

// what a field is in Swift, and the call that reads it. `inner` collects the types that live inside this one
function swift(t, prop, inner, pad, optional = false) {
  if (t.isUnion()) {
    const parts = t.types.filter((x) => !(x.flags & (F.Null | F.Undefined)));
    const opt = optional || parts.length < t.types.length;
    if (parts.every((x) => x.flags & F.BooleanLiteral)) return { type: "Bool", read: "bool", opt };
    if (strings(parts) && parts.some((x) => /[A-Z ]/.test(x.value))) return { type: "String", read: "text", opt }; // words for people, not a code
    if (strings(parts)) {
      const alias = own(t) ?? (parts.length < t.types.length ? own(checker.getNonNullableType(t)) : null);
      const name = pascal(alias ?? prop);
      const values = parts.map((x) => x.value);
      if (alias) shared.has(name) || shared.set(name, enumText(name, values, "    "));
      const at = alias ? name : free(name);
      if (!alias && !inner.has(at)) inner.set(at, enumText(at, values, pad));
      return { type: at, read: opt ? "one" : "word", opt };
    }
    if (parts.every((x) => x.flags & F.NumberLike)) return { ...(PARTS.has(prop) ? { type: "Double", read: "part" } : { type: "Int", read: "int" }), opt };
    if (parts.length === 1) return { ...swift(parts[0], prop, inner, pad), opt };
    if (parts.every((x) => x.flags & F.Object && !checker.isArrayType(x))) return { ...struct(parts, prop, inner, pad), opt };
    if (parts.some((x) => x.flags & F.String)) return { type: "String", read: "text", opt };
    return { type: "JSON", read: "one", opt: true };
  }
  if (t.flags & (F.StringLiteral)) { const name = free(pascal(prop)); inner.has(name) || inner.set(name, enumText(name, [t.value], pad)); return { type: name, read: optional ? "one" : "word", opt: optional }; }
  if (t.flags & (F.String | F.TemplateLiteral)) return { type: "String", read: "text", opt: optional };
  if (t.flags & F.NumberLike) return PARTS.has(prop) ? { type: "Double", read: "part", opt: optional } : { type: "Int", read: "int", opt: optional };
  if (t.flags & F.BooleanLike) return { type: "Bool", read: "bool", opt: optional };
  if (t.flags & (F.Null | F.Undefined | F.Never)) return { type: "JSON", read: "one", opt: true };
  if (checker.isArrayType(t) || checker.isTupleType(t)) {
    const [el] = checker.getTypeArguments(t);
    const x = swift(el, single(prop), inner, pad);
    // items that can be missing ([null, "Your CV"]) keep their places: left out, everything after them would move up one
    const holes = x.opt && x.type !== "JSON";
    return { type: `[${x.type}${holes ? "?" : ""}]`, read: holes ? "holes" : "many", opt: optional };
  }
  const index = checker.getIndexInfoOfType(t, ts.IndexKind.String);
  if (index && !checker.getPropertiesOfType(t).length) { const x = swift(index.type, single(prop), inner, pad); return { type: `[String: ${x.type}]`, read: "map", opt: optional }; }
  if (t.flags & F.Object || t.isIntersection()) return { ...struct([t], prop, inner, pad), ...(bare(t) && !optional ? { read: "bare" } : {}), opt: optional };
  return { type: "JSON", read: "one", opt: true };
}

function struct(parts, prop, inner, pad) {
  const root = [...roots].find(([, r]) => parts.length === 1 && r === parts[0])?.[0];
  const alias = root ?? (parts.length === 1 ? own(parts[0]) : null);
  if (alias) {
    if (named.has(parts[0])) return { type: named.get(parts[0]), read: "one" };
    let name = pascal(alias);
    while (!root && (roots.has(name) || shared.has(name))) name += "Item";
    named.set(parts[0], name);
    shared.set(name, "");
    shared.set(name, structText(parts, name, "    "));
    return { type: name, read: "one" };
  }
  const body = structText(parts, "", "");
  if (pieces.has(body)) return { type: pieces.get(body), read: "one" };
  let name = free(pascal(prop) === "Type" ? "Sort" : pascal(prop));
  while (inner.has(name) && inner.get(name) !== structText(parts, name, pad)) name += "Item";
  inner.set(name, structText(parts, name, pad));
  return { type: name, read: "one" };
}

function structText(parts, name, pad) {
  const inner = new Map();
  const seen = new Map();
  for (const p of parts) for (const s of checker.getPropertiesOfType(p)) seen.set(s.name, [...(seen.get(s.name) ?? []), s]);
  const fields = [...seen].map(([key, syms]) => {
    const types = syms.map((s) => checker.getTypeOfSymbolAtLocation(s, file));
    const missing = syms.length < parts.length || syms.some((s) => s.flags & ts.SymbolFlags.Optional);
    // two shapes of one answer: a field's type is whatever it can be in either
    const all = [...new Set(types.flatMap((t) => (t.isUnion() && !own(t) ? t.types : [t])))];
    const real = all.filter((t) => !(t.flags & (F.Null | F.Undefined)));
    const x = types.length === 1 || real.length !== all.length || real.length > 1 ? (real.length === 1 || types.length === 1 ? swift(types.length === 1 ? types[0] : real[0], key, inner, `${pad}    `, missing || real.length < all.length) : swift({ isUnion: () => true, types: all }, key, inner, `${pad}    `, missing)) : swift(types[0], key, inner, `${pad}    `, missing);
    return { key, ...x };
  });
  const id = fields.find((f) => f.key === "id" && f.type === "String" && !f.opt) ? "id" : fields.find((f) => f.key === "key" && f.type === "String" && !f.opt) ? "key" : null;
  if (KOTLIN) {
    const own = [...(id === "key" ? [`${pad}    val id get() = key`] : []), ...inner.values()];
    return [`${pad}@Serializable data class ${name}(`, ...fields.map((f) => `${pad}    ${camel(f.key) === f.key ? "" : `@SerialName(${JSON.stringify(f.key)}) `}val ${ktName(f.key)}: ${ktType(f.type)}${f.opt ? "?" : ""}${ktEmpty(f)},`), own.length ? `${pad}) {` : `${pad})`, ...own, ...(own.length ? [`${pad}}`] : [])].join("\n");
  }
  const lines = [`${pad}public struct ${name}: Decodable, Hashable, Sendable${id ? ", Identifiable" : ""} {`];
  for (const f of fields) lines.push(`${pad}    public var ${nameOf(f.key)}: ${f.type}${f.opt ? "?" : ""}`);
  if (id === "key") lines.push(`${pad}    public var id: String { key }`);
  lines.push(`${pad}    public init(from d: any Decoder) throws {`, `${pad}        let c = try d.container(keyedBy: Name.self)`);
  for (const f of fields) lines.push(`${pad}        ${f.key === "c" || f.key === "d" ? "self." : ""}${nameOf(f.key)} = ${f.opt ? "" : f.read === "bare" || (f.read === "one" && f.type !== "JSON") ? "try " : ""}c.${f.opt ? `${f.read.replace("bare", "one")}IfAny` : f.read}(${JSON.stringify(f.key)})`);
  lines.push(`${pad}    }`);
  for (const t of inner.values()) lines.push(t);
  lines.push(`${pad}}`);
  return lines.join("\n");
}

// the pieces first: whatever else has exactly the same fields is that piece too
const PIECES = ["MoveStep", "TripPick", "CityEvent", "Due", "Award", "Region", "DocKind", "Letter", "ChapterCard"];
function all() {
  shared.clear();
  named.clear();
  pieces.clear();
  for (const n of PIECES) pieces.set(structText([roots.get(n)], "", ""), n);
  shared.clear();
  named.clear();
  for (const [name, t] of roots) {
    if (named.has(t)) continue;
    if (t.isUnion() && strings(t.types)) { shared.set(name, enumText(name, t.types.map((x) => x.value), "    ")); continue; }
    named.set(t, name);
    shared.set(name, "");
    shared.set(name, structText(t.isUnion() ? t.types.filter((x) => !(x.flags & F.Null)) : [t], name, "    "));
  }
}
// twice: only the first time round shows which names are shared
all();
taken = new Set(shared.keys());
all();

// the same type inside several answers is one type: lift it out, so a school's look is a look everywhere
for (const name of ["Look"]) {
  const block = KOTLIN ? new RegExp(`^( {8,})@Serializable enum class ${name} .*\\n`, "gm") : new RegExp(`^( {8,})public enum ${name}: [\\s\\S]*?\\n\\1\\}\\n`, "gm");
  for (const [n, body] of shared) shared.set(n, body.replace(block, (m, pad) => (shared.set(name, m.trimEnd().replace(new RegExp(`^${pad}`, "gm"), "    ")), "")));
}

const text = `// Written by scripts/app-models.mjs in the server's repository, from the server's own types. Don't change it here:
// change src/lib/app/contract.ts or a view there, and run the script again.
${KOTLIN ? '@file:Suppress("unused")\n\npackage com.ivyward.core\n\nimport kotlinx.serialization.SerialName\nimport kotlinx.serialization.Serializable\nimport kotlinx.serialization.json.JsonElement\n\nobject API {' : "\npublic enum API {"}
${[...shared].sort(([a], [b]) => a.localeCompare(b)).map(([, s]) => s).join("\n\n")}
}
`;
if (out) writeFileSync(out, text);
else process.stdout.write(text);
console.error(`${shared.size} types, ${text.split("\n").length} lines`);
