import {
  ApiError,
  fetchPokemonByIds,
  fetchPokemonByQuery,
  fetchPokemonByType,
  fetchPokemonPage,
  fetchPokemonSpecies,
} from './api.js';
import { PAGE_SIZE, formatTypeLabel } from './constants.js';
import {
  appState,
  getFavoriteIds,
  getFavoritesCount,
  getPokemonFromState,
  isFavorite,
  setCatalogItems,
  toggleFavorite,
} from './state.js';
import { initTheme } from './theme.js';
import {
  announcePolite,
  hideEmptyState,
  hideErrorState,
  initDialogAccessibility,
  removeCardFromGrid,
  renderDialogDetails,
  renderPokemonGrid,
  renderSkeletons,
  renderTypeFilters,
  setLoadingState,
  showEmptyState,
  showErrorState,
  syncCardFavoriteState,
  updateActiveTypeFilter,
  updateFavoritesHeader,
} from './ui.js';

const elements = {
  themeToggle: document.getElementById('theme-toggle'),
  favoritesToggle: document.getElementById('favorites-toggle'),
  favoritesCount: document.getElementById('favorites-count'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('pokemon-search'),
  searchClearBtn: document.getElementById('search-clear'),
  resetFiltersBtn: document.getElementById('reset-filters'),
  typeFilters: document.getElementById('type-filters'),
  catalogHeading: document.getElementById('catalog-heading'),
  resultsSummary: document.getElementById('results-summary'),
  liveStatus: document.getElementById('live-status'),
  loadingBar: document.getElementById('loading-bar'),
  errorBanner: document.getElementById('error-banner'),
  errorTitle: document.getElementById('error-title'),
  errorMessage: document.getElementById('error-message'),
  errorRetryBtn: document.getElementById('error-retry'),
  errorResetBtn: document.getElementById('error-reset'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyMessage: document.getElementById('empty-message'),
  emptyBackBtn: document.getElementById('empty-back'),
  grid: document.getElementById('pokemon-grid'),
  paginationBar: document.getElementById('pagination-bar'),
  loadMoreBtn: document.getElementById('load-more-btn'),
  loadMoreText: document.getElementById('load-more-text'),
  dialog: document.getElementById('pokemon-dialog'),
  dialogNumber: document.getElementById('dialog-number'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogFavoriteBtn: document.getElementById('dialog-favorite-btn'),
  dialogCloseBtn: document.getElementById('dialog-close-btn'),
  dialogContent: document.getElementById('dialog-content'),
};

let catalogAbortController = null;
let speciesAbortController = null;

const createFreshCatalogSignal = () => {
  catalogAbortController?.abort();
  catalogAbortController = new AbortController();
  return catalogAbortController.signal;
};

const syncFilterControlsUi = () => {
  const hasSearch = elements.searchInput.value.trim().length > 0 || appState.mode === 'search';
  const hasActiveFilter = appState.mode !== 'all' || appState.activeType !== 'all';

  elements.searchClearBtn.hidden = !hasSearch;
  elements.resetFiltersBtn.hidden = !hasActiveFilter;

  updateActiveTypeFilter(
    elements.typeFilters,
    appState.mode === 'type' ? appState.activeType : appState.mode === 'all' ? 'all' : '',
  );

  updateFavoritesHeader(elements, {
    count: getFavoritesCount(),
    isActive: appState.mode === 'favorites',
  });
};

const updateSummaryCopy = (headingText, summaryText, announce = false) => {
  elements.catalogHeading.textContent = headingText;
  elements.resultsSummary.textContent = summaryText;

  if (announce) {
    announcePolite(elements.liveStatus, `${headingText}. ${summaryText}`);
  }
};

const handleCatalogError = (error, { isAppend = false, contextQuery = '' } = {}) => {
  if (error?.name === 'AbortError') return;

  if (!isAppend) {
    elements.grid.replaceChildren();
    elements.paginationBar.hidden = true;
  }

  const isNotFound = error instanceof ApiError && error.code === 'NOT_FOUND';
  const title = isNotFound
    ? `Pokémon "${contextQuery}" não encontrado`
    : 'Falha ao consultar a PokeAPI';

  const message = isNotFound
    ? 'Verifique a grafia em inglês (ex.: pikachu, mr-mime) ou busque pelo número da Pokédex (ex.: 25).'
    : error?.message || 'Ocorreu um erro inesperado ao carregar os dados.';

  showErrorState(elements, {
    title,
    message,
    showRetry: !isNotFound,
    showReset: true,
  });

  elements.resultsSummary.textContent = isNotFound ? 'Nenhum resultado encontrado' : 'Erro ao carregar dados';
};

const loadAllCatalog = async ({ append = false } = {}) => {
  const signal = createFreshCatalogSignal();
  const nextOffset = append ? appState.offset : 0;

  appState.mode = 'all';
  appState.activeType = 'all';
  appState.searchQuery = '';
  appState.lastAction = () => loadAllCatalog({ append });

  syncFilterControlsUi();
  hideErrorState(elements);
  hideEmptyState(elements);
  setLoadingState(elements, { loading: true, append });

  if (!append) {
    renderSkeletons(elements.grid, 8);
    elements.paginationBar.hidden = true;
    updateSummaryCopy('Catálogo de Pokémon', 'Carregando catálogo...');
  }

  try {
    const startIndex = append ? appState.items.length : 0;
    const { items, total, hasMore } = await fetchPokemonPage({
      limit: PAGE_SIZE,
      offset: nextOffset,
      signal,
    });

    appState.offset = nextOffset + PAGE_SIZE;
    setCatalogItems(items, { append, total, hasMore });

    renderPokemonGrid(elements.grid, items, {
      append,
      isFavoriteFn: isFavorite,
      startIndex,
    });

    elements.paginationBar.hidden = !hasMore;
    updateSummaryCopy(
      'Catálogo de Pokémon',
      `Exibindo ${appState.items.length} de ${total} Pokémon`,
      append,
    );
  } catch (error) {
    handleCatalogError(error, { isAppend: append });
  } finally {
    if (!signal.aborted) {
      setLoadingState(elements, { loading: false, append });
    }
  }
};

const loadByType = async (type, { append = false } = {}) => {
  if (type === 'all') {
    elements.searchInput.value = '';
    await loadAllCatalog({ append: false });
    return;
  }

  const signal = createFreshCatalogSignal();
  const nextOffset = append ? appState.offset : 0;
  const typeLabel = formatTypeLabel(type);

  appState.mode = 'type';
  appState.activeType = type;
  appState.searchQuery = '';
  elements.searchInput.value = '';
  appState.lastAction = () => loadByType(type, { append });

  syncFilterControlsUi();
  hideErrorState(elements);
  hideEmptyState(elements);
  setLoadingState(elements, { loading: true, append });

  if (!append) {
    renderSkeletons(elements.grid, 8);
    elements.paginationBar.hidden = true;
    updateSummaryCopy(`Pokémon do tipo ${typeLabel}`, 'Filtrando catálogo...');
  }

  try {
    const startIndex = append ? appState.items.length : 0;
    const { items, total, hasMore } = await fetchPokemonByType(type, {
      limit: PAGE_SIZE,
      offset: nextOffset,
      signal,
    });

    appState.offset = nextOffset + PAGE_SIZE;
    setCatalogItems(items, { append, total, hasMore });

    renderPokemonGrid(elements.grid, items, {
      append,
      isFavoriteFn: isFavorite,
      startIndex,
    });

    elements.paginationBar.hidden = !hasMore;
    updateSummaryCopy(
      `Pokémon do tipo ${typeLabel}`,
      `Exibindo ${appState.items.length} de ${total} Pokémon encontrados`,
      true,
    );
  } catch (error) {
    handleCatalogError(error, { isAppend: append });
  } finally {
    if (!signal.aborted) {
      setLoadingState(elements, { loading: false, append });
    }
  }
};

const runSearch = async (rawQuery) => {
  const query = rawQuery.trim();
  if (!query) {
    await loadAllCatalog({ append: false });
    return;
  }

  const signal = createFreshCatalogSignal();

  appState.mode = 'search';
  appState.activeType = 'all';
  appState.searchQuery = query;
  appState.offset = 0;
  appState.lastAction = () => runSearch(query);

  syncFilterControlsUi();
  hideErrorState(elements);
  hideEmptyState(elements);
  setLoadingState(elements, { loading: true, append: false });
  renderSkeletons(elements.grid, 1);
  elements.paginationBar.hidden = true;
  updateSummaryCopy('Resultado da busca', `Buscando "${query}"...`);

  try {
    const { items, total, hasMore } = await fetchPokemonByQuery(query, { signal });
    setCatalogItems(items, { append: false, total, hasMore });

    renderPokemonGrid(elements.grid, items, {
      append: false,
      isFavoriteFn: isFavorite,
      startIndex: 0,
    });

    updateSummaryCopy(
      'Resultado da busca',
      `1 Pokémon encontrado para "${query}"`,
      true,
    );
  } catch (error) {
    handleCatalogError(error, { isAppend: false, contextQuery: query });
  } finally {
    if (!signal.aborted) {
      setLoadingState(elements, { loading: false, append: false });
    }
  }
};

const loadFavoritesView = async () => {
  const signal = createFreshCatalogSignal();
  const favIds = getFavoriteIds();

  appState.mode = 'favorites';
  appState.activeType = 'all';
  appState.searchQuery = '';
  appState.offset = 0;
  elements.searchInput.value = '';
  appState.lastAction = () => loadFavoritesView();

  syncFilterControlsUi();
  hideErrorState(elements);
  elements.paginationBar.hidden = true;

  if (favIds.length === 0) {
    elements.grid.replaceChildren();
    setLoadingState(elements, { loading: false, append: false });
    showEmptyState(elements, {
      title: 'Nenhum favorito salvo ainda',
      message: 'Clique no botão de coração em qualquer Pokémon para adicioná-lo à sua coleção pessoal.',
    });
    updateSummaryCopy('Meus Favoritos', '0 Pokémon salvos', true);
    return;
  }

  hideEmptyState(elements);
  setLoadingState(elements, { loading: true, append: false });
  renderSkeletons(elements.grid, Math.min(favIds.length, 8));
  updateSummaryCopy('Meus Favoritos', 'Carregando sua coleção...');

  try {
    const { items, total } = await fetchPokemonByIds(favIds, { signal });
    setCatalogItems(items, { append: false, total, hasMore: false });

    renderPokemonGrid(elements.grid, items, {
      append: false,
      isFavoriteFn: isFavorite,
      startIndex: 0,
    });

    const label = total === 1 ? '1 Pokémon salvo' : `${total} Pokémon salvos`;
    updateSummaryCopy('Meus Favoritos', label, true);
  } catch (error) {
    handleCatalogError(error, { isAppend: false });
  } finally {
    if (!signal.aborted) {
      setLoadingState(elements, { loading: false, append: false });
    }
  }
};

const handleToggleFavorite = (pokemonId) => {
  const pokemon = getPokemonFromState(pokemonId);
  const nowFav = toggleFavorite(pokemonId);
  const pokemonLabel = pokemon ? pokemon.displayName : `Pokémon #${pokemonId}`;

  syncCardFavoriteState(elements.grid, pokemonId, nowFav);
  updateFavoritesHeader(elements, {
    count: getFavoritesCount(),
    isActive: appState.mode === 'favorites',
  });

  if (appState.activeDialogPokemonId === Number(pokemonId)) {
    elements.dialogFavoriteBtn.setAttribute('aria-pressed', String(nowFav));
  }

  if (appState.mode === 'favorites' && !nowFav) {
    removeCardFromGrid(elements.grid, pokemonId);
    appState.items = appState.items.filter((item) => item.id !== Number(pokemonId));
    const remaining = appState.items.length;

    if (remaining === 0) {
      showEmptyState(elements, {
        title: 'Nenhum favorito salvo ainda',
        message: 'Clique no botão de coração em qualquer Pokémon para adicioná-lo à sua coleção pessoal.',
      });
      updateSummaryCopy('Meus Favoritos', '0 Pokémon salvos');
    } else {
      const label = remaining === 1 ? '1 Pokémon salvo' : `${remaining} Pokémon salvos`;
      updateSummaryCopy('Meus Favoritos', label);
    }
  }

  announcePolite(
    elements.liveStatus,
    nowFav
      ? `${pokemonLabel} adicionado aos favoritos.`
      : `${pokemonLabel} removido dos favoritos.`,
  );
};

const openPokemonModal = async (pokemonId) => {
  const pokemon = getPokemonFromState(pokemonId);
  if (!pokemon) return;

  speciesAbortController?.abort();
  speciesAbortController = new AbortController();
  const { signal } = speciesAbortController;

  appState.activeDialogPokemonId = pokemon.id;

  renderDialogDetails(elements, pokemon, {
    isFav: isFavorite(pokemon.id),
    speciesLoading: true,
  });

  if (!elements.dialog.open) {
    elements.dialog.showModal();
  }

  try {
    const species = await fetchPokemonSpecies(pokemon, { signal });
    if (signal.aborted || appState.activeDialogPokemonId !== pokemon.id) return;

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      species,
      speciesLoading: false,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || appState.activeDialogPokemonId !== pokemon.id) return;

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      speciesLoading: false,
      speciesError: true,
    });
  }
};

const resetToFullCatalog = () => {
  elements.searchInput.value = '';
  loadAllCatalog({ append: false });
};

const bindEvents = () => {
  initTheme(elements.themeToggle, {
    onChange: (scheme) => {
      announcePolite(
        elements.liveStatus,
        scheme === 'dark' ? 'Tema escuro ativado.' : 'Tema claro ativado.',
      );
    },
  });

  initDialogAccessibility(elements.dialog, elements.dialogCloseBtn);

  elements.dialog.addEventListener('close', () => {
    speciesAbortController?.abort();
    appState.activeDialogPokemonId = null;
  });

  elements.dialogFavoriteBtn.addEventListener('click', () => {
    const pokemonId = elements.dialogFavoriteBtn.dataset.pokemonId;
    if (pokemonId) {
      handleToggleFavorite(pokemonId);
    }
  });

  elements.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch(elements.searchInput.value);
  });

  elements.searchInput.addEventListener('input', () => {
    const value = elements.searchInput.value.trim();
    elements.searchClearBtn.hidden = value.length === 0 && appState.mode !== 'search';

    if (value.length === 0 && appState.mode === 'search') {
      loadAllCatalog({ append: false });
    }
  });

  elements.searchClearBtn.addEventListener('click', () => {
    elements.searchInput.value = '';
    elements.searchInput.focus();
    loadAllCatalog({ append: false });
  });

  elements.resetFiltersBtn.addEventListener('click', resetToFullCatalog);
  elements.errorResetBtn.addEventListener('click', resetToFullCatalog);
  elements.emptyBackBtn.addEventListener('click', resetToFullCatalog);

  elements.errorRetryBtn.addEventListener('click', () => {
    if (typeof appState.lastAction === 'function') {
      appState.lastAction();
    } else {
      loadAllCatalog({ append: false });
    }
  });

  elements.favoritesToggle.addEventListener('click', () => {
    if (appState.mode === 'favorites') {
      loadAllCatalog({ append: false });
    } else {
      loadFavoritesView();
    }
  });

  elements.typeFilters.addEventListener('click', (event) => {
    const button = event.target.closest('.type-pill');
    if (!button) return;

    const selectedType = button.dataset.type;
    if (!selectedType) return;

    if (appState.mode === 'type' && appState.activeType === selectedType) {
      loadAllCatalog({ append: false });
      return;
    }

    loadByType(selectedType, { append: false });
  });

  elements.grid.addEventListener('click', (event) => {
    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;

    const { action, pokemonId } = actionButton.dataset;
    if (!pokemonId) return;

    if (action === 'favorite') {
      handleToggleFavorite(pokemonId);
    } else if (action === 'details') {
      openPokemonModal(pokemonId);
    }
  });

  elements.loadMoreBtn.addEventListener('click', () => {
    if (appState.mode === 'type') {
      loadByType(appState.activeType, { append: true });
    } else if (appState.mode === 'all') {
      loadAllCatalog({ append: true });
    }
  });
};

const bootstrap = () => {
  renderTypeFilters(elements.typeFilters, 'all');
  syncFilterControlsUi();
  bindEvents();
  loadAllCatalog({ append: false });
};

bootstrap();
