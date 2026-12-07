export const $ = (id, root = document) => root.getElementById(id);
export const esc = (value = "") => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const initials = (name = "?") => String(name).trim().split(/\s+/).slice(-2).map((x) => x[0] || "").join("").toUpperCase() || "?";
export const dateLabel = (raw = "") => /^\d{4}-\d\d-\d\d$/.test(raw) ? new Intl.DateTimeFormat("vi-VN").format(new Date(`${raw}T00:00:00`)) : (raw || "—");
export const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
export const timestampLabel = (stamp) => stamp?.toDate ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(stamp.toDate()) : "—";
export const statusText = { PENDING:"Chờ xác nhận", CONFIRMED:"Đã xác nhận", ARRIVED:"Đã đến", IN_PROGRESS:"Đang khám", COMPLETED:"Hoàn thành", REJECTED:"Từ chối", CANCELLED:"Đã hủy", ACTIVE:"Đang hoạt động", DISABLED:"Đã khóa", APPROVED:"Đã duyệt", GENERAL:"Thông báo chung" };
export function badge(value = "") { return `<span class="badge badge-${esc(value)}">${esc(statusText[value] || value || "—")}</span>`; }
export function person(name, detail = "") { return `<span class="person-cell"><i class="person-avatar">${esc(initials(name))}</i><span>${esc(name || "Chưa cập nhật")}${detail ? `<small>${esc(detail)}</small>` : ""}</span></span>`; }
export function empty(message) { return `<div class="empty-state">${esc(message)}</div>`; }
export function table(headers, rows) { return `<div class="table-scroll"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`; }
