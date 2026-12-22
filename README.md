# VYTRON — base técnica

A VYTRON está evoluindo de um protótipo de gestão para uma plataforma SaaS multiempresa.

## Estado atual do projeto

- Frontend responsivo publicado pelo GitHub Pages.
- Supabase JS v2 carregado no navegador.
- Cadastro, login, sessão e saída por Supabase Auth.
- Onboarding inicial para criar e selecionar um workspace empresarial.
- CRM, lançamentos financeiros e tarefas possuem integração inicial com tabelas Supabase.
- A visão geral e os relatórios calculam indicadores a partir dos registros carregados do workspace ativo.
- O navegador mantém um cache temporário dos registros para renderizar os módulos; o banco Supabase é a fonte de sincronização.
- O módulo Inteligência IA possui interface de assistente e uma Edge Function preparada para consultar indicadores agregados do workspace e chamar um modelo generativo; a função ainda precisa ser implantada no Supabase e receber o segredo do provedor.
- Configurações mostra o workspace e as associações de papel carregadas na sessão, com ação para solicitar nova sincronização dos dados.

## Banco de dados e migrações

- `supabase/migrations/0001_initial_schema.sql`: empresas, membros, clientes, oportunidades, lançamentos financeiros, tarefas, índices, timestamps e políticas RLS.
- `supabase/migrations/0002_security_hardening.sql`: move helpers `SECURITY DEFINER` para o schema `private`, atualiza as políticas e adiciona índices.
- As migrações já foram executadas pelo responsável no projeto Supabase, conforme o retorno de sucesso compartilhado durante a configuração. A consulta de verificação mostrou as duas funções privadas esperadas com `security_definer = true`.
- Não executar novamente a migração 0001 em um banco já inicializado.

## Arquivos principais

- `index.html`: interface, navegação, módulos, indicadores e exportação.
- `supabase-config.js`: URL do projeto e publishable key pública.
- `supabase-auth.js`: autenticação, sessão, criação e seleção de workspace.
- `vytron-data.js`: leitura e gravação de CRM, financeiro e tarefas no Supabase.\n- `supabase/functions/vytron-ai/index.ts`: Edge Function da IA, autenticada e limitada aos indicadores agregados do workspace.
- `supabase/migrations/`: estrutura do banco e políticas de segurança.

## Segurança e limites conhecidos

- A publishable key pode ser usada no frontend; nunca colocar `service_role`, senhas, tokens privados ou segredos no repositório.
- O isolamento multiempresa depende das políticas RLS e deve ser testado com usuários e papéis diferentes antes de produção.
- A criação inicial do workspace é feita pelo proprietário autenticado. Convites e gestão de outros membros ainda precisam de fluxo servidor validado.
- A integração atual precisa de testes funcionais no navegador: cadastro/confirmacão de e-mail, login, criação e troca de workspace, CRUD de oportunidades, lançamentos e tarefas.
- O serviço de e-mail padrão do Supabase está sujeito a limites; configurar SMTP próprio antes de uma operação com usuários reais.
- GitHub Pages serve arquivos estáticos. A IA usa uma Supabase Edge Function; a função deve ser implantada no projeto Supabase antes de funcionar.\n- A Edge Function usa o JWT do usuário e RLS; não usa `service_role`. Envia ao provedor somente totais financeiros e contagens por etapa/tarefas, sem nomes de clientes, títulos de oportunidades ou descrições de tarefas.\n- Para ativar a IA, implantar `supabase/functions/vytron-ai/index.ts` no projeto Supabase e configurar `OPENAI_API_KEY` como secret da Edge Function. Nunca colocar essa chave no GitHub, no frontend, em mensagens ou em `supabase-config.js`. O modelo configurado inicialmente é `gpt-4.1-mini`.\n- A chamada à IA pode gerar custos no provedor; configurar limites e acompanhar uso antes de disponibilizar para outras pessoas.
- Ainda não há auditoria completa, política de backup operacional, monitoramento, recuperação de conta testada ou revisão independente de segurança.
- Não usar dados pessoais ou financeiros reais até concluir os testes e a revisão de segurança.

## Próximas etapas

1. Testar autenticação e confirmação de e-mail com URL de produção.
2. Testar operações de CRM, financeiro e tarefas em um workspace de teste.
3. Concluir dashboard, filtros por período e relatórios exportáveis.
4. Implementar gestão de perfil, membros e convites com validação no servidor.
5. Implantar a Edge Function `vytron-ai`, configurar o segredo `OPENAI_API_KEY` no Supabase e testar a IA com dados fictícios.\n6. Adicionar limites de uso por usuário/empresa, monitoramento e controles de custo para a IA.\n7. Configurar SMTP, recuperação de conta, auditoria, backups e monitoramento.\n8. Migrar para hospedagem com backend protegido e executar testes de segurança antes de produção.
6. Configurar SMTP, recuperação de conta, auditoria, backups e monitoramento.
7. Migrar para hospedagem com backend protegido e executar testes de segurança antes de produção.

## Ambiente local

Para desenvolvimento, usar variáveis de ambiente locais e nunca versionar arquivos com segredos. A configuração pública do Supabase deve conter somente URL e publishable key.
