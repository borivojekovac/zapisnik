import { logger as rootLogger } from './logger.js';

// Serbian Cyrillic to Latin 1:1 mapping
const CYRILLIC_TO_LATIN = {
  'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Ђ': 'Đ', 'Е': 'E',
  'Ж': 'Ž', 'З': 'Z', 'И': 'I', 'Ј': 'J', 'К': 'K', 'Л': 'L', 'Љ': 'Lj',
  'М': 'M', 'Н': 'N', 'Њ': 'Nj', 'О': 'O', 'П': 'P', 'Р': 'R', 'С': 'S',
  'Т': 'T', 'Ћ': 'Ć', 'У': 'U', 'Ф': 'F', 'Х': 'H', 'Ц': 'C', 'Ч': 'Č',
  'Џ': 'Dž', 'Ш': 'Š',
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ђ': 'đ', 'е': 'e',
  'ж': 'ž', 'з': 'z', 'и': 'i', 'ј': 'j', 'к': 'k', 'л': 'l', 'љ': 'lj',
  'м': 'm', 'н': 'n', 'њ': 'nj', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's',
  'т': 't', 'ћ': 'ć', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'č',
  'џ': 'dž', 'ш': 'š',
};

// Build reverse mapping (Latin to Cyrillic) — sorted by length descending for greedy matching
const LATIN_TO_CYRILLIC = {};
for (const [cyr, lat] of Object.entries(CYRILLIC_TO_LATIN)) {
  LATIN_TO_CYRILLIC[lat] = cyr;
}

// Digraphs/trigraphs sorted longest-first for greedy matching
const LATIN_DIGRAPHS_SORTED = Object.keys(LATIN_TO_CYRILLIC)
  .sort((a, b) => b.length - a.length);

class ScriptConverter {
  constructor() {
    this._log = rootLogger.child('ScriptConverter');
  }

  /**
   * Convert text to the target script.
   * @param {string} text
   * @param {string} targetScript - 'cyrillic' or 'latin'
   * @returns {string}
   */
  convert(text, targetScript) {
    if (!text) return text;

    if (targetScript === 'latin') {
      return this._cyrillicToLatin(text);
    }
    if (targetScript === 'cyrillic') {
      return this._latinToCyrillic(text);
    }

    this._log.warn('Unknown target script, returning text as-is', { targetScript });
    return text;
  }

  /**
   * Detect if text is predominantly Cyrillic or Latin.
   * @param {string} text
   * @returns {'cyrillic'|'latin'|'mixed'|'unknown'}
   */
  detectScript(text) {
    let cyrCount = 0;
    let latCount = 0;
    for (const ch of text) {
      if (/[\u0400-\u04FF]/.test(ch)) cyrCount++;
      else if (/[a-zA-ZčćžšđČĆŽŠĐ]/.test(ch)) latCount++;
    }
    const total = cyrCount + latCount;
    if (total === 0) return 'unknown';
    if (cyrCount / total > 0.8) return 'cyrillic';
    if (latCount / total > 0.8) return 'latin';
    return 'mixed';
  }

  /**
   * Convert Cyrillic text to Latin (1:1 mapping).
   */
  _cyrillicToLatin(text) {
    this._log.debug('Converting Cyrillic → Latin', { length: text.length });
    let result = '';
    for (const ch of text) {
      result += CYRILLIC_TO_LATIN[ch] || ch;
    }
    return result;
  }

  /**
   * Convert Latin text to Cyrillic (greedy digraph matching).
   * Note: Latin→Cyrillic is ambiguous in some edge cases (e.g. "nj" vs "n"+"j").
   * We use greedy longest-match which is correct for standard Serbian.
   */
  _latinToCyrillic(text) {
    this._log.debug('Converting Latin → Cyrillic', { length: text.length });
    let result = '';
    let i = 0;
    while (i < text.length) {
      let matched = false;
      // Try longest digraphs first
      for (const digraph of LATIN_DIGRAPHS_SORTED) {
        if (text.substring(i, i + digraph.length) === digraph) {
          result += LATIN_TO_CYRILLIC[digraph];
          i += digraph.length;
          matched = true;
          break;
        }
        // Handle uppercase digraphs like "LJ" -> "Љ" when all caps,
        // and "Lj" -> "Љ" at start of word
        if (digraph.length > 1) {
          const upper = digraph.toUpperCase();
          if (text.substring(i, i + upper.length) === upper) {
            result += LATIN_TO_CYRILLIC[digraph].toUpperCase();
            i += upper.length;
            matched = true;
            break;
          }
        }
      }
      if (!matched) {
        result += text[i];
        i++;
      }
    }
    return result;
  }
}

export { ScriptConverter };
