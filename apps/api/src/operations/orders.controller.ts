import type { RequestHandler } from 'express'
import { renderOrderPdf } from './order-pdf.js'
import { orderBody, orderPatch, orderQuery, orderStatusBody, paymentBody } from './orders.schemas.js'
import {
  changeOrderStatus,
  createOrder,
  getOrder,
  listOrderHistory,
  listOrderPayments,
  listOrders,
  recordPayment,
  updateOrder,
} from './orders.service.js'
import { idParams, pageQuery } from './validation.js'

export const orderController = {
  list: async (req, res) => {
    res.json(await listOrders(req, orderQuery.parse(req.query)))
  },
  detail: async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json({ data: await getOrder(req, id) })
  },
  create: async (req, res) => {
    const data = await createOrder(req, orderBody.parse(req.body))
    res.status(201).json({ data })
  },
  update: async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json({ data: await updateOrder(req, id, orderPatch.parse(req.body)) })
  },
  changeStatus: async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json({ data: await changeOrderStatus(req, id, orderStatusBody.parse(req.body)) })
  },
  history: async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json(await listOrderHistory(req, id, pageQuery.parse(req.query)))
  },
  payments: async (req, res) => {
    const { id } = idParams.parse(req.params)
    res.json(await listOrderPayments(req, id, pageQuery.parse(req.query)))
  },
  recordPayment: async (req, res) => {
    const { id } = idParams.parse(req.params)
    const { payment, created } = await recordPayment(req, id, paymentBody.parse(req.body))
    res.status(created ? 201 : 200).json({ data: payment })
  },
  pdf: async (req, res) => {
    const { id } = idParams.parse(req.params)
    const order = await getOrder(req, id)
    await renderOrderPdf(req, res, order)
  },
} satisfies Record<string, RequestHandler>
