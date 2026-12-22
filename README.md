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
- O módulo Inteligência IA apresenta insights operacionais determinísticos calculados no navegador a partir dos registros carregados; ainda não usa um modelo generativo.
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
- `vytron-data.js`: leitura e gravação de CRM, financeiro e tarefas no Supabase.
- `supabase/migrations/`: estrutura do banco e políticas de segurança.

## Segurança e limites conhecidos

- A publishable key pode ser usada no frontend; nunca colocar `service_role`, senhas, tokens privados ou segredos no repositório.
- O isolamento multiempresa depende das políticas RLS e deve ser testado com usuários e papéis diferentes antes de produção.
- A criação inicial do workspace é feita pelo proprietário autenticado. Convites e gestão de outros membros ainda precisam de fluxo servidor validado.
- A integração atual precisa de testes funcionais no navegador: cadastro/confirmacão de e-mail, login, criação e troca de workspace, CRUD de oportunidades, lançamentos e tarefas.
- O serviço de e-mail padrão do Supabase está sujeito a limites; configurar SMTP próprio antes de uma operação com usuários reais.
- GitHub Pages serve arquivos estáticos. Recursos privados de servidor, integrações com IA e segredos exigirão backend/hospedagem apropriada.
- Ainda não há auditoria completa, política de backup operacional, monitoramento, recuperação de conta testada ou revisão independente de segurança.
- Não usar dados pessoais ou financeiros reais até concluir os testes e a revisão de segurança.

## Próximas etapas

1. Testar autenticação e confirmação de e-mail com URL de produção.
2. Testar operações de CRM, financeiro e tarefas em um workspace de teste.
3. Concluir dashboard, filtros por período e relatórios exportáveis.
4. Implementar gestão de perfil, membros e convites com validação no servidor.
5. Conectar um modelo de IA ao módulo de Inteligência IA por backend seguro, com limites de uso, proteção de dados e confirmação explícita antes de enviar conteúdo empresarial.
6. Configurar SMTP, recuperação de conta, auditoria, backups e monitoramento.
7. Migrar para hospedagem com backend protegido e executar testes de segurança antes de produção.

## Ambiente local

Para desenvolvimento, usar variáveis de ambiente locais e nunca versionar arquivos com segredos. A configuração pública do Supabase deve conter somente URL e publishable key.
