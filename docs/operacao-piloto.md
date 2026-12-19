# Operação piloto do Oficina OS

A instalação atual é uma **demo**. O serviço web gratuito do [Render](https://render.com/docs/free) para após 15 minutos sem tráfego; a primeira requisição pode levar cerca de um minuto. O MySQL gratuito da [Enzonic](https://databases.enzonic.com/) suspende o processamento após 5 minutos sem conexões e anuncia backup diário com retenção de um dia. Esses prazos são limites do provedor, não metas de disponibilidade do Oficina OS. O teste no GitHub Actions usa um banco fictício; ele não comprova que os dados de uma instalação real podem ser recuperados.

## Antes de cadastrar dados de clientes

1. Defina quem opera o backup e quem consegue recuperar a cópia se o operador principal estiver indisponível. Decida quanto tempo de dados é aceitável perder e em quanto tempo precisa restabelecer o serviço.
2. Configure uma exportação automatizada e uma cópia criptografada fora da conta do banco. Como ponto de partida para um piloto, proponha cópia diária com sete dias de retenção e valide se perder até um dia de alterações é aceitável. É uma proposta, não uma configuração já ativa. Não guarde o arquivo, a chave, senhas ou logs com dados de clientes no Git ou no disco temporário do Render.
3. Restaure a cópia mais recente num MySQL 8.4 isolado, com rede e credenciais próprias. Use a mesma versão do app e confirme migrations, totais de ordens e pagamentos, saldos de uma amostra autorizada, login e leitura no navegador. Cronometre da seleção da cópia até a abertura do app e registre a data da cópia. Proteja e elimine a cópia de teste conforme a política de dados.
4. Simule uma volta à versão anterior antes de publicar mudanças de schema. Reverter o código não reverte migrations: confirme a compatibilidade e não aponte o app antigo para o banco novo sem verificar.
5. A aplicação tem uma empresa por instalação. Para testar com prestadores diferentes, use instâncias e bancos separados; não cadastre empresas independentes como perfis no mesmo banco. Enquanto recuperação e separação não estiverem verificadas, use apenas dados inventados.

## Desempenho: o primeiro ensaio deve ser isolado

- Use a imagem da revisão em teste e um MySQL dedicado de homologação. Comece com 1.000 ordens e 2.000 pagamentos fictícios distribuídos em 12 meses; documente quantidades, versões e recursos da máquina para poder repetir.
- Com uma conta sintética, meça a primeira abertura e, separadamente, as respostas com o serviço aquecido: lista de ordens, detalhe de uma OS e relatórios financeiros de 30 dias e 12 meses. Registre erros HTTP e p50/p95 de pelo menos 30 chamadas por cenário, com a mesma carga em cada revisão.
- Confira que paginação, totais e saldos não mudaram. Se a série financeira anual piorar, veja quantas linhas o relatório lê e se os índices de conclusão e pagamento são usados antes de propor novos índices.
- Não gere carga na demo pública. Um health check confirma disponibilidade naquele momento, não o desempenho de um piloto.

O [mapa de manutenção](manutencao.md) aponta os arquivos do financeiro, as regras de acesso e as suítes de teste.
