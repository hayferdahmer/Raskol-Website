(() => {
  const title = document.querySelector("#ap-page-title");
  const views = [...document.querySelectorAll("[data-panel]")];
  const nav = [...document.querySelectorAll("[data-view]")];
  const titles = { overview: "Обзор", properties: "Недвижимость", editorial: "Оформление", staff: "Сотрудники", audit: "Журнал действий" };
  function showView(name) {
    views.forEach((view) => view.classList.toggle("is-visible", view.dataset.panel === name));
    nav.forEach((item) => item.classList.toggle("is-active", item.dataset.view === name));
    if (title) title.textContent = titles[name] || "Обзор";
    document.querySelector("#main-content")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  nav.forEach((item) => item.addEventListener("click", () => showView(item.dataset.view)));
  document.querySelectorAll("[data-go]").forEach((item) => item.addEventListener("click", () => showView(item.dataset.go)));
  const toast = document.querySelector("#ap-toast");
  let toastTimer;
  function notify(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }
  document.querySelectorAll("[data-edit]").forEach((item) => item.addEventListener("click", () => {
    showView("editorial");
    notify("Открыт демонстрационный редактор: " + item.dataset.edit);
  }));
  document.querySelector("#ap-demo-save")?.addEventListener("click", () => notify("Демо-режим: черновик не сохранён и не отправлен."));
  document.querySelector("#ap-new-property")?.addEventListener("click", () => notify("Создание записи будет доступно после подключения авторизации и API."));
  document.querySelector("#ap-invite")?.addEventListener("click", () => notify("Приглашения появятся после подключения защищённого backend."));
  const overlay = document.querySelector("#ap-login");
  const openLogin = () => { overlay.hidden = false; document.querySelector("#ap-login-close")?.focus(); };
  const closeLogin = () => { overlay.hidden = true; document.querySelector("#ap-login-open")?.focus(); };
  document.querySelector("#ap-login-open")?.addEventListener("click", openLogin);
  document.querySelector("#ap-login-close")?.addEventListener("click", closeLogin);
  overlay?.addEventListener("click", (event) => { if (event.target === overlay) closeLogin(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && overlay && !overlay.hidden) closeLogin(); });
  document.querySelector("#ap-demo-login")?.addEventListener("submit", (event) => {
    event.preventDefault();
    notify("Это только макет. Проверка пароля и TOTP пока не подключена.");
  });
})();
