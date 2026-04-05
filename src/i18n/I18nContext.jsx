/**
 * I18n (Internationalization) Context & Hook
 *
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║  HOW TO ADD TRANSLATABLE TEXT TO THE UI                            ║
 * ║                                                                    ║
 * ║  1. Import the hook:                                               ║
 * ║       import { useTranslation } from '../i18n/I18nContext.jsx';    ║
 * ║                                                                    ║
 * ║  2. In your component:                                             ║
 * ║       const { t } = useTranslation();                              ║
 * ║                                                                    ║
 * ║  3. Use t('key') instead of a hardcoded string:                    ║
 * ║       <Button>{t('common.save')}</Button>                          ║
 * ║                                                                    ║
 * ║  4. For interpolation, pass an object:                             ║
 * ║       t('filelist.selectedFiles', { count: 5 })                    ║
 * ║       → JSON: "Selected files ({count})"                           ║
 * ║       → Output: "Selected files (5)"                               ║
 * ║                                                                    ║
 * ║  5. Add the key + translations to ALL locale files:                ║
 * ║       src/i18n/locales/sr-Latn.json  (Serbian Latin — DEFAULT)     ║
 * ║       src/i18n/locales/sr-Cyrl.json  (Serbian Cyrillic)            ║
 * ║       src/i18n/locales/en.json       (English)                     ║
 * ║                                                                    ║
 * ║  KEY NAMING CONVENTION:                                            ║
 * ║    "component.descriptiveName"                                     ║
 * ║    e.g. "settings.title", "report.generateButton"                  ║
 * ║    Prefixes: common, layout, home, dropzone, filelist, language,   ║
 * ║    processing, results, settings, guidebook, report,               ║
 * ║    reportProgress, reportResult, preview, dialog                   ║
 * ║                                                                    ║
 * ║  WHAT TO TRANSLATE:                                                ║
 * ║    ✓ Button labels, titles, tooltips, placeholders                 ║
 * ║    ✓ Status messages, error messages shown to user                 ║
 * ║    ✓ Dynamic text (e.g. "5 files selected")                       ║
 * ║    ✓ Electron native dialog titles & filter names (via dialog.*)   ║
 * ║                                                                    ║
 * ║  WHAT NOT TO TRANSLATE:                                            ║
 * ║    ✗ Guidebook/instruction content (user's language)               ║
 * ║    ✗ LLM prompts sent to OpenAI                                   ║
 * ║    ✗ Report generated content                                      ║
 * ║    ✗ Console log messages                                          ║
 * ║    ✗ Technical identifiers (model names, API keys)                 ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 *
 * Supported locales: 'sr-Latn' (default), 'sr-Cyrl', 'en'
 * Persistence: saved as `uiLocale` in electron-store via settings IPC.
 */

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

import srLatn from './locales/sr-Latn.json';
import srCyrl from './locales/sr-Cyrl.json';
import en from './locales/en.json';

const LOCALES = {
  'sr-Latn': srLatn,
  'sr-Cyrl': srCyrl,
  'en': en,
};

const DEFAULT_LOCALE = 'sr-Latn';

/**
 * Available locale options for the UI language selector.
 * Each entry has `value` (locale code) and `label` (display name in that language).
 */
export const UI_LOCALE_OPTIONS = [
  { value: 'sr-Latn', label: 'Srpski (latinica)' },
  { value: 'sr-Cyrl', label: 'Српски (ћирилица)' },
  { value: 'en', label: 'English' },
];

const I18nContext = createContext(null);

/**
 * Interpolate {placeholder} tokens in a translated string.
 * Example: interpolate("Hello {name}, you have {count} items", { name: "Ana", count: 3 })
 *        → "Hello Ana, you have 3 items"
 */
function interpolate(template, vars) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return vars[key] !== undefined ? String(vars[key]) : match;
  });
}

export function I18nProvider({ children, initialLocale }) {
  const [locale, setLocaleState] = useState(initialLocale || DEFAULT_LOCALE);

  const setLocale = useCallback((newLocale) => {
    if (LOCALES[newLocale]) {
      setLocaleState(newLocale);
    }
  }, []);

  /**
   * Translation function.
   * @param {string} key - Dot-separated translation key, e.g. 'common.save'
   * @param {Object} [vars] - Interpolation variables, e.g. { count: 5 }
   * @returns {string} Translated string, or fallback to sr-Latn, or the raw key
   */
  const t = useCallback((key, vars) => {
    const messages = LOCALES[locale] || LOCALES[DEFAULT_LOCALE];
    const fallback = LOCALES[DEFAULT_LOCALE];

    // Try current locale first, then default locale, then return the key itself
    const template = messages[key] || fallback[key] || key;
    return interpolate(template, vars);
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

/**
 * Hook to access translation function and locale state.
 * Usage:
 *   const { t, locale, setLocale } = useTranslation();
 *   <Button>{t('common.save')}</Button>
 */
export function useTranslation() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within <I18nProvider>');
  }
  return ctx;
}
