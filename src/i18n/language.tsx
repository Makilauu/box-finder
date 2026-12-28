import { createContext, useContext } from 'react';
import type { Language } from '../domain/types.ts';

/** A group of texts in both languages. The compiler refuses a French version that misses one. */
export interface Texts<T> {
  en: T;
  fr: T;
}

export const texts = <T,>(en: T, fr: NoInfer<T>): Texts<T> => ({ en, fr });

const LanguageContext = createContext<Language>('en');
export const LanguageProvider = LanguageContext.Provider;

export const useLanguage = (): Language => useContext(LanguageContext);

/** The texts of a group, in the language of the page. */
export const useTexts = <T,>(group: Texts<T>): T => group[useLanguage()];
