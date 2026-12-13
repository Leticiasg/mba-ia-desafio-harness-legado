# Balcão: guia para agentes

O Balcão é uma central de chamados com uma API (Express e Prisma), um worker de triagem e um front (React e Vite).
Este arquivo resume o essencial. A última seção indica onde encontrar mais informações.

## Ambiente

Rode os comandos na raiz do projeto. É preciso ter o Docker em execução, Git e Node.js 22 ou superior.

- `npm run up`: instala as dependências que faltam, inicia o banco, a API, o worker e o front e configura o hook do Git. Pode ser executado de novo com o ambiente já rodando.
- `npm run down`: para os serviços desta cópia e mantém os dados.
- `npm run down:clean`: apaga o banco e os anexos desta cópia. Só rode com a autorização de quem usa a cópia.

Cada cópia tem portas, banco e pasta de anexos diferentes. Use sempre os endereços que o `npm run up` mostra.
Para trabalhar em paralelo, crie outra worktree e rode `npm run up` nela.
A API e o front recarregam sozinhos. Depois de alterar o worker, rode `npm run down` e `npm run up`.
Os logs ficam em `.balcao/logs/`, pasta criada pelo `npm run up`.

## Antes de terminar

1. Rode `npm run gates`, que verifica tipos, lint, testes, imports e código sem uso. Cada violação aparece em uma linha, com o ID da regra e o arquivo.
2. Se a API foi alterada, rode `cd blackbox && npm ci && API_URL=<API> npm test`. Substitua `<API>` pelo endereço da API que o `npm run up` mostra.

- O hook verifica tipos, lint e imports antes de cada commit. Não use `--no-verify`.
- Quando um gate falhar, corrija o código. Não altere a regra, não use comentários de supressão e não exclua arquivos da verificação.
- As rotas, os corpos, os status e os erros da API não podem mudar. Não altere `blackbox/` nem `kit-gates/`.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Camadas

- `api/src/http/`: rotas. Usam os serviços de `api/src/services/index.ts` e não acessam o banco (G4).
- `api/src/services/`: regras de negócio. Não dependem do Express (G6). Em caso de erro, lançam o `DomainError` de `api/src/domain/errors.ts`, e o status HTTP é definido em `api/src/http/errors.ts`.
- `api/src/repositories/`: acesso ao banco. O cliente do Prisma só é criado em `api/src/repositories/prisma.ts` (G12).
- `api/src/integrations/`: único lugar que pode importar a OpenAI (G7). Por padrão, a IA roda em modo fake e não precisa de chave.
- `api/src/config/` e `web/src/config/`: únicos lugares para variáveis de ambiente (G5), endereços e portas (G11).
- `api/src/jobs/triage-worker.ts`: worker de triagem, que roda em um processo separado da API.
- `web/src/`: front. Não importa arquivos de `api/` (G8).
- Em todo o código: sem erros de tipo (G1), sem `any` nem variáveis sem uso (G2), testes unitários passando (G3), sem imports circulares (G9) e sem arquivos, exports ou dependências sem uso (G10).

## Mais informações

- `README.md`: como usar o projeto, a ferramenta de cada gate e as decisões tomadas.
- `docs/regras-proprias/README.md`: motivo e exemplo das regras G11 e G12.
- `docs/incidentes.md`: erros cometidos por agentes e as mudanças feitas para evitá-los. Ao cometer um erro novo, corrija o harness e registre o caso nesse arquivo.
- `eslint.config.mjs`, `.dependency-cruiser.cjs`, `api/knip.json` e `web/knip.config.js`: configuração dos gates.
- `scripts/ambiente.mjs` e `scripts/gates.mjs`: scripts do ambiente e dos gates.
