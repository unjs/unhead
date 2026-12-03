// scripts/scratchpad/fixture.ts
import { createServer } from "node:http";

// packages/unhead/src/utils/hasOwn.ts
var hasOwnProperty = Object.prototype.hasOwnProperty;
function hasOwn(object, key) {
  return hasOwnProperty.call(object, key);
}

// packages/unhead/src/utils/unsafeKey.ts
// @__NO_SIDE_EFFECTS__
function isUnsafeKey(key) {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

// packages/unhead/src/utils/walkResolver.ts
var isPrim = (v) => !v || typeof v !== "object" && typeof v !== "function";
function walkResolver(val, resolve, key, skipPrim = !resolve || !!resolve._static) {
  if (key === "_resolver")
    return val;
  if (typeof val === "function" && key !== "titleTemplate" && !key?.startsWith("on"))
    val = val();
  const v = resolve ? resolve(key, val) : val;
  if (!v || typeof v !== "object")
    return v;
  if (Array.isArray(v)) {
    let out;
    for (let i = 0; i < v.length; i++) {
      const item = v[i];
      const r = skipPrim && isPrim(item) ? item : walkResolver(item, resolve, void 0, skipPrim);
      if (!out && r !== item)
        out = v.slice(0, i);
      if (out)
        out[i] = r;
    }
    return out || v;
  }
  if (v.constructor === Object) {
    let next;
    for (const k in v) {
      const unsafe = isUnsafeKey(k);
      const child = unsafe ? void 0 : v[k];
      const r = unsafe ? void 0 : skipPrim && isPrim(child) ? child : walkResolver(child, resolve, k, skipPrim);
      if (!next && (unsafe || r !== child)) {
        next = {};
        for (const pk in v) {
          if (pk === k)
            break;
          next[pk] = v[pk];
        }
      }
      if (next && !unsafe)
        next[k] = r;
    }
    return next || v;
  }
  return v;
}

// packages/unhead/src/utils/attrs.ts
var INVALID_ATTR_NAME_RE = /[\s"'<>/=\x00-\x1F\x7F]/;

// packages/unhead/src/utils/const.ts
var SelfClosingTags = /* @__PURE__ */ new Set(["meta", "link", "base"]);
var DupeableTags = /* @__PURE__ */ new Set(["link", "style", "script", "noscript"]);
var TagsWithInnerContent = /* @__PURE__ */ new Set(["title", "titleTemplate", "script", "style", "noscript"]);
var HasElementTags = /* @__PURE__ */ new Set(["base", "meta", "link", "style", "script", "noscript"]);
var ValidHeadTags = /* @__PURE__ */ new Set(["title", "base", "htmlAttrs", "bodyAttrs", "meta", "link", "style", "script", "noscript"]);
var UniqueTags = /* @__PURE__ */ new Set(["base", "title", "titleTemplate", "bodyAttrs", "htmlAttrs", "templateParams"]);
var TagConfigKeys = /* @__PURE__ */ new Set(["key", "tagPosition", "tagPriority", "tagDuplicateStrategy", "innerHTML", "textContent", "processTemplateParams"]);
var UsesMergeStrategy = /* @__PURE__ */ new Set(["templateParams", "htmlAttrs", "bodyAttrs"]);
var TagPriorityAliases = { critical: -8, high: -1, low: 2 };
var hasContent = (value) => typeof value === "number" ? Number.isFinite(value) : value;
function isJsonScriptType(type) {
  return type.endsWith("json") || type === "importmap" || type === "speculationrules";
}

// packages/unhead/src/utils/normalize.ts
var ASCII_UPPER_RE = /[A-Z]/g;
var NON_LOWERCASE_ATTR_RE = /[^a-z0-9_:.@-]/;
var CLASS_SEPARATOR_RE = /[\t\n\f\r ]+/;
function normalizeStyleClassProps(key, value) {
  const isStyle = key === "style";
  const store = isStyle ? /* @__PURE__ */ new Map() : /* @__PURE__ */ new Set();
  const add = (item) => {
    if (typeof item === "string") {
      if (isStyle) {
        const colon = item.indexOf(":");
        if (colon > 0)
          store.set(item.slice(0, colon).trim(), item.slice(colon + 1).trim());
      } else {
        item.split(CLASS_SEPARATOR_RE).forEach((name) => name && store.add(name));
      }
    } else if (Array.isArray(item)) {
      item.forEach(add);
    } else if (item && typeof item === "object") {
      for (const name in item) {
        const value2 = item[name];
        if (value2 !== "false" && (value2 || isStyle && value2 === 0))
          isStyle ? store.set(name.trim(), String(value2)) : add(name);
      }
    }
  };
  add(isStyle && typeof value === "string" ? value.split(";") : value);
  return store;
}
function normalizeProps(tag, input) {
  tag.props = tag.props || {};
  if (!input)
    return tag;
  if (tag.tag === "templateParams") {
    tag.props = { ...input };
    return tag;
  }
  const isHtmlTag = HasElementTags.has(tag.tag) || tag.tag === "htmlAttrs" || tag.tag === "bodyAttrs";
  for (const prop in input) {
    if (isUnsafeKey(prop))
      continue;
    const isData = prop.startsWith("data-");
    const isConfig = TagConfigKeys.has(prop);
    let key = prop;
    if (isHtmlTag && !isConfig && (!prop || NON_LOWERCASE_ATTR_RE.test(prop))) {
      if (!isData)
        key = prop.replace(ASCII_UPPER_RE, (letter) => letter.toLowerCase());
      if (!key || INVALID_ATTR_NAME_RE.test(key))
        continue;
    }
    const value = input[prop];
    if (value === null) {
      tag.props[key] = null;
    } else if (prop === "class" || prop === "style") {
      tag.props[prop] = normalizeStyleClassProps(prop, value);
    } else if (isConfig) {
      if ((prop === "textContent" || prop === "innerHTML") && typeof value === "object") {
        const type = input.type || "application/json";
        if (isJsonScriptType(type)) {
          tag.props.type = type;
          tag[prop] = JSON.stringify(value);
        }
      } else {
        tag[prop] = value;
      }
    } else if (value !== void 0) {
      const str = String(value);
      const preserveString = isData || tag.tag === "meta" && key === "content" || tag.tag === "script" && typeof value === "string" && (key === "type" || key === "language");
      tag.props[key] = str === "true" || str === "" ? preserveString ? str : true : !value && isData && str === "false" ? "false" : value;
    }
  }
  return tag;
}
function resolveHeadInput(input, propResolvers) {
  const len = propResolvers.length;
  if (!len)
    return walkResolver(input);
  const resolve = len === 1 ? propResolvers[0] : (key, val) => {
    for (let i = 0; i < len; i++)
      val = propResolvers[i](key, val);
    return val;
  };
  return walkResolver(resolve(void 0, input), resolve, void 0, propResolvers.every((r) => r._static));
}
function cloneTagProps(source) {
  const props = { ...source };
  if (props.class instanceof Set)
    props.class = new Set(props.class);
  if (props.style instanceof Map)
    props.style = new Map(props.style);
  return props;
}
function normalizeTag(tags, tagName, _input) {
  if (typeof _input !== "object" && tagName !== "templateParams") {
    tags.push({ tag: tagName, props: {}, [tagName === "script" || tagName === "noscript" || tagName === "style" ? "innerHTML" : "textContent"]: _input });
    return;
  }
  const tag = normalizeProps({ tag: tagName, props: {} }, typeof _input === "object" ? _input : { textContent: _input });
  if (tag.key && DupeableTags.has(tag.tag))
    tag.props["data-hid"] = tag._h = tag.key;
  if (Array.isArray(tag.props.content)) {
    for (const content of tag.props.content) {
      const props = cloneTagProps(tag.props);
      props.content = content;
      tags.push({ ...tag, props });
    }
  } else {
    tags.push(tag);
  }
}
function normalizeEntryToTags(input, propResolvers) {
  if (!input)
    return [];
  if (typeof input === "function")
    input = input();
  input = resolveHeadInput(input, propResolvers);
  const tags = [];
  for (const key in input) {
    const value = input[key];
    if (value !== void 0) {
      if (Array.isArray(value)) {
        for (const v of value) normalizeTag(tags, key, v);
      } else {
        normalizeTag(tags, key, value);
      }
    }
  }
  return tags;
}

// packages/unhead/src/parser/namedReferences.json
var namedReferences_default = {
  AElig: "\xC6",
  "AElig;": "\xC6",
  AMP: "&",
  "AMP;": "&",
  Aacute: "\xC1",
  "Aacute;": "\xC1",
  "Abreve;": "\u0102",
  Acirc: "\xC2",
  "Acirc;": "\xC2",
  "Acy;": "\u0410",
  "Afr;": "\u{1D504}",
  Agrave: "\xC0",
  "Agrave;": "\xC0",
  "Alpha;": "\u0391",
  "Amacr;": "\u0100",
  "And;": "\u2A53",
  "Aogon;": "\u0104",
  "Aopf;": "\u{1D538}",
  "ApplyFunction;": "\u2061",
  Aring: "\xC5",
  "Aring;": "\xC5",
  "Ascr;": "\u{1D49C}",
  "Assign;": "\u2254",
  Atilde: "\xC3",
  "Atilde;": "\xC3",
  Auml: "\xC4",
  "Auml;": "\xC4",
  "Backslash;": "\u2216",
  "Barv;": "\u2AE7",
  "Barwed;": "\u2306",
  "Bcy;": "\u0411",
  "Because;": "\u2235",
  "Bernoullis;": "\u212C",
  "Beta;": "\u0392",
  "Bfr;": "\u{1D505}",
  "Bopf;": "\u{1D539}",
  "Breve;": "\u02D8",
  "Bscr;": "\u212C",
  "Bumpeq;": "\u224E",
  "CHcy;": "\u0427",
  COPY: "\xA9",
  "COPY;": "\xA9",
  "Cacute;": "\u0106",
  "Cap;": "\u22D2",
  "CapitalDifferentialD;": "\u2145",
  "Cayleys;": "\u212D",
  "Ccaron;": "\u010C",
  Ccedil: "\xC7",
  "Ccedil;": "\xC7",
  "Ccirc;": "\u0108",
  "Cconint;": "\u2230",
  "Cdot;": "\u010A",
  "Cedilla;": "\xB8",
  "CenterDot;": "\xB7",
  "Cfr;": "\u212D",
  "Chi;": "\u03A7",
  "CircleDot;": "\u2299",
  "CircleMinus;": "\u2296",
  "CirclePlus;": "\u2295",
  "CircleTimes;": "\u2297",
  "ClockwiseContourIntegral;": "\u2232",
  "CloseCurlyDoubleQuote;": "\u201D",
  "CloseCurlyQuote;": "\u2019",
  "Colon;": "\u2237",
  "Colone;": "\u2A74",
  "Congruent;": "\u2261",
  "Conint;": "\u222F",
  "ContourIntegral;": "\u222E",
  "Copf;": "\u2102",
  "Coproduct;": "\u2210",
  "CounterClockwiseContourIntegral;": "\u2233",
  "Cross;": "\u2A2F",
  "Cscr;": "\u{1D49E}",
  "Cup;": "\u22D3",
  "CupCap;": "\u224D",
  "DD;": "\u2145",
  "DDotrahd;": "\u2911",
  "DJcy;": "\u0402",
  "DScy;": "\u0405",
  "DZcy;": "\u040F",
  "Dagger;": "\u2021",
  "Darr;": "\u21A1",
  "Dashv;": "\u2AE4",
  "Dcaron;": "\u010E",
  "Dcy;": "\u0414",
  "Del;": "\u2207",
  "Delta;": "\u0394",
  "Dfr;": "\u{1D507}",
  "DiacriticalAcute;": "\xB4",
  "DiacriticalDot;": "\u02D9",
  "DiacriticalDoubleAcute;": "\u02DD",
  "DiacriticalGrave;": "`",
  "DiacriticalTilde;": "\u02DC",
  "Diamond;": "\u22C4",
  "DifferentialD;": "\u2146",
  "Dopf;": "\u{1D53B}",
  "Dot;": "\xA8",
  "DotDot;": "\u20DC",
  "DotEqual;": "\u2250",
  "DoubleContourIntegral;": "\u222F",
  "DoubleDot;": "\xA8",
  "DoubleDownArrow;": "\u21D3",
  "DoubleLeftArrow;": "\u21D0",
  "DoubleLeftRightArrow;": "\u21D4",
  "DoubleLeftTee;": "\u2AE4",
  "DoubleLongLeftArrow;": "\u27F8",
  "DoubleLongLeftRightArrow;": "\u27FA",
  "DoubleLongRightArrow;": "\u27F9",
  "DoubleRightArrow;": "\u21D2",
  "DoubleRightTee;": "\u22A8",
  "DoubleUpArrow;": "\u21D1",
  "DoubleUpDownArrow;": "\u21D5",
  "DoubleVerticalBar;": "\u2225",
  "DownArrow;": "\u2193",
  "DownArrowBar;": "\u2913",
  "DownArrowUpArrow;": "\u21F5",
  "DownBreve;": "\u0311",
  "DownLeftRightVector;": "\u2950",
  "DownLeftTeeVector;": "\u295E",
  "DownLeftVector;": "\u21BD",
  "DownLeftVectorBar;": "\u2956",
  "DownRightTeeVector;": "\u295F",
  "DownRightVector;": "\u21C1",
  "DownRightVectorBar;": "\u2957",
  "DownTee;": "\u22A4",
  "DownTeeArrow;": "\u21A7",
  "Downarrow;": "\u21D3",
  "Dscr;": "\u{1D49F}",
  "Dstrok;": "\u0110",
  "ENG;": "\u014A",
  ETH: "\xD0",
  "ETH;": "\xD0",
  Eacute: "\xC9",
  "Eacute;": "\xC9",
  "Ecaron;": "\u011A",
  Ecirc: "\xCA",
  "Ecirc;": "\xCA",
  "Ecy;": "\u042D",
  "Edot;": "\u0116",
  "Efr;": "\u{1D508}",
  Egrave: "\xC8",
  "Egrave;": "\xC8",
  "Element;": "\u2208",
  "Emacr;": "\u0112",
  "EmptySmallSquare;": "\u25FB",
  "EmptyVerySmallSquare;": "\u25AB",
  "Eogon;": "\u0118",
  "Eopf;": "\u{1D53C}",
  "Epsilon;": "\u0395",
  "Equal;": "\u2A75",
  "EqualTilde;": "\u2242",
  "Equilibrium;": "\u21CC",
  "Escr;": "\u2130",
  "Esim;": "\u2A73",
  "Eta;": "\u0397",
  Euml: "\xCB",
  "Euml;": "\xCB",
  "Exists;": "\u2203",
  "ExponentialE;": "\u2147",
  "Fcy;": "\u0424",
  "Ffr;": "\u{1D509}",
  "FilledSmallSquare;": "\u25FC",
  "FilledVerySmallSquare;": "\u25AA",
  "Fopf;": "\u{1D53D}",
  "ForAll;": "\u2200",
  "Fouriertrf;": "\u2131",
  "Fscr;": "\u2131",
  "GJcy;": "\u0403",
  GT: ">",
  "GT;": ">",
  "Gamma;": "\u0393",
  "Gammad;": "\u03DC",
  "Gbreve;": "\u011E",
  "Gcedil;": "\u0122",
  "Gcirc;": "\u011C",
  "Gcy;": "\u0413",
  "Gdot;": "\u0120",
  "Gfr;": "\u{1D50A}",
  "Gg;": "\u22D9",
  "Gopf;": "\u{1D53E}",
  "GreaterEqual;": "\u2265",
  "GreaterEqualLess;": "\u22DB",
  "GreaterFullEqual;": "\u2267",
  "GreaterGreater;": "\u2AA2",
  "GreaterLess;": "\u2277",
  "GreaterSlantEqual;": "\u2A7E",
  "GreaterTilde;": "\u2273",
  "Gscr;": "\u{1D4A2}",
  "Gt;": "\u226B",
  "HARDcy;": "\u042A",
  "Hacek;": "\u02C7",
  "Hat;": "^",
  "Hcirc;": "\u0124",
  "Hfr;": "\u210C",
  "HilbertSpace;": "\u210B",
  "Hopf;": "\u210D",
  "HorizontalLine;": "\u2500",
  "Hscr;": "\u210B",
  "Hstrok;": "\u0126",
  "HumpDownHump;": "\u224E",
  "HumpEqual;": "\u224F",
  "IEcy;": "\u0415",
  "IJlig;": "\u0132",
  "IOcy;": "\u0401",
  Iacute: "\xCD",
  "Iacute;": "\xCD",
  Icirc: "\xCE",
  "Icirc;": "\xCE",
  "Icy;": "\u0418",
  "Idot;": "\u0130",
  "Ifr;": "\u2111",
  Igrave: "\xCC",
  "Igrave;": "\xCC",
  "Im;": "\u2111",
  "Imacr;": "\u012A",
  "ImaginaryI;": "\u2148",
  "Implies;": "\u21D2",
  "Int;": "\u222C",
  "Integral;": "\u222B",
  "Intersection;": "\u22C2",
  "InvisibleComma;": "\u2063",
  "InvisibleTimes;": "\u2062",
  "Iogon;": "\u012E",
  "Iopf;": "\u{1D540}",
  "Iota;": "\u0399",
  "Iscr;": "\u2110",
  "Itilde;": "\u0128",
  "Iukcy;": "\u0406",
  Iuml: "\xCF",
  "Iuml;": "\xCF",
  "Jcirc;": "\u0134",
  "Jcy;": "\u0419",
  "Jfr;": "\u{1D50D}",
  "Jopf;": "\u{1D541}",
  "Jscr;": "\u{1D4A5}",
  "Jsercy;": "\u0408",
  "Jukcy;": "\u0404",
  "KHcy;": "\u0425",
  "KJcy;": "\u040C",
  "Kappa;": "\u039A",
  "Kcedil;": "\u0136",
  "Kcy;": "\u041A",
  "Kfr;": "\u{1D50E}",
  "Kopf;": "\u{1D542}",
  "Kscr;": "\u{1D4A6}",
  "LJcy;": "\u0409",
  LT: "<",
  "LT;": "<",
  "Lacute;": "\u0139",
  "Lambda;": "\u039B",
  "Lang;": "\u27EA",
  "Laplacetrf;": "\u2112",
  "Larr;": "\u219E",
  "Lcaron;": "\u013D",
  "Lcedil;": "\u013B",
  "Lcy;": "\u041B",
  "LeftAngleBracket;": "\u27E8",
  "LeftArrow;": "\u2190",
  "LeftArrowBar;": "\u21E4",
  "LeftArrowRightArrow;": "\u21C6",
  "LeftCeiling;": "\u2308",
  "LeftDoubleBracket;": "\u27E6",
  "LeftDownTeeVector;": "\u2961",
  "LeftDownVector;": "\u21C3",
  "LeftDownVectorBar;": "\u2959",
  "LeftFloor;": "\u230A",
  "LeftRightArrow;": "\u2194",
  "LeftRightVector;": "\u294E",
  "LeftTee;": "\u22A3",
  "LeftTeeArrow;": "\u21A4",
  "LeftTeeVector;": "\u295A",
  "LeftTriangle;": "\u22B2",
  "LeftTriangleBar;": "\u29CF",
  "LeftTriangleEqual;": "\u22B4",
  "LeftUpDownVector;": "\u2951",
  "LeftUpTeeVector;": "\u2960",
  "LeftUpVector;": "\u21BF",
  "LeftUpVectorBar;": "\u2958",
  "LeftVector;": "\u21BC",
  "LeftVectorBar;": "\u2952",
  "Leftarrow;": "\u21D0",
  "Leftrightarrow;": "\u21D4",
  "LessEqualGreater;": "\u22DA",
  "LessFullEqual;": "\u2266",
  "LessGreater;": "\u2276",
  "LessLess;": "\u2AA1",
  "LessSlantEqual;": "\u2A7D",
  "LessTilde;": "\u2272",
  "Lfr;": "\u{1D50F}",
  "Ll;": "\u22D8",
  "Lleftarrow;": "\u21DA",
  "Lmidot;": "\u013F",
  "LongLeftArrow;": "\u27F5",
  "LongLeftRightArrow;": "\u27F7",
  "LongRightArrow;": "\u27F6",
  "Longleftarrow;": "\u27F8",
  "Longleftrightarrow;": "\u27FA",
  "Longrightarrow;": "\u27F9",
  "Lopf;": "\u{1D543}",
  "LowerLeftArrow;": "\u2199",
  "LowerRightArrow;": "\u2198",
  "Lscr;": "\u2112",
  "Lsh;": "\u21B0",
  "Lstrok;": "\u0141",
  "Lt;": "\u226A",
  "Map;": "\u2905",
  "Mcy;": "\u041C",
  "MediumSpace;": "\u205F",
  "Mellintrf;": "\u2133",
  "Mfr;": "\u{1D510}",
  "MinusPlus;": "\u2213",
  "Mopf;": "\u{1D544}",
  "Mscr;": "\u2133",
  "Mu;": "\u039C",
  "NJcy;": "\u040A",
  "Nacute;": "\u0143",
  "Ncaron;": "\u0147",
  "Ncedil;": "\u0145",
  "Ncy;": "\u041D",
  "NegativeMediumSpace;": "\u200B",
  "NegativeThickSpace;": "\u200B",
  "NegativeThinSpace;": "\u200B",
  "NegativeVeryThinSpace;": "\u200B",
  "NestedGreaterGreater;": "\u226B",
  "NestedLessLess;": "\u226A",
  "NewLine;": "\n",
  "Nfr;": "\u{1D511}",
  "NoBreak;": "\u2060",
  "NonBreakingSpace;": "\xA0",
  "Nopf;": "\u2115",
  "Not;": "\u2AEC",
  "NotCongruent;": "\u2262",
  "NotCupCap;": "\u226D",
  "NotDoubleVerticalBar;": "\u2226",
  "NotElement;": "\u2209",
  "NotEqual;": "\u2260",
  "NotEqualTilde;": "\u2242\u0338",
  "NotExists;": "\u2204",
  "NotGreater;": "\u226F",
  "NotGreaterEqual;": "\u2271",
  "NotGreaterFullEqual;": "\u2267\u0338",
  "NotGreaterGreater;": "\u226B\u0338",
  "NotGreaterLess;": "\u2279",
  "NotGreaterSlantEqual;": "\u2A7E\u0338",
  "NotGreaterTilde;": "\u2275",
  "NotHumpDownHump;": "\u224E\u0338",
  "NotHumpEqual;": "\u224F\u0338",
  "NotLeftTriangle;": "\u22EA",
  "NotLeftTriangleBar;": "\u29CF\u0338",
  "NotLeftTriangleEqual;": "\u22EC",
  "NotLess;": "\u226E",
  "NotLessEqual;": "\u2270",
  "NotLessGreater;": "\u2278",
  "NotLessLess;": "\u226A\u0338",
  "NotLessSlantEqual;": "\u2A7D\u0338",
  "NotLessTilde;": "\u2274",
  "NotNestedGreaterGreater;": "\u2AA2\u0338",
  "NotNestedLessLess;": "\u2AA1\u0338",
  "NotPrecedes;": "\u2280",
  "NotPrecedesEqual;": "\u2AAF\u0338",
  "NotPrecedesSlantEqual;": "\u22E0",
  "NotReverseElement;": "\u220C",
  "NotRightTriangle;": "\u22EB",
  "NotRightTriangleBar;": "\u29D0\u0338",
  "NotRightTriangleEqual;": "\u22ED",
  "NotSquareSubset;": "\u228F\u0338",
  "NotSquareSubsetEqual;": "\u22E2",
  "NotSquareSuperset;": "\u2290\u0338",
  "NotSquareSupersetEqual;": "\u22E3",
  "NotSubset;": "\u2282\u20D2",
  "NotSubsetEqual;": "\u2288",
  "NotSucceeds;": "\u2281",
  "NotSucceedsEqual;": "\u2AB0\u0338",
  "NotSucceedsSlantEqual;": "\u22E1",
  "NotSucceedsTilde;": "\u227F\u0338",
  "NotSuperset;": "\u2283\u20D2",
  "NotSupersetEqual;": "\u2289",
  "NotTilde;": "\u2241",
  "NotTildeEqual;": "\u2244",
  "NotTildeFullEqual;": "\u2247",
  "NotTildeTilde;": "\u2249",
  "NotVerticalBar;": "\u2224",
  "Nscr;": "\u{1D4A9}",
  Ntilde: "\xD1",
  "Ntilde;": "\xD1",
  "Nu;": "\u039D",
  "OElig;": "\u0152",
  Oacute: "\xD3",
  "Oacute;": "\xD3",
  Ocirc: "\xD4",
  "Ocirc;": "\xD4",
  "Ocy;": "\u041E",
  "Odblac;": "\u0150",
  "Ofr;": "\u{1D512}",
  Ograve: "\xD2",
  "Ograve;": "\xD2",
  "Omacr;": "\u014C",
  "Omega;": "\u03A9",
  "Omicron;": "\u039F",
  "Oopf;": "\u{1D546}",
  "OpenCurlyDoubleQuote;": "\u201C",
  "OpenCurlyQuote;": "\u2018",
  "Or;": "\u2A54",
  "Oscr;": "\u{1D4AA}",
  Oslash: "\xD8",
  "Oslash;": "\xD8",
  Otilde: "\xD5",
  "Otilde;": "\xD5",
  "Otimes;": "\u2A37",
  Ouml: "\xD6",
  "Ouml;": "\xD6",
  "OverBar;": "\u203E",
  "OverBrace;": "\u23DE",
  "OverBracket;": "\u23B4",
  "OverParenthesis;": "\u23DC",
  "PartialD;": "\u2202",
  "Pcy;": "\u041F",
  "Pfr;": "\u{1D513}",
  "Phi;": "\u03A6",
  "Pi;": "\u03A0",
  "PlusMinus;": "\xB1",
  "Poincareplane;": "\u210C",
  "Popf;": "\u2119",
  "Pr;": "\u2ABB",
  "Precedes;": "\u227A",
  "PrecedesEqual;": "\u2AAF",
  "PrecedesSlantEqual;": "\u227C",
  "PrecedesTilde;": "\u227E",
  "Prime;": "\u2033",
  "Product;": "\u220F",
  "Proportion;": "\u2237",
  "Proportional;": "\u221D",
  "Pscr;": "\u{1D4AB}",
  "Psi;": "\u03A8",
  QUOT: '"',
  "QUOT;": '"',
  "Qfr;": "\u{1D514}",
  "Qopf;": "\u211A",
  "Qscr;": "\u{1D4AC}",
  "RBarr;": "\u2910",
  REG: "\xAE",
  "REG;": "\xAE",
  "Racute;": "\u0154",
  "Rang;": "\u27EB",
  "Rarr;": "\u21A0",
  "Rarrtl;": "\u2916",
  "Rcaron;": "\u0158",
  "Rcedil;": "\u0156",
  "Rcy;": "\u0420",
  "Re;": "\u211C",
  "ReverseElement;": "\u220B",
  "ReverseEquilibrium;": "\u21CB",
  "ReverseUpEquilibrium;": "\u296F",
  "Rfr;": "\u211C",
  "Rho;": "\u03A1",
  "RightAngleBracket;": "\u27E9",
  "RightArrow;": "\u2192",
  "RightArrowBar;": "\u21E5",
  "RightArrowLeftArrow;": "\u21C4",
  "RightCeiling;": "\u2309",
  "RightDoubleBracket;": "\u27E7",
  "RightDownTeeVector;": "\u295D",
  "RightDownVector;": "\u21C2",
  "RightDownVectorBar;": "\u2955",
  "RightFloor;": "\u230B",
  "RightTee;": "\u22A2",
  "RightTeeArrow;": "\u21A6",
  "RightTeeVector;": "\u295B",
  "RightTriangle;": "\u22B3",
  "RightTriangleBar;": "\u29D0",
  "RightTriangleEqual;": "\u22B5",
  "RightUpDownVector;": "\u294F",
  "RightUpTeeVector;": "\u295C",
  "RightUpVector;": "\u21BE",
  "RightUpVectorBar;": "\u2954",
  "RightVector;": "\u21C0",
  "RightVectorBar;": "\u2953",
  "Rightarrow;": "\u21D2",
  "Ropf;": "\u211D",
  "RoundImplies;": "\u2970",
  "Rrightarrow;": "\u21DB",
  "Rscr;": "\u211B",
  "Rsh;": "\u21B1",
  "RuleDelayed;": "\u29F4",
  "SHCHcy;": "\u0429",
  "SHcy;": "\u0428",
  "SOFTcy;": "\u042C",
  "Sacute;": "\u015A",
  "Sc;": "\u2ABC",
  "Scaron;": "\u0160",
  "Scedil;": "\u015E",
  "Scirc;": "\u015C",
  "Scy;": "\u0421",
  "Sfr;": "\u{1D516}",
  "ShortDownArrow;": "\u2193",
  "ShortLeftArrow;": "\u2190",
  "ShortRightArrow;": "\u2192",
  "ShortUpArrow;": "\u2191",
  "Sigma;": "\u03A3",
  "SmallCircle;": "\u2218",
  "Sopf;": "\u{1D54A}",
  "Sqrt;": "\u221A",
  "Square;": "\u25A1",
  "SquareIntersection;": "\u2293",
  "SquareSubset;": "\u228F",
  "SquareSubsetEqual;": "\u2291",
  "SquareSuperset;": "\u2290",
  "SquareSupersetEqual;": "\u2292",
  "SquareUnion;": "\u2294",
  "Sscr;": "\u{1D4AE}",
  "Star;": "\u22C6",
  "Sub;": "\u22D0",
  "Subset;": "\u22D0",
  "SubsetEqual;": "\u2286",
  "Succeeds;": "\u227B",
  "SucceedsEqual;": "\u2AB0",
  "SucceedsSlantEqual;": "\u227D",
  "SucceedsTilde;": "\u227F",
  "SuchThat;": "\u220B",
  "Sum;": "\u2211",
  "Sup;": "\u22D1",
  "Superset;": "\u2283",
  "SupersetEqual;": "\u2287",
  "Supset;": "\u22D1",
  THORN: "\xDE",
  "THORN;": "\xDE",
  "TRADE;": "\u2122",
  "TSHcy;": "\u040B",
  "TScy;": "\u0426",
  "Tab;": "	",
  "Tau;": "\u03A4",
  "Tcaron;": "\u0164",
  "Tcedil;": "\u0162",
  "Tcy;": "\u0422",
  "Tfr;": "\u{1D517}",
  "Therefore;": "\u2234",
  "Theta;": "\u0398",
  "ThickSpace;": "\u205F\u200A",
  "ThinSpace;": "\u2009",
  "Tilde;": "\u223C",
  "TildeEqual;": "\u2243",
  "TildeFullEqual;": "\u2245",
  "TildeTilde;": "\u2248",
  "Topf;": "\u{1D54B}",
  "TripleDot;": "\u20DB",
  "Tscr;": "\u{1D4AF}",
  "Tstrok;": "\u0166",
  Uacute: "\xDA",
  "Uacute;": "\xDA",
  "Uarr;": "\u219F",
  "Uarrocir;": "\u2949",
  "Ubrcy;": "\u040E",
  "Ubreve;": "\u016C",
  Ucirc: "\xDB",
  "Ucirc;": "\xDB",
  "Ucy;": "\u0423",
  "Udblac;": "\u0170",
  "Ufr;": "\u{1D518}",
  Ugrave: "\xD9",
  "Ugrave;": "\xD9",
  "Umacr;": "\u016A",
  "UnderBar;": "_",
  "UnderBrace;": "\u23DF",
  "UnderBracket;": "\u23B5",
  "UnderParenthesis;": "\u23DD",
  "Union;": "\u22C3",
  "UnionPlus;": "\u228E",
  "Uogon;": "\u0172",
  "Uopf;": "\u{1D54C}",
  "UpArrow;": "\u2191",
  "UpArrowBar;": "\u2912",
  "UpArrowDownArrow;": "\u21C5",
  "UpDownArrow;": "\u2195",
  "UpEquilibrium;": "\u296E",
  "UpTee;": "\u22A5",
  "UpTeeArrow;": "\u21A5",
  "Uparrow;": "\u21D1",
  "Updownarrow;": "\u21D5",
  "UpperLeftArrow;": "\u2196",
  "UpperRightArrow;": "\u2197",
  "Upsi;": "\u03D2",
  "Upsilon;": "\u03A5",
  "Uring;": "\u016E",
  "Uscr;": "\u{1D4B0}",
  "Utilde;": "\u0168",
  Uuml: "\xDC",
  "Uuml;": "\xDC",
  "VDash;": "\u22AB",
  "Vbar;": "\u2AEB",
  "Vcy;": "\u0412",
  "Vdash;": "\u22A9",
  "Vdashl;": "\u2AE6",
  "Vee;": "\u22C1",
  "Verbar;": "\u2016",
  "Vert;": "\u2016",
  "VerticalBar;": "\u2223",
  "VerticalLine;": "|",
  "VerticalSeparator;": "\u2758",
  "VerticalTilde;": "\u2240",
  "VeryThinSpace;": "\u200A",
  "Vfr;": "\u{1D519}",
  "Vopf;": "\u{1D54D}",
  "Vscr;": "\u{1D4B1}",
  "Vvdash;": "\u22AA",
  "Wcirc;": "\u0174",
  "Wedge;": "\u22C0",
  "Wfr;": "\u{1D51A}",
  "Wopf;": "\u{1D54E}",
  "Wscr;": "\u{1D4B2}",
  "Xfr;": "\u{1D51B}",
  "Xi;": "\u039E",
  "Xopf;": "\u{1D54F}",
  "Xscr;": "\u{1D4B3}",
  "YAcy;": "\u042F",
  "YIcy;": "\u0407",
  "YUcy;": "\u042E",
  Yacute: "\xDD",
  "Yacute;": "\xDD",
  "Ycirc;": "\u0176",
  "Ycy;": "\u042B",
  "Yfr;": "\u{1D51C}",
  "Yopf;": "\u{1D550}",
  "Yscr;": "\u{1D4B4}",
  "Yuml;": "\u0178",
  "ZHcy;": "\u0416",
  "Zacute;": "\u0179",
  "Zcaron;": "\u017D",
  "Zcy;": "\u0417",
  "Zdot;": "\u017B",
  "ZeroWidthSpace;": "\u200B",
  "Zeta;": "\u0396",
  "Zfr;": "\u2128",
  "Zopf;": "\u2124",
  "Zscr;": "\u{1D4B5}",
  aacute: "\xE1",
  "aacute;": "\xE1",
  "abreve;": "\u0103",
  "ac;": "\u223E",
  "acE;": "\u223E\u0333",
  "acd;": "\u223F",
  acirc: "\xE2",
  "acirc;": "\xE2",
  acute: "\xB4",
  "acute;": "\xB4",
  "acy;": "\u0430",
  aelig: "\xE6",
  "aelig;": "\xE6",
  "af;": "\u2061",
  "afr;": "\u{1D51E}",
  agrave: "\xE0",
  "agrave;": "\xE0",
  "alefsym;": "\u2135",
  "aleph;": "\u2135",
  "alpha;": "\u03B1",
  "amacr;": "\u0101",
  "amalg;": "\u2A3F",
  amp: "&",
  "amp;": "&",
  "and;": "\u2227",
  "andand;": "\u2A55",
  "andd;": "\u2A5C",
  "andslope;": "\u2A58",
  "andv;": "\u2A5A",
  "ang;": "\u2220",
  "ange;": "\u29A4",
  "angle;": "\u2220",
  "angmsd;": "\u2221",
  "angmsdaa;": "\u29A8",
  "angmsdab;": "\u29A9",
  "angmsdac;": "\u29AA",
  "angmsdad;": "\u29AB",
  "angmsdae;": "\u29AC",
  "angmsdaf;": "\u29AD",
  "angmsdag;": "\u29AE",
  "angmsdah;": "\u29AF",
  "angrt;": "\u221F",
  "angrtvb;": "\u22BE",
  "angrtvbd;": "\u299D",
  "angsph;": "\u2222",
  "angst;": "\xC5",
  "angzarr;": "\u237C",
  "aogon;": "\u0105",
  "aopf;": "\u{1D552}",
  "ap;": "\u2248",
  "apE;": "\u2A70",
  "apacir;": "\u2A6F",
  "ape;": "\u224A",
  "apid;": "\u224B",
  "apos;": "'",
  "approx;": "\u2248",
  "approxeq;": "\u224A",
  aring: "\xE5",
  "aring;": "\xE5",
  "ascr;": "\u{1D4B6}",
  "ast;": "*",
  "asymp;": "\u2248",
  "asympeq;": "\u224D",
  atilde: "\xE3",
  "atilde;": "\xE3",
  auml: "\xE4",
  "auml;": "\xE4",
  "awconint;": "\u2233",
  "awint;": "\u2A11",
  "bNot;": "\u2AED",
  "backcong;": "\u224C",
  "backepsilon;": "\u03F6",
  "backprime;": "\u2035",
  "backsim;": "\u223D",
  "backsimeq;": "\u22CD",
  "barvee;": "\u22BD",
  "barwed;": "\u2305",
  "barwedge;": "\u2305",
  "bbrk;": "\u23B5",
  "bbrktbrk;": "\u23B6",
  "bcong;": "\u224C",
  "bcy;": "\u0431",
  "bdquo;": "\u201E",
  "becaus;": "\u2235",
  "because;": "\u2235",
  "bemptyv;": "\u29B0",
  "bepsi;": "\u03F6",
  "bernou;": "\u212C",
  "beta;": "\u03B2",
  "beth;": "\u2136",
  "between;": "\u226C",
  "bfr;": "\u{1D51F}",
  "bigcap;": "\u22C2",
  "bigcirc;": "\u25EF",
  "bigcup;": "\u22C3",
  "bigodot;": "\u2A00",
  "bigoplus;": "\u2A01",
  "bigotimes;": "\u2A02",
  "bigsqcup;": "\u2A06",
  "bigstar;": "\u2605",
  "bigtriangledown;": "\u25BD",
  "bigtriangleup;": "\u25B3",
  "biguplus;": "\u2A04",
  "bigvee;": "\u22C1",
  "bigwedge;": "\u22C0",
  "bkarow;": "\u290D",
  "blacklozenge;": "\u29EB",
  "blacksquare;": "\u25AA",
  "blacktriangle;": "\u25B4",
  "blacktriangledown;": "\u25BE",
  "blacktriangleleft;": "\u25C2",
  "blacktriangleright;": "\u25B8",
  "blank;": "\u2423",
  "blk12;": "\u2592",
  "blk14;": "\u2591",
  "blk34;": "\u2593",
  "block;": "\u2588",
  "bne;": "=\u20E5",
  "bnequiv;": "\u2261\u20E5",
  "bnot;": "\u2310",
  "bopf;": "\u{1D553}",
  "bot;": "\u22A5",
  "bottom;": "\u22A5",
  "bowtie;": "\u22C8",
  "boxDL;": "\u2557",
  "boxDR;": "\u2554",
  "boxDl;": "\u2556",
  "boxDr;": "\u2553",
  "boxH;": "\u2550",
  "boxHD;": "\u2566",
  "boxHU;": "\u2569",
  "boxHd;": "\u2564",
  "boxHu;": "\u2567",
  "boxUL;": "\u255D",
  "boxUR;": "\u255A",
  "boxUl;": "\u255C",
  "boxUr;": "\u2559",
  "boxV;": "\u2551",
  "boxVH;": "\u256C",
  "boxVL;": "\u2563",
  "boxVR;": "\u2560",
  "boxVh;": "\u256B",
  "boxVl;": "\u2562",
  "boxVr;": "\u255F",
  "boxbox;": "\u29C9",
  "boxdL;": "\u2555",
  "boxdR;": "\u2552",
  "boxdl;": "\u2510",
  "boxdr;": "\u250C",
  "boxh;": "\u2500",
  "boxhD;": "\u2565",
  "boxhU;": "\u2568",
  "boxhd;": "\u252C",
  "boxhu;": "\u2534",
  "boxminus;": "\u229F",
  "boxplus;": "\u229E",
  "boxtimes;": "\u22A0",
  "boxuL;": "\u255B",
  "boxuR;": "\u2558",
  "boxul;": "\u2518",
  "boxur;": "\u2514",
  "boxv;": "\u2502",
  "boxvH;": "\u256A",
  "boxvL;": "\u2561",
  "boxvR;": "\u255E",
  "boxvh;": "\u253C",
  "boxvl;": "\u2524",
  "boxvr;": "\u251C",
  "bprime;": "\u2035",
  "breve;": "\u02D8",
  brvbar: "\xA6",
  "brvbar;": "\xA6",
  "bscr;": "\u{1D4B7}",
  "bsemi;": "\u204F",
  "bsim;": "\u223D",
  "bsime;": "\u22CD",
  "bsol;": "\\",
  "bsolb;": "\u29C5",
  "bsolhsub;": "\u27C8",
  "bull;": "\u2022",
  "bullet;": "\u2022",
  "bump;": "\u224E",
  "bumpE;": "\u2AAE",
  "bumpe;": "\u224F",
  "bumpeq;": "\u224F",
  "cacute;": "\u0107",
  "cap;": "\u2229",
  "capand;": "\u2A44",
  "capbrcup;": "\u2A49",
  "capcap;": "\u2A4B",
  "capcup;": "\u2A47",
  "capdot;": "\u2A40",
  "caps;": "\u2229\uFE00",
  "caret;": "\u2041",
  "caron;": "\u02C7",
  "ccaps;": "\u2A4D",
  "ccaron;": "\u010D",
  ccedil: "\xE7",
  "ccedil;": "\xE7",
  "ccirc;": "\u0109",
  "ccups;": "\u2A4C",
  "ccupssm;": "\u2A50",
  "cdot;": "\u010B",
  cedil: "\xB8",
  "cedil;": "\xB8",
  "cemptyv;": "\u29B2",
  cent: "\xA2",
  "cent;": "\xA2",
  "centerdot;": "\xB7",
  "cfr;": "\u{1D520}",
  "chcy;": "\u0447",
  "check;": "\u2713",
  "checkmark;": "\u2713",
  "chi;": "\u03C7",
  "cir;": "\u25CB",
  "cirE;": "\u29C3",
  "circ;": "\u02C6",
  "circeq;": "\u2257",
  "circlearrowleft;": "\u21BA",
  "circlearrowright;": "\u21BB",
  "circledR;": "\xAE",
  "circledS;": "\u24C8",
  "circledast;": "\u229B",
  "circledcirc;": "\u229A",
  "circleddash;": "\u229D",
  "cire;": "\u2257",
  "cirfnint;": "\u2A10",
  "cirmid;": "\u2AEF",
  "cirscir;": "\u29C2",
  "clubs;": "\u2663",
  "clubsuit;": "\u2663",
  "colon;": ":",
  "colone;": "\u2254",
  "coloneq;": "\u2254",
  "comma;": ",",
  "commat;": "@",
  "comp;": "\u2201",
  "compfn;": "\u2218",
  "complement;": "\u2201",
  "complexes;": "\u2102",
  "cong;": "\u2245",
  "congdot;": "\u2A6D",
  "conint;": "\u222E",
  "copf;": "\u{1D554}",
  "coprod;": "\u2210",
  copy: "\xA9",
  "copy;": "\xA9",
  "copysr;": "\u2117",
  "crarr;": "\u21B5",
  "cross;": "\u2717",
  "cscr;": "\u{1D4B8}",
  "csub;": "\u2ACF",
  "csube;": "\u2AD1",
  "csup;": "\u2AD0",
  "csupe;": "\u2AD2",
  "ctdot;": "\u22EF",
  "cudarrl;": "\u2938",
  "cudarrr;": "\u2935",
  "cuepr;": "\u22DE",
  "cuesc;": "\u22DF",
  "cularr;": "\u21B6",
  "cularrp;": "\u293D",
  "cup;": "\u222A",
  "cupbrcap;": "\u2A48",
  "cupcap;": "\u2A46",
  "cupcup;": "\u2A4A",
  "cupdot;": "\u228D",
  "cupor;": "\u2A45",
  "cups;": "\u222A\uFE00",
  "curarr;": "\u21B7",
  "curarrm;": "\u293C",
  "curlyeqprec;": "\u22DE",
  "curlyeqsucc;": "\u22DF",
  "curlyvee;": "\u22CE",
  "curlywedge;": "\u22CF",
  curren: "\xA4",
  "curren;": "\xA4",
  "curvearrowleft;": "\u21B6",
  "curvearrowright;": "\u21B7",
  "cuvee;": "\u22CE",
  "cuwed;": "\u22CF",
  "cwconint;": "\u2232",
  "cwint;": "\u2231",
  "cylcty;": "\u232D",
  "dArr;": "\u21D3",
  "dHar;": "\u2965",
  "dagger;": "\u2020",
  "daleth;": "\u2138",
  "darr;": "\u2193",
  "dash;": "\u2010",
  "dashv;": "\u22A3",
  "dbkarow;": "\u290F",
  "dblac;": "\u02DD",
  "dcaron;": "\u010F",
  "dcy;": "\u0434",
  "dd;": "\u2146",
  "ddagger;": "\u2021",
  "ddarr;": "\u21CA",
  "ddotseq;": "\u2A77",
  deg: "\xB0",
  "deg;": "\xB0",
  "delta;": "\u03B4",
  "demptyv;": "\u29B1",
  "dfisht;": "\u297F",
  "dfr;": "\u{1D521}",
  "dharl;": "\u21C3",
  "dharr;": "\u21C2",
  "diam;": "\u22C4",
  "diamond;": "\u22C4",
  "diamondsuit;": "\u2666",
  "diams;": "\u2666",
  "die;": "\xA8",
  "digamma;": "\u03DD",
  "disin;": "\u22F2",
  "div;": "\xF7",
  divide: "\xF7",
  "divide;": "\xF7",
  "divideontimes;": "\u22C7",
  "divonx;": "\u22C7",
  "djcy;": "\u0452",
  "dlcorn;": "\u231E",
  "dlcrop;": "\u230D",
  "dollar;": "$",
  "dopf;": "\u{1D555}",
  "dot;": "\u02D9",
  "doteq;": "\u2250",
  "doteqdot;": "\u2251",
  "dotminus;": "\u2238",
  "dotplus;": "\u2214",
  "dotsquare;": "\u22A1",
  "doublebarwedge;": "\u2306",
  "downarrow;": "\u2193",
  "downdownarrows;": "\u21CA",
  "downharpoonleft;": "\u21C3",
  "downharpoonright;": "\u21C2",
  "drbkarow;": "\u2910",
  "drcorn;": "\u231F",
  "drcrop;": "\u230C",
  "dscr;": "\u{1D4B9}",
  "dscy;": "\u0455",
  "dsol;": "\u29F6",
  "dstrok;": "\u0111",
  "dtdot;": "\u22F1",
  "dtri;": "\u25BF",
  "dtrif;": "\u25BE",
  "duarr;": "\u21F5",
  "duhar;": "\u296F",
  "dwangle;": "\u29A6",
  "dzcy;": "\u045F",
  "dzigrarr;": "\u27FF",
  "eDDot;": "\u2A77",
  "eDot;": "\u2251",
  eacute: "\xE9",
  "eacute;": "\xE9",
  "easter;": "\u2A6E",
  "ecaron;": "\u011B",
  "ecir;": "\u2256",
  ecirc: "\xEA",
  "ecirc;": "\xEA",
  "ecolon;": "\u2255",
  "ecy;": "\u044D",
  "edot;": "\u0117",
  "ee;": "\u2147",
  "efDot;": "\u2252",
  "efr;": "\u{1D522}",
  "eg;": "\u2A9A",
  egrave: "\xE8",
  "egrave;": "\xE8",
  "egs;": "\u2A96",
  "egsdot;": "\u2A98",
  "el;": "\u2A99",
  "elinters;": "\u23E7",
  "ell;": "\u2113",
  "els;": "\u2A95",
  "elsdot;": "\u2A97",
  "emacr;": "\u0113",
  "empty;": "\u2205",
  "emptyset;": "\u2205",
  "emptyv;": "\u2205",
  "emsp13;": "\u2004",
  "emsp14;": "\u2005",
  "emsp;": "\u2003",
  "eng;": "\u014B",
  "ensp;": "\u2002",
  "eogon;": "\u0119",
  "eopf;": "\u{1D556}",
  "epar;": "\u22D5",
  "eparsl;": "\u29E3",
  "eplus;": "\u2A71",
  "epsi;": "\u03B5",
  "epsilon;": "\u03B5",
  "epsiv;": "\u03F5",
  "eqcirc;": "\u2256",
  "eqcolon;": "\u2255",
  "eqsim;": "\u2242",
  "eqslantgtr;": "\u2A96",
  "eqslantless;": "\u2A95",
  "equals;": "=",
  "equest;": "\u225F",
  "equiv;": "\u2261",
  "equivDD;": "\u2A78",
  "eqvparsl;": "\u29E5",
  "erDot;": "\u2253",
  "erarr;": "\u2971",
  "escr;": "\u212F",
  "esdot;": "\u2250",
  "esim;": "\u2242",
  "eta;": "\u03B7",
  eth: "\xF0",
  "eth;": "\xF0",
  euml: "\xEB",
  "euml;": "\xEB",
  "euro;": "\u20AC",
  "excl;": "!",
  "exist;": "\u2203",
  "expectation;": "\u2130",
  "exponentiale;": "\u2147",
  "fallingdotseq;": "\u2252",
  "fcy;": "\u0444",
  "female;": "\u2640",
  "ffilig;": "\uFB03",
  "fflig;": "\uFB00",
  "ffllig;": "\uFB04",
  "ffr;": "\u{1D523}",
  "filig;": "\uFB01",
  "fjlig;": "fj",
  "flat;": "\u266D",
  "fllig;": "\uFB02",
  "fltns;": "\u25B1",
  "fnof;": "\u0192",
  "fopf;": "\u{1D557}",
  "forall;": "\u2200",
  "fork;": "\u22D4",
  "forkv;": "\u2AD9",
  "fpartint;": "\u2A0D",
  frac12: "\xBD",
  "frac12;": "\xBD",
  "frac13;": "\u2153",
  frac14: "\xBC",
  "frac14;": "\xBC",
  "frac15;": "\u2155",
  "frac16;": "\u2159",
  "frac18;": "\u215B",
  "frac23;": "\u2154",
  "frac25;": "\u2156",
  frac34: "\xBE",
  "frac34;": "\xBE",
  "frac35;": "\u2157",
  "frac38;": "\u215C",
  "frac45;": "\u2158",
  "frac56;": "\u215A",
  "frac58;": "\u215D",
  "frac78;": "\u215E",
  "frasl;": "\u2044",
  "frown;": "\u2322",
  "fscr;": "\u{1D4BB}",
  "gE;": "\u2267",
  "gEl;": "\u2A8C",
  "gacute;": "\u01F5",
  "gamma;": "\u03B3",
  "gammad;": "\u03DD",
  "gap;": "\u2A86",
  "gbreve;": "\u011F",
  "gcirc;": "\u011D",
  "gcy;": "\u0433",
  "gdot;": "\u0121",
  "ge;": "\u2265",
  "gel;": "\u22DB",
  "geq;": "\u2265",
  "geqq;": "\u2267",
  "geqslant;": "\u2A7E",
  "ges;": "\u2A7E",
  "gescc;": "\u2AA9",
  "gesdot;": "\u2A80",
  "gesdoto;": "\u2A82",
  "gesdotol;": "\u2A84",
  "gesl;": "\u22DB\uFE00",
  "gesles;": "\u2A94",
  "gfr;": "\u{1D524}",
  "gg;": "\u226B",
  "ggg;": "\u22D9",
  "gimel;": "\u2137",
  "gjcy;": "\u0453",
  "gl;": "\u2277",
  "glE;": "\u2A92",
  "gla;": "\u2AA5",
  "glj;": "\u2AA4",
  "gnE;": "\u2269",
  "gnap;": "\u2A8A",
  "gnapprox;": "\u2A8A",
  "gne;": "\u2A88",
  "gneq;": "\u2A88",
  "gneqq;": "\u2269",
  "gnsim;": "\u22E7",
  "gopf;": "\u{1D558}",
  "grave;": "`",
  "gscr;": "\u210A",
  "gsim;": "\u2273",
  "gsime;": "\u2A8E",
  "gsiml;": "\u2A90",
  gt: ">",
  "gt;": ">",
  "gtcc;": "\u2AA7",
  "gtcir;": "\u2A7A",
  "gtdot;": "\u22D7",
  "gtlPar;": "\u2995",
  "gtquest;": "\u2A7C",
  "gtrapprox;": "\u2A86",
  "gtrarr;": "\u2978",
  "gtrdot;": "\u22D7",
  "gtreqless;": "\u22DB",
  "gtreqqless;": "\u2A8C",
  "gtrless;": "\u2277",
  "gtrsim;": "\u2273",
  "gvertneqq;": "\u2269\uFE00",
  "gvnE;": "\u2269\uFE00",
  "hArr;": "\u21D4",
  "hairsp;": "\u200A",
  "half;": "\xBD",
  "hamilt;": "\u210B",
  "hardcy;": "\u044A",
  "harr;": "\u2194",
  "harrcir;": "\u2948",
  "harrw;": "\u21AD",
  "hbar;": "\u210F",
  "hcirc;": "\u0125",
  "hearts;": "\u2665",
  "heartsuit;": "\u2665",
  "hellip;": "\u2026",
  "hercon;": "\u22B9",
  "hfr;": "\u{1D525}",
  "hksearow;": "\u2925",
  "hkswarow;": "\u2926",
  "hoarr;": "\u21FF",
  "homtht;": "\u223B",
  "hookleftarrow;": "\u21A9",
  "hookrightarrow;": "\u21AA",
  "hopf;": "\u{1D559}",
  "horbar;": "\u2015",
  "hscr;": "\u{1D4BD}",
  "hslash;": "\u210F",
  "hstrok;": "\u0127",
  "hybull;": "\u2043",
  "hyphen;": "\u2010",
  iacute: "\xED",
  "iacute;": "\xED",
  "ic;": "\u2063",
  icirc: "\xEE",
  "icirc;": "\xEE",
  "icy;": "\u0438",
  "iecy;": "\u0435",
  iexcl: "\xA1",
  "iexcl;": "\xA1",
  "iff;": "\u21D4",
  "ifr;": "\u{1D526}",
  igrave: "\xEC",
  "igrave;": "\xEC",
  "ii;": "\u2148",
  "iiiint;": "\u2A0C",
  "iiint;": "\u222D",
  "iinfin;": "\u29DC",
  "iiota;": "\u2129",
  "ijlig;": "\u0133",
  "imacr;": "\u012B",
  "image;": "\u2111",
  "imagline;": "\u2110",
  "imagpart;": "\u2111",
  "imath;": "\u0131",
  "imof;": "\u22B7",
  "imped;": "\u01B5",
  "in;": "\u2208",
  "incare;": "\u2105",
  "infin;": "\u221E",
  "infintie;": "\u29DD",
  "inodot;": "\u0131",
  "int;": "\u222B",
  "intcal;": "\u22BA",
  "integers;": "\u2124",
  "intercal;": "\u22BA",
  "intlarhk;": "\u2A17",
  "intprod;": "\u2A3C",
  "iocy;": "\u0451",
  "iogon;": "\u012F",
  "iopf;": "\u{1D55A}",
  "iota;": "\u03B9",
  "iprod;": "\u2A3C",
  iquest: "\xBF",
  "iquest;": "\xBF",
  "iscr;": "\u{1D4BE}",
  "isin;": "\u2208",
  "isinE;": "\u22F9",
  "isindot;": "\u22F5",
  "isins;": "\u22F4",
  "isinsv;": "\u22F3",
  "isinv;": "\u2208",
  "it;": "\u2062",
  "itilde;": "\u0129",
  "iukcy;": "\u0456",
  iuml: "\xEF",
  "iuml;": "\xEF",
  "jcirc;": "\u0135",
  "jcy;": "\u0439",
  "jfr;": "\u{1D527}",
  "jmath;": "\u0237",
  "jopf;": "\u{1D55B}",
  "jscr;": "\u{1D4BF}",
  "jsercy;": "\u0458",
  "jukcy;": "\u0454",
  "kappa;": "\u03BA",
  "kappav;": "\u03F0",
  "kcedil;": "\u0137",
  "kcy;": "\u043A",
  "kfr;": "\u{1D528}",
  "kgreen;": "\u0138",
  "khcy;": "\u0445",
  "kjcy;": "\u045C",
  "kopf;": "\u{1D55C}",
  "kscr;": "\u{1D4C0}",
  "lAarr;": "\u21DA",
  "lArr;": "\u21D0",
  "lAtail;": "\u291B",
  "lBarr;": "\u290E",
  "lE;": "\u2266",
  "lEg;": "\u2A8B",
  "lHar;": "\u2962",
  "lacute;": "\u013A",
  "laemptyv;": "\u29B4",
  "lagran;": "\u2112",
  "lambda;": "\u03BB",
  "lang;": "\u27E8",
  "langd;": "\u2991",
  "langle;": "\u27E8",
  "lap;": "\u2A85",
  laquo: "\xAB",
  "laquo;": "\xAB",
  "larr;": "\u2190",
  "larrb;": "\u21E4",
  "larrbfs;": "\u291F",
  "larrfs;": "\u291D",
  "larrhk;": "\u21A9",
  "larrlp;": "\u21AB",
  "larrpl;": "\u2939",
  "larrsim;": "\u2973",
  "larrtl;": "\u21A2",
  "lat;": "\u2AAB",
  "latail;": "\u2919",
  "late;": "\u2AAD",
  "lates;": "\u2AAD\uFE00",
  "lbarr;": "\u290C",
  "lbbrk;": "\u2772",
  "lbrace;": "{",
  "lbrack;": "[",
  "lbrke;": "\u298B",
  "lbrksld;": "\u298F",
  "lbrkslu;": "\u298D",
  "lcaron;": "\u013E",
  "lcedil;": "\u013C",
  "lceil;": "\u2308",
  "lcub;": "{",
  "lcy;": "\u043B",
  "ldca;": "\u2936",
  "ldquo;": "\u201C",
  "ldquor;": "\u201E",
  "ldrdhar;": "\u2967",
  "ldrushar;": "\u294B",
  "ldsh;": "\u21B2",
  "le;": "\u2264",
  "leftarrow;": "\u2190",
  "leftarrowtail;": "\u21A2",
  "leftharpoondown;": "\u21BD",
  "leftharpoonup;": "\u21BC",
  "leftleftarrows;": "\u21C7",
  "leftrightarrow;": "\u2194",
  "leftrightarrows;": "\u21C6",
  "leftrightharpoons;": "\u21CB",
  "leftrightsquigarrow;": "\u21AD",
  "leftthreetimes;": "\u22CB",
  "leg;": "\u22DA",
  "leq;": "\u2264",
  "leqq;": "\u2266",
  "leqslant;": "\u2A7D",
  "les;": "\u2A7D",
  "lescc;": "\u2AA8",
  "lesdot;": "\u2A7F",
  "lesdoto;": "\u2A81",
  "lesdotor;": "\u2A83",
  "lesg;": "\u22DA\uFE00",
  "lesges;": "\u2A93",
  "lessapprox;": "\u2A85",
  "lessdot;": "\u22D6",
  "lesseqgtr;": "\u22DA",
  "lesseqqgtr;": "\u2A8B",
  "lessgtr;": "\u2276",
  "lesssim;": "\u2272",
  "lfisht;": "\u297C",
  "lfloor;": "\u230A",
  "lfr;": "\u{1D529}",
  "lg;": "\u2276",
  "lgE;": "\u2A91",
  "lhard;": "\u21BD",
  "lharu;": "\u21BC",
  "lharul;": "\u296A",
  "lhblk;": "\u2584",
  "ljcy;": "\u0459",
  "ll;": "\u226A",
  "llarr;": "\u21C7",
  "llcorner;": "\u231E",
  "llhard;": "\u296B",
  "lltri;": "\u25FA",
  "lmidot;": "\u0140",
  "lmoust;": "\u23B0",
  "lmoustache;": "\u23B0",
  "lnE;": "\u2268",
  "lnap;": "\u2A89",
  "lnapprox;": "\u2A89",
  "lne;": "\u2A87",
  "lneq;": "\u2A87",
  "lneqq;": "\u2268",
  "lnsim;": "\u22E6",
  "loang;": "\u27EC",
  "loarr;": "\u21FD",
  "lobrk;": "\u27E6",
  "longleftarrow;": "\u27F5",
  "longleftrightarrow;": "\u27F7",
  "longmapsto;": "\u27FC",
  "longrightarrow;": "\u27F6",
  "looparrowleft;": "\u21AB",
  "looparrowright;": "\u21AC",
  "lopar;": "\u2985",
  "lopf;": "\u{1D55D}",
  "loplus;": "\u2A2D",
  "lotimes;": "\u2A34",
  "lowast;": "\u2217",
  "lowbar;": "_",
  "loz;": "\u25CA",
  "lozenge;": "\u25CA",
  "lozf;": "\u29EB",
  "lpar;": "(",
  "lparlt;": "\u2993",
  "lrarr;": "\u21C6",
  "lrcorner;": "\u231F",
  "lrhar;": "\u21CB",
  "lrhard;": "\u296D",
  "lrm;": "\u200E",
  "lrtri;": "\u22BF",
  "lsaquo;": "\u2039",
  "lscr;": "\u{1D4C1}",
  "lsh;": "\u21B0",
  "lsim;": "\u2272",
  "lsime;": "\u2A8D",
  "lsimg;": "\u2A8F",
  "lsqb;": "[",
  "lsquo;": "\u2018",
  "lsquor;": "\u201A",
  "lstrok;": "\u0142",
  lt: "<",
  "lt;": "<",
  "ltcc;": "\u2AA6",
  "ltcir;": "\u2A79",
  "ltdot;": "\u22D6",
  "lthree;": "\u22CB",
  "ltimes;": "\u22C9",
  "ltlarr;": "\u2976",
  "ltquest;": "\u2A7B",
  "ltrPar;": "\u2996",
  "ltri;": "\u25C3",
  "ltrie;": "\u22B4",
  "ltrif;": "\u25C2",
  "lurdshar;": "\u294A",
  "luruhar;": "\u2966",
  "lvertneqq;": "\u2268\uFE00",
  "lvnE;": "\u2268\uFE00",
  "mDDot;": "\u223A",
  macr: "\xAF",
  "macr;": "\xAF",
  "male;": "\u2642",
  "malt;": "\u2720",
  "maltese;": "\u2720",
  "map;": "\u21A6",
  "mapsto;": "\u21A6",
  "mapstodown;": "\u21A7",
  "mapstoleft;": "\u21A4",
  "mapstoup;": "\u21A5",
  "marker;": "\u25AE",
  "mcomma;": "\u2A29",
  "mcy;": "\u043C",
  "mdash;": "\u2014",
  "measuredangle;": "\u2221",
  "mfr;": "\u{1D52A}",
  "mho;": "\u2127",
  micro: "\xB5",
  "micro;": "\xB5",
  "mid;": "\u2223",
  "midast;": "*",
  "midcir;": "\u2AF0",
  middot: "\xB7",
  "middot;": "\xB7",
  "minus;": "\u2212",
  "minusb;": "\u229F",
  "minusd;": "\u2238",
  "minusdu;": "\u2A2A",
  "mlcp;": "\u2ADB",
  "mldr;": "\u2026",
  "mnplus;": "\u2213",
  "models;": "\u22A7",
  "mopf;": "\u{1D55E}",
  "mp;": "\u2213",
  "mscr;": "\u{1D4C2}",
  "mstpos;": "\u223E",
  "mu;": "\u03BC",
  "multimap;": "\u22B8",
  "mumap;": "\u22B8",
  "nGg;": "\u22D9\u0338",
  "nGt;": "\u226B\u20D2",
  "nGtv;": "\u226B\u0338",
  "nLeftarrow;": "\u21CD",
  "nLeftrightarrow;": "\u21CE",
  "nLl;": "\u22D8\u0338",
  "nLt;": "\u226A\u20D2",
  "nLtv;": "\u226A\u0338",
  "nRightarrow;": "\u21CF",
  "nVDash;": "\u22AF",
  "nVdash;": "\u22AE",
  "nabla;": "\u2207",
  "nacute;": "\u0144",
  "nang;": "\u2220\u20D2",
  "nap;": "\u2249",
  "napE;": "\u2A70\u0338",
  "napid;": "\u224B\u0338",
  "napos;": "\u0149",
  "napprox;": "\u2249",
  "natur;": "\u266E",
  "natural;": "\u266E",
  "naturals;": "\u2115",
  nbsp: "\xA0",
  "nbsp;": "\xA0",
  "nbump;": "\u224E\u0338",
  "nbumpe;": "\u224F\u0338",
  "ncap;": "\u2A43",
  "ncaron;": "\u0148",
  "ncedil;": "\u0146",
  "ncong;": "\u2247",
  "ncongdot;": "\u2A6D\u0338",
  "ncup;": "\u2A42",
  "ncy;": "\u043D",
  "ndash;": "\u2013",
  "ne;": "\u2260",
  "neArr;": "\u21D7",
  "nearhk;": "\u2924",
  "nearr;": "\u2197",
  "nearrow;": "\u2197",
  "nedot;": "\u2250\u0338",
  "nequiv;": "\u2262",
  "nesear;": "\u2928",
  "nesim;": "\u2242\u0338",
  "nexist;": "\u2204",
  "nexists;": "\u2204",
  "nfr;": "\u{1D52B}",
  "ngE;": "\u2267\u0338",
  "nge;": "\u2271",
  "ngeq;": "\u2271",
  "ngeqq;": "\u2267\u0338",
  "ngeqslant;": "\u2A7E\u0338",
  "nges;": "\u2A7E\u0338",
  "ngsim;": "\u2275",
  "ngt;": "\u226F",
  "ngtr;": "\u226F",
  "nhArr;": "\u21CE",
  "nharr;": "\u21AE",
  "nhpar;": "\u2AF2",
  "ni;": "\u220B",
  "nis;": "\u22FC",
  "nisd;": "\u22FA",
  "niv;": "\u220B",
  "njcy;": "\u045A",
  "nlArr;": "\u21CD",
  "nlE;": "\u2266\u0338",
  "nlarr;": "\u219A",
  "nldr;": "\u2025",
  "nle;": "\u2270",
  "nleftarrow;": "\u219A",
  "nleftrightarrow;": "\u21AE",
  "nleq;": "\u2270",
  "nleqq;": "\u2266\u0338",
  "nleqslant;": "\u2A7D\u0338",
  "nles;": "\u2A7D\u0338",
  "nless;": "\u226E",
  "nlsim;": "\u2274",
  "nlt;": "\u226E",
  "nltri;": "\u22EA",
  "nltrie;": "\u22EC",
  "nmid;": "\u2224",
  "nopf;": "\u{1D55F}",
  not: "\xAC",
  "not;": "\xAC",
  "notin;": "\u2209",
  "notinE;": "\u22F9\u0338",
  "notindot;": "\u22F5\u0338",
  "notinva;": "\u2209",
  "notinvb;": "\u22F7",
  "notinvc;": "\u22F6",
  "notni;": "\u220C",
  "notniva;": "\u220C",
  "notnivb;": "\u22FE",
  "notnivc;": "\u22FD",
  "npar;": "\u2226",
  "nparallel;": "\u2226",
  "nparsl;": "\u2AFD\u20E5",
  "npart;": "\u2202\u0338",
  "npolint;": "\u2A14",
  "npr;": "\u2280",
  "nprcue;": "\u22E0",
  "npre;": "\u2AAF\u0338",
  "nprec;": "\u2280",
  "npreceq;": "\u2AAF\u0338",
  "nrArr;": "\u21CF",
  "nrarr;": "\u219B",
  "nrarrc;": "\u2933\u0338",
  "nrarrw;": "\u219D\u0338",
  "nrightarrow;": "\u219B",
  "nrtri;": "\u22EB",
  "nrtrie;": "\u22ED",
  "nsc;": "\u2281",
  "nsccue;": "\u22E1",
  "nsce;": "\u2AB0\u0338",
  "nscr;": "\u{1D4C3}",
  "nshortmid;": "\u2224",
  "nshortparallel;": "\u2226",
  "nsim;": "\u2241",
  "nsime;": "\u2244",
  "nsimeq;": "\u2244",
  "nsmid;": "\u2224",
  "nspar;": "\u2226",
  "nsqsube;": "\u22E2",
  "nsqsupe;": "\u22E3",
  "nsub;": "\u2284",
  "nsubE;": "\u2AC5\u0338",
  "nsube;": "\u2288",
  "nsubset;": "\u2282\u20D2",
  "nsubseteq;": "\u2288",
  "nsubseteqq;": "\u2AC5\u0338",
  "nsucc;": "\u2281",
  "nsucceq;": "\u2AB0\u0338",
  "nsup;": "\u2285",
  "nsupE;": "\u2AC6\u0338",
  "nsupe;": "\u2289",
  "nsupset;": "\u2283\u20D2",
  "nsupseteq;": "\u2289",
  "nsupseteqq;": "\u2AC6\u0338",
  "ntgl;": "\u2279",
  ntilde: "\xF1",
  "ntilde;": "\xF1",
  "ntlg;": "\u2278",
  "ntriangleleft;": "\u22EA",
  "ntrianglelefteq;": "\u22EC",
  "ntriangleright;": "\u22EB",
  "ntrianglerighteq;": "\u22ED",
  "nu;": "\u03BD",
  "num;": "#",
  "numero;": "\u2116",
  "numsp;": "\u2007",
  "nvDash;": "\u22AD",
  "nvHarr;": "\u2904",
  "nvap;": "\u224D\u20D2",
  "nvdash;": "\u22AC",
  "nvge;": "\u2265\u20D2",
  "nvgt;": ">\u20D2",
  "nvinfin;": "\u29DE",
  "nvlArr;": "\u2902",
  "nvle;": "\u2264\u20D2",
  "nvlt;": "<\u20D2",
  "nvltrie;": "\u22B4\u20D2",
  "nvrArr;": "\u2903",
  "nvrtrie;": "\u22B5\u20D2",
  "nvsim;": "\u223C\u20D2",
  "nwArr;": "\u21D6",
  "nwarhk;": "\u2923",
  "nwarr;": "\u2196",
  "nwarrow;": "\u2196",
  "nwnear;": "\u2927",
  "oS;": "\u24C8",
  oacute: "\xF3",
  "oacute;": "\xF3",
  "oast;": "\u229B",
  "ocir;": "\u229A",
  ocirc: "\xF4",
  "ocirc;": "\xF4",
  "ocy;": "\u043E",
  "odash;": "\u229D",
  "odblac;": "\u0151",
  "odiv;": "\u2A38",
  "odot;": "\u2299",
  "odsold;": "\u29BC",
  "oelig;": "\u0153",
  "ofcir;": "\u29BF",
  "ofr;": "\u{1D52C}",
  "ogon;": "\u02DB",
  ograve: "\xF2",
  "ograve;": "\xF2",
  "ogt;": "\u29C1",
  "ohbar;": "\u29B5",
  "ohm;": "\u03A9",
  "oint;": "\u222E",
  "olarr;": "\u21BA",
  "olcir;": "\u29BE",
  "olcross;": "\u29BB",
  "oline;": "\u203E",
  "olt;": "\u29C0",
  "omacr;": "\u014D",
  "omega;": "\u03C9",
  "omicron;": "\u03BF",
  "omid;": "\u29B6",
  "ominus;": "\u2296",
  "oopf;": "\u{1D560}",
  "opar;": "\u29B7",
  "operp;": "\u29B9",
  "oplus;": "\u2295",
  "or;": "\u2228",
  "orarr;": "\u21BB",
  "ord;": "\u2A5D",
  "order;": "\u2134",
  "orderof;": "\u2134",
  ordf: "\xAA",
  "ordf;": "\xAA",
  ordm: "\xBA",
  "ordm;": "\xBA",
  "origof;": "\u22B6",
  "oror;": "\u2A56",
  "orslope;": "\u2A57",
  "orv;": "\u2A5B",
  "oscr;": "\u2134",
  oslash: "\xF8",
  "oslash;": "\xF8",
  "osol;": "\u2298",
  otilde: "\xF5",
  "otilde;": "\xF5",
  "otimes;": "\u2297",
  "otimesas;": "\u2A36",
  ouml: "\xF6",
  "ouml;": "\xF6",
  "ovbar;": "\u233D",
  "par;": "\u2225",
  para: "\xB6",
  "para;": "\xB6",
  "parallel;": "\u2225",
  "parsim;": "\u2AF3",
  "parsl;": "\u2AFD",
  "part;": "\u2202",
  "pcy;": "\u043F",
  "percnt;": "%",
  "period;": ".",
  "permil;": "\u2030",
  "perp;": "\u22A5",
  "pertenk;": "\u2031",
  "pfr;": "\u{1D52D}",
  "phi;": "\u03C6",
  "phiv;": "\u03D5",
  "phmmat;": "\u2133",
  "phone;": "\u260E",
  "pi;": "\u03C0",
  "pitchfork;": "\u22D4",
  "piv;": "\u03D6",
  "planck;": "\u210F",
  "planckh;": "\u210E",
  "plankv;": "\u210F",
  "plus;": "+",
  "plusacir;": "\u2A23",
  "plusb;": "\u229E",
  "pluscir;": "\u2A22",
  "plusdo;": "\u2214",
  "plusdu;": "\u2A25",
  "pluse;": "\u2A72",
  plusmn: "\xB1",
  "plusmn;": "\xB1",
  "plussim;": "\u2A26",
  "plustwo;": "\u2A27",
  "pm;": "\xB1",
  "pointint;": "\u2A15",
  "popf;": "\u{1D561}",
  pound: "\xA3",
  "pound;": "\xA3",
  "pr;": "\u227A",
  "prE;": "\u2AB3",
  "prap;": "\u2AB7",
  "prcue;": "\u227C",
  "pre;": "\u2AAF",
  "prec;": "\u227A",
  "precapprox;": "\u2AB7",
  "preccurlyeq;": "\u227C",
  "preceq;": "\u2AAF",
  "precnapprox;": "\u2AB9",
  "precneqq;": "\u2AB5",
  "precnsim;": "\u22E8",
  "precsim;": "\u227E",
  "prime;": "\u2032",
  "primes;": "\u2119",
  "prnE;": "\u2AB5",
  "prnap;": "\u2AB9",
  "prnsim;": "\u22E8",
  "prod;": "\u220F",
  "profalar;": "\u232E",
  "profline;": "\u2312",
  "profsurf;": "\u2313",
  "prop;": "\u221D",
  "propto;": "\u221D",
  "prsim;": "\u227E",
  "prurel;": "\u22B0",
  "pscr;": "\u{1D4C5}",
  "psi;": "\u03C8",
  "puncsp;": "\u2008",
  "qfr;": "\u{1D52E}",
  "qint;": "\u2A0C",
  "qopf;": "\u{1D562}",
  "qprime;": "\u2057",
  "qscr;": "\u{1D4C6}",
  "quaternions;": "\u210D",
  "quatint;": "\u2A16",
  "quest;": "?",
  "questeq;": "\u225F",
  quot: '"',
  "quot;": '"',
  "rAarr;": "\u21DB",
  "rArr;": "\u21D2",
  "rAtail;": "\u291C",
  "rBarr;": "\u290F",
  "rHar;": "\u2964",
  "race;": "\u223D\u0331",
  "racute;": "\u0155",
  "radic;": "\u221A",
  "raemptyv;": "\u29B3",
  "rang;": "\u27E9",
  "rangd;": "\u2992",
  "range;": "\u29A5",
  "rangle;": "\u27E9",
  raquo: "\xBB",
  "raquo;": "\xBB",
  "rarr;": "\u2192",
  "rarrap;": "\u2975",
  "rarrb;": "\u21E5",
  "rarrbfs;": "\u2920",
  "rarrc;": "\u2933",
  "rarrfs;": "\u291E",
  "rarrhk;": "\u21AA",
  "rarrlp;": "\u21AC",
  "rarrpl;": "\u2945",
  "rarrsim;": "\u2974",
  "rarrtl;": "\u21A3",
  "rarrw;": "\u219D",
  "ratail;": "\u291A",
  "ratio;": "\u2236",
  "rationals;": "\u211A",
  "rbarr;": "\u290D",
  "rbbrk;": "\u2773",
  "rbrace;": "}",
  "rbrack;": "]",
  "rbrke;": "\u298C",
  "rbrksld;": "\u298E",
  "rbrkslu;": "\u2990",
  "rcaron;": "\u0159",
  "rcedil;": "\u0157",
  "rceil;": "\u2309",
  "rcub;": "}",
  "rcy;": "\u0440",
  "rdca;": "\u2937",
  "rdldhar;": "\u2969",
  "rdquo;": "\u201D",
  "rdquor;": "\u201D",
  "rdsh;": "\u21B3",
  "real;": "\u211C",
  "realine;": "\u211B",
  "realpart;": "\u211C",
  "reals;": "\u211D",
  "rect;": "\u25AD",
  reg: "\xAE",
  "reg;": "\xAE",
  "rfisht;": "\u297D",
  "rfloor;": "\u230B",
  "rfr;": "\u{1D52F}",
  "rhard;": "\u21C1",
  "rharu;": "\u21C0",
  "rharul;": "\u296C",
  "rho;": "\u03C1",
  "rhov;": "\u03F1",
  "rightarrow;": "\u2192",
  "rightarrowtail;": "\u21A3",
  "rightharpoondown;": "\u21C1",
  "rightharpoonup;": "\u21C0",
  "rightleftarrows;": "\u21C4",
  "rightleftharpoons;": "\u21CC",
  "rightrightarrows;": "\u21C9",
  "rightsquigarrow;": "\u219D",
  "rightthreetimes;": "\u22CC",
  "ring;": "\u02DA",
  "risingdotseq;": "\u2253",
  "rlarr;": "\u21C4",
  "rlhar;": "\u21CC",
  "rlm;": "\u200F",
  "rmoust;": "\u23B1",
  "rmoustache;": "\u23B1",
  "rnmid;": "\u2AEE",
  "roang;": "\u27ED",
  "roarr;": "\u21FE",
  "robrk;": "\u27E7",
  "ropar;": "\u2986",
  "ropf;": "\u{1D563}",
  "roplus;": "\u2A2E",
  "rotimes;": "\u2A35",
  "rpar;": ")",
  "rpargt;": "\u2994",
  "rppolint;": "\u2A12",
  "rrarr;": "\u21C9",
  "rsaquo;": "\u203A",
  "rscr;": "\u{1D4C7}",
  "rsh;": "\u21B1",
  "rsqb;": "]",
  "rsquo;": "\u2019",
  "rsquor;": "\u2019",
  "rthree;": "\u22CC",
  "rtimes;": "\u22CA",
  "rtri;": "\u25B9",
  "rtrie;": "\u22B5",
  "rtrif;": "\u25B8",
  "rtriltri;": "\u29CE",
  "ruluhar;": "\u2968",
  "rx;": "\u211E",
  "sacute;": "\u015B",
  "sbquo;": "\u201A",
  "sc;": "\u227B",
  "scE;": "\u2AB4",
  "scap;": "\u2AB8",
  "scaron;": "\u0161",
  "sccue;": "\u227D",
  "sce;": "\u2AB0",
  "scedil;": "\u015F",
  "scirc;": "\u015D",
  "scnE;": "\u2AB6",
  "scnap;": "\u2ABA",
  "scnsim;": "\u22E9",
  "scpolint;": "\u2A13",
  "scsim;": "\u227F",
  "scy;": "\u0441",
  "sdot;": "\u22C5",
  "sdotb;": "\u22A1",
  "sdote;": "\u2A66",
  "seArr;": "\u21D8",
  "searhk;": "\u2925",
  "searr;": "\u2198",
  "searrow;": "\u2198",
  sect: "\xA7",
  "sect;": "\xA7",
  "semi;": ";",
  "seswar;": "\u2929",
  "setminus;": "\u2216",
  "setmn;": "\u2216",
  "sext;": "\u2736",
  "sfr;": "\u{1D530}",
  "sfrown;": "\u2322",
  "sharp;": "\u266F",
  "shchcy;": "\u0449",
  "shcy;": "\u0448",
  "shortmid;": "\u2223",
  "shortparallel;": "\u2225",
  shy: "\xAD",
  "shy;": "\xAD",
  "sigma;": "\u03C3",
  "sigmaf;": "\u03C2",
  "sigmav;": "\u03C2",
  "sim;": "\u223C",
  "simdot;": "\u2A6A",
  "sime;": "\u2243",
  "simeq;": "\u2243",
  "simg;": "\u2A9E",
  "simgE;": "\u2AA0",
  "siml;": "\u2A9D",
  "simlE;": "\u2A9F",
  "simne;": "\u2246",
  "simplus;": "\u2A24",
  "simrarr;": "\u2972",
  "slarr;": "\u2190",
  "smallsetminus;": "\u2216",
  "smashp;": "\u2A33",
  "smeparsl;": "\u29E4",
  "smid;": "\u2223",
  "smile;": "\u2323",
  "smt;": "\u2AAA",
  "smte;": "\u2AAC",
  "smtes;": "\u2AAC\uFE00",
  "softcy;": "\u044C",
  "sol;": "/",
  "solb;": "\u29C4",
  "solbar;": "\u233F",
  "sopf;": "\u{1D564}",
  "spades;": "\u2660",
  "spadesuit;": "\u2660",
  "spar;": "\u2225",
  "sqcap;": "\u2293",
  "sqcaps;": "\u2293\uFE00",
  "sqcup;": "\u2294",
  "sqcups;": "\u2294\uFE00",
  "sqsub;": "\u228F",
  "sqsube;": "\u2291",
  "sqsubset;": "\u228F",
  "sqsubseteq;": "\u2291",
  "sqsup;": "\u2290",
  "sqsupe;": "\u2292",
  "sqsupset;": "\u2290",
  "sqsupseteq;": "\u2292",
  "squ;": "\u25A1",
  "square;": "\u25A1",
  "squarf;": "\u25AA",
  "squf;": "\u25AA",
  "srarr;": "\u2192",
  "sscr;": "\u{1D4C8}",
  "ssetmn;": "\u2216",
  "ssmile;": "\u2323",
  "sstarf;": "\u22C6",
  "star;": "\u2606",
  "starf;": "\u2605",
  "straightepsilon;": "\u03F5",
  "straightphi;": "\u03D5",
  "strns;": "\xAF",
  "sub;": "\u2282",
  "subE;": "\u2AC5",
  "subdot;": "\u2ABD",
  "sube;": "\u2286",
  "subedot;": "\u2AC3",
  "submult;": "\u2AC1",
  "subnE;": "\u2ACB",
  "subne;": "\u228A",
  "subplus;": "\u2ABF",
  "subrarr;": "\u2979",
  "subset;": "\u2282",
  "subseteq;": "\u2286",
  "subseteqq;": "\u2AC5",
  "subsetneq;": "\u228A",
  "subsetneqq;": "\u2ACB",
  "subsim;": "\u2AC7",
  "subsub;": "\u2AD5",
  "subsup;": "\u2AD3",
  "succ;": "\u227B",
  "succapprox;": "\u2AB8",
  "succcurlyeq;": "\u227D",
  "succeq;": "\u2AB0",
  "succnapprox;": "\u2ABA",
  "succneqq;": "\u2AB6",
  "succnsim;": "\u22E9",
  "succsim;": "\u227F",
  "sum;": "\u2211",
  "sung;": "\u266A",
  sup1: "\xB9",
  "sup1;": "\xB9",
  sup2: "\xB2",
  "sup2;": "\xB2",
  sup3: "\xB3",
  "sup3;": "\xB3",
  "sup;": "\u2283",
  "supE;": "\u2AC6",
  "supdot;": "\u2ABE",
  "supdsub;": "\u2AD8",
  "supe;": "\u2287",
  "supedot;": "\u2AC4",
  "suphsol;": "\u27C9",
  "suphsub;": "\u2AD7",
  "suplarr;": "\u297B",
  "supmult;": "\u2AC2",
  "supnE;": "\u2ACC",
  "supne;": "\u228B",
  "supplus;": "\u2AC0",
  "supset;": "\u2283",
  "supseteq;": "\u2287",
  "supseteqq;": "\u2AC6",
  "supsetneq;": "\u228B",
  "supsetneqq;": "\u2ACC",
  "supsim;": "\u2AC8",
  "supsub;": "\u2AD4",
  "supsup;": "\u2AD6",
  "swArr;": "\u21D9",
  "swarhk;": "\u2926",
  "swarr;": "\u2199",
  "swarrow;": "\u2199",
  "swnwar;": "\u292A",
  szlig: "\xDF",
  "szlig;": "\xDF",
  "target;": "\u2316",
  "tau;": "\u03C4",
  "tbrk;": "\u23B4",
  "tcaron;": "\u0165",
  "tcedil;": "\u0163",
  "tcy;": "\u0442",
  "tdot;": "\u20DB",
  "telrec;": "\u2315",
  "tfr;": "\u{1D531}",
  "there4;": "\u2234",
  "therefore;": "\u2234",
  "theta;": "\u03B8",
  "thetasym;": "\u03D1",
  "thetav;": "\u03D1",
  "thickapprox;": "\u2248",
  "thicksim;": "\u223C",
  "thinsp;": "\u2009",
  "thkap;": "\u2248",
  "thksim;": "\u223C",
  thorn: "\xFE",
  "thorn;": "\xFE",
  "tilde;": "\u02DC",
  times: "\xD7",
  "times;": "\xD7",
  "timesb;": "\u22A0",
  "timesbar;": "\u2A31",
  "timesd;": "\u2A30",
  "tint;": "\u222D",
  "toea;": "\u2928",
  "top;": "\u22A4",
  "topbot;": "\u2336",
  "topcir;": "\u2AF1",
  "topf;": "\u{1D565}",
  "topfork;": "\u2ADA",
  "tosa;": "\u2929",
  "tprime;": "\u2034",
  "trade;": "\u2122",
  "triangle;": "\u25B5",
  "triangledown;": "\u25BF",
  "triangleleft;": "\u25C3",
  "trianglelefteq;": "\u22B4",
  "triangleq;": "\u225C",
  "triangleright;": "\u25B9",
  "trianglerighteq;": "\u22B5",
  "tridot;": "\u25EC",
  "trie;": "\u225C",
  "triminus;": "\u2A3A",
  "triplus;": "\u2A39",
  "trisb;": "\u29CD",
  "tritime;": "\u2A3B",
  "trpezium;": "\u23E2",
  "tscr;": "\u{1D4C9}",
  "tscy;": "\u0446",
  "tshcy;": "\u045B",
  "tstrok;": "\u0167",
  "twixt;": "\u226C",
  "twoheadleftarrow;": "\u219E",
  "twoheadrightarrow;": "\u21A0",
  "uArr;": "\u21D1",
  "uHar;": "\u2963",
  uacute: "\xFA",
  "uacute;": "\xFA",
  "uarr;": "\u2191",
  "ubrcy;": "\u045E",
  "ubreve;": "\u016D",
  ucirc: "\xFB",
  "ucirc;": "\xFB",
  "ucy;": "\u0443",
  "udarr;": "\u21C5",
  "udblac;": "\u0171",
  "udhar;": "\u296E",
  "ufisht;": "\u297E",
  "ufr;": "\u{1D532}",
  ugrave: "\xF9",
  "ugrave;": "\xF9",
  "uharl;": "\u21BF",
  "uharr;": "\u21BE",
  "uhblk;": "\u2580",
  "ulcorn;": "\u231C",
  "ulcorner;": "\u231C",
  "ulcrop;": "\u230F",
  "ultri;": "\u25F8",
  "umacr;": "\u016B",
  uml: "\xA8",
  "uml;": "\xA8",
  "uogon;": "\u0173",
  "uopf;": "\u{1D566}",
  "uparrow;": "\u2191",
  "updownarrow;": "\u2195",
  "upharpoonleft;": "\u21BF",
  "upharpoonright;": "\u21BE",
  "uplus;": "\u228E",
  "upsi;": "\u03C5",
  "upsih;": "\u03D2",
  "upsilon;": "\u03C5",
  "upuparrows;": "\u21C8",
  "urcorn;": "\u231D",
  "urcorner;": "\u231D",
  "urcrop;": "\u230E",
  "uring;": "\u016F",
  "urtri;": "\u25F9",
  "uscr;": "\u{1D4CA}",
  "utdot;": "\u22F0",
  "utilde;": "\u0169",
  "utri;": "\u25B5",
  "utrif;": "\u25B4",
  "uuarr;": "\u21C8",
  uuml: "\xFC",
  "uuml;": "\xFC",
  "uwangle;": "\u29A7",
  "vArr;": "\u21D5",
  "vBar;": "\u2AE8",
  "vBarv;": "\u2AE9",
  "vDash;": "\u22A8",
  "vangrt;": "\u299C",
  "varepsilon;": "\u03F5",
  "varkappa;": "\u03F0",
  "varnothing;": "\u2205",
  "varphi;": "\u03D5",
  "varpi;": "\u03D6",
  "varpropto;": "\u221D",
  "varr;": "\u2195",
  "varrho;": "\u03F1",
  "varsigma;": "\u03C2",
  "varsubsetneq;": "\u228A\uFE00",
  "varsubsetneqq;": "\u2ACB\uFE00",
  "varsupsetneq;": "\u228B\uFE00",
  "varsupsetneqq;": "\u2ACC\uFE00",
  "vartheta;": "\u03D1",
  "vartriangleleft;": "\u22B2",
  "vartriangleright;": "\u22B3",
  "vcy;": "\u0432",
  "vdash;": "\u22A2",
  "vee;": "\u2228",
  "veebar;": "\u22BB",
  "veeeq;": "\u225A",
  "vellip;": "\u22EE",
  "verbar;": "|",
  "vert;": "|",
  "vfr;": "\u{1D533}",
  "vltri;": "\u22B2",
  "vnsub;": "\u2282\u20D2",
  "vnsup;": "\u2283\u20D2",
  "vopf;": "\u{1D567}",
  "vprop;": "\u221D",
  "vrtri;": "\u22B3",
  "vscr;": "\u{1D4CB}",
  "vsubnE;": "\u2ACB\uFE00",
  "vsubne;": "\u228A\uFE00",
  "vsupnE;": "\u2ACC\uFE00",
  "vsupne;": "\u228B\uFE00",
  "vzigzag;": "\u299A",
  "wcirc;": "\u0175",
  "wedbar;": "\u2A5F",
  "wedge;": "\u2227",
  "wedgeq;": "\u2259",
  "weierp;": "\u2118",
  "wfr;": "\u{1D534}",
  "wopf;": "\u{1D568}",
  "wp;": "\u2118",
  "wr;": "\u2240",
  "wreath;": "\u2240",
  "wscr;": "\u{1D4CC}",
  "xcap;": "\u22C2",
  "xcirc;": "\u25EF",
  "xcup;": "\u22C3",
  "xdtri;": "\u25BD",
  "xfr;": "\u{1D535}",
  "xhArr;": "\u27FA",
  "xharr;": "\u27F7",
  "xi;": "\u03BE",
  "xlArr;": "\u27F8",
  "xlarr;": "\u27F5",
  "xmap;": "\u27FC",
  "xnis;": "\u22FB",
  "xodot;": "\u2A00",
  "xopf;": "\u{1D569}",
  "xoplus;": "\u2A01",
  "xotime;": "\u2A02",
  "xrArr;": "\u27F9",
  "xrarr;": "\u27F6",
  "xscr;": "\u{1D4CD}",
  "xsqcup;": "\u2A06",
  "xuplus;": "\u2A04",
  "xutri;": "\u25B3",
  "xvee;": "\u22C1",
  "xwedge;": "\u22C0",
  yacute: "\xFD",
  "yacute;": "\xFD",
  "yacy;": "\u044F",
  "ycirc;": "\u0177",
  "ycy;": "\u044B",
  yen: "\xA5",
  "yen;": "\xA5",
  "yfr;": "\u{1D536}",
  "yicy;": "\u0457",
  "yopf;": "\u{1D56A}",
  "yscr;": "\u{1D4CE}",
  "yucy;": "\u044E",
  yuml: "\xFF",
  "yuml;": "\xFF",
  "zacute;": "\u017A",
  "zcaron;": "\u017E",
  "zcy;": "\u0437",
  "zdot;": "\u017C",
  "zeetrf;": "\u2128",
  "zeta;": "\u03B6",
  "zfr;": "\u{1D537}",
  "zhcy;": "\u0436",
  "zigrarr;": "\u21DD",
  "zopf;": "\u{1D56B}",
  "zscr;": "\u{1D4CF}",
  "zwj;": "\u200D",
  "zwnj;": "\u200C"
};

// packages/unhead/src/parser/decodeAttribute.ts
var REFERENCE = /&(?:#(?:x[a-f\d]+|\d+);?|[a-z\d]+;?)/gi;
var AMBIGUOUS_ATTRIBUTE_END = /[a-z\d=]/i;
var LEGACY_CODE_POINTS = [
  8364,
  129,
  8218,
  402,
  8222,
  8230,
  8224,
  8225,
  710,
  8240,
  352,
  8249,
  338,
  141,
  381,
  143,
  144,
  8216,
  8217,
  8220,
  8221,
  8226,
  8211,
  8212,
  732,
  8482,
  353,
  8250,
  339,
  157,
  382,
  376
];
function decodeAttribute(value) {
  if (!value.includes("&"))
    return value;
  return value.replace(REFERENCE, (reference, offset) => {
    if (reference[1] === "#") {
      const hex = reference[2].toLowerCase() === "x";
      let point = Number.parseInt(reference.slice(hex ? 3 : 2), hex ? 16 : 10);
      if (point === 0 || point > 1114111 || point >= 55296 && point <= 57343)
        return "\uFFFD";
      if (point >= 128 && point <= 159)
        point = LEGACY_CODE_POINTS[point - 128];
      return String.fromCodePoint(point);
    }
    const name = reference.slice(1);
    if (!Object.hasOwn(namedReferences_default, name) || !reference.endsWith(";") && AMBIGUOUS_ATTRIBUTE_END.test(value[offset + reference.length] ?? "")) {
      return reference;
    }
    return namedReferences_default[name];
  });
}

// packages/unhead/src/utils/dedupe.ts
var META_NOREWRITE_RE = /^(?:viewport|description|keywords|robots)$/;
var META_ARRAYABLE_RE = /^(?:(?:theme-color|google-site-verification|author|og:locale:alternate|(?:article|book):(?:author|tag))$|(?:og:(?:image|video|audio)|twitter:image)(?::|$))/;
function isMetaArrayDupeKey(v) {
  const i = v.indexOf(":");
  return i !== -1 && META_ARRAYABLE_RE.test(v.slice(i + 1));
}
function dedupeKey(tag, skipContent) {
  const { props, tag: t, key } = tag;
  if (UniqueTags.has(t))
    return t;
  if (t === "link") {
    if (props.rel === "canonical")
      return "canonical";
    if (props.rel === "alternate" && props.hreflang)
      return `alternate:${props.hreflang}`;
  }
  if (props.charset)
    return "charset";
  if (t === "meta") {
    const v = props.name !== void 0 ? props.name : props.property !== void 0 ? props.property : props["http-equiv"];
    if (v !== void 0)
      return key && (typeof v !== "string" || !v.includes(":")) && !META_NOREWRITE_RE.test(v) ? `meta:${v}:key:${key}` : `meta:${v}`;
  }
  if (key)
    return `${t}:key:${key}`;
  if (props.id)
    return `${t}:id:${props.id}`;
  if (t === "link" && props.rel && props.href)
    return `link:${props.rel}:${props.href}`;
  return !skipContent && TagsWithInnerContent.has(t) && (tag.textContent || tag.innerHTML) ? `${t}:content:${tag.textContent || tag.innerHTML}` : void 0;
}
function hashTag(tag) {
  const identity = tag._h || tag._d || tag.textContent || tag.innerHTML;
  if (identity)
    return String(identity);
  const keys = Object.keys(tag.props).sort();
  let hash = `${tag.tag}:`;
  let separator = "";
  for (const key of keys) {
    hash += `${separator}${key}:${String(tag.props[key])}`;
    separator = ",";
  }
  return hash;
}

// packages/unhead/src/parser/policy.ts
var CSP_DIRECTIVE = "content-security-policy";
function policyIdentity(tag) {
  const { props } = tag;
  const pragma = props["http-equiv"];
  if (tag.tag !== "meta" || typeof pragma !== "string" || pragma.toLowerCase() !== CSP_DIRECTIVE)
    return;
  if (props.charset !== void 0 || props.name !== void 0 || props.property !== void 0)
    return;
  return dedupeKey(pragma === CSP_DIRECTIVE ? tag : { ...tag, props: { ...props, "http-equiv": CSP_DIRECTIVE } });
}
var renderedPolicies;
function rememberRenderedPolicies(output, slots) {
  ;
  (renderedPolicies ||= /* @__PURE__ */ new WeakMap()).set(output, { headTags: output.headTags, slots });
}
function findRenderedPolicy(output, identity) {
  const rendered = renderedPolicies?.get(output);
  if (!rendered || rendered.headTags !== output.headTags)
    return;
  let match;
  for (const slot of rendered.slots) {
    if (slot.identity !== identity)
      continue;
    if (match)
      return;
    match = slot;
  }
  return match;
}

// packages/unhead/src/parser/scanTemplate.ts
var COMMENT_END = /--!?>/g;
var OUTLET = /^<!--\s*(?:app-html|ssr-outlet)\s*-->$/;
var ASCII_UPPER = /[A-Z]/g;
var NON_WHITESPACE = /[^\t\n\f\r ]/;
var HEAD_VOID = /* @__PURE__ */ new Set(["base", "basefont", "bgsound", "link", "meta"]);
var HEAD_TEXT = /* @__PURE__ */ new Set(["title", "style", "script", "noscript", "noframes"]);
var BODY_TEXT = /* @__PURE__ */ new Set(["textarea", "xmp", "iframe", "noembed"]);
var BODY_SCOPE_BARRIERS = /* @__PURE__ */ new Set(["applet", "marquee", "object"]);
var SCOPED = /* @__PURE__ */ new Set(["applet", "marquee", "object", "select", "table", "template"]);
var SELECT_CONTENT = /* @__PURE__ */ new Set(["button", "option", "optgroup", "hr", "script", "template", "selectedcontent"]);
var SELECT_FORMATTING = /* @__PURE__ */ new Set([
  "abbr",
  "b",
  "bdi",
  "bdo",
  "br",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "div",
  "em",
  "i",
  "img",
  "ins",
  "kbd",
  "legend",
  "mark",
  "picture",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "small",
  "source",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
  "wbr"
]);
var TABLE_SECTIONS = /* @__PURE__ */ new Set(["tbody", "tfoot", "thead"]);
var SVG_INTEGRATION = /* @__PURE__ */ new Set(["desc", "foreignobject", "title"]);
var SELECT_SVG_ELEMENTS = /* @__PURE__ */ new Set([
  "circle",
  "clippath",
  "defs",
  "desc",
  "ellipse",
  "g",
  "image",
  "line",
  "lineargradient",
  "mask",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "radialgradient",
  "rect",
  "stop",
  "svg",
  "symbol",
  "title",
  "use"
]);
var MATH_INTEGRATION = /* @__PURE__ */ new Set(["mi", "mn", "mo", "ms", "mtext"]);
var VOID_HTML = /* @__PURE__ */ new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
var DOCUMENT_SCOPES = /* @__PURE__ */ new Set(["body", "frameset", "head", "html", "plaintext"]);
var IMPLIED_END = /* @__PURE__ */ new Set(["dd", "dt", "li", "optgroup", "option", "p", "rb", "rp", "rt", "rtc"]);
var RUBY_TEXT = /* @__PURE__ */ new Set(["rb", "rp", "rt", "rtc"]);
var CLOSES_IMPLIED_CHILDREN = /* @__PURE__ */ new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "center",
  "dd",
  "details",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "header",
  "hgroup",
  "li",
  "listing",
  "main",
  "menu",
  "nav",
  "ol",
  "p",
  "pre",
  "search",
  "section",
  "summary",
  "ul"
]);
var HTML_IN_FOREIGN = /* @__PURE__ */ new Set([
  "b",
  "big",
  "blockquote",
  "body",
  "br",
  "center",
  "code",
  "dd",
  "div",
  "dl",
  "dt",
  "em",
  "embed",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "hr",
  "i",
  "img",
  "li",
  "listing",
  "menu",
  "meta",
  "nobr",
  "ol",
  "p",
  "pre",
  "ruby",
  "s",
  "small",
  "span",
  "strong",
  "strike",
  "sub",
  "sup",
  "table",
  "tt",
  "u",
  "ul",
  "var"
]);
function isWsCode(c) {
  return c === 32 || c === 9 || c === 10 || c === 12 || c === 13;
}
function isTagDelimCode(c) {
  return c === 62 || c === 32 || c === 47 || c === 10 || c === 9 || c === 13 || c === 12;
}
function isAsciiAlphaCode(c) {
  return c >= 97 && c <= 122 || c >= 65 && c <= 90;
}
function skipSpace(html, cursor) {
  const len = html.length;
  while (cursor < len && isWsCode(html.charCodeAt(cursor)))
    cursor++;
  return cursor;
}
function asciiLower(value) {
  return value.replace(ASCII_UPPER, (letter) => letter.toLowerCase());
}
function readTag(html, start, collectAttributes = false) {
  const len = html.length;
  let cursor = start + 1;
  if (cursor >= len)
    return;
  let closing = false;
  if (html.charCodeAt(cursor) === 47) {
    closing = true;
    cursor++;
  }
  const nameStart = cursor;
  const firstCode = html.charCodeAt(cursor);
  if (!isAsciiAlphaCode(firstCode))
    return;
  let nameHasUpper = firstCode >= 65 && firstCode <= 90;
  cursor++;
  while (cursor < len) {
    const c = html.charCodeAt(cursor);
    if (isTagDelimCode(c))
      break;
    if (c === 60 || c === 61 || c === 34 || c === 39 || c === 96)
      return;
    if (c >= 65 && c <= 90)
      nameHasUpper = true;
    cursor++;
  }
  if (cursor >= len || !isTagDelimCode(html.charCodeAt(cursor)))
    return;
  const rawName = html.slice(nameStart, cursor);
  const name = nameHasUpper ? asciiLower(rawName) : rawName;
  const attributes = !closing && (collectAttributes || name === "annotation-xml" || name === "font") ? {} : void 0;
  while (cursor < len) {
    cursor = skipSpace(html, cursor);
    const code = html.charCodeAt(cursor);
    if (code === 62)
      return { name, start, end: cursor + 1, closing, selfClosing: false, attributes };
    if (code === 47) {
      if (html.charCodeAt(cursor + 1) === 62)
        return { name, start, end: cursor + 2, closing, selfClosing: true, attributes };
      cursor++;
      continue;
    }
    const attrNameStart = cursor;
    let attrHasUpper = false;
    if (code === 61)
      cursor++;
    while (cursor < len) {
      const c = html.charCodeAt(cursor);
      if (isWsCode(c) || c === 47 || c === 61 || c === 62)
        break;
      if (c >= 65 && c <= 90)
        attrHasUpper = true;
      cursor++;
    }
    if (cursor === attrNameStart)
      return;
    const attrNameEnd = cursor;
    cursor = skipSpace(html, cursor);
    let value = "";
    if (html.charCodeAt(cursor) === 61) {
      cursor = skipSpace(html, cursor + 1);
      const quote = html.charCodeAt(cursor);
      if (quote === 34 || quote === 39) {
        const end = html.indexOf(quote === 34 ? '"' : "'", cursor + 1);
        if (end < 0)
          return;
        if (attributes)
          value = html.slice(cursor + 1, end);
        cursor = end + 1;
      } else {
        const valStart = cursor;
        while (cursor < len) {
          const c = html.charCodeAt(cursor);
          if (isWsCode(c) || c === 62)
            break;
          cursor++;
        }
        if (attributes)
          value = html.slice(valStart, cursor);
      }
    }
    if (attributes) {
      let key = html.slice(attrNameStart, attrNameEnd);
      if (attrHasUpper)
        key = asciiLower(key);
      if (key.includes("\0"))
        key = key.replaceAll("\0", "\uFFFD");
      if (key !== "__proto__" && !hasOwn(attributes, key)) {
        if (value.includes("\r"))
          value = value.replace(/\r\n?/g, "\n");
        if (value.includes("\0"))
          value = value.replaceAll("\0", "\uFFFD");
        attributes[key] = value;
      }
    }
  }
}
function endComment(html, start) {
  if (html[start] === ">")
    return start + 1;
  if (html.startsWith("->", start))
    return start + 2;
  COMMENT_END.lastIndex = start;
  return COMMENT_END.test(html) ? COMMENT_END.lastIndex : -1;
}
function isHtmlIntegration(parent, child) {
  if (parent.context === "svg")
    return SVG_INTEGRATION.has(parent.name);
  if (parent.context === "math-html" || parent.context === "math" && parent.name === "annotation-xml" && child === "svg")
    return true;
  return parent.context === "math" && MATH_INTEGRATION.has(parent.name) && child !== "mglyph" && child !== "malignmark";
}
function matchesScriptName(html, start) {
  return isTagDelimCode(html.charCodeAt(start + 6)) && (html.charCodeAt(start) | 32) === 115 && (html.charCodeAt(start + 1) | 32) === 99 && (html.charCodeAt(start + 2) | 32) === 114 && (html.charCodeAt(start + 3) | 32) === 105 && (html.charCodeAt(start + 4) | 32) === 112 && (html.charCodeAt(start + 5) | 32) === 116;
}
function closeScript(html, start) {
  let scriptData = 0;
  let cursor = start;
  let dash = -2;
  while (cursor < html.length) {
    if (scriptData === 0) {
      const lt = html.indexOf("<", cursor);
      if (lt < 0)
        return;
      const c1 = html.charCodeAt(lt + 1);
      if (c1 === 47 && matchesScriptName(html, lt + 2))
        return readTag(html, lt);
      if (c1 === 33 && html.charCodeAt(lt + 2) === 45 && html.charCodeAt(lt + 3) === 45)
        scriptData = 1;
      cursor = lt + 1;
    } else {
      const lt = html.indexOf("<", cursor);
      if (dash !== -1 && dash < cursor)
        dash = html.indexOf("-->", cursor);
      if (dash >= 0 && (lt < 0 || dash < lt)) {
        scriptData = 0;
        cursor = dash + 3;
      } else if (lt >= 0) {
        const c1 = html.charCodeAt(lt + 1);
        if (c1 === 47 && matchesScriptName(html, lt + 2)) {
          if (scriptData !== 2)
            return readTag(html, lt);
          scriptData = 1;
          cursor = lt + 8;
        } else if (scriptData === 1 && matchesScriptName(html, lt + 1)) {
          scriptData = 2;
          cursor = lt + 7;
        } else {
          cursor = lt + 1;
        }
      } else {
        return;
      }
    }
  }
}
function closeTextElement(html, name, start) {
  if (name === "script")
    return closeScript(html, start);
  const nlen = name.length;
  let pos = start;
  while (true) {
    const idx = html.indexOf("</", pos);
    if (idx < 0)
      return;
    if (isTagDelimCode(html.charCodeAt(idx + 2 + nlen))) {
      let match = true;
      for (let i = 0; i < nlen; i++) {
        if ((html.charCodeAt(idx + 2 + i) | 32) !== name.charCodeAt(i)) {
          match = false;
          break;
        }
      }
      if (match)
        return readTag(html, idx);
    }
    pos = idx + 2;
  }
}
function selectToken(name, closing) {
  if (SELECT_FORMATTING.has(name))
    return "skip";
  return (name === "select" ? closing : SELECT_CONTENT.has(name)) ? "scan" : "stop";
}
function closeSelectSvg(html, cursor) {
  const stack = ["svg"];
  while (stack.length) {
    const start = html.indexOf("<", cursor);
    if (start < 0)
      return;
    const current = stack[stack.length - 1];
    if (html.startsWith("<!--", start)) {
      const end = endComment(html, start + 4);
      if (end < 0)
        return;
      cursor = end;
      continue;
    }
    const tag = readTag(html, start);
    if (!tag)
      return;
    if (tag.closing) {
      if (tag.name !== current)
        return;
      stack.pop();
    } else {
      if (SVG_INTEGRATION.has(current) || !SELECT_SVG_ELEMENTS.has(tag.name))
        return;
      if (!tag.selfClosing)
        stack.push(tag.name);
    }
    cursor = tag.end;
  }
  return cursor;
}
function closeForeignElement(stack, name) {
  const parent = stack.at(-1);
  const scope = parent?.context === "html" ? parent.scope : -1;
  if (parent?.context === "html" && SCOPED.has(name)) {
    if (scope < 0 || stack[scope].name !== name)
      return false;
    stack.length = scope;
    return true;
  }
  let depth = stack.length;
  const scopeName = stack[scope]?.name;
  const tableSection = scopeName === "table" && TABLE_SECTIONS.has(name);
  const tableRow = scopeName === "table" && name === "tr";
  const tableCell = scopeName === "table" && (name === "td" || name === "th");
  const optionGroup = scopeName === "select" && name === "optgroup";
  const ruby = name === "ruby";
  const impliedChildren = tableCell || CLOSES_IMPLIED_CHILDREN.has(name);
  if (tableSection || tableRow || optionGroup || ruby || impliedChildren) {
    while (depth > 0) {
      const current = stack[depth - 1];
      if (current.name === name || current.context !== "html")
        break;
      const child = current.name;
      if (!(impliedChildren && IMPLIED_END.has(child)) && !((tableRow || tableSection) && (child === "td" || child === "th")) && !(tableSection && child === "tr") && !(optionGroup && child === "option") && !(ruby && RUBY_TEXT.has(child))) {
        break;
      }
      depth--;
    }
  }
  if (stack[depth - 1]?.name !== name)
    return false;
  stack.length = depth - 1;
  return true;
}
function scanTemplate(html, stopAtBody, collectHead = false, resumeBodyEnd) {
  const result = { headElements: [] };
  const foreign = [];
  const scopes = [];
  let phase = resumeBodyEnd !== void 0 ? "body" : "root";
  let explicitHead = false;
  let templateDepth = 0;
  let cursor = resumeBodyEnd ?? (html.charCodeAt(0) === 65279 ? 1 : 0);
  while (true) {
    const start = html.indexOf("<", cursor);
    if (start < 0) {
      if (!scopes.length && !foreign.length)
        result.canAppendAtEnd = true;
      break;
    }
    let textHasNonWs = false;
    const textStart = cursor;
    if (phase !== "body") {
      let hasAmp = false;
      for (let i = cursor; i < start; i++) {
        const c = html.charCodeAt(i);
        if (!isWsCode(c)) {
          textHasNonWs = true;
          if (c === 38)
            hasAmp = true;
        }
      }
      if (!scopes.length && textHasNonWs && (!hasAmp || NON_WHITESPACE.test(decodeAttribute(html.slice(cursor, start))))) {
        phase = "body";
      }
    }
    if (html.startsWith("<!--", start)) {
      const end = endComment(html, start + 4);
      if (end < 0)
        break;
      if (phase === "body" && !templateDepth && !foreign.length && !result.outlet && scopes.at(-1) !== "select" && OUTLET.test(html.slice(start, end))) {
        result.outlet = Object.freeze({ start, end });
      }
      cursor = end;
      continue;
    }
    const parent = foreign.at(-1);
    if (parent && parent.context !== "html" && html.startsWith("<![CDATA[", start)) {
      const end = html.indexOf("]]>", start + 9);
      if (end < 0)
        break;
      cursor = end + 3;
      continue;
    }
    const nextCode = html.charCodeAt(start + 1);
    if (nextCode === 33 || nextCode === 63 || nextCode === 47 && !isAsciiAlphaCode(html.charCodeAt(start + 2))) {
      const end = html.indexOf(">", start + 2);
      if (end < 0)
        break;
      cursor = end + 1;
      continue;
    }
    const tag = readTag(html, start, collectHead && phase !== "body");
    if (!tag) {
      if (start + 1 >= html.length || nextCode === 47 || isAsciiAlphaCode(nextCode))
        break;
      if (!scopes.length && !foreign.length)
        phase = "body";
      cursor = start + 1;
      continue;
    }
    cursor = tag.end;
    const { name, closing, selfClosing } = tag;
    const foreignScope = parent?.context === "html" ? parent.scope : -1;
    const scopeName = parent ? foreign[foreignScope]?.name : scopes.at(-1);
    if (scopeName === "select") {
      if (name === "svg" && !closing) {
        const end = selfClosing ? cursor : closeSelectSvg(html, cursor);
        if (end === void 0)
          break;
        cursor = end;
        continue;
      }
      const action = selectToken(name, closing);
      if (action === "stop")
        break;
      if (action === "skip")
        continue;
    }
    if (parent) {
      if (closing) {
        if (!closeForeignElement(foreign, name))
          break;
      } else if (parent.context === "html" || isHtmlIntegration(parent, name)) {
        if (DOCUMENT_SCOPES.has(name))
          break;
        if (HEAD_TEXT.has(name) || BODY_TEXT.has(name)) {
          const close = closeTextElement(html, name, cursor);
          if (!close)
            break;
          cursor = close.end;
        } else if (name === "svg" || name === "math") {
          if (!selfClosing)
            foreign.push({ name, context: name });
        } else if (!VOID_HTML.has(name)) {
          foreign.push({ name, context: "html", scope: SCOPED.has(name) ? foreign.length : foreignScope });
        }
      } else {
        const fontAttributes = name === "font" ? tag.attributes : void 0;
        if (HTML_IN_FOREIGN.has(name) || fontAttributes && (hasOwn(fontAttributes, "color") || hasOwn(fontAttributes, "face") || hasOwn(fontAttributes, "size"))) {
          break;
        }
        if (!selfClosing) {
          const encoding = tag.attributes?.encoding;
          const isAnnotation = parent.context === "math" && name === "annotation-xml" && encoding !== void 0 && /^(?:text\/html|application\/xhtml\+xml)$/i.test(decodeAttribute(encoding));
          foreign.push({ name, context: isAnnotation ? "math-html" : parent.context });
        }
      }
      continue;
    }
    if (!closing && name === "html" && phase === "root") {
      result.root = tag;
      phase = "before-head";
      continue;
    }
    if (!closing && name === "head" && (phase === "root" || phase === "before-head")) {
      explicitHead = true;
      phase = "head";
      continue;
    }
    if (!scopes.length && !closing && phase !== "body" && (name === "head" || name === "html"))
      continue;
    if (closing && name === "head" && phase === "head" && !scopes.length) {
      if (explicitHead)
        result.headClose = start;
      phase = "after-head";
      continue;
    }
    if (!closing && name === "body" && phase !== "body" && !scopes.length) {
      result.body = tag;
      phase = "body";
      if (stopAtBody)
        break;
      continue;
    }
    if (!scopes.length && phase !== "body" && !closing) {
      if (HEAD_VOID.has(name)) {
        phase = phase === "after-head" ? phase : "head";
        if (phase === "head" && explicitHead && collectHead)
          result.headElements.push({ tag, start: textHasNonWs ? start : textStart });
        continue;
      }
      if (HEAD_TEXT.has(name)) {
        const close = closeTextElement(html, name, cursor);
        if (!close)
          break;
        cursor = close.end;
        phase = phase === "after-head" ? phase : "head";
        if (phase === "head" && explicitHead && collectHead)
          result.headElements.push({ tag, close, start: textHasNonWs ? start : textStart });
        continue;
      }
    }
    if (!scopes.length && phase !== "body" && name !== "template") {
      if (closing && name !== "body" && name !== "html" && name !== "br")
        continue;
      phase = "body";
    }
    if (closing && name === "body" && !scopes.length && (result.body || resumeBodyEnd !== void 0)) {
      result.bodyClose = start;
      break;
    }
    if (!closing && (name === "frameset" || name === "plaintext"))
      break;
    if (SCOPED.has(name)) {
      if (!closing) {
        if (name === "template") {
          templateDepth++;
          if (phase === "root" || phase === "before-head")
            phase = "head";
        }
        scopes.push(name);
      } else {
        let scope = scopes.length - 1;
        if (name === "template") {
          while (scope >= 0 && BODY_SCOPE_BARRIERS.has(scopes[scope]))
            scope--;
        }
        if (scopes[scope] === name) {
          scopes.length = scope;
          if (name === "template")
            templateDepth--;
        } else if (!BODY_SCOPE_BARRIERS.has(name)) {
          break;
        }
      }
      continue;
    }
    if (!closing && (name === "svg" || name === "math")) {
      if (!selfClosing)
        foreign.push({ name, context: name });
      continue;
    }
    if (!closing && (HEAD_TEXT.has(name) || BODY_TEXT.has(name))) {
      const close = closeTextElement(html, name, cursor);
      if (!close)
        break;
      cursor = close.end;
    }
  }
  if (result.bodyClose === void 0)
    delete result.outlet;
  return result;
}

// packages/unhead/src/parser/index.ts
var preparedTemplates;
function prepareTemplate(html) {
  const template2 = parseHtmlForIndexes(html);
  Object.freeze(template2.input);
  Object.freeze(template2.indexes);
  const prepared = Object.freeze(template2);
  (preparedTemplates ||= /* @__PURE__ */ new WeakSet()).add(prepared);
  return prepared;
}
function readTemplate(html, deferBodyClose, collectHead, prepared) {
  const scan = scanTemplate(html, deferBodyClose || !!prepared, collectHead);
  const { root, body, headClose, headElements, outlet } = scan;
  const bodyClose = prepared && body?.end === prepared.bodyTagEnd ? prepared.bodyCloseTagStart : scan.bodyClose;
  return {
    root,
    body,
    headElements,
    bodyOutlet: outlet,
    canAppendAtEnd: scan.canAppendAtEnd,
    partial: deferBodyClose && !prepared && body !== void 0,
    indexes: {
      htmlTagStart: root?.start ?? -1,
      htmlTagEnd: root?.end ?? -1,
      headTagEnd: headClose ?? -1,
      bodyTagStart: body?.start ?? -1,
      bodyTagEnd: body?.end ?? -1,
      bodyCloseTagStart: bodyClose ?? -1
    }
  };
}
function parseHtmlForIndexes(html, mode = "stream") {
  const { indexes, bodyOutlet, canAppendAtEnd } = readTemplate(html, mode === "body-open", false);
  return {
    html,
    input: {},
    indexes,
    bodyOutlet: mode === "stream" ? bodyOutlet : void 0,
    canAppendAtEnd: mode === "stream" ? canAppendAtEnd : void 0
  };
}
function parseHtmlForUnheadExtraction(template2, deferBodyClose = false) {
  const html = typeof template2 === "string" ? template2 : template2.html;
  const prepared = typeof template2 !== "string" && preparedTemplates?.has(template2) ? template2.indexes : void 0;
  const { root, headElements, body, indexes, partial } = readTemplate(html, deferBodyClose, true, prepared);
  const input = {};
  const parts = [];
  let lastPolicyStart = -1;
  let policyCount = 0;
  let policySlot;
  let policyResourceStart;
  let baseSlot;
  let cursor = 0;
  let removed = 0;
  for (const { tag } of headElements) {
    if (isMetaPragma(tag, CSP_DIRECTIVE)) {
      lastPolicyStart = tag.start;
      policyCount++;
    }
  }
  function replace(start, end, replacement = "") {
    parts.push(html.slice(cursor, start), replacement);
    cursor = end;
    removed += end - start - replacement.length;
  }
  if (root) {
    const attrs = readAttributes(root.attributes, false);
    if (Object.keys(attrs).length) {
      input.htmlAttrs = attrs;
      replace(indexes.htmlTagStart, indexes.htmlTagEnd, "<html>");
      indexes.htmlTagEnd -= removed;
    }
  }
  if (indexes.headTagEnd >= 0) {
    for (const { tag: startTag, close: endTag, start } of headElements) {
      const tagName = startTag.name;
      if (startTag.start < lastPolicyStart && (tagName === "base" || tagName === "link" || tagName === "script" || tagName === "style")) {
        policyResourceStart ??= startTag.start - removed;
        if (tagName !== "base")
          continue;
      }
      switch (tagName) {
        case "title":
        case "script":
        case "style": {
          if (!endTag)
            continue;
          const content = html.slice(startTag.end, endTag.start);
          if (tagName === "script" && !canExtractScript(content))
            continue;
          if (tagName === "title")
            input.title ||= content.trim() || void 0;
          else if (tagName === "script")
            (input.script ||= []).push({ ...readAttributes(startTag.attributes), innerHTML: content });
          else
            (input.style ||= []).push({ ...readAttributes(startTag.attributes), textContent: content });
          replace(start, endTag.end);
          break;
        }
        case "meta": {
          if (isMetaPragma(startTag, CSP_DIRECTIVE)) {
            if (policyCount === 1) {
              const identity = policyIdentity(normalizeProps({ tag: "meta", props: {} }, readAttributes(startTag.attributes)));
              if (identity)
                policySlot = Object.freeze({ identity, start: startTag.start - removed, end: startTag.end - removed });
            }
            continue;
          }
          if (lastPolicyStart >= 0 && (startTag.attributes?.charset !== void 0 || isMetaPragma(startTag, "content-type"))) {
            continue;
          }
          const attrs = readAttributes(startTag.attributes);
          (input.meta ||= []).push(attrs);
          replace(start, startTag.end);
          break;
        }
        case "link":
          (input.link ||= []).push(readAttributes(startTag.attributes));
          replace(start, startTag.end);
          break;
        case "base":
          if (!input.base) {
            input.base = readAttributes(startTag.attributes);
            if (startTag.start < lastPolicyStart)
              baseSlot = Object.freeze({ start: startTag.start - removed, end: startTag.end - removed });
            else
              replace(start, startTag.end);
          }
          break;
      }
    }
    indexes.headTagEnd -= removed;
  }
  if (body) {
    indexes.bodyTagStart -= removed;
    const attrs = readAttributes(body.attributes, false);
    if (Object.keys(attrs).length) {
      input.bodyAttrs = attrs;
      replace(body.start, body.end, "<body>");
    }
    indexes.bodyTagEnd -= removed;
  }
  if (indexes.bodyCloseTagStart >= 0)
    indexes.bodyCloseTagStart -= removed;
  return {
    html: parts.length ? parts.join("") + html.slice(cursor) : html,
    input,
    policySlot,
    policyResourceStart,
    baseSlot,
    indexes: partial ? withDeferredBodyClose(html, indexes, removed, body.end) : indexes
  };
}
function withDeferredBodyClose(html, indexes, removed, rawBodyEnd) {
  let resolved;
  return {
    ...indexes,
    get bodyCloseTagStart() {
      if (resolved === void 0) {
        const offset = scanTemplate(html, false, false, rawBodyEnd).bodyClose ?? -1;
        resolved = offset >= 0 ? offset - removed : -1;
      }
      return resolved;
    }
  };
}
var SCRIPT_START_RE = /<script[\t\n\f\r />]/i;
var SCRIPT_END_RE = /<\/script/gi;
function canExtractScript(content) {
  if (!content.includes("<!--") || !SCRIPT_START_RE.test(content))
    return true;
  const escaped = content.replace(SCRIPT_END_RE, "<\\/script");
  if (escaped === content)
    return true;
  return closeTextElement(`${escaped}</script>`, "script", 0)?.start === escaped.length;
}
function readAttributes(raw, escapeAmpersands = true) {
  const attrs = {};
  for (const key in raw) {
    const value = decodeAttribute(raw[key]);
    attrs[key] = escapeAmpersands ? value.replaceAll("&", "&amp;") : value;
  }
  return attrs;
}
function isMetaPragma(tag, value) {
  const pragma = tag.attributes?.["http-equiv"];
  return tag.name === "meta" && typeof pragma === "string" && decodeAttribute(pragma).toLowerCase() === value;
}
function applyHeadToHtml(template2, headHtml) {
  const { html, indexes } = template2;
  const parts = [];
  let lastIndex = 0;
  if (indexes.htmlTagStart >= 0) {
    parts.push(html.substring(lastIndex, indexes.htmlTagStart));
    parts.push(`<html${headHtml.htmlAttrs}>`);
    lastIndex = indexes.htmlTagEnd;
  }
  if (indexes.headTagEnd >= 0) {
    let headTags = headHtml.headTags;
    const slot = template2.policySlot;
    const replacement = slot && findRenderedPolicy(headHtml, slot.identity);
    if (replacement || template2.policyResourceStart !== void 0 || template2.baseSlot) {
      const headOpen = "<head>";
      const headClose = "</head>";
      const rendered = headOpen + headTags + headClose;
      const scan = scanTemplate(rendered, true, true);
      if (scan.headClose === rendered.length - headClose.length) {
        const moves = [];
        const removals = [];
        for (const { tag } of scan.headElements) {
          const isPolicy = isMetaPragma(tag, CSP_DIRECTIVE) && !!decodeAttribute(tag.attributes?.content || "").trim();
          if (!isPolicy && !(tag.name === "base" && template2.baseSlot))
            continue;
          const start = tag.start - headOpen.length;
          const end = tag.end - headOpen.length;
          const target = tag.name === "base" ? template2.baseSlot : slot && replacement?.start === start && replacement.end === end ? slot : template2.policyResourceStart === void 0 ? void 0 : { start: template2.policyResourceStart, end: template2.policyResourceStart };
          if (!target)
            continue;
          const markup = headTags.slice(start, end);
          moves.push({ ...target, markup });
          if (isPolicy && target === slot && template2.policyResourceStart !== void 0) {
            moves.push({ start: template2.policyResourceStart, end: template2.policyResourceStart, markup });
          }
          const trailingLineBreak = headTags[end] === "\n";
          removals.push({
            start: !trailingLineBreak && headTags[start - 1] === "\n" ? start - 1 : start,
            end: end + (trailingLineBreak ? 1 : 0)
          });
        }
        moves.sort((a, b) => a.start - b.start || a.end - b.end);
        for (const move of moves) {
          parts.push(html.substring(lastIndex, move.start), move.markup);
          lastIndex = move.end;
        }
        for (const range of removals.reverse())
          headTags = headTags.slice(0, range.start) + headTags.slice(range.end);
      }
    }
    parts.push(html.substring(lastIndex, indexes.headTagEnd));
    parts.push(headTags);
    lastIndex = indexes.headTagEnd;
  }
  if (indexes.bodyTagStart >= 0) {
    parts.push(html.substring(lastIndex, indexes.bodyTagStart));
    if (headHtml.bodyTagsOpen) {
      parts.push(`<body${headHtml.bodyAttrs}>
${headHtml.bodyTagsOpen}`);
    } else {
      parts.push(`<body${headHtml.bodyAttrs}>`);
    }
    lastIndex = indexes.bodyTagEnd;
  }
  const bodyClose = headHtml.bodyTags ? indexes.bodyCloseTagStart : -1;
  if (bodyClose >= 0) {
    parts.push(html.substring(lastIndex, bodyClose));
    parts.push(headHtml.bodyTags);
    parts.push(html.substring(bodyClose));
  } else {
    parts.push(html.substring(lastIndex));
  }
  return parts.join("");
}

// packages/unhead/src/unhead.ts
function registerPlugin(head, p) {
  if (typeof p === "function" && p.key && head.plugins.has(p.key))
    return;
  const plugin = typeof p === "function" ? p(head) : p;
  const key = plugin.key || String(head.plugins.size + 1);
  if (!head.plugins.get(key)) {
    head.plugins.set(key, plugin);
    for (const k in plugin.hooks || {})
      head.hooks?.hook(k, plugin.hooks[k]);
  }
}
// @__NO_SIDE_EFFECTS__
function createUnhead(renderer, resolvedOptions = {}) {
  const ssr = !resolvedOptions.document;
  const entries = /* @__PURE__ */ new Map();
  const plugins = /* @__PURE__ */ new Map();
  const head = {
    _entryCount: 1,
    _h: 0,
    plugins,
    resolvedOptions,
    ssr,
    entries,
    // adapters decorate this same object; reserve the slot to keep its shape stable
    hooks: void 0,
    render: () => renderer(head),
    use: (p) => registerPlugin(head, p),
    push(input, _options) {
      const { head: _head, onRendered: _onRendered, _index, ...options } = _options || {};
      const _i = _index ?? head._entryCount++;
      const entry = { _i, input, options };
      entries.set(_i, entry);
      const active = {
        _i,
        dispose() {
          entries.delete(_i);
        },
        patch(input2) {
          if (ssr) {
            entry.input = input2;
            delete entry._tags;
          } else {
            entry._pending = input2;
          }
          if (!entries.has(_i))
            entries.set(_i, entry);
        }
      };
      return active;
    }
  };
  resolvedOptions.init?.forEach((e) => e && head.push(e));
  return head;
}

// node_modules/.pnpm/hookable@6.1.1/node_modules/hookable/dist/index.mjs
function callHooks(hooks, args, startIndex, task) {
  for (let i = startIndex; i < hooks.length; i += 1) try {
    const result = task ? task.run(() => hooks[i](...args)) : hooks[i](...args);
    if (result && typeof result.then === "function") return Promise.resolve(result).then(() => callHooks(hooks, args, i + 1, task));
  } catch (error) {
    return Promise.reject(error);
  }
}
var HookableCore = class {
  _hooks;
  constructor() {
    this._hooks = {};
  }
  hook(name, fn) {
    if (!name || typeof fn !== "function") return () => {
    };
    this._hooks[name] = this._hooks[name] || [];
    this._hooks[name].push(fn);
    return () => {
      if (fn) {
        this.removeHook(name, fn);
        fn = void 0;
      }
    };
  }
  removeHook(name, function_) {
    const hooks = this._hooks[name];
    if (hooks) {
      const index = hooks.indexOf(function_);
      if (index !== -1) hooks.splice(index, 1);
      if (hooks.length === 0) this._hooks[name] = void 0;
    }
  }
  callHook(name, ...args) {
    const hooks = this._hooks[name];
    if (!hooks || hooks.length === 0) return;
    return callHooks(hooks, args, 0);
  }
};

// packages/unhead/src/utils/hooks.ts
function createHooks(hooks) {
  const instance = new HookableCore();
  for (const key in hooks || {}) {
    instance.hook(key, hooks[key]);
  }
  return instance;
}

// packages/unhead/src/utils/callHook.ts
function callHook(head, hook, ctx) {
  const hooks = head.hooks?._hooks?.[hook];
  if (!hooks?.length)
    return;
  if (head.hooks?.callHook)
    return head.hooks.callHook(hook, ctx);
  for (const fn of [...hooks])
    fn(ctx);
}

// packages/unhead/src/utils/resolve.ts
var LT_RE = /</g;
var SCRIPT_END_RE2 = /<\/script/g;
var sortTags = (a, b) => a._w === b._w ? a._p - b._p : a._w - b._w;
var DEFAULT_TAG_WEIGHT = () => 100;
function isEmptyProps(props) {
  for (const _ in props)
    return false;
  return true;
}
var TAG_MUTATING_HOOK_RE = /^tags:|:render/;
function syncEntryHookCache(head, hooks) {
  const count = (hooks["entries:resolve"]?.length || 0) + (hooks["entries:normalize"]?.length || 0);
  if (head._h !== count) {
    head._h = count;
    for (const entry of head.entries.values())
      delete entry._tags;
  }
}
function hasTagMutatingHooks(hooks) {
  for (const name in hooks) {
    if (hooks[name]?.length && TAG_MUTATING_HOOK_RE.test(name))
      return true;
  }
  return false;
}
function cloneTagsInPlace(tags, start = 0) {
  for (let i = start; i < tags.length; i++) {
    const t = tags[i];
    tags[i] = { ...t, props: cloneTagProps(t.props) };
  }
}
function valuesToTags(ctx, sortFlatMeta) {
  const tags = ctx.tags;
  let w = 0;
  for (const value of ctx.tagMap.values()) {
    if (Array.isArray(value)) {
      for (const tag of value) tags[w++] = tag;
    } else {
      tags[w++] = value;
    }
  }
  tags.length = w;
  if (sortFlatMeta)
    tags.sort(sortTags);
}
function dedupeTags(ctx, contentKey) {
  let hasFlatMeta = false;
  for (const next of ctx.tags.sort(sortTags)) {
    const k = next._d || contentKey?.(next) || hashTag(next);
    if (!k)
      continue;
    const prev = ctx.tagMap.get(k);
    if (!prev) {
      ctx.tagMap.set(k, next);
      continue;
    }
    const strategy = next.tagDuplicateStrategy || (UsesMergeStrategy.has(next.tag) ? "merge" : null) || (next.key && next.key === prev.key ? "merge" : null);
    if (strategy === "merge") {
      const props = { ...prev.props };
      for (const p in next.props) {
        props[p] = p === "style" ? new Map([...prev.props.style || [], ...next.props[p]]) : p === "class" ? /* @__PURE__ */ new Set([...prev.props.class || [], ...next.props[p]]) : next.props[p];
      }
      ctx.tagMap.set(k, { ...next, props });
    } else if (next._p >> 10 === prev._p >> 10 && next.tag === "meta" && isMetaArrayDupeKey(k)) {
      ctx.tagMap.set(k, Object.assign([...Array.isArray(prev) ? prev : [prev], next], next));
      hasFlatMeta = true;
    } else if (next._w === prev._w ? next._p > prev._p : next._w < prev._w) {
      ctx.tagMap.set(k, next);
    }
  }
  return hasFlatMeta;
}
function resolveTitleTemplate(ctx, head, adoption = false) {
  const title = ctx.tagMap.get("title");
  const tpl = ctx.tagMap.get("titleTemplate");
  head._title = title?.textContent;
  head._titleSafe = title?._safe;
  if (!tpl)
    return;
  const fn = tpl.textContent;
  head._titleTemplate = fn;
  if (!fn)
    return;
  let v = (typeof __UNHEAD_LAZY_RENDERER__ === "undefined" || __UNHEAD_LAZY_RENDERER__) && adoption ? head.resolvedOptions.document?.title : typeof fn === "function" ? fn(title?.textContent) : fn;
  if (typeof v === "string" && !head.plugins.has("template-params"))
    v = v.replace("%s", title?.textContent || "");
  if (title) {
    v === null ? ctx.tagMap.delete("title") : ctx.tagMap.set("title", { ...title, textContent: v });
  } else {
    ctx.tagMap.set("titleTemplate", { ...tpl, tag: "title", textContent: v });
  }
}
function sanitizeTagsInPlace(tags, ssr = false) {
  let w = 0;
  for (let t of tags) {
    const { innerHTML, tag, props } = t;
    if (!ValidHeadTags.has(tag) || isEmptyProps(props) && !hasContent(innerHTML) && !hasContent(t.textContent))
      continue;
    if (tag === "meta") {
      if (!hasContent(props.content) && !props["http-equiv"] && !props.charset)
        continue;
    }
    if (tag === "script" && (innerHTML || t.textContent)) {
      const isJsonLike = isJsonScriptType(String(props.type));
      const escape = (content) => isJsonLike ? (typeof content === "string" ? content : JSON.stringify(content)).replace(LT_RE, "\\u003C") : typeof content === "string" ? content.replace(SCRIPT_END_RE2, "<\\/script") : content;
      t = { ...t };
      if (innerHTML)
        t.innerHTML = escape(innerHTML);
      if (t.textContent)
        t.textContent = escape(t.textContent);
      if (t._d || !ssr)
        t._d = dedupeKey(t);
    }
    tags[w++] = t;
  }
  tags.length = w;
  return tags;
}
function resolveTags(head, options, adoption = false) {
  const lazyRenderer = typeof __UNHEAD_LAZY_RENDERER__ === "undefined" || __UNHEAD_LAZY_RENDERER__;
  const weightFn = options?.tagWeight ?? head.resolvedOptions._tagWeight ?? DEFAULT_TAG_WEIGHT;
  const ctx = { tagMap: /* @__PURE__ */ new Map(), tags: [] };
  const hooks = head.hooks?._hooks || {};
  syncEntryHookCache(head, hooks);
  for (const e of head.entries.values()) {
    if (e._pending !== void 0) {
      e.input = e._pending;
      delete e._pending;
      delete e._tags;
      delete e._precomputedTags;
    }
  }
  let entries;
  if (head._h) {
    entries = [...head.entries.values()];
    callHook(head, "entries:resolve", { entries, ...ctx });
  }
  syncEntryHookCache(head, hooks);
  const skipSsrCache = head.ssr && !head._stream && !head._r && hasTagMutatingHooks(hooks);
  if (skipSsrCache) {
    head._r = true;
    if (ctx.tags.length)
      cloneTagsInPlace(ctx.tags);
  }
  for (const e of entries || head.entries.values()) {
    let tags = e._tags;
    let fresh = false;
    if (!tags) {
      tags = head.resolvedOptions._precomputed?.(e, weightFn, hooks);
      if (!tags) {
        tags = normalizeEntryToTags(e.input, head.resolvedOptions.propResolvers || []);
        if (e.options && !isEmptyProps(e.options)) {
          for (const t of tags)
            Object.assign(t, e.options);
        }
        if (hooks["entries:normalize"]?.length) {
          const normalizeCtx = { tags, entry: e };
          callHook(head, "entries:normalize", normalizeCtx);
          tags = normalizeCtx.tags;
        }
        const ck = head.resolvedOptions._contentKey;
        for (let i = 0; i < tags.length; i++) {
          const t = tags[i];
          t._w = weightFn(t);
          t._p = ((lazyRenderer ? e._order ?? e._i : e._i) << 10) + i;
          t._d = dedupeKey(t, !!ck);
          if (!t._d && !(ck && (t.textContent || t.innerHTML)))
            t._h = hashTag(t);
        }
        if (skipSsrCache)
          fresh = true;
        else
          e._tags = tags;
      }
    }
    const start = ctx.tags.length;
    ctx.tags.push(...tags);
    if (skipSsrCache && !fresh)
      cloneTagsInPlace(ctx.tags, start);
  }
  if (!skipSsrCache && hasTagMutatingHooks(hooks))
    cloneTagsInPlace(ctx.tags);
  const hasFlatMeta = dedupeTags(ctx, head.resolvedOptions._contentKey?.());
  resolveTitleTemplate(ctx, head, lazyRenderer && adoption);
  valuesToTags(ctx, hasFlatMeta);
  callHook(head, "tags:beforeResolve", ctx);
  callHook(head, "tags:resolve", ctx);
  callHook(head, "tags:afterResolve", ctx);
  return sanitizeTagsInPlace(ctx.tags, head.ssr);
}

// packages/unhead/src/server/sort.ts
var isTruthy = (v) => v === "" || v === true;
function capoTagWeight(tag) {
  if (typeof tag.tagPriority === "number")
    return tag.tagPriority;
  let weight = 100;
  const offset = TagPriorityAliases[tag.tagPriority] || 0;
  if (tag.tag === "base") {
    weight = -10;
  } else if (tag.tag === "title") {
    weight = 10;
  } else if (tag.tag === "meta") {
    const pragma = tag.props["http-equiv"];
    const isCsp = typeof pragma === "string" && pragma.toLowerCase() === "content-security-policy";
    weight = isCsp ? -30 : tag.props.charset ? -20 : tag.props.name === "viewport" ? -15 : weight;
  } else if (tag.tag === "link" && tag.props.rel) {
    const rel = tag.props.rel;
    weight = rel === "preconnect" ? 20 : rel === "stylesheet" ? 60 : rel === "preload" || rel === "modulepreload" ? 70 : rel === "prefetch" || rel === "dns-prefetch" || rel === "prerender" ? 90 : weight;
  } else if (tag.tag === "script") {
    const type = typeof tag.props.type === "string" ? tag.props.type : "";
    const json = type.endsWith("json");
    if (type === "importmap")
      weight = 25;
    else if (type === "speculationrules")
      weight = 90;
    else if (isTruthy(tag.props.async))
      weight = 30;
    else if (tag.props.src && !isTruthy(tag.props.defer) && type !== "module" && !json || (tag.innerHTML || tag.textContent) && !json)
      weight = 50;
    else if (isTruthy(tag.props.defer) && tag.props.src || type === "module")
      weight = 80;
  } else if (tag.tag === "style") {
    weight = tag.innerHTML && /@import/.test(tag.innerHTML) ? 40 : 60;
  }
  return (weight || 100) + offset;
}

// packages/unhead/src/server/util/propsToString.ts
var DOUBLE_QUOTE_RE = /"/g;
function encodeAttribute(value, escapeAmpersands) {
  let s = typeof value === "string" ? value : String(value);
  if (escapeAmpersands && s.includes("&"))
    s = s.replaceAll("&", "&amp;");
  return s.includes('"') ? s.replace(DOUBLE_QUOTE_RE, "&quot;") : s;
}
function propsToString(props) {
  return stringifyProps(props, false);
}
function rootPropsToString(props) {
  return stringifyProps(props, true);
}
function stringifyProps(props, escapeAmpersands) {
  let attrs = "";
  for (const key in props) {
    if (!Object.hasOwn(props, key) || !key || INVALID_ATTR_NAME_RE.test(key))
      continue;
    let value = props[key];
    if (typeof value !== "string") {
      if (key === "class") {
        let out = "";
        for (const c of value) out += out ? ` ${c}` : c;
        value = out;
      } else if (key === "style") {
        let out = "";
        for (const [k, v] of value) out += out ? `;${k}:${v}` : `${k}:${v}`;
        value = out;
      }
    }
    if (value !== false && value !== null) {
      attrs += value === true ? ` ${key}` : ` ${key}="${encodeAttribute(value, escapeAmpersands)}"`;
    }
  }
  return attrs;
}

// packages/unhead/src/server/util/tagToString.ts
var ESCAPE_HTML_RE = /[&<>"'/]/g;
var CLOSE_TAG_RE = {};
var ESCAPE_HTML_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;", "/": "&#x2F;" };
var SCRIPT_START_RE2 = /<script[\t\n\f\r />]/i;
function canCloseScript(content) {
  if (!content.includes("<!--"))
    return true;
  const reset = content.lastIndexOf("-->");
  const opener = content.indexOf("<!--", reset < 0 ? 0 : reset + 3);
  return opener < 0 || !SCRIPT_START_RE2.test(content.slice(opener + 4));
}
function escapeHtml(str) {
  return str.replace(ESCAPE_HTML_RE, (c) => ESCAPE_HTML_MAP[c]);
}
function tagToString(tag) {
  const attrs = propsToString(tag.props);
  const openTag = `<${tag.tag}${attrs}>`;
  if (SelfClosingTags.has(tag.tag))
    return openTag;
  if (!TagsWithInnerContent.has(tag.tag))
    return `${openTag}</${tag.tag}>`;
  let content = String(tag.textContent ?? tag.innerHTML ?? "");
  if (tag.tag === "title")
    content = escapeHtml(content);
  else if (content.includes("</"))
    content = content.replace(CLOSE_TAG_RE[tag.tag] ||= new RegExp(`</${tag.tag}`, "gi"), `<\\/${tag.tag}`);
  if (tag.tag === "script" && !canCloseScript(content))
    content = "";
  return `${openTag}${content}</${tag.tag}>`;
}

// packages/unhead/src/server/util/ssrRenderTags.ts
function ssrRenderTags(tags, options) {
  const schema = { htmlAttrs: {}, bodyAttrs: {}, tags: { head: "", bodyClose: "", bodyOpen: "" } };
  const lineBreaks = !options?.omitLineBreaks ? "\n" : "";
  let policies;
  for (const tag of tags) {
    if (tag.tag === "htmlAttrs" || tag.tag === "bodyAttrs") {
      Object.assign(schema[tag.tag], tag.props);
      continue;
    }
    const s = tagToString(tag);
    const tagPosition = tag.tagPosition || "head";
    const previous = schema.tags[tagPosition];
    schema.tags[tagPosition] = previous ? `${previous}${lineBreaks}${s}` : s;
    if (tag.tag === "meta" && tagPosition === "head") {
      const identity = policyIdentity(tag);
      if (identity) {
        const start = previous ? previous.length + lineBreaks.length : 0;
        (policies ||= []).push({ identity, start, end: start + s.length });
      }
    }
  }
  const output = {
    headTags: schema.tags.head,
    bodyTags: schema.tags.bodyClose,
    bodyTagsOpen: schema.tags.bodyOpen,
    htmlAttrs: rootPropsToString(schema.htmlAttrs),
    bodyAttrs: rootPropsToString(schema.bodyAttrs)
  };
  if (policies)
    rememberRenderedPolicies(output, policies);
  return output;
}

// packages/unhead/src/server/renderSSRHead.ts
var DEFAULT_RESOLVE_OPTIONS = { tagWeight: capoTagWeight };
// @__NO_SIDE_EFFECTS__
function createServerRenderer(options = {}) {
  const resolveOpts = options.tagWeight ? { tagWeight: options.tagWeight } : DEFAULT_RESOLVE_OPTIONS;
  return (head) => {
    const hooks = head.hooks?._hooks;
    if (hooks?.["ssr:beforeRender"]?.length) {
      const beforeRenderCtx = { shouldRender: true };
      callHook(head, "ssr:beforeRender", beforeRenderCtx);
      if (!beforeRenderCtx.shouldRender)
        return ssrRenderTags([]);
    }
    let tags = options.resolvedTags || resolveTags(head, resolveOpts);
    let renderOptions = options;
    if (hooks?.["ssr:render"]?.length) {
      const ctx = { tags, options: { ...options } };
      callHook(head, "ssr:render", ctx);
      tags = ctx.tags;
      renderOptions = ctx.options;
    }
    const html = ssrRenderTags(tags, renderOptions);
    if (hooks?.["ssr:rendered"]?.length) {
      const renderCtx = { tags, html };
      callHook(head, "ssr:rendered", renderCtx);
      return renderCtx.html;
    }
    return html;
  };
}

// packages/unhead/src/server/createHead.ts
var DEFAULT_INIT = {
  htmlAttrs: {
    lang: "en"
  },
  meta: [
    {
      charset: "utf-8"
    },
    {
      name: "viewport",
      content: "width=device-width, initial-scale=1"
    }
  ]
};
var serverPropResolver = /* @__PURE__ */ Object.assign(
  (k, v) => {
    if (typeof v === "function" && k && k.startsWith("on")) {
      return `this.dataset.${k}fired = true`;
    }
    return v;
  },
  { _static: true }
);
var defaultInitTags;
var preparedInputs;
var precomputedTags = (e, weightFn, hooks) => {
  if (e._precomputedTags && weightFn === capoTagWeight && !hooks["entries:normalize"]?.length && !hooks["entries:resolve"]?.length && (!e.options || isEmptyProps(e.options))) {
    return e._precomputedTags;
  }
};
var createContentKey = () => {
  const byTag = /* @__PURE__ */ Object.create(null);
  let id = 0;
  return (tag) => {
    if (tag._h || UniqueTags.has(tag.tag) || !TagsWithInnerContent.has(tag.tag))
      return;
    const content = tag.textContent || tag.innerHTML;
    if (!content)
      return;
    const c = String(content);
    const m = byTag[tag.tag] ||= /* @__PURE__ */ new Map();
    let k = m.get(c);
    if (k === void 0)
      m.set(c, k = `\0${id++}`);
    return k;
  };
};
function precomputeEntryTags(input, entryIndex, propResolvers) {
  const tags = normalizeEntryToTags(input, propResolvers);
  for (let i = 0; i < tags.length; i++) {
    const t = tags[i];
    t._w = capoTagWeight(t);
    t._p = (entryIndex << 10) + i;
    t._d = dedupeKey(t, true);
    if (!t._d && !(TagsWithInnerContent.has(t.tag) && (t.textContent || t.innerHTML)))
      t._h = hashTag(t);
  }
  return tags;
}
// @__NO_SIDE_EFFECTS__
function createHead(options = {}) {
  const tagWeight = options.tagWeight || capoTagWeight;
  const core = createUnhead(createServerRenderer({ tagWeight, omitLineBreaks: options.omitLineBreaks }), {
    _tagWeight: tagWeight,
    // precomputed tags carry capo weights, so another weight never uses them
    _precomputed: tagWeight === capoTagWeight ? precomputedTags : void 0,
    _contentKey: createContentKey,
    // @ts-expect-error untyped
    document: false,
    experimentalStreamKey: options.experimentalStreamKey,
    propResolvers: [
      ...options.propResolvers || [],
      serverPropResolver
    ],
    init: [
      options.disableDefaults ? void 0 : DEFAULT_INIT,
      ...options.init || []
    ]
  });
  if (tagWeight === capoTagWeight && !options.propResolvers?.some((r) => !r._static)) {
    for (const entry of core.entries.values()) {
      const input = entry.input;
      const cache = input === DEFAULT_INIT ? defaultInitTags ||= [] : preparedInputs?.get(input);
      if (cache)
        entry._precomputedTags = cache[entry._i] ||= precomputeEntryTags(input, entry._i, core.resolvedOptions.propResolvers);
    }
  }
  core.hooks = createHooks(options.hooks);
  options.plugins?.forEach((p) => core.use(p));
  return core;
}

// packages/unhead/src/server/transformHtmlTemplate.ts
var extractedTemplates;
function cloneExtractedInput(value) {
  if (Array.isArray(value))
    return value.map(cloneExtractedInput);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const clone = {};
    for (const key of Object.keys(value))
      clone[key] = cloneExtractedInput(value[key]);
    return clone;
  }
  return value;
}
function freezeExtractedInput(value) {
  if (Array.isArray(value)) {
    for (const item of value)
      freezeExtractedInput(item);
  } else if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const key of Object.keys(value))
      freezeExtractedInput(value[key]);
  }
  return value && typeof value === "object" ? Object.freeze(value) : value;
}
function hasHooks(head) {
  const hooks = head.hooks?._hooks || {};
  for (const key in hooks) {
    if (hooks[key]?.length)
      return true;
  }
  return false;
}
function extractPreparedTemplate(prepared) {
  const cache = extractedTemplates ||= /* @__PURE__ */ new WeakMap();
  let extracted = cache.get(prepared);
  if (!extracted) {
    const template2 = parseHtmlForUnheadExtraction(prepared);
    freezeExtractedInput(template2.input);
    Object.freeze(template2.indexes);
    Object.freeze(template2);
    const tags = precomputeEntryTags(template2.input, 0, []);
    freezeExtractedInput(tags);
    extracted = Object.freeze({
      template: template2,
      tags
    });
    cache.set(prepared, extracted);
  }
  return extracted;
}
// @__NO_SIDE_EFFECTS__
function transformHtmlTemplate(head, html) {
  let cached;
  let template2;
  if (typeof html === "string") {
    template2 = parseHtmlForUnheadExtraction(html, true);
  } else {
    cached = extractPreparedTemplate(html);
    template2 = cached.template;
  }
  const hooked = cached ? hasHooks(head) : false;
  const hasDynamicResolver = cached ? head.resolvedOptions.propResolvers?.some((resolver) => !resolver._static) || false : false;
  const input = cached && (hooked || hasDynamicResolver) ? cloneExtractedInput(template2.input) : template2.input;
  head.push(input, { _index: 0 });
  if (cached && !hooked && head.resolvedOptions._tagWeight === capoTagWeight && !hasDynamicResolver) {
    const entry = head.entries.get(0);
    if (entry)
      entry._precomputedTags = cached.tags;
  }
  return applyHeadToHtml(template2, head.render());
}

// scripts/scratchpad/fixture.ts
var requests = [];
var template = `<html><head><base href="/old/"><script src="/bootstrap.js"></script><script>window.inlineRan = true</script><link rel="stylesheet" href="/page.css"><style>body { background-color: rgb(1, 2, 3) }</style><!--before--><meta http-equiv="content-security-policy" content="script-src 'self'"><!--after--></head><body><a href="page">Page</a></body></html>`;
var server = createServer((req, res) => {
  if (req.url === "/requests") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(requests));
    return;
  }
  if (req.url?.endsWith(".js") || req.url?.endsWith(".css")) {
    requests.push(req.url);
    res.setHeader("Content-Type", req.url.endsWith(".js") ? "text/javascript" : "text/css");
    res.end(req.url.endsWith(".js") ? "window.externalRan = true" : "body { color: rgb(4, 5, 6) }");
    return;
  }
  const head = createHead({ disableDefaults: true });
  if (req.url !== "/control") {
    head.push({
      base: { href: "/new/" },
      meta: [{ "http-equiv": "content-security-policy", "content": "script-src 'none'; style-src 'none'" }]
    });
  }
  res.setHeader("Content-Type", "text/html");
  res.end(transformHtmlTemplate(head, req.url === "/prepared" ? prepareTemplate(template) : template));
});
server.listen(0, "127.0.0.1", () => console.log(server.address()));
