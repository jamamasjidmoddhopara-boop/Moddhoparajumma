// Central configuration: roles, prayers and every admin module (table + form + PDF are generated from this).
export const NAME = "MODDHO PARA JAMA MASJID";
export const CUR = "₹";          // symbol shown on screen  (change to ৳ for Bangladesh)
export const CUR_PDF = "Rs.";    // PDF fonts can't draw ₹/৳, so a text code is used (e.g. "BDT")
export const ROLES = { superadmin: "Super Admin", chairman: "Chairman", treasurer: "Treasurer", secretary: "Secretary", imam: "Imam" };
export const PRAYERS = [["fajr", "Fajr"], ["zuhr", "Zuhr"], ["asr", "Asr"], ["maghrib", "Maghrib"], ["isha", "Isha"]];

const FIN = ["superadmin", "chairman", "treasurer"], MG = ["superadmin", "chairman", "secretary"],
  REL = ["superadmin", "chairman", "imam"], ED = ["superadmin", "chairman", "secretary", "imam"],
  ST = ["superadmin", "chairman", "treasurer", "secretary"];
const f = (n, l, t = "text", x = {}) => ({ n, l, t, ...x });
const today = "today";

export const MODULES = [
  { k: "donations", t: "Donations", g: "Finance", roles: FIN, fin: "don", noEdit: true, receipt: true, fields: [
    f("donor", "Donor name", "text", { r: 1 }), f("mobile", "Mobile"), f("type", "Donation type", "select", { o: ["General", "Zakat", "Sadaqah", "Jumu'ah", "Ramadan"] }),
    f("amount", "Amount", "number", { r: 1 }), f("date", "Date", "date", { r: 1, def: today }), f("anonymous", "Anonymous donation", "checkbox"), f("note", "Note")] },
  { k: "expenses", t: "Expenses", g: "Finance", roles: FIN, fin: "exp", noEdit: true, fields: [
    f("category", "Category", "select", { o: ["Electricity bill", "Water bill", "Imam salary", "Muezzin salary", "Cleaning", "Maintenance", "Construction", "Other"] }),
    f("amount", "Amount", "number", { r: 1 }), f("date", "Date", "date", { r: 1, def: today }), f("payee", "Paid to"), f("note", "Note")] },
  { k: "users", t: "Members", g: "People", roles: MG, noAdd: true, fields: [
    f("name", "Full name", "text", { r: 1 }), f("mobile", "Mobile", "text", { ro: 1 }), f("address", "Address"), f("active", "Account active", "checkbox", { def: true })] },
  { k: "staff", t: "Staff & Committee", g: "People", roles: ST, fields: [
    f("name", "Name", "text", { r: 1 }), f("position", "Position", "select", { o: ["Imam", "Muezzin", "Chairman", "Treasurer", "Secretary", "Committee Member", "Cleaner", "Other"] }),
    f("mobile", "Mobile"), f("salary", "Monthly salary", "number"), f("joined", "Joined on", "date"), f("status", "Status", "select", { o: ["Active", "Inactive"] })] },
  { k: "staffAttendance", t: "Staff Attendance", g: "People", roles: ST, fields: [
    f("staff", "Staff name", "text", { r: 1 }), f("date", "Date", "date", { r: 1, def: today }), f("status", "Status", "select", { o: ["Present", "Absent", "Leave"] })] },
  { k: "students", t: "Madrasah Students", g: "Madrasah", roles: ED, fields: [
    f("name", "Student name", "text", { r: 1 }), f("guardian", "Guardian"), f("mobile", "Mobile"), f("class", "Class"),
    f("program", "Program", "select", { o: ["Maktab", "Nazera Quran", "Hifz", "Islamic Studies", "Other"] }), f("admitted", "Admission date", "date", { def: today })] },
  { k: "teachers", t: "Madrasah Teachers", g: "Madrasah", roles: ED, fields: [
    f("name", "Teacher name", "text", { r: 1 }), f("mobile", "Mobile"), f("subject", "Subject"), f("salary", "Monthly salary", "number")] },
  { k: "classes", t: "Classes & Quran Programs", g: "Madrasah", roles: ED, fields: [
    f("name", "Class / program", "text", { r: 1 }), f("teacher", "Teacher"), f("schedule", "Schedule (days & time)"), f("notes", "Notes")] },
  { k: "attendance", t: "Student Attendance", g: "Madrasah", roles: ED, fields: [
    f("date", "Date", "date", { r: 1, def: today }), f("class", "Class"), f("student", "Student name", "text", { r: 1 }), f("status", "Status", "select", { o: ["Present", "Absent", "Leave"] })] },
  { k: "results", t: "Examination Results", g: "Madrasah", roles: ED, fields: [
    f("student", "Student", "text", { r: 1 }), f("class", "Class"), f("exam", "Exam", "text", { r: 1 }), f("subject", "Subject"), f("marks", "Marks obtained", "number"), f("total", "Total marks", "number")] },
  { k: "announcements", t: "Announcements", g: "Community", roles: MG, fields: [
    f("title", "Title", "text", { r: 1 }), f("category", "Category", "select", { o: ["Notice", "Ramadan", "Eid-ul-Fitr", "Eid-ul-Adha", "Urgent"] }),
    f("date", "Date", "date", { def: today }), f("published", "Status", "select", { o: ["Published", "Draft"] }), f("body", "Details", "textarea", { r: 1 })] },
  { k: "events", t: "Events & Eid", g: "Community", roles: REL, fields: [
    f("title", "Title", "text", { r: 1 }), f("type", "Type", "select", { o: ["Islamic Lecture", "Quran Competition", "Religious Gathering", "Educational Program", "Eid-ul-Fitr Prayer", "Eid-ul-Adha", "Other"] }),
    f("date", "Date", "date", { r: 1 }), f("time", "Time", "time"), f("venue", "Venue"), f("description", "Description", "textarea")] },
  { k: "ramadan", t: "Ramadan Timetable", g: "Community", roles: REL, fields: [
    f("date", "Date", "date", { r: 1 }), f("day", "Ramadan day #", "number"), f("sehri", "Sehri ends", "time"), f("iftar", "Iftar", "time"), f("taraweeh", "Taraweeh", "time")] },
  { k: "janazah", t: "Janazah", g: "Community", roles: ED, fields: [
    f("deceased", "Deceased person's name", "text", { r: 1 }), f("date", "Prayer date", "date", { r: 1, def: today }), f("time", "Prayer time", "time", { r: 1 }), f("location", "Location", "text", { r: 1 }), f("note", "Note")] },
  { k: "nikah", t: "Nikah Records (private)", g: "Records", roles: ED, fields: [
    f("groom", "Groom", "text", { r: 1 }), f("bride", "Bride", "text", { r: 1 }), f("date", "Nikah date", "date", { r: 1 }), f("qazi", "Qazi / Imam"),
    f("witnesses", "Witnesses"), f("mahr", "Mahr"), f("regNo", "Register no."), f("note", "Notes", "textarea")] },
  { k: "messages", t: "Contact Messages", g: "Records", roles: MG, noAdd: true, noEdit: true, fields: [
    f("name", "Name"), f("mobile", "Mobile"), f("subject", "Subject"), f("message", "Message", "textarea")] },
  { k: "requests", t: "Maintenance Requests", g: "Records", roles: MG, noAdd: true, fields: [
    f("name", "Requested by", "text", { ro: 1 }), f("mobile", "Mobile", "text", { ro: 1 }), f("title", "Issue", "text", { ro: 1 }), f("details", "Details", "textarea", { ro: 1 }),
    f("status", "Status", "select", { o: ["Pending", "In progress", "Done"] })] },
];
