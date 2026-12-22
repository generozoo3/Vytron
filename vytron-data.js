/* VYTRON cloud data integration.
 * CRM, finance and tasks are scoped to the active Supabase workspace.
 * Browser localStorage is used only as a short-lived UI cache.
 */
(() => {
  const client = window.vytronSupabase;
  if (!client) {
    console.error("VYTRON data: Supabase client unavailable.");
    return;
  }

  const keys = {
    leads: "vytron_demo_leads_v1",
    finance: "vytron_demo_finance_v1",
    tasks: "vytron_demo_tasks_v1"
  };
  const stageToDb = {
    "Contato inicial": "contact",
    "Qualificação": "qualified",
    "Proposta": "proposal",
    "Negociação": "negotiation",
    "Fechada": "won",
    "Perdida": "lost"
  };
  const stageFromDb = Object.fromEntries(
    Object.entries(stageToDb).map(([label, value]) => [value, label])
  );
  let activeCompanyId = null;
  let syncVersion = 0;

  const cacheCompanyKey = "vytron_data_company_v1";
  function clearWorkspaceCache() {
    write(keys.leads, []);
    write(keys.finance, []);
    write(keys.tasks, []);
  }
  function prepareWorkspaceCache(companyId) {
    const cachedCompanyId = localStorage.getItem(cacheCompanyKey);
    if (cachedCompanyId !== companyId) clearWorkspaceCache();
    localStorage.setItem(cacheCompanyKey, companyId);
  }

  const read = key => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const currentCompanyId = () => window.vytronWorkspace?.company?.id || null;
  const companyRequired = () => {
    const id = currentCompanyId();
    if (!id) notify("Entre na VYTRON e selecione uma empresa para salvar dados na nuvem.");
    return id;
  };
  function notify(message, isError = false) {
    const old = document.querySelector(".vy-data-toast");
    if (old) old.remove();
    const item = document.createElement("div");
    item.className = "toast vy-data-toast";
    item.textContent = message;
    if (isError) item.style.background = "#9f3434";
    document.body.appendChild(item);
    setTimeout(() => item.remove(), 3600);
  }
  function refresh() {
    if (typeof window.render === "function") window.render();
  }
  function errorMessage(error) {
    console.warn("VYTRON cloud data:", error?.message || error);
    notify("Não foi possível salvar. Confira sua conexão e as permissões da sua função.", true);
  }

  async function loadWorkspaceData(companyId) {
    if (!companyId) return;
    prepareWorkspaceCache(companyId);
    const version = ++syncVersion;
    try {
      const [customersResult, opportunitiesResult, financeResult, tasksResult] = await Promise.all([
        client.from("customers").select("id,name").eq("company_id", companyId),
        client.from("opportunities").select("id,customer_id,title,estimated_value,stage,expected_close_date").eq("company_id", companyId).order("created_at", { ascending: false }),
        client.from("financial_transactions").select("id,description,amount,kind,transaction_date").eq("company_id", companyId).order("transaction_date", { ascending: false }),
        client.from("tasks").select("id,title,due_date,is_completed").eq("company_id", companyId).order("created_at", { ascending: false })
      ]);
      const failure = customersResult.error || opportunitiesResult.error || financeResult.error || tasksResult.error;
      if (failure) throw failure;
      if (version !== syncVersion || companyId !== currentCompanyId()) return;

      const customers = new Map((customersResult.data || []).map(row => [row.id, row.name]));
      write(keys.leads, (opportunitiesResult.data || []).map(row => ({
        id: row.id,
        name: row.title,
        company: customers.get(row.customer_id) || "",
        customerId: row.customer_id,
        value: Number(row.estimated_value || 0),
        status: stageFromDb[row.stage] || "Contato inicial"
      })));
      write(keys.finance, (financeResult.data || []).map(row => ({
        id: row.id,
        title: row.description,
        amount: Number(row.amount),
        kind: row.kind,
        date: row.transaction_date
      })));
      write(keys.tasks, (tasksResult.data || []).map(row => ({
        id: row.id,
        title: row.title,
        due: row.due_date || "",
        done: Boolean(row.is_completed)
      })));
      refresh();
    } catch (error) {
      if (version === syncVersion) errorMessage(error);
    }
  }

  async function createLead(form) {
    const companyId = companyRequired();
    if (!companyId) return;
    const data = new FormData(form);
    const title = String(data.get("leadName") || "").trim();
    const contactName = String(data.get("leadCompany") || "").trim();
    const value = Number(data.get("leadValue") || 0);
    if (!title || !Number.isFinite(value) || value < 0) return;
    let customerId = null;
    if (contactName) {
      const customer = await client.from("customers")
        .insert({ company_id: companyId, name: contactName })
        .select("id").single();
      if (customer.error) throw customer.error;
      customerId = customer.data.id;
    }
    const result = await client.from("opportunities").insert({
      company_id: companyId,
      customer_id: customerId,
      title,
      estimated_value: value,
      stage: stageToDb[String(data.get("leadStatus") || "Contato inicial")] || "contact"
    }).select("id").single();
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Oportunidade salva na nuvem.");
  }

  async function updateLeadStage(id, label) {
    const companyId = companyRequired();
    if (!companyId) return;
    const result = await client.from("opportunities")
      .update({ stage: stageToDb[label] || "contact" })
      .eq("id", id).eq("company_id", companyId);
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Etapa da oportunidade atualizada.");
  }

  async function deleteLead(id) {
    const companyId = companyRequired();
    if (!companyId) return;
    const result = await client.from("opportunities").delete()
      .eq("id", id).eq("company_id", companyId);
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Oportunidade excluída.");
  }

  async function createFinance(form) {
    const companyId = companyRequired();
    if (!companyId) return;
    const data = new FormData(form);
    const amount = Number(data.get("amount"));
    const description = String(data.get("title") || "").trim();
    if (!description || !Number.isFinite(amount) || amount <= 0) return;
    const result = await client.from("financial_transactions").insert({
      company_id: companyId,
      description,
      amount,
      kind: String(data.get("kind") || "income"),
      transaction_date: String(data.get("date") || new Date().toISOString().slice(0, 10))
    });
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Lançamento financeiro salvo na nuvem.");
  }

  async function deleteFinance(id) {
    const companyId = companyRequired();
    if (!companyId) return;
    const result = await client.from("financial_transactions").delete()
      .eq("id", id).eq("company_id", companyId);
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Lançamento excluído.");
  }

  async function createTask(form) {
    const companyId = companyRequired();
    if (!companyId) return;
    const data = new FormData(form);
    const title = String(data.get("title") || "").trim();
    if (!title) return;
    const result = await client.from("tasks").insert({
      company_id: companyId,
      title,
      due_date: String(data.get("due") || "") || null
    });
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Tarefa salva na nuvem.");
  }

  async function updateTask(id, completed) {
    const companyId = companyRequired();
    if (!companyId) return;
    const result = await client.from("tasks").update({ is_completed: completed })
      .eq("id", id).eq("company_id", companyId);
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
  }

  async function deleteTask(id) {
    const companyId = companyRequired();
    if (!companyId) return;
    const result = await client.from("tasks").delete()
      .eq("id", id).eq("company_id", companyId);
    if (result.error) throw result.error;
    await loadWorkspaceData(companyId);
    notify("Tarefa excluída.");
  }

  // Capture these events before the legacy local-only handlers.
  const content = document.getElementById("content");
  content?.addEventListener("submit", event => {
    const id = event.target?.id;
    const handlers = { leadForm: createLead, financeForm: createFinance, taskForm: createTask };
    if (!handlers[id]) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const form = event.target;
    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    Promise.resolve(handlers[id](form))
      .catch(errorMessage)
      .finally(() => { if (button) button.disabled = false; });
  }, true);

  content?.addEventListener("change", event => {
    const target = event.target;
    let action = null;
    if (target.matches(".lead-status")) action = updateLeadStage(target.dataset.id, target.value);
    if (target.matches("[data-task-id]")) action = updateTask(target.dataset.taskId, target.checked);
    if (!action) return;
    event.stopImmediatePropagation();
    Promise.resolve(action).catch(errorMessage);
  }, true);

  content?.addEventListener("click", event => {
    const lead = event.target.closest("[data-delete-lead]");
    const finance = event.target.closest("[data-delete-finance]");
    const task = event.target.closest("[data-delete-task]");
    const item = lead || finance || task;
    if (!item) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const action = lead ? deleteLead(lead.dataset.deleteLead)
      : finance ? deleteFinance(finance.dataset.deleteFinance)
      : deleteTask(task.dataset.deleteTask);
    Promise.resolve(action).catch(errorMessage);
  }, true);

  window.addEventListener("vytron:workspace", event => {
    const nextId = event.detail?.company?.id || null;
    if (nextId === activeCompanyId) return;
    activeCompanyId = nextId;
    syncVersion++;
    if (!nextId) {
      clearWorkspaceCache();
      localStorage.removeItem(cacheCompanyKey);
      refresh();
      return;
    }
    loadWorkspaceData(nextId);
  });

  const initialCompanyId = currentCompanyId();
  if (initialCompanyId) {
    activeCompanyId = initialCompanyId;
    loadWorkspaceData(initialCompanyId);
  } else {
    clearWorkspaceCache();
    localStorage.removeItem(cacheCompanyKey);
  }

  window.vytronData = Object.freeze({
    reload: () => {
      const id = currentCompanyId();
      if (id) return loadWorkspaceData(id);
      notify("Entre na VYTRON e selecione uma empresa.");
      return Promise.resolve();
    }
  });
})();
