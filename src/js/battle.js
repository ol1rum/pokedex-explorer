import { POKEMON_TYPES, STAT_LABELS, formatTypeLabel } from './constants.js';

const ALL_TYPE_IDS = POKEMON_TYPES.filter((type) => type.id !== 'all').map((type) => type.id);
const BATTLE_LEVEL = 50;
const STAB_MOVE_POWER = 65;
const FALLBACK_MOVE_POWER = 45;
const MOVE_ACCURACY = 0.9;
const CRIT_CHANCE = 0.0625;
const CRIT_MULTIPLIER = 1.5;
const MONTE_CARLO_TRIALS = 300;
const MAX_TURNS = 30;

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

const getStatValue = (pokemon, key) =>
  pokemon.stats.find((item) => item.key === key)?.value ?? 50;

const calcLevel50Hp = (baseHp) => Math.floor((2 * baseHp * BATTLE_LEVEL) / 100) + BATTLE_LEVEL + 10;

const calcLevel50Stat = (baseStat) => Math.floor((2 * baseStat * BATTLE_LEVEL) / 100) + 5;

const createSeededRng = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
    const sum = teamPokemons.reduce((acc, pokemon) => acc + getStatValue(pokemon, key), 0);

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

  const bestA = Math.max(...aAttackingB.map((item) => item.multiplier), 0);
  const bestB = Math.max(...bAttackingA.map((item) => item.multiplier), 0);

  return {
    aAttackingB,
    bAttackingA,
    bestA,
    bestB,
    bestALabel: describeMultiplier(bestA),
    bestBLabel: describeMultiplier(bestB),
  };
};

/**
 * Determina o melhor perfil ofensivo do atacante contra o defensor em nível 50
 * usando Ataque vs Defesa, Atq. Especial vs Def. Especial, STAB (1.5×) e relações de tipo.
 */
export const computeEffectiveAttack = (attacker, defender, relationsMap) => {
  const defenseProfile = calculateDefenseProfile(defender.types, relationsMap);

  const physRatio =
    calcLevel50Stat(getStatValue(attacker, 'attack')) /
    Math.max(1, calcLevel50Stat(getStatValue(defender, 'defense')));
  const specRatio =
    calcLevel50Stat(getStatValue(attacker, 'special-attack')) /
    Math.max(1, calcLevel50Stat(getStatValue(defender, 'special-defense')));

  const isPhysical = physRatio >= specRatio;
  const category = isPhysical ? 'Físico' : 'Especial';
  const ratio = isPhysical ? physRatio : specRatio;

  let bestType = attacker.types[0] ?? 'normal';
  let bestMultiplier = -1;

  for (const type of attacker.types) {
    const mult = defenseProfile[type] ?? 1;
    if (mult > bestMultiplier) {
      bestMultiplier = mult;
      bestType = type;
    }
  }

  const isFallbackMove = bestMultiplier <= 0;
  const power = isFallbackMove ? FALLBACK_MOVE_POWER : STAB_MOVE_POWER;
  const stab = isFallbackMove ? 1 : 1.5;
  const multiplier = isFallbackMove ? 1 : bestMultiplier;
  const moveLabel = isFallbackMove ? 'Golpe Neutro' : `Golpe de ${formatTypeLabel(bestType)}`;

  const rawBase = Math.floor((((2 * BATTLE_LEVEL) / 5 + 2) * power * ratio) / 50 + 2);
  const expectedDamage = Math.max(1, rawBase * stab * multiplier);

  return {
    type: isFallbackMove ? 'normal' : bestType,
    typeLabel: isFallbackMove ? 'Neutro' : formatTypeLabel(bestType),
    moveLabel,
    category,
    multiplier,
    description: isFallbackMove ? 'Imunidade contornada' : describeMultiplier(multiplier),
    isFallbackMove,
    expectedDamage,
  };
};

const runSingleBattleSimulation = (pokemonA, pokemonB, relationsMap, rng = Math.random) => {
  const maxHpA = calcLevel50Hp(getStatValue(pokemonA, 'hp'));
  const maxHpB = calcLevel50Hp(getStatValue(pokemonB, 'hp'));
  const speedA = calcLevel50Stat(getStatValue(pokemonA, 'speed'));
  const speedB = calcLevel50Stat(getStatValue(pokemonB, 'speed'));

  const attackA = computeEffectiveAttack(pokemonA, pokemonB, relationsMap);
  const attackB = computeEffectiveAttack(pokemonB, pokemonA, relationsMap);

  let hpA = maxHpA;
  let hpB = maxHpB;
  const events = [];
  let turn = 0;

  const rollHit = (attackProfile) => {
    if (rng() > MOVE_ACCURACY) {
      return { damage: 0, isCrit: false, missed: true };
    }
    const variance = 0.85 + rng() * 0.15;
    const isCrit = rng() < CRIT_CHANCE;
    const damage = Math.max(
      1,
      Math.floor(attackProfile.expectedDamage * variance * (isCrit ? CRIT_MULTIPLIER : 1)),
    );
    return { damage, isCrit, missed: false };
  };

  while (hpA > 0 && hpB > 0 && turn < MAX_TURNS) {
    turn += 1;
    const aFirst = speedA > speedB ? true : speedB > speedA ? false : rng() < 0.5;
    const order = aFirst ? ['A', 'B'] : ['B', 'A'];

    for (const actor of order) {
      if (hpA <= 0 || hpB <= 0) break;

      if (actor === 'A') {
        const { damage, isCrit, missed } = rollHit(attackA);
        hpB = Math.max(0, hpB - damage);
        events.push({
          turn,
          actor: 'A',
          attackerName: pokemonA.displayName,
          defenderName: pokemonB.displayName,
          moveLabel: attackA.moveLabel,
          category: attackA.category,
          multiplier: attackA.multiplier,
          description: attackA.description,
          damage,
          isCrit,
          missed,
          hpAAfter: hpA,
          hpBAfter: hpB,
          ko: hpB === 0,
        });
      } else {
        const { damage, isCrit, missed } = rollHit(attackB);
        hpA = Math.max(0, hpA - damage);
        events.push({
          turn,
          actor: 'B',
          attackerName: pokemonB.displayName,
          defenderName: pokemonA.displayName,
          moveLabel: attackB.moveLabel,
          category: attackB.category,
          multiplier: attackB.multiplier,
          description: attackB.description,
          damage,
          isCrit,
          missed,
          hpAAfter: hpA,
          hpBAfter: hpB,
          ko: hpA === 0,
        });
      }
    }
  }

  let winner = 'A';
  if (hpB > hpA) {
    winner = 'B';
  } else if (hpA === hpB) {
    winner = pokemonA.totalStats >= pokemonB.totalStats ? 'A' : 'B';
  }

  return {
    winner,
    winnerPokemon: winner === 'A' ? pokemonA : pokemonB,
    turnsCount: turn,
    maxHpA,
    maxHpB,
    finalHpA: hpA,
    finalHpB: hpB,
    speedA,
    speedB,
    attackA,
    attackB,
    events,
  };
};

/**
 * Estima a probabilidade percentual de vitória entre A e B (somando 100%)
 * com bateria determinística de 200 batalhas simuladas + fatores explicativos.
 */
export const calculateWinProbability = (pokemonA, pokemonB, relationsMap) => {
  const seed = (pokemonA.id * 73856093) ^ (pokemonB.id * 19349663) ^ 0x9e3779b9;
  const rng = createSeededRng(seed);

  let winsA = 0;
  for (let i = 0; i < MONTE_CARLO_TRIALS; i += 1) {
    const outcome = runSingleBattleSimulation(pokemonA, pokemonB, relationsMap, rng);
    if (outcome.winner === 'A') winsA += 1;
  }

  let winRateA = Math.round((winsA / MONTE_CARLO_TRIALS) * 100);
  if (pokemonA.id === pokemonB.id) {
    winRateA = 50;
  } else {
    winRateA = Math.min(99, Math.max(1, winRateA));
  }
  const winRateB = 100 - winRateA;

  const attackA = computeEffectiveAttack(pokemonA, pokemonB, relationsMap);
  const attackB = computeEffectiveAttack(pokemonB, pokemonA, relationsMap);
  const speedA = getStatValue(pokemonA, 'speed');
  const speedB = getStatValue(pokemonB, 'speed');

  const factors = [];

  if (attackA.multiplier > attackB.multiplier) {
    factors.push(
      `${pokemonA.displayName} tem vantagem elemental (${attackA.typeLabel} ${formatMultiplier(attackA.multiplier)})`,
    );
  } else if (attackB.multiplier > attackA.multiplier) {
    factors.push(
      `${pokemonB.displayName} tem vantagem elemental (${attackB.typeLabel} ${formatMultiplier(attackB.multiplier)})`,
    );
  } else {
    factors.push('Equilíbrio de tipos no confronto direto');
  }

  if (speedA > speedB) {
    factors.push(`${pokemonA.displayName} ataca primeiro (Velocidade ${speedA} vs ${speedB})`);
  } else if (speedB > speedA) {
    factors.push(`${pokemonB.displayName} ataca primeiro (Velocidade ${speedB} vs ${speedA})`);
  } else {
    factors.push(`Iniciativa empatada (Velocidade ${speedA})`);
  }

  const statDiff = pokemonA.totalStats - pokemonB.totalStats;
  if (Math.abs(statDiff) >= 20) {
    const stronger = statDiff > 0 ? pokemonA.displayName : pokemonB.displayName;
    factors.push(`${stronger} soma +${Math.abs(statDiff)} pts em atributos base`);
  }

  return {
    winRateA,
    winRateB,
    trials: MONTE_CARLO_TRIALS,
    maxHpA: calcLevel50Hp(getStatValue(pokemonA, 'hp')),
    maxHpB: calcLevel50Hp(getStatValue(pokemonB, 'hp')),
    factors,
  };
};

/**
 * Executa uma batalha 1v1 real com variação de dano e acertos críticos.
 */
export const simulateBattle = (pokemonA, pokemonB, relationsMap) =>
  runSingleBattleSimulation(pokemonA, pokemonB, relationsMap, Math.random);
