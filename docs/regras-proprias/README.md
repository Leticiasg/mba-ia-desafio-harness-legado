# Regras próprias

Além da G1 à G10, os gates cobram duas regras que nasceram de problemas encontrados no código do Balcão. As duas ficam em `eslint.config.mjs`.

## G11: nenhum endereço ou porta fixa fora de `config/`

- **Regra:** em `api/src/` e `web/src/`, endereço local (`localhost`, `127.0.0.1`), URL com porta e número de porta só aparecem em `api/src/config/` e `web/src/config/`.
- **Por que existe:** o CORS da API só aceitava `http://localhost:5173`, e o front repetia `http://localhost:4000` em três arquivos. Com duas cópias no ar, o login da segunda seria recusado pelo CORS, e qualquer falha na configuração faria o front conversar com a API da outra cópia sem ninguém perceber.
- **Veja falhar:**

  ```bash
  cp docs/regras-proprias/G11-endereco-fixo.ts web/src/utils/exemplo-g11.ts
  npm run gates
  rm web/src/utils/exemplo-g11.ts
  ```

  A lista traz `G11 web/src/utils/exemplo-g11.ts`.

## G12: um só cliente do Prisma, em `api/src/repositories/prisma.ts`

- **Regra:** nenhum outro arquivo de `api/src/` cria ou importa `PrismaClient`. `import type` é permitido.
- **Por que existe:** o worker criava um cliente próprio e lia `DATABASE_URL` direto do ambiente, sem passar pela validação de `config/`. Com dois jeitos de abrir o banco, uma mudança de conexão feita num lugar não chegava ao outro.
- **Veja falhar:**

  ```bash
  cp docs/regras-proprias/G12-cliente-prisma.ts api/src/jobs/exemplo-g12.ts
  npm run gates
  rm api/src/jobs/exemplo-g12.ts
  ```

  A lista traz `G12 api/src/jobs/exemplo-g12.ts`.

Os exemplos também aparecem como G10, porque nenhum outro arquivo os usa.
