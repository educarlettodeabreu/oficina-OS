import { describe, expect, it } from 'vitest'
import {
  assertTransition,
  calculateFinancialStatus,
  calculateOrderTotal,
} from '../../apps/api/src/operations/rules'
import { moneySchema, pageQuery, queryDate } from '../../apps/api/src/operations/validation'
import { changePasswordSchema, loginSchema } from '../../apps/api/src/auth/schemas'

describe('cálculos monetários', () => {
  it('mantém os centavos e combina descontos por item e por ordem', () => {
    const result = calculateOrderTotal(
      [
        { quantity: 3, unitPrice: '0.10', discount: '0.01' },
        { quantity: 1, unitPrice: '9.99' },
      ],
      '0.28',
    )
    expect(result.items.map((amount) => amount.toFixed(2))).toEqual(['0.29', '9.99'])
    expect(result.total.toFixed(2)).toBe('10.00')
  })

  it('impede descontos que ultrapassam o valor do item ou da ordem', () => {
    expect(() => calculateOrderTotal([{ quantity: 1, unitPrice: '10', discount: '10.01' }])).toThrow()
    expect(() => calculateOrderTotal([{ quantity: 1, unitPrice: '10' }], '10.01')).toThrow()
  })

  it.each([
    ['100.00', '0', 'PENDING'],
    ['100.00', '6.50', 'PARTIAL'],
    ['100.00', '100', 'PAID'],
  ])('classifica um total de %s com recebimento de %s como %s', (total, paid, status) => {
    expect(calculateFinancialStatus(total, paid)).toBe(status)
  })

  it('impede um total recebido maior que o valor da ordem', () => {
    expect(() => calculateFinancialStatus('100.00', '100.01')).toThrow()
  })
})

describe('transições de ordem', () => {
  it('permite as etapas usuais e o retorno após a chegada de peças', () => {
    expect(() => assertTransition('OPEN', 'DIAGNOSIS', 'ADMIN')).not.toThrow()
    expect(() => assertTransition('IN_PROGRESS', 'AWAITING_PARTS', 'TECHNICIAN')).not.toThrow()
    expect(() => assertTransition('AWAITING_PARTS', 'IN_PROGRESS', 'TECHNICIAN')).not.toThrow()
  })

  it('bloqueia saltos de etapa e a reabertura de estados terminais', () => {
    expect(() => assertTransition('OPEN', 'COMPLETED', 'ADMIN')).toThrow()
    expect(() => assertTransition('DELIVERED', 'OPEN', 'ADMIN')).toThrow()
    expect(() => assertTransition('CANCELED', 'OPEN', 'ADMIN')).toThrow()
  })

  it('reserva a aprovação comercial para os perfis autorizados', () => {
    expect(() => assertTransition('AWAITING_APPROVAL', 'APPROVED', 'TECHNICIAN')).toThrow()
    expect(() => assertTransition('AWAITING_APPROVAL', 'APPROVED', 'ADMIN')).not.toThrow()
  })
})

describe('validação de entradas', () => {
  it('aceita centavos em formato brasileiro e rejeita precisão excessiva', () => {
    expect(moneySchema.parse(' 15,20 ')).toBe('15.20')
    expect(moneySchema.safeParse('15.201').success).toBe(false)
    expect(moneySchema.safeParse('-0.10').success).toBe(false)
  })

  it('limita paginação e aceita apenas datas reais', () => {
    expect(pageQuery.safeParse({ page: 0 }).success).toBe(false)
    expect(pageQuery.safeParse({ pageSize: 101 }).success).toBe(false)
    expect(queryDate.safeParse('2025-02-29').success).toBe(false)
    expect(queryDate.parse('2024-02-29')).toBe('2024-02-29')
  })

  it('normaliza o e-mail e limita senhas ao tamanho efetivo suportado pelo bcrypt', () => {
    expect(loginSchema.parse({ email: '  PESSOA@EXAMPLE.TEST ', password: 'limite' }).email).toBe(
      'pessoa@example.test',
    )
    expect(
      loginSchema.safeParse({ email: 'pessoa@example.test', password: 'ç'.repeat(37) }).success,
    ).toBe(false)
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'senha-completa',
        newPassword: 'senha-completa',
      }).success,
    ).toBe(false)
  })
})
