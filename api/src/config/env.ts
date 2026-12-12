import { z } from 'zod'

// Variável ausente ou vazia vale o padrão.
const comPadrao = (padrao: string) =>
  z
    .string()
    .optional()
    .transform((valor) => valor || padrao)

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: comPadrao('4000'),
  // Origem do front desta cópia, para o CORS. Sem a variável, vale o padrão de antes.
  WEB_ORIGIN: comPadrao('http://localhost:5173'),
  JWT_SECRET: comPadrao('dev-secret'),
  UPLOAD_DIR: comPadrao('/tmp/balcao/uploads'),
  AI_MODE: comPadrao('fake'),
  OPENAI_API_KEY: z.string().optional(),
  TRIAGE_INTERVAL_MS: comPadrao('2000').transform(Number),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
})

export const env = schema.parse(process.env)
