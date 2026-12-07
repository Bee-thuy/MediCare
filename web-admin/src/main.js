import { observeSession, signIn, signOutAdmin } from "./services/auth-service.js";
import { loadAdminData } from "./services/admin-data.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./core/firebase.js";
import { bindDialog } from "./components/dialog.js";
import { toast } from "./components/toast.js";
import { $ } from "./core/utils.js";
import * as dashboard from "./views/dashboard.js";
import * as appointments from "./views/appointments.js";
import * as doctors from "./views/doctors.js";
import * as patients from "./views/patients.js";
import * as schedules from "./views/schedules.js";
import * as leaveRequests from "./views/leave-requests.js";
import * as specialties from "./views/specialties.js";
import * as workShifts from "./views/work-shifts.js";
import * as notifications from "./views/notifications.js";
import * as reports from "./views/reports.js";
import * as reviews from "./views/reviews.js";
import * as staffChat from "./views/staff-chat.js";

const routes = { overview: dashboard, appointments, doctors, patients, schedules, "leave-requests": leaveRequests, specialties, "work-shifts": workShifts, notifications, reports, reviews, "staff-chat": staffChat };
const labels = { overview:["Tổng quan","Theo dõi hoạt động phòng khám trong nháy mắt."],appointments:["Lịch hẹn","Tiếp nhận và xử lý yêu cầu khám bệnh."],doctors:["Bác sĩ","Hồ sơ và trạng thái tài khoản bác sĩ."],patients:["Bệnh nhân","Tài khoản và lịch sử khám của bệnh nhân."],schedules:["Lịch làm việc","Phân ca, khóa lịch và quản lý từng khung giờ."],"leave-requests":["Xin nghỉ / đổi ca","Duyệt yêu cầu nghỉ phép và đổi ca."],specialties:["Chuyên khoa","Danh mục chuyên khoa trong phòng khám."],"work-shifts":["Ca làm","Cấu hình ca làm việc của bác sĩ."],notifications:["Thông báo","Gửi thông báo và xem lịch sử gửi."],reports:["Báo cáo","Thống kê lịch khám và tải CSV."],reviews:["Đánh giá","Theo dõi đánh giá dịch vụ bác sĩ."],"staff-chat":["Chat bác sĩ","Trao đổi trực tiếp với bác sĩ trong hệ thống."]};
let data = null, viewCleanup = null, currentView = "overview", busy = false, stopAppointmentWatch = null, hasInitialAppointmentSnapshot = false;
async function refresh(showMessage = false) { if (busy) return; busy = true; try { data = await loadAdminData(); renderCurrent(); if (showMessage) toast("Đã tải dữ liệu mới."); } catch (error) { toast(error.message || "Không tải được dữ liệu Firebase.", true); } finally { busy = false; } }
function watchAppointments() {
  if (stopAppointmentWatch) return;
  stopAppointmentWatch = onSnapshot(collection(db, "appointments"), (snapshot) => {
    const hasNewAppointment = hasInitialAppointmentSnapshot && snapshot.docChanges().some((change) => change.type === "added");
    hasInitialAppointmentSnapshot = true;
    if (!data) return;
    data.appointments = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
    if (hasNewAppointment) toast("Có lịch hẹn mới. Danh sách đã được cập nhật.");
    const pending = data.appointments.filter((item) => item.status === "PENDING").length;
    $("pending-nav").textContent = pending;
    $("pending-nav").classList.toggle("hidden", pending === 0);
    if (currentView !== "appointments" && currentView !== "overview") return;
    const state = currentView === "appointments" ? {
      search: $("appointment-search")?.value || "",
      date: $("appointment-date-filter")?.value || "",
      doctor: $("appointment-doctor")?.value || "ALL",
      status: $("appointment-filter")?.value || "ALL",
      scrollY: window.scrollY,
    } : null;
    renderCurrent();
    if (state) {
      $("appointment-search").value = state.search;
      $("appointment-date-filter").value = state.date;
      $("appointment-doctor").value = state.doctor;
      $("appointment-filter").value = state.status;
      $("appointment-search").dispatchEvent(new Event("input", { bubbles: true }));
      window.requestAnimationFrame(() => window.scrollTo(0, state.scrollY));
    }
  }, (error) => toast(error.message || "Không thể đồng bộ lịch hẹn mới.", true));
}
function renderCurrent() { if (!data) return; viewCleanup?.(); const view = routes[currentView]; if (!view) return; const [title, description] = labels[currentView]; $("page-title").textContent=title;$("page-crumb").textContent=title;$("page-description").textContent=description;$("today-label").textContent=new Intl.DateTimeFormat("vi-VN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date()).toUpperCase();document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.view===currentView));$("pending-nav").textContent=data.appointments.filter(x=>x.status==="PENDING").length;$("pending-nav").classList.toggle("hidden",!data.appointments.some(x=>x.status==="PENDING"));$("leave-nav").textContent=data.leaveRequests.filter(x=>x.status==="PENDING").length;$("leave-nav").classList.toggle("hidden",!data.leaveRequests.some(x=>x.status==="PENDING"));$("page-actions").innerHTML="";const viewRoot=$("view-root");viewRoot._cleanup=null;view.mount(viewRoot,data,{refresh,toast,navigate});viewCleanup=viewRoot._cleanup||null; }
function navigate(view) { if (!routes[view]) return; currentView=view; window.location.hash=view; renderCurrent(); }
function setSignedIn(session) { $("login-screen").classList.toggle("hidden",Boolean(session));$("app-shell").classList.toggle("hidden",!session);if(session){$("admin-email").textContent=session.user.email||"Admin";currentView=routes[location.hash.slice(1)]?location.hash.slice(1):"overview";watchAppointments();refresh();}else{stopAppointmentWatch?.();stopAppointmentWatch=null;hasInitialAppointmentSnapshot=false;} }

$("login-form").addEventListener("submit",async e=>{e.preventDefault();$("login-error").textContent="";try{await signIn($("email").value,$("password").value);}catch(error){$("login-error").textContent=error.code==="auth/invalid-credential"?"Email hoặc mật khẩu chưa đúng.":"Không đăng nhập được. Kiểm tra tài khoản Firebase.";}});
$("logout-button").onclick=()=>signOutAdmin();$("refresh-button").onclick=()=>refresh(true);$("navigation").addEventListener("click",e=>{const button=e.target.closest("[data-view]");if(button)navigate(button.dataset.view);});
bindDialog(toast,refresh);
observeSession((session,error)=>{if(error)$("login-error").textContent=error.message;setSignedIn(session);});
