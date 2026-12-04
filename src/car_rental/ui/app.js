import { api, errorText, escape, notice, readSession, saveSession } from "./common.js";
import { booking, bookings, car, catalog, login, profile, registration } from "./client.js";
import { editCar, fleet, servicePeriods } from "./admin.js";

const main = document.querySelector("#main");
const navigation = document.querySelector("#navigation");
let view = 0;
let flash = "";
let afterLogin = "";
let loginEmail = "";
let lastRoute;
let viewController;

const routes = [
  [/^\/$/, catalog],
  [/^\/cars\/([^/]+)$/, car],
  [/^\/login$/, login, "guest"],
  [/^\/register$/, registration, "guest"],
  [/^\/profile$/, profile, "client"],
  [/^\/bookings$/, bookings, "account"],
  [/^\/bookings\/([^/]+)$/, booking, "account"],
  [/^\/fleet$/, fleet, "administrator"],
  [/^\/fleet\/new$/, editCar, "administrator"],
  [/^\/fleet\/([^/]+)\/edit$/, editCar, "administrator"],
  [/^\/fleet\/([^/]+)\/service$/, servicePeriods, "administrator"],
];

function go(path, message = "") {
  flash = message;
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

function signIn(path, message, email = "") {
  afterLogin = path;
  loginEmail = email;
  go("/login", message);
}

function updateNavigation(role, path) {
  const links = [["/", "Каталог"]];
  if (role === "client") links.push(["/bookings", "Мої бронювання"], ["/profile", "Профіль"]);
  if (role === "administrator") links.push(["/fleet", "Автопарк"], ["/bookings", "Бронювання"]);
  if (!role) links.push(["/login", "Увійти"]);
  navigation.innerHTML = links.map(([href, label]) => {
    const active = path === href || (href !== "/" && path.startsWith(`${href}/`));
    return `<a href="#${href}"${active ? ' aria-current="page"' : ""}>${label}</a>`;
  }).join("") + (role ? '<button type="button" class="secondary">Вийти</button>' : "");
  const logout = navigation.querySelector("button");
  if (logout) logout.onclick = () => {
    saveSession(null);
    afterLogin = "";
    loginEmail = "";
    go("/", "Ви вийшли з акаунта.");
  };
}

async function render() {
  viewController?.abort();
  viewController = new AbortController();
  const { signal } = viewController;
  const id = ++view;
  const route = location.hash.slice(1) || "/";
  const [path, query] = route.split("?", 2);
  const role = readSession()?.role;
  const selected = routes.find(([pattern]) => pattern.test(path));
  const access = selected?.[2];
  if (!role && access && access !== "guest") {
    signIn(route, "Увійдіть, щоб продовжити.");
    return;
  }
  if (role && access === "guest") {
    go(role === "administrator" ? "/fleet" : "/");
    return;
  }

  updateNavigation(role, path);
  if (lastRoute !== route) {
    main.focus();
    window.scrollTo(0, 0);
  }
  lastRoute = route;
  const message = flash;
  flash = "";
  main.innerHTML = '<div id="status" class="notice" role="status"></div><div id="screen"><p role="status">Завантаження…</p></div>';
  const screen = main.querySelector("#screen");
  const status = main.querySelector("#status");
  const current = () => view === id;
  const report = (error) => {
    if (!current()) return;
    if (error.code === "AUTHENTICATION_REQUIRED") {
      saveSession(null);
      signIn(route, "Сеанс завершився. Увійдіть ще раз.");
      return;
    }
    notice(status, errorText(error), "error");
    status.scrollIntoView({ block: "nearest" });
  };
  let busy = false;
  const run = async (task) => {
    if (busy || !current()) return;
    busy = true;
    notice(status);
    screen.setAttribute("aria-busy", "true");
    const controls = [...screen.querySelectorAll("button:enabled, input:enabled, select:enabled, textarea:enabled")];
    controls.forEach((element) => { element.disabled = true; });
    try {
      await task();
    } catch (error) {
      report(error);
    } finally {
      controls.forEach((element) => { element.disabled = false; });
      screen.removeAttribute("aria-busy");
      busy = false;
    }
  };
  const context = {
    api, role, screen, current, run, signal, params: new URLSearchParams(query), loginEmail,
    notify: (message, kind) => notice(status, message, kind),
    go: (path, message) => { if (current()) go(path, message); },
    signIn: (path, message, email) => { if (current()) signIn(path, message, email); },
    registered(email) {
      if (current()) signIn(afterLogin, "Акаунт створено. Увійдіть, щоб продовжити.", email);
    },
    signedIn(session) {
      if (!current()) return;
      saveSession(session);
      const target = session.role === "administrator" ? "/fleet" : afterLogin || "/";
      afterLogin = "";
      loginEmail = "";
      go(target);
    },
    changePassword() {
      if (!current()) return;
      saveSession(null);
      signIn("/profile", "Пароль змінено. Увійдіть із новим паролем.");
    },
  };
  if (message) notice(status, message);

  if (!selected || (access && !["account", "guest", role].includes(access))) {
    screen.innerHTML = `<div class="stack"><h1>${selected ? "Доступ заборонено" : "Сторінку не знайдено"}</h1>
      <p><a href="#/">До каталогу</a></p></div>`;
    return;
  }
  const [pattern, renderScreen] = selected;
  try {
    const [, encodedId] = path.match(pattern);
    await renderScreen(context, encodedId && decodeURIComponent(encodedId));
  } catch (error) {
    screen.innerHTML = `<div class="stack"><h1>Не вдалося завантажити сторінку</h1>
      <p><a href="#${escape(route)}" id="retry">Спробувати ще раз</a></p></div>`;
    screen.querySelector("#retry").onclick = (event) => {
      event.preventDefault();
      render();
    };
    report(error);
  }
}

window.addEventListener("hashchange", render);
render();
