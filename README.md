# PokéDex Explorer

Aplicação web responsiva e acessível desenvolvida por **Murilo Marinho Dantas** para a avaliação prática da disciplina de **Programação Front-End** (curso de **Engenharia de Software** — **UNIFAN**), consumindo a API REST pública [PokeAPI](https://pokeapi.co/).

## Funcionalidades

- **Catálogo com carregamento automático (Scroll Infinito) e cache persistente**: listagem progressiva automática ao rolar até o final da página (`IntersectionObserver`), com botão de apoio acessível e cache persistente em `localStorage` (com TTL de 24h, limite LRU e proteção contra cota) para páginas, detalhes de Pokémon, tipos e cadeias evolutivas.
- **Busca por nome ou número**: consulta direta à PokeAPI com normalização de entrada (aceita `#025`, `025`, `25` ou `pikachu`), cancelamento de requisições concorrentes (`AbortController`) e tratamento claro de erro 404.
- **Filtro por tipo elemental**: 18 tipos traduzidos para português com consulta paginada ao endpoint `/type/{name}`.
- **Construtor de Time (até 6 Pokémon) + Análise de Cobertura Defensiva**: monte e salve uma equipe no `localStorage` e analise automaticamente fraquezas (`2×`/`4×`), resistências, imunidades (`0×`) e média dos atributos base utilizando as relações reais de dano (`damage_relations`) da PokeAPI.
- **Comparador & Simulador de Batalha 1v1**: escolha lutadores a partir dos **Pokémon favoritados**, do **Meu Time** ou do catálogo, visualize a **barra de probabilidade estimada de vitória em linha** (ex.: `82% / 18%`), simule o combate turno a turno com barras de HP e log em português, e compare os 6 atributos base + vantagem elemental (STAB) em uma tabela semântica acessível.
- **Modal nativo acessível (`<dialog>`) com descrições em português e cadeia evolutiva**: exibe arte oficial, tipos, categoria e descrição da espécie (`/pokemon-species/{id}`) traduzida automaticamente para PT-BR (via API pública MyMemory com cache em `Map` e `localStorage` e fallback seguro para inglês), cadeia evolutiva clicável (`/evolution-chain/{id}` com condições de nível, pedra ou troca), altura, peso, habilidades e estatísticas base.
- **Meus Favoritos**: persistência local em `localStorage` com contador no cabeçalho e visualização dedicada.
- **Tema Claro/Escuro**: segue automaticamente a preferência do sistema operacional (`color-scheme: light dark` e `light-dark()`) e permite alternância manual sem *flash* de tema incorreto (FOUC).
- **Feedback visual e resiliência**: barra de carregamento nativa (`<progress>`), *skeleton cards*, `aria-busy`, região `aria-live="polite"`, alertas de erro (`role="alert"`) com ação de tentar novamente e fallback de imagem.

## Arquitetura do Projeto

```text
├── .github/workflows/deploy.yml   # Deploy automático no GitHub Pages
├── assets/
│   ├── favicon.svg                # Ícone da aplicação
│   └── pokemon-fallback.svg       # Imagem de fallback acessível
├── src/
│   ├── css/
│   │   ├── tokens.css             # Variáveis de cor (WCAG AA), tipos e tema claro/escuro
│   │   ├── base.css               # Reset, tipografia fluida, skip-link e :focus-visible
│   │   ├── layout.css             # Header responsivo, painel de busca/filtros, Grid e footer
│   │   └── components.css         # Cards, badges, Time, Comparador, skeletons e modais <dialog>
│   └── js/
│       ├── constants.js           # Configurações da PokeAPI e traduções PT-BR
│       ├── cache.js               # Cache persistente em localStorage (TTL 24h, LRU e proteção de cota)
│       ├── api.js                 # Cliente fetch + async/await, cache, damage_relations e tradução
│       ├── battle.js              # Cálculo de fraquezas do time, cobertura defensiva e matchup 1v1
│       ├── state.js               # Estado centralizado e persistência (favoritos, time e comparador)
│       ├── theme.js               # Alternância de tema sincronizada com <meta name="color-scheme">
│       ├── ui.js                  # Renderização segura no DOM e acessibilidade dos modais <dialog>
│       └── main.js                # Controlador principal e delegação de eventos
└── index.html                     # Estrutura HTML5 semântica
```

## Tecnologias Utilizadas

- **HTML5 semântico**: `<header>`, `<nav>`, `<main>`, `<search>`, `<section>`, `<article>`, `<dialog>`, `<table>`, `<progress>`, `<footer>`.
- **CSS3 moderno**: Grid Layout, Flexbox, Custom Properties, `light-dark()`, `@starting-style`, `overscroll-behavior`, `@media (prefers-reduced-motion)` e `@media (forced-colors: active)`.
- **JavaScript ES6+**: módulos nativos (`<script type="module">`), arrow functions, `async/await`, `fetch`, `AbortController`, `Promise.allSettled`, `Map`, `Set` e `localStorage`.

## Como Executar Localmente

Como o projeto utiliza módulos ES6 nativos (`<script type="module">`), sirva a pasta raiz com qualquer servidor HTTP estático:

```bash
# Usando Python 3
python -m http.server 8080

# Ou usando Node.js (npx)
npx serve .
```

Depois acesse `http://localhost:8080` no navegador.

## Links

- **Aplicação online (GitHub Pages):** https://ol1rum.github.io/pokedex-explorer/
- **Repositório público:** https://github.com/ol1rum/pokedex-explorer

## Autor

**Murilo Marinho Dantas** — Engenharia de Software · Programação Front-End (UNIFAN)
