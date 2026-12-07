import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebase client values are public. Access is protected by Authentication and Firestore Rules.
export const firebaseConfig = {
  apiKey: "AIzaSyCRpSvFEQZMIKnf2g9QGyari6Q6MFFGbOc",
  authDomain: "medicare-a4b4e.firebaseapp.com",
  projectId: "medicare-a4b4e",
  storageBucket: "medicare-a4b4e.firebasestorage.app",
  messagingSenderId: "877903259002",
  // Replace with the web app ID after registering a Web App in Firebase Console.
  appId: "1:877903259002:android:5caa436e83131cfe7362c3"
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
