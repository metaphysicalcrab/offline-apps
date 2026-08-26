import { useEffect } from 'react';
import { useLocalStorage } from './useLocalStorage.js';
import { STORAGE_KEYS } from '../constants.js';
import { darkTheme, lightTheme } from '../styles/themes.js';

const THEME_COLORS = { dark: '#081711', light: '#f3eddf' };

export function useTheme() {
  const [theme, setTheme] = useLocalStorage(STORAGE_KEYS.THEME, 'dark');
  const themeStyles = theme === 'dark' ? darkTheme : lightTheme;

  useEffect(() => {
    // The CSS variables in index.css key off this attribute; body/background
    // colors follow automatically.
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[theme] || THEME_COLORS.dark);
  }, [theme]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return { theme, themeStyles, toggleTheme };
}
