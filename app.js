import * as FB from "./firebase.js";
import { NAME, CUR, CUR_PDF, ROLES, PRAYERS, MODULES } from "./modules.js";
const { auth, db, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, query, orderBy, where, limit, onSnapshot, getDocs,
  getCountFromServer, writeBatch, serverTimestamp, increment } = FB;

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#app");
const state = { user: null, profile: null, admin: null, busy: false };
const today = () => new Date().toLocaleDateString("en-CA"); // local date
const money = n => CUR + " " + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const moneyP = n => CUR_PDF + " " + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fmtT = t => { if (!t) return "—"; const [h, m] = t.split(":"); return ((h % 12) || 12) + ":" + m + (h < 12 ? " AM" : " PM"); };
const fmtD = d => d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const mail = m => m.replace(/\D/g, "") + "@moddhopara.app";
const okMobile = m => /^\d{10,15}$/.test(m.replace(/\D/g, ""));
function toast(msg, bad) { const d = document.createElement("div"); d.textContent = msg; if (bad) d.className = "bad"; $("#toast").append(d); setTimeout(() => d.remove(), 4500); }
function authErr(e) {
  const c = e.code || "";
  if (c.includes("email-already-in-use")) return "This mobile number is already registered.";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found") || c.includes("invalid-login")) return "Wrong mobile number or password.";
  if (c.includes("weak-password")) return "Password must be at least 6 characters.";
  if (c.includes("too-many-requests")) return "Too many attempts. Please wait and try again.";
  if (c.includes("operation-not-allowed")) return "Email/Password sign-in is not enabled in Firebase Authentication. See README step 2.";
  if (c.includes("permission-denied") || /permission/i.test(e.message || "")) return "Permission denied by security rules. Did you deploy firestore.rules?";
  if (c.includes("network")) return "Network error. Check your internet connection.";
  return e.message || "Something went wrong.";
}
let unsubs = [];
const clearWatch = () => { unsubs.forEach(u => u()); unsubs = []; };
const watch = (q, cb) => unsubs.push(onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => toast(authErr(e), 1)));
const watchDoc = (r, cb) => unsubs.push(onSnapshot(r, s => cb(s.exists() ? s.data() : {}), e => toast(authErr(e), 1)));
const go = h => { location.hash = h; };

/* ---------- PDF ---------- */
// Bengali, Arabic and ₹: let the browser draw the text, then place it in the PDF as an image.
function unicodeText(p) {
  const plainText = p.text.bind(p);
  p.text = (s, x, y, o) => {
    s = String(s);
    if (!/[^\u0000-\u00ff]/.test(s)) return plainText(s, x, y, o);
    const size = p.getFontSize(), px = size * 4, k = size * 0.3528 / px;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    const font = `${p.getFont().fontStyle.includes("bold") ? "bold " : ""}${px}px sans-serif`;
    g.font = font; c.width = Math.ceil(g.measureText(s).width) + 4; c.height = Math.ceil(px * 1.6);
    g.font = font; g.fillStyle = p.getTextColor(); g.fillText(s, 0, px * 1.15);
    const w = c.width * k, left = o?.align === "center" ? x - w / 2 : o?.align === "right" ? x - w : x;
    p.addImage(c.toDataURL("image/png"), "PNG", left, y - px * 1.15 * k, w, c.height * k);
    return p;
  };
}
async function logoData() {
  if (logoData.c) return logoData.c;
  const img = new Image(); img.src = "logo.png"; await img.decode();
  const c = document.createElement("canvas"); c.width = 300; c.height = Math.round(300 * img.height / img.width);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return (logoData.c = c.toDataURL("image/png"));
}
async function pdfBase(title, landscape) {
  if (!window.jspdf) throw new Error("PDF library not loaded. Check your internet connection.");
  const p = new window.jspdf.jsPDF({ orientation: landscape ? "l" : "p", unit: "mm", format: "a4" });
  unicodeText(p);
  const W = p.internal.pageSize.getWidth();
  p.setFillColor(6, 95, 70); p.rect(0, 0, W, 32, "F"); p.setFillColor(201, 162, 39); p.rect(0, 32, W, 1.5, "F");
  p.addImage(await logoData(), "PNG", 8, 4, 24, 24);
  p.setTextColor(255); p.setFont("helvetica", "bold"); p.setFontSize(19); p.text(NAME, W / 2 + 12, 14, { align: "center" });
  p.setFontSize(11); p.setTextColor(232, 200, 90); p.text(title, W / 2 + 12, 24, { align: "center" }); p.setTextColor(20);
  return { p, W };
}
function pdfFinish(p, W, file) {
  const H = p.internal.pageSize.getHeight(), n = p.getNumberOfPages();
  for (let i = 1; i <= n; i++) { p.setPage(i); p.setFontSize(8); p.setTextColor(100); p.setFont("helvetica", "normal");
    p.text(`${NAME}  |  Generated ${new Date().toLocaleString("en-GB")}  |  Page ${i}/${n}`, W / 2, H - 6, { align: "center" }); }
  p.save(file);
}
function pdfTable(p, W, cols, rows, y) {
  const H = p.internal.pageSize.getHeight(), cw = (W - 20) / cols.length, mx = Math.max(6, Math.floor(cw / 1.75));
  const head = yy => { p.setFillColor(6, 95, 70); p.rect(10, yy - 5, W - 20, 7, "F"); p.setTextColor(255); p.setFont("helvetica", "bold"); p.setFontSize(9);
    cols.forEach((c, i) => p.text(String(c).slice(0, mx), 12 + i * cw, yy)); p.setTextColor(20); p.setFont("helvetica", "normal"); };
  head(y); y += 8;
  rows.forEach((r, ri) => {
    if (y > H - 16) { p.addPage(); y = 16; head(y); y += 8; }
    if (ri % 2) { p.setFillColor(238, 247, 242); p.rect(10, y - 4.5, W - 20, 6.5, "F"); }
    r.forEach((v, i) => p.text(String(v ?? "").slice(0, mx), 12 + i * cw, y)); y += 6.5;
  });
  return y;
}
async function receiptPDF(r) {
  const { p, W } = await pdfBase("Donation Receipt");
  const rows = [["Receipt No.", r.receipt || r.id], ["Date", fmtD(r.date)], ["Donor", r.anonymous ? "Anonymous" : r.donor], ["Donation type", r.type], ["Amount", moneyP(r.amount)], ["Note", r.note || "-"]];
  const g = document.createElement("canvas").getContext("2d"); g.font = "48px sans-serif";
  const wrap = s => { const out = []; let line = "";
    for (const ch of String(s).split(/(\s+)/)) { if (line.trim() && g.measureText(line + ch).width * 12 * 0.3528 / 48 > W - 92) { out.push(line.trim()); line = ""; } line += ch; }
    return [...out, line.trim()]; };
  let y = 55; rows.forEach(([a, b]) => { p.setFont("helvetica", "bold"); p.setFontSize(12); p.text(a + ":", 25, y); p.setFont("helvetica", "normal");
    wrap(b).forEach((l, i) => { if (i) y += 7; p.text(l, 70, y); }); p.setDrawColor(219, 231, 224); p.line(22, y + 3, W - 22, y + 3); y += 13; });
  p.setFont("helvetica", "italic"); p.setFontSize(11); p.setTextColor(6, 95, 70);
  p.text("May Allah accept your donation and reward you abundantly. Jazakallahu Khairan.", W / 2, y + 10, { align: "center" });
  p.setTextColor(20); p.setFont("helvetica", "normal"); p.text("Authorised signature: ______________________", W - 25, y + 40, { align: "right" });
  pdfFinish(p, W, `Receipt-${r.receipt || r.id}.pdf`);
}
async function modulePDF(m, rows) {
  const { p, W } = await pdfBase(m.t + " Report", m.fields.length > 5);
  const cols = m.fields.slice(0, 8);
  p.setFontSize(10); p.text(`Total records: ${rows.length}`, 10, 42);
  pdfTable(p, W, cols.map(c => c.l), rows.map(r => cols.map(c => plain(c, r[c.n], m))), 52);
  pdfFinish(p, W, `${m.k}-report.pdf`);
}
function plain(f, v, m) {
  if (f.t === "checkbox") return v ? "Yes" : "No"; if (f.t === "time") return fmtT(v); if (f.t === "date") return fmtD(v);
  if (f.n === "amount") return moneyP(v); if (f.n === "donor" && m?.k === "donations") return v; return v ?? "";
}
const show = (f, v, r, m) => (f.n === "donor" && r?.anonymous) ? "Anonymous" : f.n === "amount" ? money(v) : f.n === "salary" && v ? money(v) : plain(f, v, m);

/* ---------- shells ---------- */
function nav() {
  const a = state.admin, u = state.user;
  return `<a href="#/">Home</a>` + (u && state.profile ? `<a href="#/dashboard">My Dashboard</a>` : "") + (a ? `<a class="gold" href="#/admin">Admin Panel</a>` : "")
    + (u ? `<button id="logout">Logout</button>` : `<a href="#/login">Login</a><a class="gold" href="#/register">Register</a><a href="#/admin-login">Admin</a>`);
}
function shell(inner) {
  app.innerHTML = `<header class="top"><div class="in"><a class="brand" href="#/"><img src="logo.png" alt="${NAME} logo"><span>${NAME}</span></a><nav>${nav()}</nav></div></header>
  <main>${inner}</main><footer><b>${NAME}</b><br>Manage · Connect · Serve<br>© ${new Date().getFullYear()} ${NAME}. All rights reserved.</footer>`;
  bindLogout(); window.scrollTo(0, 0);
}
function bindLogout() { const b = $("#logout"); if (b) b.onclick = async e => { e.preventDefault(); await FB.signOut(auth); go("#/"); }; }
function adminShell(title, inner, cur) {
  const role = state.admin.role, groups = {};
  MODULES.filter(m => m.roles.includes(role)).forEach(m => (groups[m.g] ||= []).push(m));
  const link = (h, t, k) => `<a href="#/admin/${h}" class="${cur === k ? "on" : ""}">${t}</a>`;
  let side = link("", "📊 Dashboard", "") + link("prayers", "🕌 Prayer Schedule", "prayers") + link("password", "🔑 My Password", "password");
  if (["superadmin", "chairman", "treasurer"].includes(role)) side += link("reports", "📄 Financial Reports", "reports") + link("chanda", "💰 Monthly Chanda", "chanda");
  for (const g in groups) side += `<h4>${g}</h4>` + groups[g].map(m => link(m.k, m.t, m.k)).join("");
  if (role === "superadmin") side += `<h4>System</h4>` + link("admins", "🔐 Admin Accounts", "admins");
  app.innerHTML = `<div class="adm"><aside class="side" id="side"><a class="brand" href="#/admin"><img src="logo.png" alt="logo" style="width:40px;height:40px;border-radius:50%;background:#fff"><span>${NAME}</span></a>${side}
    <h4>${esc(state.admin.name)} · ${ROLES[role]}</h4><a href="#/">🌐 Public site</a><a href="#" id="logout">🚪 Logout</a></aside>
    <div class="am"><div class="tb"><button class="btn sm" id="burger">☰</button><h2>${title}</h2><span class="tag">${ROLES[role]}</span></div><main>${inner}</main></div></div>`;
  bindLogout(); $("#burger").onclick = () => $("#side").classList.toggle("open"); $("#side").onclick = e => { if (e.target.closest("a")) $("#side").classList.remove("open"); };
}

/* ---------- reusable widgets ---------- */
const prayerHTML = d => `<div class="tw"><table><tr><th>Prayer</th><th>Azan</th><th>Iqamah</th></tr>${PRAYERS.map(([k, l]) =>
  `<tr><td><b>${l}</b></td><td>${fmtT(d[k + "Azan"])}</td><td>${fmtT(d[k + "Iqamah"])}</td></tr>`).join("")}
  <tr><td><b>Jumu'ah</b></td><td>Khutbah ${fmtT(d.jumuahKhutba)}</td><td>Jamaat ${fmtT(d.jumuahJamaat)}</td></tr></table></div>${d.note ? `<p class="muted">${esc(d.note)}</p>` : ""}`;
const noticeHTML = l => l.filter(a => a.published !== "Draft").slice(0, 10).map(a => `<div class="item"><span class="tag">${esc(a.category || "Notice")}</span> <b>${esc(a.title)}</b><br><small>${fmtD(a.date)}</small><p style="margin:.3em 0">${esc(a.body)}</p></div>`).join("") || `<p class="muted">No announcements yet.</p>`;
const eventsHTML = l => l.filter(e => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10).map(e => `<div class="item"><span class="tag">${esc(e.type)}</span> <b>${esc(e.title)}</b><br><small>${fmtD(e.date)} · ${fmtT(e.time)} · ${esc(e.venue || "")}</small><br>${esc(e.description || "")}</div>`).join("") || `<p class="muted">No upcoming events.</p>`;
const janazahHTML = l => l.filter(j => j.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).map(j => `<div class="item"><span class="tag">Janazah</span> <b>${esc(j.deceased)}</b><br><small>${fmtD(j.date)} · ${fmtT(j.time)} · ${esc(j.location)}</small></div>`).join("");
const ramadanHTML = l => l.length ? `<div class="tw"><table><tr><th>Date</th><th>Day</th><th>Sehri ends</th><th>Iftar</th><th>Taraweeh</th></tr>${l.sort((a, b) => a.date.localeCompare(b.date)).map(r =>
  `<tr><td>${fmtD(r.date)}</td><td>${r.day || ""}</td><td>${fmtT(r.sehri)}</td><td>${fmtT(r.iftar)}</td><td>${fmtT(r.taraweeh)}</td></tr>`).join("")}</table></div>` : `<p class="muted">Ramadan timetable has not been published yet.</p>`;
function finHTML(s) {
  const d = s.totalDon || 0, e = s.totalExp || 0, ms = Object.entries(s.months || {}).sort().slice(-6);
  return `<div class="grid"><div class="card stat"><small>Total Donations</small><b>${money(d)}</b></div><div class="card stat"><small>Total Expenses</small><b>${money(e)}</b></div>
  <div class="card stat"><small>Available Balance</small><b class="${d - e < 0 ? "neg" : ""}">${money(d - e)}</b></div></div>
  <div class="card" style="margin-top:14px"><h3>Monthly Summary</h3>${ms.length ? `<div class="tw"><table><tr><th>Month</th><th>Donations</th><th>Expenses</th><th>Net</th></tr>${ms.reverse().map(([k, v]) =>
    `<tr><td>${k}</td><td>${money(v.don)}</td><td>${money(v.exp)}</td><td>${money((v.don || 0) - (v.exp || 0))}</td></tr>`).join("")}</table></div>` : `<p class="muted">No financial records yet.</p>`}</div>
  <p class="muted">Only totals are shown publicly. Donor details are private.</p>`;
}

/* ---------- public pages ---------- */
function landing() {
  shell(`<section class="hero"><img src="logo.png" alt="${NAME}"><h1>${NAME}</h1><p>Prayer times, announcements, events, Ramadan timetable and transparent mosque finances — all in one place.</p>
   ${state.user ? `<a class="btn gold" href="#/dashboard">Open My Dashboard</a>` : `<a class="btn gold" href="#/register">Join as Member</a> <a class="btn ghost" href="#/login">Login</a>`}</section>
   <div class="grid"><div class="card"><h3>🕌 Prayer Times</h3><div id="pr"></div></div><div class="card"><h3>📢 Announcements</h3><div id="an"></div></div></div>
   <div class="grid" style="margin-top:14px"><div class="card"><h3>📅 Upcoming Events</h3><div id="ev"></div></div><div class="card"><h3>🕊️ Janazah</h3><div id="jz"><p class="muted">No Janazah announcements.</p></div></div></div>
   <h2 style="margin-top:20px">Financial Transparency</h2><div id="fi"></div><div id="chp"></div>`);
  chandaPublic($("#chp"));
  watchDoc(doc(db, "prayers", "schedule"), d => $("#pr").innerHTML = prayerHTML(d));
  watch(query(collection(db, "announcements"), orderBy("createdAt", "desc"), limit(10)), l => $("#an").innerHTML = noticeHTML(l));
  watch(query(collection(db, "events"), orderBy("date")), l => $("#ev").innerHTML = eventsHTML(l));
  watch(collection(db, "janazah"), l => { const h = janazahHTML(l); $("#jz").innerHTML = h || `<p class="muted">No Janazah announcements.</p>`; });
  watchDoc(doc(db, "stats", "finance"), s => $("#fi").innerHTML = finHTML(s));
}
function authPage(kind) {
  const reg = kind === "register", adm = kind === "admin", setup = kind === "setup";
  const title = reg ? "Create Account" : adm ? "Admin Login" : setup ? "First-time Setup: Super Admin" : "Member Login";
  shell(`<form class="card" id="af" novalidate><center><img src="logo.png" width="90" alt="logo"><h2>${NAME}</h2><h3 style="border:0">${title}</h3></center>
    ${reg || setup ? `<label class="fld"><span>Full name</span><input id="name" required></label>` : ""}
    <label class="fld"><span>Mobile number</span><input id="mobile" type="tel" inputmode="numeric" placeholder="e.g. 9XXXXXXXXX" required></label>
    ${reg ? `<label class="fld"><span>Address</span><input id="address" required></label>` : ""}
    <label class="fld"><span>Password</span><input id="pass" type="password" minlength="6" required></label>
    ${reg || setup ? `<label class="fld"><span>Confirm password</span><input id="pass2" type="password" required></label>` : ""}
    <div class="err" id="err"></div><button class="btn" style="width:100%" id="sub">${reg ? "Register" : setup ? "Create Super Admin" : "Login"}</button>
    <p class="center">${reg ? `Already registered? <a href="#/login">Login</a>` : adm ? `<span id="setupl"></span><br><a href="#/login">Member login</a>` : setup ? "" : `New member? <a href="#/register">Register</a> · <a href="#/admin-login">Admin login</a>`}</p></form>`);
  if (adm) getDoc(doc(db, "meta", "setup")).then(s => { if (!s.exists() && $("#setupl")) $("#setupl").innerHTML = `<a href="#/setup">First-time setup (create Super Admin)</a>`; }).catch(() => {});
  if (setup) getDoc(doc(db, "meta", "setup")).then(s => { if (s.exists()) { $("#af").innerHTML = `<p class="center">Setup is already complete. Please use <a href="#/admin-login">Admin Login</a>.</p>`; } }).catch(() => {});
  $("#af").onsubmit = async e => {
    e.preventDefault(); const err = $("#err"); err.textContent = "";
    const v = id => ($("#" + id)?.value || "").trim(), mobile = v("mobile"), pass = $("#pass").value;
    if (!okMobile(mobile)) return err.textContent = "Enter a valid mobile number (10-15 digits).";
    if (pass.length < 6) return err.textContent = "Password must be at least 6 characters.";
    if ((reg || setup) && (!v("name") || (reg && !v("address")))) return err.textContent = "Please fill in all fields.";
    if ((reg || setup) && pass !== $("#pass2").value) return err.textContent = "Passwords do not match.";
    $("#sub").disabled = true; state.busy = true;
    try {
      if (reg) {
        const c = await FB.createUserWithEmailAndPassword(auth, mail(mobile), pass);
        await setDoc(doc(db, "users", c.user.uid), { name: v("name"), mobile: mobile.replace(/\D/g, ""), address: v("address"), active: true, createdAt: serverTimestamp() });
        await hydrate(c.user); toast("Registration successful. Welcome!"); go("#/dashboard");
      } else if (setup) {
        if ((await getDoc(doc(db, "meta", "setup"))).exists()) throw new Error("Setup already completed.");
        const c = await FB.createUserWithEmailAndPassword(auth, mail(mobile), pass), b = writeBatch(db);
        b.set(doc(db, "admins", c.user.uid), { name: v("name"), mobile: mobile.replace(/\D/g, ""), role: "superadmin", createdAt: serverTimestamp() });
        b.set(doc(db, "meta", "setup"), { by: c.user.uid, at: serverTimestamp() }); await b.commit();
        await hydrate(c.user); toast("Super Admin created."); go("#/admin");
      } else {
        const c = await FB.signInWithEmailAndPassword(auth, mail(mobile), pass); await hydrate(c.user);
        if (state.deact) throw new Error("This account has been deactivated. Contact the committee.");
        if (adm && !state.admin) { await FB.signOut(auth); state.user = null; throw new Error("This account is not an authorised administrator."); }
        if (!adm && !state.profile && !state.admin) { await FB.signOut(auth); state.user = null; throw new Error("Account not found. Please register first."); }
        if (!state.user) throw new Error("This account has been deactivated. Contact the committee.");
        go(state.admin && (adm || !state.profile) ? "#/admin" : "#/dashboard");
      }
    } catch (x) { err.textContent = authErr(x); $("#sub").disabled = false; }
    finally { state.busy = false; }
  };
}
function dashboard() {
  const p = state.profile;
  const tabs = [["home", "Home"], ["prayer", "Prayer Times"], ["notices", "Announcements"], ["events", "Events"], ["ramadan", "Ramadan"], ["finance", "Finance"], ["chanda", "Monthly Chanda"], ["contact", "Contact"], ["request", "Maintenance"], ["profile", "Profile"]];
  shell(`<h2>Assalamu Alaikum, ${esc(p.name)}</h2><div class="tabs">${tabs.map(([k, l]) => `<button data-t="${k}">${l}</button>`).join("")}</div><div id="tab"></div>`);
  const open = k => {
    clearWatch(); $("#tab").onclick = null; document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === k));
    const t = $("#tab"), card = (h, id) => t.innerHTML = `<div class="card"><h3>${h}</h3><div id="${id}"></div></div>`;
    if (k === "home") { t.innerHTML = `<div class="grid"><div class="card"><h3>🕌 Today's Prayers</h3><div id="a"></div></div><div class="card"><h3>📢 Latest Notices</h3><div id="b"></div></div><div class="card"><h3>📅 Upcoming Events</h3><div id="c"></div></div></div><div id="d"></div>`;
      watchDoc(doc(db, "prayers", "schedule"), d => $("#a").innerHTML = prayerHTML(d)); watch(query(collection(db, "announcements"), orderBy("createdAt", "desc"), limit(5)), l => $("#b").innerHTML = noticeHTML(l));
      watch(query(collection(db, "events"), orderBy("date")), l => $("#c").innerHTML = eventsHTML(l)); watch(collection(db, "janazah"), l => $("#d").innerHTML = janazahHTML(l) ? `<div class="card" style="margin-top:14px"><h3>🕊️ Janazah</h3>${janazahHTML(l)}</div>` : ""); }
    if (k === "prayer") { card("Prayer & Jumu'ah Schedule", "x"); watchDoc(doc(db, "prayers", "schedule"), d => $("#x").innerHTML = prayerHTML(d)); }
    if (k === "notices") { card("Announcements", "x"); watch(query(collection(db, "announcements"), orderBy("createdAt", "desc")), l => $("#x").innerHTML = noticeHTML(l)); }
    if (k === "events") { card("Islamic Events", "x"); watch(query(collection(db, "events"), orderBy("date")), l => $("#x").innerHTML = eventsHTML(l)); }
    if (k === "ramadan") { card("Ramadan, Sehri, Iftar & Taraweeh", "x"); watch(collection(db, "ramadan"), l => $("#x").innerHTML = ramadanHTML(l)); }
    if (k === "chanda") chandaMine();
    if (k === "finance") { t.innerHTML = `<div id="x"></div>`; watchDoc(doc(db, "stats", "finance"), s => $("#x").innerHTML = finHTML(s)); }
    if (k === "contact" || k === "request") {
      const c = k === "contact";
      t.innerHTML = `<form class="card" id="cf"><h3>${c ? "Contact the Mosque Committee" : "Submit a Maintenance Request"}</h3>
        <label class="fld"><span>${c ? "Subject" : "Issue"}</span><input id="s" required></label><label class="fld"><span>${c ? "Message" : "Details"}</span><textarea id="m" required></textarea></label><button class="btn">Send</button></form>
        ${c ? "" : `<div class="card" style="margin-top:14px"><h3>My requests</h3><div id="my"></div></div>`}`;
      if (!c) watch(query(collection(db, "requests"), where("uid", "==", state.user.uid)), l => $("#my").innerHTML = l.map(r => `<div class="item"><b>${esc(r.title)}</b> <span class="tag">${esc(r.status)}</span></div>`).join("") || `<p class="muted">No requests yet.</p>`);
      $("#cf").onsubmit = async e => { e.preventDefault(); const s = $("#s").value.trim(), m = $("#m").value.trim(); if (!s || !m) return toast("Please fill in all fields.", 1);
        try { await addDoc(collection(db, c ? "messages" : "requests"), c ? { uid: state.user.uid, name: p.name, mobile: p.mobile, subject: s, message: m, createdAt: serverTimestamp() }
          : { uid: state.user.uid, name: p.name, mobile: p.mobile, title: s, details: m, status: "Pending", createdAt: serverTimestamp() }); toast(c ? "Message sent to the committee." : "Request submitted."); $("#cf").reset(); } catch (x) { toast(authErr(x), 1); } }; }
    if (k === "profile") {
      t.innerHTML = `<form class="card" id="pf"><h3>My Profile</h3><label class="fld"><span>Mobile</span><input value="${esc(p.mobile)}" readonly></label><label class="fld"><span>Full name</span><input id="n" value="${esc(p.name)}" required></label>
        <label class="fld"><span>Address</span><input id="a" value="${esc(p.address)}" required></label><button class="btn">Save profile</button></form>
        <form class="card" id="pw" style="margin-top:14px"><h3>Change Password</h3><label class="fld"><span>Current password</span><input id="o" type="password" required></label><label class="fld"><span>New password</span><input id="np" type="password" minlength="6" required></label><button class="btn">Change password</button></form>`;
      $("#pf").onsubmit = async e => { e.preventDefault(); try { await updateDoc(doc(db, "users", state.user.uid), { name: $("#n").value.trim(), address: $("#a").value.trim() }); p.name = $("#n").value.trim(); p.address = $("#a").value.trim(); toast("Profile updated."); } catch (x) { toast(authErr(x), 1); } };
      $("#pw").onsubmit = async e => { e.preventDefault(); try { await FB.reauthenticateWithCredential(state.user, FB.EmailAuthProvider.credential(state.user.email, $("#o").value)); await FB.updatePassword(state.user, $("#np").value); toast("Password changed."); $("#pw").reset(); } catch (x) { toast(authErr(x), 1); } }; }
  };
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => open(b.dataset.t)); open("home");
}

/* ---------- session ---------- */
async function hydrate(u) {
  state.user = u; state.profile = null; state.admin = null; state.deact = false;
  if (!u) return;
  try {
    const [p, a] = await Promise.all([getDoc(doc(db, "users", u.uid)), getDoc(doc(db, "admins", u.uid))]);
    state.profile = p.exists() ? { id: p.id, ...p.data() } : null; state.admin = a.exists() ? { id: a.id, ...a.data() } : null;
    if (state.profile && state.profile.active === false && !state.admin) { state.deact = true; state.user = null; state.profile = null; await FB.signOut(auth); }
  } catch (e) { toast(authErr(e), 1); }
}

/* ---------- admin: dashboard ---------- */
function adminHome() {
  const fin = ["superadmin", "chairman", "treasurer"].includes(state.admin.role);
  adminShell("Dashboard", `<div class="grid"><div class="card stat"><small>Registered Members</small><b id="s0">…</b></div><div class="card stat"><small>Total Donations</small><b id="s1">…</b></div>
    <div class="card stat"><small>Total Expenses</small><b id="s2">…</b></div><div class="card stat"><small>Available Balance</small><b id="s3">…</b></div></div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Monthly Statistics</h3><div id="ch"></div></div><div class="card"><h3>🕌 Today's Prayer Schedule</h3><div id="pr"></div></div></div>
    <div class="grid" style="margin-top:14px"><div class="card"><h3>Recent Transactions</h3><div id="tx">${fin ? "" : `<p class="muted">Visible to Treasurer, Chairman and Super Admin.</p>`}</div></div><div class="card"><h3>Upcoming Events</h3><div id="ev"></div></div></div>`, "");
  getCountFromServer(collection(db, "users")).then(c => $("#s0").textContent = c.data().count).catch(() => $("#s0").textContent = "—");
  watchDoc(doc(db, "stats", "finance"), s => {
    const d = s.totalDon || 0, e = s.totalExp || 0; $("#s1").textContent = money(d); $("#s2").textContent = money(e); $("#s3").textContent = money(d - e); $("#s3").className = d - e < 0 ? "neg" : "";
    const ms = Object.entries(s.months || {}).sort().slice(-6), mx = Math.max(1, ...ms.flatMap(([, v]) => [v.don || 0, v.exp || 0]));
    $("#ch").innerHTML = ms.length ? `<div class="bars">${ms.map(([k, v]) => `<div><i class="d" style="height:${(v.don || 0) / mx * 100}px" title="Donations"></i><i class="e" style="height:${(v.exp || 0) / mx * 100}px" title="Expenses"></i><br>${k.slice(2)}</div>`).join("")}</div><small class="muted">🟩 Donations &nbsp; 🟨 Expenses</small>` : `<p class="muted">No financial data yet.</p>`;
  });
  watchDoc(doc(db, "prayers", "schedule"), d => $("#pr").innerHTML = prayerHTML(d));
  watch(query(collection(db, "events"), orderBy("date")), l => $("#ev").innerHTML = eventsHTML(l));
  if (fin) { let D = [], E = []; const r = () => $("#tx").innerHTML = [...D.map(x => ({ ...x, k: "Donation", who: x.anonymous ? "Anonymous" : x.donor })), ...E.map(x => ({ ...x, k: "Expense", who: x.category }))]
      .sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 8).map(x => `<div class="item"><span class="tag">${x.k}</span> <b>${esc(x.who)}</b> — <b class="${x.k === "Expense" ? "neg" : ""}">${money(x.amount)}</b><br><small>${fmtD(x.date)}</small></div>`).join("") || `<p class="muted">No transactions yet.</p>`;
    watch(query(collection(db, "donations"), orderBy("createdAt", "desc"), limit(8)), l => { D = l; r(); }); watch(query(collection(db, "expenses"), orderBy("createdAt", "desc"), limit(8)), l => { E = l; r(); }); }
}

/* ---------- admin: prayer schedule ---------- */
function prayersPage() {
  if (!["superadmin", "chairman", "imam"].includes(state.admin.role)) return noAccess();
  const fields = PRAYERS.map(([k, l]) => `<div class="card"><h3>${l}</h3><label class="fld"><span>Azan</span><input type="time" id="${k}Azan"></label><label class="fld"><span>Iqamah</span><input type="time" id="${k}Iqamah"></label></div>`).join("");
  adminShell("Prayer Schedule", `<form id="pf"><div class="grid">${fields}<div class="card"><h3>Jumu'ah</h3><label class="fld"><span>Khutbah</span><input type="time" id="jumuahKhutba"></label><label class="fld"><span>Jamaat</span><input type="time" id="jumuahJamaat"></label></div></div>
    <label class="fld" style="margin-top:12px"><span>Note (e.g. winter timings, Taraweeh details)</span><input id="note"></label><button class="btn">Save schedule</button></form>
    <p class="muted">Ramadan, Sehri/Iftar and Eid schedules are managed under <b>Ramadan Timetable</b> and <b>Events &amp; Eid</b>.</p>`, "prayers");
  const ids = [...PRAYERS.flatMap(([k]) => [k + "Azan", k + "Iqamah"]), "jumuahKhutba", "jumuahJamaat", "note"];
  getDoc(doc(db, "prayers", "schedule")).then(s => { const d = s.data() || {}; ids.forEach(i => $("#" + i).value = d[i] || ""); }).catch(e => toast(authErr(e), 1));
  $("#pf").onsubmit = async e => { e.preventDefault(); const o = {}; ids.forEach(i => o[i] = $("#" + i).value.trim());
    try { await setDoc(doc(db, "prayers", "schedule"), { ...o, updatedAt: serverTimestamp() }); toast("Prayer schedule saved."); } catch (x) { toast(authErr(x), 1); } };
}

/* ---------- admin: generic module page ---------- */
const finOps = (b, m, d, sign) => b.set(doc(db, "stats", "finance"), { [m.fin === "don" ? "totalDon" : "totalExp"]: increment(sign * d.amount), months: { [d.date.slice(0, 7)]: { [m.fin]: increment(sign * d.amount) } } }, { merge: true });
function formHTML(fields, row = {}) {
  return fields.map(f => { const v = row[f.n] ?? (f.def === "today" ? today() : f.def) ?? "", id = "f_" + f.n, req = f.r ? "required" : "", ro = f.ro ? "readonly" : "";
    const inp = f.t === "textarea" ? `<textarea id="${id}" ${req} ${ro}>${esc(v)}</textarea>`
      : f.t === "select" ? `<select id="${id}">${f.o.map(o => `<option ${o == v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
      : f.t === "checkbox" ? `<input type="checkbox" id="${id}" ${v ? "checked" : ""}>`
      : `<input id="${id}" type="${f.t}" value="${esc(v)}" ${req} ${ro} ${f.t === "number" ? 'step="any" min="0"' : ""}>`;
    return `<label class="fld ${f.t === "checkbox" ? "chk" : ""}"><span>${f.l}${f.r ? " *" : ""}</span>${inp}</label>`; }).join("");
}
const readForm = (fields, root) => Object.fromEntries(fields.map(f => { const e = $("#f_" + f.n, root);
  return [f.n, f.t === "checkbox" ? e.checked : f.t === "number" ? Number(e.value || 0) : e.value.trim()]; }));
function modal(title, fields, row, onSave) {
  const o = document.createElement("div"); o.className = "modal";
  o.innerHTML = `<form class="box"><h3>${title}</h3>${formHTML(fields, row)}<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" id="cx">Cancel</button><button class="btn" id="sv">Save</button></div></form>`;
  document.body.append(o); $("#cx", o).onclick = () => o.remove();
  $("form", o).onsubmit = async e => { e.preventDefault(); $("#sv", o).disabled = true;
    try { await onSave(readForm(fields, o)); o.remove(); } catch (x) { toast(authErr(x), 1); $("#sv", o).disabled = false; } };
}
function noAccess() { adminShell("Access denied", `<div class="card"><p>Your role (${ROLES[state.admin.role]}) does not have permission to open this section.</p></div>`, "x"); }
function modulePage(m) {
  if (!m.roles.includes(state.admin.role)) return noAccess();
  const cols = m.fields.slice(0, 6); let rows = [];
  adminShell(m.t, `<div class="bar"><input id="q" placeholder="Search…"><button class="btn ghost" id="pdf">⬇ PDF report</button>${(m.noAdd && m.k !== "users") ? "" : `<button class="btn" id="add">+ Add ${m.k === "users" ? "member" : "new"}</button>`}</div><div class="card tw"><table id="tb"></table></div>`, m.k);
  const draw = () => { const q = $("#q").value.toLowerCase(), list = rows.filter(r => !q || m.fields.map(f => r[f.n]).join(" ").toLowerCase().includes(q));
    $("#tb").innerHTML = `<tr>${cols.map(c => `<th>${c.l}</th>`).join("")}<th></th></tr>` + (list.map(r => `<tr>${cols.map(c => `<td>${esc(show(c, r[c.n], r, m))}</td>`).join("")}<td style="white-space:nowrap">`
      + (m.receipt ? `<button class="btn sm gold" data-a="rc" data-id="${r.id}">Receipt</button> ` : "") + (m.noEdit ? "" : `<button class="btn sm" data-a="ed" data-id="${r.id}">Edit</button> `)
      + `<button class="btn sm danger" data-a="del" data-id="${r.id}">Delete</button>` + `</td></tr>`).join("") || `<tr><td colspan="${cols.length + 1}" class="center muted">No records found.</td></tr>`); };
  watch(query(collection(db, m.k), orderBy("createdAt", "desc")), l => { rows = l; draw(); });
  $("#q").oninput = draw;
  $("#pdf").onclick = async () => { try { await modulePDF(m, rows); } catch (e) { toast(e.message, 1); } };
  const save = async (data, id) => {
    if (m.fin) { if (!(data.amount > 0)) throw new Error("Amount must be greater than zero."); const b = writeBatch(db), ref = doc(collection(db, m.k));
      if (m.fin === "don") data.receipt = "R-" + Date.now().toString(36).toUpperCase();
      b.set(ref, { ...data, createdAt: serverTimestamp(), by: state.user.uid }); finOps(b, m, data, 1); await b.commit(); }
    else if (id) await updateDoc(doc(db, m.k, id), { ...data, updatedAt: serverTimestamp() });
    else await addDoc(collection(db, m.k), { ...data, createdAt: serverTimestamp(), by: state.user.uid });
    toast("Saved successfully.");
  };
  if ($("#add")) $("#add").onclick = () => m.k === "users" ? addMember() : modal("Add — " + m.t, m.fields, {}, d => save(d));
  $("#tb").onclick = async e => { const b = e.target.closest("[data-a]"); if (!b) return; const r = rows.find(x => x.id === b.dataset.id); if (!r) return;
    if (b.dataset.a === "rc") return receiptPDF(r).catch(x => toast(x.message, 1));
    if (b.dataset.a === "ed") return modal("Edit — " + m.t, m.fields, r, d => save(d, r.id));
    if (b.dataset.a === "del" && confirm(m.k === "users" ? "Delete this member record? Their login stays until you also remove it in Firebase Authentication → Users." : "Delete this record permanently?")) { try {
      if (m.fin) { const bt = writeBatch(db); bt.delete(doc(db, m.k, r.id)); finOps(bt, m, r, -1); await bt.commit(); } else await deleteDoc(doc(db, m.k, r.id)); toast("Deleted."); } catch (x) { toast(authErr(x), 1); } } };
}

/* ---------- admin: financial reports ---------- */
function reportsPage() {
  if (!["superadmin", "chairman", "treasurer"].includes(state.admin.role)) return noAccess();
  const first = today().slice(0, 8) + "01";
  adminShell("Financial Reports", `<form class="card formbox" id="rf" style="margin:0;max-width:520px"><h3>Generate PDF report</h3><label class="fld"><span>From</span><input type="date" id="fr" value="${first}" required></label>
    <label class="fld"><span>To</span><input type="date" id="to" value="${today()}" required></label><button class="btn">⬇ Download Financial Report (PDF)</button></form>`, "reports");
  $("#rf").onsubmit = async e => { e.preventDefault(); const from = $("#fr").value, to = $("#to").value; if (from > to) return toast("'From' date must be before 'To' date.", 1);
    try { const q = c => getDocs(query(collection(db, c), where("date", ">=", from), where("date", "<=", to), orderBy("date")));
      const [ds, es] = await Promise.all([q("donations"), q("expenses")]), D = ds.docs.map(x => x.data()), E = es.docs.map(x => x.data());
      const td = D.reduce((a, x) => a + x.amount, 0), te = E.reduce((a, x) => a + x.amount, 0);
      const { p, W } = await pdfBase(`Financial Report: ${fmtD(from)} to ${fmtD(to)}`); p.setFontSize(11); p.setFont("helvetica", "bold");
      p.text(`Total donations: ${moneyP(td)}`, 10, 44); p.text(`Total expenses: ${moneyP(te)}`, 10, 51); p.text(`Net balance for period: ${moneyP(td - te)}`, 10, 58);
      let y = pdfTable(p, W, ["Date", "Receipt", "Donor", "Type", "Amount"], D.map(x => [fmtD(x.date), x.receipt, x.anonymous ? "Anonymous" : x.donor, x.type, moneyP(x.amount)]), 70) + 10;
      if (y > 250) { p.addPage(); y = 20; } p.setFont("helvetica", "bold"); p.text("Expenses", 10, y); pdfTable(p, W, ["Date", "Category", "Paid to", "Amount"], E.map(x => [fmtD(x.date), x.category, x.payee, moneyP(x.amount)]), y + 8);
      pdfFinish(p, W, `financial-report-${from}-to-${to}.pdf`); } catch (x) { toast(authErr(x), 1); } };
}

/* ---------- admin: admin accounts (Super Admin only) ---------- */
function adminsPage() {
  if (state.admin.role !== "superadmin") return noAccess();
  adminShell("Admin Accounts", `<form class="card" id="nf" style="max-width:520px;margin:0 0 14px"><h3>Create administrator</h3><label class="fld"><span>Full name</span><input id="n" required></label><label class="fld"><span>Mobile</span><input id="m" type="tel" required></label>
    <label class="fld"><span>Temporary password (min 6)</span><input id="p" type="text" minlength="6" required></label><label class="fld"><span>Role</span><select id="r">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label><button class="btn">Create admin</button></form>
    <div class="card tw"><table id="tb"></table></div>`, "admins");
  watch(collection(db, "admins"), l => $("#tb").innerHTML = `<tr><th>Name</th><th>Mobile</th><th>Role</th><th></th></tr>` + l.map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.mobile)}</td>
    <td><select data-id="${a.id}" ${a.id === state.user.uid ? "disabled" : ""}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === a.role ? "selected" : ""}>${v}</option>`).join("")}</select></td>
    <td>${a.id === state.user.uid ? "<small>(you)</small>" : `<button class="btn sm danger" data-del="${a.id}">Remove</button>`}</td></tr>`).join(""));
  $("#tb").onchange = async e => { if (e.target.dataset.id) try { await updateDoc(doc(db, "admins", e.target.dataset.id), { role: e.target.value }); toast("Role updated."); } catch (x) { toast(authErr(x), 1); } };
  $("#tb").onclick = async e => { const id = e.target.dataset.del; if (id && confirm("Remove this administrator's access?")) try { await deleteDoc(doc(db, "admins", id)); toast("Admin access removed."); } catch (x) { toast(authErr(x), 1); } };
  $("#nf").onsubmit = async e => { e.preventDefault(); const mob = $("#m").value.trim(); if (!okMobile(mob)) return toast("Enter a valid mobile number.", 1);
    const sec = FB.initializeApp(FB.firebaseConfig, "sec" + Date.now()); const sa = FB.getAuth(sec);
    try { const c = await FB.createUserWithEmailAndPassword(sa, mail(mob), $("#p").value);
      await setDoc(doc(db, "admins", c.user.uid), { name: $("#n").value.trim(), mobile: mob.replace(/\D/g, ""), role: $("#r").value, createdAt: serverTimestamp(), by: state.user.uid });
      await FB.signOut(sa); toast("Administrator created."); $("#nf").reset(); } catch (x) { toast(authErr(x), 1); } finally { await FB.deleteApp(sec); } };
}

/* ---------- admin: add member / my password ---------- */
function addMember() {
  const fields = [{ n: "name", l: "Full name", t: "text", r: 1 }, { n: "mobile", l: "Mobile number", t: "tel", r: 1 }, { n: "address", l: "Address", t: "text", r: 1 }, { n: "pw", l: "Temporary password (min 6)", t: "text", r: 1 }];
  modal("Add member", fields, {}, async d => {
    if (!okMobile(d.mobile)) throw new Error("Enter a valid mobile number (10-15 digits).");
    if (d.pw.length < 6) throw new Error("Password must be at least 6 characters.");
    const sec = FB.initializeApp(FB.firebaseConfig, "m" + Date.now());
    try {
      const sa = FB.getAuth(sec), c = await FB.createUserWithEmailAndPassword(sa, mail(d.mobile), d.pw);
      await setDoc(doc(FB.getFirestore(sec), "users", c.user.uid), { name: d.name, mobile: d.mobile.replace(/\D/g, ""), address: d.address, active: true, createdAt: serverTimestamp() });
      await FB.signOut(sa); toast("Member added. Give them the mobile number and temporary password; they can change it in Profile.");
    } finally { await FB.deleteApp(sec); }
  });
}
function passwordPage() {
  adminShell("My Password", `<form class="card" id="pw" style="max-width:480px;margin:0"><h3>Change my password</h3><label class="fld"><span>Current password</span><input id="o" type="password" required></label>
    <label class="fld"><span>New password (min 6)</span><input id="np" type="password" minlength="6" required></label><button class="btn">Change password</button></form>`, "password");
  $("#pw").onsubmit = async e => { e.preventDefault(); try { await FB.reauthenticateWithCredential(state.user, FB.EmailAuthProvider.credential(state.user.email, $("#o").value)); await FB.updatePassword(state.user, $("#np").value); toast("Password changed."); $("#pw").reset(); } catch (x) { toast(authErr(x), 1); } };
}

/* ---------- router ---------- */
function route() {
  clearWatch(); document.querySelectorAll(".modal").forEach(m => m.remove());
  const [p = "", s = ""] = location.hash.replace(/^#\/?/, "").split("/");
  const u = state.user;
  try {
    if (p === "login" || p === "register") return u ? go(state.profile ? "#/dashboard" : "#/admin") : authPage(p);
    if (p === "admin-login") return state.admin ? go("#/admin") : authPage("admin");
    if (p === "setup") return authPage("setup");
    if (p === "dashboard") return !u ? go("#/login") : !state.profile ? go(state.admin ? "#/admin" : "#/login") : dashboard();
    if (p === "admin") {
      if (!state.admin) return go("#/admin-login");
      if (s === "") return adminHome(); if (s === "prayers") return prayersPage(); if (s === "password") return passwordPage(); if (s === "reports") return reportsPage(); if (s === "admins") return adminsPage(); if (s === "chanda") return chandaPage();
      const m = MODULES.find(x => x.k === s); return m ? modulePage(m) : adminHome();
    }
    landing();
  } catch (e) { console.error(e); toast(e.message, 1); }
}
const splashDone = new Promise(r => setTimeout(r, 2600));
window.addEventListener("hashchange", route);
FB.onAuthStateChanged(auth, async u => {
  if (state.busy) return;
  await hydrate(u); if (state.deact) toast("This account has been deactivated. Please contact the committee.", 1);
  route(); await splashDone; $("#splash").classList.add("hide"); setTimeout(() => $("#splash").remove(), 600);
});

/* ---------- monthly chanda ---------- */
const tbl = (h, rows) => `<div class="tw"><table><tr>${h.map(x => `<th>${x}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${h.length}" class="muted">No records found.</td></tr>`}</table></div>`;
const byMonth = l => l.sort((a, b) => b.month.localeCompare(a.month));
const owed = r => Math.max(0, r.due - r.paid);
function chandaPublic(el) {
  el.innerHTML = `<div class="card" style="margin-top:14px"><h3>Monthly Chanda</h3><div id="cht"></div><div id="chl"></div></div>`;
  watchDoc(doc(db, "stats", "chanda"), s => $("#cht").innerHTML = `<p><span>Collected</span>: <b>${money(s.collected)}</b> · <span>Total due</span>: <b>${money(s.outstanding)}</b></p>`);
  watch(collection(db, "chandaPublic"), l => $("#chl").innerHTML = tbl(["Month", "Name", "Paid"], byMonth(l).map(r => [r.month, esc(r.name), money(r.paid)])));
}
function chandaMine() {
  watch(query(collection(db, "chanda"), where("uid", "==", state.user.uid)), l => {
    $("#tab").innerHTML = `<div class="card"><h3>My Chanda</h3><p><span>Total due</span>: <b>${money(l.reduce((n, r) => n + owed(r), 0))}</b></p>${tbl(["Month", "Amount", "Paid", "Due", ""], byMonth(l).map(r => [r.month, money(r.due), money(r.paid), money(owed(r)), r.paid ? `<button class="btn sm gold" data-id="${r.id}">Receipt</button>` : ""]))}</div>`;
    $("#tab").onclick = e => { const r = l.find(x => x.id === e.target.dataset.id); if (r) chandaReceipt(r).catch(x => toast(x.message, 1)); };
  });
}
const chandaReceipt = r => receiptPDF({ id: r.id, receipt: "CH-" + r.month + "-" + r.uid.slice(0, 5), date: r.date, donor: r.name, type: "Monthly Chanda " + r.month, amount: r.paid });
async function saveChanda(m, month, due, pay, hide) {
  const id = m.id + "_" + month, ref = doc(db, "chanda", id);
  await FB.runTransaction(db, async t => {
    const s = await t.get(ref), old = s.exists() ? s.data() : { due: 0, paid: 0 };
    const r = { uid: m.id, name: m.name, month, due: due ?? old.due, paid: old.paid + pay, date: today() };
    if (r.paid < 0 || r.due < 0) throw new Error("Amount cannot be negative.");
    t.set(ref, r);
    if (r.paid > 0) t.set(doc(db, "chandaPublic", id), { name: hide ? "Anonymous" : m.name, month, paid: r.paid }); else t.delete(doc(db, "chandaPublic", id));
    t.set(doc(db, "stats", "chanda"), { collected: increment(pay), outstanding: increment(owed(r) - owed(old)) }, { merge: true });
  });
}
async function chandaPage() {
  if (!["superadmin", "chairman", "treasurer"].includes(state.admin.role)) return noAccess();
  const members = (await getDocs(collection(db, "users"))).docs.map(d => ({ id: d.id, ...d.data() })).filter(m => m.active);
  adminShell("Monthly Chanda", `<form class="card" id="ch"><label class="fld"><span>Member</span><select id="cm">${members.map(m => `<option value="${m.id}">${esc(m.name)} ${esc(m.mobile)}</option>`).join("")}</select></label>
    <label class="fld"><span>Month</span><input type="month" id="mo" value="${today().slice(0, 7)}" required></label><label class="fld"><span>Monthly amount</span><input type="number" id="du" min="0" required></label>
    <label class="fld"><span>Paid now</span><input type="number" id="pa" value="0" required></label><label class="fld chk"><span>Hide name from public</span><input type="checkbox" id="hi"></label>
    <button class="btn">Save</button> <button type="button" class="btn ghost" id="all">Set this amount for all members</button></form><div class="card" id="cl" style="margin-top:14px"></div>`, "chanda");
  const month = () => $("#mo").value, due = () => Number($("#du").value);
  const run = async fn => { try { if (!month() || !$("#du").value) throw new Error("Enter month and amount."); await fn(); toast("Saved successfully."); } catch (x) { toast(authErr(x), 1); } };
  $("#ch").onsubmit = e => { e.preventDefault(); const m = members.find(x => x.id === $("#cm").value); if (m) run(() => saveChanda(m, month(), due(), Number($("#pa").value), $("#hi").checked)).then(() => $("#pa").value = 0); };
  $("#all").onclick = () => run(async () => { if (!confirm("Set this amount for all members?")) return; for (const m of members) { const s = await getDoc(doc(db, "chanda", m.id + "_" + month())); if (!s.exists()) await saveChanda(m, month(), due(), 0); } });
  watch(collection(db, "chanda"), l => { $("#cl").innerHTML = `<h3>All members</h3>` + tbl(["Month", "Name", "Paid", "Due", ""], byMonth(l).map(r => [r.month, esc(r.name), money(r.paid), money(owed(r)), r.paid ? `<button class="btn sm gold" data-id="${r.id}">Receipt</button>` : ""]));
    $("#cl").onclick = e => { const r = l.find(x => x.id === e.target.dataset.id); if (r) chandaReceipt(r).catch(x => toast(x.message, 1)); }; });
}
