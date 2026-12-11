import { z } from 'zod'

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  // Origem do front desta cópia, para o CORS. Sem a variável, vale o padrão de antes.
  WEB_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export const env = schema.parse(process.env)
