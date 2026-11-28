const STORAGE_KEY = 'color-scheme';
const darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

const getColorSchemeMeta = () => document.querySelector('meta[name="color-scheme"]');

const getSystemScheme = () => (darkMediaQuery.matches ? 'dark' : 'light');

const getStoredScheme = () => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
};

const setStoredScheme = (scheme) => {
  try {
    if (scheme === 'light' || scheme === 'dark') {
      localStorage.setItem(STORAGE_KEY, scheme);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Segue aplicando na sessão atual mesmo sem persistência disponível.
  }
};

const applyMetaScheme = (scheme) => {
  const meta = getColorSchemeMeta();
  if (!meta) return;
  meta.content = scheme === 'light' || scheme === 'dark' ? scheme : 'light dark';
};

export const toggleColorScheme = () => {
  const currentRendered = getStoredScheme() ?? getSystemScheme();
  const targetScheme = currentRendered === 'dark' ? 'light' : 'dark';

  if (targetScheme === getSystemScheme()) {
    setStoredScheme(null);
    applyMetaScheme(null);
  } else {
    setStoredScheme(targetScheme);
    applyMetaScheme(targetScheme);
  }

  return targetScheme;
};

export const initTheme = (toggleButton, { onChange } = {}) => {
  applyMetaScheme(getStoredScheme());

  toggleButton?.addEventListener('click', () => {
    const nextScheme = toggleColorScheme();
    onChange?.(nextScheme);
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    const syncedScheme = event.newValue === 'light' || event.newValue === 'dark' ? event.newValue : null;
    applyMetaScheme(syncedScheme);
  });
};
