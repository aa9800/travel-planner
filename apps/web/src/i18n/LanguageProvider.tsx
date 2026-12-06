import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { en } from "./en";
import { ko } from "./ko";
import type { MessageKey } from "./ko";

export type Language = "en" | "ko";
export type TranslateParams = Record<string, string | number>;

const STORAGE_KEY = "tripflow.lang";
const dictionaries: Record<Language, Record<MessageKey, string>> = { en, ko };

function readStoredLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "ko" || stored === "en" ? stored : "en";
  } catch {
    return "en";
  }
}

let currentLanguage: Language = typeof window === "undefined" ? "en" : readStoredLanguage();

export function getLanguage(): Language {
  return currentLanguage;
}

/** Translate outside React (lib code). Components should use useT(). */
export function translate(key: MessageKey, params?: TranslateParams, lang: Language = currentLanguage) {
  const text = dictionaries[lang][key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

type LanguageContextValue = {
  lang: Language;
  setLang: (lang: Language) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => currentLanguage);

  currentLanguage = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // storage unavailable; the choice just won't persist
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    currentLanguage = next;
    setLangState(next);
  }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);

  return (
    <LanguageContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): [Language, (lang: Language) => void] {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return [context.lang, context.setLang];
}

export function useT() {
  const [lang] = useLanguage();
  return useCallback(
    (key: MessageKey, params?: TranslateParams) => translate(key, params, lang),
    [lang],
  );
}

/** BCP 47 locale for Intl APIs, outside React. */
export function getLocale() {
  return currentLanguage === "ko" ? "ko-KR" : "en-US";
}

/** BCP 47 locale for Intl APIs. */
export function useLocale() {
  const [lang] = useLanguage();
  return lang === "ko" ? "ko-KR" : "en-US";
}
