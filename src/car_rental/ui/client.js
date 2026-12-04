import {
  actionLink, carName, confirmAction, details, endpoint, escape, eventTime, field,
  kyivHint, money, notice, onSubmit, parameters, periodFields, periodText, readPeriod,
} from "./common.js";
import { loadPhotos, photoImage } from "./photos.js";

let filters = {};

export async function catalog(context) {
  const { screen, api } = context;
  screen.innerHTML = `<section class="stack" aria-labelledby="search-title">
    <h1 id="search-title">Знайдіть авто для своєї поїздки</h1>
    <form class="panel stack">
      <div class="search-fields">
        ${field("Марка", "brand", { value: filters.brand, attributes: 'placeholder="Наприклад, Škoda"' })}
        ${periodFields(filters, false)}
        <button>Знайти авто</button>
      </div>
      ${kyivHint}
    </form>
  </section>
  <section aria-labelledby="results-title">
    <div class="section-heading"><h2 id="results-title">Автомобілі</h2><p id="count" class="muted" role="status"></p></div>
    <div id="results"></div>
  </section>`;
  const results = screen.querySelector("#results");
  const count = screen.querySelector("#count");
  async function search(criteria) {
    count.textContent = "Пошук…";
    results.replaceChildren();
    try {
      const [{ items }, { items: photos }] = await Promise.all([
        api(`/cars${parameters(criteria)}`), api("/car-photos"),
      ]);
      count.textContent = `Знайдено: ${items.length}`;
      const dates = parameters({ startsAt: criteria.startsAt, endsAt: criteria.endsAt });
      results.innerHTML = items.length
        ? `<div class="cards">${items.map((item) => `<article class="card">
            ${photoImage(Object.hasOwn(photos, item.id) && photos[item.id].url, carName(item))}
            <h3>${escape(carName(item))}</h3>
            <p class="muted">${money(item.dailyRate)} / доба</p>
            <div class="actions">${actionLink("Переглянути авто", `/cars/${endpoint(item.id)}${dates}`)}</div>
          </article>`).join("")}</div>`
        : '<p class="card">Авто за цими параметрами не знайдено. Змініть марку або період і повторіть пошук.</p>';
      loadPhotos(results, context.signal);
    } finally {
      if (count.textContent === "Пошук…") count.textContent = "";
    }
  }
  onSubmit(context, screen.querySelector("form"), async (values) => {
    filters = { brand: values.brand.trim(), ...readPeriod(values) };
    await search(filters);
  });
  await context.run(() => search(filters));
}

export async function car(context, id) {
  const { screen, api, role } = context;
  const path = `/cars/${endpoint(id)}`;
  const [item, { items: photos }] = await Promise.all([api(path), api(`${path}/photos`)]);
  const period = {
    startsAt: context.params.get("startsAt") || "",
    endsAt: context.params.get("endsAt") || "",
  };
  const isClient = role === "client";
  screen.innerHTML = `<div class="screen">
    <a class="back" href="#/">Каталог</a>
    <article class="card">
      <h1>${escape(carName(item))}</h1>
      <div class="car-gallery" aria-label="Фотографії авто">
        ${photos.length ? photos.map(({ url }, index) =>
    photoImage(url, `${carName(item)} — фото ${index + 1}`, item.hidden)).join("") : photoImage()}
      </div>
      <p class="price">${money(item.dailyRate)} / доба</p>
      ${details(Object.entries(item.characteristics))}
      <form class="stack space-top">
        <div class="fields">${periodFields(period)}</div>
        ${kyivHint}
        <div class="actions"><button>${isClient ? "Розрахувати вартість" : "Перевірити доступність"}</button></div>
      </form>
      <div id="availability" class="notice" role="status"></div>
      <div id="quote"></div>
    </article>
  </div>`;
  loadPhotos(screen, context.signal);
  const form = screen.querySelector("form");
  const availability = screen.querySelector("#availability");
  const quotePanel = screen.querySelector("#quote");

  function showQuote(quote, changed = false) {
    quotePanel.innerHTML = `<section class="panel stack" aria-labelledby="quote-title">
      <h2 id="quote-title">Вартість прокату</h2>
      ${changed ? '<p class="notice warning" role="status">Вартість змінилася. Перевірте нову суму й підтвердьте її ще раз.</p>' : ""}
      <p>Діб до оплати: ${escape(quote.billableDays)} × ${money(quote.dailyRate)}</p>
      <div class="actions sticky-action">
        <p class="total">${money(quote.totalPrice)}</p>
        <button type="button">${changed ? "Підтвердити нову суму" : "Підтвердити бронювання"}</button>
      </div>
    </section>`;
    const confirmButton = quotePanel.querySelector("button");
    if (changed) confirmButton.focus();
    confirmButton.onclick = () => context.run(async () => {
      const { startsAt, endsAt, priceConfirmationToken } = quote;
      try {
        await api("/bookings", {
          method: "POST", body: { carId: id, startsAt, endsAt, priceConfirmationToken },
        });
        context.go("/bookings", "Бронювання підтверджено.");
      } catch (error) {
        if (error.code === "PRICE_CHANGED" && error.details?.quote) {
          showQuote(error.details.quote, true);
          return;
        }
        if (error.code === "CAR_UNAVAILABLE"
            || error.details?.fields?.some(({ field }) => field === "priceConfirmationToken")) {
          quotePanel.replaceChildren();
        }
        throw error;
      }
    });
  }

  function resetResults() {
    notice(availability);
    quotePanel.replaceChildren();
    context.notify("");
  }
  form.oninput = resetResults;
  onSubmit(context, form, async (values) => {
    resetResults();
    const dates = readPeriod(values);
    if (isClient) {
      showQuote(await api("/booking-quotes", { method: "POST", body: { carId: id, ...dates } }));
      return;
    }
    const { available } = await api(`${path}/availability${parameters(dates)}`);
    notice(availability, available
      ? "Авто доступне у вибраний період."
      : "Авто недоступне у вибраний період. Спробуйте інші дати.", available ? "" : "warning");
    if (available && !role) {
      quotePanel.innerHTML = '<button type="button" class="secondary">Увійти для бронювання</button>';
      quotePanel.querySelector("button").onclick = () => context.signIn(`${path}${parameters(dates)}`);
    }
  });
}

const emailField = (value) => field("Електронна пошта", "email", {
  type: "email", value, attributes: "required autocomplete=email",
});
const passwordField = (label, name, isNew) => field(label, name, {
  type: "password",
  attributes: isNew ? "required minlength=8 autocomplete=new-password" : "required autocomplete=current-password",
});
const contactField = (label, name, autocomplete, value) => field(label, name, {
  type: name === "phone" ? "tel" : "text",
  value, attributes: `required autocomplete=${autocomplete}`,
});

export function login(context) {
  const { screen, api } = context;
  screen.innerHTML = `<section class="auth card">
    <h1>Вхід</h1>
    <form class="stack">
      ${emailField(context.loginEmail)}
      ${passwordField("Пароль", "password")}
      <button>Увійти</button>
    </form>
    <p><a href="#/register">Створити акаунт</a></p>
  </section>`;
  onSubmit(context, screen.querySelector("form"), async (body) => {
    context.signedIn(await api("/sessions", { method: "POST", body, authenticated: false }));
  });
}

export function registration(context) {
  const { screen, api } = context;
  screen.innerHTML = `<section class="auth card">
    <h1>Створіть акаунт</h1>
    <form class="stack">
      <div class="fields">
        ${contactField("Ім’я", "firstName", "given-name")}
        ${contactField("Прізвище", "lastName", "family-name")}
      </div>
      ${contactField("Телефон", "phone", "tel")}
      ${emailField()}
      ${passwordField("Пароль", "password", true)}
      <button>Зареєструватися</button>
    </form>
    <p><a href="#/login">Я вже маю акаунт</a></p>
  </section>`;
  onSubmit(context, screen.querySelector("form"), async (body) => {
    await api("/clients", { method: "POST", body, authenticated: false });
    context.registered(body.email);
  });
}

export async function profile(context) {
  const { screen, api } = context;
  const account = await api("/profile");
  screen.innerHTML = `<div class="screen stack">
    <h1>Профіль</h1>
    <section class="card">
      <h2>Контакти</h2>
      <p class="muted">${escape(account.email)}</p>
      <form id="contacts" class="stack">
        <div class="fields">
          ${contactField("Ім’я", "firstName", "given-name", account.firstName)}
          ${contactField("Прізвище", "lastName", "family-name", account.lastName)}
          ${contactField("Телефон", "phone", "tel", account.phone)}
        </div>
        <div class="actions"><button>Зберегти</button></div>
      </form>
    </section>
    <section class="card">
      <h2>Зміна пароля</h2>
      <form id="password" class="stack">
        <div class="fields">
          ${passwordField("Поточний пароль", "currentPassword")}
          ${passwordField("Новий пароль", "newPassword", true)}
        </div>
        <div class="actions"><button>Змінити пароль</button></div>
      </form>
    </section>
  </div>`;
  onSubmit(context, screen.querySelector("#contacts"), async (body) => {
    await api("/profile", { method: "PATCH", body });
    context.notify("Контакти збережено.");
  });
  onSubmit(context, screen.querySelector("#password"), async (body) => {
    await api("/profile/password", { method: "PUT", body });
    context.changePassword();
  });
}

const states = {
  confirmed: "Підтверджено", active: "Активне", completed: "Завершено", cancelled: "Скасовано",
};
const badge = (status) => `<p class="badge ${escape(status)}">${states[status]}</p>`;

export async function bookings({ api, screen, role }) {
  const { items } = await api("/bookings");
  screen.innerHTML = `<div class="stack">
    <h1>${role === "client" ? "Мої бронювання" : "Бронювання"}</h1>
    ${items.length ? `<div class="cards">${items.map((item) => `<article class="card">
      <h2>${escape(carName(item.car))}</h2>
      ${badge(item.status)}
      <p class="muted">${periodText(item)}</p>
      <p class="price">${money(item.totalPrice)}</p>
      <div class="actions">${actionLink("Деталі", `/bookings/${endpoint(item.id)}`)}</div>
    </article>`).join("")}</div>` : '<p class="card">Бронювань поки немає.</p>'}
  </div>`;
}

export async function booking(context, id) {
  const { api, screen, role } = context;
  const path = `/bookings/${endpoint(id)}`;
  const item = await api(path);
  const admin = role === "administrator";
  const canCancel = item.status === "confirmed"
    && (admin || Date.now() <= Date.parse(item.clientCancellationDeadline));
  const cancellation = item.cancellation;
  screen.innerHTML = `<div class="screen">
    <a class="back" href="#/bookings">${admin ? "Бронювання" : "Мої бронювання"}</a>
    <article class="card">
      <h1>${escape(carName(item.car))}</h1>
      ${badge(item.status)}
      <p>${periodText(item)}</p>
      <p class="muted">Час за Києвом</p>
      <p class="total">${money(item.totalPrice)}</p>
      ${item.status === "confirmed" && !admin
        ? `<p class="muted">Скасування до ${eventTime(item.clientCancellationDeadline)} включно</p>`
        : ""}
      ${item.client ? `<h2>Контакти клієнта</h2>${details([
        ["Ім’я", `${item.client.firstName} ${item.client.lastName}`],
        ["Електронна пошта", item.client.email], ["Телефон", item.client.phone],
      ])}` : ""}
      ${cancellation ? `<h2>Скасування</h2>${details([
        ["Час за Києвом", eventTime(cancellation.cancelledAt)],
        ["Хто скасував", cancellation.authorRole === "administrator" ? "Адміністратор" : "Клієнт"],
        ...(cancellation.reason === null ? [] : [["Причина", cancellation.reason]]),
      ])}` : ""}
      ${canCancel ? '<div class="actions"><button type="button" class="danger">Скасувати бронювання</button></div>' : ""}
    </article>
  </div>`;
  if (canCancel) {
    screen.querySelector("button").onclick = async () => {
      const body = await confirmAction("Скасувати бронювання?", carName(item.car), "Підтвердити скасування", admin);
      if (!body) return;
      await context.run(async () => {
        await api(`${path}/cancellation`, { method: "POST", body });
        context.go(path, "Бронювання скасовано.");
      });
    };
  }
}
