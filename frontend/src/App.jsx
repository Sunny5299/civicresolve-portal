import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  LogOut,
  MapPin,
  PlusCircle,
  Search,
  ShieldCheck,
  Star,
  User,
} from "lucide-react";
import {
  changePassword,
  fetchCategories,
  fetchComplaints,
  fetchProfile,
  loginUser,
  logoutUser,
  registerUser,
  reopenComplaint,
  submitComplaint,
  submitFeedback,
  trackComplaint,
  updateComplaintStatus,
  updateProfile,
} from "./services/api";

const STATUS_STEPS = ["SUBMITTED", "UNDER_REVIEW", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"];

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("dashboard"); // dashboard | submit | track | profile | auth
  const [categories, setCategories] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("");
  const [activeTicket, setActiveTicket] = useState(null);
  const [trackCode, setTrackCode] = useState("");
  const [banner, setBanner] = useState({ type: "", text: "" });

  // Auth form state
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    username: "",
    password: "",
    email: "",
    phone: "",
    first_name: "",
    last_name: "",
    address: "",
    father_name: "",
  });

  // Complaint submission state
  const [form, setForm] = useState({
    guest_name: "",
    guest_contact: "",
    category: "",
    sub_category: "",
    title: "",
    description: "",
    location: "",
    priority: "MEDIUM",
  });
  const [files, setFiles] = useState([]);

  const showBanner = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner({ type: "", text: "" }), 5000);
  };

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) {
          setForm((prev) => ({
            ...prev,
            category: String(cats[0].id),
            sub_category: cats[0].subcategories[0] ? String(cats[0].subcategories[0].id) : "",
          }));
        }
      })
      .catch(() => {});

    if (localStorage.getItem("access_token")) {
      fetchProfile()
        .then((u) => {
          setUser(u);
          return fetchComplaints();
        })
        .then(setComplaints)
        .catch(() => logoutUser());
    }
  }, []);

  const refreshComplaints = async (categoryId = selectedCategoryFilter) => {
    if (!localStorage.getItem("access_token")) return;
    const data = await fetchComplaints(categoryId);
    setComplaints(data);
  };

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => String(c.id) === String(form.category)),
    [categories, form.category]
  );

  const categoryCounts = useMemo(() => {
    const counts = {};
    complaints.forEach((c) => {
      counts[c.category] = (counts[c.category] || 0) + 1;
    });
    return counts;
  }, [complaints]);

  const handleCategoryCardClick = async (categoryId) => {
    const nextFilter = String(selectedCategoryFilter) === String(categoryId) ? "" : String(categoryId);
    setSelectedCategoryFilter(nextFilter);
    await refreshComplaints(nextFilter);
    const el = document.getElementById("complaints-list-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      if (authMode === "signup") {
        await registerUser(authForm);
      }
      const profile = await loginUser(authForm.username, authForm.password);
      setUser(profile);
      const list = await fetchComplaints();
      setComplaints(list);
      setView("dashboard");
      showBanner("success", `Welcome back, ${profile.first_name || profile.username}!`);
    } catch (err) {
      showBanner("error", err.message);
    }
  };

  const handleComplaintSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        category: Number(form.category),
        sub_category: Number(form.sub_category),
      };
      const created = await submitComplaint(payload, files);
      setActiveTicket(created);
      setFiles([]);
      setView("track");
      showBanner("success", `Complaint registered! Ticket ID: ${created.ticket_id}`);
      if (user) await refreshComplaints();
    } catch (err) {
      showBanner("error", err.message);
    }
  };

  const handleTrackLookup = async (e) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    try {
      const ticket = await trackComplaint(trackCode.trim());
      setActiveTicket(ticket);
    } catch (err) {
      showBanner("error", err.message);
    }
  };

  const handleStatusChange = async (ticketIdPk, nextStatus) => {
    try {
      const updated = await updateComplaintStatus(ticketIdPk, nextStatus, `Moved to ${nextStatus}`);
      setActiveTicket(updated);
      await refreshComplaints();
      showBanner("success", `Status updated to ${nextStatus}`);
    } catch (err) {
      showBanner("error", err.message);
    }
  };

  const isStaff = user && user.role !== "CITIZEN";

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="bg-slate-900 text-white sticky top-0 z-30 shadow">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView("dashboard")}>
            <ShieldCheck className="w-7 h-7 text-emerald-400" />
            <div>
              <h1 className="font-bold text-lg leading-tight">CivicResolve</h1>
              <p className="text-xs text-slate-400">Online Complaint Registration Portal</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-2 text-sm">
            <button
              onClick={() => setView("dashboard")}
              className={`px-3 py-1.5 rounded-lg ${view === "dashboard" ? "bg-emerald-600" : "hover:bg-slate-800"}`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setView("submit")}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${
                view === "submit" ? "bg-emerald-600" : "hover:bg-slate-800"
              }`}
            >
              <PlusCircle className="w-4 h-4" /> Lodge Complaint
            </button>
            <button
              onClick={() => setView("track")}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${
                view === "track" ? "bg-emerald-600" : "hover:bg-slate-800"
              }`}
            >
              <Search className="w-4 h-4" /> Track Ticket
            </button>
            {user ? (
              <>
                <button
                  onClick={() => setView("profile")}
                  className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${
                    view === "profile" ? "bg-emerald-600" : "hover:bg-slate-800"
                  }`}
                >
                  <User className="w-4 h-4" /> {user.username} ({user.role})
                </button>
                <button
                  onClick={() => {
                    logoutUser();
                    setUser(null);
                    setComplaints([]);
                    setView("dashboard");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 flex items-center gap-1"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </>
            ) : (
              <button
                onClick={() => setView("auth")}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 font-medium"
              >
                Sign In / Register
              </button>
            )}
          </nav>
        </div>
      </header>

      {banner.text && (
        <div
          className={`max-w-7xl mx-auto w-full px-4 mt-4 ${
            banner.type === "error" ? "text-rose-800" : "text-emerald-800"
          }`}
        >
          <div
            className={`p-3 rounded-lg border flex items-center gap-2 ${
              banner.type === "error" ? "bg-rose-50 border-rose-200" : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span className="text-sm font-medium">{banner.text}</span>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto w-full px-4 py-6 flex-1 space-y-6">
        {/* DASHBOARD VIEW */}
        {view === "dashboard" && (
          <>
            <section className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <span className="text-xs uppercase tracking-wider bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full">
                  Citizen & Civic Grievance Redressal
                </span>
                <h2 className="text-2xl md:text-3xl font-bold">
                  Fast, Transparent Issue Resolution with Live SLA Tracking
                </h2>
                <p className="text-slate-300 text-sm">
                  Lodge a complaint as a registered citizen or guest, upload photo/video/PDF evidence, and track every department action in real time.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setView("submit")}
                  className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold rounded-xl"
                >
                  + Submit New Complaint
                </button>
                <button
                  onClick={() => setView("track")}
                  className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl"
                >
                  Track by Ticket ID
                </button>
              </div>
            </section>

            {/* Summary KPIs */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border shadow-sm">
                <p className="text-xs text-slate-500">Total Complaints</p>
                <p className="text-2xl font-bold mt-1">{complaints.length}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border shadow-sm">
                <p className="text-xs text-slate-500">Open / In Progress</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">
                  {complaints.filter((c) => !["RESOLVED", "CLOSED"].includes(c.status)).length}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border shadow-sm">
                <p className="text-xs text-slate-500">Resolved</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  {complaints.filter((c) => c.status === "RESOLVED").length}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl border shadow-sm">
                <p className="text-xs text-slate-500">Closed</p>
                <p className="text-2xl font-bold text-slate-700 mt-1">
                  {complaints.filter((c) => c.status === "CLOSED").length}
                </p>
              </div>
            </section>

            {/* Category Filter Cards with Clickable Counts */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-lg flex items-center gap-2">
                  <Filter className="w-5 h-5 text-indigo-600" /> Filter by Category (Click count to view complaints)
                </h3>
                {selectedCategoryFilter && (
                  <button
                    onClick={() => handleCategoryCardClick(selectedCategoryFilter)}
                    className="text-xs text-indigo-600 hover:underline"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {categories.map((cat) => {
                  const isSelected = String(selectedCategoryFilter) === String(cat.id);
                  const count = categoryCounts[cat.id] || 0;
                  return (
                    <button
                      key={cat.id}
                      onClick={() => handleCategoryCardClick(cat.id)}
                      className={`text-left p-4 rounded-xl border transition ${
                        isSelected
                          ? "bg-indigo-600 text-white border-indigo-600 shadow"
                          : "bg-white hover:border-indigo-400"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs opacity-80">SLA: {cat.sla_hours}h</span>
                        <span
                          className={`text-lg font-bold px-2.5 py-0.5 rounded-full ${
                            isSelected ? "bg-white text-indigo-700" : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {count}
                        </span>
                      </div>
                      <p className="font-semibold mt-2 text-sm">{cat.name}</p>
                      <p className="text-xs opacity-75 mt-0.5">{cat.department_name}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Complaints Drill-Down Table */}
            <section id="complaints-list-section" className="bg-white rounded-xl border shadow-sm overflow-hidden">
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="font-semibold">
                  {isStaff ? "Back-Office Case Queue" : "My Registered Complaints"}
                </h3>
                {!user && (
                  <span className="text-xs text-slate-500">
                    Sign in to view your complaint history or use Track Ticket for guest submissions.
                  </span>
                )}
              </div>
              {complaints.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  {user
                    ? "No complaints match the current filter."
                    : "Sign in (e.g. citizen1 / CitizenPassword123! or admin / AdminPassword123!) to view tickets."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b">
                      <tr>
                        <th className="py-3 px-4">Ticket ID</th>
                        <th className="py-3 px-4">Title</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">SLA Due</th>
                        <th className="py-3 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {complaints.map((c) => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-semibold text-indigo-600">{c.ticket_id}</td>
                          <td className="py-3 px-4">{c.title}</td>
                          <td className="py-3 px-4">{c.category_name}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100">
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {new Date(c.sla_due_at).toLocaleString()}
                            {c.is_sla_breached && (
                              <span className="ml-2 text-rose-600 font-semibold">BREACHED</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              onClick={() => {
                                setActiveTicket(c);
                                setView("track");
                              }}
                              className="text-indigo-600 hover:underline font-medium"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* COMPLAINT SUBMISSION VIEW */}
        {view === "submit" && (
          <section className="max-w-3xl mx-auto bg-white p-6 rounded-2xl border shadow-sm space-y-4">
            <h2 className="text-xl font-bold">
              {user ? "Lodge a New Complaint" : "Guest Quick-Submit (No Account Required)"}
            </h2>
            <form onSubmit={handleComplaintSubmit} className="space-y-4">
              {!user && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border">
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name *</label>
                    <input
                      required
                      value={form.guest_name}
                      onChange={(e) => setForm({ ...form, guest_name: e.target.value })}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Verified Email or Phone *</label>
                    <input
                      required
                      value={form.guest_contact}
                      onChange={(e) => setForm({ ...form, guest_contact: e.target.value })}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Category *</label>
                  <select
                    required
                    value={form.category}
                    onChange={(e) => {
                      const nextCat = categories.find((c) => String(c.id) === e.target.value);
                      setForm({
                        ...form,
                        category: e.target.value,
                        sub_category: nextCat?.subcategories?.[0] ? String(nextCat.subcategories[0].id) : "",
                      });
                    }}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.department_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Sub-Category *</label>
                  <select
                    required
                    value={form.sub_category}
                    onChange={(e) => setForm({ ...form, sub_category: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    {(selectedCategoryObj?.subcategories || []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium mb-1">Subject / Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Incident Location *</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    required
                    placeholder="Street, Landmark, Ward Number"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className="w-full border rounded-lg pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Detailed Description *</label>
                <textarea
                  required
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  Evidence Attachments (JPG, PNG, PDF, MP4, MP3 — Max 25 MB)
                </label>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.pdf,.mp4,.mp3"
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  className="w-full text-sm border rounded-lg p-2"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl"
              >
                Submit Complaint & Generate Ticket ID
              </button>
            </form>
          </section>
        )}

        {/* TRACKING & CASE DETAIL VIEW */}
        {view === "track" && (
          <section className="max-w-4xl mx-auto space-y-6">
            <form onSubmit={handleTrackLookup} className="bg-white p-4 rounded-xl border shadow-sm flex gap-3">
              <input
                placeholder="Enter Ticket ID (e.g. CMP-2026-84920)"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                className="flex-1 border rounded-lg px-3 py-2 text-sm font-mono"
              />
              <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold">
                Track Status
              </button>
            </form>

            {activeTicket && (
              <div className="bg-white p-6 rounded-2xl border shadow-sm space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
                  <div>
                    <span className="font-mono text-sm font-bold text-indigo-600">{activeTicket.ticket_id}</span>
                    <h2 className="text-xl font-bold mt-1">{activeTicket.title}</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {activeTicket.category_name} → {activeTicket.sub_category_name} | Dept:{" "}
                      {activeTicket.department_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {activeTicket.status}
                    </span>
                    <p className="text-xs text-slate-500 mt-2 flex items-center gap-1 justify-end">
                      <Clock className="w-3.5 h-3.5" /> SLA Due:{" "}
                      {new Date(activeTicket.sla_due_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                {/* Progress Timeline */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  {STATUS_STEPS.map((step, idx) => {
                    const currentIdx = STATUS_STEPS.indexOf(activeTicket.status);
                    const done = idx <= currentIdx;
                    return (
                      <div
                        key={step}
                        className={`p-2 rounded-lg text-center text-xs font-medium border ${
                          done ? "bg-emerald-600 text-white border-emerald-600" : "bg-slate-50 text-slate-400"
                        }`}
                      >
                        {step.replace("_", " ")}
                      </div>
                    );
                  })}
                </div>

                <p className="text-sm text-slate-700">{activeTicket.description}</p>

                {/* Staff Controls */}
                {isStaff && (
                  <div className="bg-slate-50 p-4 rounded-xl border space-y-2">
                    <p className="text-xs font-semibold uppercase text-slate-600">Staff Case Controls</p>
                    <div className="flex flex-wrap gap-2">
                      {STATUS_STEPS.map((st) => (
                        <button
                          key={st}
                          onClick={() => handleStatusChange(activeTicket.id, st)}
                          className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-indigo-50 font-medium"
                        >
                          Mark {st}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Post-Resolution Feedback & 7-Day Reopen */}
                {activeTicket.status === "RESOLVED" && !activeTicket.rating && (
                  <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-medium text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5" /> Ticket resolved! Rate your experience:
                    </span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          onClick={async () => {
                            const updated = await submitFeedback(activeTicket.id, star, "Rated via portal");
                            setActiveTicket(updated);
                          }}
                          className="p-1.5 bg-white rounded-lg border hover:bg-amber-50"
                        >
                          <Star className="w-4 h-4 text-amber-500" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTicket.can_reopen && (
                  <button
                    onClick={async () => {
                      const updated = await reopenComplaint(activeTicket.id, "Issue persists after closure");
                      setActiveTicket(updated);
                    }}
                    className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-semibold"
                  >
                    Reopen Closed Ticket (Within 7-Day Window)
                  </button>
                )}

                {/* Audit / Activity Logs */}
                <div className="space-y-2">
                  <h4 className="font-semibold text-sm flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-indigo-600" /> Activity Timeline & Logs
                  </h4>
                  <div className="space-y-2">
                    {(activeTicket.logs || []).map((log) => (
                      <div key={log.id} className="p-3 rounded-lg bg-slate-50 border text-xs flex justify-between">
                        <div>
                          <span className="font-semibold">{log.action_type}</span>: {log.comment}
                          <span className="text-slate-500 ml-2">by {log.actor_name}</span>
                        </div>
                        <span className="text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* AUTH VIEW */}
        {view === "auth" && (
          <section className="max-w-md mx-auto bg-white p-6 rounded-2xl border shadow-sm space-y-4">
            <div className="flex gap-2 border-b pb-3">
              <button
                onClick={() => setAuthMode("login")}
                className={`flex-1 py-1.5 rounded-lg text-sm font-semibold ${
                  authMode === "login" ? "bg-indigo-600 text-white" : "bg-slate-100"
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => setAuthMode("signup")}
                className={`flex-1 py-1.5 rounded-lg text-sm font-semibold ${
                  authMode === "signup" ? "bg-indigo-600 text-white" : "bg-slate-100"
                }`}
              >
                Create Account
              </button>
            </div>
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <input
                required
                placeholder="Username"
                value={authForm.username}
                onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              {authMode === "signup" && (
                <>
                  <input
                    required
                    type="email"
                    placeholder="Email"
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Phone Number"
                    value={authForm.phone}
                    onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </>
              )}
              <input
                required
                type="password"
                placeholder="Password"
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              <button type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-semibold">
                {authMode === "login" ? "Sign In" : "Register & Sign In"}
              </button>
            </form>
          </section>
        )}

        {/* PROFILE VIEW */}
        {view === "profile" && user && (
          <section className="max-w-2xl mx-auto bg-white p-6 rounded-2xl border shadow-sm space-y-4">
            <div className="flex justify-between items-center border-b pb-3">
              <h2 className="text-lg font-bold">Citizen / Staff Profile</h2>
              <span className="font-mono text-xs bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded">
                {user.registration_id}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="text-xs text-slate-500">Email</label>
                <input
                  value={user.email || ""}
                  onChange={(e) => setUser({ ...user, email: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Phone</label>
                <input
                  value={user.phone || ""}
                  onChange={(e) => setUser({ ...user, phone: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Father's Name</label>
                <input
                  value={user.father_name || ""}
                  onChange={(e) => setUser({ ...user, father_name: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Address</label>
                <input
                  value={user.address || ""}
                  onChange={(e) => setUser({ ...user, address: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2"
                />
              </div>
            </div>
            <button
              onClick={async () => {
                const updated = await updateProfile(user);
                setUser(updated);
                showBanner("success", "Profile saved.");
              }}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold"
            >
              Save Profile Changes
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
