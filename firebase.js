import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCEx5XKl37dQh1RGazk_lbIGfCsHwMV-Vc",
  authDomain: "moddho-para-jama-masjid.firebaseapp.com",
  projectId: "moddho-para-jama-masjid",
  storageBucket: "moddho-para-jama-masjid.firebasestorage.app",
  messagingSenderId: "270102935612",
  appId: "1:270102935612:web:fe77e580b45a1828e6eb39",
  measurementId: "G-D7MXF14MFB"
};

export const fbApp = initializeApp(firebaseConfig);
export const auth = getAuth(fbApp);
export const db = getFirestore(fbApp);

export * from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
export * from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
export * from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
