import type { Request, RequestHandler } from 'express'
import type { z } from 'zod'
import {
  categoryBody,
  categoryPatch,
  categoryQuery,
  customerBody,
  customerPatch,
  customerQuery,
  equipmentBody,
  equipmentPatch,
  equipmentQuery,
  serviceBody,
  servicePatch,
  serviceQuery,
} from './catalog.schemas.js'
import {
  archiveCustomer,
  createCategory,
  createCustomer,
  createEquipment,
  createService,
  getCategory,
  getCustomer,
  getEquipment,
  getService,
  listCategories,
  listCustomers,
  listEquipment,
  listServices,
  updateCategory,
  updateCustomer,
  updateEquipment,
  updateService,
} from './catalog.service.js'
import { idParams } from './validation.js'

function list<T>(schema: z.ZodType<T>, fetch: (query: T) => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    res.json(await fetch(schema.parse(req.query)))
  }
}

function detail(fetch: (id: string) => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json({ data: await fetch(id) })
  }
}

function create<T>(
  schema: z.ZodType<T>,
  save: (req: Request, input: T) => Promise<unknown>,
): RequestHandler {
  return async (req, res) => {
    res.status(201).json({ data: await save(req, schema.parse(req.body)) })
  }
}

function update<T>(
  schema: z.ZodType<T>,
  save: (req: Request, id: string, input: T) => Promise<unknown>,
): RequestHandler {
  return async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json({ data: await save(req, id, schema.parse(req.body)) })
  }
}

function archive(save: (req: Request, id: string) => Promise<unknown>): RequestHandler {
  return async (req, res) => {
    const { id } = idParams.parse(req.params)
    await save(req, id)
    res.status(204).end()
  }
}

export const customerController = {
  list: list(customerQuery, listCustomers),
  detail: detail(getCustomer),
  create: create(customerBody, createCustomer),
  update: update(customerPatch, updateCustomer),
  archive: archive(archiveCustomer),
}

export const equipmentController = {
  list: list(equipmentQuery, listEquipment),
  detail: detail(getEquipment),
  create: create(equipmentBody, createEquipment),
  update: update(equipmentPatch, updateEquipment),
}

export const categoryController = {
  list: list(categoryQuery, listCategories),
  detail: detail(getCategory),
  create: create(categoryBody, createCategory),
  update: update(categoryPatch, updateCategory),
  archive: archive((req, id) => updateCategory(req, id, { active: false })),
}

export const serviceController = {
  list: list(serviceQuery, listServices),
  detail: detail(getService),
  create: create(serviceBody, createService),
  update: update(servicePatch, updateService),
  archive: archive((req, id) => updateService(req, id, { active: false })),
}
