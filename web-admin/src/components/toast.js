import { $ } from "../core/utils.js";
let timer;
export function toast(message, error = false) { const node = $("toast"); node.textContent = message; node.classList.toggle("error", error); node.classList.remove("hidden"); clearTimeout(timer); timer = setTimeout(() => node.classList.add("hidden"), 3600); }
