import { deleteApp, initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { createUserWithEmailAndPassword, getAuth, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp, updateDoc, where, writeBatch, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig, db, firebaseApp } from "../core/firebase.js";
import { currentAdmin } from "./auth-service.js";

const rows = async (name, queryRef = collection(db, name)) => (await getDocs(queryRef)).docs.map((snap) => ({ id: snap.id, ...snap.data() }));
const ref = (name, id) => doc(db, name, id);
const freshNotice = (batch, userId, title, body, type, appointmentId = "", audience = "") => { const notice = doc(collection(db, "notifications")); batch.set(notice, { id: notice.id, userId, title, body, type, appointmentId, ...(audience?{audience}:{}), isRead: false, createdAt: serverTimestamp() }); };

export const loadAdminData = async () => {
  const [appointments, doctors, patients, schedules, leaveRequests, specialties, shifts, notifications, reviews] = await Promise.all([
    rows("appointments"), rows("doctors"), rows("users", query(collection(db, "users"), where("type", "==", "USER"))), rows("doctorSchedules"), rows("doctorLeaveRequests"), rows("specialties"), rows("workShifts"), rows("notifications", query(collection(db, "notifications"), orderBy("createdAt", "desc"), limit(500))), rows("doctorReviews", query(collection(db, "doctorReviews"), orderBy("createdAt", "desc"), limit(500)))
  ]);
  return { appointments, doctors, patients, schedules, leaveRequests, specialties, shifts, notifications, reviews };
};

export async function decideAppointment(item, status) {
  if (!item || item.status !== "PENDING") throw new Error("Lịch này không còn chờ xử lý.");
  if (status === "CONFIRMED") {
    const competing = await rows("appointments", query(collection(db, "appointments"), where("doctorId", "==", item.doctorId)));
    if (competing.some((other) => other.id !== item.id && other.appointmentDate === item.appointmentDate && other.startTime === item.startTime && ["CONFIRMED", "ARRIVED", "IN_PROGRESS", "COMPLETED"].includes(other.status))) throw new Error("Khung giờ này đã có lịch được xác nhận.");
  }
  const appointmentRef = ref("appointments", item.id), notificationRef = doc(collection(db, "notifications"));
  if (status === "CONFIRMED") {
    await runTransaction(db, async (tx) => {
      const latest = await tx.get(appointmentRef);
      if (!latest.exists() || latest.data().status !== "PENDING") throw new Error("Lịch này không còn chờ xử lý.");
      tx.update(appointmentRef, { status, updatedAt: serverTimestamp() });
      if (item.patientId) tx.set(notificationRef, { id: notificationRef.id, userId: item.patientId, title: "Lịch khám đã được xác nhận", body: `Lịch khám ${item.appointmentDate} · ${item.startTime} đã được Admin xác nhận.`, type: "APPOINTMENT_CONFIRMED", appointmentId: item.id, isRead: false, createdAt: serverTimestamp() });
    });
    return;
  }
  const batch = writeBatch(db); batch.update(appointmentRef, { status: "REJECTED", updatedAt: serverTimestamp() });
  if (item.scheduleId && item.startTime) {
    const slotRef = ref("bookingSlots", `${item.scheduleId}_${item.startTime.replace(":", "")}`), slot = await getDoc(ref("bookingSlots", `${item.scheduleId}_${item.startTime.replace(":", "")}`));
    if (slot.exists() && slot.data().appointmentId === item.id) batch.update(slotRef, { state: "FREE", updatedAt: serverTimestamp() });
  }
  if (item.patientId) batch.set(notificationRef, { id: notificationRef.id, userId: item.patientId, title: "Yêu cầu lịch khám đã bị từ chối", body: `Yêu cầu khám ngày ${item.appointmentDate} · ${item.startTime} chưa được chấp nhận.`, type: "APPOINTMENT_REJECTED", appointmentId: item.id, isRead: false, createdAt: serverTimestamp() });
  await batch.commit();
}
export async function rescheduleAppointment(item, newStartTime, duration, note = "") {
  if (!item || item.status !== "PENDING") throw new Error("Chỉ có thể đề xuất giờ mới cho lịch đang chờ.");
  if (!item.scheduleId || !item.patientId) throw new Error("Lịch hẹn thiếu thông tin bệnh nhân hoặc ca làm.");
  const scheduleRef = ref("doctorSchedules", item.scheduleId), currentRef = ref("appointments", item.id), newRef = doc(collection(db, "appointments"));
  const peers = await rows("appointments", query(collection(db, "appointments"), where("doctorId", "==", item.doctorId)));
  const peerRefs = peers.filter(x=>x.id!==item.id&&x.appointmentDate===item.appointmentDate&&x.startTime===newStartTime&&!["CANCELLED","REJECTED"].includes(x.status)).map(x=>ref("appointments",x.id));
  const oldSlotRef = ref("bookingSlots",`${item.scheduleId}_${String(item.startTime).replace(":","")}`), newSlotRef = ref("bookingSlots",`${item.scheduleId}_${String(newStartTime).replace(":","")}`), noticeRef = doc(collection(db,"notifications"));
  await runTransaction(db,async tx=>{
    const [current,schedule,newSlot,oldSlot,...peersNow]=await Promise.all([tx.get(currentRef),tx.get(scheduleRef),tx.get(newSlotRef),tx.get(oldSlotRef),...peerRefs.map(r=>tx.get(r))]);
    if(!current.exists()||current.data().status!=="PENDING")throw new Error("Lịch hẹn đã được xử lý. Tải lại và thử lại.");
    if(!schedule.exists()||schedule.data().isLocked)throw new Error("Ca làm đang bị khóa.");
    const shiftStart=String(schedule.data().startTime||"").split(":").map(Number), shiftEnd=String(schedule.data().endTime||"").split(":").map(Number), start=String(newStartTime).split(":").map(Number);
    const toMinutes=([h,m])=>h*60+m, endMinutes=toMinutes(start)+Number(duration||30);
    if(toMinutes(start)<toMinutes(shiftStart)||endMinutes>toMinutes(shiftEnd))throw new Error("Khung giờ mới nằm ngoài ca làm.");
    if((schedule.data().lockedSlots||[]).includes(newStartTime))throw new Error("Khung giờ mới đang bị khóa.");
    if(newSlot.exists()&&newSlot.data().state!=="FREE")throw new Error("Khung giờ mới đã có người đặt.");
    if(peersNow.some(x=>x.exists()))throw new Error("Khung giờ mới đã có lịch hẹn.");
    const endTime=`${String(Math.floor(endMinutes/60)).padStart(2,"0")}:${String(endMinutes%60).padStart(2,"0")}`, newId=newRef.id;
    tx.update(currentRef,{status:"CANCELLED",cancellationReason:`Đổi lịch bởi quản trị viên${note?`. ${note.trim()}`:""}`,rescheduledToId:newId,updatedAt:serverTimestamp()});
    tx.set(newRef,{...current.data(),id:newId,startTime:newStartTime,endTime,status:"PENDING",rescheduledFromId:item.id,rescheduleNote:note.trim(),createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
    if(oldSlot.exists()&&oldSlot.data().appointmentId===item.id)tx.update(oldSlotRef,{state:"FREE",updatedAt:serverTimestamp()});
    tx.set(newSlotRef,{id:newSlotRef.id,doctorId:item.doctorId,scheduleId:item.scheduleId,startTime:newStartTime,appointmentId:newId,state:"RESERVED",updatedAt:serverTimestamp()});
    tx.set(noticeRef,{id:noticeRef.id,userId:item.patientId,title:"Lịch khám được đề xuất lại",body:`Giờ mới: ${item.appointmentDate} · ${newStartTime}–${endTime}${note?`. ${note.trim()}`:""}`,type:"APPOINTMENT_RESCHEDULED",appointmentId:newId,isRead:false,createdAt:serverTimestamp()});
  });
}

export const setAccountStatus = async (userId, status) => updateDoc(ref("users", userId), { accountStatus: status, updatedAt: serverTimestamp() });
export async function setDoctorActive(doctor, active) {
  const batch = writeBatch(db); batch.update(ref("doctors", doctor.id), { isActive: active, updatedAt: serverTimestamp() }); batch.update(ref("users", doctor.id), { accountStatus: active ? "ACTIVE" : "DISABLED", updatedAt: serverTimestamp() }); await batch.commit();
}
export async function saveDoctor(data, doctor = null) {
  const specialty = (await rows("specialties")).find((item) => item.id === data.specialtyId); if (!specialty) throw new Error("Chọn chuyên khoa hợp lệ.");
  if (doctor) {
    const batch = writeBatch(db); batch.update(ref("doctors", doctor.id), { fullName: data.fullName.trim(), specialtyId: specialty.id, specialtyName: specialty.name, phone: data.phone.trim(), experienceYears: String(data.experienceYears), qualification: data.qualification.trim(), biography: data.biography.trim(), updatedAt: serverTimestamp() }); batch.update(ref("users", doctor.id), { fullName: data.fullName.trim(), phone: data.phone.trim(), updatedAt: serverTimestamp() }); await batch.commit(); return;
  }
  if (data.password.length < 8) throw new Error("Mật khẩu tạm cần ít nhất 8 ký tự.");
  const secondary = initializeApp(firebaseConfig, `doctor-create-${Date.now()}`), secondaryAuth = getAuth(secondary);
  let createdUser = null;
  try {
    const result = await createUserWithEmailAndPassword(secondaryAuth, data.email.trim(), data.password); createdUser = result.user; const uid = createdUser.uid;
    const batch = writeBatch(db); batch.set(ref("users", uid), { id: uid, fullName: data.fullName.trim(), email: data.email.trim(), phone: data.phone.trim(), type: "DOCTOR", accountStatus: data.isActive ? "ACTIVE" : "DISABLED", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    batch.set(ref("doctors", uid), { id: uid, fullName: data.fullName.trim(), email: data.email.trim(), phone: data.phone.trim(), specialtyId: specialty.id, specialtyName: specialty.name, experienceYears: String(data.experienceYears), qualification: data.qualification.trim(), biography: data.biography.trim(), isActive: Boolean(data.isActive), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); await batch.commit();
  } catch (error) { if (createdUser) await createdUser.delete().catch(()=>{}); throw error; }
  finally { await signOut(secondaryAuth); await deleteApp(secondary); }
}
export const patientAppointments = (patientId) => rows("appointments", query(collection(db, "appointments"), where("patientId", "==", patientId)));

export async function saveSpecialty(data, item = null) {
  const now = serverTimestamp(); if (item) return updateDoc(ref("specialties", item.id), { name: data.name.trim(), description: (data.description || "").trim(), iconKey: (data.iconKey || "medical").trim(), updatedAt: now });
  const newRef = doc(collection(db, "specialties")); return setDoc(newRef, { id: newRef.id, name: data.name.trim(), description: (data.description || "").trim(), iconKey: (data.iconKey || "medical").trim(), isActive: true, createdAt: now, updatedAt: now });
}
export const toggleSpecialty = (item, active) => updateDoc(ref("specialties", item.id), { isActive: active, updatedAt: serverTimestamp() });
export async function deleteSpecialty(item) {
  const [doctors, schedules] = await Promise.all([rows("doctors", query(collection(db, "doctors"), where("specialtyId", "==", item.id))), rows("doctorSchedules", query(collection(db, "doctorSchedules"), where("specialtyName", "==", item.name), limit(1)))]);
  if (doctors.length || schedules.length) throw new Error("Không thể xóa chuyên khoa đang được dùng."); return deleteDoc(ref("specialties", item.id));
}
export const saveShift = async (data, item = null) => {
  if (data.endTime <= data.startTime) throw new Error("Giờ kết thúc phải sau giờ bắt đầu."); const now = serverTimestamp();
  if (item) return updateDoc(ref("workShifts", item.id), { name: data.name.trim(), startTime: data.startTime, endTime: data.endTime, description: (data.description || "").trim(), updatedAt: now });
  const newRef = doc(collection(db, "workShifts")); return setDoc(newRef, { id: newRef.id, name: data.name.trim(), startTime: data.startTime, endTime: data.endTime, description: (data.description || "").trim(), isActive: true, createdAt: now, updatedAt: now });
};
export const toggleShift = (item, active) => updateDoc(ref("workShifts", item.id), { isActive: active, updatedAt: serverTimestamp() });
export async function deleteShift(item) { if ((await rows("doctorSchedules", query(collection(db, "doctorSchedules"), where("shiftId", "==", item.id), limit(1)))).length) throw new Error("Không thể xóa ca đang được phân lịch."); return deleteDoc(ref("workShifts", item.id)); }

export async function createSchedule(data) {
  const all = await rows("doctorSchedules", query(collection(db, "doctorSchedules"), where("doctorId", "==", data.doctor.id), where("workDate", "==", data.workDate)));
  if (all.some((item) => item.shiftId === data.shift.id)) throw new Error("Bác sĩ đã được phân ca này trong ngày đã chọn.");
  const newRef = doc(collection(db, "doctorSchedules"));
  return setDoc(newRef, { id: newRef.id, doctorId: data.doctor.id, doctorName: data.doctor.fullName, specialtyName: data.doctor.specialtyName || "", workDate: data.workDate, shiftId: data.shift.id, shiftName: data.shift.name, startTime: data.shift.startTime, endTime: data.shift.endTime, room: data.room, appointmentDurationMinutes: Number(data.duration), maximumAppointments: Number(data.capacity), isLocked: false, lockedSlots: [], note: data.note || "", createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}
export const updateSchedule = (item, data) => updateDoc(ref("doctorSchedules", item.id), { room: data.room.trim(), appointmentDurationMinutes: Number(data.duration), maximumAppointments: Number(data.capacity), note: (data.note || "").trim(), updatedAt: serverTimestamp() });
export const setScheduleLocked = (item, locked) => updateDoc(ref("doctorSchedules", item.id), { isLocked: locked, updatedAt: serverTimestamp() });
export async function setSlotLocked(schedule, time, locked) {
  const active = await rows("appointments", query(collection(db, "appointments"), where("scheduleId", "==", schedule.id)));
  if (locked && active.some((item) => item.startTime === time && !["CANCELLED", "REJECTED"].includes(item.status))) throw new Error("Đã có lịch hẹn trong khung giờ này.");
  await runTransaction(db, async (tx) => { const scheduleRef = ref("doctorSchedules", schedule.id), snap = await tx.get(scheduleRef); if (!snap.exists()) throw new Error("Không tìm thấy lịch làm việc."); const slots = snap.data().lockedSlots || []; tx.update(scheduleRef, { lockedSlots: locked ? [...new Set([...slots, time])] : slots.filter((slot) => slot !== time), updatedAt: serverTimestamp() }); });
}
export async function removeSchedule(schedule) {
  const active = await rows("appointments", query(collection(db, "appointments"), where("scheduleId", "==", schedule.id)));
  if (active.some((item) => !["CANCELLED", "REJECTED", "COMPLETED"].includes(item.status))) throw new Error("Lịch còn lịch hẹn đang hoạt động."); return deleteDoc(ref("doctorSchedules", schedule.id));
}

export async function decideLeave(request, approve, allData) {
  const isChange = String(request.reason || "").startsWith("Đổi ca:"), schedules = allData.schedules.filter((x) => x.doctorId === request.doctorId && x.workDate === request.date);
  const impacted = approve && !isChange ? allData.appointments.filter((x) => x.doctorId === request.doctorId && x.appointmentDate === request.date && ["PENDING", "CONFIRMED", "ARRIVED"].includes(x.status)) : [];
  const batch = writeBatch(db); batch.update(ref("doctorLeaveRequests", request.id), { status: approve ? "APPROVED" : "REJECTED", updatedAt: serverTimestamp() });
  if (approve && !isChange) schedules.forEach((s) => batch.update(ref("doctorSchedules", s.id), { isLocked: true, updatedAt: serverTimestamp() }));
  impacted.forEach((appointment) => { batch.update(ref("appointments", appointment.id), { requiresReschedule: true, updatedAt: serverTimestamp() }); if (appointment.patientId) freshNotice(batch, appointment.patientId, "Lịch khám cần đổi giờ", `Bác sĩ có lịch nghỉ ngày ${request.date}. MediCare sẽ liên hệ để sắp xếp lại lịch khám cho bạn.`, "APPOINTMENT_RESCHEDULE_NEEDED", appointment.id); });
  freshNotice(batch, request.doctorId, approve ? "Yêu cầu nghỉ đã được duyệt" : "Yêu cầu nghỉ đã bị từ chối", approve ? (isChange ? `Đề nghị đổi ca ngày ${request.date} đã được duyệt. Admin sẽ cập nhật ca mới.` : `Lịch làm việc ngày ${request.date} đã được khóa.`) : `Yêu cầu ngày ${request.date} chưa được chấp thuận.`, "LEAVE_REQUEST"); return batch.commit();
}
export async function broadcast(title, body, audience) {
  const users = await rows("users"), recipients = users.filter((u) => ["USER", "DOCTOR"].includes(u.type) && (audience === "ALL" || audience === u.type)).map((u) => u.id);
  for (let offset = 0; offset < recipients.length; offset += 400) { const batch = writeBatch(db); recipients.slice(offset, offset + 400).forEach((userId) => freshNotice(batch, userId, title.trim(), body.trim(), "GENERAL", "", audience)); await batch.commit(); }
  return recipients.length;
}
export const getStaffMessages = (doctorId) => rows(`staffChats/${doctorId}/messages`, query(collection(db, `staffChats/${doctorId}/messages`), orderBy("createdAt"), limit(200)));
export async function sendStaffMessage(doctorId, content) { const admin = currentAdmin(); if (!admin) throw new Error("Đăng nhập lại để gửi tin nhắn."); const newRef = doc(collection(db, `staffChats/${doctorId}/messages`)); await setDoc(newRef, { id: newRef.id, senderId: admin.uid, content: content.trim(), readBy: [], createdAt: serverTimestamp() }); }
export async function markStaffMessagesRead(doctorId, messages) { const admin=currentAdmin(); if(!admin)return; const unread=messages.filter(m=>m.senderId!==admin.uid&&!(m.readBy||[]).includes(admin.uid)); for(let i=0;i<unread.length;i+=400){const batch=writeBatch(db);unread.slice(i,i+400).forEach(m=>batch.update(ref(`staffChats/${doctorId}/messages`,m.id),{readBy:arrayUnion(admin.uid)}));await batch.commit();} }
