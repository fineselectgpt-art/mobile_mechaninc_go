const form = document.querySelector("#request-form");
const fieldset = form.querySelector("fieldset");
const button = form.querySelector("button");
const message = document.querySelector("#request-error");
let previous;

// Browsers offer crypto.randomUUID only over HTTPS and on localhost, so build
// the same kind of ID by hand elsewhere rather than leave the form broken.
function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // Version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // Standard variant
  const hex = Array.from(bytes, (b) => (b < 16 ? "0" : "") + b.toString(16)).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (fieldset.disabled) return;

  // Read the values first, straight from the controls: older Safari cannot loop
  // over FormData.
  const fields = {};
  Array.from(form.elements).forEach((control) => {
    if (control.name) fields[control.name] = control.value;
  });
  fieldset.disabled = true;
  button.textContent = "Sending…";
  message.textContent = "";

  // Starting inside then() sends any thrown error to catch() below.
  Promise.resolve()
    .then(() => {
      // An unchanged retry keeps its ID, so the server never saves it twice.
      const payload = JSON.stringify(fields);
      if (!previous || previous.payload !== payload) previous = { payload, id: newId() };

      return fetch("/api/v1/repair-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({}, fields, { submissionId: previous.id })),
        // Give up after 20 seconds where the browser supports it.
        signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
      });
    })
    .then((response) => response.json().then((result) => {
      if (!response.ok) {
        const errors = result.fields || {};
        message.textContent = Object.keys(errors).map((key) => errors[key]).join(" ") || result.error;
        return;
      }
      document.querySelector("#reference").textContent = result.id;
      document.querySelector("#receipt").hidden = false;
      form.hidden = true;
    }))
    .catch(() => {
      message.textContent = "We couldn’t send your request. Please try again, or use the phone or email below.";
    })
    // Runs after success or failure. Promise.prototype.finally would be ES2018.
    .then(() => {
      fieldset.disabled = false;
      button.textContent = "Send request";
    });
});
