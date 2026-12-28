import * as OpenCC from "opencc-js/cn2t";
import en from "./locales/en.json";
import ja from "./locales/ja.json";
import { translateGameCore } from "./gameZh";

export const LANGUAGES = [
  { id: "zh-CN", nativeName: "简体中文", englishName: "Simplified Chinese" },
  { id: "zh-TW", nativeName: "繁體中文", englishName: "Traditional Chinese" },
  { id: "en", nativeName: "English", englishName: "English" },
  { id: "ja", nativeName: "日本語", englishName: "Japanese" },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

interface LocaleFile {
  strings: Record<string, string>;
  patterns: { source: string; translation: string }[];
}

const LOCALES: Record<"en" | "ja", LocaleFile> = {
  en: en as LocaleFile,
  ja: ja as LocaleFile,
};

interface CompiledPattern {
  regex: RegExp;
  tokens: string[];
  translation: string;
  specificity: number;
  priority: number;
}

const compiledPatterns = new Map<string, CompiledPattern[]>();
let traditional: ((text: string) => string) | null = null;

// Small remnants that only appear inside generated strings (aria labels and
// joined legend labels). Pattern captures can contain several of these at once,
// so exact lookup alone cannot translate them.
const FRAGMENT_FALLBACK: Record<"en" | "ja", [string, string][]> = {
  en: [
    ["，点击更换", ", tap to change"],
    ["，固定配置", ", fixed configuration"],
    ["，点击更换挂架", ", tap to change the hardpoint"],
    ["，点击更换武器", ", tap to change weapons"],
    ["，点击更换导弹", ", tap to replace the missile"],
    ["能量", "Energy"],
    ["实弹", "Ballistic"],
    ["畸变", "Distortion"],
    ["物理", "Physical"],
  ],
  ja: [
    ["，点击更换", "、タップして変更"],
    ["，固定配置", "、固定構成"],
    ["，点击更换挂架", "、タップしてハードポイントを交換する"],
    ["，点击更换武器", "、タップして武器を変更する"],
    ["，点击更换导弹", "、タップしてミサイルを交換する"],
    ["能量", "エネルギー"],
    ["实弹", "弾道"],
    ["畸变", "歪曲"],
    ["物理", "物理"],
  ],
};

const HAN = /\p{Script=Han}/u;

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function compilePattern(source: string, translation: string): CompiledPattern | null {
  const normalized = normalizeText(source);
  const staticText = normalized.replace(/\{\d+\}/g, "");
  if (!staticText.trim()) return null;
  // Patterns with real Chinese text are preferred over patterns that only
  // contain punctuation (e.g. a generic "{0} · {1}" composite). The latter are
  // still useful for labels merged from several values, but they must not
  // shadow a more specific sentence pattern.
  const hanCount = (staticText.match(/\p{Script=Han}/gu) ?? []).length;
  const cnPunctCount = (staticText.match(/[，。；：！？、]/g) ?? []).length;
  const priority = hanCount > 0 ? 2 : cnPunctCount > 0 ? 1 : 0;
  const parts: string[] = [];
  const tokens: string[] = [];
  const seen = new Set<string>();
  let lastIndex = 0;

  for (const match of normalized.matchAll(/\{(\d+)\}/g)) {
    if (match.index === undefined) continue;
    parts.push(normalized.slice(lastIndex, match.index));
    const token = match[1];
    if (seen.has(token)) {
      parts.push(`\\k<p${token}>`);
    } else {
      seen.add(token);
      tokens.push(token);
      parts.push(`(?<p${token}>.*?)`);
    }
    lastIndex = match.index + match[0].length;
  }
  parts.push(normalized.slice(lastIndex));

  let body = "";
  for (const part of parts) {
    // Named groups/backreferences were inserted as raw regex above; static
    // fragments are escaped. Detect them by their leading backslash.
    body += part.startsWith("(?<p") || part.startsWith("\\k<p") ? part : escapeRegex(part);
  }

  try {
    const regex = new RegExp(`^${body}$`, "u");
    const specificity = staticText.length;
    return { regex, tokens, translation, specificity, priority };
  } catch {
    return null;
  }
}

function getPatterns(language: "en" | "ja"): CompiledPattern[] {
  const cached = compiledPatterns.get(language);
  if (cached) return cached;
  const locale = LOCALES[language];
  const patterns = locale.patterns
    .map((pattern) => compilePattern(pattern.source, pattern.translation))
    .filter((pattern): pattern is CompiledPattern => Boolean(pattern))
    .sort((a, b) => b.priority - a.priority || b.specificity - a.specificity);
  compiledPatterns.set(language, patterns);
  return patterns;
}

function toTraditional(text: string): string {
  if (!traditional) traditional = OpenCC.Converter({ from: "cn", to: "twp" });
  return traditional(text);
}

/** Translate one string node's core text. Whitespace preservation is handled by the caller. */
export function translateCore(source: string, language: Language, depth = 0): string {
  if (!source || language === "zh-CN") return source;
  if (language === "zh-TW") return toTraditional(source);

  const locale = LOCALES[language];
  const key = normalizeText(source);
  if (!key) return source;
  if (!HAN.test(key)) return source;

  const direct = locale.strings[key];
  if (direct !== undefined) return direct;

  if (depth >= 3) return source;

  for (const pattern of getPatterns(language)) {
    const match = pattern.regex.exec(key);
    if (!match?.groups) continue;
    const values: Record<string, string> = {};
    for (const token of pattern.tokens) {
      const value = match.groups[`p${token}`] ?? "";
      values[token] = translateCore(value, language, depth + 1);
    }
    const translated = pattern.translation.replace(/\{(\d+)\}/g, (whole, index: string) => values[index] ?? whole);
    if (translated !== key) return translated;
  }

  if (key.length <= 80) {
    let replaced = key;
    for (const [from, to] of FRAGMENT_FALLBACK[language]) {
      replaced = replaced.split(from).join(to);
    }
    if (replaced !== key) return replaced;
  }

  return source;
}

/** Translate a text node / attribute value while preserving its outer whitespace. */
export function translateWithWhitespace(source: string, language: Language): string {
  if (!source) return source;

  // In Chinese modes, use the 42Kit global.ini game-data map for names, titles,
  // descriptions and composite place strings before falling back to the UI
  // language's normal handling. English/Japanese game data stays English.
  if (language === "zh-CN" || language === "zh-TW") {
    const leading = source.match(/^\s*/)?.[0] ?? "";
    const trailing = source.match(/\s*$/)?.[0] ?? "";
    const core = source.slice(leading.length, source.length - trailing.length);
    if (core) {
      const game = translateGameCore(core);
      if (game) {
        const value = language === "zh-TW" ? toTraditional(game) : game;
        return leading + value + trailing;
      }
    }
    if (language === "zh-CN") return source;
    return toTraditional(source);
  }

  const leading = source.match(/^\s*/)?.[0] ?? "";
  const trailing = source.match(/\s*$/)?.[0] ?? "";
  const start = leading.length;
  const end = source.length - trailing.length;
  const core = source.slice(start, Math.max(start, end));
  if (!core) return source;

  const translated = translateCore(core, language);
  if (translated === core) return source;
  return leading + translated + trailing;
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && LANGUAGES.some((language) => language.id === value);
}
