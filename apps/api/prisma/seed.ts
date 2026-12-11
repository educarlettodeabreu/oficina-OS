import {
  FinancialStatus,
  OrderStatus,
  PaymentMethod,
  Priority,
  Prisma,
  PrismaClient,
} from '@prisma/client'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

const allPermissions = [
  'customers:read',
  'customers:write',
  'equipment:read',
  'equipment:write',
  'services:read',
  'services:write',
  'orders:read',
  'orders:write',
  'orders:technical',
  'orders:financial',
  'payments:read',
  'payments:write',
  'dashboard:read',
  'reports:operational',
  'reports:financial',
  'users:manage',
  'settings:manage',
  'audit:read',
]

const rolePermissions = {
  ADMIN: allPermissions,
  ATTENDANT: [
    'customers:read',
    'customers:write',
    'equipment:read',
    'equipment:write',
    'services:read',
    'orders:read',
    'orders:write',
    'orders:financial',
    'payments:read',
    'dashboard:read',
    'reports:operational',
  ],
  TECHNICIAN: ['orders:read', 'orders:technical', 'dashboard:read'],
}

type RoleName = keyof typeof rolePermissions

function validatePassword(password: string | undefined, variable: string): string {
  if (!password || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error(`${variable} deve ter pelo menos 12 caracteres e até 72 bytes.`)
  }

  return password
}

function readSeedConfiguration() {
  const demo = process.env.SEED_DEMO === 'true'
  if (demo && process.env.NODE_ENV === 'production') {
    throw new Error('O seed de demonstração é permitido apenas fora de produção.')
  }

  const demoPassword = demo ? validatePassword(process.env.DEMO_PASSWORD, 'DEMO_PASSWORD') : null
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD

  if (Boolean(adminEmail) !== Boolean(adminPassword)) {
    throw new Error('Defina ADMIN_EMAIL e ADMIN_PASSWORD juntos para cadastrar o administrador inicial.')
  }

  if (adminEmail && (adminEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail))) {
    throw new Error('ADMIN_EMAIL deve ser um endereço de e-mail válido.')
  }

  return {
    demoPassword,
    admin: adminEmail
      ? {
          email: adminEmail,
          name: process.env.ADMIN_NAME?.trim().slice(0, 160) || 'Administrador',
          password: validatePassword(adminPassword, 'ADMIN_PASSWORD'),
        }
      : null,
  }
}

async function createBaseData(tx: Prisma.TransactionClient) {
  for (const key of allPermissions) {
    await tx.permission.upsert({ where: { key }, update: {}, create: { key } })
  }

  const roles = new Map<RoleName, string>()

  for (const name of Object.keys(rolePermissions) as RoleName[]) {
    const permissions = rolePermissions[name].map((key) => ({ key }))
    const role = await tx.role.upsert({
      where: { name },
      create: { name, permissions: { connect: permissions } },
      update: { permissions: { set: permissions } },
    })
    roles.set(name, role.id)
  }

  await tx.companySettings.upsert({
    where: { id: 'company' },
    create: { id: 'company', name: 'Oficina OS' },
    update: {},
  })

  return roles
}

async function createDemoUser(
  tx: Prisma.TransactionClient,
  roleId: string,
  name: string,
  address: string,
  passwordHash: string,
) {
  const email = `${address}@demo.oficinaos.test`
  return tx.user.upsert({
    where: { email },
    create: { name, email, roleId, passwordHash },
    update: {},
  })
}

const organizations = [
  { name: 'Mariana Costa', city: 'São Paulo', equipment: ['Notebook', 'Lenovo', 'ThinkPad E14'] },
  { name: 'Rafael Mendes', city: 'São Paulo', equipment: ['Computador', 'Dell', 'OptiPlex 7010'] },
  { name: 'Studio Ipê', city: 'Campinas', equipment: ['Notebook', 'Apple', 'MacBook Air M2'] },
  { name: 'Livraria Horizonte', city: 'Santos', equipment: ['Impressora', 'Epson', 'EcoTank L3250'] },
  {
    name: 'Beatriz Almeida',
    city: 'São Bernardo do Campo',
    equipment: ['Celular', 'Samsung', 'Galaxy S23'],
  },
  { name: 'Paulo Nogueira', city: 'Osasco', equipment: ['Notebook', 'Acer', 'Aspire 5'] },
  { name: 'Sete Grãos Café', city: 'São Paulo', equipment: ['Roteador', 'TP-Link', 'Archer AX55'] },
  { name: 'Luciana Ferreira', city: 'Diadema', equipment: ['Computador', 'HP', 'ProDesk 400'] },
  { name: 'Clínica Caminhos', city: 'São Paulo', equipment: ['Impressora', 'Brother', 'DCP-L2540DW'] },
  { name: 'Renato Cardoso', city: 'Guarulhos', equipment: ['Celular', 'Motorola', 'Edge 40'] },
  { name: 'Ateliê Vila Nova', city: 'Sorocaba', equipment: ['Notebook', 'ASUS', 'VivoBook 15'] },
  { name: 'Camila Freitas', city: 'São Paulo', equipment: ['Monitor', 'LG', 'UltraGear 24'] },
]

const catalog = [
  {
    name: 'Diagnóstico',
    description: 'Avaliação de falhas e emissão de diagnóstico técnico.',
    services: [
      { name: 'Diagnóstico técnico', price: '95.00', minutes: 45 },
      { name: 'Análise de falhas intermitentes', price: '140.00', minutes: 120 },
    ],
  },
  {
    name: 'Manutenção',
    description: 'Serviços preventivos e corretivos de manutenção.',
    services: [
      { name: 'Manutenção preventiva', price: '160.00', minutes: 90 },
      { name: 'Limpeza interna', price: '120.00', minutes: 60 },
      { name: 'Troca de pasta térmica', price: '85.00', minutes: 45 },
    ],
  },
  {
    name: 'Hardware',
    description: 'Substituição, instalação e atualização de componentes.',
    services: [
      { name: 'Substituição de tela', price: '460.00', minutes: 120 },
      { name: 'Instalação de SSD', price: '280.00', minutes: 90 },
      { name: 'Substituição de bateria', price: '290.00', minutes: 75 },
      { name: 'Ampliação de memória', price: '320.00', minutes: 45 },
    ],
  },
  {
    name: 'Software e redes',
    description: 'Configuração de sistemas, dados e infraestrutura local.',
    services: [
      { name: 'Instalação de sistema operacional', price: '210.00', minutes: 120 },
      { name: 'Backup e restauração', price: '185.00', minutes: 150 },
      { name: 'Configuração de rede', price: '220.00', minutes: 90 },
    ],
  },
]

const scenarios = [
  { status: OrderStatus.OPEN, report: 'O equipamento deixou de ligar durante o uso.' },
  { status: OrderStatus.DIAGNOSIS, report: 'A imagem pisca após alguns minutos em funcionamento.' },
  {
    status: OrderStatus.AWAITING_APPROVAL,
    report: 'A bateria descarrega rapidamente e não completa a recarga.',
  },
  {
    status: OrderStatus.APPROVED,
    report: 'Solicitada atualização de armazenamento e migração dos dados.',
  },
  { status: OrderStatus.IN_PROGRESS, report: 'Lentidão durante a abertura de programas de trabalho.' },
  { status: OrderStatus.AWAITING_PARTS, report: 'Conector de alimentação com folga e interrupções.' },
  { status: OrderStatus.COMPLETED, report: 'Desligamentos sob carga em dias de maior temperatura.' },
  {
    status: OrderStatus.DELIVERED,
    report: 'Solicitada manutenção preventiva e validação dos periféricos.',
  },
  { status: OrderStatus.CANCELED, report: 'Ruído forte durante a inicialização do equipamento.' },
]

const priorityCycle = [Priority.NORMAL, Priority.NORMAL, Priority.HIGH, Priority.LOW, Priority.URGENT]
const paymentMethods = [
  PaymentMethod.PIX,
  PaymentMethod.CREDIT_CARD,
  PaymentMethod.DEBIT_CARD,
  PaymentMethod.TRANSFER,
  PaymentMethod.CASH,
]

const completionPath = [
  OrderStatus.OPEN,
  OrderStatus.DIAGNOSIS,
  OrderStatus.AWAITING_APPROVAL,
  OrderStatus.APPROVED,
  OrderStatus.IN_PROGRESS,
  OrderStatus.COMPLETED,
  OrderStatus.DELIVERED,
]
const hour = 3_600_000
const day = 24 * hour

function demoId(group: string, index: number) {
  return `cdemo${group.padEnd(9, '0')}${String(index).padStart(11, '0')}`
}

function historyPath(status: OrderStatus): OrderStatus[] {
  if (status === OrderStatus.CANCELED) return [OrderStatus.OPEN, OrderStatus.CANCELED]
  if (status === OrderStatus.AWAITING_PARTS) {
    return [...completionPath.slice(0, 5), OrderStatus.AWAITING_PARTS]
  }

  return completionPath.slice(0, completionPath.indexOf(status) + 1)
}

function dateSince(now: Date, monthsAgo: number, index: number) {
  if (monthsAgo === 0) return new Date(now.getTime() - (12 + index * 11) * hour)

  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 3 + ((index * 3) % 24), 13),
  )
}

async function seedDemonstration(
  tx: Prisma.TransactionClient,
  roleIds: Map<RoleName, string>,
  passwordHash: string,
) {
  const adminRole = roleIds.get('ADMIN')!
  const attendantRole = roleIds.get('ATTENDANT')!
  const technicianRole = roleIds.get('TECHNICIAN')!
  const admin = await createDemoUser(tx, adminRole, 'Alex Ferreira', 'admin', passwordHash)
  const attendant = await createDemoUser(tx, attendantRole, 'Juliana Melo', 'atendente', passwordHash)
  const technicians = [
    await createDemoUser(tx, technicianRole, 'Diego Santos', 'tecnico', passwordHash),
    await createDemoUser(tx, technicianRole, 'Fernanda Reis', 'tecnico.fernanda', passwordHash),
    await createDemoUser(tx, technicianRole, 'Bruno Lima', 'tecnico.bruno', passwordHash),
  ]

  const customersAndEquipment = []
  for (const [index, organization] of organizations.entries()) {
    const id = demoId('customer', index)
    const customer = await tx.customer.upsert({
      where: { id },
      create: {
        id,
        name: organization.name,
        email: `cliente${index + 1}@example.test`,
        phone: `(11) 90000-${String(index + 1).padStart(4, '0')}`,
        address: `${organization.city}, SP`,
      },
      update: {},
    })
    const equipmentId = demoId('equipment', index)
    const [type, brand, model] = organization.equipment
    const equipment = await tx.equipment.upsert({
      where: { id: equipmentId },
      create: {
        id: equipmentId,
        customerId: customer.id,
        type,
        brand,
        model,
        serialNumber: `DEMO-${String(2800 + index)}`,
        condition: index % 3 === 0 ? 'Marcas leves de uso na carcaça' : 'Bom estado aparente',
      },
      update: {},
    })
    customersAndEquipment.push({ customer, equipment })
  }

  const allServices = []
  for (const entry of catalog) {
    const category = await tx.category.upsert({
      where: { name: entry.name },
      create: { name: entry.name, description: entry.description },
      update: {},
    })
    for (const service of entry.services) {
      const id = demoId('service', allServices.length)
      const result = await tx.service.upsert({
        where: { id },
        create: {
          id,
          categoryId: category.id,
          name: service.name,
          price: service.price,
          estimatedMinutes: service.minutes,
        },
        update: {},
      })
      allServices.push(result)
    }
  }

  const now = new Date()
  let index = 0
  for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo -= 1) {
    const count = monthsAgo === 0 ? 18 : 7 + (monthsAgo % 3)
    for (let itemIndex = 0; itemIndex < count; itemIndex += 1) {
      const id = demoId('order', index)
      if (await tx.order.findUnique({ where: { id }, select: { id: true } })) {
        index += 1
        continue
      }

      const { customer, equipment } = customersAndEquipment[index % customersAndEquipment.length]
      const technician = technicians[index % technicians.length]
      const service = allServices[index % allServices.length]
      const extra = allServices[(index + 4) % allServices.length]
      const scenario = scenarios[index % scenarios.length]
      const status =
        monthsAgo === 0
          ? scenario.status
          : index % 8 === 0
            ? OrderStatus.CANCELED
            : index % 4 === 0
              ? OrderStatus.COMPLETED
              : OrderStatus.DELIVERED
      const completed = status === OrderStatus.COMPLETED || status === OrderStatus.DELIVERED
      const services = index % 4 === 0 ? [service, extra] : [service]
      const createdAt = dateSince(now, monthsAgo, itemIndex)
      const eventTime = (hoursLater: number) => new Date(createdAt.getTime() + hour * hoursLater)
      const dueAt = new Date(createdAt.getTime() + day * (index % 4 === 0 ? 1 : 5))

      const subtotal = services.reduce(
        (amount, selected) => amount.plus(selected.price),
        new Prisma.Decimal(0),
      )
      const discount = new Prisma.Decimal(index % 5 === 0 && subtotal.gte(15) ? 15 : 0)
      const total = subtotal.minus(discount)
      const paid = completed
        ? index % 6 === 0
          ? total.mul('0.4').toDecimalPlaces(2)
          : index % 9 === 0
            ? new Prisma.Decimal(0)
            : total
        : new Prisma.Decimal(0)
      const financialStatus = paid.isZero()
        ? FinancialStatus.PENDING
        : paid.eq(total)
          ? FinancialStatus.PAID
          : FinancialStatus.PARTIAL
      const paymentMethod = paymentMethods[index % paymentMethods.length]
      const cancellationReason =
        status === OrderStatus.CANCELED ? 'Cliente desistiu do atendimento.' : null
      const path = historyPath(status)

      await tx.order.create({
        data: {
          id,
          customerId: customer.id,
          equipmentId: equipment.id,
          technicianId: status === OrderStatus.OPEN ? null : technician.id,
          problem: scenario.report,
          diagnosis: completed
            ? 'Inspeção e testes de bancada confirmaram a necessidade do serviço.'
            : undefined,
          technicalNotes: completed ? 'Testes finais realizados com sucesso.' : undefined,
          status,
          priority: priorityCycle[index % priorityCycle.length],
          dueAt,
          completedAt: completed ? eventTime(5) : null,
          deliveredAt: status === OrderStatus.DELIVERED ? eventTime(6) : null,
          canceledAt: status === OrderStatus.CANCELED ? eventTime(1) : null,
          cancellationReason,
          subtotal,
          discount,
          total,
          paid,
          financialStatus,
          createdAt,
          updatedAt: eventTime(paid.gt(0) ? 7 : path.length - 1),
          items: {
            create: services.map((selected) => ({
              serviceId: selected.id,
              name: selected.name,
              quantity: 1,
              unitPrice: selected.price,
              total: selected.price,
              executed: completed,
            })),
          },
          history: {
            create: path
              .map((toStatus, step) => ({
                actorId: step === 0 ? attendant.id : admin.id,
                action: step === 0 ? 'CREATED' : 'STATUS_CHANGED',
                fromStatus: path[step - 1],
                toStatus,
                createdAt: eventTime(step),
                details: toStatus === OrderStatus.CANCELED ? { reason: cancellationReason } : undefined,
              }))
              .concat(
                paid.gt(0)
                  ? [
                      {
                        actorId: admin.id,
                        action: 'PAYMENT_RECORDED',
                        fromStatus: status,
                        toStatus: status,
                        createdAt: eventTime(7),
                        details: undefined,
                      },
                    ]
                  : [],
              ),
          },
          payments: paid.gt(0)
            ? {
                create: {
                  amount: paid,
                  method: paymentMethod,
                  paidAt: eventTime(7),
                  idempotencyKey: `demo-pay-${id}`,
                  createdById: admin.id,
                  createdAt: eventTime(7),
                },
              }
            : undefined,
        },
      })

      await tx.auditLog.create({
        data: {
          actorId: attendant.id,
          entity: 'ORDER',
          entityId: id,
          action: 'CREATED',
          createdAt,
        },
      })
      if (completed || cancellationReason) {
        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            entity: 'ORDER',
            entityId: id,
            action: 'STATUS_CHANGED',
            details: { status },
            createdAt: eventTime(path.length - 1),
          },
        })
      }

      index += 1
    }
  }
}

async function main() {
  const { admin, demoPassword } = readSeedConfiguration()
  const hashes = await Promise.all([
    admin ? bcrypt.hash(admin.password, 12) : null,
    demoPassword ? bcrypt.hash(demoPassword, 12) : null,
  ])
  const [adminHash, demoHash] = hashes

  await prisma.$transaction(
    async (tx) => {
      const roles = await createBaseData(tx)
      if (admin && adminHash) {
        const roleId = roles.get('ADMIN')!
        const account = await tx.user.upsert({
          where: { email: admin.email },
          create: { name: admin.name, email: admin.email, passwordHash: adminHash, roleId },
          update: {},
        })

        if (account.roleId !== roleId || !account.active) {
          throw new Error('O e-mail informado pertence a um usuário que não é um administrador ativo.')
        }
      }

      if (demoHash) await seedDemonstration(tx, roles, demoHash)
    },
    { timeout: 60_000 },
  )

  console.info(demoHash ? 'Seed de demonstração concluído.' : 'Seed de configuração concluído.')
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Falha ao inicializar a base.')
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
