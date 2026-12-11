# Arquitetura

O servidor entrega a aplicação React e a API versionada sob a mesma origem. Em desenvolvimento, o Vite encaminha `/api` para o Express. O Prisma usa um pool de conexões MySQL. As sessões e as operações de negócio persistem no mesmo banco.

```mermaid
flowchart LR
    Browser["Navegador<br/>React + Router + TanStack Query"]
    TLS["Proxy HTTPS<br/>produção"]
    Express["Express<br/>SPA estática + /api/v1"]
    Auth["Sessão, CSRF e autorização"]
    Domains["Clientes, catálogo, ordens e pagamentos"]
    Insights["Indicadores, relatórios e CSV"]
    MySQL[("MySQL 8.4<br/>dados e sessões")]
    Browser --> TLS --> Express
    Express --> Auth --> Domains
    Auth --> Insights
    Auth --> MySQL
    Domains --> MySQL
    Insights --> MySQL
```

## Modelo relacional

```mermaid
erDiagram
    ROLE ||--o{ USER : define
    ROLE }o--o{ PERMISSION : concede
    USER |o--o{ SESSION : autentica
    CUSTOMER ||--o{ EQUIPMENT : possui
    CUSTOMER ||--o{ ORDER : solicita
    EQUIPMENT |o--o{ ORDER : recebe
    USER |o--o{ ORDER : atende
    CATEGORY ||--o{ SERVICE : classifica
    ORDER ||--o{ ORDER_ITEM : inclui
    SERVICE ||--o{ ORDER_ITEM : origina
    ORDER ||--o{ PAYMENT : recebe
    USER ||--o{ PAYMENT : registra
    ORDER ||--o{ ORDER_HISTORY : registra
    USER ||--o{ ORDER_HISTORY : realiza
    USER |o--o{ AUDIT_LOG : gera
    COMPANY_SETTINGS {
        string id PK
        string name
        string timezone
    }
```

A ordem e seus itens guardam valores em `DECIMAL(12,2)`. O item preserva o nome e o preço praticados no momento da contratação. O histórico e a auditoria usam relações explícitas com os usuários responsáveis. O catálogo inativo e os clientes arquivados preservam os vínculos existentes.

## Transações e eventos

Transições da ordem, alterações de itens e pagamentos são validados no serviço de negócio. O histórico acompanha a mutação da ordem. Pagamentos são lançamentos externos com chave de idempotência. O relatório separa o total faturado na conclusão da ordem do recebido na data do pagamento.

## Sessões

O navegador mantém o cookie HttpOnly da sessão. As escritas com sessão usam o token CSRF obtido em `GET /api/v1/auth/session`. Após o login, o cliente usa o novo token da sessão regenerada. A sessão expira e é removida no logout. O servidor valida o perfil e, nas consultas técnicas, a atribuição da ordem.
