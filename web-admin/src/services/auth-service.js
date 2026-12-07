import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";

export const observeSession = (callback) => onAuthStateChanged(auth, async (user) => {
  if (!user) return callback(null);
  try {
    const profile = await getDoc(doc(db, "users", user.uid));
    if (!profile.exists() || profile.data().type !== "ADMIN" || profile.data().accountStatus !== "ACTIVE") {
      await signOut(auth); return callback(null, new Error("Tài khoản này không có quyền quản trị đang hoạt động."));
    }
    callback({ user, profile: profile.data() });
  } catch (error) { await signOut(auth); callback(null, error); }
});
export const signIn = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const signOutAdmin = () => signOut(auth);
export const currentAdmin = () => auth.currentUser;
