import { collection, onSnapshot, orderBy, query } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../core/firebase.js";
import { currentAdmin, } from "../services/auth-service.js";
import { markStaffMessagesRead, sendStaffMessage } from "../services/admin-data.js";
import { empty, timestampLabel } from "../core/utils.js";

export function mount(root,data,{toast}){
 root.innerHTML=`<section class="panel chat-panel"><div class="table-toolbar"><label class="muted">Bác sĩ</label><select id="chat-doctor"><option value="">Chọn bác sĩ</option>${data.doctors.map(d=>`<option value="${d.id}">${d.fullName}</option>`).join("")}</select></div><div id="chat-list" class="chat-messages">${empty("Chọn bác sĩ để mở hội thoại.")}</div><form id="chat-form" class="chat-compose"><input id="chat-content" maxlength="2000" placeholder="Nhập tin nhắn..." required><button class="button primary">Gửi</button></form></section>`;
 let unsubscribe=null,activeDoctor="";const messageBox=root.querySelector("#chat-list");
 root.querySelector("#chat-doctor").onchange=e=>{unsubscribe?.();activeDoctor=e.target.value;if(!activeDoctor){messageBox.innerHTML=empty("Chọn bác sĩ để mở hội thoại.");return;}messageBox.innerHTML=empty("Đang tải tin nhắn…");unsubscribe=onSnapshot(query(collection(db,`staffChats/${activeDoctor}/messages`),orderBy("createdAt")),snap=>{const messages=snap.docs.map(x=>x.data());messageBox.innerHTML=messages.length?messages.map(m=>`<div class="chat-bubble ${m.senderId===currentAdmin()?.uid?"mine":""}"><p>${String(m.content||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])}</p><small>${m.senderId===currentAdmin()?.uid?"Admin":"Bác sĩ"} · ${timestampLabel(m.createdAt)}</small></div>`).join(""):empty("Chưa có tin nhắn trong hội thoại này.");messageBox.scrollTop=messageBox.scrollHeight;markStaffMessagesRead(activeDoctor,messages).catch(()=>{});},error=>toast(error.message||"Không tải được tin nhắn.",true));};
 root.querySelector("#chat-form").onsubmit=async e=>{e.preventDefault();if(!activeDoctor)return toast("Chọn bác sĩ trước khi gửi.",true);const field=root.querySelector("#chat-content"),button=e.currentTarget.querySelector("button");button.disabled=true;try{await sendStaffMessage(activeDoctor,field.value);field.value="";}catch(error){toast(error.message||"Không gửi được tin nhắn.",true);}finally{button.disabled=false;}};
 root._cleanup=()=>unsubscribe?.();
}
