const FAVORITES_STORAGE_KEY = 'pokedex-explorer-favorites';
const TEAM_STORAGE_KEY = 'pokedex-explorer-team';
const COMPARE_STORAGE_KEY = 'pokedex-explorer-compare';

export const MAX_TEAM_SIZE = 6;
export const MAX_COMPARE_SIZE = 2;

const loadIdArrayFromStorage = (key, maxItems = Infinity) => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = [];
    for (const value of parsed) {
      const id = Number(value);
      if (Number.isInteger(id) && id > 0 && !unique.includes(id)) {
        unique.push(id);
        if (unique.length >= maxItems) break;
      }
    }
    return unique;
  } catch {
    return [];
  }
};

const saveIdArrayToStorage = (key, ids) => {
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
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
  isLoading: false,
  items: [],
  itemsById: new Map(),
  favorites: new Set(loadIdArrayFromStorage(FAVORITES_STORAGE_KEY)),
  team: loadIdArrayFromStorage(TEAM_STORAGE_KEY, MAX_TEAM_SIZE),
  compare: loadIdArrayFromStorage(COMPARE_STORAGE_KEY, MAX_COMPARE_SIZE),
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

export const rememberPokemons = (items) => {
  for (const pokemon of items) {
    appState.itemsById.set(pokemon.id, pokemon);
  }
};

export const getPokemonFromState = (id) => appState.itemsById.get(Number(id)) ?? null;

/* Favoritos */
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

  saveIdArrayToStorage(FAVORITES_STORAGE_KEY, appState.favorites);
  return !currentlyFavorite;
};

/* Construtor de Time (até 6 Pokémon) */
export const isInTeam = (id) => appState.team.includes(Number(id));
export const getTeamIds = () => [...appState.team];
export const getTeamCount = () => appState.team.length;

export const toggleTeamMember = (id) => {
  const numericId = Number(id);
  const existingIndex = appState.team.indexOf(numericId);

  if (existingIndex !== -1) {
    appState.team.splice(existingIndex, 1);
    saveIdArrayToStorage(TEAM_STORAGE_KEY, appState.team);
    return { status: 'removed', inTeam: false, count: appState.team.length };
  }

  if (appState.team.length >= MAX_TEAM_SIZE) {
    return { status: 'full', inTeam: false, count: appState.team.length };
  }

  appState.team.push(numericId);
  saveIdArrayToStorage(TEAM_STORAGE_KEY, appState.team);
  return { status: 'added', inTeam: true, count: appState.team.length };
};

export const clearTeam = () => {
  appState.team = [];
  saveIdArrayToStorage(TEAM_STORAGE_KEY, appState.team);
};

/* Comparador Lado a Lado (até 2 Pokémon) */
export const isInCompare = (id) => appState.compare.includes(Number(id));
export const getCompareIds = () => [...appState.compare];
export const getCompareCount = () => appState.compare.length;

export const toggleCompareMember = (id) => {
  const numericId = Number(id);
  const existingIndex = appState.compare.indexOf(numericId);

  if (existingIndex !== -1) {
    appState.compare.splice(existingIndex, 1);
    saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
    return { status: 'removed', selected: false, replacedId: null, count: appState.compare.length };
  }

  let replacedId = null;
  if (appState.compare.length >= MAX_COMPARE_SIZE) {
    replacedId = appState.compare.shift();
  }

  appState.compare.push(numericId);
  saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
  return { status: 'added', selected: true, replacedId, count: appState.compare.length };
};

export const clearCompare = () => {
  appState.compare = [];
  saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
};

export const setCompareSlot = (slotIndex, pokemonId) => {
  const numericId = Number(pokemonId);
  if (!Number.isInteger(numericId) || numericId <= 0) return [...appState.compare];

  const next = [...appState.compare];
  const otherSlot = slotIndex === 0 ? 1 : 0;

  // Se o Pokémon escolhido já estiver no outro slot, troca as posições
  if (next[otherSlot] === numericId && next[slotIndex]) {
    const temp = next[slotIndex];
    next[slotIndex] = numericId;
    next[otherSlot] = temp;
  } else {
    next[slotIndex] = numericId;
  }

  appState.compare = next.filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_COMPARE_SIZE);
  saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
  return [...appState.compare];
};

export const swapCompareSlots = () => {
  if (appState.compare.length < 2) return [...appState.compare];
  appState.compare = [appState.compare[1], appState.compare[0]];
  saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
  return [...appState.compare];
};

export const setComparePair = (idA, idB) => {
  const pair = [Number(idA), Number(idB)].filter((id) => Number.isInteger(id) && id > 0);
  appState.compare = [...new Set(pair)].slice(0, MAX_COMPARE_SIZE);
  saveIdArrayToStorage(COMPARE_STORAGE_KEY, appState.compare);
  return [...appState.compare];
};
