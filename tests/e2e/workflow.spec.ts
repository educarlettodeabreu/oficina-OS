import { expect, test, type Page } from '@playwright/test'
import { fixturePassword, isolatedDatabaseUrl } from '../support/database'
import { provisionFixtures } from '../support/fixtures'

let fixtures: Awaited<ReturnType<typeof provisionFixtures>>
const browserErrors = new WeakMap<Page, string[]>()

test.beforeAll(async () => {
  fixtures = await provisionFixtures(isolatedDatabaseUrl())
})

test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  browserErrors.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
})

test.afterEach(async ({ page }) => {
  expect(browserErrors.get(page)).toEqual([])
})

async function login(page: Page, account: { email: string; password: string }) {
  await page.goto('/login')
  await page.getByLabel('E-mail', { exact: true }).fill(account.email)
  await page.getByLabel('Senha', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator('nav[aria-label="Navegação principal"]')).toBeAttached()
}

async function changeStatus(page: Page, label: string) {
  await page.getByRole('button', { name: 'Atualizar status' }).click()
  const form = page.getByRole('dialog', { name: 'Atualizar status' })
  await form.getByLabel('Novo status').selectOption({ label })
  await form.getByRole('button', { name: 'Confirmar alteração' }).click()
  await expect(form).toBeHidden()
}

test('admin cadastra cliente, equipamento, ordem, responsável e pagamento até a conclusão', async ({
  page,
}, testInfo) => {
  await login(page, fixtures.admin)
  const navigation = page.getByRole('navigation', { name: 'Navegação principal' })
  const clientName = `Cliente E2E ${fixtures.suffix}`
  const equipmentType = `Notebook E2E ${fixtures.suffix}`
  const problem = `Falha de inicialização ${fixtures.suffix}`

  await navigation.getByRole('link', { name: 'Clientes', exact: true }).click()
  await page.getByRole('button', { name: 'Novo cliente' }).click()
  const clientForm = page.getByRole('dialog', { name: 'Novo cliente' })
  await clientForm.getByLabel('Nome', { exact: true }).fill(clientName)
  await clientForm.getByLabel('Telefone').fill('(11) 95555-0101')
  await clientForm.getByLabel('E-mail').fill(`cliente-${fixtures.suffix}@example.test`)
  await clientForm.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(clientForm).toBeHidden()
  await page.getByRole('searchbox', { name: 'Pesquisar clientes' }).fill(clientName)
  await expect(page.getByText(clientName, { exact: true })).toBeVisible()

  await navigation.getByRole('link', { name: 'Equipamentos', exact: true }).click()
  await page.getByRole('button', { name: 'Novo equipamento' }).click()
  const equipmentForm = page.getByRole('dialog', { name: 'Novo equipamento' })
  await equipmentForm.getByLabel('Cliente').selectOption({ label: clientName })
  await equipmentForm.getByLabel(/^Tipo/).fill(equipmentType)
  await equipmentForm.getByLabel('Marca', { exact: true }).fill('Exemplo')
  await equipmentForm.getByLabel('Modelo', { exact: true }).fill('NK1')
  await equipmentForm.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(equipmentForm).toBeHidden()
  await expect(page.getByText(equipmentType, { exact: true })).toBeVisible()

  await navigation.getByRole('link', { name: 'Ordens de serviço', exact: true }).click()
  await page.getByRole('link', { name: /Nova ordem/ }).click()
  await page.getByLabel('Cliente', { exact: true }).selectOption({ label: clientName })
  const equipment = page.getByLabel('Equipamento', { exact: true })
  const option = equipment.locator('option').filter({ hasText: equipmentType })
  await expect(option).toHaveCount(1)
  await equipment.selectOption((await option.getAttribute('value')) ?? '')
  await page
    .getByLabel('Técnico responsável', { exact: true })
    .selectOption({ label: fixtures.technician.name })
  await page.getByLabel('Descrição do problema').fill(problem)
  await page.getByLabel('Serviço', { exact: true }).selectOption(fixtures.service.id)
  await page.getByRole('button', { name: 'Adicionar serviço' }).click()
  await page.getByRole('button', { name: 'Criar ordem' }).click()
  await expect(page).toHaveURL(/\/ordens\/(?!nova$)[a-z\d]+$/i)
  await expect(page.getByText(problem, { exact: true })).toBeVisible()
  await expect(page.getByText(fixtures.technician.name, { exact: true })).toBeVisible()
  const orderUrl = page.url()
  const orderId = new URL(orderUrl).pathname.split('/').at(-1)!

  for (const status of ['Em diagnóstico', 'Aguardando aprovação', 'Aprovada', 'Em execução']) {
    await changeStatus(page, status)
  }

  await page.getByRole('link', { name: 'Registrar pagamento', exact: true }).click()
  await expect(page).toHaveURL(`/financeiro?orderId=${orderId}`)
  const paymentForm = page.getByRole('dialog', { name: 'Registrar pagamento' })
  await expect(paymentForm.getByLabel('Ordem de serviço')).toHaveValue(orderId)
  await paymentForm.getByLabel('Valor', { exact: true }).fill('150.00')
  await paymentForm.getByLabel('Forma de pagamento').selectOption({ label: 'Pix' })
  await paymentForm.getByRole('button', { name: 'Registrar pagamento', exact: true }).click()
  await expect(paymentForm).toBeHidden()
  await page.goto(orderUrl)
  await expect(page.getByText('Pago', { exact: true }).first()).toBeVisible()
  await changeStatus(page, 'Concluída')

  await navigation.getByRole('link', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Ordens recentes' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: problem })).toContainText('Concluída')
  await page.screenshot({ path: testInfo.outputPath('dashboard-desktop.png'), fullPage: true })

  await page.getByLabel('Menu da conta').click()
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/ordens')
  await expect(page).toHaveURL(/\/login$/)
})

test('técnico encontra navegação móvel e acesso administrativo bloqueado', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, fixtures.technician)
  await expect(page.getByRole('heading', { name: 'Ordens recentes' })).toBeVisible()
  await expect(page.getByText(fixtures.assignedOrder.problem, { exact: true })).toBeVisible()
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
  }
  await page.getByRole('button', { name: 'Ativar tema escuro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.screenshot({ path: testInfo.outputPath('dashboard-mobile.png'), fullPage: true })

  await page.getByRole('button', { name: 'Abrir navegação', exact: true }).click()
  const navigation = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(navigation.getByRole('link', { name: 'Ordens de serviço', exact: true })).toBeVisible()
  await expect(navigation.getByRole('link', { name: 'Usuários', exact: true })).toHaveCount(0)
  await navigation.getByRole('link', { name: 'Ordens de serviço', exact: true }).click()
  await expect(page).toHaveURL(/\/ordens$/)
  await page.goto('/usuarios')
  await expect(page).toHaveURL(/\/sem-acesso$/)
})

test('login informa entradas inválidas e não abre uma sessão autenticada', async ({ page }) => {
  await page.goto('/login')
  const email = page.getByLabel('E-mail', { exact: true })
  const password = page.getByLabel('Senha', { exact: true })
  const loginButton = page.getByRole('button', { name: 'Entrar', exact: true })
  await email.fill('invalido')
  await password.fill(fixturePassword())
  await loginButton.click()
  await expect(page.getByText('Informe um e-mail válido.')).toBeVisible()
  await email.fill(fixtures.admin.email)
  await loginButton.click()
  await expect(page.getByRole('alert')).toContainText('E-mail ou senha inválidos.')
  await expect(page).toHaveURL(/\/login$/)
})
