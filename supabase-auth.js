(() => {
  const config = window.VYTRON_SUPABASE_CONFIG;
  if (!config || !window.supabase?.createClient) {
    console.error("VYTRON: Supabase client could not be loaded.");
    return;
  }

  const client = window.supabase.createClient(config.url, config.publishableKey);
  window.vytronSupabase = client;
  window.vytronWorkspace = { company: null, memberships: [] };

  const style = document.createElement("style");
  style.textContent = `
    .vy-auth-modal{position:fixed;inset:0;z-index:1000;background:rgba(8,15,30,.68);display:grid;place-items:center;padding:18px}
    .vy-auth-modal[hidden]{display:none}
    .vy-auth-box{width:min(100%,430px);max-height:min(90vh,760px);overflow:auto;background:var(--white,#fff);color:var(--ink,#172033);border:1px solid var(--line,#e2e8f0);border-radius:16px;padding:23px;box-shadow:0 24px 70px #0003}
    .vy-auth-box h2{margin:0 0 6px;font-size:21px}.vy-auth-box p{font-size:12px;color:var(--muted,#64748b);line-height:1.55}
    .vy-auth-box label{display:block;font-size:12px;font-weight:700;margin:13px 0 6px}
    .vy-auth-box input{width:100%;border:1px solid var(--line,#e2e8f0);border-radius:9px;padding:12px;background:transparent;color:inherit}
    .vy-auth-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.vy-auth-actions button{flex:1}
    .vy-auth-close{float:right;border:0;background:transparent;color:inherit;font-size:20px}
    .vy-auth-feedback{min-height:18px;margin:12px 0 0!important}
    .vy-company-trigger{max-width:155px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .vy-company-list{display:grid;gap:8px;margin:14px 0}.vy-company-option{width:100%;text-align:left;border:1px solid var(--line,#e2e8f0);border-radius:9px;background:transparent;color:inherit;padding:11px}
    .vy-company-option[aria-pressed="true"]{border-color:#3478f6;background:#3478f610}
  `;
  document.head.appendChild(style);

  const actions = document.querySelector(".topbar .actions");
  if (!actions) return;
  const companyTrigger = document.createElement("button");
  companyTrigger.className = "btn vy-company-trigger";
  companyTrigger.type = "button";
  companyTrigger.id = "vyCompanyTrigger";
  companyTrigger.textContent = "Minha empresa";
  companyTrigger.hidden = true;
  actions.insertBefore(companyTrigger, actions.querySelector(".profile"));

  const trigger = document.createElement("button");
  trigger.className = "btn";
  trigger.type = "button";
  trigger.id = "vyAuthTrigger";
  trigger.textContent = "Entrar";
  actions.insertBefore(trigger, companyTrigger);

  const modal = document.createElement("div");
  modal.className = "vy-auth-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <section class="vy-auth-box" role="dialog" aria-modal="true" aria-labelledby="vyAuthTitle">
      <button class="vy-auth-close" type="button" aria-label="Fechar">×</button>
      <div class="eyebrow">ACESSO À VYTRON</div>
      <h2 id="vyAuthTitle">Entre na sua conta</h2>
      <p id="vyAuthIntro">Acesse seu workspace empresarial com e-mail e senha.</p>
      <form id="vyAuthForm">
        <label for="vyAuthEmail">E-mail</label>
        <input id="vyAuthEmail" type="email" autocomplete="email" required maxlength="254" placeholder="voce@empresa.com">
        <label for="vyAuthPassword">Senha</label>
        <input id="vyAuthPassword" type="password" autocomplete="current-password" minlength="8" required placeholder="Mínimo de 8 caracteres">
        <div class="vy-auth-actions">
          <button class="btn primary" type="submit" id="vySignIn">Entrar</button>
          <button class="btn" type="button" id="vySignUp">Criar conta</button>
        </div>
      </form>
      <div id="vyCompanySetup" hidden>
        <hr>
        <h2>Configure sua empresa</h2>
        <p>Este será o workspace privado da sua organização. Você poderá cadastrar os dados da empresa depois.</p>
        <form id="vyCompanyForm">
          <label for="vyCompanyName">Nome da empresa</label>
          <input id="vyCompanyName" required minlength="2" maxlength="120" placeholder="Ex.: Minha Empresa">
          <div class="vy-auth-actions"><button class="btn primary" type="submit" id="vyCreateCompany">Criar workspace</button></div>
        </form>
      </div>
      <div id="vyCompanyChooser" hidden>
        <hr><h2>Seus workspaces</h2><div class="vy-company-list" id="vyCompanyList"></div>
      </div>
      <p class="vy-auth-feedback" id="vyAuthFeedback" role="status" aria-live="polite"></p>
      <p><strong>Privacidade:</strong> os dados empresariais são separados por empresa no banco. CRM, Financeiro e Operações estão em integração inicial e precisam de testes antes de usar informações reais.</p>
    </section>`;
  document.body.appendChild(modal);

  const feedback = modal.querySelector("#vyAuthFeedback");
  const form = modal.querySelector("#vyAuthForm");
  const email = modal.querySelector("#vyAuthEmail");
  const password = modal.querySelector("#vyAuthPassword");
  const companySetup = modal.querySelector("#vyCompanySetup");
  const companyChooser = modal.querySelector("#vyCompanyChooser");
  const close = () => { modal.hidden = true; };
  const showModal = () => { modal.hidden = false; feedback.textContent = ""; };
  modal.querySelector(".vy-auth-close").addEventListener("click", close);
  modal.addEventListener("click", event => { if (event.target === modal) close(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) close(); });

  function setWorkspace(company) {
    window.vytronWorkspace.company = company;
    companyTrigger.textContent = company?.name || "Minha empresa";
    companyTrigger.title = company?.name || "Configurar empresa";
    companyTrigger.hidden = !company;
    window.dispatchEvent(new CustomEvent("vytron:workspace", { detail: { company } }));
  }

  async function loadWorkspace() {
    const { data: sessionData } = await client.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) {
      setWorkspace(null);
      window.vytronWorkspace.memberships = [];
      return;
    }
    const { data: memberships, error: memberError } = await client
      .from("company_members").select("company_id, role").eq("user_id", user.id);
    if (memberError) {
      console.warn("VYTRON workspace:", memberError.message);
      feedback.textContent = "Sua conta entrou, mas não foi possível carregar as empresas. Verifique se as migrações do banco foram executadas.";
      return;
    }
    const ids = (memberships || []).map(item => item.company_id);
    window.vytronWorkspace.memberships = memberships || [];
    if (!ids.length) {
      setWorkspace(null);
      companySetup.hidden = false;
      companyChooser.hidden = true;
      feedback.textContent = "Sua conta ainda não tem uma empresa. Crie o primeiro workspace abaixo.";
      return;
    }
    const { data: companies, error: companyError } = await client
      .from("companies").select("id, name").in("id", ids).order("created_at", { ascending: true });
    if (companyError || !companies?.length) {
      feedback.textContent = "Não foi possível carregar os workspaces. Confira as políticas de segurança do banco.";
      return;
    }
    const savedId = localStorage.getItem("vytron_active_company");
    const selected = companies.find(item => item.id === savedId) || companies[0];
    setWorkspace(selected);
    companySetup.hidden = true;
    companyChooser.hidden = false;
    companyChooser.querySelector("#vyCompanyList").innerHTML = companies.map(item =>
      `<button class="vy-company-option" type="button" data-company-id="${item.id}" aria-pressed="${item.id === selected.id}">${escapeText(item.name)}</button>`
    ).join("");
  }

  function friendlyAuthError(error, action = "login") {
    const message = String(error?.message || "").toLowerCase();
    if (message.includes("rate limit") || message.includes("email rate")) {
      return "O serviço de e-mail atingiu o limite temporário de envios. Aguarde antes de tentar novamente. Para uso contínuo, será necessário configurar um SMTP próprio no Supabase.";
    }
    if (message.includes("invalid login credentials")) {
      return "E-mail ou senha incorretos. Confira os dados e tente novamente.";
    }
    if (message.includes("email not confirmed")) {
      return "Confirme seu endereço de e-mail pelo link enviado antes de entrar.";
    }
    return action === "signup"
      ? "Não foi possível criar a conta agora. Confira o e-mail e as configurações de autenticação do Supabase."
      : "Não foi possível entrar. Confira os dados e as configurações de autenticação.";
  }

  function escapeText(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
  }

  async function refreshSession() {
    const { data, error } = await client.auth.getSession();
    if (error) { trigger.textContent = "Entrar"; return; }
    const user = data.session?.user;
    trigger.textContent = user ? "Sair" : "Entrar";
    trigger.title = user ? "Sessão ativa: " + user.email : "Entrar na VYTRON";
    trigger.setAttribute("aria-label", trigger.title);
    companyTrigger.hidden = !user || !window.vytronWorkspace.company;
    if (user) await loadWorkspace();
  }

  trigger.addEventListener("click", async () => {
    const { data } = await client.auth.getSession();
    if (data.session) {
      const { error } = await client.auth.signOut();
      if (error) feedback.textContent = "Não foi possível sair. Tente novamente.";
      else { setWorkspace(null); await refreshSession(); }
    } else {
      companySetup.hidden = true;
      companyChooser.hidden = true;
      form.hidden = false;
      showModal();
    }
  });

  companyTrigger.addEventListener("click", async () => {
    showModal();
    form.hidden = true;
    companySetup.hidden = true;
    companyChooser.hidden = false;
    await loadWorkspace();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = modal.querySelector("#vySignIn");
    submit.disabled = true;
    feedback.textContent = "Verificando acesso…";
    const { error } = await client.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
    submit.disabled = false;
    if (error) {
      feedback.textContent = friendlyAuthError(error, "login");
      console.warn("VYTRON sign-in:", error.message);
      return;
    }
    form.hidden = true;
    feedback.textContent = "Acesso confirmado. Carregando seu workspace…";
    await loadWorkspace();
    setTimeout(close, 1200);
    await refreshSession();
  });

  modal.querySelector("#vySignUp").addEventListener("click", async () => {
    const button = modal.querySelector("#vySignUp");
    if (!email.value.trim() || password.value.length < 8) {
      feedback.textContent = "Informe um e-mail válido e uma senha com pelo menos 8 caracteres.";
      return;
    }
    button.disabled = true;
    feedback.textContent = "Criando conta…";
    const { data, error } = await client.auth.signUp({
      email: email.value.trim(),
      password: password.value,
      options: {
        emailRedirectTo: "https://generozoo3.github.io/Vytron/"
      }
    });
    button.disabled = false;
    if (error) {
      // Supabase Auth returns a user-facing message (e.g. duplicate account,
      // provider disabled, or password policy). Show it so setup can be diagnosed.
      feedback.textContent = "Cadastro não concluído: " + friendlyAuthError(error, "signup");
      console.warn("VYTRON sign-up:", error.message);
      return;
    }
    if (data.session) {
      form.hidden = true;
      await loadWorkspace();
    }
    feedback.textContent = data.session
      ? "Conta criada. Configure o workspace da sua empresa."
      : "Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar.";
    await refreshSession();
  });

  modal.querySelector("#vyCompanyForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = modal.querySelector("#vyCreateCompany");
    const name = modal.querySelector("#vyCompanyName").value.trim();
    if (name.length < 2) return;
    button.disabled = true;
    feedback.textContent = "Criando workspace seguro…";
    const { data: userData } = await client.auth.getUser();
    const user = userData.user;
    if (!user) {
      button.disabled = false;
      feedback.textContent = "Sua sessão expirou. Entre novamente.";
      return;
    }
    const { data: company, error: createError } = await client
      .from("companies").insert({ name, owner_id: user.id }).select("id, name").single();
    if (createError) {
      button.disabled = false;
      feedback.textContent = "Não foi possível criar a empresa. Confira se as migrações 0001 e 0002 foram aplicadas.";
      console.warn("VYTRON create company:", createError.message);
      return;
    }
    const { error: memberError } = await client
      .from("company_members").insert({ company_id: company.id, user_id: user.id, role: "owner" });
    button.disabled = false;
    if (memberError) {
      feedback.textContent = "A empresa foi criada, mas falta concluir sua associação de proprietário. Tente novamente ou verifique as políticas do banco.";
      console.warn("VYTRON add owner membership:", memberError.message);
      return;
    }
    localStorage.setItem("vytron_active_company", company.id);
    window.vytronWorkspace.memberships.push({ company_id: company.id, role: "owner" });
    setWorkspace(company);
    companySetup.hidden = true;
    companyChooser.hidden = true;
    feedback.textContent = "Workspace criado com sucesso.";
    setTimeout(close, 900);
  });

  companyChooser.addEventListener("click", event => {
    const button = event.target.closest("[data-company-id]");
    if (!button) return;
    const company = [...companyChooser.querySelectorAll("[data-company-id]")].find(item => item.dataset.companyId === button.dataset.companyId);
    if (!company) return;
    const selectedId = button.dataset.companyId;
    const membership = window.vytronWorkspace.memberships.find(item => item.company_id === selectedId);
    const name = button.textContent;
    localStorage.setItem("vytron_active_company", selectedId);
    setWorkspace({ id: selectedId, name, role: membership?.role || "staff" });
    companyChooser.querySelectorAll("[data-company-id]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    feedback.textContent = "Workspace ativo atualizado.";
  });

  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") setWorkspace(null);
    if (event === "SIGNED_IN" && session) loadWorkspace();
    refreshSession();
  });
  refreshSession();
})();