import {
  ApiError,
  fetchEvolutionChain,
  fetchPokemonByIds,
  fetchPokemonByQuery,
  fetchPokemonByType,
  fetchPokemonDetail,
  fetchPokemonPage,
  fetchPokemonSpecies,
  fetchTypeRelations,
} from './api.js';
import { PAGE_SIZE, formatTypeLabel } from './constants.js';
import {
  MAX_TEAM_SIZE,
  appState,
  clearCompare,
  clearTeam,
  getCompareCount,
  getCompareIds,
  getFavoriteIds,
  getFavoritesCount,
  getPokemonFromState,
  getTeamCount,
  getTeamIds,
  isFavorite,
  isInCompare,
  isInTeam,
  rememberPokemons,
  setCatalogItems,
  toggleCompareMember,
  toggleFavorite,
  toggleTeamMember,
} from './state.js';
import { initTheme } from './theme.js';
import {
  announcePolite,
  closeAccessibleDialog,
  hideEmptyState,
  hideErrorState,
  initDialogAccessibility,
  removeCardFromGrid,
  renderCompareModal,
  renderDialogDetails,
  renderPokemonGrid,
  renderSkeletons,
  renderTeamModal,
  renderTypeFilters,
  setLoadingState,
  showEmptyState,
  showErrorState,
  syncCardActionStates,
  updateActiveTypeFilter,
  updateCompareBar,
  updateHeaderCounters,
} from './ui.js';

const elements = {
  themeToggle: document.getElementById('theme-toggle'),
  teamOpenBtn: document.getElementById('team-open-btn'),
  teamCount: document.getElementById('team-count'),
  compareOpenBtn: document.getElementById('compare-open-btn'),
  compareCount: document.getElementById('compare-count'),
  favoritesToggle: document.getElementById('favorites-toggle'),
  favoritesCount: document.getElementById('favorites-count'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('pokemon-search'),
  searchClearBtn: document.getElementById('search-clear'),
  resetFiltersBtn: document.getElementById('reset-filters'),
  typeFilters: document.getElementById('type-filters'),
  compareBar: document.getElementById('compare-bar'),
  compareBarText: document.getElementById('compare-bar-text'),
  compareBarOpenBtn: document.getElementById('compare-bar-open'),
  compareBarClearBtn: document.getElementById('compare-bar-clear'),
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
  teamDialog: document.getElementById('team-dialog'),
  teamDialogSubtitle: document.getElementById('team-dialog-subtitle'),
  teamClearBtn: document.getElementById('team-clear-btn'),
  teamCloseBtn: document.getElementById('team-close-btn'),
  teamDialogContent: document.getElementById('team-dialog-content'),
  compareDialog: document.getElementById('compare-dialog'),
  compareDialogSubtitle: document.getElementById('compare-dialog-subtitle'),
  compareClearBtn: document.getElementById('compare-clear-btn'),
  compareCloseBtn: document.getElementById('compare-close-btn'),
  compareDialogContent: document.getElementById('compare-dialog-content'),
};

let catalogAbortController = null;
let speciesAbortController = null;
let teamAbortController = null;
let compareAbortController = null;
let lastLoadedDetails = {
  pokemonId: null,
  species: null,
  speciesError: false,
  evolutionChain: null,
  evolutionError: false,
};

const createFreshCatalogSignal = () => {
  catalogAbortController?.abort();
  catalogAbortController = new AbortController();
  return catalogAbortController.signal;
};

const resolvePokemonsByIds = async (ids, { signal } = {}) => {
  const missingIds = ids.filter((id) => !getPokemonFromState(id));
  if (missingIds.length > 0) {
    const { items } = await fetchPokemonByIds(missingIds, { signal });
    rememberPokemons(items);
  }
  return ids.map((id) => getPokemonFromState(id)).filter(Boolean);
};

const syncCompareBanner = async () => {
  const ids = getCompareIds();
  if (ids.length === 0) {
    updateCompareBar(elements, []);
    return;
  }

  const cached = ids.map((id) => getPokemonFromState(id)).filter(Boolean);
  if (cached.length === ids.length) {
    updateCompareBar(elements, cached);
    return;
  }

  try {
    const resolved = await resolvePokemonsByIds(ids);
    updateCompareBar(elements, resolved);
  } catch {
    updateCompareBar(elements, cached);
  }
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

  updateHeaderCounters(elements, {
    favoritesCount: getFavoritesCount(),
    isFavoritesActive: appState.mode === 'favorites',
    teamCount: getTeamCount(),
    compareCount: getCompareCount(),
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

  elements.resultsSummary.textContent = isNotFound
    ? 'Nenhum resultado encontrado'
    : 'Erro ao carregar dados';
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
      isInTeamFn: isInTeam,
      isInCompareFn: isInCompare,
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
      isInTeamFn: isInTeam,
      isInCompareFn: isInCompare,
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
      isInTeamFn: isInTeam,
      isInCompareFn: isInCompare,
      startIndex: 0,
    });

    updateSummaryCopy('Resultado da busca', `1 Pokémon encontrado para "${query}"`, true);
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
      isInTeamFn: isInTeam,
      isInCompareFn: isInCompare,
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

const refreshOpenPokemonDialog = () => {
  if (!elements.dialog.open || !appState.activeDialogPokemonId) return;
  const pokemon = getPokemonFromState(appState.activeDialogPokemonId);
  if (!pokemon) return;

  const sameDetails = lastLoadedDetails.pokemonId === pokemon.id;
  renderDialogDetails(elements, pokemon, {
    isFav: isFavorite(pokemon.id),
    inTeam: isInTeam(pokemon.id),
    inCompare: isInCompare(pokemon.id),
    species: sameDetails ? lastLoadedDetails.species : null,
    speciesLoading: !sameDetails,
    speciesError: sameDetails ? lastLoadedDetails.speciesError : false,
    evolutionChain: sameDetails ? lastLoadedDetails.evolutionChain : null,
    evolutionLoading: !sameDetails,
    evolutionError: sameDetails ? lastLoadedDetails.evolutionError : false,
  });
};

const handleToggleFavorite = (pokemonId) => {
  const pokemon = getPokemonFromState(pokemonId);
  const nowFav = toggleFavorite(pokemonId);
  const pokemonLabel = pokemon ? pokemon.displayName : `Pokémon #${pokemonId}`;

  syncCardActionStates(elements.grid, pokemonId, { isFav: nowFav });
  syncFilterControlsUi();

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

const handleToggleTeam = (pokemonId) => {
  const pokemon = getPokemonFromState(pokemonId);
  const pokemonLabel = pokemon ? pokemon.displayName : `Pokémon #${pokemonId}`;
  const result = toggleTeamMember(pokemonId);

  if (result.status === 'full') {
    announcePolite(
      elements.liveStatus,
      `Seu time já possui ${MAX_TEAM_SIZE} Pokémon. Abra Meu Time para remover um integrante antes de adicionar ${pokemonLabel}.`,
    );
    openTeamModal();
    return;
  }

  syncCardActionStates(elements.grid, pokemonId, { inTeam: result.inTeam });
  syncFilterControlsUi();
  refreshOpenPokemonDialog();

  announcePolite(
    elements.liveStatus,
    result.inTeam
      ? `${pokemonLabel} adicionado ao time (${result.count} de ${MAX_TEAM_SIZE}).`
      : `${pokemonLabel} removido do time (${result.count} de ${MAX_TEAM_SIZE}).`,
  );

  if (elements.teamDialog.open) {
    openTeamModal({ keepOpen: true });
  }
};

const handleToggleCompare = (pokemonId) => {
  const pokemon = getPokemonFromState(pokemonId);
  const pokemonLabel = pokemon ? pokemon.displayName : `Pokémon #${pokemonId}`;
  const result = toggleCompareMember(pokemonId);

  if (result.replacedId !== null) {
    syncCardActionStates(elements.grid, result.replacedId, { inCompare: false });
  }

  syncCardActionStates(elements.grid, pokemonId, { inCompare: result.selected });
  syncFilterControlsUi();
  refreshOpenPokemonDialog();
  syncCompareBanner();

  if (result.selected && result.count === 2) {
    announcePolite(
      elements.liveStatus,
      `${pokemonLabel} selecionado para comparação (2 de 2). Use o botão Comparar agora para abrir a análise lado a lado.`,
    );
  } else if (result.selected) {
    announcePolite(
      elements.liveStatus,
      `${pokemonLabel} selecionado para comparação (1 de 2). Escolha mais 1 Pokémon.`,
    );
  } else {
    announcePolite(elements.liveStatus, `${pokemonLabel} removido da comparação.`);
  }

  if (elements.compareDialog.open) {
    openCompareModal({ keepOpen: true });
  }
};

const openPokemonModal = async (pokemonIdentifier) => {
  let pokemon = getPokemonFromState(pokemonIdentifier);
  if (!pokemon) {
    try {
      pokemon = await fetchPokemonDetail(pokemonIdentifier);
      rememberPokemons([pokemon]);
    } catch {
      return;
    }
  }
  if (!pokemon) return;

  speciesAbortController?.abort();
  speciesAbortController = new AbortController();
  const { signal } = speciesAbortController;

  appState.activeDialogPokemonId = pokemon.id;
  lastLoadedDetails = {
    pokemonId: null,
    species: null,
    speciesError: false,
    evolutionChain: null,
    evolutionError: false,
  };

  renderDialogDetails(elements, pokemon, {
    isFav: isFavorite(pokemon.id),
    inTeam: isInTeam(pokemon.id),
    inCompare: isInCompare(pokemon.id),
    speciesLoading: true,
    evolutionLoading: true,
  });

  if (!elements.dialog.open) {
    elements.dialog.showModal();
  } else {
    elements.dialog.scrollTop = 0;
  }

  let species = null;
  let speciesError = false;

  try {
    species = await fetchPokemonSpecies(pokemon, { signal });
    if (signal.aborted || appState.activeDialogPokemonId !== pokemon.id) return;

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      inTeam: isInTeam(pokemon.id),
      inCompare: isInCompare(pokemon.id),
      species,
      speciesLoading: false,
      evolutionLoading: Boolean(species.evolutionChainUrl),
    });
  } catch (error) {
    if (error?.name === 'AbortError' || appState.activeDialogPokemonId !== pokemon.id) return;
    speciesError = true;
    lastLoadedDetails = {
      pokemonId: pokemon.id,
      species: null,
      speciesError: true,
      evolutionChain: null,
      evolutionError: true,
    };

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      inTeam: isInTeam(pokemon.id),
      inCompare: isInCompare(pokemon.id),
      speciesLoading: false,
      speciesError: true,
      evolutionLoading: false,
      evolutionError: true,
    });
    return;
  }

  try {
    const evolutionChain = await fetchEvolutionChain(species.evolutionChainUrl, { signal });
    if (signal.aborted || appState.activeDialogPokemonId !== pokemon.id) return;

    lastLoadedDetails = {
      pokemonId: pokemon.id,
      species,
      speciesError,
      evolutionChain,
      evolutionError: false,
    };

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      inTeam: isInTeam(pokemon.id),
      inCompare: isInCompare(pokemon.id),
      species,
      speciesLoading: false,
      evolutionChain,
      evolutionLoading: false,
    });
  } catch (error) {
    if (error?.name === 'AbortError' || appState.activeDialogPokemonId !== pokemon.id) return;

    lastLoadedDetails = {
      pokemonId: pokemon.id,
      species,
      speciesError,
      evolutionChain: null,
      evolutionError: true,
    };

    renderDialogDetails(elements, pokemon, {
      isFav: isFavorite(pokemon.id),
      inTeam: isInTeam(pokemon.id),
      inCompare: isInCompare(pokemon.id),
      species,
      speciesLoading: false,
      evolutionLoading: false,
      evolutionError: true,
    });
  }
};

const openTeamModal = async ({ keepOpen = false } = {}) => {
  teamAbortController?.abort();
  teamAbortController = new AbortController();
  const { signal } = teamAbortController;

  const teamIds = getTeamIds();
  const initialCached = teamIds.map((id) => getPokemonFromState(id)).filter(Boolean);

  renderTeamModal(elements, {
    teamPokemons: initialCached,
    loading: teamIds.length > 0,
  });

  if (!keepOpen && !elements.teamDialog.open) {
    elements.teamDialog.showModal();
  }

  if (teamIds.length === 0) return;

  try {
    const teamPokemons = await resolvePokemonsByIds(teamIds, { signal });
    if (signal.aborted) return;

    renderTeamModal(elements, { teamPokemons, loading: true });

    const types = teamPokemons.flatMap((pokemon) => pokemon.types);
    const relationsMap = await fetchTypeRelations(types, { signal });
    if (signal.aborted) return;

    renderTeamModal(elements, { teamPokemons, relationsMap, loading: false });
  } catch (error) {
    if (error?.name === 'AbortError') return;
    const fallbackPokemons = teamIds.map((id) => getPokemonFromState(id)).filter(Boolean);
    renderTeamModal(elements, {
      teamPokemons: fallbackPokemons,
      loading: false,
      error: error?.message || 'Falha ao consultar relações de tipos na PokeAPI.',
    });
  }
};

const openCompareModal = async ({ keepOpen = false } = {}) => {
  compareAbortController?.abort();
  compareAbortController = new AbortController();
  const { signal } = compareAbortController;

  const compareIds = getCompareIds();
  const initialCached = compareIds.map((id) => getPokemonFromState(id)).filter(Boolean);

  renderCompareModal(elements, {
    comparePokemons: initialCached,
    loading: compareIds.length > 0,
  });

  if (!keepOpen && !elements.compareDialog.open) {
    elements.compareDialog.showModal();
  }

  if (compareIds.length === 0) return;

  try {
    const comparePokemons = await resolvePokemonsByIds(compareIds, { signal });
    if (signal.aborted) return;

    updateCompareBar(elements, comparePokemons);

    if (comparePokemons.length < 2) {
      renderCompareModal(elements, { comparePokemons, loading: false });
      return;
    }

    renderCompareModal(elements, { comparePokemons, loading: true });

    const types = comparePokemons.flatMap((pokemon) => pokemon.types);
    const relationsMap = await fetchTypeRelations(types, { signal });
    if (signal.aborted) return;

    renderCompareModal(elements, { comparePokemons, relationsMap, loading: false });
  } catch (error) {
    if (error?.name === 'AbortError') return;
    const fallbackPokemons = compareIds.map((id) => getPokemonFromState(id)).filter(Boolean);
    renderCompareModal(elements, {
      comparePokemons: fallbackPokemons,
      loading: false,
      error: error?.message || 'Falha ao consultar relações de tipos na PokeAPI.',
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
  initDialogAccessibility(elements.teamDialog, elements.teamCloseBtn);
  initDialogAccessibility(elements.compareDialog, elements.compareCloseBtn);

  elements.dialog.addEventListener('close', () => {
    speciesAbortController?.abort();
    appState.activeDialogPokemonId = null;
  });

  elements.teamDialog.addEventListener('close', () => {
    teamAbortController?.abort();
  });

  elements.compareDialog.addEventListener('close', () => {
    compareAbortController?.abort();
  });

  elements.dialogFavoriteBtn.addEventListener('click', () => {
    const pokemonId = elements.dialogFavoriteBtn.dataset.pokemonId;
    if (pokemonId) handleToggleFavorite(pokemonId);
  });

  elements.dialogContent.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-dialog-action]');
    if (!btn) return;
    const { dialogAction, pokemonId } = btn.dataset;
    if (!pokemonId) return;

    if (dialogAction === 'team') {
      handleToggleTeam(pokemonId);
    } else if (dialogAction === 'compare') {
      handleToggleCompare(pokemonId);
    } else if (dialogAction === 'open-pokemon') {
      openPokemonModal(pokemonId);
    }
  });

  elements.teamOpenBtn.addEventListener('click', () => openTeamModal());
  elements.compareOpenBtn.addEventListener('click', () => openCompareModal());
  elements.compareBarOpenBtn.addEventListener('click', () => openCompareModal());

  elements.teamClearBtn.addEventListener('click', () => {
    const previousIds = getTeamIds();
    clearTeam();
    for (const id of previousIds) {
      syncCardActionStates(elements.grid, id, { inTeam: false });
    }
    syncFilterControlsUi();
    openTeamModal({ keepOpen: true });
    announcePolite(elements.liveStatus, 'Todos os Pokémon foram removidos do time.');
  });

  const handleClearCompareAll = () => {
    const previousIds = getCompareIds();
    clearCompare();
    for (const id of previousIds) {
      syncCardActionStates(elements.grid, id, { inCompare: false });
    }
    syncFilterControlsUi();
    updateCompareBar(elements, []);
    if (elements.compareDialog.open) {
      openCompareModal({ keepOpen: true });
    }
    announcePolite(elements.liveStatus, 'Seleção de comparação limpa.');
  };

  elements.compareClearBtn.addEventListener('click', handleClearCompareAll);
  elements.compareBarClearBtn.addEventListener('click', handleClearCompareAll);

  elements.teamDialogContent.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-team-action]');
    if (!btn) return;
    const { teamAction, pokemonId } = btn.dataset;

    if (teamAction === 'remove' && pokemonId) {
      handleToggleTeam(pokemonId);
    } else if (teamAction === 'details' && pokemonId) {
      await closeAccessibleDialog(elements.teamDialog);
      openPokemonModal(pokemonId);
    } else if (teamAction === 'retry') {
      openTeamModal({ keepOpen: true });
    }
  });

  elements.compareDialogContent.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-compare-action]');
    if (!btn) return;
    const { compareAction, pokemonId } = btn.dataset;
    if (compareAction === 'remove' && pokemonId) {
      handleToggleCompare(pokemonId);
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
    } else if (action === 'team') {
      handleToggleTeam(pokemonId);
    } else if (action === 'compare') {
      handleToggleCompare(pokemonId);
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
  syncCompareBanner();
  loadAllCatalog({ append: false });
};

bootstrap();
