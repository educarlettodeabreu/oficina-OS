import type { Request, Response } from 'express'
import PDFDocument from 'pdfkit'
import { financialLabels, priorityLabels, statusLabels } from '@ordem/shared'
import { getSettings } from '../admin/service.js'
import type { getOrder } from './orders.service.js'

type OrderDetail = Awaited<ReturnType<typeof getOrder>>

const ink = '#17243c'
const secondary = '#4b5970'
const accent = '#2258cf'
const border = '#dbe2ee'
const edge = 50
const width = 495
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function brl(value: unknown) {
  return currency.format(Number(value))
}

export async function renderOrderPdf(req: Request, res: Response, order: OrderDetail) {
  const company = await getSettings()
  const filename = 'ordem-' + String(order.number).padStart(4, '0') + '.pdf'
  const date = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: company.timezone,
  })
  const when = (value: Date | string | null | undefined) => (value ? date.format(new Date(value)) : '—')
  const document = new PDFDocument({
    size: 'A4',
    margin: edge,
    bufferPages: true,
    info: {
      Title: 'Ordem de serviço ' + order.number,
      Author: company.name,
    },
  })

  res.type('application/pdf')
  res.setHeader(
    'Content-Disposition',
    req.query.download === 'true'
      ? 'attachment; filename="' + filename + '"'
      : 'inline; filename="' + filename + '"',
  )
  document.pipe(res)

  const ensure = (height: number) => {
    if (document.y + height > document.page.height - edge - 35) document.addPage()
  }
  const section = (heading: string) => {
    ensure(65)
    document.moveDown(0.85).font('Helvetica-Bold').fontSize(12).fillColor(ink).text(heading)
    document.moveDown(0.45)
  }
  const paragraph = (value: string) => {
    document.font('Helvetica').fontSize(10).fillColor(secondary).text(value, { width, lineGap: 2 })
    document.moveDown(0.3)
  }

  document.rect(edge, 44, 28, 4).fill(accent)
  document.font('Helvetica-Bold').fontSize(15).fillColor(ink).text(company.name, edge, 60, { width })
  const companyContact = [company.document, company.phone, company.email, company.address]
    .filter(Boolean)
    .join('  •  ')
  if (companyContact) paragraph(companyContact)
  document.moveDown(1.35).font('Helvetica-Bold').fontSize(26).fillColor(ink).text('Ordem de serviço')
  document
    .font('Helvetica')
    .fontSize(11)
    .fillColor(accent)
    .text('#' + String(order.number).padStart(4, '0') + '  •  ' + statusLabels[order.status])
  document.moveDown(1)
  document
    .moveTo(edge, document.y)
    .lineTo(edge + width, document.y)
    .strokeColor(border)
    .stroke()

  section('Identificação')
  paragraph('Cliente: ' + order.customer.name)
  if (order.equipment) {
    const description = [order.equipment.type, order.equipment.brand, order.equipment.model]
      .filter(Boolean)
      .join(' · ')
    paragraph(
      'Equipamento: ' +
        description +
        (order.equipment.serialNumber ? '  •  Série: ' + order.equipment.serialNumber : ''),
    )
  }
  paragraph(
    'Técnico: ' +
      (order.technician?.name ?? 'A definir') +
      '  •  Prioridade: ' +
      priorityLabels[order.priority],
  )
  paragraph('Abertura: ' + when(order.createdAt) + '  •  Prazo: ' + when(order.dueAt))
  if (order.completedAt) paragraph('Conclusão: ' + when(order.completedAt))
  if (order.deliveredAt) paragraph('Entrega: ' + when(order.deliveredAt))

  section('Problema relatado')
  paragraph(order.problem)
  if (order.diagnosis) {
    section('Diagnóstico técnico')
    paragraph(order.diagnosis)
  }
  if (order.cancellationReason) {
    section('Cancelamento')
    paragraph(order.cancellationReason)
  }

  section('Serviços da ordem')
  if (!order.items.length) paragraph('Nenhum serviço registrado.')
  for (const item of order.items) {
    document.font('Helvetica-Bold').fontSize(10)
    const title = item.quantity + ' × ' + item.name
    const rowHeight = document.heightOfString(title, { width }) + 32
    ensure(rowHeight)
    document.fillColor(ink).text(title, { width })
    const description = item.executed ? 'Executado' : 'Solicitado'
    if ('unitPrice' in item && 'total' in item) {
      paragraph(description + '  •  Unitário: ' + brl(item.unitPrice) + '  •  Total: ' + brl(item.total))
    } else {
      paragraph(description)
    }
  }

  if ('total' in order && 'financialStatus' in order) {
    section('Resumo financeiro')
    ensure(85)
    if ('subtotal' in order && 'discount' in order) {
      paragraph(
        'Subtotal dos itens: ' + brl(order.subtotal) + '  •  Desconto da ordem: ' + brl(order.discount),
      )
    }
    document
      .font('Helvetica-Bold')
      .fontSize(13)
      .fillColor(ink)
      .text('Total: ' + brl(order.total))
    if ('paid' in order) paragraph('Recebido: ' + brl(order.paid))
    paragraph('Situação: ' + financialLabels[order.financialStatus as keyof typeof financialLabels])
  }

  const pages = document.bufferedPageRange()
  for (let index = pages.start; index < pages.start + pages.count; index++) {
    document.switchToPage(index)
    document
      .font('Helvetica')
      .fontSize(8)
      .fillColor(secondary)
      .text('Oficina OS · ' + (index + 1) + ' / ' + pages.count, edge, document.page.height - edge - 4, {
        width,
        align: 'right',
        lineBreak: false,
      })
  }
  document.end()
}
