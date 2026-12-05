import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ThemeProvider, alpha, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";

export type ColorPreference = "system" | "light" | "dark";
type ResolvedMode = "light" | "dark";

const STORAGE_KEY = "growflow-color-mode";
const ORDER: ColorPreference[] = ["system", "light", "dark"];

const readPreference = (): ColorPreference => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
  } catch {
    return "system";
  }
};

const systemMode = (): ResolvedMode =>
  window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";

export const buildTheme = (mode: ResolvedMode) => {
  const dark = mode === "dark";
  const paper = dark ? "#151c18" : "#ffffff";
  const background = dark ? "#0e1411" : "#f3f6f3";
  const line = dark ? "rgba(255,255,255,0.08)" : "rgba(14,20,17,0.12)";
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? "#4caf50" : "#2e7d32" },
      secondary: { main: dark ? "#ff9800" : "#e65100" },
      background: { default: background, paper },
      divider: line,
      ...(dark ? {} : { text: { primary: "#14201a", secondary: "#4a5a50" } }),
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      h4: { fontWeight: 700, letterSpacing: -0.5 },
      h5: { fontWeight: 700, letterSpacing: -0.3 },
      h6: { fontWeight: 600 },
      overline: { fontWeight: 700, letterSpacing: 1.2 },
    },
    components: {
      MuiCssBaseline: { styleOverrides: { body: { colorScheme: mode } } },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none", backgroundColor: paper, border: `1px solid ${line}` } },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none", backgroundColor: paper, border: `1px solid ${line}` } },
      },
      MuiAppBar: {
        styleOverrides: {
          root: { backgroundImage: "none", backgroundColor: dark ? background : paper, borderBottom: `1px solid ${line}`, color: dark ? "#fff" : "#14201a" },
        },
      },
      MuiButton: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, borderRadius: 10 } } },
      MuiChip: { styleOverrides: { root: { fontWeight: 500 } } },
      MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600 } } },
      MuiToggleButton: {
        styleOverrides: {
          root: { textTransform: "none", fontWeight: 600, "&.Mui-selected": { backgroundColor: alpha(dark ? "#4caf50" : "#2e7d32", 0.16) } },
        },
      },
    },
  });
};

interface ColorModeValue {
  preference: ColorPreference;
  resolved: ResolvedMode;
  setPreference: (value: ColorPreference) => void;
  cycle: () => void;
}

const ColorModeContext = createContext<ColorModeValue>({
  preference: "system",
  resolved: "dark",
  setPreference: () => undefined,
  cycle: () => undefined,
});

export const useColorMode = () => useContext(ColorModeContext);

export const ColorModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<ColorPreference>(readPreference);
  const [system, setSystem] = useState<ResolvedMode>(systemMode);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!query) return;
    const onChange = () => setSystem(query.matches ? "dark" : "light");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const resolved = preference === "system" ? system : preference;
  const theme = useMemo(() => buildTheme(resolved), [resolved]);
  const value = useMemo<ColorModeValue>(() => {
    const setPreference = (next: ColorPreference) => {
      setPreferenceState(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Preference just won't persist.
      }
    };
    return {
      preference,
      resolved,
      setPreference,
      cycle: () => setPreference(ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length]),
    };
  }, [preference, resolved]);

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
};
