import { randomUUID } from 'node:crypto'
import type { Express } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  fixturePassword,
  fixtureSuffix,
  isolatedDatabaseUrl,
  migrateTestDatabase,
} from '../support/database'
import { provisionFixtures } from '../support/fixtures'

const api = '/api/v1'
type Agent = ReturnType<typeof request.agent>
type Fixtures = Awaited<ReturnType<typeof provisionFixtures>>

let app: Express
let createApp: typeof import('../../apps/api/src/app').createApp
let db: typeof import('../../apps/api/src/db').prisma
let fixtures: Fixtures
let admin: Awaited<ReturnType<typeof signIn>>

function transferableCookie(response: { headers: Record<string, unknown> }) {
  const header = response.headers['set-cookie'] as string[] | undefined
  expect(header).toBeDefined()
  return header![0]
}

async function signIn(account: { email: string; password: string }, agent: Agent = request.agent(app)) {
  const anonymous = await agent.get(`${api}/auth/session`).expect(200)
  const signedIn = await agent
    .post(`${api}/auth/login`)
    .set('X-CSRF-Token', anonymous.body.data.csrfToken)
    .send({ email: account.email, password: account.password })
    .expect(200)
  return { agent, token: signedIn.body.data.csrfToken as string, anonymous, signedIn }
}

function write(
  context: { agent: Agent; token: string },
  method: 'post' | 'patch' | 'delete',
  path: string,
) {
  return context.agent[method](`${api}${path}`).set('X-CSRF-Token', context.token)
}

async function customer(name: string) {
  const response = await write(admin, 'post', '/customers')
    .send({ name, email: `${fixtureSuffix()}@example.test`, phone: '(11) 98888-1234' })
    .expect(201)
  return response.body.data as { id: string; name: string }
}

async function order(customerId: string, fields: Record<string, unknown> = {}) {
  const response = await write(admin, 'post', '/orders')
    .send({ customerId, problem: 'Equipamento apresentou falha ao iniciar.', ...fields })
    .expect(201)
  return response.body.data as { id: string; number: number; total: string; status: string }
}

async function transition(context: { agent: Agent; token: string }, orderId: string, status: string) {
  return write(context, 'post', `/orders/${orderId}/status`).send({ status }).expect(200)
}

beforeAll(async () => {
  const databaseUrl = isolatedDatabaseUrl()
  migrateTestDatabase(databaseUrl)
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    SESSION_SECRET: fixturePassword(),
    COOKIE_SECURE: 'false',
    APP_ORIGIN: 'http://localhost:3199',
    LOG_LEVEL: 'silent',
  })
  ;({ createApp } = await import('../../apps/api/src/app'))
  ;({ prisma: db } = await import('../../apps/api/src/db'))
  fixtures = await provisionFixtures(databaseUrl)
  app = await createApp()
  admin = await signIn(fixtures.admin)
})

afterAll(async () => db?.$disconnect())

describe('sessões e controle de acesso', () => {
  it('responde ao health check e exige autenticação para dados privados', async () => {
    await request(app).get(`${api}/health`).expect('X-Content-Type-Options', 'nosniff').expect(200)
    const documentation = await request(app).get(`${api}/openapi.json`).expect(200)
    expect(documentation.body.paths).toHaveProperty('/orders')
    await request(app).get(`${api}/customers`).expect(401)
    await request(app).get(`${api}/dashboard`).expect(401)
  })

  it('valida CSRF e a origem nas escritas autenticadas', async () => {
    await admin.agent.post(`${api}/customers`).send({ name: 'Sem autorização de origem' }).expect(403)
    await write(admin, 'post', '/customers')
      .set('Origin', 'https://outro.example.test')
      .send({ name: 'Outra origem' })
      .expect(403)
  })

  it('rejeita credenciais inválidas sem conceder sessão', async () => {
    const anonymous = request.agent(app)
    const start = await anonymous.get(`${api}/auth/session`).expect(200)
    await anonymous
      .post(`${api}/auth/login`)
      .set('X-CSRF-Token', start.body.data.csrfToken)
      .send({ email: fixtures.admin.email, password: fixturePassword() })
      .expect(401)
    const session = await anonymous.get(`${api}/auth/session`).expect(200)
    expect(session.body.data.user).toBeNull()
  })

  it('regenera o cookie ao entrar, persiste a sessão no MySQL e invalida no logout', async () => {
    const session = await signIn(fixtures.technician)
    const anonymousCookie = transferableCookie(session.anonymous)
    const signedInCookie = transferableCookie(session.signedIn)
    expect(signedInCookie).toMatch(/; HttpOnly/i)
    expect(signedInCookie).toMatch(/; SameSite=Lax/i)
    expect(signedInCookie.split(';')[0] !== anonymousCookie.split(';')[0]).toBe(true)

    const persisted = await db.session.findFirst({ where: { userId: fixtures.technician.id } })
    expect(persisted).not.toBeNull()
    expect(persisted!.expiresAt.getTime()).toBeGreaterThan(Date.now())
    const secondInstance = await createApp()
    const restored = await request(secondInstance)
      .get(`${api}/auth/session`)
      .set('Cookie', signedInCookie.split(';')[0])
      .expect(200)
    expect(restored.body.data.user.id).toBe(fixtures.technician.id)

    await write(session, 'post', '/auth/logout').expect(204)
    await request(secondInstance)
      .get(`${api}/orders`)
      .set('Cookie', signedInCookie.split(';')[0])
      .expect(401)
  })

  it('rejeita o cookie quando a sessão no banco já expirou', async () => {
    const session = await signIn(fixtures.attendant)
    const { count } = await db.session.updateMany({
      where: { userId: fixtures.attendant.id },
      data: { expiresAt: new Date(0) },
    })
    expect(count).toBeGreaterThan(0)
    await session.agent.get(`${api}/orders`).expect(401)
  })

  it('gera nova sessão ao trocar senha e revoga acessos quando a conta é desativada', async () => {
    const account = {
      email: `user-${fixtureSuffix()}@example.test`,
      password: fixturePassword().slice(0, 8),
    }
    await write(admin, 'post', '/users')
      .send({
        name: 'Conta de teste',
        role: 'ATTENDANT',
        ...account,
        password: account.password.slice(0, 7),
      })
      .expect(400)
    const created = await write(admin, 'post', '/users')
      .send({ name: 'Conta de teste', role: 'ATTENDANT', ...account })
      .expect(201)
    expect(created.body.data).not.toHaveProperty('passwordHash')
    const first = await signIn(account)
    const second = await signIn(account)
    const newPassword = fixturePassword().slice(0, 8)
    await write(first, 'patch', '/auth/password')
      .send({ currentPassword: account.password, newPassword: newPassword.slice(0, 7) })
      .expect(400)
    await write(first, 'patch', '/auth/password')
      .send({ currentPassword: account.password, newPassword })
      .expect(200)
    await second.agent.get(`${api}/customers`).expect(401)
    await first.agent.get(`${api}/customers`).expect(200)

    const current = await signIn({ email: account.email, password: newPassword })
    await write(admin, 'patch', `/users/${created.body.data.id}`).send({ active: false }).expect(200)
    await current.agent.get(`${api}/customers`).expect(401)
  })
})

describe('operações e pagamentos', () => {
  it('cadastra, pesquisa e arquiva clientes, mantendo o histórico', async () => {
    const name = `Cliente pesquisável ${fixtureSuffix()}`
    const created = await customer(name)
    const listed = await admin.agent
      .get(`${api}/customers`)
      .query({ search: name, page: 1, pageSize: 1 })
      .expect(200)
    expect(listed.body.data).toEqual([expect.objectContaining({ id: created.id, name })])
    expect(listed.body.meta).toMatchObject({ page: 1, pageSize: 1, total: 1 })
    await write(admin, 'patch', `/customers/${created.id}`)
      .send({ notes: 'Visita agendada' })
      .expect(200)
    const createdOrder = await order(created.id)
    const archived = await write(admin, 'delete', `/customers/${created.id}`)
    expect(archived.status).toBeLessThan(300)
    const history = await admin.agent.get(`${api}/orders`).query({ customerId: created.id }).expect(200)
    expect(history.body.data).toEqual([expect.objectContaining({ id: createdOrder.id })])
  })

  it('rejeita equipamento vinculado a outro cliente e dados inválidos', async () => {
    const owner = await customer(`Proprietário ${fixtureSuffix()}`)
    const other = await customer(`Outro cliente ${fixtureSuffix()}`)
    const equipment = await write(admin, 'post', '/equipment')
      .send({ customerId: owner.id, type: 'Notebook', model: 'Modelo de teste' })
      .expect(201)
    const mismatch = await write(admin, 'post', '/orders').send({
      customerId: other.id,
      equipmentId: equipment.body.data.id,
      problem: 'Falha de vídeo.',
    })
    expect(mismatch.status).toBeGreaterThanOrEqual(400)
    expect(mismatch.status).toBeLessThan(500)
    await write(admin, 'post', '/customers').send({ name: '', email: 'inválido' }).expect(400)
  })

  it('conclui ordem atribuída e preserva preços, histórico e pagamentos parciais', async () => {
    const owner = await customer(`Cliente manutenção ${fixtureSuffix()}`)
    const createdEquipment = await write(admin, 'post', '/equipment')
      .send({ customerId: owner.id, type: 'Impressora', model: 'Laser 200' })
      .expect(201)
    const createdService = await write(admin, 'post', '/services')
      .send({
        name: `Serviço ${fixtureSuffix()}`,
        categoryId: fixtures.category.id,
        price: '150.15',
        estimatedMinutes: 30,
      })
      .expect(201)
    const serviceId = createdService.body.data.id
    const financialReport = async () => {
      const response = await admin.agent.get(`${api}/reports/financial`).expect(200)
      return response.body.data.summary as { billed: string; received: string }
    }
    const cents = (value: string) => BigInt(value.replace('.', ''))
    const before = await financialReport()
    const created = await order(owner.id, {
      equipmentId: createdEquipment.body.data.id,
      technicianId: fixtures.technician.id,
      priority: 'HIGH',
      discount: '0.30',
      items: [{ serviceId, quantity: 2 }],
    })
    expect(created.number).toBeGreaterThan(0)
    expect(created.total).toBe('300.00')
    await write(admin, 'patch', `/services/${serviceId}`).send({ price: '195.00' }).expect(200)
    await write(admin, 'post', `/orders/${created.id}/status`).send({ status: 'COMPLETED' }).expect(409)

    const technician = await signIn(fixtures.technician)
    await transition(technician, created.id, 'DIAGNOSIS')
    await write(technician, 'patch', `/orders/${created.id}`)
      .send({ diagnosis: 'Rolamento danificado.' })
      .expect(200)
    await transition(technician, created.id, 'AWAITING_APPROVAL')
    await write(technician, 'post', `/orders/${created.id}/status`)
      .send({ status: 'APPROVED' })
      .expect(403)
    await transition(admin, created.id, 'APPROVED')
    await transition(technician, created.id, 'IN_PROGRESS')

    const paymentPath = `/orders/${created.id}/payments`
    const first = { amount: '80.35', method: 'PIX', idempotencyKey: randomUUID() }
    const partial = await write(admin, 'post', paymentPath).send(first).expect(201)
    const replay = await write(admin, 'post', paymentPath).send(first)
    expect(replay.status).toBeLessThan(300)
    expect(replay.body.data.id).toBe(partial.body.data.id)
    const snapshot = await admin.agent.get(`${api}/orders/${created.id}`).expect(200)
    expect(snapshot.body.data).toMatchObject({
      total: '300.00',
      paid: '80.35',
      financialStatus: 'PARTIAL',
    })
    expect(snapshot.body.data.items).toEqual([expect.objectContaining({ unitPrice: '150.15' })])
    const whileOpen = await financialReport()
    expect(whileOpen.billed).toBe(before.billed)
    expect(cents(whileOpen.received) - cents(before.received)).toBe(8035n)

    const overpayment = await write(admin, 'post', paymentPath).send({
      amount: '219.66',
      method: 'PIX',
      idempotencyKey: randomUUID(),
    })
    expect(overpayment.status).toBe(409)
    await write(admin, 'post', paymentPath)
      .send({ amount: '219.65', method: 'DEBIT_CARD', idempotencyKey: randomUUID() })
      .expect(201)
    await write(technician, 'patch', `/orders/${created.id}`)
      .send({ executedItemIds: [snapshot.body.data.items[0].id] })
      .expect(200)
    await transition(technician, created.id, 'COMPLETED')
    const details = await admin.agent.get(`${api}/orders/${created.id}`).expect(200)
    expect(details.body.data).toMatchObject({
      status: 'COMPLETED',
      paid: '300.00',
      financialStatus: 'PAID',
    })
    expect(details.body.data.history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toStatus: 'COMPLETED',
          actorId: fixtures.technician.id,
          createdAt: expect.any(String),
        }),
      ]),
    )
    const after = await financialReport()
    expect(cents(after.billed) - cents(before.billed)).toBe(30_000n)
    expect(cents(after.received) - cents(before.received)).toBe(30_000n)
    await admin.agent
      .get(`${api}/orders/${created.id}/pdf`)
      .expect('Content-Type', /application\/pdf/)
      .expect(200)
  })

  it('resiste a pagamentos concorrentes que juntos superariam o saldo', async () => {
    const owner = await customer(`Cliente concorrência ${fixtureSuffix()}`)
    const created = await order(owner.id, { items: [{ serviceId: fixtures.service.id, quantity: 1 }] })
    for (const status of ['DIAGNOSIS', 'AWAITING_APPROVAL', 'APPROVED']) {
      await transition(admin, created.id, status)
    }
    const recordPayment = () =>
      write(admin, 'post', `/orders/${created.id}/payments`).send({
        amount: '100.00',
        method: 'PIX',
        idempotencyKey: randomUUID(),
      })
    const results = await Promise.all([recordPayment(), recordPayment()])
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409])
    const snapshot = await admin.agent.get(`${api}/orders/${created.id}`).expect(200)
    expect(snapshot.body.data).toMatchObject({
      total: '150.00',
      paid: '100.00',
      financialStatus: 'PARTIAL',
    })
    expect(snapshot.body.data.payments).toHaveLength(1)
  })

  it('protege ordens de terceiros e restringe dados financeiros por perfil', async () => {
    const owner = await customer(`Cliente restrito ${fixtureSuffix()}`)
    const assigned = await order(owner.id, {
      technicianId: fixtures.technician.id,
      items: [{ serviceId: fixtures.service.id, quantity: 1 }],
    })
    const unassigned = await order(owner.id)
    const technician = await signIn(fixtures.technician)
    const detail = await technician.agent.get(`${api}/orders/${assigned.id}`).expect(200)
    expect(detail.body.data).not.toHaveProperty('total')
    expect(detail.body.data.items[0]).not.toHaveProperty('unitPrice')
    await technician.agent.get(`${api}/orders/${unassigned.id}`).expect(404)
    await technician.agent.get(`${api}/orders/${assigned.id}/payments`).expect(403)
    const list = await technician.agent.get(`${api}/orders`).query({ customerId: owner.id }).expect(200)
    expect(list.body.data).toEqual([expect.objectContaining({ id: assigned.id })])

    const attendant = await signIn(fixtures.attendant)
    await attendant.agent.get(`${api}/services`).expect(200)
    await attendant.agent.get(`${api}/users`).expect(403)
    await attendant.agent.get(`${api}/reports/financial`).expect(403)
    await write(attendant, 'post', `/orders/${assigned.id}/payments`)
      .send({ amount: '1.00', method: 'PIX', idempotencyKey: randomUUID() })
      .expect(403)
  })

  it('exige justificativa para cancelar e mantém as alterações no histórico', async () => {
    const owner = await customer(`Cliente cancelamento ${fixtureSuffix()}`)
    const created = await order(owner.id)
    const missingReason = await write(admin, 'post', `/orders/${created.id}/status`).send({
      status: 'CANCELED',
    })
    expect(missingReason.status).toBeGreaterThanOrEqual(400)
    expect(missingReason.status).toBeLessThan(500)
    const reason = 'Cliente solicitou cancelamento antes do diagnóstico.'
    await write(admin, 'post', `/orders/${created.id}/status`)
      .send({ status: 'CANCELED', reason })
      .expect(200)
    const details = await admin.agent.get(`${api}/orders/${created.id}`).expect(200)
    expect(details.body.data).toMatchObject({ status: 'CANCELED', cancellationReason: reason })
    expect(details.body.data.history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ toStatus: 'CANCELED', actorId: fixtures.admin.id }),
      ]),
    )
  })

  it('expõe indicadores e exporta relatório financeiro para o administrador', async () => {
    const dashboard = await admin.agent.get(`${api}/dashboard`).expect(200)
    expect(dashboard.body.data).toEqual(
      expect.objectContaining({
        operations: expect.objectContaining({
          total: expect.any(Number),
          completed: expect.any(Number),
        }),
        recent: expect.any(Array),
        financial: expect.objectContaining({ billed: expect.any(String), received: expect.any(String) }),
      }),
    )
    await admin.agent.get(`${api}/reports/financial`).expect(200)
    await admin.agent
      .get(`${api}/reports/financial.csv`)
      .expect('Content-Type', /text\/csv/)
      .expect(200)
  })
})

describe('conciliação financeira por data do evento', () => {
  it('separa faturamento de recebimentos em três dias no fuso da oficina', async () => {
    const serviceId = fixtures.service.id
    const owner = await customer('Cliente fictício de conciliação')
    const created = await order(owner.id, {
      technicianId: fixtures.technician.id,
      items: [{ serviceId, quantity: 1, unitPrice: '180.00' }],
    })
    expect(created.total).toBe('180.00')
    const technician = await signIn(fixtures.technician)
    await transition(technician, created.id, 'DIAGNOSIS')
    await write(technician, 'patch', `/orders/${created.id}`)
      .send({ diagnosis: 'Defeito simulado.' })
      .expect(200)
    await transition(technician, created.id, 'AWAITING_APPROVAL')
    await transition(admin, created.id, 'APPROVED')
    await transition(technician, created.id, 'IN_PROGRESS')
    const path = `/orders/${created.id}`
    const first = await write(admin, 'post', `${path}/payments`)
      .send({ amount: '60.00', method: 'PIX', idempotencyKey: randomUUID() })
      .expect(201)
    const partial = await admin.agent.get(`${api}${path}`).expect(200)
    expect(partial.body.data).toMatchObject({ paid: '60.00', pending: '120.00' })
    await write(technician, 'patch', path)
      .send({ executedItemIds: [partial.body.data.items[0].id] })
      .expect(200)
    await transition(technician, created.id, 'COMPLETED')
    const second = await write(admin, 'post', `${path}/payments`)
      .send({ amount: '120.00', method: 'DEBIT_CARD', idempotencyKey: randomUUID() })
      .expect(201)
    const paid = await admin.agent.get(`${api}${path}`).expect(200)
    expect(paid.body.data).toMatchObject({
      total: '180.00',
      paid: '180.00',
      pending: '0.00',
      financialStatus: 'PAID',
    })

    // Ano fixo no passado para não misturar dados de outros testes. Horários UTC
    // cruzam a meia-noite e ainda pertencem ao dia anterior em São Paulo.
    const year = 2020
    const day = (n: number) => `${year}-12-${n}`
    const eventTime = (n: number) => new Date(`${day(n + 1)}T01:30:00.000Z`)
    await db.$transaction([
      db.order.update({ where: { id: created.id }, data: { completedAt: eventTime(12) } }),
      db.payment.update({ where: { id: first.body.data.id }, data: { paidAt: eventTime(11) } }),
      db.payment.update({ where: { id: second.body.data.id }, data: { paidAt: eventTime(13) } }),
    ])

    const report = async (start: number, end: number, billed: string, received: string) => {
      const result = await admin.agent
        .get(`${api}/reports/financial`)
        .query({ start: day(start), end: day(end) })
        .expect(200)
      expect(result.body.data.summary).toMatchObject({ billed, received })
    }
    try {
      await report(11, 11, '0.00', '60.00')
      await report(12, 12, '180.00', '0.00')
      await report(13, 13, '0.00', '120.00')
      await report(11, 13, '180.00', '180.00')
    } finally {
      await db.$transaction([
        db.payment.deleteMany({ where: { orderId: created.id } }),
        db.orderHistory.deleteMany({ where: { orderId: created.id } }),
        db.orderItem.deleteMany({ where: { orderId: created.id } }),
        db.order.delete({ where: { id: created.id } }),
      ])
    }
  })
})
