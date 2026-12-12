# Contratos do monorepo

API de mesma origem em `/api/v1`. JSON de sucesso `{ data: T }`. Listagens `{ data: T[], meta: { page, pageSize, total, totalPages } }`. Erro `{ error: { code, message, details? } }`. IDs CUID, datas ISO 8601, valores monetários strings decimais de duas casas em JSON. Campos de modelo abaixo representam os nomes compartilhados. Entradas opcionais podem ser omitidas, ou nulas quando o campo for anulável.

## Modelos Prisma

- Role: id, name único (ADMIN, ATTENDANT, TECHNICIAN), permissions (relação M:N com Permission); Permission: id, key único. Os campos name e key são String. User: id, name, email único, passwordHash, roleId, role, active, createdAt, updatedAt. Sessão: Session { id String PK varchar128, data Json, expiresAt DateTime, userId String?, createdAt DateTime }.
- Customer: id, name, document?, phone?, email?, address?, notes?, archivedAt?, createdAt, updatedAt.
- Equipment: id, customerId, customer, type, brand?, model?, serialNumber?, description?, condition?, notes?, createdAt, updatedAt.
- Category: id, name, description?, active, createdAt, updatedAt.
- Service: id, categoryId, category, name, description?, price Decimal(12,2), estimatedMinutes Int?, active, createdAt, updatedAt.
- Order: id String PK, number Int UNIQUE autoincrement, customerId, customer, equipmentId?, equipment?, technicianId?, technician?, problem, diagnosis?, internalNotes?, technicalNotes?, priority Priority, status OrderStatus, discount Decimal(12,2), subtotal Decimal(12,2), total Decimal(12,2), paid Decimal(12,2), financialStatus FinancialStatus, dueAt?, completedAt?, deliveredAt?, canceledAt?, cancellationReason?, createdAt, updatedAt. Relações items, payments, history.
- OrderItem: id, orderId, order, serviceId, service, name (snapshot), quantity Int, unitPrice Decimal(12,2), discount Decimal(12,2), total Decimal(12,2), executed Boolean.
- Payment: id, orderId, order, amount Decimal(12,2), method PaymentMethod, paidAt, notes?, idempotencyKey String UNIQUE, createdById, createdBy, createdAt.
- OrderHistory: id, orderId, order, actorId, actor, action String, fromStatus?, toStatus?, details Json?, createdAt.
- AuditLog: id, actorId?, actor?, action String, entity String, entityId?, details Json?, createdAt.
- CompanySettings: id String singleton "company", name, document?, phone?, email?, address?, timezone default America/Sao_Paulo, updatedAt.

## Enums

- OrderStatus: OPEN, DIAGNOSIS, AWAITING_APPROVAL, APPROVED, IN_PROGRESS, AWAITING_PARTS, COMPLETED, DELIVERED, CANCELED.
- Priority: LOW, NORMAL, HIGH, URGENT.
- FinancialStatus: PENDING, PARTIAL, PAID.
- PaymentMethod: CASH, PIX, CREDIT_CARD, DEBIT_CARD, TRANSFER.

## Sessões e administração

- GET /auth/session (200 público) {data:{user:null|{id,name,email,role,permissions,active},csrfToken}}. POST /auth/login {email,password} => mesmo formato, com token regenerado. POST /auth/logout => 204. PATCH /auth/password {currentPassword,newPassword}. Senhas novas têm no mínimo 8 caracteres e no máximo 72 bytes, em qualquer perfil. Toda escrita requer cabeçalho X-CSRF-Token desde o login.
- /users GET/POST; /users/:id GET/PATCH {name,email,role,active,password? novo no POST}. /users/technicians GET para seletor de técnicos ativos. /settings GET sessão autenticada e PATCH admin. /audit GET admin. /health GET.
- Perfis operacionais: admin e atendente leem clientes/equipamentos e alteram; atendente consulta serviços e pagamentos. Admin gerencia serviços/categorias/usuários/configurações, registra pagamentos e vê relatórios financeiros. Técnico lê somente ordens próprias, pode registrar diagnóstico, observações, execução de itens existentes e avançar nas etapas técnicas permitidas. Técnico não recebe valores.

## Recursos operacionais

- GET/POST /customers, GET/PATCH /customers/:id e DELETE /customers/:id (arquiva). Detalhe inclui equipamentos e ordens recentes; listagens /equipment?customerId= e /orders?customerId= permitem navegar pelo histórico completo.
- GET/POST /equipment, GET/PATCH /equipment/:id. Detalhe inclui ordens recentes; /orders?equipmentId= para histórico completo.
- GET/POST /categories e /services; GET/PATCH/DELETE /categories/:id e /services/:id, DELETE desativa.
- GET/POST /orders, GET/PATCH /orders/:id. Entrada de criação {customerId,equipmentId?,technicianId?,problem,diagnosis?,technicalNotes?,internalNotes?,priority?,dueAt?,discount?,items?:[{serviceId,quantity,unitPrice?,discount?,executed?}]}. PATCH parcial com os campos editáveis. Relações de leitura incluem customer, equipment, technician, items, history, payments conforme a permissão. POST /orders/:id/status {status,reason?}. Para execução técnica de itens, PATCH /orders/:id usando executedItemIds com os IDs concluídos. GET /orders/:id/pdf.
- POST /orders/:id/payments {amount,method,paidAt?,notes?,idempotencyKey}; GET /orders/:id/payments.
- Padrões de query: page, pageSize, search, sortBy, sortDir (asc/desc). Filtros específicos active, archived, categoryId, customerId, equipmentId, technicianId, status, priority, start, end, overdue; datas YYYY-MM-DD e término inclusivo.

## Indicadores

- GET /dashboard?start=&end= com métricas, séries, ordens recentes e atividades. GET /payments lista geral admin. GET /reports/financial, /reports/financial.csv admin. GET /reports/operations admin ou atendente. Insights estabelece os campos específicos e os compartilha com a interface. Admin recebe relatórios financeiros. Métricas e gráficos financeiros usam a data do evento correspondente e o fuso configurado. Faturamento por conclusão e recebimento pelo pagamento registrado.

## Navegação web

/login, / (dashboard), /clientes, /clientes/:id, /equipamentos, /servicos, /ordens, /ordens/nova, /ordens/:id, /financeiro, /relatorios, /usuarios, /configuracoes, /perfil, /sem-acesso e fallback 404.
