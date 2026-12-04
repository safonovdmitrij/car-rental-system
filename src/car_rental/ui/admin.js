import {
  actionLink, carName, confirmAction, endpoint, escape, field, kyivHint, money,
  nowInKyiv, onSubmit, parameters, periodFields, periodText, readPeriod,
} from "./common.js";
import { photoEditor } from "./photos.js";

const carEndpoint = (id) => `/cars/${endpoint(id)}`;
const fleetPath = (id) => `/fleet/${endpoint(id)}`;

export async function fleet(context) {
  const { api, screen } = context;
  const { items } = await api("/admin/cars");
  screen.innerHTML = `<div class="stack">
    <div class="section-heading">
      <h1>Автопарк</h1>
      ${actionLink("Додати авто", "/fleet/new", "")}
    </div>
    ${items.length ? `<div class="cards">${items.map((item, index) => `<article class="card">
      <h2>${escape(carName(item))}</h2>
      <p>${money(item.dailyRate)} / доба · ${item.hidden ? "Приховано" : "У каталозі"}</p>
      <p class="muted">Майбутні бронювання: ${escape(item.futureBookingsCount)}</p>
      <div class="actions">
        ${actionLink("Редагувати", `${fleetPath(item.id)}/edit`)}
        ${actionLink("Службові періоди", `${fleetPath(item.id)}/service`)}
        <button type="button" class="secondary" data-visibility="${index}">${item.hidden ? "Повернути в каталог" : "Приховати"}</button>
      </div>
    </article>`).join("")}</div>` : '<p class="card">Автопарк поки порожній.</p>'}
  </div>`;
  screen.querySelectorAll("[data-visibility]").forEach((button) => {
    const item = items[button.dataset.visibility];
    button.onclick = async () => {
      if (!item.hidden && !await confirmAction(
        "Приховати авто?", `${carName(item)} зникне з каталогу. Наявні бронювання збережуться.`, "Приховати",
      )) return;
      await context.run(async () => {
        const { warnings } = await api(carEndpoint(item.id), { method: "PATCH", body: { hidden: !item.hidden } });
        const warning = warnings.find(({ code }) => code === "FUTURE_BOOKINGS_EXIST");
        const message = item.hidden ? "Авто повернуто в каталог." : "Авто приховано.";
        context.go("/fleet", warning ? `${message} Збережено майбутні бронювання: ${warning.futureBookingsCount}.` : message);
      });
    };
  });
}

export async function editCar(context, id) {
  const { api, screen } = context;
  const path = id ? carEndpoint(id) : "/cars";
  const [item, { items: photos }] = id
    ? await Promise.all([api(path), api(`${path}/photos`)])
    : [null, { items: [] }];
  screen.innerHTML = `<div class="screen">
    <a class="back" href="#/fleet">Автопарк</a>
    <section class="card">
      <h1>${item ? "Редагувати авто" : "Додати авто"}</h1>
      ${item ? `<p>${escape(carName(item))}</p>` : ""}
      <form class="stack">
        ${field("Тариф за добу, грн", "dailyRate", {
          value: item?.dailyRate, attributes: 'required inputmode="decimal" placeholder="950,00"',
        })}
        <fieldset class="stack">
          <legend>Характеристики</legend>
          <div class="stack" id="characteristics"></div>
          <div class="actions"><button type="button" class="secondary" id="add-characteristic">Додати характеристику</button></div>
        </fieldset>
        <fieldset class="stack">
          <legend>Фотографії</legend>
          <label class="field" for="photo-files">Вибрати фото з комп’ютера</label>
          <input id="photo-files" type="file" accept="image/jpeg,image/png,image/webp,.jpeg,.jpg,.png,.webp"
            multiple aria-describedby="photo-help photo-status">
          <p id="photo-help" class="muted">До 5 фото. JPEG, PNG або WebP, до 5 МБ на файл.</p>
          <p id="photo-status" class="notice error" role="status"></p>
          <ul id="photo-previews" class="photo-grid"></ul>
        </fieldset>
        <div class="actions">
          <button>Зберегти</button>
          ${item ? '<button type="button" class="danger" id="delete-car">Видалити авто</button>' : ""}
        </div>
      </form>
    </section>
  </div>`;
  const rows = screen.querySelector("#characteristics");
  function addRow(name = "", value = "") {
    const row = document.createElement("div");
    row.className = "characteristic";
    row.innerHTML = `${field("Назва", "characteristicName", { value: name, attributes: "required" })}
      ${field("Значення", "characteristicValue", { value, attributes: "required" })}
      <button type="button" class="secondary" aria-label="Вилучити характеристику${name ? ` ${escape(name)}` : ""}">Вилучити</button>`;
    row.querySelector("button").onclick = () => {
      row.remove();
      screen.querySelector("#add-characteristic").focus();
    };
    rows.append(row);
    return row;
  }
  const entries = item ? Object.entries(item.characteristics) : [["Марка", ""], ["Модель", ""]];
  entries.forEach(([key, value]) => addRow(key, value));
  screen.querySelector("#add-characteristic").onclick = () => addRow().querySelector("input").focus();
  const form = screen.querySelector("form");
  const withPhotos = photoEditor(context, photos, item?.hidden);
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    context.run(async () => {
      const names = data.getAll("characteristicName");
      const values = data.getAll("characteristicValue");
      if (!names.length || names.some((name) => !name.trim()) || values.some((value) => !value.trim())) {
        throw new Error("Заповніть щонайменше одну характеристику авто.");
      }
      if (new Set(names).size !== names.length) throw new Error("Назви характеристик мають бути унікальними.");
      const rate = data.get("dailyRate").trim().replace(",", ".");
      if (!/^\d+(?:\.\d{1,2})?$/.test(rate) || !/[1-9]/.test(rate)) {
        throw new Error("Вкажіть додатний тариф з точністю до двох знаків після коми.");
      }
      const [whole, fraction = ""] = rate.split(".");
      const body = {
        characteristics: Object.fromEntries(names.map((name, index) => [name, values[index]])),
        dailyRate: `${whole}.${fraction.padEnd(2, "0")}`,
      };
      await api(path, { method: item ? "PATCH" : "POST", body: withPhotos(body) });
      context.go("/fleet", item ? "Зміни збережено." : "Авто додано.");
    });
  };
  if (item) {
    screen.querySelector("#delete-car").onclick = async () => {
      if (!await confirmAction("Видалити авто?", carName(item), "Видалити")) return;
      await context.run(async () => {
        await api(path, { method: "DELETE" });
        context.go("/fleet", "Авто видалено.");
      });
    };
  }
}

export async function servicePeriods(context, id) {
  const { api, screen, params } = context;
  const apiPath = `${carEndpoint(id)}/service-unavailabilities`;
  const path = `${fleetPath(id)}/service`;
  const periodId = params.get("period");
  const [car, { items }, editing] = await Promise.all([
    api(carEndpoint(id)), api(apiPath), periodId ? api(`${apiPath}/${endpoint(periodId)}`) : null,
  ]);
  const now = nowInKyiv();
  screen.innerHTML = `<div class="screen stack">
    <div><a class="back" href="#/fleet">Автопарк</a><h1>Службові періоди</h1><p class="space-top">${escape(carName(car))}</p></div>
    <section class="card">
      <h2>${editing ? "Редагувати службовий період" : "Додати службовий період"}</h2>
      <form class="stack">
        <div class="fields">${periodFields(editing || undefined)}</div>
        ${kyivHint}
        <label class="field">Причина<textarea name="reason" rows="3" required>${escape(editing?.reason)}</textarea></label>
        <div class="actions">
          <button>Зберегти</button>
          ${editing ? actionLink("Скасувати редагування", path) : ""}
        </div>
      </form>
    </section>
    <section class="stack" aria-labelledby="period-list">
      <h2 id="period-list">Збережені періоди</h2>
      ${items.length ? items.map((item, index) => `<article class="card">
        <h3>${periodText(item)}</h3><p>${escape(item.reason)}</p>
        ${item.startsAt > now ? `<div class="actions">
          ${actionLink("Редагувати", path + parameters({ period: item.id }))}
          <button type="button" class="danger" data-delete-period="${index}">Видалити</button>
        </div>` : `<p class="muted">${item.endsAt <= now ? "Завершено" : "Триває"}</p>`}
      </article>`).join("") : '<p class="card">Службових періодів поки немає.</p>'}
    </section>
  </div>`;
  onSubmit(context, screen.querySelector("form"), async (values) => {
    const body = { ...readPeriod(values), reason: values.reason };
    await api(editing ? `${apiPath}/${endpoint(editing.id)}` : apiPath, {
      method: editing ? "PATCH" : "POST", body,
    });
    context.go(path, editing ? "Службовий період оновлено." : "Службовий період додано.");
  });
  screen.querySelectorAll("[data-delete-period]").forEach((button) => {
    const item = items[button.dataset.deletePeriod];
    button.onclick = async () => {
      if (!await confirmAction("Видалити службовий період?", periodText(item), "Видалити")) return;
      await context.run(async () => {
        await api(`${apiPath}/${endpoint(item.id)}`, { method: "DELETE" });
        context.go(path, "Службовий період видалено.");
      });
    };
  });
}
