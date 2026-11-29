import {
  API_BASE_URL,
  FALLBACK_IMAGE,
  PAGE_SIZE,
  REQUEST_TIMEOUT_MS,
  STAT_LABELS,
  formatPokemonName,
} from './constants.js';
import { PersistentCache } from './cache.js';

const TRANSLATION_API_URL = 'https://api.mymemory.translated.net/get';
const TRANSLATION_CACHE_KEY = 'pokedex-explorer-species-ptbr-v2';
const TRANSLATION_TIMEOUT_MS = 4500;
const OFFICIAL_ARTWORK_BASE =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork';

const EVOLUTION_ITEM_LABELS = {
  'fire-stone': 'Pedra do Fogo',
  'water-stone': 'Pedra da Água',
  'thunder-stone': 'Pedra do Trovão',
  'leaf-stone': 'Pedra da Folha',
  'moon-stone': 'Pedra da Lua',
  'sun-stone': 'Pedra do Sol',
  'shiny-stone': 'Pedra Brilhante',
  'dusk-stone': 'Pedra do Crepúsculo',
  'dawn-stone': 'Pedra da Alvorada',
  'ice-stone': 'Pedra de Gelo',
  'kings-rock': 'Pedra do Rei',
  'metal-coat': 'Revestimento Metálico',
  'dragon-scale': 'Escama de Dragão',
  'up-grade': 'Upgrade',
  'prism-scale': 'Escama Prisma',
};

export class ApiError extends Error {
  constructor(message, code = 'HTTP_ERROR', status = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const persistedPokemonCache = new PersistentCache('pokedex-cache-pokemon-v1', { maxEntries: 200 });
const pageIndexCache = new PersistentCache('pokedex-cache-pages-v1', { maxEntries: 30 });
const typeResourceCache = new PersistentCache('pokedex-cache-types-v1', { maxEntries: 20 });
const evolutionChainCache = new PersistentCache('pokedex-cache-evolutions-v1', { maxEntries: 150 });

const pokemonCache = new Map();
const speciesCache = new Map();

// Hidrata lookup rápido por ID e nome a partir dos Pokémon persistidos no localStorage
for (const cachedPokemon of persistedPokemonCache.values()) {
  if (cachedPokemon?.id && cachedPokemon?.name) {
    pokemonCache.set(String(cachedPokemon.id), cachedPokemon);
    pokemonCache.set(cachedPokemon.name.toLowerCase(), cachedPokemon);
  }
}

export const getCachedPokemons = () => persistedPokemonCache.values();

const loadPersistedTranslations = () => {
  try {
    const raw = localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const persistedTranslations = loadPersistedTranslations();

const savePersistedTranslation = (pokemonId, speciesData) => {
  try {
    persistedTranslations[String(pokemonId)] = speciesData;
    const keys = Object.keys(persistedTranslations);
    if (keys.length > 200) {
      delete persistedTranslations[keys[0]];
    }
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(persistedTranslations));
  } catch {
    // Segue com cache apenas em memória caso localStorage esteja indisponível.
  }
};

const fetchJson = async (url, { signal, timeoutMs = REQUEST_TIMEOUT_MS } = {}) => {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new ApiError('Nenhum Pokémon foi encontrado com esse nome ou número.', 'NOT_FOUND', 404);
      }
      throw new ApiError(
        `A PokeAPI retornou um erro temporário (HTTP ${response.status}). Tente novamente em instantes.`,
        'HTTP_ERROR',
        response.status,
      );
    }

    return await response.json();
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error.name === 'AbortError') {
      if (timedOut) {
        throw new ApiError(
          'A consulta à PokeAPI excedeu o tempo limite. Verifique sua conexão e tente novamente.',
          'TIMEOUT',
        );
      }
      throw error;
    }

    throw new ApiError(
      'Não foi possível se conectar à PokeAPI. Verifique sua conexão com a internet e tente novamente.',
      'NETWORK',
    );
  } finally {
    window.clearTimeout(timerId);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
};

const normalizePokemon = (raw) => {
  const types = (raw.types ?? []).map((entry) => entry.type.name);
  const stats = (raw.stats ?? []).map((entry) => ({
    key: entry.stat.name,
    label: STAT_LABELS[entry.stat.name] ?? formatPokemonName(entry.stat.name),
    value: entry.base_stat,
  }));

  const totalStats = stats.reduce((sum, stat) => sum + stat.value, 0);
  const officialArt = raw.sprites?.other?.['official-artwork']?.front_default;
  const homeArt = raw.sprites?.other?.home?.front_default;
  const defaultSprite = raw.sprites?.front_default;

  return {
    id: raw.id,
    name: raw.name,
    displayName: formatPokemonName(raw.name),
    formattedId: `#${String(raw.id).padStart(3, '0')}`,
    types,
    primaryType: types[0] ?? 'normal',
    image: officialArt || homeArt || defaultSprite || FALLBACK_IMAGE,
    heightMeters: `${(raw.height / 10).toFixed(1).replace('.', ',')} m`,
    weightKg: `${(raw.weight / 10).toFixed(1).replace('.', ',')} kg`,
    baseExperience: raw.base_experience ?? '—',
    abilities: (raw.abilities ?? []).map((entry) => ({
      name: formatPokemonName(entry.ability.name),
      isHidden: Boolean(entry.is_hidden),
    })),
    stats,
    totalStats,
    speciesUrl: raw.species?.url ?? `${API_BASE_URL}/pokemon-species/${raw.id}`,
  };
};

const normalizeQuery = (rawQuery) => {
  const cleaned = String(rawQuery ?? '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-');

  if (/^\d+$/.test(cleaned)) {
    return String(Number.parseInt(cleaned, 10));
  }

  return cleaned;
};

const normalizeTypeRelations = (damageRelations = {}) => ({
  doubleDamageFrom: (damageRelations.double_damage_from ?? []).map((item) => item.name),
  halfDamageFrom: (damageRelations.half_damage_from ?? []).map((item) => item.name),
  noDamageFrom: (damageRelations.no_damage_from ?? []).map((item) => item.name),
  doubleDamageTo: (damageRelations.double_damage_to ?? []).map((item) => item.name),
  halfDamageTo: (damageRelations.half_damage_to ?? []).map((item) => item.name),
  noDamageTo: (damageRelations.no_damage_to ?? []).map((item) => item.name),
});

const fetchTypeResource = async (type, { signal } = {}) => {
  const cached = typeResourceCache.get(type);
  if (cached?.entries && cached?.relations) {
    return cached;
  }

  const data = await fetchJson(`${API_BASE_URL}/type/${encodeURIComponent(type)}`, { signal });
  const entries = (data.pokemon ?? []).map((item) => item.pokemon.name);
  const relations = normalizeTypeRelations(data.damage_relations);
  const resource = { entries, relations };

  typeResourceCache.set(type, resource);

  return resource;
};

export const fetchTypeRelations = async (types, { signal } = {}) => {
  const uniqueTypes = [...new Set(types.filter(Boolean))];
  const relationsMap = new Map();

  const missing = uniqueTypes.filter((type) => {
    const cached = typeResourceCache.get(type);
    if (cached?.relations) {
      relationsMap.set(type, cached.relations);
      return false;
    }
    return true;
  });

  if (missing.length > 0) {
    const settled = await Promise.allSettled(
      missing.map(async (type) => {
        const { relations } = await fetchTypeResource(type, { signal });
        return [type, relations];
      }),
    );

    if (signal?.aborted) {
      throw new DOMException('Requisição cancelada.', 'AbortError');
    }

    let firstError = null;
    for (const result of settled) {
      if (result.status === 'fulfilled') {
        const [type, relations] = result.value;
        relationsMap.set(type, relations);
      } else if (!firstError) {
        firstError = result.reason;
      }
    }

    if (relationsMap.size === 0 && firstError) {
      throw firstError;
    }
  }

  return relationsMap;
};

export const fetchPokemonDetail = async (identifier, { signal } = {}) => {
  const key = normalizeQuery(identifier);
  if (!key) {
    throw new ApiError('Informe um nome ou número de Pokémon para buscar.', 'NOT_FOUND', 404);
  }

  if (pokemonCache.has(key)) {
    return pokemonCache.get(key);
  }

  const raw = await fetchJson(`${API_BASE_URL}/pokemon/${encodeURIComponent(key)}`, { signal });
  const pokemon = normalizePokemon(raw);

  pokemonCache.set(String(pokemon.id), pokemon);
  pokemonCache.set(pokemon.name.toLowerCase(), pokemon);
  persistedPokemonCache.set(String(pokemon.id), pokemon);

  return pokemon;
};

const resolvePokemonBatch = async (identifiers, { signal } = {}) => {
  const settled = await Promise.allSettled(
    identifiers.map((identifier) => fetchPokemonDetail(identifier, { signal })),
  );

  const items = [];
  let firstError = null;

  for (const result of settled) {
    if (result.status === 'fulfilled') {
      items.push(result.value);
    } else if (!firstError) {
      firstError = result.reason;
    }
  }

  if (signal?.aborted) {
    throw new DOMException('Requisição cancelada.', 'AbortError');
  }

  if (items.length === 0 && firstError) {
    throw firstError;
  }

  return items;
};

export const fetchPokemonPage = async ({ limit = PAGE_SIZE, offset = 0, signal } = {}) => {
  const pageKey = `${limit}:${offset}`;
  let pageData = pageIndexCache.get(pageKey);

  if (!pageData) {
    const data = await fetchJson(`${API_BASE_URL}/pokemon?limit=${limit}&offset=${offset}`, {
      signal,
    });
    pageData = {
      names: (data.results ?? []).map((entry) => entry.name),
      total: data.count ?? 0,
    };
    pageIndexCache.set(pageKey, pageData);
  }

  const items = await resolvePokemonBatch(pageData.names, { signal });
  const total = pageData.total || items.length;

  return {
    items,
    total,
    hasMore: offset + limit < total,
  };
};

export const fetchPokemonByQuery = async (rawQuery, { signal } = {}) => {
  const pokemon = await fetchPokemonDetail(rawQuery, { signal });
  return {
    items: [pokemon],
    total: 1,
    hasMore: false,
  };
};

export const fetchPokemonByType = async (type, { limit = PAGE_SIZE, offset = 0, signal } = {}) => {
  const { entries } = await fetchTypeResource(type, { signal });
  const slice = entries.slice(offset, offset + limit);
  const items = slice.length > 0 ? await resolvePokemonBatch(slice, { signal }) : [];

  return {
    items,
    total: entries.length,
    hasMore: offset + limit < entries.length,
  };
};

export const fetchPokemonByIds = async (ids, { signal } = {}) => {
  if (!ids.length) {
    return { items: [], total: 0, hasMore: false };
  }

  const items = await resolvePokemonBatch(ids, { signal });
  return {
    items,
    total: items.length,
    hasMore: false,
  };
};

const cleanFlavorText = (text = '') =>
  text
    .replace(/[\f\n\r]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

const decodeHtmlEntities = (text = '') => {
  const textarea = document.createElement('textarea');
  textarea.innerHTML = text;
  return textarea.value;
};

const translateEnToPtBr = async (text, { signal } = {}) => {
  if (!text) return null;

  try {
    const url = `${TRANSLATION_API_URL}?q=${encodeURIComponent(text)}&langpair=en|pt-BR`;
    const data = await fetchJson(url, { signal, timeoutMs: TRANSLATION_TIMEOUT_MS });

    if (Number(data?.responseStatus) !== 200) return null;
    const translated = data?.responseData?.translatedText;
    if (!translated || typeof translated !== 'string') return null;

    const cleaned = cleanFlavorText(decodeHtmlEntities(translated));
    if (!cleaned || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(cleaned)) {
      return null;
    }

    return cleaned;
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    return null;
  }
};

export const fetchPokemonSpecies = async (pokemon, { signal } = {}) => {
  if (speciesCache.has(pokemon.id)) {
    return speciesCache.get(pokemon.id);
  }

  const persisted = persistedTranslations[String(pokemon.id)];
  if (persisted?.flavorText) {
    speciesCache.set(pokemon.id, persisted);
    return persisted;
  }

  const raw = await fetchJson(pokemon.speciesUrl, { signal });

  const flavorEntries = raw.flavor_text_entries ?? [];
  const ptEntry = flavorEntries.find(
    (entry) => entry.language?.name === 'pt-BR' || entry.language?.name === 'pt',
  );
  const enEntry = flavorEntries.find((entry) => entry.language?.name === 'en');
  const selectedFlavor = ptEntry ?? enEntry ?? flavorEntries[0];

  const genera = raw.genera ?? [];
  const ptGenus = genera.find(
    (entry) => entry.language?.name === 'pt-BR' || entry.language?.name === 'pt',
  );
  const enGenus = genera.find((entry) => entry.language?.name === 'en');
  const selectedGenus = ptGenus ?? enGenus;

  const baseSpecies = {
    flavorText: selectedFlavor ? cleanFlavorText(selectedFlavor.flavor_text) : '',
    flavorLang: selectedFlavor?.language?.name ?? 'en',
    genus: selectedGenus?.genus ?? '',
    genusLang: selectedGenus?.language?.name ?? 'en',
    evolutionChainUrl: raw.evolution_chain?.url ?? null,
    autoTranslated: false,
  };

  if (baseSpecies.flavorLang === 'en' && (baseSpecies.flavorText || baseSpecies.genus)) {
    const [translatedFlavor, translatedGenus] = await Promise.all([
      baseSpecies.flavorText ? translateEnToPtBr(baseSpecies.flavorText, { signal }) : null,
      baseSpecies.genus && baseSpecies.genusLang === 'en'
        ? translateEnToPtBr(baseSpecies.genus, { signal })
        : null,
    ]);

    if (translatedFlavor) {
      baseSpecies.flavorText = translatedFlavor;
      baseSpecies.flavorLang = 'pt-BR';
      baseSpecies.autoTranslated = true;
    }

    if (translatedGenus) {
      baseSpecies.genus = translatedGenus;
      baseSpecies.genusLang = 'pt-BR';
      baseSpecies.autoTranslated = true;
    }

    if (baseSpecies.autoTranslated) {
      savePersistedTranslation(pokemon.id, baseSpecies);
    }
  }

  speciesCache.set(pokemon.id, baseSpecies);
  return baseSpecies;
};

const extractSpeciesId = (url = '') => {
  const match = String(url).match(/\/pokemon-species\/(\d+)\/?$/);
  return match ? Number.parseInt(match[1], 10) : null;
};

const formatEvolutionCondition = (details = []) => {
  const detail = details[0];
  if (!detail) return '';

  const parts = [];

  if (detail.min_level) {
    parts.push(`Nível ${detail.min_level}`);
  } else if (detail.item?.name) {
    parts.push(EVOLUTION_ITEM_LABELS[detail.item.name] ?? formatPokemonName(detail.item.name));
  } else if (detail.trigger?.name === 'trade') {
    if (detail.held_item?.name) {
      const heldLabel =
        EVOLUTION_ITEM_LABELS[detail.held_item.name] ?? formatPokemonName(detail.held_item.name);
      parts.push(`Troca (${heldLabel})`);
    } else {
      parts.push('Troca');
    }
  } else if (detail.min_happiness) {
    parts.push(`Amizade (${detail.min_happiness}+)`);
  } else if (detail.min_affection) {
    parts.push('Afeto');
  } else if (detail.min_beauty) {
    parts.push('Beleza');
  } else if (detail.known_move?.name) {
    parts.push(`Golpe: ${formatPokemonName(detail.known_move.name)}`);
  } else if (detail.known_move_type?.name) {
    parts.push('Golpe especial');
  } else if (detail.location?.name) {
    parts.push('Local especial');
  }

  if (detail.time_of_day === 'day') {
    parts.push('de dia');
  } else if (detail.time_of_day === 'night') {
    parts.push('à noite');
  }

  return parts.length > 0 ? parts.join(' · ') : 'Evolução especial';
};

export const fetchEvolutionChain = async (evolutionChainUrl, { signal } = {}) => {
  if (!evolutionChainUrl) {
    return { stages: [] };
  }

  if (evolutionChainCache.has(evolutionChainUrl)) {
    return evolutionChainCache.get(evolutionChainUrl);
  }

  const data = await fetchJson(evolutionChainUrl, { signal });
  const stages = [];

  const traverse = (node, depth) => {
    if (!node?.species) return;
    if (!stages[depth]) stages[depth] = [];

    const id = extractSpeciesId(node.species.url);
    const name = node.species.name;
    const condition = depth === 0 ? '' : formatEvolutionCondition(node.evolution_details);

    if (!stages[depth].some((item) => item.name === name)) {
      stages[depth].push({
        id,
        name,
        displayName: formatPokemonName(name),
        formattedId: id ? `#${String(id).padStart(3, '0')}` : '',
        image: id ? `${OFFICIAL_ARTWORK_BASE}/${id}.png` : FALLBACK_IMAGE,
        condition,
      });
    }

    for (const nextNode of node.evolves_to ?? []) {
      traverse(nextNode, depth + 1);
    }
  };

  traverse(data.chain, 0);

  const result = { stages };
  evolutionChainCache.set(evolutionChainUrl, result);
  return result;
};
