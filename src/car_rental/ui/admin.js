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
      <h1>Fleet</h1>
      ${actionLink("Add car", "/fleet/new", "")}
    </div>
    ${items.length ? `<div class="cards">${items.map((item, index) => `<article class="card">
      <h2>${escape(carName(item))}</h2>
      <p>${money(item.dailyRate)} / day · ${item.hidden ? "Hidden" : "Listed"}</p>
      <p class="muted">Upcoming bookings: ${escape(item.futureBookingsCount)}</p>
      <div class="actions">
        ${actionLink("Edit", `${fleetPath(item.id)}/edit`)}
        ${actionLink("Service periods", `${fleetPath(item.id)}/service`)}
        <button type="button" class="secondary" data-visibility="${index}">${item.hidden ? "Show in catalog" : "Hide"}</button>
      </div>
    </article>`).join("")}</div>` : '<p class="card">The fleet is empty.</p>'}
  </div>`;
  screen.querySelectorAll("[data-visibility]").forEach((button) => {
    const item = items[button.dataset.visibility];
    button.onclick = async () => {
      if (!item.hidden && !await confirmAction(
        "Hide this car?", `${carName(item)} will be hidden from the catalog. Existing bookings will be kept.`, "Hide",
      )) return;
      await context.run(async () => {
        const { warnings } = await api(carEndpoint(item.id), { method: "PATCH", body: { hidden: !item.hidden } });
        const warning = warnings.find(({ code }) => code === "FUTURE_BOOKINGS_EXIST");
        const message = item.hidden ? "Car is visible in the catalog." : "Car hidden.";
        context.go("/fleet", warning ? `${message} Upcoming bookings kept: ${warning.futureBookingsCount}.` : message);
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
    <a class="back" href="#/fleet">Fleet</a>
    <section class="card">
      <h1>${item ? "Edit car" : "Add car"}</h1>
      ${item ? `<p>${escape(carName(item))}</p>` : ""}
      <form class="stack">
        ${field("Daily rate (€)", "dailyRate", {
          value: item?.dailyRate, attributes: 'required inputmode="decimal" placeholder="35.00"',
        })}
        <fieldset class="stack">
          <legend>Characteristics</legend>
          <div class="stack" id="characteristics"></div>
          <div class="actions"><button type="button" class="secondary" id="add-characteristic">Add characteristic</button></div>
        </fieldset>
        <fieldset class="stack">
          <legend>Photos</legend>
          <label class="field" for="photo-files">Choose photos</label>
          <input id="photo-files" type="file" accept="image/jpeg,image/png,image/webp,.jpeg,.jpg,.png,.webp"
            multiple aria-describedby="photo-help photo-status">
          <p id="photo-help" class="muted">Up to 5 photos. JPEG, PNG or WebP, up to 5 MB each.</p>
          <p id="photo-status" class="notice error" role="status"></p>
          <ul id="photo-previews" class="photo-grid"></ul>
        </fieldset>
        <div class="actions">
          <button>Save</button>
          ${item ? '<button type="button" class="danger" id="delete-car">Delete car</button>' : ""}
        </div>
      </form>
    </section>
  </div>`;
  const rows = screen.querySelector("#characteristics");
  function addRow(name = "", value = "") {
    const row = document.createElement("div");
    row.className = "characteristic";
    row.innerHTML = `${field("Name", "characteristicName", { value: name, attributes: "required" })}
      ${field("Value", "characteristicValue", { value, attributes: "required" })}
      <button type="button" class="secondary" aria-label="Remove characteristic${name ? ` ${escape(name)}` : ""}">Remove</button>`;
    row.querySelector("button").onclick = () => {
      row.remove();
      screen.querySelector("#add-characteristic").focus();
    };
    rows.append(row);
    return row;
  }
  const entries = item ? Object.entries(item.characteristics) : [["Brand", ""], ["Model", ""]];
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
        throw new Error("Enter at least one characteristic and fill in each name and value.");
      }
      if (new Set(names).size !== names.length) throw new Error("Characteristic names must be unique.");
      const rate = data.get("dailyRate").trim().replace(",", ".");
      if (!/^\d+(?:\.\d{1,2})?$/.test(rate) || !/[1-9]/.test(rate)) {
        throw new Error("Enter a positive rate with up to two decimal places.");
      }
      const [whole, fraction = ""] = rate.split(".");
      const body = {
        characteristics: Object.fromEntries(names.map((name, index) => [name, values[index]])),
        dailyRate: `${whole}.${fraction.padEnd(2, "0")}`,
      };
      await api(path, { method: item ? "PATCH" : "POST", body: withPhotos(body) });
      context.go("/fleet", item ? "Changes saved." : "Car added.");
    });
  };
  if (item) {
    screen.querySelector("#delete-car").onclick = async () => {
      if (!await confirmAction("Delete this car?", carName(item), "Delete")) return;
      await context.run(async () => {
        await api(path, { method: "DELETE" });
        context.go("/fleet", "Car deleted.");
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
    <div><a class="back" href="#/fleet">Fleet</a><h1>Service periods</h1><p class="space-top">${escape(carName(car))}</p></div>
    <section class="card">
      <h2>${editing ? "Edit service period" : "Add service period"}</h2>
      <form class="stack">
        <div class="fields">${periodFields(editing || undefined)}</div>
        ${kyivHint}
        <label class="field">Reason<textarea name="reason" rows="3" required>${escape(editing?.reason)}</textarea></label>
        <div class="actions">
          <button>Save</button>
          ${editing ? actionLink("Cancel editing", path) : ""}
        </div>
      </form>
    </section>
    <section class="stack" aria-labelledby="period-list">
      <h2 id="period-list">Saved periods</h2>
      ${items.length ? items.map((item, index) => `<article class="card">
        <h3>${periodText(item)}</h3><p>${escape(item.reason)}</p>
        ${item.startsAt > now ? `<div class="actions">
          ${actionLink("Edit", path + parameters({ period: item.id }))}
          <button type="button" class="danger" data-delete-period="${index}">Delete</button>
        </div>` : `<p class="muted">${item.endsAt <= now ? "Completed" : "In progress"}</p>`}
      </article>`).join("") : '<p class="card">No service periods yet.</p>'}
    </section>
  </div>`;
  onSubmit(context, screen.querySelector("form"), async (values) => {
    const body = { ...readPeriod(values), reason: values.reason };
    await api(editing ? `${apiPath}/${endpoint(editing.id)}` : apiPath, {
      method: editing ? "PATCH" : "POST", body,
    });
    context.go(path, editing ? "Service period updated." : "Service period added.");
  });
  screen.querySelectorAll("[data-delete-period]").forEach((button) => {
    const item = items[button.dataset.deletePeriod];
    button.onclick = async () => {
      if (!await confirmAction("Delete this service period?", periodText(item), "Delete")) return;
      await context.run(async () => {
        await api(`${apiPath}/${endpoint(item.id)}`, { method: "DELETE" });
        context.go(path, "Service period deleted.");
      });
    };
  });
}
