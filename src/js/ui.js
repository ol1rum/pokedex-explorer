import {
  FALLBACK_IMAGE,
  MAX_BASE_STAT,
  POKEMON_TYPES,
  formatTypeLabel,
} from './constants.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const createEl = (tag, options = {}, ...children) => {
  const element = document.createElement(tag);

  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;

  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      if (value !== undefined && value !== null && value !== false) {
        element.setAttribute(key, value === true ? '' : String(value));
      }
    }
  }

  if (options.dataset) {
    for (const [key, value] of Object.entries(options.dataset)) {
      if (value !== undefined && value !== null) {
        element.dataset[key] = String(value);
      }
    }
  }

  for (const child of children) {
    if (child !== null && child !== undefined) {
      element.append(child);
    }
  }

  return element;
};

const createHeartSvg = () => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
  );
  svg.append(path);
  return svg;
};

const createTypeBadgeList = (types) => {
  const list = createEl('ul', {
    className: 'type-list',
    attrs: { role: 'list' },
  });

  for (const type of types) {
    const badge = createEl('li', {
      className: 'type-badge',
      text: formatTypeLabel(type),
      dataset: { type },
    });
    list.append(badge);
  }

  return list;
};

const createPokemonImage = (pokemon, { size, priority = 'default', lazy = false } = {}) => {
  const typesDescription = pokemon.types.map(formatTypeLabel).join(' e ');
  const img = createEl('img', {
    className: size === 164 ? 'pokemon-card__image' : '',
    attrs: {
      src: pokemon.image,
      alt: `${pokemon.displayName}, Pokémon número ${pokemon.formattedId}, tipo ${typesDescription}`,
      width: size,
      height: size,
      decoding: 'async',
    },
  });

  if (priority === 'high') {
    img.setAttribute('fetchpriority', 'high');
  } else if (lazy) {
    img.loading = 'lazy';
  }

  img.addEventListener('error', () => {
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = 'true';
    img.src = FALLBACK_IMAGE;
  });

  return img;
};

export const renderTypeFilters = (container, activeType = 'all') => {
  const fragment = document.createDocumentFragment();

  for (const type of POKEMON_TYPES) {
    const dot = createEl('span', {
      className: 'type-pill__dot',
      attrs: { 'aria-hidden': 'true' },
    });
    dot.style.setProperty('--pill-dot', type.dotColor);

    const button = createEl(
      'button',
      {
        className: 'type-pill',
        attrs: {
          type: 'button',
          'aria-pressed': String(type.id === activeType),
        },
        dataset: { type: type.id },
      },
      dot,
      document.createTextNode(type.label),
    );

    const listItem = createEl('li', { className: 'type-filters__item' }, button);
    fragment.append(listItem);
  }

  container.replaceChildren(fragment);
};

export const updateActiveTypeFilter = (container, activeType) => {
  const buttons = container.querySelectorAll('.type-pill');
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.type === activeType));
  }
};

export const renderSkeletons = (grid, count = 8) => {
  const fragment = document.createDocumentFragment();

  for (let index = 0; index < count; index += 1) {
    const card = createEl(
      'li',
      { className: 'pokemon-grid__item', attrs: { 'aria-hidden': 'true' } },
      createEl(
        'div',
        { className: 'skeleton-card' },
        createEl('div', { className: 'skeleton-block skeleton-card__media' }),
        createEl('div', { className: 'skeleton-block skeleton-card__line--sm' }),
        createEl('div', { className: 'skeleton-block skeleton-card__line--lg' }),
        createEl(
          'div',
          { className: 'skeleton-card__pills' },
          createEl('div', { className: 'skeleton-block skeleton-card__pill' }),
          createEl('div', { className: 'skeleton-block skeleton-card__pill' }),
        ),
      ),
    );
    fragment.append(card);
  }

  grid.setAttribute('aria-busy', 'true');
  grid.replaceChildren(fragment);
};

const createPokemonCard = (pokemon, { isFav, index }) => {
  const favBtn = createEl(
    'button',
    {
      className: 'pokemon-card__fav-btn',
      attrs: {
        type: 'button',
        'aria-pressed': String(isFav),
        'aria-label': `Favoritar ${pokemon.displayName}`,
      },
      dataset: {
        action: 'favorite',
        pokemonId: pokemon.id,
      },
    },
    createHeartSvg(),
  );

  const img = createPokemonImage(pokemon, {
    size: 164,
    priority: index < 2 ? 'high' : 'default',
    lazy: index >= 6,
  });

  const trigger = createEl(
    'button',
    {
      className: 'pokemon-card__trigger',
      attrs: {
        type: 'button',
        'aria-label': `Ver detalhes de ${pokemon.displayName}`,
      },
      dataset: {
        action: 'details',
        pokemonId: pokemon.id,
      },
    },
    createEl('div', { className: 'pokemon-card__media' }, img),
    createEl(
      'div',
      { className: 'pokemon-card__content' },
      createEl('span', { className: 'pokemon-number', text: pokemon.formattedId }),
      createEl('h3', { className: 'pokemon-card__name', text: pokemon.displayName }),
      createTypeBadgeList(pokemon.types),
    ),
  );

  const article = createEl(
    'article',
    {
      className: 'pokemon-card',
      dataset: {
        primaryType: pokemon.primaryType,
        pokemonId: pokemon.id,
      },
    },
    favBtn,
    trigger,
  );

  return createEl('li', { className: 'pokemon-grid__item' }, article);
};

export const renderPokemonGrid = (
  grid,
  items,
  { append = false, isFavoriteFn = () => false, startIndex = 0 } = {},
) => {
  const fragment = document.createDocumentFragment();

  items.forEach((pokemon, idx) => {
    fragment.append(
      createPokemonCard(pokemon, {
        isFav: isFavoriteFn(pokemon.id),
        index: startIndex + idx,
      }),
    );
  });

  grid.setAttribute('aria-busy', 'false');

  if (append) {
    grid.append(fragment);
  } else {
    grid.replaceChildren(fragment);
  }
};

export const syncCardFavoriteState = (grid, pokemonId, isFav) => {
  const favBtn = grid.querySelector(
    `.pokemon-card__fav-btn[data-pokemon-id="${CSS.escape(String(pokemonId))}"]`,
  );
  if (favBtn) {
    favBtn.setAttribute('aria-pressed', String(isFav));
  }
};

export const removeCardFromGrid = (grid, pokemonId) => {
  const article = grid.querySelector(
    `.pokemon-card[data-pokemon-id="${CSS.escape(String(pokemonId))}"]`,
  );
  article?.closest('.pokemon-grid__item')?.remove();
};

export const setLoadingState = (elements, { loading, append = false }) => {
  elements.loadingBar.hidden = !loading;
  elements.grid.setAttribute('aria-busy', String(loading));

  if (elements.loadMoreBtn) {
    elements.loadMoreBtn.disabled = loading;
    elements.loadMoreText.textContent =
      loading && append ? 'Carregando mais Pokémon...' : 'Carregar mais Pokémon';
  }
};

export const showErrorState = (
  elements,
  { title, message, showRetry = true, showReset = true },
) => {
  elements.errorTitle.textContent = title;
  elements.errorMessage.textContent = message;
  elements.errorRetryBtn.hidden = !showRetry;
  elements.errorResetBtn.hidden = !showReset;
  elements.errorBanner.hidden = false;
  elements.emptyState.hidden = true;
};

export const hideErrorState = (elements) => {
  elements.errorBanner.hidden = true;
};

export const showEmptyState = (elements, { title, message }) => {
  elements.emptyTitle.textContent = title;
  elements.emptyMessage.textContent = message;
  elements.emptyState.hidden = false;
  elements.errorBanner.hidden = true;
};

export const hideEmptyState = (elements) => {
  elements.emptyState.hidden = true;
};

export const updateFavoritesHeader = (elements, { count, isActive }) => {
  elements.favoritesCount.textContent = String(count);
  elements.favoritesToggle.setAttribute('aria-pressed', String(isActive));
};

export const announcePolite = (liveEl, message) => {
  if (!liveEl) return;
  liveEl.textContent = '';
  window.setTimeout(() => {
    liveEl.textContent = message;
  }, 40);
};

/* ==========================================================================
   Modal Nativo <dialog> — Fallbacks para closedby e animação de saída top-layer
   ========================================================================== */

let supportsDisplayTransition;

const canTransitionDisplay = () => {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }

  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.append(probe);
  window.getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = window.getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
};

const supportsTopLayerExit = () =>
  Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();

export const closePokemonDialog = async (dialog) => {
  if (!dialog.open) return;

  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });

    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise((resolve) => window.setTimeout(resolve, 600)),
      ]);
    }

    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }

  dialog.close();
};

export const initDialogAccessibility = (dialog, closeBtn) => {
  closeBtn.addEventListener('click', () => {
    closePokemonDialog(dialog);
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closePokemonDialog(dialog);
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const clickedInside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;

      if (!clickedInside) {
        closePokemonDialog(dialog);
      }
    });
  }
};

export const renderDialogDetails = (
  elements,
  pokemon,
  { isFav, species = null, speciesLoading = false, speciesError = false } = {},
) => {
  elements.dialogNumber.textContent = pokemon.formattedId;
  elements.dialogTitle.textContent = pokemon.displayName;
  elements.dialogFavoriteBtn.dataset.pokemonId = String(pokemon.id);
  elements.dialogFavoriteBtn.setAttribute('aria-pressed', String(isFav));
  elements.dialogFavoriteBtn.setAttribute('aria-label', `Favoritar ${pokemon.displayName}`);

  const artworkBox = createEl(
    'div',
    {
      className: 'dialog-artwork',
      dataset: { primaryType: pokemon.primaryType },
    },
    createPokemonImage(pokemon, { size: 180 }),
  );

  const overviewChildren = [createTypeBadgeList(pokemon.types)];

  if (speciesLoading) {
    overviewChildren.push(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Carregando descrição da espécie' },
        }),
        createEl('span', { className: 'loading-bar__label', text: 'Carregando descrição...' }),
      ),
    );
  } else if (species) {
    if (species.genus) {
      overviewChildren.push(
        createEl('p', {
          className: 'dialog-genus',
          text: species.genus,
          attrs: { lang: species.genusLang !== 'pt-BR' ? species.genusLang : undefined },
        }),
      );
    }

    if (species.flavorText) {
      overviewChildren.push(
        createEl('p', {
          className: 'dialog-flavor',
          text: species.flavorText,
          attrs: { lang: species.flavorLang !== 'pt-BR' ? species.flavorLang : undefined },
        }),
      );
    }
  } else if (speciesError) {
    overviewChildren.push(
      createEl('p', {
        className: 'dialog-flavor dialog-flavor--muted',
        text: 'Descrição da espécie indisponível no momento na PokeAPI.',
      }),
    );
  }

  const hero = createEl(
    'div',
    { className: 'dialog-hero' },
    artworkBox,
    createEl('div', { className: 'dialog-overview' }, ...overviewChildren),
  );

  const metrics = createEl(
    'dl',
    { className: 'dialog-metrics' },
    createEl(
      'div',
      { className: 'metric-box' },
      createEl('dt', { text: 'Altura' }),
      createEl('dd', { text: pokemon.heightMeters }),
    ),
    createEl(
      'div',
      { className: 'metric-box' },
      createEl('dt', { text: 'Peso' }),
      createEl('dd', { text: pokemon.weightKg }),
    ),
    createEl(
      'div',
      { className: 'metric-box' },
      createEl('dt', { text: 'Exp. Base' }),
      createEl('dd', { text: String(pokemon.baseExperience) }),
    ),
  );

  const abilitiesList = createEl('ul', {
    className: 'abilities-list',
    attrs: { role: 'list' },
  });

  for (const ability of pokemon.abilities) {
    abilitiesList.append(
      createEl('li', {
        className: 'ability-chip',
        text: ability.isHidden ? `${ability.name} (Oculta)` : ability.name,
      }),
    );
  }

  const abilitiesSection = createEl(
    'section',
    { className: 'dialog-section' },
    createEl('h3', { className: 'dialog-section__title', text: 'Habilidades' }),
    abilitiesList,
  );

  const statsList = createEl('ul', {
    className: 'stats-list',
    attrs: { role: 'list' },
  });

  for (const stat of pokemon.stats) {
    const progress = createEl('progress', {
      className: 'stat-row__bar',
      attrs: {
        value: stat.value,
        max: MAX_BASE_STAT,
        'aria-label': `${stat.label}: ${stat.value} de ${MAX_BASE_STAT}`,
      },
      dataset: { primaryType: pokemon.primaryType },
    });

    statsList.append(
      createEl(
        'li',
        { className: 'stat-row' },
        createEl('span', { className: 'stat-row__name', text: stat.label }),
        createEl('span', { className: 'stat-row__value', text: String(stat.value) }),
        progress,
      ),
    );
  }

  const statsSection = createEl(
    'section',
    { className: 'dialog-section' },
    createEl('h3', { className: 'dialog-section__title', text: 'Estatísticas Base' }),
    statsList,
    createEl(
      'div',
      { className: 'stat-total' },
      createEl('span', { text: 'Total de atributos' }),
      createEl('span', { text: String(pokemon.totalStats) }),
    ),
  );

  elements.dialogContent.replaceChildren(hero, metrics, abilitiesSection, statsSection);
};
