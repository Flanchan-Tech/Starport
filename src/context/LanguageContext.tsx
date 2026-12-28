import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  isLanguage,
  LANGUAGES,
  translateWithWhitespace,
  type Language,
} from "../i18n";

const LANGUAGE_STORAGE_KEY = "starport.language.v1";

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  languages: typeof LANGUAGES;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadLanguage(): Language {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Storage is unavailable; fall back to Simplified Chinese.
  }
  return "zh-CN";
}

const SKIP_ANCESTOR =
  "script, style, noscript, textarea, code, pre, [data-i18n-skip]";
// Textarea content stays untranslated (it is user input), but its placeholder
// and accessibility labels should follow the UI language like any other field.
const SKIP_ATTR_ANCESTOR = "script, style, noscript, code, pre, [data-i18n-skip]";
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;

interface TextRecord {
  source: string;
  output: string;
}

interface AttrRecord {
  source: string;
  output: string;
}

const textRecords = new WeakMap<Text, TextRecord>();
const attrRecords = new WeakMap<Element, Map<string, AttrRecord>>();

function skipped(node: Node): boolean {
  const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);
  if (!element?.closest) return false;
  return Boolean(element.closest(SKIP_ANCESTOR));
}

function translateTextNode(node: Text, language: Language): void {
  const current = node.nodeValue ?? "";
  if (!current) return;

  if (skipped(node)) {
    const record = textRecords.get(node);
    if (record && current === record.output && language !== "zh-CN") {
      node.nodeValue = record.source;
    }
    return;
  }

  const record = textRecords.get(node);
  let source = current;
  if (record) {
    if (current === record.output || current === record.source) source = record.source;
  }

  const output = translateWithWhitespace(source, language);
  if (output !== current) node.nodeValue = output;
  textRecords.set(node, { source, output });
}

function translateElementAttributes(element: Element, language: Language): void {
  if (element.closest?.(SKIP_ATTR_ANCESTOR)) return;
  if (language === "zh-CN") {
    // Most records were captured while another language was active. Restoring
    // below also covers elements that React itself has refreshed.
  }

  let records = attrRecords.get(element);
  for (const name of ATTRS) {
    const current = element.getAttribute(name);
    if (current === null) continue;
    const record = records?.get(name);
    let source = current;
    if (record && (current === record.output || current === record.source)) source = record.source;
    const output = translateWithWhitespace(source, language);
    if (output !== current) element.setAttribute(name, output);
    if (!records) {
      records = new Map<string, AttrRecord>();
      attrRecords.set(element, records);
    }
    records.set(name, { source, output });
  }
}

function walkText(root: Node, language: Language): void {
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text, language);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    translateTextNode(node as Text, language);
    node = walker.nextNode();
  }
}

function walkAttributes(root: Node, language: Language): void {
  if (root.nodeType === Node.ELEMENT_NODE) translateElementAttributes(root as Element, language);
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  const elements = (root as Element | DocumentFragment).querySelectorAll?.(ATTRS.map((name) => `[${name}]`).join(","));
  elements?.forEach((element) => translateElementAttributes(element, language));
}

function translateTree(language: Language): void {
  walkText(document.documentElement, language);
  walkAttributes(document.documentElement, language);
}

/**
 * Applies the selected UI language to the rendered DOM. Components keep their
 * Simplified-Chinese source strings; this bridge translates text nodes and a
 * small set of accessibility attributes in place, including portals and toasts.
 */
function LanguageDomBridge({ language }: { language: Language }) {
  const languageRef = useRef(language);
  languageRef.current = language;

  useLayoutEffect(() => {
    translateTree(language);
  }, [language]);

  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      const current = languageRef.current;
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          translateTextNode(mutation.target as Text, current);
        } else if (mutation.type === "childList") {
          mutation.addedNodes.forEach((node) => {
            walkText(node, current);
            walkAttributes(node, current);
          });
        } else if (mutation.type === "attributes") {
          translateElementAttributes(mutation.target as Element, current);
        }
      }
    });

    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRS],
    });
    return () => observer.disconnect();
  }, []);

  return null;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => loadLanguage());

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.language = language;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // The language still applies for this session.
    }
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    if (!isLanguage(next)) return;
    setLanguageState(next);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, languages: LANGUAGES }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      <LanguageDomBridge language={language} />
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
