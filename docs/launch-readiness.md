# VYTRON — checklist de preparação para lançamento

Este documento separa o que já existe no repositório do que ainda depende de configuração e validação externa. **Não significa que a plataforma esteja pronta para produção.**

## Estado atual conhecido

- O frontend e as alterações recentes estão na branch `dev/overnight-improvements`.
- A branch de desenvolvimento não é a versão publicada no GitHub Pages.
- As migrações `0001` e `0002` foram executadas anteriormente no projeto Supabase de desenvolvimento, segundo o registro do projeto.
- As migrações `0003`, `0004` e `0005` foram adicionadas ao repositório, mas ainda precisam ser revisadas e aplicadas no Supabase de desenvolvimento.
- A Edge Function `vytron-ai` precisa ser implantada e receber a chave do provedor como secret do Supabase.
- Os planos exibidos são propostas preliminares. Não existe checkout, cobrança recorrente ou troca automática de plano.

## Ordem de implantação no Supabase de desenvolvimento

1. Faça backup e confirme que está no projeto Supabase de **desenvolvimento**, não no projeto de produção.
2. Revise e execute `supabase/migrations/0003_saas_subscription_foundation.sql`.
3. Revise e execute `supabase/migrations/0004_monthly_ai_quota.sql`.
4. Revise e execute `supabase/migrations/0005_company_member_limits.sql`.
5. Não reaplique `0001` ou `0002` se já estiverem aplicadas.
6. Verifique tabelas, funções, triggers e políticas RLS; depois teste com duas contas de teste e workspaces separados.

## Configuração da IA

1. No painel Supabase, abra **Edge Functions → Secrets**.
2. Cadastre `OPENAI_API_KEY` como secret. Nunca coloque o valor da chave no frontend, no GitHub ou em mensagens.
3. Implante a função `vytron-ai` usando o fluxo de deploy do Supabase CLI ou do painel.
4. Teste com uma conta de desenvolvimento, confirme o limite mensal e verifique os logs da função.
5. Defina alertas de uso e orçamento no provedor antes de habilitar a IA para clientes.

## Testes mínimos antes de qualquer lançamento

- Cadastro, confirmação de e-mail, login, logout e recuperação de acesso.
- Criação e seleção de workspace; isolamento entre duas empresas de teste.
- Permissões de owner/admin/member e tentativas de acesso indevido.
- Criação, edição de etapa e exclusão de oportunidades.
- Criação e exclusão de lançamentos financeiros.
- Criação, conclusão e exclusão de tarefas.
- Assinatura START padrão, avaliação expirada e bloqueio de membros acima do limite.
- Quota mensal de IA, falhas do provedor e respostas de limite atingido.
- Testes em Android, iOS e desktop, incluindo navegação por teclado.
- Backup e procedimento de restauração.

## O que ainda não deve ser anunciado como disponível

- Checkout e pagamentos.
- Convites por e-mail e gestão completa de membros.
- Integrações bancárias e conciliação.
- Relatórios contábeis oficiais.
- Suporte/SLA empresarial e integrações personalizadas.
- Garantias de disponibilidade ou segurança certificada.

## Princípio de lançamento

Só publique a branch de desenvolvimento depois de revisar as migrações, concluir os testes funcionais, configurar os secrets, confirmar custos e corrigir os problemas encontrados. A aprovação para publicar deve ser explícita.
