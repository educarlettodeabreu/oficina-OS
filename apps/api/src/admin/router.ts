import { Router } from 'express'
import { requireRole } from '../middleware/auth.js'
import {
  auditQuery,
  createUserSchema,
  idSchema,
  settingsSchema,
  updateUserSchema,
  usersQuery,
} from './schemas.js'
import {
  createUser,
  getSettings,
  getUser,
  listAudit,
  listTechnicians,
  listUsers,
  updateSettings,
  updateUser,
} from './service.js'

export const adminRouter = Router()

adminRouter.get('/users/technicians', requireRole('ADMIN', 'ATTENDANT'), async (_req, res) => {
  res.json({ data: await listTechnicians() })
})

adminRouter.get('/users', requireRole('ADMIN'), async (req, res) => {
  res.json(await listUsers(usersQuery.parse(req.query)))
})

adminRouter.post('/users', requireRole('ADMIN'), async (req, res) => {
  res.status(201).json({ data: await createUser(req, createUserSchema.parse(req.body)) })
})

adminRouter.get('/users/:id', requireRole('ADMIN'), async (req, res) => {
  res.json({ data: await getUser(idSchema.parse(req.params.id)) })
})

adminRouter.patch('/users/:id', requireRole('ADMIN'), async (req, res) => {
  res.json({
    data: await updateUser(req, idSchema.parse(req.params.id), updateUserSchema.parse(req.body)),
  })
})

adminRouter.get('/settings', async (_req, res) => {
  res.json({ data: await getSettings() })
})

adminRouter.patch('/settings', requireRole('ADMIN'), async (req, res) => {
  res.json({ data: await updateSettings(req, settingsSchema.parse(req.body)) })
})

adminRouter.get('/audit', requireRole('ADMIN'), async (req, res) => {
  res.json(await listAudit(auditQuery.parse(req.query)))
})
