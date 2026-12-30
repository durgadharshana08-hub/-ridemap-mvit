import en from './en.js';
import en2 from './en2.js';
import ta from './ta.js';

const EN = { ...en, ...en2 };

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
];

export function translate(lang, key, vars) {
  const dict = lang === 'ta' ? ta : EN;
  let s = dict[key];
  if (s === undefined) s = EN[key];
  if (s === undefined) s = key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.split(`{${k}}`).join(String(v));
    }
  }
  return s;
}
