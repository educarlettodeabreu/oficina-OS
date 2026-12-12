import { createRequire } from 'node:module'
import { join } from 'node:path'
import { MIN_PASSWORD_LENGTH, orderStatuses, paymentMethods, priorities, roles } from '@ordem/shared'
import { Router } from 'express'

const identifier = { type: 'string', minLength: 1 }
const text = { type: 'string' }
const flag = { type: 'boolean' }
const date = { type: 'string', format: 'date' }
const instant = { type: 'string', format: 'date-time' }
const money = { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$', example: '150.00' }
const email = { type: 'string', format: 'email' }
const credential = { type: 'string', format: 'password', writeOnly: true }
const nullText = { type: ['string', 'null'] }
const status = { type: 'string', enum: orderStatuses }
const priority = { type: 'string', enum: priorities }
const role = { type: 'string', enum: roles }
const method = { type: 'string', enum: paymentMethods }

function fields(properties: Record<string, unknown>, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false }
}

const item = fields(
  {
    serviceId: identifier,
    quantity: { type: 'integer', minimum: 1 },
    unitPrice: money,
    discount: money,
    executed: flag,
  },
  ['serviceId', 'quantity'],
)

const payload = {
  customer: fields(
    {
      name: text,
      document: nullText,
      phone: nullText,
      email: nullText,
      address: nullText,
      notes: nullText,
    },
    ['name'],
  ),
  equipment: fields(
    {
      customerId: identifier,
      type: text,
      brand: nullText,
      model: nullText,
      serialNumber: nullText,
      description: nullText,
      condition: nullText,
      notes: nullText,
    },
    ['customerId', 'type'],
  ),
  category: fields({ name: text, description: nullText, active: flag }, ['name']),
  service: fields(
    {
      name: text,
      description: nullText,
      categoryId: identifier,
      price: money,
      estimatedMinutes: { type: ['integer', 'null'], minimum: 1 },
      active: flag,
    },
    ['name', 'categoryId', 'price'],
  ),
  order: fields(
    {
      customerId: identifier,
      equipmentId: nullText,
      technicianId: nullText,
      problem: text,
      diagnosis: nullText,
      technicalNotes: nullText,
      internalNotes: nullText,
      priority,
      dueAt: instant,
      discount: money,
      items: { type: 'array', items: item },
    },
    ['customerId', 'problem'],
  ),
  payment: fields(
    { amount: money, method, paidAt: instant, notes: nullText, idempotencyKey: identifier },
    ['amount', 'method', 'idempotencyKey'],
  ),
  user: fields(
    {
      name: text,
      email,
      role,
      active: flag,
      password: { ...credential, minLength: MIN_PASSWORD_LENGTH },
    },
    ['name', 'email', 'role', 'password'],
  ),
  userUpdate: fields({ name: text, email, role, active: flag }),
  settings: fields({
    name: text,
    document: nullText,
    phone: nullText,
    email: nullText,
    address: nullText,
    timezone: { ...text, example: 'America/Sao_Paulo' },
  }),
}

const id = { in: 'path', name: 'id', required: true, schema: identifier }
const csrf = {
  in: 'header',
  name: 'X-CSRF-Token',
  required: true,
  schema: text,
  description:
    'Valor retornado por GET /auth/session. O login e a alteração de senha geram um novo valor.',
}
const query = (name: string, schema: unknown = text) => ({ in: 'query', name, schema })
const filterPeriod = [query('start', date), query('end', date)]
const pagination = [
  query('page', { type: 'integer', minimum: 1, default: 1 }),
  query('pageSize', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
  query('search'),
  query('sortBy'),
  query('sortDir', { type: 'string', enum: ['asc', 'desc'] }),
]
const error = {
  description: 'Erro da API',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
}
const rawResponse = (contentType: string, description: string) => ({
  description,
  content: { [contentType]: { schema: { type: 'string', format: 'binary' } } },
})
const authData = {
  type: 'object',
  required: ['user', 'csrfToken'],
  properties: {
    user: {
      oneOf: [
        { type: 'null' },
        fields(
          {
            id: identifier,
            name: text,
            email,
            role,
            active: flag,
            permissions: { type: 'array', items: text },
          },
          ['id', 'name', 'email', 'role', 'active', 'permissions'],
        ),
      ],
    },
    csrfToken: text,
  },
}
const result = (data: unknown) => ({
  description: 'Requisição concluída',
  content: {
    'application/json': { schema: { type: 'object', required: ['data'], properties: { data } } },
  },
})
const pageResult = {
  description: 'Página de registros',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Page' } } },
}
const noContent = { description: 'Requisição concluída sem conteúdo' }
const reportFilters = [...filterPeriod, query('status', status), query('sortDir')]
const paymentFilters = [...filterPeriod, query('method', method), query('search'), query('sortDir')]

interface Endpoint {
  body?: object
  params?: unknown[]
  access?: string
  public?: boolean
  response?: unknown
  status?: number
  csrf?: boolean
  unavailable?: boolean
}

function operation(tag: string, summary: string, options: Endpoint = {}) {
  const code = options.status ?? 200
  const protectedMutation = options.body !== undefined || options.csrf
  return {
    tags: [tag],
    summary,
    description: options.access,
    security: options.public ? [] : [{ sessionCookie: [] }],
    parameters: [...(options.params ?? []), ...(protectedMutation ? [csrf] : [])],
    requestBody: options.body && {
      required: true,
      content: { 'application/json': { schema: options.body } },
    },
    responses: {
      [code]: options.response ?? result({}),
      '400': error,
      '401': error,
      '403': error,
      '404': error,
      '409': error,
      '429': error,
      '500': error,
      ...(options.unavailable ? { '503': error } : {}),
    },
  }
}

function catalog(
  tag: string,
  schema: ReturnType<typeof fields>,
  options: { filters?: unknown[]; deactivate?: boolean; editor?: string } = {},
) {
  return {
    collection: {
      get: operation(tag, `Listar ${tag.toLowerCase()}`, {
        params: [...pagination, ...(options.filters ?? [])],
        response: pageResult,
      }),
      post: operation(tag, 'Criar registro', { body: schema, status: 201, access: options.editor }),
    },
    detail: {
      get: operation(tag, 'Consultar registro', { params: [id] }),
      patch: operation(tag, 'Atualizar registro', {
        params: [id],
        body: { ...schema, required: [] },
        access: options.editor,
      }),
      ...(options.deactivate
        ? {
            delete: operation(tag, 'Desativar registro', {
              params: [id],
              csrf: true,
              status: 204,
              response: noContent,
              access: options.editor,
            }),
          }
        : {}),
    },
  }
}

const staff = 'Perfis administrador e atendente.'
const admin = 'Perfil administrador.'
const customers = catalog('Clientes', payload.customer, {
  filters: [query('archived', flag)],
  deactivate: true,
  editor: staff,
})
const equipment = catalog('Equipamentos', payload.equipment, {
  filters: [query('customerId', identifier)],
  editor: staff,
})
const categories = catalog('Categorias', payload.category, {
  filters: [query('active', flag)],
  deactivate: true,
  editor: admin,
})
const services = catalog('Serviços', payload.service, {
  filters: [query('active', flag), query('categoryId', identifier)],
  deactivate: true,
  editor: admin,
})

export const openApi = {
  openapi: '3.1.0',
  info: {
    title: 'Gestão de Ordens de Serviço',
    version: '1.0.0',
    description:
      'API REST de mesma origem. Obtenha a sessão antes de entrar, mantenha o cookie HttpOnly e envie X-CSRF-Token nas operações de escrita. A aplicação formata valores em BRL.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'oficina.sid',
        description: 'Cookie HttpOnly enviado pelo navegador na mesma origem.',
      },
    },
    schemas: {
      Error: fields(
        {
          error: fields(
            {
              code: text,
              message: text,
              details: { type: 'array', items: fields({ path: text, message: text }) },
            },
            ['code', 'message'],
          ),
        },
        ['error'],
      ),
      Page: fields(
        {
          data: { type: 'array', items: { type: 'object' } },
          meta: fields(
            {
              page: { type: 'integer' },
              pageSize: { type: 'integer' },
              total: { type: 'integer' },
              totalPages: { type: 'integer' },
            },
            ['page', 'pageSize', 'total', 'totalPages'],
          ),
        },
        ['data', 'meta'],
      ),
    },
  },
  paths: {
    '/health': {
      get: operation('Sistema', 'Consultar disponibilidade do banco', {
        public: true,
        unavailable: true,
        response: result(fields({ status: text, database: text }, ['status', 'database'])),
      }),
    },
    '/auth/session': {
      get: operation('Sessão', 'Consultar a sessão e obter o token CSRF', {
        public: true,
        response: result(authData),
      }),
    },
    '/auth/csrf': {
      get: operation('Sessão', 'Obter token CSRF', {
        public: true,
        response: result(fields({ csrfToken: text }, ['csrfToken'])),
      }),
    },
    '/auth/login': {
      post: operation('Sessão', 'Entrar', {
        public: true,
        body: fields({ email, password: credential }, ['email', 'password']),
        response: result(authData),
      }),
    },
    '/auth/logout': {
      post: operation('Sessão', 'Encerrar sessão', { csrf: true, status: 204, response: noContent }),
    },
    '/auth/password': {
      patch: operation('Sessão', 'Alterar senha', {
        body: fields(
          {
            currentPassword: credential,
            newPassword: { ...credential, minLength: MIN_PASSWORD_LENGTH },
          },
          ['currentPassword', 'newPassword'],
        ),
        response: result(authData),
      }),
    },
    '/users': {
      get: operation('Usuários', 'Listar usuários', {
        params: [...pagination, query('active', flag), query('role', role)],
        response: pageResult,
        access: admin,
      }),
      post: operation('Usuários', 'Criar usuário', { body: payload.user, status: 201, access: admin }),
    },
    '/users/{id}': {
      get: operation('Usuários', 'Consultar usuário', { params: [id], access: admin }),
      patch: operation('Usuários', 'Atualizar ou desativar usuário', {
        params: [id],
        body: payload.userUpdate,
        access: admin,
      }),
    },
    '/users/technicians': { get: operation('Usuários', 'Listar técnicos ativos', { access: staff }) },
    '/settings': {
      get: operation('Configurações', 'Consultar dados da empresa'),
      patch: operation('Configurações', 'Atualizar dados da empresa', {
        body: payload.settings,
        access: admin,
      }),
    },
    '/audit': {
      get: operation('Auditoria', 'Listar histórico de eventos', {
        params: [
          ...pagination.filter(({ name }) => name !== 'sortBy'),
          query('action'),
          query('entity'),
          query('actorId', identifier),
        ],
        access: admin,
        response: pageResult,
      }),
    },
    '/customers': customers.collection,
    '/customers/{id}': customers.detail,
    '/equipment': equipment.collection,
    '/equipment/{id}': equipment.detail,
    '/categories': categories.collection,
    '/categories/{id}': categories.detail,
    '/services': services.collection,
    '/services/{id}': services.detail,
    '/orders': {
      get: operation('Ordens de serviço', 'Listar ordens de serviço', {
        params: [
          ...pagination,
          ...filterPeriod,
          query('customerId', identifier),
          query('equipmentId', identifier),
          query('technicianId', identifier),
          query('status', status),
          query('priority', priority),
          query('overdue', flag),
        ],
        response: pageResult,
        access: 'Técnicos consultam ordens atribuídas à sua conta.',
      }),
      post: operation('Ordens de serviço', 'Abrir ordem de serviço', {
        body: payload.order,
        access: staff,
        status: 201,
      }),
    },
    '/orders/{id}': {
      get: operation('Ordens de serviço', 'Consultar ordem de serviço', { params: [id] }),
      patch: operation('Ordens de serviço', 'Alterar ordem de serviço', {
        params: [id],
        body: fields({
          ...payload.order.properties,
          executedItemIds: { type: 'array', items: identifier },
        }),
      }),
    },
    '/orders/{id}/status': {
      post: operation('Ordens de serviço', 'Alterar status', {
        params: [id],
        body: fields({ status, reason: text }, ['status']),
        access: 'O cancelamento requer justificativa.',
      }),
    },
    '/orders/{id}/payments': {
      get: operation('Pagamentos', 'Consultar pagamentos da ordem', { params: [id], access: staff }),
      post: operation('Pagamentos', 'Registrar pagamento externo', {
        params: [id],
        body: payload.payment,
        access: admin,
        status: 201,
      }),
    },
    '/orders/{id}/pdf': {
      get: operation('Ordens de serviço', 'Gerar documento em PDF', {
        params: [id],
        response: rawResponse('application/pdf', 'Documento da ordem'),
      }),
    },
    '/payments': {
      get: operation('Pagamentos', 'Listar pagamentos registrados', {
        params: [
          ...pagination.filter(({ name }) => name !== 'sortBy'),
          ...filterPeriod,
          query('method', method),
        ],
        access: admin,
        response: pageResult,
      }),
    },
    '/dashboard': {
      get: operation('Dashboard', 'Consultar indicadores do período', { params: filterPeriod }),
    },
    '/reports/operations': {
      get: operation('Relatórios', 'Consultar indicadores operacionais', {
        params: reportFilters,
        access: staff,
      }),
    },
    '/reports/operations.csv': {
      get: operation('Relatórios', 'Exportar relatório operacional', {
        params: reportFilters,
        access: staff,
        response: rawResponse('text/csv', 'Planilha de ordens de serviço'),
      }),
    },
    '/reports/financial': {
      get: operation('Relatórios', 'Consultar relatório financeiro', {
        params: filterPeriod,
        access: admin,
      }),
    },
    '/reports/financial.csv': {
      get: operation('Relatórios', 'Exportar relatório financeiro', {
        params: paymentFilters,
        access: admin,
        response: rawResponse('text/csv', 'Planilha de pagamentos'),
      }),
    },
  },
}

const swaggerHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Documentação da API</title>
<link rel="stylesheet" href="/api/docs/assets/swagger-ui.css">
</head>
<body>
<div id="swagger-ui"></div>
<script src="/api/docs/assets/swagger-ui-bundle.js"></script>
<script src="/api/docs/initialize.js"></script>
</body>
</html>`

const swaggerInitialize = `window.addEventListener('DOMContentLoaded', () => {
  let token;
  SwaggerUIBundle({
    url: '/api/v1/openapi.json',
    dom_id: '#swagger-ui',
    deepLinking: true,
    validatorUrl: null,
    requestInterceptor: (request) => {
      const method = request.method?.toUpperCase() ?? 'GET';
      if (token && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        request.headers['X-CSRF-Token'] = token;
      }
      return request;
    },
    responseInterceptor: (response) => {
      if (response.obj?.data?.csrfToken) token = response.obj.data.csrfToken;
      return response;
    },
  });
});`

const moduleRequire = createRequire(import.meta.url)
const swaggerDistribution = moduleRequire('swagger-ui-dist') as { getAbsoluteFSPath: () => string }
const swaggerAssets = swaggerDistribution.getAbsoluteFSPath()

export const docsRouter = Router()
docsRouter.get('/', (_req, res) => res.type('html').send(swaggerHtml))
docsRouter.get('/initialize.js', (_req, res) => res.type('js').send(swaggerInitialize))
for (const asset of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
  docsRouter.get(`/assets/${asset}`, (_req, res) => res.sendFile(join(swaggerAssets, asset)))
}
