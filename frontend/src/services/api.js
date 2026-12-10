const API_BASE = import.meta.env.VITE_API_URL || "/api";

function authHeaders(extra = {}) {
  const token = localStorage.getItem("access_token");
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export async function loginUser(username, password) {
  const res = await fetch(`${API_BASE}/auth/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error("Invalid username or password");
  const data = await res.json();
  localStorage.setItem("access_token", data.access);
  localStorage.setItem("refresh_token", data.refresh);
  return fetchProfile();
}

export async function registerUser(payload) {
  const res = await fetch(`${API_BASE}/auth/register/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(Object.values(err).flat().join(" ") || "Registration failed");
  }
  return res.json();
}

export async function fetchProfile() {
  const res = await fetch(`${API_BASE}/auth/profile/`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Not authenticated");
  return res.json();
}

export async function updateProfile(payload) {
  const res = await fetch(`${API_BASE}/auth/profile/`, {
    method: "PATCH",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Profile update failed");
  return res.json();
}

export async function changePassword(oldPassword, newPassword) {
  const res = await fetch(`${API_BASE}/auth/change-password/`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || "Failed to update password");
  }
  return res.json();
}

export function logoutUser() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}

export async function fetchCategories() {
  const res = await fetch(`${API_BASE}/categories/`);
  if (!res.ok) throw new Error("Failed to load categories");
  return res.json();
}

export async function fetchComplaints(categoryId = "") {
  const query = categoryId ? `?category=${encodeURIComponent(categoryId)}` : "";
  const res = await fetch(`${API_BASE}/complaints/${query}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Failed to fetch complaints");
  return res.json();
}

export async function submitComplaint(payload, files = []) {
  const res = await fetch(`${API_BASE}/complaints/`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(Object.values(err).flat().join(" ") || "Submission failed");
  }
  const created = await res.json();

  for (const file of files) {
    const formData = new FormData();
    formData.append("file", file);
    await fetch(`${API_BASE}/complaints/${created.ticket_id}/attachments/`, {
      method: "POST",
      headers: authHeaders(),
      body: formData,
    });
  }
  return trackComplaint(created.ticket_id);
}

export async function trackComplaint(ticketId) {
  const res = await fetch(`${API_BASE}/complaints/track/${encodeURIComponent(ticketId)}/`);
  if (!res.ok) throw new Error("Ticket not found");
  return res.json();
}

export async function updateComplaintStatus(id, statusValue, comment = "", isInternal = false) {
  const res = await fetch(`${API_BASE}/complaints/${id}/status/`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ status: statusValue, comment, is_internal: isInternal }),
  });
  if (!res.ok) throw new Error("Status update failed");
  return res.json();
}

export async function submitFeedback(id, rating, feedbackComment) {
  const res = await fetch(`${API_BASE}/complaints/${id}/feedback/`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ rating, feedback_comment: feedbackComment }),
  });
  if (!res.ok) throw new Error("Feedback failed");
  return res.json();
}

export async function reopenComplaint(id, reason) {
  const res = await fetch(`${API_BASE}/complaints/${id}/reopen/`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new Error("Reopen failed");
  return res.json();
}
