# VYTRON — base técnica

A VYTRON está evoluindo de um protótipo estático para uma aplicação SaaS multiempresa.

## Estado atual
- O site no GitHub Pages é uma demonstração front-end.
- CRM, lançamentos financeiros, tarefas e relatórios usam armazenamento local do navegador.
- Os registros locais não sincronizam entre dispositivos nem são compartilhados entre funcionários.
- Não há autenticação nem backend ativo no site publicado.

## Arquitetura planejada
- Frontend: interface web responsiva existente.
- Backend e identidade: Supabase (PostgreSQL + Auth).
- Isolamento: company_id em cada registro empresarial e Row Level Security (RLS).
- Segredos: somente em ambiente servidor/gerenciador de segredos. Nunca incluir service-role key, senha ou chave privada no JavaScript público.
- GitHub Pages sozinho não executa backend privado; o deploy futuro precisará de hospedagem com variáveis de ambiente e endpoints protegidos.

## Primeira migração
O arquivo supabase/migrations/0001_initial_schema.sql cria empresas, membros, clientes, oportunidades, receitas/despesas, tarefas, índices, timestamps e políticas RLS.

A migração permite que uma conta autenticada crie uma empresa com owner_id igual ao próprio usuário e insira sua primeira associação como owner. O convite de outros membros deve ser implementado no servidor, com validação de permissões; não abrir uma política pública de autoatribuição de papéis.

## Migrações
- `0001_initial_schema.sql`: cria a estrutura inicial e as políticas RLS.
- `0002_security_hardening.sql`: move as funções auxiliares `SECURITY DEFINER` para o schema `private`, atualiza as políticas que as utilizam e adiciona índices para chaves estrangeiras.
- Em um projeto novo, aplique as migrações em ordem (`0001` e depois `0002`).
- Se `0001` já foi executada neste projeto Supabase, aplique somente `0002` no SQL Editor. Não execute `0001` novamente. A versão atual de `0002` pode ser reaplicada para corrigir a permissão de execução das funções privadas de RLS.

## Preparação do ambiente
1. Crie um projeto Supabase separado para desenvolvimento.
2. Abra o SQL Editor e revise/aplique as migrações na ordem indicada acima.
3. Configure autenticação por e-mail e as políticas do projeto.
4. Para desenvolvimento local, use variáveis em .env.local (não versionado): SUPABASE_URL e SUPABASE_ANON_KEY.
5. Nunca use a chave service_role no navegador ou neste repositório.
6. Antes de produção, teste RLS com usuários e papéis diferentes, convites, isolamento entre empresas, validação, logs e recuperação de conta.

## Próximas entregas
1. Escolher hospedagem para frontend e backend.
2. Criar autenticação e onboarding de empresa.
3. Implementar convites e gestão de membros no servidor.
4. Migrar CRM, financeiro e tarefas para tabelas protegidas por RLS.
5. Implementar auditoria, backup, limites e monitoramento.
6. Liberar dados reais somente após revisão e testes de segurança.

## Segurança
Esta migração é uma fundação inicial, não uma certificação nem um produto pronto para produção. As políticas precisam ser testadas antes de guardar dados reais.


## Integração inicial de autenticação
- O frontend carrega Supabase JS v2 pelo CDN.
- `supabase-config.js` contém somente a URL do projeto e a publishable key, que é destinada ao uso público no navegador.
- `supabase-auth.js` adiciona cadastro por e-mail/senha, login, estado de sessão, saída e onboarding inicial para criar/selecionar uma empresa.
- A autenticação precisa ser testada no projeto Supabase. Se a confirmação de e-mail estiver habilitada, a pessoa deverá confirmar o endereço antes de entrar.
- O onboarding inicial permite criar e selecionar um workspace/empresa e registra o proprietário em `company_members`. A seleção ativa fica guardada apenas no navegador.
- O login e o onboarding não significam que a sincronização dos módulos já esteja concluída. CRM, financeiro e tarefas continuam em armazenamento local até a próxima integração.
