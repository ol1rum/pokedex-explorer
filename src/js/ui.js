import {
  FALLBACK_IMAGE,
  MAX_BASE_STAT,
  POKEMON_TYPES,
  formatTypeLabel,
} from './constants.js';
import {
  analyzeTeamCoverage,
  calculateHeadToHeadMatchup,
  calculateWinProbability,
  formatMultiplier,
} from './battle.js';
import { MAX_COMPARE_SIZE, MAX_TEAM_SIZE } from './state.js';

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

const createSvgIcon = (paths, size = 18) => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }

  return svg;
};

const createHeartSvg = () =>
  createSvgIcon(
    [
      'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
    ],
    20,
  );

const createShieldSvg = () =>
  createSvgIcon(['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z'], 16);

const createScaleSvg = () =>
  createSvgIcon(
    [
      'm16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
      'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z',
      'M7 21h10',
      'M12 3v18',
      'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2',
    ],
    16,
  );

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

const createPokemonImage = (pokemon, { size, className = '', priority = 'default', lazy = false } = {}) => {
  const typesDescription = pokemon.types.map(formatTypeLabel).join(' e ');
  const img = createEl('img', {
    className,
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

const createPokemonCard = (pokemon, { isFav, inTeam, inCompare, index }) => {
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
    className: 'pokemon-card__image',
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

  const teamBtn = createEl(
    'button',
    {
      className: 'card-action-btn',
      attrs: {
        type: 'button',
        'aria-pressed': String(inTeam),
      },
      dataset: {
        action: 'team',
        pokemonId: pokemon.id,
      },
    },
    createShieldSvg(),
    createEl('span', { className: 'card-action-btn__text', text: inTeam ? 'No time' : 'Time' }),
    createEl('span', { className: 'visually-hidden', text: ` — ${pokemon.displayName}` }),
  );

  const compareBtn = createEl(
    'button',
    {
      className: 'card-action-btn',
      attrs: {
        type: 'button',
        'aria-pressed': String(inCompare),
      },
      dataset: {
        action: 'compare',
        pokemonId: pokemon.id,
      },
    },
    createScaleSvg(),
    createEl('span', { className: 'card-action-btn__text', text: 'Comparar' }),
    createEl('span', { className: 'visually-hidden', text: ` — ${pokemon.displayName}` }),
  );

  const actionsBar = createEl('div', { className: 'pokemon-card__actions' }, teamBtn, compareBtn);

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
    actionsBar,
  );

  return createEl('li', { className: 'pokemon-grid__item' }, article);
};

export const renderPokemonGrid = (
  grid,
  items,
  {
    append = false,
    isFavoriteFn = () => false,
    isInTeamFn = () => false,
    isInCompareFn = () => false,
    startIndex = 0,
  } = {},
) => {
  const fragment = document.createDocumentFragment();

  items.forEach((pokemon, idx) => {
    fragment.append(
      createPokemonCard(pokemon, {
        isFav: isFavoriteFn(pokemon.id),
        inTeam: isInTeamFn(pokemon.id),
        inCompare: isInCompareFn(pokemon.id),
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

export const syncCardActionStates = (grid, pokemonId, { isFav, inTeam, inCompare } = {}) => {
  const escapedId = CSS.escape(String(pokemonId));

  if (isFav !== undefined) {
    const favBtn = grid.querySelector(`.pokemon-card__fav-btn[data-pokemon-id="${escapedId}"]`);
    favBtn?.setAttribute('aria-pressed', String(isFav));
  }

  if (inTeam !== undefined) {
    const teamBtn = grid.querySelector(
      `.card-action-btn[data-action="team"][data-pokemon-id="${escapedId}"]`,
    );
    if (teamBtn) {
      teamBtn.setAttribute('aria-pressed', String(inTeam));
      const labelEl = teamBtn.querySelector('.card-action-btn__text');
      if (labelEl) labelEl.textContent = inTeam ? 'No time' : 'Time';
    }
  }

  if (inCompare !== undefined) {
    const compareBtn = grid.querySelector(
      `.card-action-btn[data-action="compare"][data-pokemon-id="${escapedId}"]`,
    );
    if (compareBtn) {
      compareBtn.setAttribute('aria-pressed', String(inCompare));
    }
  }
};

export const removeCardFromGrid = (grid, pokemonId) => {
  const article = grid.querySelector(
    `.pokemon-card[data-pokemon-id="${CSS.escape(String(pokemonId))}"]`,
  );
  article?.closest('.pokemon-grid__item')?.remove();
};

export const setLoadingState = (elements, { loading, append = false }) => {
  elements.loadingBar.hidden = !(loading && !append);
  if (elements.scrollLoading) {
    elements.scrollLoading.hidden = !(loading && append);
  }
  elements.grid.setAttribute('aria-busy', String(loading));

  if (elements.loadMoreBtn) {
    elements.loadMoreBtn.disabled = loading;
    elements.loadMoreBtn.hidden = loading && append;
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

export const updateHeaderCounters = (
  elements,
  { favoritesCount, isFavoritesActive, teamCount, compareCount },
) => {
  elements.favoritesCount.textContent = String(favoritesCount);
  elements.favoritesToggle.setAttribute('aria-pressed', String(isFavoritesActive));

  elements.teamCount.textContent = `${teamCount}/${MAX_TEAM_SIZE}`;
  elements.teamOpenBtn.classList.toggle('header-tool-btn--active', teamCount > 0);

  elements.compareCount.textContent = `${compareCount}/${MAX_COMPARE_SIZE}`;
  elements.compareOpenBtn.classList.toggle('header-tool-btn--active', compareCount === MAX_COMPARE_SIZE);
};

export const updateCompareBar = (elements, comparePokemons) => {
  if (!comparePokemons.length) {
    elements.compareBar.hidden = true;
    return;
  }

  elements.compareBar.hidden = false;

  if (comparePokemons.length === 1) {
    elements.compareBarText.textContent = `${comparePokemons[0].displayName} selecionado — escolha mais 1 Pokémon para comparar lado a lado.`;
    elements.compareBarOpenBtn.hidden = true;
  } else {
    elements.compareBarText.textContent = `${comparePokemons[0].displayName} vs ${comparePokemons[1].displayName} prontos para análise.`;
    elements.compareBarOpenBtn.hidden = false;
  }
};

export const announcePolite = (liveEl, message) => {
  if (!liveEl) return;
  liveEl.textContent = '';
  window.setTimeout(() => {
    liveEl.textContent = message;
  }, 40);
};

/* ==========================================================================
   Modais Nativos <dialog> — Fallbacks para closedby e animação de saída top-layer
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

export const closeAccessibleDialog = async (dialog) => {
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
    closeAccessibleDialog(dialog);
  });

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeAccessibleDialog(dialog);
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
        closeAccessibleDialog(dialog);
      }
    });
  }
};

/* ==========================================================================
   1. Modal de Detalhes do Pokémon (com Tradução Automática PT-BR)
   ========================================================================== */

export const renderDialogDetails = (
  elements,
  pokemon,
  {
    isFav,
    inTeam = false,
    inCompare = false,
    species = null,
    speciesLoading = false,
    speciesError = false,
    evolutionChain = null,
    evolutionLoading = false,
    evolutionError = false,
  } = {},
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

  const quickActions = createEl(
    'div',
    { className: 'dialog-quick-actions' },
    createEl(
      'button',
      {
        className: 'btn btn--secondary btn--small card-action-btn',
        attrs: { type: 'button', 'aria-pressed': String(inTeam) },
        dataset: { dialogAction: 'team', pokemonId: pokemon.id },
      },
      createShieldSvg(),
      createEl('span', { text: inTeam ? 'Remover do time' : 'Adicionar ao time' }),
    ),
    createEl(
      'button',
      {
        className: 'btn btn--secondary btn--small card-action-btn',
        attrs: { type: 'button', 'aria-pressed': String(inCompare) },
        dataset: { dialogAction: 'compare', pokemonId: pokemon.id },
      },
      createScaleSvg(),
      createEl('span', { text: inCompare ? 'Remover da comparação' : 'Selecionar para comparar' }),
    ),
  );

  const overviewChildren = [createTypeBadgeList(pokemon.types), quickActions];

  if (speciesLoading) {
    overviewChildren.push(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Carregando e traduzindo descrição da espécie' },
        }),
        createEl('span', { className: 'loading-bar__label', text: 'Carregando descrição em português...' }),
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

    if (species.autoTranslated) {
      overviewChildren.push(
        createEl('p', {
          className: 'translation-note',
          text: 'Descrição traduzida automaticamente para português (em cache local).',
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

  const evoSectionChildren = [
    createEl('h3', { className: 'dialog-section__title', text: 'Cadeia Evolutiva' }),
  ];

  if (evolutionLoading) {
    evoSectionChildren.push(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Carregando cadeia evolutiva' },
        }),
        createEl('span', { className: 'loading-bar__label', text: 'Carregando evoluções...' }),
      ),
    );
  } else if (evolutionError) {
    evoSectionChildren.push(
      createEl('p', {
        className: 'dialog-flavor dialog-flavor--muted',
        text: 'Cadeia evolutiva indisponível no momento na PokeAPI.',
      }),
    );
  } else if (evolutionChain?.stages?.length) {
    const stages = evolutionChain.stages;
    const totalNodes = stages.reduce((acc, stage) => acc + stage.length, 0);

    if (totalNodes <= 1) {
      evoSectionChildren.push(
        createEl('p', {
          className: 'dialog-flavor dialog-flavor--muted',
          text: 'Este Pokémon não possui evoluções.',
        }),
      );
    } else {
      const isLinear = stages.every((stage) => stage.length === 1);
      const chainWrap = createEl('div', {
        className: isLinear ? 'evo-chain evo-chain--linear' : 'evo-chain',
      });

      stages.forEach((stage, stageIndex) => {
        if (stageIndex > 0) {
          chainWrap.append(
            createEl('span', {
              className: 'evo-arrow evo-arrow--down',
              attrs: { 'aria-hidden': 'true' },
            }),
          );
        }

        const stageList = createEl('ul', { className: 'evo-stage', attrs: { role: 'list' } });

        for (const member of stage) {
          const isCurrent = member.id === pokemon.id || member.name === pokemon.name;
          const thumb = createEl('img', {
            className: 'evo-node__img',
            attrs: {
              src: member.image,
              alt: `${member.displayName} (${member.formattedId || 'evolução'})`,
              width: 64,
              height: 64,
              loading: 'lazy',
              decoding: 'async',
            },
          });

          thumb.addEventListener('error', () => {
            if (thumb.dataset.fallbackApplied) return;
            thumb.dataset.fallbackApplied = 'true';
            thumb.src = FALLBACK_IMAGE;
          });

          const nodeBtn = createEl(
            'button',
            {
              className: 'evo-node',
              attrs: {
                type: 'button',
                'aria-current': isCurrent ? 'true' : undefined,
                'aria-label': isCurrent
                  ? `${member.displayName} (Pokémon atual)`
                  : `Ver detalhes da evolução ${member.displayName}`,
              },
              dataset: {
                primaryType: pokemon.primaryType,
                dialogAction: isCurrent ? undefined : 'open-pokemon',
                pokemonId: member.id ?? member.name,
              },
            },
            thumb,
            member.formattedId
              ? createEl('span', { className: 'evo-node__id', text: member.formattedId })
              : null,
            createEl('span', { className: 'evo-node__name', text: member.displayName }),
            member.condition
              ? createEl('span', { className: 'evo-node__cond', text: member.condition })
              : null,
          );

          stageList.append(createEl('li', {}, nodeBtn));
        }

        chainWrap.append(stageList);
      });

      evoSectionChildren.push(
        createEl('p', {
          className: 'dialog-section__hint',
          text: 'Clique em qualquer evolução para abrir seus detalhes completos.',
        }),
        chainWrap,
      );
    }
  }

  const evolutionSection = createEl(
    'section',
    { className: 'dialog-section' },
    ...evoSectionChildren,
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

  elements.dialogContent.replaceChildren(
    hero,
    metrics,
    evolutionSection,
    abilitiesSection,
    statsSection,
  );
};

/* ==========================================================================
   2. Modal do Construtor de Time (6 slots + Análise de Cobertura Defensiva)
   ========================================================================== */

export const renderTeamModal = (
  elements,
  { teamPokemons = [], relationsMap = null, loading = false, error = null } = {},
) => {
  const count = teamPokemons.length;
  elements.teamDialogSubtitle.textContent = `${count} de ${MAX_TEAM_SIZE} slots preenchidos`;
  elements.teamClearBtn.hidden = count === 0;

  if (loading && count === 0) {
    elements.teamDialogContent.replaceChildren(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Carregando Pokémon do time' },
        }),
        createEl('span', { className: 'loading-bar__label', text: 'Carregando membros do seu time...' }),
      ),
    );
    return;
  }

  const slotsList = createEl('ul', { className: 'team-slots', attrs: { role: 'list' } });

  for (let index = 0; index < MAX_TEAM_SIZE; index += 1) {
    const pokemon = teamPokemons[index];

    if (!pokemon) {
      slotsList.append(
        createEl(
          'li',
          { className: 'team-slot team-slot--empty' },
          createEl('span', { text: `Slot ${index + 1} — Vazio` }),
          createEl('span', { text: 'Use o botão "Time" nos cards' }),
        ),
      );
      continue;
    }

    const slotItem = createEl(
      'li',
      {
        className: 'team-slot',
        dataset: { primaryType: pokemon.primaryType },
      },
      createEl(
        'div',
        { className: 'team-slot__top' },
        createPokemonImage(pokemon, { size: 56, className: 'team-slot__thumb' }),
        createEl(
          'div',
          { className: 'team-slot__info' },
          createEl('span', { className: 'pokemon-number', text: pokemon.formattedId }),
          createEl('span', { className: 'team-slot__name', text: pokemon.displayName }),
          createTypeBadgeList(pokemon.types),
        ),
      ),
      createEl(
        'div',
        { className: 'team-slot__actions' },
        createEl('button', {
          className: 'btn btn--ghost btn--small',
          text: 'Detalhes',
          attrs: { type: 'button', 'aria-label': `Ver detalhes de ${pokemon.displayName}` },
          dataset: { teamAction: 'details', pokemonId: pokemon.id },
        }),
        createEl('button', {
          className: 'btn btn--secondary btn--small',
          text: 'Remover',
          attrs: { type: 'button', 'aria-label': `Remover ${pokemon.displayName} do time` },
          dataset: { teamAction: 'remove', pokemonId: pokemon.id },
        }),
      ),
    );

    slotsList.append(slotItem);
  }

  const slotsSection = createEl(
    'section',
    { className: 'dialog-section' },
    createEl('h3', { className: 'dialog-section__title', text: 'Equipe Atual (máx. 6)' }),
    slotsList,
  );

  const sections = [slotsSection];

  if (count === 0) {
    sections.push(
      createEl(
        'div',
        { className: 'state-card state-card--empty' },
        createEl(
          'div',
          { className: 'state-card__body' },
          createEl('h3', { className: 'state-card__title', text: 'Monte sua equipe para analisar fraquezas' }),
          createEl('p', {
            className: 'state-card__message',
            text: 'Adicione de 1 a 6 Pokémon clicando em "Time" nos cards do catálogo. Calculamos automaticamente fraquezas (2×/4×), resistências, imunidades e a média de atributos da equipe com dados reais da PokeAPI.',
          }),
        ),
      ),
    );
    elements.teamDialogContent.replaceChildren(...sections);
    return;
  }

  if (loading) {
    sections.push(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Calculando relações de tipos via PokeAPI' },
        }),
        createEl('span', {
          className: 'loading-bar__label',
          text: 'Calculando fraquezas e resistências via PokeAPI...',
        }),
      ),
    );
    elements.teamDialogContent.replaceChildren(...sections);
    return;
  }

  if (error) {
    sections.push(
      createEl(
        'div',
        { className: 'state-card state-card--error', attrs: { role: 'alert' } },
        createEl(
          'div',
          { className: 'state-card__body' },
          createEl('h3', { className: 'state-card__title', text: 'Erro ao analisar cobertura do time' }),
          createEl('p', { className: 'state-card__message', text: error }),
          createEl(
            'div',
            { className: 'state-card__actions' },
            createEl('button', {
              className: 'btn btn--primary btn--small',
              text: 'Tentar novamente',
              attrs: { type: 'button' },
              dataset: { teamAction: 'retry' },
            }),
          ),
        ),
      ),
    );
    elements.teamDialogContent.replaceChildren(...sections);
    return;
  }

  if (relationsMap) {
    const analysis = analyzeTeamCoverage(teamPokemons, relationsMap);

    const vulnList = createEl('ul', { className: 'coverage-list', attrs: { role: 'list' } });
    if (analysis.vulnerabilities.length === 0) {
      vulnList.append(
        createEl('li', {
          className: 'coverage-item',
          text: 'Nenhuma fraqueza crítica descoberta até o momento.',
        }),
      );
    } else {
      for (const item of analysis.vulnerabilities.slice(0, 6)) {
        const quadNote = item.quadWeakCount > 0 ? ` (${item.quadWeakCount}× leva 4×)` : '';
        const plural = item.weakCount === 1 ? '1 fraco' : `${item.weakCount} fracos`;
        vulnList.append(
          createEl(
            'li',
            { className: 'coverage-item' },
            createEl('span', { className: 'type-badge', text: item.label, dataset: { type: item.type } }),
            createEl('span', { className: 'coverage-item__detail', text: `▲ ${plural}${quadNote}` }),
          ),
        );
      }
    }

    const strengthList = createEl('ul', { className: 'coverage-list', attrs: { role: 'list' } });
    if (analysis.strengths.length === 0) {
      strengthList.append(
        createEl('li', {
          className: 'coverage-item',
          text: 'Adicione mais tipos variados para ampliar resistências.',
        }),
      );
    } else {
      for (const item of analysis.strengths.slice(0, 6)) {
        const parts = [];
        if (item.immuneCount > 0) {
          parts.push(item.immuneCount === 1 ? '1 imune (0×)' : `${item.immuneCount} imunes (0×)`);
        }
        if (item.resistCount > 0) {
          parts.push(item.resistCount === 1 ? '1 resiste' : `${item.resistCount} resistem`);
        }
        strengthList.append(
          createEl(
            'li',
            { className: 'coverage-item' },
            createEl('span', { className: 'type-badge', text: item.label, dataset: { type: item.type } }),
            createEl('span', { className: 'coverage-item__detail', text: `▼ ${parts.join(' · ')}` }),
          ),
        );
      }
    }

    const coverageSection = createEl(
      'section',
      { className: 'dialog-section' },
      createEl('h3', { className: 'dialog-section__title', text: 'Análise de Cobertura Defensiva' }),
      createEl('p', {
        className: 'dialog-section__hint',
        text: 'Calculada em tempo real a partir das relações oficiais de dano (/type) da PokeAPI.',
      }),
      createEl(
        'div',
        { className: 'coverage-grid' },
        createEl(
          'div',
          { className: 'coverage-box coverage-box--warn' },
          createEl('h4', {
            className: 'coverage-box__title',
            text: analysis.hasUncoveredWeaknesses
              ? 'Fraquezas em aberto (atenção)'
              : 'Principais fraquezas do time',
          }),
          vulnList,
        ),
        createEl(
          'div',
          { className: 'coverage-box coverage-box--good' },
          createEl('h4', {
            className: 'coverage-box__title',
            text: 'Melhores defesas (resistências e imunidades)',
          }),
          strengthList,
        ),
      ),
    );

    const avgStatsList = createEl('ul', { className: 'stats-list', attrs: { role: 'list' } });
    for (const stat of analysis.averageStats) {
      avgStatsList.append(
        createEl(
          'li',
          { className: 'stat-row' },
          createEl('span', { className: 'stat-row__name', text: stat.label }),
          createEl('span', { className: 'stat-row__value', text: String(stat.value) }),
          createEl('progress', {
            className: 'stat-row__bar',
            attrs: {
              value: stat.value,
              max: MAX_BASE_STAT,
              'aria-label': `Média de ${stat.label}: ${stat.value} de ${MAX_BASE_STAT}`,
            },
          }),
        ),
      );
    }

    const statsSection = createEl(
      'section',
      { className: 'dialog-section' },
      createEl('h3', { className: 'dialog-section__title', text: 'Média dos Atributos Base da Equipe' }),
      avgStatsList,
      createEl(
        'div',
        { className: 'stat-total' },
        createEl('span', { text: 'Média total da equipe' }),
        createEl('span', { text: `${analysis.averageTotal} pts` }),
      ),
    );

    sections.push(coverageSection, statsSection);
  }

  elements.teamDialogContent.replaceChildren(...sections);
};

/* ==========================================================================
   3. Modal do Comparador & Simulador de Batalha 1v1 (com Favoritos)
   ========================================================================== */

const createMatchupChip = (entry) => {
  let modifierClass = '';
  let symbol = '●';

  if (entry.multiplier === 0) {
    modifierClass = 'matchup-chip--immune';
    symbol = '✕';
  } else if (entry.multiplier >= 2) {
    modifierClass = 'matchup-chip--super';
    symbol = '▲';
  } else if (entry.multiplier < 1) {
    modifierClass = 'matchup-chip--resist';
    symbol = '▼';
  }

  return createEl(
    'li',
    { className: `matchup-chip ${modifierClass}`.trim() },
    createEl('span', { className: 'type-badge', text: entry.label, dataset: { type: entry.type } }),
    createEl('span', {
      text: `${symbol} ${formatMultiplier(entry.multiplier)} (${entry.description})`,
    }),
  );
};

const createFighterSelect = ({ id, label, slotIndex, selectedId, optionsCatalog }) => {
  const select = createEl('select', {
    className: 'battle-select',
    attrs: { id, name: id },
    dataset: { compareSlot: slotIndex },
  });

  select.append(
    createEl('option', {
      text: 'Selecione um Pokémon...',
      attrs: { value: '' },
    }),
  );

  const appendGroup = (groupLabel, list, excludedIds) => {
    const filtered = list.filter((pokemon) => !excludedIds.has(pokemon.id));
    if (!filtered.length) return;

    const optgroup = createEl('optgroup', { attrs: { label: groupLabel } });
    for (const pokemon of filtered) {
      excludedIds.add(pokemon.id);
      const option = createEl('option', {
        text: `${pokemon.formattedId} ${pokemon.displayName} (${pokemon.types.map(formatTypeLabel).join('/')})`,
        attrs: {
          value: String(pokemon.id),
          selected: Number(selectedId) === pokemon.id ? true : undefined,
        },
      });
      optgroup.append(option);
    }
    select.append(optgroup);
  };

  const usedIds = new Set();
  appendGroup('★ Meus Favoritos', optionsCatalog.favorites ?? [], usedIds);
  appendGroup('🛡 Meu Time', optionsCatalog.team ?? [], usedIds);
  appendGroup('Catálogo carregado', optionsCatalog.catalog ?? [], usedIds);

  if (selectedId) {
    select.value = String(selectedId);
  }

  return createEl(
    'div',
    { className: 'battle-select-group' },
    createEl('label', {
      className: 'battle-select-group__label',
      text: label,
      attrs: { for: id },
    }),
    select,
  );
};

export const renderCompareModal = (
  elements,
  {
    comparePokemons = [],
    optionsCatalog = { favorites: [], team: [], catalog: [] },
    relationsMap = null,
    loading = false,
    error = null,
  } = {},
) => {
  const count = comparePokemons.length;
  elements.compareClearBtn.hidden = count === 0;
  elements.compareDialogSubtitle.textContent =
    count === 2
      ? `${comparePokemons[0].displayName} vs ${comparePokemons[1].displayName}`
      : 'Escolha 2 Pokémon (incluindo seus Favoritos) para simular o duelo';

  const selectedA = comparePokemons[0]?.id ?? null;
  const selectedB = comparePokemons[1]?.id ?? null;

  const swapBtn = createEl('button', {
    className: 'btn btn--secondary battle-swap-btn',
    text: '⇄ Inverter',
    attrs: {
      type: 'button',
      disabled: count < 2 ? true : undefined,
      'aria-label': 'Inverter lados entre Lutador A e Lutador B',
    },
    dataset: { compareAction: 'swap' },
  });

  const selectorChildren = [
    createFighterSelect({
      id: 'compare-select-a',
      label: 'Lutador A',
      slotIndex: 0,
      selectedId: selectedA,
      optionsCatalog,
    }),
    swapBtn,
    createFighterSelect({
      id: 'compare-select-b',
      label: 'Lutador B',
      slotIndex: 1,
      selectedId: selectedB,
      optionsCatalog,
    }),
  ];

  const favList = optionsCatalog.favorites ?? [];
  if (favList.length >= 2) {
    selectorChildren.push(
      createEl(
        'div',
        { className: 'battle-shortcuts' },
        createEl('button', {
          className: 'btn btn--ghost btn--small',
          text: `★ Duelo entre Favoritos (${favList[0].displayName} vs ${favList[1].displayName})`,
          attrs: { type: 'button' },
          dataset: { compareAction: 'use-favorites' },
        }),
      ),
    );
  }

  const selectorsBox = createEl('div', { className: 'battle-selectors' }, ...selectorChildren);

  if (loading && count < 2) {
    elements.compareDialogContent.replaceChildren(
      selectorsBox,
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Carregando Pokémon selecionados para simulação' },
        }),
        createEl('span', { className: 'loading-bar__label', text: 'Carregando lutadores...' }),
      ),
    );
    return;
  }

  if (count < 2) {
    const selectedMsg =
      count === 1
        ? `${comparePokemons[0].displayName} (${comparePokemons[0].formattedId}) já está no lado A. Escolha o Lutador B acima (entre seus Favoritos, Time ou Catálogo) para calcular a chance de vitória e simular a batalha.`
        : 'Escolha dois Pokémon nos seletores acima — seus Pokémon favoritados aparecem primeiro na lista — ou clique em "Comparar" nos cards do catálogo.';

    elements.compareDialogContent.replaceChildren(
      selectorsBox,
      createEl(
        'div',
        { className: 'state-card state-card--empty' },
        createEl(
          'div',
          { className: 'state-card__body' },
          createEl('h3', {
            className: 'state-card__title',
            text: count === 1 ? 'Escolha o 2º lutador' : 'Escolha 2 Pokémon para batalhar',
          }),
          createEl('p', { className: 'state-card__message', text: selectedMsg }),
        ),
      ),
    );
    return;
  }

  const [pokemonA, pokemonB] = comparePokemons;

  const fightersGrid = createEl(
    'div',
    { className: 'compare-fighters' },
    ...[pokemonA, pokemonB].map((pokemon, idx) =>
      createEl(
        'article',
        {
          className: 'compare-fighter-card',
          dataset: { primaryType: pokemon.primaryType },
        },
        createEl(
          'div',
          { className: 'compare-fighter-card__top' },
          createPokemonImage(pokemon, { size: 84, className: 'compare-fighter-card__img' }),
          createEl(
            'div',
            { className: 'compare-fighter-card__meta' },
            createEl('span', {
              className: 'pokemon-number',
              text: `${idx === 0 ? 'Lutador A' : 'Lutador B'} · ${pokemon.formattedId}`,
            }),
            createEl('h3', { className: 'compare-fighter-card__name', text: pokemon.displayName }),
            createTypeBadgeList(pokemon.types),
          ),
        ),
        createEl(
          'div',
          { className: 'compare-fighter-card__specs' },
          createEl('span', { text: `Altura: ${pokemon.heightMeters}` }),
          createEl('span', { text: `Peso: ${pokemon.weightKg}` }),
          createEl('span', { text: `Exp. Base: ${pokemon.baseExperience}` }),
        ),
        createEl('button', {
          className: 'btn btn--ghost btn--small',
          text: 'Remover da comparação',
          attrs: { type: 'button', 'aria-label': `Remover ${pokemon.displayName} da comparação` },
          dataset: { compareAction: 'remove', pokemonId: pokemon.id },
        }),
      ),
    ),
  );

  const sections = [selectorsBox, fightersGrid];

  if (loading) {
    sections.push(
      createEl(
        'div',
        { className: 'loading-bar' },
        createEl('progress', {
          className: 'loading-bar__progress',
          attrs: { 'aria-label': 'Calculando probabilidade de vitória via PokeAPI' },
        }),
        createEl('span', {
          className: 'loading-bar__label',
          text: 'Calculando chance de vitória e efetividade de tipos via PokeAPI...',
        }),
      ),
    );
  } else if (error) {
    sections.push(
      createEl(
        'div',
        { className: 'state-card state-card--error', attrs: { role: 'alert' } },
        createEl(
          'div',
          { className: 'state-card__body' },
          createEl('h3', { className: 'state-card__title', text: 'Não foi possível calcular a batalha' }),
          createEl('p', { className: 'state-card__message', text: error }),
        ),
      ),
    );
  } else if (relationsMap) {
    const odds = calculateWinProbability(pokemonA, pokemonB, relationsMap);

    /* Barra de probabilidade de vitória em linha: XX% ████████── YY% */
    const fillA = createEl('div', { className: 'win-odds__fill win-odds__fill--a' });
    fillA.style.inlineSize = `${odds.winRateA}%`;

    const fillB = createEl('div', { className: 'win-odds__fill win-odds__fill--b' });
    fillB.style.inlineSize = `${odds.winRateB}%`;

    const factorsList = createEl(
      'ul',
      { className: 'win-odds__factors', attrs: { role: 'list' } },
      ...odds.factors.map((text) => createEl('li', { className: 'win-odds__factor', text })),
    );

    const oddsSection = createEl(
      'section',
      { className: 'dialog-section win-odds-panel' },
      createEl('h3', { className: 'dialog-section__title', text: 'Chance Estimada de Vitória' }),
      createEl(
        'div',
        { className: 'win-odds__names' },
        createEl('span', { className: 'win-odds__name win-odds__name--a', text: pokemonA.displayName }),
        createEl('span', { className: 'win-odds__caption', text: `${odds.trials} simulações · Nível 50` }),
        createEl('span', { className: 'win-odds__name win-odds__name--b', text: pokemonB.displayName }),
      ),
      createEl(
        'div',
        { className: 'win-odds__row' },
        createEl('strong', { className: 'win-odds__pct win-odds__pct--a', text: `${odds.winRateA}%` }),
        createEl(
          'div',
          {
            className: 'win-odds__bar',
            attrs: {
              role: 'img',
              'aria-label': `Probabilidade estimada de vitória: ${pokemonA.displayName} ${odds.winRateA}% contra ${pokemonB.displayName} ${odds.winRateB}%`,
            },
          },
          fillA,
          fillB,
        ),
        createEl('strong', { className: 'win-odds__pct win-odds__pct--b', text: `${odds.winRateB}%` }),
      ),
      factorsList,
    );

    /* Arena interativa de simulação turno a turno */
    const arenaSection = createEl(
      'section',
      { className: 'dialog-section battle-arena', attrs: { id: 'battle-arena' } },
      createEl(
        'div',
        { className: 'battle-arena__header' },
        createEl(
          'div',
          {},
          createEl('h3', { className: 'dialog-section__title', text: 'Simulador de Batalha 1v1' }),
          createEl('p', {
            className: 'dialog-section__hint',
            text: 'Combate turno a turno com Velocidade, STAB (1,5×), variação de dano e acertos críticos.',
          }),
        ),
        createEl('button', {
          className: 'btn btn--primary',
          text: 'Simular Batalha',
          attrs: { type: 'button', id: 'battle-simulate-btn' },
          dataset: { compareAction: 'simulate' },
        }),
      ),
      createEl(
        'div',
        { className: 'battle-hp-grid' },
        createEl(
          'div',
          { className: 'battle-hp-card', attrs: { id: 'battle-hp-card-a' } },
          createEl(
            'div',
            { className: 'battle-hp-card__top' },
            createEl('span', { className: 'battle-hp-card__name', text: pokemonA.displayName }),
            createEl('span', {
              className: 'battle-hp-card__value',
              attrs: { id: 'battle-hp-text-a' },
              text: `${odds.maxHpA} / ${odds.maxHpA} HP`,
            }),
          ),
          createEl('progress', {
            className: 'battle-hp-bar',
            attrs: {
              id: 'battle-hp-bar-a',
              value: odds.maxHpA,
              max: odds.maxHpA,
              'aria-label': `HP de ${pokemonA.displayName}`,
            },
          }),
        ),
        createEl(
          'div',
          { className: 'battle-hp-card', attrs: { id: 'battle-hp-card-b' } },
          createEl(
            'div',
            { className: 'battle-hp-card__top' },
            createEl('span', { className: 'battle-hp-card__name', text: pokemonB.displayName }),
            createEl('span', {
              className: 'battle-hp-card__value',
              attrs: { id: 'battle-hp-text-b' },
              text: `${odds.maxHpB} / ${odds.maxHpB} HP`,
            }),
          ),
          createEl('progress', {
            className: 'battle-hp-bar',
            attrs: {
              id: 'battle-hp-bar-b',
              value: odds.maxHpB,
              max: odds.maxHpB,
              'aria-label': `HP de ${pokemonB.displayName}`,
            },
          }),
        ),
      ),
      createEl('div', {
        className: 'battle-winner-banner',
        attrs: { id: 'battle-winner-banner', hidden: true, role: 'status' },
      }),
      createEl('ol', {
        className: 'battle-log',
        attrs: { id: 'battle-log-list', hidden: true, 'aria-label': 'Histórico de turnos da batalha' },
      }),
    );

    const matchup = calculateHeadToHeadMatchup(pokemonA, pokemonB, relationsMap);

    const matchupSection = createEl(
      'section',
      { className: 'dialog-section' },
      createEl('h3', { className: 'dialog-section__title', text: 'Vantagem Elemental Direta (STAB)' }),
      createEl(
        'div',
        { className: 'matchup-grid' },
        createEl(
          'div',
          { className: 'matchup-card' },
          createEl('h4', {
            className: 'matchup-card__title',
            text: `${pokemonA.displayName} atacando ${pokemonB.displayName}`,
          }),
          createEl(
            'ul',
            { className: 'matchup-chips', attrs: { role: 'list' } },
            ...matchup.aAttackingB.map(createMatchupChip),
          ),
        ),
        createEl(
          'div',
          { className: 'matchup-card' },
          createEl('h4', {
            className: 'matchup-card__title',
            text: `${pokemonB.displayName} atacando ${pokemonA.displayName}`,
          }),
          createEl(
            'ul',
            { className: 'matchup-chips', attrs: { role: 'list' } },
            ...matchup.bAttackingA.map(createMatchupChip),
          ),
        ),
      ),
    );

    sections.push(oddsSection, arenaSection, matchupSection);
  }

  /* Tabela semântica de comparação de atributos base */
  const tbody = createEl('tbody');
  for (const statA of pokemonA.stats) {
    const statB = pokemonB.stats.find((item) => item.key === statA.key);
    const valA = statA.value;
    const valB = statB?.value ?? 0;
    const diff = valA - valB;

    const aWins = valA > valB;
    const bWins = valB > valA;

    const cellA = createEl(
      'td',
      { className: aWins ? 'compare-cell--win' : '' },
      document.createTextNode(aWins ? `★ ${valA}` : String(valA)),
      aWins ? createEl('span', { className: 'visually-hidden', text: ` (maior valor)` }) : null,
    );

    const cellB = createEl(
      'td',
      { className: bWins ? 'compare-cell--win' : '' },
      document.createTextNode(bWins ? `★ ${valB}` : String(valB)),
      bWins ? createEl('span', { className: 'visually-hidden', text: ` (maior valor)` }) : null,
    );

    const diffLabel =
      diff === 0
        ? 'Empate'
        : diff > 0
          ? `+${diff} ${pokemonA.displayName}`
          : `+${Math.abs(diff)} ${pokemonB.displayName}`;

    tbody.append(
      createEl(
        'tr',
        {},
        createEl('th', { attrs: { scope: 'row' }, text: statA.label }),
        cellA,
        cellB,
        createEl('td', {}, createEl('span', { className: 'compare-diff', text: diffLabel })),
      ),
    );
  }

  const totalDiff = pokemonA.totalStats - pokemonB.totalStats;
  const totalAWins = pokemonA.totalStats > pokemonB.totalStats;
  const totalBWins = pokemonB.totalStats > pokemonA.totalStats;
  const totalDiffLabel =
    totalDiff === 0
      ? 'Empate'
      : totalDiff > 0
        ? `+${totalDiff} ${pokemonA.displayName}`
        : `+${Math.abs(totalDiff)} ${pokemonB.displayName}`;

  const table = createEl(
    'table',
    { className: 'compare-table' },
    createEl('caption', { text: 'Comparação direta dos 6 atributos base e pontuação total' }),
    createEl(
      'thead',
      {},
      createEl(
        'tr',
        {},
        createEl('th', { attrs: { scope: 'col' }, text: 'Atributo' }),
        createEl('th', { attrs: { scope: 'col' }, text: pokemonA.displayName }),
        createEl('th', { attrs: { scope: 'col' }, text: pokemonB.displayName }),
        createEl('th', { attrs: { scope: 'col' }, text: 'Vantagem' }),
      ),
    ),
    tbody,
    createEl(
      'tfoot',
      {},
      createEl(
        'tr',
        {},
        createEl('th', { attrs: { scope: 'row' }, text: 'Total' }),
        createEl('td', {
          className: totalAWins ? 'compare-cell--win' : '',
          text: totalAWins ? `★ ${pokemonA.totalStats}` : String(pokemonA.totalStats),
        }),
        createEl('td', {
          className: totalBWins ? 'compare-cell--win' : '',
          text: totalBWins ? `★ ${pokemonB.totalStats}` : String(pokemonB.totalStats),
        }),
        createEl('td', {}, createEl('span', { className: 'compare-diff', text: totalDiffLabel })),
      ),
    ),
  );

  sections.push(
    createEl(
      'section',
      { className: 'dialog-section' },
      createEl('h3', { className: 'dialog-section__title', text: 'Atributos Base' }),
      createEl('div', { className: 'compare-table-wrap' }, table),
    ),
  );

  elements.compareDialogContent.replaceChildren(...sections);
};

export const updateBattleHpDisplay = (side, currentHp, maxHp) => {
  const bar = document.getElementById(`battle-hp-bar-${side}`);
  const text = document.getElementById(`battle-hp-text-${side}`);
  if (!bar || !text) return;

  bar.value = currentHp;
  bar.max = maxHp;
  text.textContent = `${currentHp} / ${maxHp} HP`;

  const ratio = maxHp > 0 ? currentHp / maxHp : 0;
  let hpColor = 'var(--color-success-border)';
  if (ratio <= 0.25) {
    hpColor = 'var(--color-error-border)';
  } else if (ratio <= 0.55) {
    hpColor = 'var(--color-warn-border)';
  }
  bar.style.setProperty('--hp-color', hpColor);
};

export const appendBattleLogEntry = (event) => {
  const logList = document.getElementById('battle-log-list');
  if (!logList) return;
  logList.hidden = false;

  if (event.missed) {
    const missItem = createEl(
      'li',
      { className: 'battle-log__item' },
      createEl('span', { className: 'battle-log__turn', text: `T${event.turn}` }),
      document.createTextNode(
        `${event.attackerName} tentou ${event.moveLabel}, mas ${event.defenderName} esquivou!`,
      ),
    );
    logList.append(missItem);
    logList.scrollTop = logList.scrollHeight;
    return;
  }

  const item = createEl(
    'li',
    { className: 'battle-log__item' },
    createEl('span', { className: 'battle-log__turn', text: `T${event.turn}` }),
    document.createTextNode(
      `${event.attackerName} usou ${event.moveLabel} (${event.category}) e causou ${event.damage} de dano em ${event.defenderName}.`,
    ),
  );

  if (event.multiplier >= 2) {
    item.append(
      createEl('span', {
        className: 'battle-log__tag battle-log__tag--super',
        text: `▲ ${formatMultiplier(event.multiplier)} Super eficaz`,
      }),
    );
  } else if (event.multiplier < 1) {
    item.append(
      createEl('span', {
        className: 'battle-log__tag battle-log__tag--crit',
        text: `▼ ${formatMultiplier(event.multiplier)} Pouco eficaz`,
      }),
    );
  }

  if (event.isCrit) {
    item.append(
      createEl('span', {
        className: 'battle-log__tag battle-log__tag--crit',
        text: '★ Crítico!',
      }),
    );
  }

  if (event.ko) {
    item.append(
      createEl('span', {
        className: 'battle-log__tag battle-log__tag--ko',
        text: `${event.defenderName} desmaiou!`,
      }),
    );
  }

  logList.append(item);
  logList.scrollTop = logList.scrollHeight;
};
