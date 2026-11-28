export const API_BASE_URL = 'https://pokeapi.co/api/v2';
export const PAGE_SIZE = 20;
export const REQUEST_TIMEOUT_MS = 10000;
export const MAX_BASE_STAT = 255;
export const FALLBACK_IMAGE = './assets/pokemon-fallback.svg';

export const POKEMON_TYPES = [
  { id: 'all', label: 'Todos', dotColor: '#c61a27' },
  { id: 'fire', label: 'Fogo', dotColor: '#ea580c' },
  { id: 'water', label: 'Água', dotColor: '#2563eb' },
  { id: 'grass', label: 'Planta', dotColor: '#16a34a' },
  { id: 'electric', label: 'Elétrico', dotColor: '#eab308' },
  { id: 'psychic', label: 'Psíquico', dotColor: '#db2777' },
  { id: 'ice', label: 'Gelo', dotColor: '#06b6d4' },
  { id: 'dragon', label: 'Dragão', dotColor: '#4f46e5' },
  { id: 'dark', label: 'Sombrio', dotColor: '#4b5563' },
  { id: 'fairy', label: 'Fada', dotColor: '#ec4899' },
  { id: 'normal', label: 'Normal', dotColor: '#71715c' },
  { id: 'fighting', label: 'Lutador', dotColor: '#dc2626' },
  { id: 'flying', label: 'Voador', dotColor: '#6366f1' },
  { id: 'poison', label: 'Venenoso', dotColor: '#9333ea' },
  { id: 'ground', label: 'Terrestre', dotColor: '#d97706' },
  { id: 'rock', label: 'Pedra', dotColor: '#927d44' },
  { id: 'bug', label: 'Inseto', dotColor: '#65a30d' },
  { id: 'ghost', label: 'Fantasma', dotColor: '#7c3aed' },
  { id: 'steel', label: 'Aço', dotColor: '#64748b' },
];

export const TYPE_LABELS = Object.fromEntries(
  POKEMON_TYPES.filter((item) => item.id !== 'all').map((item) => [item.id, item.label]),
);

export const STAT_LABELS = {
  hp: 'HP',
  attack: 'Ataque',
  defense: 'Defesa',
  'special-attack': 'Atq. Especial',
  'special-defense': 'Def. Especial',
  speed: 'Velocidade',
};

export const formatPokemonName = (rawName = '') =>
  rawName
    .split('-')
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : ''))
    .join(' ');

export const formatTypeLabel = (typeSlug) => TYPE_LABELS[typeSlug] ?? formatPokemonName(typeSlug);
