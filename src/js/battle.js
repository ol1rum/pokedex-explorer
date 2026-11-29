import { POKEMON_TYPES, STAT_LABELS, formatTypeLabel } from './constants.js';

const ALL_TYPE_IDS = POKEMON_TYPES.filter((type) => type.id !== 'all').map((type) => type.id);

export const formatMultiplier = (multiplier) => {
  if (multiplier === 0) return '0×';
  if (multiplier === 0.25) return '0,25×';
  if (multiplier === 0.5) return '0,5×';
  if (multiplier === 1) return '1×';
  if (multiplier === 2) return '2×';
  if (multiplier === 4) return '4×';
  return `${String(multiplier).replace('.', ',')}×`;
};

export const describeMultiplier = (multiplier) => {
  if (multiplier === 0) return 'Imune';
  if (multiplier >= 4) return 'Fraqueza crítica (4×)';
  if (multiplier >= 2) return 'Super eficaz';
  if (multiplier <= 0.25) return 'Muito resistente';
  if (multiplier < 1) return 'Pouco eficaz';
  return 'Neutro';
};

/**
 * Calcula o multiplicador defensivo de um Pokémon (1 ou 2 tipos)
 * contra cada um dos 18 tipos ofensivos usando damage_relations da PokeAPI.
 */
export const calculateDefenseProfile = (pokemonTypes, relationsMap) => {
  const profile = {};

  for (const attackingType of ALL_TYPE_IDS) {
    let multiplier = 1;

    for (const defType of pokemonTypes) {
      const relations = relationsMap.get(defType);
      if (!relations) continue;

      if (relations.noDamageFrom.includes(attackingType)) {
        multiplier = 0;
        break;
      }
      if (relations.doubleDamageFrom.includes(attackingType)) {
        multiplier *= 2;
      }
      if (relations.halfDamageFrom.includes(attackingType)) {
        multiplier *= 0.5;
      }
    }

    profile[attackingType] = multiplier;
  }

  return profile;
};

/**
 * Analisa cobertura defensiva (fraquezas, resistências, imunidades)
 * e média de atributos base de uma equipe de até 6 Pokémon.
 */
export const analyzeTeamCoverage = (teamPokemons, relationsMap) => {
  const typeSummary = ALL_TYPE_IDS.map((attackType) => ({
    type: attackType,
    label: formatTypeLabel(attackType),
    weakCount: 0,
    quadWeakCount: 0,
    resistCount: 0,
    immuneCount: 0,
  }));

  const summaryByType = new Map(typeSummary.map((entry) => [entry.type, entry]));

  for (const pokemon of teamPokemons) {
    const profile = calculateDefenseProfile(pokemon.types, relationsMap);

    for (const [attackType, multiplier] of Object.entries(profile)) {
      const entry = summaryByType.get(attackType);
      if (!entry) continue;

      if (multiplier >= 4) {
        entry.weakCount += 1;
        entry.quadWeakCount += 1;
      } else if (multiplier >= 2) {
        entry.weakCount += 1;
      } else if (multiplier === 0) {
        entry.immuneCount += 1;
      } else if (multiplier < 1) {
        entry.resistCount += 1;
      }
    }
  }

  const vulnerabilities = typeSummary
    .filter((entry) => entry.weakCount > 0 && entry.weakCount > entry.resistCount + entry.immuneCount)
    .sort((a, b) => {
      const diffA = a.weakCount - (a.resistCount + a.immuneCount);
      const diffB = b.weakCount - (b.resistCount + b.immuneCount);
      return diffB - diffA || b.quadWeakCount - a.quadWeakCount || b.weakCount - a.weakCount;
    });

  const allWeaknesses = typeSummary
    .filter((entry) => entry.weakCount > 0)
    .sort((a, b) => b.weakCount - a.weakCount || b.quadWeakCount - a.quadWeakCount);

  const strengths = typeSummary
    .filter((entry) => entry.resistCount + entry.immuneCount > 0)
    .sort(
      (a, b) =>
        b.immuneCount * 2 + b.resistCount - (a.immuneCount * 2 + a.resistCount) ||
        b.immuneCount - a.immuneCount,
    );

  const statKeys = Object.keys(STAT_LABELS);
  const averageStats = statKeys.map((key) => {
    const sum = teamPokemons.reduce((acc, pokemon) => {
      const stat = pokemon.stats.find((item) => item.key === key);
      return acc + (stat?.value ?? 0);
    }, 0);

    return {
      key,
      label: STAT_LABELS[key],
      value: teamPokemons.length ? Math.round(sum / teamPokemons.length) : 0,
    };
  });

  const averageTotal = teamPokemons.length
    ? Math.round(
        teamPokemons.reduce((acc, pokemon) => acc + pokemon.totalStats, 0) / teamPokemons.length,
      )
    : 0;

  return {
    vulnerabilities: vulnerabilities.length > 0 ? vulnerabilities : allWeaknesses.slice(0, 6),
    hasUncoveredWeaknesses: vulnerabilities.length > 0,
    strengths: strengths.slice(0, 8),
    averageStats,
    averageTotal,
  };
};

/**
 * Calcula vantagem ofensiva STAB entre dois Pokémon (A atacando B e B atacando A).
 */
export const calculateHeadToHeadMatchup = (pokemonA, pokemonB, relationsMap) => {
  const defenseOfB = calculateDefenseProfile(pokemonB.types, relationsMap);
  const defenseOfA = calculateDefenseProfile(pokemonA.types, relationsMap);

  const aAttackingB = pokemonA.types.map((type) => ({
    type,
    label: formatTypeLabel(type),
    multiplier: defenseOfB[type] ?? 1,
    description: describeMultiplier(defenseOfB[type] ?? 1),
  }));

  const bAttackingA = pokemonB.types.map((type) => ({
    type,
    label: formatTypeLabel(type),
    multiplier: defenseOfA[type] ?? 1,
    description: describeMultiplier(defenseOfA[type] ?? 1),
  }));

  const bestA = Math.max(...aAttackingB.map((item) => item.multiplier), 1);
  const bestB = Math.max(...bAttackingA.map((item) => item.multiplier), 1);

  return {
    aAttackingB,
    bAttackingA,
    bestA,
    bestB,
    bestALabel: describeMultiplier(bestA),
    bestBLabel: describeMultiplier(bestB),
  };
};
