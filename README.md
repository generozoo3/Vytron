# VYTRON — base técnica

A VYTRON está evoluindo de um protótipo de gestão para uma plataforma SaaS multiempresa.

## Estado atual do projeto

- Frontend responsivo publicado pelo GitHub Pages.
- Supabase JS v2 carregado no navegador.
- Cadastro, login, sessão e saída por Supabase Auth.
- Onboarding inicial para criar e selecionar um workspace empresarial.
- CRM, lançamentos financeiros e tarefas possuem integração inicial com tabelas Supabase.
- Visão geral e relatórios calculam indicadores a partir dos registros carregados do workspace ativo.
- O módulo Inteligência IA possui uma interface de conversa com sugestões de perguntas e uma Edge Function preparada para consultar indicadores agregados e chamar o modelo GPT-4.1 mini.
- A função de IA ainda precisa ser implantada no Supabase e receber o segredo do provedor antes de responder de verdade.
- Configurações mostra o workspace e as associações de papel carregadas na sessão.

## Banco de dados e migrações

- `supabase/migrations/0001_initial_schema.sql`: empresas, membros, clientes, oportunidades, lançamentos financeiros, tarefas, índices, timestamps e políticas RLS.
- `supabase/migrations/0002_security_hardening.sql`: move helpers `SECURITY DEFINER` para o schema `private`, atualiza as políticas e adiciona índices.\n- `supabase/migrations/0003_saas_subscription_foundation.sql`: catálogo de planos, assinatura START de avaliação e consultas privadas de recursos/limites.\n- `supabase/migrations/0004_monthly_ai_quota.sql`: contador mensal por workspace e RPC atômica que valida associação, assinatura e limite antes de permitir uma solicitação de IA.\n- `supabase/migrations/0005_company_member_limits.sql`: trigger no banco que impede ultrapassar o limite de membros do plano, inclusive em inserções simultâneas.
- As migrações foram executadas no projeto Supabase, conforme o retorno de sucesso compartilhado durante a configuração.
- Não executar novamente a migração 0001 em um banco já inicializado.

## Arquivos principais

- `index.html`: interface, navegação, módulos, indicadores e exportação.
- `supabase-config.js`: URL do projeto e publishable key pública.
- `supabase-auth.js`: autenticação, sessão, criação e seleção de workspace, com mensagens mais claras para erros de login, confirmação e limite temporário de e-mail.
- `vytron-data.js`: leitura e gravação de CRM, financeiro e tarefas no Supabase.
- `supabase/functions/vytron-ai/index.ts`: Edge Function autenticada da IA.
- `supabase/migrations/`: estrutura do banco e políticas de segurança.

## Segurança e limites conhecidos

- A publishable key pode ser usada no frontend; nunca colocar `service_role`, senhas, tokens privados ou segredos no repositório.
- O isolamento multiempresa depende das políticas RLS e deve ser testado com usuários e papéis diferentes antes de produção.
- A criação inicial do workspace é feita pelo proprietário autenticado. Convites e gestão de outros membros ainda precisam de fluxo servidor validado.
- A integração atual precisa de testes funcionais no navegador: cadastro/confirmacão de e-mail, login, criação e troca de workspace, CRUD de oportunidades, lançamentos e tarefas.
- O serviço de e-mail padrão do Supabase está sujeito a limites; configurar SMTP próprio antes de uma operação com usuários reais.
- GitHub Pages serve arquivos estáticos. A IA usa uma Supabase Edge Function; a função deve ser implantada no projeto Supabase antes de funcionar.
- A Edge Function usa o JWT do usuário e RLS; não usa `service_role`.
- A IA envia ao provedor somente totais financeiros e contagens por etapa/tarefas, sem nomes de clientes, títulos de oportunidades ou descrições de tarefas.
- A Edge Function valida o tamanho e o formato da solicitação, verifica a associação do usuário ao workspace e encerra chamadas ao provedor após 25 segundos. Isso reduz riscos de abuso e espera excessiva, mas não substitui limites de uso por conta.
- A análise por IA consulta até 1.000 registros por módulo; se algum módulo ultrapassar esse limite, a função interrompe a análise em vez de apresentar totais silenciosamente incompletos.
- `scripts/check-project.mjs` executa verificações estáticas sem dependências externas. O workflow `.github/workflows/quality.yml` executa essas verificações em branches `dev/**` e em pull requests para `main`; ele não publica o site.
- O cache local de CRM, financeiro e tarefas é limpo ao trocar de workspace ou sair da conta, evitando que registros antigos apareçam enquanto os dados da nova empresa são carregados.
- Para ativar a IA, implantar `supabase/functions/vytron-ai/index.ts` no projeto Supabase e configurar `OPENAI_API_KEY` como secret da Edge Function. Nunca colocar essa chave no GitHub, no frontend, em mensagens ou em `supabase-config.js`.
- A chamada à IA pode gerar custos no provedor; configurar limites e acompanhar uso antes de disponibilizar para outras pessoas.
- Ainda não há auditoria completa, política de backup operacional, monitoramento, recuperação de conta testada ou revisão independente de segurança.
- Não usar dados pessoais ou financeiros reais até concluir os testes e a revisão de segurança.

## Assinaturas SaaS (fundação em desenvolvimento)

- Planos iniciais cadastrados: START (R$ 49,90), BUSINESS (R$ 149,90) e ENTERPRISE (R$ 399,90). Valores são hipóteses e precisam de validação de custos e mercado antes de qualquer oferta.
- Novos workspaces recebem um registro START em período de avaliação de 14 dias.
- O catálogo e a assinatura são somente leitura para usuários autenticados; alterações de plano devem passar por um fluxo confiável no servidor.
- Helpers privados consultam recursos e limites por empresa, respeitando associação ao workspace e validade do período de avaliação.
- Esta é somente a fundação do banco. Ainda não há checkout, cobrança recorrente, webhook, cancelamento automatizado, medição mensal de uso ou bloqueio de funcionalidades conectado à interface. Não anunciar nem cobrar planos ainda.
- A migração 0003 ainda depende de revisão e execução manual no Supabase de desenvolvimento. Não reaplicar migrações anteriores.

## Próximas etapas

1. Revisar e aplicar as migrações 0003, 0004 e 0005 no Supabase de desenvolvimento, na ordem correta.
2. Implantar a Edge Function `vytron-ai` e configurar a chave privada do provedor como secret no Supabase.
3. Testar autenticação, confirmação de e-mail, operações CRUD e isolamento entre workspaces.
4. Testar limites de usuários, avaliação expirada e quota mensal da IA.
5. Implementar checkout, webhooks assinados e gestão de assinatura no servidor.
6. Criar o fluxo seguro de convites e gestão de membros com validação no servidor.
7. Adicionar monitoramento, SMTP, recuperação de conta, auditoria e backups.
8. Executar testes de segurança e revisão independente antes de produção.

## Preparação para lançamento

Consulte [docs/launch-readiness.md](docs/launch-readiness.md) para a sequência de implantação, configuração da IA e checklist de validação. O documento diferencia claramente o que está no repositório do que ainda depende de configuração e testes externos.

## Exportação de dados

O botão **Exportar resumo** gera um CSV com os registros atualmente carregados no workspace (financeiro, oportunidades e tarefas). A exportação não substitui backup e não inclui dados que ainda não tenham sido sincronizados no navegador.

## Verificações locais

Com Node.js 22 ou superior, execute `node scripts/check-project.mjs` na raiz do repositório. O script valida a sintaxe dos arquivos JavaScript, os scripts inline do HTML e alguns contratos essenciais de autenticação, isolamento por workspace e RLS. Essas verificações são estáticas e não substituem testes reais no Supabase.

## Ambiente local

Para desenvolvimento, usar variáveis de ambiente locais e nunca versionar arquivos com segredos. A configuração pública do Supabase deve conter somente URL e publishable key.
