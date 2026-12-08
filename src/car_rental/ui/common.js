const sessionKey = "car-rental-session";
const dialog = document.querySelector("#confirmation");
const dialogForm = document.querySelector("#dialog-form");
const kyivClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Kyiv", dateStyle: "short", timeStyle: "short",
});
const errorMessages = {
  BAD_REQUEST: "The server could not read the request.",
  AUTHENTICATION_REQUIRED: "Sign in to continue.",
  FORBIDDEN: "You don't have permission to do this.",
  NOT_FOUND: "The requested item could not be found.",
  METHOD_NOT_ALLOWED: "This action is unavailable.",
  INTERNAL_ERROR: "Something went wrong on the server. Try again later.",
  SERVICE_UNAVAILABLE: "The service is temporarily unavailable. Try again later.",
  EMAIL_ALREADY_EXISTS: "An account with this email already exists.",
  INVALID_CREDENTIALS: "Incorrect email or password.",
  LOGIN_BLOCKED: "Sign-in is temporarily locked after too many failed attempts.",
  CAR_UNAVAILABLE: "This car is unavailable for the selected period. Change the dates and get a new quote.",
  ALREADY_CANCELLED: "This booking is already cancelled.",
  CANCELLATION_DEADLINE_PASSED: "The cancellation deadline has passed.",
  BOOKING_NOT_CANCELLABLE: "This booking has already started or ended.",
  PRICE_CHANGED: "The price has changed. Get a new quote.",
  CAR_HAS_RELATED_RECORDS: "This car has related records. You can hide it from the catalog.",
  INVALID_CAR_PHOTO: "Choose a valid JPEG, PNG or WebP image.",
  CAR_PHOTO_TOO_LARGE: "Each photo must be 5 MB or smaller.",
  CAR_PHOTOS_CHANGED: "The photos have changed. Reopen the car editor.",
  SERVICE_PERIOD_CONFLICT: "This service period overlaps a booking or another service period. Choose different dates.",
  SERVICE_PERIOD_ALREADY_STARTED: "This service period has started and can no longer be changed.",
  VALIDATION_ERROR: "Check the information you entered.",
};
const fieldErrors = {
  brand: "Enter a valid brand.",
  characteristics: "Fill in each characteristic name and value.",
  credentials: "Enter your email and password.",
  dailyRate: "Enter a positive daily rate with up to two decimal places.",
  email: "Enter a valid email address.",
  photos: "Check the selected photos. You can add up to 5 photos per car.",
  period: "Check the dates, hours and length of the period.",
  currentPassword: "Check your current password.",
  password: "Enter a password with at least 8 characters.",
  newPassword: "Enter a new password with at least 8 characters.",
  priceConfirmationToken: "Get a new quote.",
  profile: "Enter your first name, last name and phone number.",
  reason: "Enter a reason.",
};

export function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

export function readSession() {
  return JSON.parse(sessionStorage.getItem(sessionKey));
}

export function saveSession(session) {
  if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
  else sessionStorage.removeItem(sessionKey);
}

export class ApiError extends Error {
  constructor(error, retryAfter) {
    super(errorMessages[error?.code] || "The server returned an unexpected response.");
    this.code = error?.code;
    this.details = error?.details;
    this.retryAfter = retryAfter;
  }
}

export async function api(path, { method = "GET", body, authenticated = true } = {}) {
  const headers = { Accept: "application/json" };
  const token = authenticated && readSession()?.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method, headers, body: multipart ? body : JSON.stringify(body), cache: "no-store",
    });
  } catch {
    throw new Error("Could not connect to the server. Try again.");
  }
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new ApiError(data?.error, response.headers.get("Retry-After"));
  }
  return data;
}

export function endpoint(id) {
  return encodeURIComponent(id);
}

export function parameters(values) {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return query.size ? `?${query}` : "";
}

export function field(label, name, { type = "text", value = "", attributes = "" } = {}) {
  return `<label class="field">${label}
    <input name="${name}" type="${type}" value="${escape(value)}" ${attributes}>
  </label>`;
}

function hourField(label, name, value = "", required) {
  const options = Array.from({ length: 24 }, (_, hour) => {
    const text = String(hour).padStart(2, "0");
    return `<option value="${text}"${value.slice(11) === text ? " selected" : ""}>${text}:00</option>`;
  }).join("");
  return `<fieldset class="field">
    <legend>${label}</legend>
    <div class="hour-fields">
      <input type="date" name="${name}Date" aria-label="${label}, date" value="${escape(value.slice(0, 10))}" ${required ? "required" : ""}>
      <select name="${name}Hour" aria-label="${label}, hour">${options}</select>
    </div>
  </fieldset>`;
}

export function periodFields(period = {}, required = true) {
  return hourField("Start", "startsAt", period.startsAt, required)
    + hourField("End", "endsAt", period.endsAt, required);
}

export function formValues(form) {
  return Object.fromEntries(new FormData(form));
}

export function onSubmit(context, form, task) {
  form.onsubmit = (event) => {
    event.preventDefault();
    const values = formValues(form);
    context.run(() => task(values));
  };
}

export function readPeriod(values) {
  const { startsAtDate, endsAtDate, startsAtHour, endsAtHour } = values;
  if (Boolean(startsAtDate) !== Boolean(endsAtDate)) {
    throw new Error("Enter both a start and an end date.");
  }
  return startsAtDate ? {
    startsAt: `${startsAtDate}T${startsAtHour}`,
    endsAt: `${endsAtDate}T${endsAtHour}`,
  } : {};
}

export const kyivHint = '<p class="muted">Select whole hours in Kyiv time.</p>';

export function localHour(value) {
  const [day, hour] = value.split("T");
  return `${day.split("-").reverse().join(".")} ${hour}:00`;
}

export function eventTime(value) {
  const [day, time] = kyivClock.format(new Date(value)).split(" ");
  return `${day.split("-").reverse().join(".")} ${time}`;
}

export function nowInKyiv() {
  return kyivClock.format(new Date()).replace(" ", "T").slice(0, 13);
}

export function periodText(period) {
  return `${localHour(period.startsAt)} — ${localHour(period.endsAt)}`;
}

export function money(value) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `€${grouped}${fraction === "00" ? "" : `.${fraction}`}`;
}

export function carName(car) {
  const { Brand: brand, Model: model } = car.characteristics;
  return [brand, model].filter(Boolean).join(" ") || "Car";
}

export function details(entries) {
  return `<dl>${entries.map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`).join("")}</dl>`;
}

export function actionLink(label, path, style = "secondary") {
  return `<a class="button ${style}" href="#${escape(path)}">${label}</a>`;
}

export function notice(element, message = "", kind = "") {
  element.textContent = message;
  element.className = `notice ${kind}`;
}

export function errorText(error) {
  const fields = error.details?.fields?.map(({ field }) => fieldErrors[field]).filter(Boolean) ?? [];
  const retry = error.retryAfter ? ` Try again in ${error.retryAfter} seconds.` : "";
  return [error.message, ...new Set(fields)].join(" ") + retry;
}

export function confirmAction(title, message, label, withReason = false) {
  dialogForm.className = "stack";
  dialogForm.innerHTML = `<h2 id="dialog-title">${title}</h2><p>${escape(message)}</p>
    ${withReason ? '<label class="field">Reason<textarea name="reason" required rows="3"></textarea></label>' : ""}
    <div class="actions">
      <button type="button" class="secondary" autofocus>Back</button>
      <button class="danger" value="confirm">${label}</button>
    </div>`;
  dialogForm.querySelector('button[type="button"]').onclick = () => dialog.close();
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      const result = dialog.returnValue === "confirm" ? formValues(dialogForm) : null;
      dialogForm.replaceChildren();
      resolve(result);
    }, { once: true });
  });
}
