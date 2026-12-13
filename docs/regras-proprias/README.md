# Regras próprias

Além das regras G1 a G10 do enunciado, os gates verificam outras duas, criadas a partir de problemas encontrados no código do Balcão. As duas são configuradas em `eslint.config.mjs`.

## G11: endereços e portas só em `config/`

- **Regra:** no código de `api/src/` e `web/src/`, endereços locais (`localhost`, `127.0.0.1`), URLs com porta e números de porta só podem aparecer em `api/src/config/` e `web/src/config/`.
- **Motivo:** o CORS da API só aceitava `http://localhost:5173`, e o endereço `http://localhost:4000` estava repetido em três arquivos do front. Com duas cópias rodando, o CORS bloquearia o login da segunda. Além disso, um erro de configuração poderia fazer o front de uma cópia usar a API da outra sem nenhum aviso.
- **Como testar:** copie o exemplo para o código, rode os gates e apague a cópia.

  ```bash
  cp docs/regras-proprias/G11-endereco-fixo.ts web/src/utils/exemplo-g11.ts
  npm run gates
  rm web/src/utils/exemplo-g11.ts
  ```

  O resultado deve incluir `G11 web/src/utils/exemplo-g11.ts`.

## G12: cliente do Prisma só em `api/src/repositories/prisma.ts`

- **Regra:** nenhum outro arquivo de `api/src/` pode criar ou importar o `PrismaClient`. A exceção é o `import type`, que é permitido.
- **Motivo:** o worker criava o próprio cliente e lia a variável `DATABASE_URL` diretamente, sem a validação feita em `config/`. Como a conexão era configurada em dois lugares, uma mudança em um deles não valia para o outro.
- **Como testar:** copie o exemplo para o código, rode os gates e apague a cópia.

  ```bash
  cp docs/regras-proprias/G12-cliente-prisma.ts api/src/jobs/exemplo-g12.ts
  npm run gates
  rm api/src/jobs/exemplo-g12.ts
  ```

  O resultado deve incluir `G12 api/src/jobs/exemplo-g12.ts`.

Os dois exemplos também violam a G10, porque nenhum outro arquivo os usa.
