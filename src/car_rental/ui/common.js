const sessionKey = "car-rental-session";
const dialog = document.querySelector("#confirmation");
const dialogForm = document.querySelector("#dialog-form");
const kyivClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Kyiv", dateStyle: "short", timeStyle: "short",
});
const errorMessages = {
  FORBIDDEN: "Ваш акаунт не має доступу до цієї дії.",
  SERVICE_UNAVAILABLE: "Сервіс тимчасово недоступний. Спробуйте пізніше.",
  EMAIL_ALREADY_EXISTS: "Акаунт із цією електронною поштою вже існує.",
  INVALID_CREDENTIALS: "Невірна електронна пошта або пароль.",
  LOGIN_BLOCKED: "Вхід тимчасово заблоковано після невдалих спроб.",
  CAR_UNAVAILABLE: "Авто недоступне у вибраний період. Змініть дати й розрахуйте вартість ще раз.",
  ALREADY_CANCELLED: "Бронювання вже скасовано.",
  CANCELLATION_DEADLINE_PASSED: "Строк скасування бронювання минув.",
  BOOKING_NOT_CANCELLABLE: "Бронювання вже почалося або завершилося.",
  CAR_HAS_RELATED_RECORDS: "Авто має пов’язані записи. Його можна приховати з каталогу.",
  INVALID_CAR_PHOTO: "Виберіть справне зображення JPEG, PNG або WebP.",
  CAR_PHOTO_TOO_LARGE: "Кожне фото має бути розміром до 5 МБ.",
  CAR_PHOTOS_CHANGED: "Фото вже змінилися. Відкрийте форму редагування ще раз.",
  SERVICE_PERIOD_CONFLICT: "Службовий період конфліктує з бронюванням або іншим службовим періодом. Виберіть інші дати.",
  SERVICE_PERIOD_ALREADY_STARTED: "Службовий період уже почався. Зміни для нього недоступні.",
  VALIDATION_ERROR: "Перевірте введені дані.",
};
const fieldErrors = {
  photos: "Перевірте вибрані фото. До одного авто можна додати до 5 фото.",
  period: "Перевірте дати, години та допустиму тривалість періоду.",
  currentPassword: "Перевірте поточний пароль.",
  priceConfirmationToken: "Розрахуйте вартість ще раз.",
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
    super(error?.message || "Сервер повернув неочікувану відповідь.");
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
    throw new Error("Не вдалося з’єднатися із сервером. Спробуйте ще раз.");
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
      <input type="date" name="${name}Date" aria-label="${label}, дата" value="${escape(value.slice(0, 10))}" ${required ? "required" : ""}>
      <select name="${name}Hour" aria-label="${label}, година">${options}</select>
    </div>
  </fieldset>`;
}

export function periodFields(period = {}, required = true) {
  return hourField("Початок", "startsAt", period.startsAt, required)
    + hourField("Завершення", "endsAt", period.endsAt, required);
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
    throw new Error("Вкажіть і початок, і завершення періоду.");
  }
  return startsAtDate ? {
    startsAt: `${startsAtDate}T${startsAtHour}`,
    endsAt: `${endsAtDate}T${endsAtHour}`,
  } : {};
}

export const kyivHint = '<p class="muted">Час за Києвом. Вибирайте цілі години.</p>';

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
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return `${grouped}${fraction === "00" ? "" : `,${fraction}`}\u00a0грн`;
}

export function carName(car) {
  const { "Марка": brand, "Модель": model } = car.characteristics;
  return [brand, model].filter(Boolean).join(" ") || "Автомобіль";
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
  const fields = error.details?.fields?.map(({ field, message }) => fieldErrors[field] || message) ?? [];
  const retry = error.retryAfter ? ` Повторіть через ${error.retryAfter} с.` : "";
  return [errorMessages[error.code] || error.message, ...new Set(fields)].join(" ") + retry;
}

export function confirmAction(title, message, label, withReason = false) {
  dialogForm.className = "stack";
  dialogForm.innerHTML = `<h2 id="dialog-title">${title}</h2><p>${escape(message)}</p>
    ${withReason ? '<label class="field">Причина<textarea name="reason" required rows="3"></textarea></label>' : ""}
    <div class="actions">
      <button type="button" class="secondary" autofocus>Назад</button>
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
