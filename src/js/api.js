import {
  API_BASE_URL,
  FALLBACK_IMAGE,
  PAGE_SIZE,
  REQUEST_TIMEOUT_MS,
  STAT_LABELS,
  formatPokemonName,
} from './constants.js';

export class ApiError extends Error {
  constructor(message, code = 'HTTP_ERROR', status = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

const pokemonCache = new Map();
const typeIndexCache = new Map();
const speciesCache = new Map();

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
  const data = await fetchJson(`${API_BASE_URL}/pokemon?limit=${limit}&offset=${offset}`, { signal });
  const names = (data.results ?? []).map((entry) => entry.name);
  const items = await resolvePokemonBatch(names, { signal });

  return {
    items,
    total: data.count ?? items.length,
    hasMore: offset + limit < (data.count ?? 0),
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
  let entries = typeIndexCache.get(type);

  if (!entries) {
    const data = await fetchJson(`${API_BASE_URL}/type/${encodeURIComponent(type)}`, { signal });
    entries = (data.pokemon ?? []).map((item) => item.pokemon.name);
    typeIndexCache.set(type, entries);
  }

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

export const fetchPokemonSpecies = async (pokemon, { signal } = {}) => {
  if (speciesCache.has(pokemon.id)) {
    return speciesCache.get(pokemon.id);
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

  const species = {
    flavorText: selectedFlavor ? cleanFlavorText(selectedFlavor.flavor_text) : '',
    flavorLang: selectedFlavor?.language?.name ?? 'en',
    genus: selectedGenus?.genus ?? '',
    genusLang: selectedGenus?.language?.name ?? 'en',
  };

  speciesCache.set(pokemon.id, species);
  return species;
};
