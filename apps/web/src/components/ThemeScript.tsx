"use client";

import * as React from "react";
import { useThemeStore } from "@/stores/themeStore";

// Sync the persisted Zustand theme to the <html data-theme> attribute.
// A separate inline script in <head> handles the no-flash bootstrap.
export function ThemeSync() {
  const theme = useThemeStore((s) => s.theme);
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return null;
}

// Inline script that runs before React hydrates to set the data-theme attr
// from localStorage. Eliminates the flash-of-wrong-theme.
export const themeBootstrapScript = `
(function(){try{var s=localStorage.getItem('portfolio:theme');if(s){var t=JSON.parse(s).state.theme;if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');}}}catch(e){}})();
`;
