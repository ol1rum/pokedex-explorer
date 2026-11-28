# PokéDex Explorer

Aplicação web responsiva e acessível desenvolvida por **Murilo Marinho Dantas** para a avaliação prática de Desenvolvimento Front-End (**UNIFAN**), consumindo a API REST pública [PokeAPI](https://pokeapi.co/).

## Funcionalidades

- **Catálogo paginado**: listagem progressiva com botão *Carregar mais Pokémon* e cache em memória (`Map`) para evitar requisições redundantes.
- **Busca por nome ou número**: consulta direta à PokeAPI com normalização de entrada (aceita `#025`, `025`, `25` ou `pikachu`), cancelamento de requisições concorrentes (`AbortController`) e tratamento claro de erro 404.
- **Filtro por tipo elemental**: 18 tipos traduzidos para português com consulta paginada ao endpoint `/type/{name}`.
- **Modal nativo acessível (`<dialog>`)**: exibe arte oficial, tipos, categoria e descrição da espécie (`/pokemon-species/{id}`), altura, peso, experiência base, habilidades e estatísticas base com barras visuais. Suporta fechamento por botão, tecla `Esc` e *light dismiss* ao clicar fora.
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
│   │   ├── layout.css             # Header, painel de busca/filtros, Grid Layout e footer
│   │   └── components.css         # Cards, badges, skeletons, alertas e modal <dialog>
│   └── js/
│       ├── constants.js           # Configurações da PokeAPI e traduções PT-BR
│       ├── api.js                 # Cliente fetch + async/await, timeout, AbortController e cache
│       ├── state.js               # Estado centralizado e favoritos no localStorage
│       ├── theme.js               # Alternância de tema sincronizada com <meta name="color-scheme">
│       ├── ui.js                  # Renderização segura no DOM e acessibilidade do <dialog>
│       └── main.js                # Controlador principal e delegação de eventos
└── index.html                     # Estrutura HTML5 semântica
```

## Tecnologias Utilizadas

- **HTML5 semântico**: `<header>`, `<nav>`, `<main>`, `<search>`, `<section>`, `<article>`, `<dialog>`, `<progress>`, `<footer>`.
- **CSS3 moderno**: Grid Layout, Flexbox, Custom Properties, `light-dark()`, `@starting-style`, `overscroll-behavior`, `@media (prefers-reduced-motion)` e `@media (forced-colors: active)`.
- **JavaScript ES6+**: módulos nativos (`<script type="module">`), arrow functions, `async/await`, `fetch`, `AbortController`, `Promise.allSettled`, `Map`, `Set` e `localStorage`.

## Como Executar Localmente

Como o projeto utiliza módulos ES6 nativos (`<script type="module">`), basta servir a pasta raiz com qualquer servidor HTTP estático:

```bash
# Usando Python 3
python -m http.server 8080

# Ou usando Node.js (npx)
npx serve .
```

Depois acesse `http://localhost:8080` no navegador.

## Autor

**Murilo Marinho Dantas** — Desenvolvimento Front-End (UNIFAN)
