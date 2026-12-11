import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import { fixturePassword, fixtureSuffix } from './database'

const defaultPermissions = {
  ADMIN: [],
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

export async function provisionFixtures(databaseUrl: string) {
  const prisma = new PrismaClient({ datasourceUrl: databaseUrl })
  const suffix = fixtureSuffix()
  const password = fixturePassword()
  const passwordHash = await bcrypt.hash(password, 10)

  async function user(roleName: keyof typeof defaultPermissions, name: string) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      create: { name: roleName },
      update: {},
    })
    for (const key of defaultPermissions[roleName]) {
      const permission = await prisma.permission.upsert({ where: { key }, create: { key }, update: {} })
      await prisma.role.update({
        where: { id: role.id },
        data: { permissions: { connect: { id: permission.id } } },
      })
    }
    const account = await prisma.user.create({
      data: {
        name: `${name} ${suffix}`,
        email: `${roleName.toLowerCase()}-${suffix}@example.test`,
        roleId: role.id,
        passwordHash,
      },
      select: { id: true, name: true, email: true },
    })
    return { ...account, password }
  }

  try {
    const admin = await user('ADMIN', 'Administrador QA')
    const technician = await user('TECHNICIAN', 'Técnico QA')
    const attendant = await user('ATTENDANT', 'Atendente QA')
    const category = await prisma.category.create({ data: { name: `Manutenção QA ${suffix}` } })
    const service = await prisma.service.create({
      data: {
        categoryId: category.id,
        name: `Reparo QA ${suffix}`,
        price: '150.00',
        estimatedMinutes: 60,
      },
    })
    const assignedOrder = await prisma.order.create({
      data: {
        customer: { create: { name: `Cliente com histórico de manutenção ${suffix}` } },
        technician: { connect: { id: technician.id } },
        problem: `Equipamento perde a conexão de rede após reiniciar ${suffix}`,
      },
      select: { id: true, problem: true },
    })
    return { admin, technician, attendant, category, service, assignedOrder, suffix }
  } finally {
    await prisma.$disconnect()
  }
}
