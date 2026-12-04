import { escape, readSession } from "./common.js";

const placeholder = '<div class="photo-frame photo-placeholder">Фото відсутнє</div>';

export function photoImage(url, alt, hidden = false) {
  if (!url) return placeholder;
  const source = hidden ? "data-private-photo" : "src";
  return `<img class="photo-frame" ${source}="${escape(url)}" alt="${escape(alt)}">`;
}

export function loadPhotos(container, signal) {
  if (signal.aborted) return;
  container.querySelectorAll("img.photo-frame").forEach(async (image) => {
    const showPlaceholder = () => {
      if (image.isConnected) image.outerHTML = placeholder;
    };
    image.addEventListener("error", showPlaceholder, { once: true });
    const url = image.dataset.privatePhoto;
    if (!url) {
      if (image.complete && !image.naturalWidth) showPlaceholder();
      return;
    }
    try {
      const token = readSession()?.accessToken;
      const response = await fetch(url, { signal, headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (signal.aborted || !image.isConnected) return;
      const objectUrl = URL.createObjectURL(blob);
      image.addEventListener("load", () => URL.revokeObjectURL(objectUrl), { once: true });
      image.addEventListener("error", () => URL.revokeObjectURL(objectUrl), { once: true });
      signal.addEventListener("abort", () => URL.revokeObjectURL(objectUrl), { once: true });
      image.src = objectUrl;
    } catch {
      if (!signal.aborted) showPlaceholder();
    }
  });
}

export function photoEditor(context, photos, hidden) {
  const input = context.screen.querySelector("#photo-files");
  const list = context.screen.querySelector("#photo-previews");
  const hint = context.screen.querySelector("#photo-status");
  let entries = photos.map(({ id, url }) => ({ id, url }));
  let primary = entries[0];
  const previous = photos.map(({ id }) => id);
  context.signal.addEventListener("abort", () => {
    entries.filter(({ file }) => file).forEach(({ url }) => URL.revokeObjectURL(url));
  }, { once: true });

  function render() {
    list.innerHTML = entries.map((entry, index) => {
      const label = `Фото ${index + 1}`;
      return `<li class="photo-preview">
        ${photoImage(entry.url, entry.file?.name || label, hidden && !entry.file)}
        <label class="photo-choice">
          <input type="radio" name="primaryPhoto" aria-label="Головне фото: ${label}" ${entry === primary ? "checked" : ""}>
          Головне фото
        </label>
        <button type="button" class="secondary" aria-label="Видалити ${label.toLowerCase()}">Видалити</button>
      </li>`;
    }).join("");
    loadPhotos(list, context.signal);
    [...list.children].forEach((row, index) => {
      const entry = entries[index];
      row.querySelector("input").onchange = () => { primary = entry; };
      row.querySelector("button").onclick = () => {
        entries.splice(index, 1);
        if (entry.file) URL.revokeObjectURL(entry.url);
        if (primary === entry) primary = entries[0];
        hint.textContent = "";
        render();
        (list.children[index]?.querySelector("button") || input).focus();
      };
    });
  }

  input.onchange = () => {
    const files = [...input.files];
    input.value = "";
    hint.textContent = "";
    if (files.length + entries.length > 5) {
      hint.textContent = "До одного авто можна додати до 5 фото.";
      return;
    }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      hint.textContent = "Кожне фото має бути розміром до 5 МБ.";
      return;
    }
    entries.push(...files.map((file) => ({ file, url: URL.createObjectURL(file) })));
    primary ||= entries[0];
    render();
  };
  render();

  return (car) => {
    const ordered = primary ? [primary, ...entries.filter((entry) => entry !== primary)] : [];
    if (ordered.length === previous.length && ordered.every(({ id }, index) => id === previous[index])) {
      return car;
    }
    const body = new FormData();
    let fileIndex = 0;
    const selected = ordered.map(({ id, file }) => {
      if (!file) return id;
      body.append("files", file);
      return fileIndex++;
    });
    body.append("data", JSON.stringify({ car, previous, photos: selected }));
    return body;
  };
}
