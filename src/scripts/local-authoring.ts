import { clearSketchState, renameSketchState } from "./sketch-state";

const pendingKey = "sketchbook:created";

function createdSlug() {
  try {
    return sessionStorage.getItem(pendingKey);
  } catch {
    return null;
  }
}

async function post(
  endpoint: "sketches" | "duplicate" | "open" | "delete" | "rename",
  body: object,
) {
  const response = await fetch(`/__sketchbook/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => {
    throw new Error("Local authoring unavailable.");
  });
  if (!response.ok) throw new Error(result.error);
  return result;
}

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Local authoring unavailable.";
}

function element<T extends HTMLElement>(selector: string) {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}

function initPreview(status: HTMLElement) {
  function showRetry(slug: string, warning = "") {
    const retry = document.createElement("a");
    retry.href = `/sketches/${slug}`;
    retry.textContent = "Retry preview";
    status.replaceChildren(
      `Created src/sketches/${slug}.sketch.ts. Could not load preview. `,
      retry,
      warning,
    );
  }

  async function preview(slug: string) {
    try {
      sessionStorage.setItem(pendingKey, slug);
    } catch {
      // The preview still works when storage is disabled.
    }
    status.textContent = `Created src/sketches/${slug}.sketch.ts`;
    const url = `/sketches/${slug}`;
    try {
      const response = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        let destination = url;
        if (createdSlug() !== slug) {
          // Storage is disabled. Launch here because the preview cannot
          // receive a one-time instruction to open the editor.
          try {
            await post("open", { slug });
          } catch {
            destination = `${url}#editor-unavailable`;
          }
        }
        // Keep the action pending until navigation wins over Vite's reload.
        await new Promise<void>((resolve) => {
          window.addEventListener("pagehide", () => resolve(), { once: true });
          location.assign(destination);
        });
        return;
      }
    } catch {
      // The file was already created. Retrying must never repeat the POST.
    }
    if (createdSlug()) sessionStorage.removeItem(pendingKey);
    showRetry(slug);
    let warning = "";
    try {
      await post("open", { slug });
    } catch (error) {
      warning = ` ${message(error)}`;
      status.append(warning);
    }
    // Preserve the recovery link across a Vite reload.
    history.replaceState(
      { ...history.state, failedPreview: { slug, warning } },
      "",
    );
  }

  function clearFailure() {
    if (history.state?.failedPreview) {
      const state = { ...history.state };
      delete state.failedPreview;
      history.replaceState(state, "");
    }
  }
  const failure = history.state?.failedPreview;
  if (failure) {
    showRetry(failure.slug, failure.warning);
    clearFailure();
  }
  return { preview, clearFailure };
}

export function initCreation() {
  const quick = element<HTMLButtonElement>("#quick-create");
  const options = element<HTMLButtonElement>("#custom-create");
  const dialog = element<HTMLDialogElement>("#new-sketch dialog");
  const form = element<HTMLFormElement>("#new-sketch form");
  const status = element<HTMLElement>("#create-status");
  const alert = element("#new-sketch [role=alert]");
  const controls =
    document.querySelectorAll<HTMLButtonElement>("#new-sketch button");
  let pending: Promise<void> | undefined;

  const { preview, clearFailure } = initPreview(status);
  async function create(body: object) {
    clearFailure();
    const feedback = dialog.open ? alert : status;
    controls.forEach((button) => {
      button.disabled = true;
    });
    feedback.textContent = "Creating…";
    quick.textContent = "Creating…";
    form.setAttribute("aria-busy", "true");
    try {
      const { slug } = await post("sketches", body);
      dialog.close();
      await preview(slug);
    } catch (error) {
      feedback.textContent = message(error);
    } finally {
      controls.forEach((button) => {
        button.disabled = false;
      });
      form.removeAttribute("aria-busy");
      quick.textContent = "New sketch";
      pending = undefined;
    }
  }

  quick.onclick = () => {
    pending ??= create({});
  };
  options.onclick = () => {
    form.reset();
    alert.textContent = "";
    dialog.showModal();
  };
  element<HTMLButtonElement>(
    '#new-sketch footer button[type="button"]',
  ).onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (pending) event.preventDefault();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    pending ??= create(Object.fromEntries(new FormData(form)));
  };

  // Vite can reload the Home while the creation response is in flight.
  import.meta.hot?.on("vite:beforeFullReload", () => pending);
  const slug = createdSlug();
  if (slug) void preview(slug);
}

export function initEditor() {
  const slug = document.getElementById("sketch-entry")?.dataset.slug;
  if (!slug) return;
  const button = element<HTMLButtonElement>("#open-sketch");
  const status = element<HTMLElement>("#action-status");
  const path = `src/sketches/${slug}.sketch.ts`;
  async function open() {
    button.disabled = true;
    status.textContent = path;
    try {
      await post("open", { slug });
    } catch (error) {
      status.textContent = `${message(error)} ${path}`;
    } finally {
      button.disabled = false;
    }
  }
  const trigger = element<HTMLButtonElement>("#more-actions");
  const actions = element<HTMLElement>("#authoring");
  // Top-layer popovers use document coordinates with position: absolute.
  function positionActions() {
    const { bottom, right } = trigger.getBoundingClientRect();
    actions.style.top = `${bottom + window.scrollY}px`;
    actions.style.right = `${document.body.clientWidth - right}px`;
  }
  actions.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") {
      positionActions();
      window.addEventListener("resize", positionActions);
    } else {
      window.removeEventListener("resize", positionActions);
    }
  });
  actions.addEventListener(
    "click",
    (event) => {
      if (event.target instanceof HTMLButtonElement) actions.hidePopover();
    },
    { capture: true },
  );
  button.onclick = open;
  const remove = document.querySelector<HTMLButtonElement>("#delete-sketch");
  if (remove?.dataset.version) {
    initDuplication(slug, status);
    initDeletion(remove, slug, remove.dataset.version);
    initRename(slug, remove.dataset.version, status);
  }
  if (location.hash === "#editor-unavailable") {
    status.textContent = `Could not open VS Code. ${path}`;
    history.replaceState(history.state, "", location.pathname);
  }
  if (createdSlug() === slug) {
    sessionStorage.removeItem(pendingKey);
    void open();
  }
}

function initDuplication(slug: string, status: HTMLElement) {
  const button = element<HTMLButtonElement>("#duplicate-sketch");
  const { preview, clearFailure } = initPreview(status);
  let pending: Promise<void> | undefined;

  async function duplicate() {
    clearFailure();
    button.disabled = true;
    status.textContent = "Duplicating…";
    try {
      const result = await post("duplicate", { slug });
      clearSketchState(result.slug);
      await preview(result.slug);
    } catch (error) {
      status.textContent = message(error);
    } finally {
      pending = undefined;
      button.disabled = false;
    }
  }

  button.onclick = () => {
    pending ??= duplicate();
  };
  import.meta.hot?.on("vite:beforeFullReload", () => pending);
}

function initRename(slug: string, version: string, status: HTMLElement) {
  const edit = element<HTMLButtonElement>("#rename-sketch");
  const form = element<HTMLFormElement>("#rename-form");
  const input = element<HTMLInputElement>("#rename-form input");
  const cancel = element<HTMLButtonElement>(
    '#rename-form button[type="button"]',
  );
  const media = element<HTMLElement>("#media-actions");
  const more = element<HTMLButtonElement>("#more-actions");
  let pending: Promise<void> | undefined;

  function editing(active: boolean) {
    form.hidden = !active;
    media.inert = active;
    more.disabled = active;
    status.textContent = "";
    if (active) {
      form.reset();
      input.select();
    } else edit.focus();
  }

  edit.onclick = () => editing(true);
  cancel.onclick = () => editing(false);
  form.onkeydown = (event) => {
    event.stopPropagation();
    if (event.key === "Escape" && !event.isComposing) editing(false);
  };
  form.onkeyup = (event) => event.stopPropagation();

  async function save(name: string) {
    form.inert = true;
    status.textContent = "Renaming…";
    try {
      const result = await post("rename", { slug, version, name });
      if (result.slug === slug) {
        editing(false);
        return;
      }
      renameSketchState(slug, result.slug);
      // Hold Vite's add/unlink reloads until we have left the obsolete URL.
      await new Promise<void>((resolve) => {
        window.addEventListener("pagehide", () => resolve(), { once: true });
        location.replace(`/sketches/${result.slug}`);
      });
    } catch (error) {
      status.textContent = message(error);
    } finally {
      pending = undefined;
      form.inert = false;
      if (!form.hidden) input.focus();
    }
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    if (input.value === input.defaultValue) return editing(false);
    pending ??= save(input.value.trim());
  };
  import.meta.hot?.on("vite:beforeFullReload", () => pending);
}

function initDeletion(
  button: HTMLButtonElement,
  slug: string,
  version: string,
) {
  const dialog = element<HTMLDialogElement>("#delete-dialog");
  const cancel = element<HTMLButtonElement>("#delete-dialog button[autofocus]");
  const confirm = element<HTMLButtonElement>("#confirm-delete");
  const error = element('#delete-dialog [role="alert"]');
  let pending: Promise<void> | undefined;

  button.onclick = () => {
    error.textContent = "";
    dialog.showModal();
  };
  cancel.onclick = () => dialog.close();
  dialog.oncancel = (event) => {
    if (pending) event.preventDefault();
  };
  async function remove() {
    cancel.disabled = confirm.disabled = true;
    confirm.textContent = "Deleting…";
    error.textContent = "";
    try {
      const result = await post("delete", { slug, version });
      if (result.deleted !== slug)
        throw new Error("Could not confirm deletion.");
      clearSketchState(slug);
      // A concurrent Vite reload must also target Home, never the removed route.
      history.replaceState(null, "", "/");
      location.reload();
    } catch (reason) {
      pending = undefined;
      cancel.disabled = confirm.disabled = false;
      confirm.textContent = "Delete sketch";
      error.textContent = message(reason);
      cancel.focus();
    }
  }
  confirm.onclick = () => {
    pending ??= remove();
  };
  // Keep the response and storage cleanup ahead of Vite's unlink reload.
  import.meta.hot?.on("vite:beforeFullReload", () => pending);
}
