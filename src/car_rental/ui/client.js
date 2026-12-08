import {
  actionLink, carName, confirmAction, details, endpoint, escape, eventTime, field,
  kyivHint, money, notice, onSubmit, parameters, periodFields, periodText, readPeriod,
} from "./common.js";
import { loadPhotos, photoImage } from "./photos.js";

let filters = {};

export async function catalog(context) {
  const { screen, api } = context;
  screen.innerHTML = `<section class="stack" aria-labelledby="search-title">
    <h1 id="search-title">Find a car for your trip</h1>
    <form class="panel stack">
      <div class="search-fields">
        ${field("Brand", "brand", { value: filters.brand, attributes: 'placeholder="e.g. Škoda"' })}
        ${periodFields(filters, false)}
        <button>Find cars</button>
      </div>
      ${kyivHint}
    </form>
  </section>
  <section aria-labelledby="results-title">
    <div class="section-heading"><h2 id="results-title">Cars</h2><p id="count" class="muted" role="status"></p></div>
    <div id="results"></div>
  </section>`;
  const results = screen.querySelector("#results");
  const count = screen.querySelector("#count");
  async function search(criteria) {
    count.textContent = "Searching…";
    results.replaceChildren();
    try {
      const [{ items }, { items: photos }] = await Promise.all([
        api(`/cars${parameters(criteria)}`), api("/car-photos"),
      ]);
      count.textContent = `Cars found: ${items.length}`;
      const dates = parameters({ startsAt: criteria.startsAt, endsAt: criteria.endsAt });
      results.innerHTML = items.length
        ? `<div class="cards">${items.map((item) => `<article class="card">
            ${photoImage(Object.hasOwn(photos, item.id) && photos[item.id].url, carName(item))}
            <h3>${escape(carName(item))}</h3>
            <p class="muted">${money(item.dailyRate)} / day</p>
            <div class="actions">${actionLink("View car", `/cars/${endpoint(item.id)}${dates}`)}</div>
          </article>`).join("")}</div>`
        : '<p class="card">No cars match your search. Try another brand or rental period.</p>';
      loadPhotos(results, context.signal);
    } finally {
      if (count.textContent === "Searching…") count.textContent = "";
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
    <a class="back" href="#/">Catalog</a>
    <article class="card">
      <h1>${escape(carName(item))}</h1>
      <div class="car-gallery" aria-label="Car photos">
        ${photos.length ? photos.map(({ url }, index) =>
    photoImage(url, `${carName(item)} — photo ${index + 1}`, item.hidden)).join("") : photoImage()}
      </div>
      <p class="price">${money(item.dailyRate)} / day</p>
      ${details(Object.entries(item.characteristics))}
      <form class="stack space-top">
        <div class="fields">${periodFields(period)}</div>
        ${kyivHint}
        <div class="actions"><button>${isClient ? "Get a quote" : "Check availability"}</button></div>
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
      <h2 id="quote-title">Rental quote</h2>
      ${changed ? '<p class="notice warning" role="status">The price has changed. Review the new total and confirm it.</p>' : ""}
      <p>Billable days: ${escape(quote.billableDays)} × ${money(quote.dailyRate)}</p>
      <div class="actions sticky-action">
        <p class="total">${money(quote.totalPrice)}</p>
        <button type="button">${changed ? "Confirm new price" : "Confirm booking"}</button>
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
        context.go("/bookings", "Booking confirmed.");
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
      ? "This car is available for the selected period."
      : "This car is unavailable for the selected period. Try different dates.", available ? "" : "warning");
    if (available && !role) {
      quotePanel.innerHTML = '<button type="button" class="secondary">Sign in to book</button>';
      quotePanel.querySelector("button").onclick = () => context.signIn(`${path}${parameters(dates)}`);
    }
  });
}

const emailField = (value) => field("Email", "email", {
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
    <h1>Sign in</h1>
    <form class="stack">
      ${emailField(context.loginEmail)}
      ${passwordField("Password", "password")}
      <button>Sign in</button>
    </form>
    <p><a href="#/register">Create an account</a></p>
  </section>`;
  onSubmit(context, screen.querySelector("form"), async (body) => {
    context.signedIn(await api("/sessions", { method: "POST", body, authenticated: false }));
  });
}

export function registration(context) {
  const { screen, api } = context;
  screen.innerHTML = `<section class="auth card">
    <h1>Create an account</h1>
    <form class="stack">
      <div class="fields">
        ${contactField("First name", "firstName", "given-name")}
        ${contactField("Last name", "lastName", "family-name")}
      </div>
      ${contactField("Phone", "phone", "tel")}
      ${emailField()}
      ${passwordField("Password", "password", true)}
      <button>Register</button>
    </form>
    <p><a href="#/login">I already have an account</a></p>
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
    <h1>Profile</h1>
    <section class="card">
      <h2>Contact details</h2>
      <p class="muted">${escape(account.email)}</p>
      <form id="contacts" class="stack">
        <div class="fields">
          ${contactField("First name", "firstName", "given-name", account.firstName)}
          ${contactField("Last name", "lastName", "family-name", account.lastName)}
          ${contactField("Phone", "phone", "tel", account.phone)}
        </div>
        <div class="actions"><button>Save</button></div>
      </form>
    </section>
    <section class="card">
      <h2>Change password</h2>
      <form id="password" class="stack">
        <div class="fields">
          ${passwordField("Current password", "currentPassword")}
          ${passwordField("New password", "newPassword", true)}
        </div>
        <div class="actions"><button>Change password</button></div>
      </form>
    </section>
  </div>`;
  onSubmit(context, screen.querySelector("#contacts"), async (body) => {
    await api("/profile", { method: "PATCH", body });
    context.notify("Contact details saved.");
  });
  onSubmit(context, screen.querySelector("#password"), async (body) => {
    await api("/profile/password", { method: "PUT", body });
    context.changePassword();
  });
}

const states = {
  confirmed: "Confirmed", active: "Active", completed: "Completed", cancelled: "Cancelled",
};
const badge = (status) => `<p class="badge ${escape(status)}">${states[status]}</p>`;

export async function bookings({ api, screen, role }) {
  const { items } = await api("/bookings");
  screen.innerHTML = `<div class="stack">
    <h1>${role === "client" ? "My Bookings" : "Bookings"}</h1>
    ${items.length ? `<div class="cards">${items.map((item) => `<article class="card">
      <h2>${escape(carName(item.car))}</h2>
      ${badge(item.status)}
      <p class="muted">${periodText(item)}</p>
      <p class="price">${money(item.totalPrice)}</p>
      <div class="actions">${actionLink("View details", `/bookings/${endpoint(item.id)}`)}</div>
    </article>`).join("")}</div>` : '<p class="card">No bookings yet.</p>'}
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
    <a class="back" href="#/bookings">${admin ? "Bookings" : "My Bookings"}</a>
    <article class="card">
      <h1>${escape(carName(item.car))}</h1>
      ${badge(item.status)}
      <p>${periodText(item)}</p>
      <p class="muted">Kyiv time</p>
      <p class="total">${money(item.totalPrice)}</p>
      ${item.status === "confirmed" && !admin
        ? `<p class="muted">Cancel by ${eventTime(item.clientCancellationDeadline)}</p>`
        : ""}
      ${item.client ? `<h2>Customer contact details</h2>${details([
        ["First name", `${item.client.firstName} ${item.client.lastName}`],
        ["Email", item.client.email], ["Phone", item.client.phone],
      ])}` : ""}
      ${cancellation ? `<h2>Cancellation</h2>${details([
        ["Kyiv time", eventTime(cancellation.cancelledAt)],
        ["Cancelled by", cancellation.authorRole === "administrator" ? "Administrator" : "Customer"],
        ...(cancellation.reason === null ? [] : [["Reason", cancellation.reason]]),
      ])}` : ""}
      ${canCancel ? '<div class="actions"><button type="button" class="danger">Cancel booking</button></div>' : ""}
    </article>
  </div>`;
  if (canCancel) {
    screen.querySelector("button").onclick = async () => {
      const body = await confirmAction("Cancel booking?", carName(item.car), "Confirm cancellation", admin);
      if (!body) return;
      await context.run(async () => {
        await api(`${path}/cancellation`, { method: "POST", body });
        context.go(path, "Booking cancelled.");
      });
    };
  }
}
