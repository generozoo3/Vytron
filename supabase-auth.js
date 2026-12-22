(() => {
  const config = window.VYTRON_SUPABASE_CONFIG;
  if (!config || !window.supabase?.createClient) {
    console.error("VYTRON: Supabase client could not be loaded.");
    return;
  }

  const client = window.supabase.createClient(config.url, config.publishableKey);
  window.vytronSupabase = client;

  const style = document.createElement("style");
  style.textContent = `
    .vy-auth-modal{position:fixed;inset:0;z-index:1000;background:rgba(8,15,30,.62);display:grid;place-items:center;padding:18px}
    .vy-auth-modal[hidden]{display:none}
    .vy-auth-box{width:min(100%,410px);background:var(--white,#fff);color:var(--ink,#172033);border:1px solid var(--line,#e2e8f0);border-radius:16px;padding:22px;box-shadow:0 24px 70px #0003}
    .vy-auth-box h2{margin:0 0 6px;font-size:20px}.vy-auth-box p{font-size:12px;color:var(--muted,#64748b);line-height:1.5}
    .vy-auth-box label{display:block;font-size:12px;font-weight:700;margin:13px 0 6px}
    .vy-auth-box input{width:100%;border:1px solid var(--line,#e2e8f0);border-radius:9px;padding:12px;background:transparent;color:inherit}
    .vy-auth-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.vy-auth-actions button{flex:1}
    .vy-auth-close{float:right;border:0;background:transparent;color:inherit;font-size:20px}
    .vy-auth-feedback{min-height:18px;margin:12px 0 0!important}
  `;
  document.head.appendChild(style);

  const actions = document.querySelector(".topbar .actions");
  if (!actions) return;
  const trigger = document.createElement("button");
  trigger.className = "btn";
  trigger.type = "button";
  trigger.id = "vyAuthTrigger";
  trigger.textContent = "Entrar";
  actions.insertBefore(trigger, actions.querySelector(".profile"));

  const modal = document.createElement("div");
  modal.className = "vy-auth-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <section class="vy-auth-box" role="dialog" aria-modal="true" aria-labelledby="vyAuthTitle">
      <button class="vy-auth-close" type="button" aria-label="Fechar">×</button>
      <div class="eyebrow">ACESSO À VYTRON</div>
      <h2 id="vyAuthTitle">Entre na sua conta</h2>
      <p>Use seu e-mail e uma senha com pelo menos 8 caracteres. A confirmação por e-mail pode ser solicitada pelo Supabase.</p>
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
      <p class="vy-auth-feedback" id="vyAuthFeedback" role="status" aria-live="polite"></p>
      <p><strong>Etapa inicial:</strong> autenticação. Os módulos empresariais ainda serão migrados do armazenamento local para o banco protegido por RLS.</p>
    </section>`;
  document.body.appendChild(modal);

  const feedback = modal.querySelector("#vyAuthFeedback");
  const form = modal.querySelector("#vyAuthForm");
  const email = modal.querySelector("#vyAuthEmail");
  const password = modal.querySelector("#vyAuthPassword");
  const close = () => { modal.hidden = true; };
  trigger.addEventListener("click", () => { modal.hidden = false; feedback.textContent = ""; });
  modal.querySelector(".vy-auth-close").addEventListener("click", close);
  modal.addEventListener("click", event => { if (event.target === modal) close(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) close(); });

  async function refreshSession() {
    const { data, error } = await client.auth.getSession();
    if (error) {
      trigger.textContent = "Entrar";
      return;
    }
    const user = data.session?.user;
    trigger.textContent = user ? "Sair" : "Entrar";
    trigger.title = user ? "Sessão ativa: " + user.email : "Entrar na VYTRON";
    trigger.setAttribute("aria-label", trigger.title);
  }

  trigger.addEventListener("click", async () => {
    const { data } = await client.auth.getSession();
    if (data.session) {
      const { error } = await client.auth.signOut();
      if (error) window.alert("Não foi possível sair: " + error.message);
      await refreshSession();
    } else {
      modal.hidden = false;
      feedback.textContent = "";
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = modal.querySelector("#vySignIn");
    submit.disabled = true;
    feedback.textContent = "Verificando acesso…";
    const { error } = await client.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value
    });
    submit.disabled = false;
    if (error) {
      feedback.textContent = "Não foi possível entrar. Confira os dados e as configurações de autenticação.";
      console.warn("VYTRON sign-in:", error.message);
      return;
    }
    feedback.textContent = "Login realizado.";
    await refreshSession();
    setTimeout(close, 700);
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
      password: password.value
    });
    button.disabled = false;
    if (error) {
      feedback.textContent = "Não foi possível criar a conta. Verifique as configurações de autenticação.";
      console.warn("VYTRON sign-up:", error.message);
      return;
    }
    feedback.textContent = data.session
      ? "Conta criada e sessão iniciada."
      : "Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar.";
    await refreshSession();
  });

  client.auth.onAuthStateChange(() => { refreshSession(); });
  refreshSession();
})();