export type Customer = {
  id: string
  name: string
  document: string | null
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  archivedAt: string | null
  createdAt: string
  equipment?: Equipment[]
  orders?: Order[]
}

export type Equipment = {
  id: string
  customerId: string
  customer?: { id: string; name: string }
  type: string
  brand: string | null
  model: string | null
  serialNumber: string | null
  description: string | null
  condition: string | null
  notes: string | null
  createdAt: string
  orders?: Order[]
}

export type Category = { id: string; name: string; description: string | null; active: boolean }

export type Service = {
  id: string
  categoryId: string
  category?: Category
  name: string
  description: string | null
  price: string
  estimatedMinutes: number | null
  active: boolean
}

export type Person = { id: string; name: string }
export type History = {
  id: string
  actor?: Person | null
  action: string
  fromStatus?: string | null
  toStatus?: string | null
  details?: { reason?: string } | null
  createdAt: string
}
export type Payment = {
  id: string
  amount: string
  method: string
  paidAt: string
  notes?: string | null
}
export type OrderItem = {
  id: string
  serviceId: string
  name: string
  quantity: number
  unitPrice?: string
  discount?: string
  total?: string
  executed: boolean
}
export type Order = {
  id: string
  number: number
  customerId: string
  customer?: Person
  equipmentId?: string | null
  equipment?: Equipment | null
  technicianId?: string | null
  technician?: Person | null
  problem: string
  diagnosis?: string | null
  technicalNotes?: string | null
  internalNotes?: string | null
  status: string
  priority: string
  dueAt?: string | null
  completedAt?: string | null
  deliveredAt?: string | null
  canceledAt?: string | null
  cancellationReason?: string | null
  createdAt: string
  updatedAt: string
  subtotal?: string
  total?: string
  paid?: string
  pending?: string
  discount?: string
  financialStatus?: string
  items?: OrderItem[]
  history?: History[]
  payments?: Payment[]
}
