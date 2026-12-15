import { el, mount } from "./dom.mjs";
import { verifyPin, isValidPinFormat } from "../sim/pin.mjs";

export function renderPinScreen(root, { configuredPin }, onSuccess) {
  const input = el("input", {
    type: "password",
    inputMode: "numeric",
    autocomplete: "off",
    id: "pin-input",
    maxLength: 6,
    placeholder: "PIN",
    "aria-label": "Enter PIN",
  });
  const error = el("p", { class: "pin-error", "aria-live": "polite" }, "");

  function submit() {
    const entered = input.value;
    if (!isValidPinFormat(entered)) {
      error.textContent = "4–6 digits.";
      return;
    }
    if (verifyPin(configuredPin, entered)) {
      error.textContent = "";
      onSuccess();
      return;
    }
    error.textContent = "Wrong PIN.";
  }

  const btn = el(
    "button",
    { type: "button", id: "pin-submit", class: "primary", onClick: submit },
    "Open"
  );

  const form = el(
    "form",
    {
      class: "pin-form",
      onSubmit: (e) => {
        e.preventDefault();
        submit();
      },
    },
    [input, btn, error]
  );

  const screen = el("section", { class: "screen screen-pin", id: "screen-pin" }, [
    el("h1", {}, "Home Cooking"),
    el("p", { class: "muted" }, "Enter the family PIN."),
    form,
  ]);

  mount(root, screen);
  input.focus();
}
