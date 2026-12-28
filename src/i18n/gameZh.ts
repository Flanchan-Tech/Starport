import * as OpenCC from "opencc-js/t2cn";
import raw from "./game-zh.json";

/**
 * Chinese names extracted from the 42Kit global.ini patch. The app's English
 * dataset remains canonical so English/Japanese UIs are unchanged; Chinese UIs
 * use this exact map for game titles/names/descriptions.
 */
const STRINGS = (raw as unknown as { strings: Record<string, string> }).strings;

const SEPARATORS = /(\s*(?:→|·|、)\s*|\s*\+\s*|\s+\/\s+|\s*[|｜]\s*)/;
let traditionalToSimplified: ((text: string) => string) | null = null;

/** Search queries in zh-TW can be Traditional; the game map is Simplified. */
export function normalizeChineseQuery(text: string): string {
  if (!text || !/[\u4e00-\u9fff]/.test(text)) return text;
  if (!traditionalToSimplified) traditionalToSimplified = OpenCC.Converter({ from: "tw", to: "cn" });
  return traditionalToSimplified(text);
}

export function normalizeGameText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function gameZh(text: string | null | undefined): string {
  if (!text) return "";
  return STRINGS[normalizeGameText(text)] ?? "";
}

/**
 * Translate one game-data string, including the common composite forms used by
 * the app ("Stanton · microTech", route paths joined by arrows, mission systems
 * joined by 、). Returns null when nothing in the source is in the map.
 */
export function translateGameCore(source: string): string | null {
  const key = normalizeGameText(source);
  const direct = STRINGS[key];
  if (direct) return direct;

  const parts = source.split(SEPARATORS);
  let changed = false;
  const out = parts
    .map((part) => {
      if (!part || /^[\s→·、/|｜]+$/.test(part)) return part;
      const translated = STRINGS[normalizeGameText(part)];
      if (translated) {
        changed = true;
        return translated;
      }
      return part;
    })
    .join("");
  return changed ? out : null;
}
