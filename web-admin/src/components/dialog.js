import { $, esc } from "../core/utils.js";
let submitHandler = null;
export function openDialog(title, fields, onSubmit) {
  $("dialog-title").textContent = title; submitHandler = onSubmit;
  $("dialog-fields").innerHTML = fields.map((f) => {
    const required = f.required === false ? "" : "required";
    if (f.type === "select") return `<label class="dialog-field">${esc(f.label)}<select name="${f.name}" ${required}>${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === f.value ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select></label>`;
    if (f.type === "textarea") return `<label class="dialog-field">${esc(f.label)}<textarea name="${f.name}" rows="3" ${required}>${esc(f.value || "")}</textarea></label>`;
    return `<label class="dialog-field">${esc(f.label)}<input name="${f.name}" type="${f.type || "text"}" value="${esc(f.value || "")}" ${required} ${f.min ? `min="${f.min}"` : ""}></label>`;
  }).join("");
  $("edit-dialog").showModal();
}
export function bindDialog(showToast, refresh) {
  $("dialog-close").onclick = () => $("edit-dialog").close(); $("dialog-cancel").onclick = () => $("edit-dialog").close();
  $("edit-form").onsubmit = async (event) => {
    event.preventDefault(); const button = event.currentTarget.querySelector('[type="submit"]'); button.disabled = true;
    try { await submitHandler(Object.fromEntries(new FormData(event.currentTarget))); $("edit-dialog").close(); await refresh(); showToast("Đã lưu thay đổi."); }
    catch (error) { showToast(error.message || "Không thể lưu thay đổi.", true); }
    finally { button.disabled = false; }
  };
}
