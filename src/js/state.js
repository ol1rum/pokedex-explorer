const FAVORITES_STORAGE_KEY = 'pokedex-explorer-favorites';

const loadFavoritesFromStorage = () => {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0));
  } catch {
    return new Set();
  }
};

const saveFavoritesToStorage = (favoritesSet) => {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favoritesSet]));
  } catch {
    // Continua operando em memória caso o armazenamento esteja bloqueado.
  }
};

export const appState = {
  mode: 'all', // 'all' | 'type' | 'search' | 'favorites'
  activeType: 'all',
  searchQuery: '',
  offset: 0,
  total: 0,
  hasMore: false,
  items: [],
  itemsById: new Map(),
  favorites: loadFavoritesFromStorage(),
  activeDialogPokemonId: null,
  lastAction: null,
};

export const setCatalogItems = (items, { append = false, total = 0, hasMore = false } = {}) => {
  if (append) {
    const existingIds = new Set(appState.items.map((item) => item.id));
    const freshItems = items.filter((item) => !existingIds.has(item.id));
    appState.items = [...appState.items, ...freshItems];
  } else {
    appState.items = [...items];
  }

  for (const pokemon of items) {
    appState.itemsById.set(pokemon.id, pokemon);
  }

  appState.total = total;
  appState.hasMore = hasMore;
};

export const getPokemonFromState = (id) => appState.itemsById.get(Number(id)) ?? null;

export const isFavorite = (id) => appState.favorites.has(Number(id));

export const getFavoriteIds = () => [...appState.favorites];

export const getFavoritesCount = () => appState.favorites.size;

export const toggleFavorite = (id) => {
  const numericId = Number(id);
  const currentlyFavorite = appState.favorites.has(numericId);

  if (currentlyFavorite) {
    appState.favorites.delete(numericId);
  } else {
    appState.favorites.add(numericId);
  }

  saveFavoritesToStorage(appState.favorites);
  return !currentlyFavorite;
};
