import { Router } from 'express'
import { requirePermission } from '../middleware/auth.js'
import {
  categoryController,
  customerController,
  equipmentController,
  serviceController,
} from './catalog.controller.js'
import { orderController } from './orders.controller.js'

export const operationsRouter = Router()

const customersRead = requirePermission('customers:read')
const customersWrite = requirePermission('customers:write')
operationsRouter
  .route('/customers')
  .get(customersRead, customerController.list)
  .post(customersWrite, customerController.create)
operationsRouter
  .route('/customers/:id')
  .get(customersRead, customerController.detail)
  .patch(customersWrite, customerController.update)
  .delete(customersWrite, customerController.archive)

const equipmentRead = requirePermission('equipment:read')
const equipmentWrite = requirePermission('equipment:write')
operationsRouter
  .route('/equipment')
  .get(equipmentRead, equipmentController.list)
  .post(equipmentWrite, equipmentController.create)
operationsRouter
  .route('/equipment/:id')
  .get(equipmentRead, equipmentController.detail)
  .patch(equipmentWrite, equipmentController.update)

const catalogRead = requirePermission('services:read')
const catalogWrite = requirePermission('services:write')
operationsRouter
  .route('/categories')
  .get(catalogRead, categoryController.list)
  .post(catalogWrite, categoryController.create)
operationsRouter
  .route('/categories/:id')
  .get(catalogRead, categoryController.detail)
  .patch(catalogWrite, categoryController.update)
  .delete(catalogWrite, categoryController.archive)
operationsRouter
  .route('/services')
  .get(catalogRead, serviceController.list)
  .post(catalogWrite, serviceController.create)
operationsRouter
  .route('/services/:id')
  .get(catalogRead, serviceController.detail)
  .patch(catalogWrite, serviceController.update)
  .delete(catalogWrite, serviceController.archive)

const ordersRead = requirePermission('orders:read')
const ordersWrite = requirePermission('orders:write')
const ordersEdit = requirePermission('orders:write', 'orders:technical')
operationsRouter
  .route('/orders')
  .get(ordersRead, orderController.list)
  .post(ordersWrite, orderController.create)
operationsRouter
  .route('/orders/:id')
  .get(ordersRead, orderController.detail)
  .patch(ordersEdit, orderController.update)
operationsRouter.get('/orders/:id/pdf', ordersRead, orderController.pdf)
operationsRouter.get('/orders/:id/history', ordersRead, orderController.history)
operationsRouter.post('/orders/:id/status', ordersEdit, orderController.changeStatus)
operationsRouter
  .route('/orders/:id/payments')
  .get(requirePermission('payments:read'), orderController.payments)
  .post(requirePermission('payments:write'), orderController.recordPayment)
