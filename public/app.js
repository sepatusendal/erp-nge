/* =============================================
   NUFA ERP — Frontend App
   ============================================= */

const API = "";

// ============ UTILITIES ============
const $ = (id) => document.getElementById(id);
const fmt = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(n || 0);
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "-";
const fmtShort = (d) =>
  d
    ? new Date(d).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
      })
    : "-";

async function api(path, options = {}) {
  try {
    const res = await fetch(API + path, {
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      ...options,
    });
    if (res.status === 401) {
      showLoginScreen();
      throw new Error("Sesi habis, silakan login kembali");
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error(`Server error (${res.status}): endpoint tidak ditemukan atau server crash`);
    }
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Error");
    return data;
  } catch (err) {
    toast(err.message, "error");
    throw err;
  }
}

function toast(msg, type = "default") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function showModal(title, body, width = 560) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = body;
  $("modal").style.maxWidth = width + "px";
  $("modalOverlay").classList.add("open");
}

function closeModal() {
  $("modalOverlay").classList.remove("open");
}

function loading() {
  return `<div class="loading"><div class="spinner"></div> Memuat data...</div>`;
}

function emptyState(msg = "Belum ada data") {
  return `<div class="empty-state"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><p>${msg}</p></div>`;
}

const statusBadge = {
  active: '<span class="badge badge-green">Aktif</span>',
  inactive: '<span class="badge badge-gray">Nonaktif</span>',
  graduated: '<span class="badge badge-blue">Lulus</span>',
  suspended: '<span class="badge badge-red">Diberhentikan</span>',
  upcoming: '<span class="badge badge-blue">Upcoming</span>',
  ongoing: '<span class="badge badge-green">Berlangsung</span>',
  completed: '<span class="badge badge-gray">Selesai</span>',
  cancelled: '<span class="badge badge-red">Dibatalkan</span>',
  unpaid: '<span class="badge badge-red">Belum Bayar</span>',
  partial: '<span class="badge badge-yellow">Bayar Sebagian</span>',
  paid: '<span class="badge badge-green">Lunas</span>',
  refunded: '<span class="badge badge-purple">Refund</span>',
  enrolled: '<span class="badge badge-blue">Terdaftar</span>',
  dropped: '<span class="badge badge-red">Drop</span>',
  resigned: '<span class="badge badge-yellow">Resign</span>',
  terminated: '<span class="badge badge-red">Terminated</span>',
};

const programTypeBadge = {
  immersion: '<span class="badge badge-blue">Immersion</span>',
  ecamp: '<span class="badge badge-purple">eCamp</span>',
  ecourse: '<span class="badge badge-green">eCourse</span>',
  development: '<span class="badge badge-yellow">Development</span>',
  other: '<span class="badge badge-gray">Lainnya</span>',
};

// Status peserta MENGIKUTI KELAS (enrollment) — ikut siklus hidup kelas:
// enrolled = kelas masih upcoming/ongoing -> "Aktif"
// completed = kelas sudah selesai -> "Lulus"
const enrollmentStatusBadge = {
  enrolled: '<span class="badge badge-green">Aktif</span>',
  completed: '<span class="badge badge-blue">Lulus</span>',
  dropped: '<span class="badge badge-red">Drop</span>',
  waitlist: '<span class="badge badge-yellow">Waitlist</span>',
};

// ============ AUTH ============
let currentUser = null;

function initials(name) {
  if (!name) return "IT";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function showLoginScreen() {
  currentUser = null;
  $("appLayout").style.display = "none";
  $("loginScreen").style.display = "flex";
  $("loginError").classList.remove("show");
  const form = $("loginForm");
  if (form) form.reset();
}

// Menu yang boleh dilihat tiap role. "dashboard" & "settings" selalu boleh semua role.
const ROLE_MENU = {
  admin: ["dashboard", "students", "programs", "finance", "hr", "settings"],
  staff: ["dashboard", "students", "programs", "settings"],
  finance: ["dashboard", "finance", "settings"],
};

function applyRoleMenu(role) {
  const allowed = ROLE_MENU[role] || ROLE_MENU.staff;
  document.querySelectorAll(".nav-item").forEach((el) => {
    const page = el.dataset.page;
    el.style.display = allowed.includes(page) ? "" : "none";
  });
  // Kalau halaman yang sedang aktif tidak boleh diakses role ini, lempar ke dashboard
  if (!allowed.includes(currentPage)) currentPage = "dashboard";
}

const ROLE_LABEL = {
  admin: "Administrator",
  staff: "Staff",
  finance: "Finance",
};

function showApp(user) {
  currentUser = user;
  $("loginScreen").style.display = "none";
  $("appLayout").style.display = "flex";
  $("sidebarUserName").textContent = user.full_name || user.username;
  $("sidebarUserAvatar").textContent = initials(
    user.full_name || user.username,
  );
  const roleLabelEl = document.querySelector(".user-role");
  if (roleLabelEl) roleLabelEl.textContent = ROLE_LABEL[user.role] || user.role;
  applyRoleMenu(user.role);
  navigate(currentPage || "dashboard");
}

async function checkSession() {
  try {
    const res = await fetch(API + "/api/auth/me", { credentials: "include" });
    if (!res.ok) {
      showLoginScreen();
      return;
    }
    const data = await res.json();
    if (data.success) showApp(data.data);
    else showLoginScreen();
  } catch (err) {
    showLoginScreen();
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const username = $("loginUsername").value.trim();
  const password = $("loginPassword").value;
  const errEl = $("loginError");
  errEl.classList.remove("show");
  const btn = $("loginSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Memproses...";
  try {
    const res = await fetch(API + "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!data.success) {
      errEl.textContent = data.error || "Login gagal";
      errEl.classList.add("show");
      return;
    }
    showApp(data.data);
  } catch (err) {
    errEl.textContent = "Tidak dapat terhubung ke server";
    errEl.classList.add("show");
  } finally {
    btn.disabled = false;
    btn.textContent = "Masuk";
  }
}

async function handleLogout() {
  if (!confirm("Keluar dari akun ini?")) return;
  try {
    await fetch(API + "/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch (err) {
    // ignore network error on logout, still show login screen
  }
  showLoginScreen();
}

// ============ ROUTER ============
let currentPage = "dashboard";

function navigate(page) {
  currentPage = page;
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.page === page);
  });
  renderPage(page);
}

function renderPage(page) {
  // Guard sisi klien — backend tetap jadi penjaga utama, ini cuma supaya UX rapi
  // (mencegah render halaman yang requestnya bakal di-403 backend)
  if (currentUser) {
    const allowed = ROLE_MENU[currentUser.role] || ROLE_MENU.staff;
    if (!allowed.includes(page)) {
      toast("Anda tidak memiliki akses ke menu ini", "error");
      page = "dashboard";
      currentPage = "dashboard";
      document.querySelectorAll(".nav-item").forEach((el) => {
        el.classList.toggle("active", el.dataset.page === "dashboard");
      });
    }
  }
  const content = $("page-content");
  content.innerHTML = loading();
  switch (page) {
    case "dashboard":
      renderDashboard();
      break;
    case "students":
      renderStudents();
      break;
    case "programs":
      renderPrograms();
      break;
    case "finance":
      renderFinance();
      break;
    case "hr":
      renderHR();
      break;
    case "settings":
      renderSettings();
      break;
  }
}

// ============ DASHBOARD ============
async function renderDashboard() {
  const { data } = await api("/api/dashboard");
  const { stats, recentStudents, recentInvoices, upcomingClasses } = data;

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Dashboard</div>
          <div class="page-subtitle">${new Date().toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</div>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="welcome-banner">
        <h2>Selamat Datang di Nufa ERP 👋</h2>
        <p>Kelola peserta, program, keuangan, dan SDM dari satu tempat.</p>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">Total Peserta Aktif</div><div class="stat-value blue">${stats.totalStudents}</div><div class="stat-sub">Peserta terdaftar</div></div>
        <div class="stat-card"><div class="stat-label">Program Aktif</div><div class="stat-value purple">${stats.totalPrograms}</div><div class="stat-sub">Program tersedia</div></div>
        <div class="stat-card"><div class="stat-label">Kelas Berjalan</div><div class="stat-value green">${stats.activeClasses}</div><div class="stat-sub">Dari ${stats.totalEnrollments} total enrollments</div></div>
        <div class="stat-card"><div class="stat-label">Total Revenue</div><div class="stat-value green">${fmt(stats.totalRevenue)}</div><div class="stat-sub">Pembayaran diterima</div></div>
        <div class="stat-card"><div class="stat-label">Tagihan Belum Lunas</div><div class="stat-value red">${fmt(stats.unpaidAmount)}</div><div class="stat-sub">${stats.unpaidCount} invoice</div></div>
        <div class="stat-card"><div class="stat-label">Staff Aktif</div><div class="stat-value">${stats.activeStaff}</div><div class="stat-sub">Karyawan aktif</div></div>
      </div>

      <div class="grid-2 gap-12" style="gap:16px">
        <div class="table-card">
          <div class="table-card-header">
            <span class="table-card-title">Peserta Terbaru</span>
            <button class="btn btn-sm btn-secondary" onclick="navigate('students')">Lihat Semua</button>
          </div>
          <div class="table-wrapper">
            <table>
              <thead><tr><th>Nama</th><th>Status</th><th>Bergabung</th></tr></thead>
              <tbody>
                ${
                  recentStudents
                    .map(
                      (s) => `<tr>
                  <td><div class="fw-600">${s.full_name}</div><div class="text-muted">${s.email}</div></td>
                  <td>${statusBadge[s.status] || ""}</td>
                  <td>${fmtDate(s.joined_date || s.created_at)}</td>
                </tr>`,
                    )
                    .join("") || `<tr><td colspan="3">${emptyState()}</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="table-card">
          <div class="table-card-header">
            <span class="table-card-title">Invoice Terbaru</span>
            <button class="btn btn-sm btn-secondary" onclick="navigate('finance')">Lihat Semua</button>
          </div>
          <div class="table-wrapper">
            <table>
              <thead><tr><th>No. Invoice</th><th>Peserta</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                ${
                  recentInvoices
                    .map(
                      (i) => `<tr>
                  <td class="text-muted">${i.invoice_number}</td>
                  <td>${i.student_name}</td>
                  <td class="fw-600">${fmt(i.total)}</td>
                  <td>${statusBadge[i.status] || ""}</td>
                </tr>`,
                    )
                    .join("") || `<tr><td colspan="4">${emptyState()}</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="table-card mt-16">
        <div class="table-card-header">
          <span class="table-card-title">Kelas Mendatang & Berlangsung</span>
          <button class="btn btn-sm btn-secondary" onclick="navigate('programs')">Lihat Semua</button>
        </div>
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Program</th><th>Batch</th><th>Mulai</th><th>Lokasi</th></tr></thead>
            <tbody>
              ${
                upcomingClasses
                  .map(
                    (c) => `<tr>
                <td class="fw-600">${c.program_name}</td>
                <td>${c.batch_name}</td>
                <td>${fmtDate(c.start_date)}</td>
                <td><span class="text-muted">${c.location || "-"}</span></td>
              </tr>`,
                  )
                  .join("") || `<tr><td colspan="4">${emptyState()}</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ============ STUDENTS ============
async function renderStudents(search = "", status = "") {
  let url = "/api/students?";
  if (search) url += `search=${encodeURIComponent(search)}&`;
  if (status) url += `status=${status}`;
  const { data } = await api(url);

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Peserta Didik</div>
          <div class="page-subtitle">${data.length} peserta ditemukan</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary" onclick="window.open('/api/export/students.xlsx','_blank')">⭳ Export Excel</button>
          <button class="btn btn-secondary" onclick="showImportStudents()">⭱ Import CSV</button>
          <button class="btn btn-primary" onclick="showStudentForm()">+ Tambah Peserta</button>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="toolbar">
        <div class="search-input">
          <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Cari nama, email, no. HP..." id="studentSearch" value="${search}" oninput="_debouncedStudentSearch(this.value, document.getElementById('studentStatus').value)" />
        </div>
        <select class="filter-select" id="studentStatus" onchange="renderStudents(document.getElementById('studentSearch').value, this.value)">
          <option value="">Semua Status</option>
          <option value="active" ${status === "active" ? "selected" : ""}>Aktif</option>
          <option value="inactive" ${status === "inactive" ? "selected" : ""}>Nonaktif</option>
          <option value="graduated" ${status === "graduated" ? "selected" : ""}>Lulus</option>
          <option value="suspended" ${status === "suspended" ? "selected" : ""}>Diberhentikan</option>
        </select>
      </div>
      <div class="table-card">
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Nama Peserta</th><th>Email</th><th>Asal Sekolah/Institusi</th><th>No. HP</th><th>Enrollment</th><th>Status</th><th>Bergabung</th><th></th></tr></thead>
            <tbody>
              ${
                data
                  .map(
                    (s) => `<tr>
                <td><div class="fw-600">${s.full_name}</div></td>
                <td class="text-muted">${s.email}</td>
                <td class="text-muted">${s.origin_school || "-"}</td>
                <td class="text-muted">${s.phone || "-"}</td>
                <td><span class="badge badge-blue">${s.total_enrollments} program</span></td>
                <td>${statusBadge[s.status] || ""}</td>
                <td class="text-muted">${fmtDate(s.joined_date)}</td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="action-btn" onclick="viewStudent('${s.id}')" title="Detail"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>
                    <button class="action-btn" onclick="showStudentForm('${s.id}')" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                    ${currentUser?.role === "admin" ? `<button class="action-btn danger" onclick="deleteStudent('${s.id}', '${s.full_name}')" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ""}
                  </div>
                </td>
              </tr>`,
                  )
                  .join("") ||
                `<tr><td colspan="8">${emptyState("Belum ada peserta didik")}</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function viewStudent(id) {
  const { data } = await api(`/api/students/${id}`);
  showModal(
    `Detail: ${data.full_name}`,
    `
    <div class="section">
      <div class="section-title">Informasi Pribadi</div>
      <div class="form-grid">
        <div class="form-group"><label>Nama Lengkap</label><div class="fw-600">${data.full_name}</div></div>
        <div class="form-group"><label>Email</label><div>${data.email}</div></div>
        <div class="form-group"><label>No. HP</label><div>${data.phone || "-"}</div></div>
        <div class="form-group"><label>Asal Sekolah/Institusi</label><div>${data.origin_school || "-"}</div></div>
        <div class="form-group"><label>Tanggal Lahir</label><div>${fmtDate(data.birth_date)}</div></div>
        <div class="form-group span-2"><label>Alamat</label><div>${data.address || "-"}</div></div>
        <div class="form-group"><label>Kontak Darurat</label><div>${data.emergency_contact || "-"}</div></div>
        <div class="form-group"><label>HP Darurat</label><div>${data.emergency_phone || "-"}</div></div>
        <div class="form-group"><label>Status</label>${statusBadge[data.status] || ""}</div>
        <div class="form-group"><label>Bergabung</label><div>${fmtDate(data.joined_date)}</div></div>
      </div>
    </div>
    ${
      data.enrollments.length
        ? `
    <div class="section">
      <div class="section-title">Riwayat Program (${data.enrollments.length})</div>
      ${data.enrollments
        .map(
          (e) => `
        <div style="padding:10px;border:1px solid var(--border);border-radius:6px;margin-bottom:8px">
          <div class="flex-between">
            <div>
              <div class="fw-600">${e.program_name}</div>
              <div class="text-muted">${e.batch_name} · ${e.location || "-"}</div>
            </div>
            ${enrollmentStatusBadge[e.status] || ""}
          </div>
          <div class="text-muted" style="margin-top:4px;font-size:12px">${fmtDate(e.start_date)} — ${fmtDate(e.end_date)}</div>
        </div>`,
        )
        .join("")}
    </div>`
        : ""
    }
    ${
      data.invoices.length
        ? `
    <div class="section">
      <div class="section-title">Invoice (${data.invoices.length})</div>
      ${data.invoices
        .map(
          (i) => `
        <div class="flex-between" style="padding:8px 0;border-bottom:1px solid var(--border)">
          <div><div class="text-muted" style="font-size:12px">${i.invoice_number}</div><div>${fmt(i.total)}</div></div>
          ${statusBadge[i.status] || ""}
        </div>`,
        )
        .join("")}
    </div>`
        : ""
    }
    <div style="text-align:right;margin-top:16px">
      <button class="btn btn-primary" onclick="showStudentForm('${data.id}');closeModal()">Edit Peserta</button>
    </div>
  `,
    640,
  );
}

async function showStudentForm(id = null) {
  let student = {
    full_name: "",
    email: "",
    phone: "",
    birth_date: "",
    address: "",
    emergency_contact: "",
    emergency_phone: "",
    origin_school: "",
    status: "active",
    notes: "",
  };
  if (id) {
    const { data } = await api(`/api/students/${id}`);
    student = data;
  }
  showModal(
    id ? "Edit Peserta" : "Tambah Peserta Baru",
    `
    <div class="form-grid">
      <div class="form-group"><label>Nama Lengkap *</label><input class="form-input" id="f_name" value="${student.full_name}" placeholder="Nama lengkap" /></div>
      <div class="form-group"><label>Email *</label><input class="form-input" id="f_email" type="email" value="${student.email}" placeholder="email@contoh.com" /></div>
      <div class="form-group"><label>No. HP</label><input class="form-input" id="f_phone" value="${student.phone || ""}" placeholder="08xxx" /></div>
      <div class="form-group"><label>Asal Sekolah/Institusi</label><input class="form-input" id="f_school" value="${student.origin_school || ""}" placeholder="cth: SMA Negeri 1 Bandung" /></div>
      <div class="form-group"><label>Tanggal Lahir</label><input class="form-input" id="f_birth" type="date" value="${student.birth_date || ""}" /></div>
      <div class="form-group span-2"><label>Alamat</label><textarea class="form-input" id="f_address" placeholder="Alamat lengkap">${student.address || ""}</textarea></div>
      <div class="form-group"><label>Kontak Darurat</label><input class="form-input" id="f_ec" value="${student.emergency_contact || ""}" placeholder="Nama kontak darurat" /></div>
      <div class="form-group"><label>HP Darurat</label><input class="form-input" id="f_ep" value="${student.emergency_phone || ""}" placeholder="08xxx" /></div>
      ${id ? `<div class="form-group"><label>Status</label><select class="form-input" id="f_status"><option value="active" ${student.status === "active" ? "selected" : ""}>Aktif</option><option value="inactive" ${student.status === "inactive" ? "selected" : ""}>Nonaktif</option><option value="graduated" ${student.status === "graduated" ? "selected" : ""}>Lulus</option><option value="suspended" ${student.status === "suspended" ? "selected" : ""}>Diberhentikan</option></select></div>` : "<div></div>"}
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="f_notes" placeholder="Catatan tambahan...">${student.notes || ""}</textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveStudent('${id || ""}')">Simpan</button>
    </div>
  `,
  );
}

async function saveStudent(id) {
  const body = {
    full_name: $("f_name").value.trim(),
    email: $("f_email").value.trim(),
    phone: $("f_phone").value.trim(),
    birth_date: $("f_birth").value,
    address: $("f_address").value.trim(),
    emergency_contact: $("f_ec").value.trim(),
    emergency_phone: $("f_ep").value.trim(),
    origin_school: $("f_school").value.trim(),
    status: id ? $("f_status").value : "active",
    notes: $("f_notes").value.trim(),
  };
  if (!body.full_name || !body.email)
    return toast("Nama dan email wajib diisi", "error");
  if (id)
    await api(`/api/students/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  else
    await api("/api/students", { method: "POST", body: JSON.stringify(body) });
  toast(
    id ? "Peserta berhasil diperbarui" : "Peserta berhasil ditambahkan",
    "success",
  );
  closeModal();
  renderStudents();
}

async function deleteStudent(id, name) {
  if (
    !confirm(`Hapus peserta "${name}"? Data yang terkait juga akan terhapus.`)
  )
    return;
  await api(`/api/students/${id}`, { method: "DELETE" });
  toast("Peserta berhasil dihapus", "success");
  renderStudents();
}

function showImportStudents() {
  showModal(
    "Import Peserta dari CSV",
    `
    <div class="form-group">
      <label>File CSV</label>
      <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px">
        Format kolom: <code>full_name, email, phone, birth_date (YYYY-MM-DD), address, origin_school, notes</code><br/>
        Baris pertama harus header. Email yang sudah terdaftar akan dilewati.
      </p>
      <input type="file" id="import_csv_file" accept=".csv" class="form-input" />
    </div>
    <div id="import_preview" style="margin-top:8px;font-size:13px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="doImportStudents()">Import</button>
    </div>
  `,
  );
}

async function doImportStudents() {
  const file = document.getElementById("import_csv_file").files[0];
  if (!file) return toast("Pilih file CSV terlebih dahulu", "error");
  const text = await file.text();
  const lines = text.trim().split("\n");
  if (lines.length < 2)
    return toast("File CSV kosong atau hanya header", "error");

  // Parse header
  const headers = lines[0]
    .split(",")
    .map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());
  const fieldMap = {
    full_name: ["full_name", "nama", "name", "nama lengkap"],
    email: ["email"],
    phone: ["phone", "telepon", "no_hp", "no hp", "hp"],
    birth_date: ["birth_date", "tanggal_lahir", "tgl_lahir"],
    address: ["address", "alamat"],
    origin_school: ["origin_school", "asal sekolah", "sekolah"],
    notes: ["notes", "catatan"],
  };

  function findCol(field) {
    const aliases = fieldMap[field];
    for (const a of aliases) {
      const idx = headers.indexOf(a);
      if (idx >= 0) return idx;
    }
    return -1;
  }

  const colIdx = {};
  for (const f of Object.keys(fieldMap)) colIdx[f] = findCol(f);

  if (colIdx.full_name < 0 || colIdx.email < 0)
    return toast("Kolom 'full_name' dan 'email' wajib ada di CSV", "error");

  const students = [];
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (row.every((c) => !c)) continue;
    const s = {};
    for (const f of Object.keys(fieldMap)) {
      s[f] = colIdx[f] >= 0 ? row[colIdx[f]] || null : null;
    }
    students.push(s);
  }

  const preview = document.getElementById("import_preview");
  if (preview)
    preview.innerHTML = `<span class="text-muted">Memproses ${students.length} baris...</span>`;

  const { data } = await api("/api/students/import", {
    method: "POST",
    body: JSON.stringify({ students }),
  });
  closeModal();
  toast(
    `Import selesai: ${data.success} berhasil, ${data.skipped} dilewati${data.errors.length ? `, ${data.errors.length} error` : ""}`,
    "success",
  );
  renderStudents();
}

// ============ PROGRAMS ============
// ============ PROGRAMS & CLASSES STATE ============
let _progFilters = { search: "", type: "", status: "" };
let _classFilters = { status: "" };

function capacityBar(enrolled, max) {
  const pct = max > 0 ? Math.min(100, Math.round((enrolled / max) * 100)) : 0;
  let cls = "ok";
  if (pct >= 100) cls = "full";
  else if (pct >= 75) cls = "warn";
  return `<div class="capacity-bar-wrap"><div class="capacity-bar-fill ${cls}" style="width:${pct}%"></div></div>`;
}

async function renderPrograms() {
  let qs = new URLSearchParams();
  if (_progFilters.search) qs.set("search", _progFilters.search);
  if (_progFilters.type) qs.set("type", _progFilters.type);
  if (_progFilters.status) qs.set("status", _progFilters.status);
  const { data: programs } = await api(`/api/programs?${qs.toString()}`);

  let cqs = new URLSearchParams();
  if (_classFilters.status) cqs.set("status", _classFilters.status);
  const { data: classes } = await api(
    `/api/programs/classes/all?${cqs.toString()}`,
  );

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Program & Kelas</div>
          <div class="page-subtitle">${programs.length} program, ${classes.length} kelas</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary" onclick="window.open('/api/export/programs.xlsx','_blank')">⭳ Export Excel</button>
          <button class="btn btn-primary" onclick="showProgramForm()">+ Tambah Program</button>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="section">
        <div class="flex-between" style="margin-bottom:8px">
          <div class="section-title" style="margin-bottom:0">Daftar Program</div>
        </div>
        <div class="toolbar">
          <div class="search-input">
            <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" placeholder="Cari nama program..." id="progSearch" value="${_progFilters.search}" oninput="_debouncedProgSearch(this.value)" />
          </div>
          <select class="filter-select" id="progTypeFilter" onchange="_progFilters.type=this.value;renderPrograms()">
            <option value="">Semua Tipe</option>
            ${["immersion", "ecamp", "ecourse", "development", "other"].map((t) => `<option value="${t}" ${_progFilters.type === t ? "selected" : ""}>${t.charAt(0).toUpperCase() + t.slice(1)}</option>`).join("")}
          </select>
          <select class="filter-select" id="progStatusFilter" onchange="_progFilters.status=this.value;renderPrograms()">
            <option value="">Semua Status</option>
            ${["active", "inactive", "draft"].map((s) => `<option value="${s}" ${_progFilters.status === s ? "selected" : ""}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join("")}
          </select>
        </div>
        <div class="table-card">
          <div class="table-wrapper">
            <table>
              <thead><tr><th>Nama Program</th><th>Tipe</th><th>Durasi</th><th>Harga</th><th>Kelas</th><th>Peserta</th><th>Status</th><th></th></tr></thead>
              <tbody>
                ${
                  programs
                    .map(
                      (p) => `<tr>
                  <td><div class="fw-600">${p.name}</div><div class="text-muted">${p.description ? p.description.substring(0, 60) + "..." : ""}</div></td>
                  <td>${programTypeBadge[p.type] || ""}</td>
                  <td class="text-muted">${p.duration_days ? p.duration_days + " hari" : "-"}</td>
                  <td class="fw-600">${fmt(p.price)}</td>
                  <td><span class="badge badge-blue">${p.total_classes}</span></td>
                  <td><span class="badge badge-green">${p.total_enrollments}</span></td>
                  <td>${statusBadge[p.status] || ""}</td>
                  <td>
                    <div style="display:flex;gap:4px">
                      <button class="btn btn-sm btn-secondary" onclick="viewProgram('${p.id}')">Kelas</button>
                      <button class="action-btn" onclick="showProgramForm('${p.id}')" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                      ${currentUser?.role === "admin" ? `<button class="action-btn danger" onclick="deleteProgram('${p.id}', '${p.name.replace(/'/g, "\\'")}')" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ""}
                    </div>
                  </td>
                </tr>`,
                    )
                    .join("") ||
                  `<tr><td colspan="8">${emptyState("Belum ada program yang cocok")}</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="section">
        <div class="flex-between" style="margin-bottom:8px">
          <div class="section-title" style="margin-bottom:0">Semua Kelas / Batch</div>
        </div>
        <div class="toolbar">
          <select class="filter-select" id="classStatusFilter" onchange="_classFilters.status=this.value;renderPrograms()">
            <option value="">Semua Status Kelas</option>
            <option value="upcoming" ${_classFilters.status === "upcoming" ? "selected" : ""}>Upcoming</option>
            <option value="ongoing" ${_classFilters.status === "ongoing" ? "selected" : ""}>Berlangsung</option>
            <option value="completed" ${_classFilters.status === "completed" ? "selected" : ""}>Selesai</option>
            <option value="cancelled" ${_classFilters.status === "cancelled" ? "selected" : ""}>Dibatalkan</option>
          </select>
        </div>
        <div class="table-card">
          <div class="table-wrapper">
            <table>
              <thead><tr><th>Program</th><th>Batch</th><th>Instruktur</th><th>Mulai</th><th>Selesai</th><th>Lokasi</th><th>Kapasitas</th><th>Status</th><th></th></tr></thead>
              <tbody>
                ${
                  classes
                    .map(
                      (c) => `<tr>
                  <td><div class="fw-600">${c.program_name}</div>${programTypeBadge[c.program_type] || ""}</td>
                  <td>${c.batch_name}</td>
                  <td class="text-muted">${c.instructor || "-"}</td>
                  <td class="text-muted">${fmtDate(c.start_date)}</td>
                  <td class="text-muted">${fmtDate(c.end_date)}</td>
                  <td class="text-muted">${c.location || "-"}</td>
                  <td style="min-width:90px">
                    <span class="badge badge-blue">${c.enrolled_count}/${c.max_students}</span>
                    ${capacityBar(c.enrolled_count, c.max_students)}
                  </td>
                  <td>
                    <select class="form-input" style="font-size:12px;padding:4px 6px;height:auto" onchange="quickClassStatus('${c.id}', this.value)">
                      ${["upcoming", "ongoing", "completed", "cancelled"].map((s) => `<option value="${s}" ${c.status === s ? "selected" : ""}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join("")}
                    </select>
                  </td>
                  <td>
                    <div style="display:flex;gap:4px">
                      <button class="btn btn-sm btn-secondary" onclick="showEnrollForm('${c.id}', '${c.batch_name.replace(/'/g, "\\'")}', ${c.program_price || 0})">Peserta</button>
                      <button class="action-btn" onclick="showClassForm('${c.program_id}', '${c.id}')" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                      ${currentUser?.role === "admin" ? `<button class="action-btn danger" onclick="deleteClass('${c.id}', '${c.batch_name.replace(/'/g, "\\'")}')" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ""}
                    </div>
                  </td>
                </tr>`,
                    )
                    .join("") ||
                  `<tr><td colspan="9">${emptyState("Belum ada kelas")}</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

async function viewProgram(id) {
  const { data } = await api(`/api/programs/${id}`);
  showModal(
    `Program: ${data.name}`,
    `
    <div style="margin-bottom:16px">
      <div class="flex-between" style="margin-bottom:12px">
        <div>${programTypeBadge[data.type] || ""} ${statusBadge[data.status] || ""}</div>
        <button class="btn btn-primary btn-sm" onclick="showClassForm('${id}')">+ Tambah Kelas</button>
      </div>
      <div class="form-grid">
        <div class="form-group"><label>Durasi</label><div>${data.duration_days ? data.duration_days + " hari" : "-"}</div></div>
        <div class="form-group"><label>Harga</label><div class="fw-600">${fmt(data.price)}</div></div>
        <div class="form-group"><label>Kapasitas per kelas</label><div>${data.capacity} peserta</div></div>
      </div>
      ${data.description ? `<div class="form-group" style="margin-top:8px"><label>Deskripsi</label><div>${data.description}</div></div>` : ""}
    </div>
    <div class="section-title">Kelas (${data.classes.length})</div>
    ${
      data.classes
        .map(
          (c) => `
      <div style="padding:12px;border:1px solid var(--border);border-radius:6px;margin-bottom:8px">
        <div class="flex-between">
          <div><div class="fw-600">${c.batch_name}</div>
          <div class="text-muted">${fmtDate(c.start_date)} — ${fmtDate(c.end_date)} · ${c.location || "Lokasi TBD"}</div>
          <div class="text-muted">Instruktur: ${c.instructor || "-"}</div>
          </div>
          <div style="text-align:right;min-width:120px">
            ${statusBadge[c.status] || ""}
            <div class="text-muted" style="margin-top:4px;font-size:12px">${c.enrolled_count}/${c.max_students} peserta</div>
            ${capacityBar(c.enrolled_count, c.max_students)}
            <button class="btn btn-sm btn-primary" style="margin-top:6px" onclick="closeModal();showEnrollForm('${c.id}', '${c.batch_name.replace(/'/g, "\\'")}', ${data.price || 0})">Daftarkan Peserta</button>
          </div>
        </div>
      </div>`,
        )
        .join("") || emptyState("Belum ada kelas untuk program ini")
    }
  `,
    580,
  );
}

async function showProgramForm(id = null) {
  let p = {
    name: "",
    type: "immersion",
    description: "",
    duration_days: "",
    price: "",
    capacity: 30,
    status: "active",
  };
  if (id) {
    const { data } = await api(`/api/programs/${id}`);
    p = data;
  }
  showModal(
    id ? "Edit Program" : "Tambah Program Baru",
    `
    <div class="form-grid">
      <div class="form-group span-2"><label>Nama Program *</label><input class="form-input" id="fp_name" value="${p.name}" placeholder="Nama program" /></div>
      <div class="form-group"><label>Tipe *</label>
        <select class="form-input" id="fp_type">
          ${["immersion", "ecamp", "ecourse", "development", "other"].map((t) => `<option value="${t}" ${p.type === t ? "selected" : ""}>${t.charAt(0).toUpperCase() + t.slice(1)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group"><label>Status</label>
        <select class="form-input" id="fp_status">
          ${["active", "inactive", "draft"].map((s) => `<option value="${s}" ${p.status === s ? "selected" : ""}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group"><label>Durasi (hari)</label><input class="form-input" id="fp_dur" type="number" value="${p.duration_days || ""}" placeholder="14" /></div>
      <div class="form-group"><label>Harga (Rp)</label><input class="form-input" id="fp_price" type="number" value="${p.price || ""}" placeholder="2000000" /></div>
      <div class="form-group"><label>Kapasitas per kelas</label><input class="form-input" id="fp_cap" type="number" value="${p.capacity || 30}" /></div>
      <div class="form-group span-2"><label>Deskripsi</label><textarea class="form-input" id="fp_desc" placeholder="Deskripsi program...">${p.description || ""}</textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveProgram('${id || ""}')">Simpan</button>
    </div>
  `,
  );
}

async function saveProgram(id) {
  const body = {
    name: $("fp_name").value.trim(),
    type: $("fp_type").value,
    description: $("fp_desc").value.trim(),
    duration_days: parseInt($("fp_dur").value) || null,
    price: parseFloat($("fp_price").value) || 0,
    capacity: parseInt($("fp_cap").value) || 30,
    status: $("fp_status").value,
  };
  if (!body.name) return toast("Nama program wajib diisi", "error");
  if (id)
    await api(`/api/programs/${id}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  else
    await api("/api/programs", { method: "POST", body: JSON.stringify(body) });
  toast(id ? "Program diperbarui" : "Program ditambahkan", "success");
  closeModal();
  renderPrograms();
}

async function deleteProgram(id, name) {
  if (
    !confirm(
      `Hapus program "${name}"? Semua kelas yang belum ada pesertanya juga akan terhapus.`,
    )
  )
    return;
  await api(`/api/programs/${id}`, { method: "DELETE" });
  toast("Program berhasil dihapus", "success");
  renderPrograms();
}

async function showClassForm(programId, classId = null) {
  closeModal();
  let c = {
    batch_name: "",
    instructor: "",
    location: "",
    start_date: "",
    end_date: "",
    max_students: 30,
    status: "upcoming",
    notes: "",
  };
  if (classId) {
    const { data: classes } = await api(`/api/programs/classes/all`);
    const found = classes.find((x) => x.id === classId);
    if (found) c = found;
  }
  showModal(
    classId ? "Edit Kelas / Batch" : "Tambah Kelas / Batch",
    `
    <div class="form-grid">
      <div class="form-group span-2"><label>Nama Batch *</label><input class="form-input" id="fc_name" value="${c.batch_name}" placeholder="Batch Januari 2025" /></div>
      <div class="form-group"><label>Instruktur</label><input class="form-input" id="fc_instr" value="${c.instructor || ""}" placeholder="Nama instruktur" /></div>
      <div class="form-group"><label>Lokasi</label><input class="form-input" id="fc_loc" value="${c.location || ""}" placeholder="Kota / Online" /></div>
      <div class="form-group"><label>Tanggal Mulai</label><input class="form-input" id="fc_start" type="date" value="${c.start_date || ""}" /></div>
      <div class="form-group"><label>Tanggal Selesai</label><input class="form-input" id="fc_end" type="date" value="${c.end_date || ""}" /></div>
      <div class="form-group"><label>Maks Peserta</label><input class="form-input" id="fc_max" type="number" value="${c.max_students || 30}" /></div>
      <div class="form-group"><label>Status</label>
        <select class="form-input" id="fc_status">
          ${["upcoming", "ongoing", "completed", "cancelled"].map((s) => `<option value="${s}" ${c.status === s ? "selected" : ""}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="fc_notes" placeholder="Catatan...">${c.notes || ""}</textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveClass('${programId}', '${classId || ""}')">Simpan</button>
    </div>
  `,
  );
}

async function saveClass(programId, classId) {
  const body = {
    batch_name: $("fc_name").value.trim(),
    instructor: $("fc_instr").value.trim(),
    location: $("fc_loc").value.trim(),
    start_date: $("fc_start").value,
    end_date: $("fc_end").value,
    max_students: parseInt($("fc_max").value) || 30,
    status: $("fc_status").value,
    notes: $("fc_notes").value.trim(),
  };
  if (!body.batch_name) return toast("Nama batch wajib diisi", "error");
  if (classId) {
    await api(`/api/programs/classes/${classId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  } else {
    await api(`/api/programs/${programId}/classes`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }
  toast(
    classId ? "Kelas berhasil diperbarui" : "Kelas berhasil ditambahkan",
    "success",
  );
  closeModal();
  renderPrograms();
}

async function quickClassStatus(classId, status) {
  await api(`/api/programs/classes/${classId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  toast("Status kelas diperbarui", "success");
  renderPrograms();
}

async function deleteClass(classId, batchName) {
  if (!confirm(`Hapus kelas "${batchName}"? Aksi ini tidak dapat dibatalkan.`))
    return;
  await api(`/api/programs/classes/${classId}`, { method: "DELETE" });
  toast("Kelas berhasil dihapus", "success");
  renderPrograms();
}

// ============ ENROLLMENTS ============
async function showEnrollForm(classId, className, programPrice = 0) {
  const { data: students } = await api("/api/students");
  // Get existing enrollments for this class
  const { data: classData } = await api(
    `/api/programs/classes/${classId}/enrollments`,
  );
  const enrolledIds = new Set(classData.map((e) => e.student_id));
  const available = students.filter(
    (s) => s.status === "active" && !enrolledIds.has(s.id),
  );

  const classNameEsc = className.replace(/'/g, "\\'");

  showModal(
    `Daftarkan Peserta — ${className}`,
    `
    <!-- Mode toggle -->
    <div style="display:flex;gap:8px;margin-bottom:16px;background:var(--bg-secondary,rgba(0,0,0,0.04));border-radius:8px;padding:4px">
      <button id="enr_mode_single" class="btn btn-primary" style="flex:1;font-size:13px" onclick="switchEnrollMode('single','${classNameEsc}',${programPrice})">
        Satu Peserta
      </button>
      <button id="enr_mode_bulk" class="btn btn-secondary" style="flex:1;font-size:13px" onclick="switchEnrollMode('bulk','${classNameEsc}',${programPrice})">
        Banyak Peserta <span class="badge badge-blue" style="margin-left:4px">${available.length}</span>
      </button>
    </div>

    <!-- SINGLE MODE -->
    <div id="enr_panel_single">
      <div class="form-group">
        <label>Pilih Peserta *</label>
        <select class="form-input" id="enr_student" style="margin-bottom:8px">
          <option value="">-- Pilih Peserta --</option>
          ${available.map((s) => `<option value="${s.id}">${s.full_name} (${s.email})</option>`).join("")}
        </select>
        ${available.length === 0 ? '<div class="text-muted" style="font-size:12px">Semua peserta aktif sudah terdaftar di kelas ini</div>' : ""}
      </div>
      <div class="form-group">
        <label>Catatan</label>
        <textarea class="form-input" id="enr_notes" placeholder="Catatan pendaftaran..."></textarea>
      </div>
      ${
        available.length > 0
          ? `
      <div class="form-group" style="margin-top:4px">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="enr_create_invoice" onchange="document.getElementById('enr_invoice_fields').style.display=this.checked?'grid':'none'" />
          Buat invoice langsung untuk peserta ini
        </label>
      </div>
      <div id="enr_invoice_fields" class="form-grid" style="display:none;margin-top:4px;padding:12px;background:var(--bg-secondary,rgba(0,0,0,0.03));border-radius:6px">
        <div class="form-group"><label>Jumlah (Rp)</label><input class="form-input" id="enr_inv_amount" type="number" value="${programPrice || ""}" placeholder="${programPrice || 0}" /></div>
        <div class="form-group"><label>Diskon (Rp)</label><input class="form-input" id="enr_inv_discount" type="number" value="0" /></div>
        <div class="form-group span-2"><label>Jatuh Tempo</label><input class="form-input" id="enr_inv_due" type="date" /></div>
      </div>`
          : ""
      }
    </div>

    <!-- BULK MODE -->
    <div id="enr_panel_bulk" style="display:none">
      ${available.length === 0
        ? '<div class="text-muted" style="font-size:13px;padding:8px 0">Semua peserta aktif sudah terdaftar di kelas ini.</div>'
        : `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-size:13px;color:var(--text-muted)">Centang peserta yang ingin didaftarkan</div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm btn-secondary" onclick="enrollToggleAll(true)">Pilih Semua</button>
          <button class="btn btn-sm btn-secondary" onclick="enrollToggleAll(false)">Batal Semua</button>
        </div>
      </div>
      <div style="margin-bottom:8px">
        <input class="form-input" id="enr_bulk_search" type="text" placeholder="Cari nama peserta..." oninput="enrollFilterList()" style="font-size:13px" />
      </div>
      <div id="enr_bulk_list" style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:6px;padding:4px">
        ${available.map((s) => `
          <label class="enr-bulk-item" data-name="${s.full_name.toLowerCase()}" style="display:flex;align-items:center;gap:10px;padding:7px 10px;cursor:pointer;border-radius:4px;transition:background 0.15s">
            <input type="checkbox" class="enr-bulk-check" value="${s.id}" style="width:15px;height:15px;cursor:pointer" />
            <div>
              <div style="font-size:13px;font-weight:600">${s.full_name}</div>
              <div style="font-size:11px;color:var(--text-muted)">${s.email}</div>
            </div>
          </label>`).join("")}
      </div>
      <div style="font-size:12px;color:var(--text-muted);margin-top:6px">
        <span id="enr_bulk_count">0</span> peserta dipilih dari ${available.length} tersedia
      </div>
      <div class="form-group" style="margin-top:12px">
        <label>Catatan (opsional)</label>
        <textarea class="form-input" id="enr_bulk_notes" placeholder="Catatan untuk semua pendaftaran ini..."></textarea>
      </div>
      <div class="form-group" style="margin-top:4px">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="enr_bulk_create_invoice" onchange="document.getElementById('enr_bulk_invoice_fields').style.display=this.checked?'grid':'none'" />
          Buat invoice sekaligus untuk semua peserta yang dipilih
        </label>
      </div>
      <div id="enr_bulk_invoice_fields" class="form-grid" style="display:none;margin-top:4px;padding:12px;background:var(--bg-secondary,rgba(0,0,0,0.03));border-radius:6px">
        <div class="form-group"><label>Jumlah per Peserta (Rp)</label><input class="form-input" id="enr_bulk_inv_amount" type="number" value="${programPrice || ""}" placeholder="${programPrice || 0}" /></div>
        <div class="form-group"><label>Diskon per Peserta (Rp)</label><input class="form-input" id="enr_bulk_inv_discount" type="number" value="0" /></div>
        <div class="form-group span-2"><label>Jatuh Tempo</label><input class="form-input" id="enr_bulk_inv_due" type="date" /></div>
      </div>`
      }
    </div>

    <!-- Enrolled list -->
    ${
      classData.length > 0
        ? `
    <div style="margin-top:16px">
      <div class="section-title">Peserta Terdaftar (${classData.length})</div>
      <div style="max-height:160px;overflow-y:auto;margin-top:8px">
        ${classData
          .map(
            (e) => `
          <div class="flex-between" style="padding:6px 0;border-bottom:1px solid var(--border)">
            <div>
              <div class="fw-600">${e.student_name}</div>
              <div class="text-muted" style="font-size:12px">${e.student_email}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              ${enrollmentStatusBadge[e.status] || ""}
              ${
                currentUser?.role === "admin"
                  ? `<button class="action-btn danger" onclick="unenrollStudent('${e.id}', '${classId}', '${classNameEsc}')" title="Hapus">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>`
                  : ""
              }
            </div>
          </div>`,
          )
          .join("")}
      </div>
    </div>`
        : ""
    }

    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Tutup</button>
      <button id="enr_btn_single" class="btn btn-primary" onclick="saveEnrollment('${classId}', '${classNameEsc}')" ${available.length === 0 ? "disabled" : ""}>Daftarkan</button>
      <button id="enr_btn_bulk" class="btn btn-primary" style="display:none" onclick="saveBulkEnrollment('${classId}', '${classNameEsc}')" ${available.length === 0 ? "disabled" : ""}>Daftarkan Semua Dipilih</button>
    </div>
  `,
    560,
  );

  // Attach live counter untuk bulk checkboxes
  document.querySelectorAll(".enr-bulk-check").forEach((cb) => {
    cb.addEventListener("change", updateEnrollBulkCount);
  });
}

function switchEnrollMode(mode, classNameEsc, programPrice) {
  const isBulk = mode === "bulk";
  $("enr_panel_single").style.display = isBulk ? "none" : "";
  $("enr_panel_bulk").style.display = isBulk ? "" : "none";
  $("enr_btn_single").style.display = isBulk ? "none" : "";
  $("enr_btn_bulk").style.display = isBulk ? "" : "none";
  $("enr_mode_single").className = isBulk ? "btn btn-secondary" : "btn btn-primary";
  $("enr_mode_bulk").className = isBulk ? "btn btn-primary" : "btn btn-secondary";
}

function enrollToggleAll(checked) {
  document.querySelectorAll(".enr-bulk-check").forEach((cb) => {
    const item = cb.closest(".enr-bulk-item");
    if (item && item.style.display !== "none") cb.checked = checked;
  });
  updateEnrollBulkCount();
}

function enrollFilterList() {
  const q = ($("enr_bulk_search")?.value || "").toLowerCase();
  document.querySelectorAll(".enr-bulk-item").forEach((item) => {
    const name = item.getAttribute("data-name") || "";
    item.style.display = name.includes(q) ? "" : "none";
  });
  updateEnrollBulkCount();
}

function updateEnrollBulkCount() {
  const total = document.querySelectorAll(".enr-bulk-check:checked").length;
  const el = $("enr_bulk_count");
  if (el) el.textContent = total;
}

async function saveEnrollment(classId, className) {
  const studentId = $("enr_student").value;
  const notes = $("enr_notes") ? $("enr_notes").value.trim() : "";
  if (!studentId) return toast("Pilih peserta terlebih dahulu", "error");

  const body = { student_id: studentId, notes };
  const createInvoiceEl = $("enr_create_invoice");
  if (createInvoiceEl && createInvoiceEl.checked) {
    body.create_invoice = true;
    body.invoice_amount = parseFloat($("enr_inv_amount").value) || 0;
    body.invoice_discount = parseFloat($("enr_inv_discount").value) || 0;
    body.invoice_due_date = $("enr_inv_due").value || null;
  }

  const { data } = await api(`/api/programs/classes/${classId}/enrollments`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  toast(
    data.invoice
      ? `Peserta didaftarkan & invoice ${data.invoice.invoice_number} dibuat`
      : "Peserta berhasil didaftarkan",
    "success",
  );
  closeModal();
  renderPrograms();
}

async function saveBulkEnrollment(classId, className) {
  const checked = [...document.querySelectorAll(".enr-bulk-check:checked")];
  if (checked.length === 0) return toast("Pilih minimal satu peserta", "error");

  const student_ids = checked.map((cb) => cb.value);
  const notes = $("enr_bulk_notes")?.value.trim() || "";

  const body = { student_ids, notes };
  const createInvoiceEl = $("enr_bulk_create_invoice");
  if (createInvoiceEl && createInvoiceEl.checked) {
    body.create_invoice = true;
    body.invoice_amount = parseFloat($("enr_bulk_inv_amount")?.value) || 0;
    body.invoice_discount = parseFloat($("enr_bulk_inv_discount")?.value) || 0;
    body.invoice_due_date = $("enr_bulk_inv_due")?.value || null;
  }

  const btn = $("enr_btn_bulk");
  if (btn) { btn.disabled = true; btn.textContent = "Memproses..."; }

  try {
    const { data } = await api(`/api/programs/classes/${classId}/bulk-enrollments`, {
      method: "POST",
      body: JSON.stringify(body),
    });

    let msg = `${data.enrolled_count} peserta berhasil didaftarkan`;
    if (data.skipped_count > 0) msg += `, ${data.skipped_count} dilewati (sudah terdaftar)`;
    if (body.create_invoice && data.enrolled_count > 0) msg += `, ${data.enrolled_count} invoice dibuat`;

    toast(msg, "success");
    closeModal();
    renderPrograms();
  } catch (err) {
    // re-enable tombol kalau error supaya user bisa coba lagi
    if (btn) { btn.disabled = false; btn.textContent = "Daftarkan Semua Dipilih"; }
  }
}

async function unenrollStudent(enrollmentId, classId, className) {
  if (!confirm("Hapus pendaftaran peserta ini?")) return;
  await api(`/api/programs/enrollments/${enrollmentId}`, { method: "DELETE" });
  toast("Pendaftaran dihapus", "success");
  showEnrollForm(classId, className);
}

async function showBulkInvoiceForm(classId, className, programPrice = 0) {
  const { data: enrollments } = await api(
    `/api/programs/classes/${classId}/enrollments`,
  );
  if (!enrollments || enrollments.length === 0) {
    return toast("Tidak ada peserta di kelas ini", "error");
  }
  showModal(
    `Invoice Massal — ${className}`,
    `
    <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px">
      Buat invoice sekaligus untuk <b>${enrollments.length} peserta</b> di kelas ini.
    </p>
    <div class="form-grid">
      <div class="form-group"><label>Jumlah (Rp) *</label><input class="form-input" id="bi_amount" type="number" value="${programPrice || ""}" placeholder="${programPrice || 0}" /></div>
      <div class="form-group"><label>Diskon (Rp)</label><input class="form-input" id="bi_disc" type="number" value="0" /></div>
      <div class="form-group span-2"><label>Jatuh Tempo</label><input class="form-input" id="bi_due" type="date" /></div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="bi_notes" placeholder="Keterangan invoice..."></textarea></div>
    </div>
    <div class="form-group" style="margin-top:8px">
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" id="bi_skip" checked />
        Lewati peserta yang sudah punya invoice untuk kelas ini
      </label>
    </div>
    <div style="margin-top:12px;max-height:150px;overflow-y:auto;border:1px solid var(--border);border-radius:6px;padding:8px">
      ${enrollments.map((e) => `<div style="font-size:12px;padding:3px 0;border-bottom:1px solid var(--border)">${e.student_name} <span class="text-muted">${e.student_email}</span></div>`).join("")}
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveBulkInvoice('${classId}', '${className.replace(/'/g, "\\'")}')">Buat ${enrollments.length} Invoice</button>
    </div>
  `,
  );
}

async function saveBulkInvoice(classId, className) {
  const body = {
    amount: parseFloat($("bi_amount").value),
    discount: parseFloat($("bi_disc").value) || 0,
    due_date: $("bi_due").value || null,
    notes: $("bi_notes").value.trim() || null,
    skip_existing: $("bi_skip").checked,
  };
  if (!body.amount) return toast("Jumlah wajib diisi", "error");
  const { data } = await api(`/api/programs/classes/${classId}/bulk-invoice`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  closeModal();
  toast(
    `${data.created} invoice berhasil dibuat${data.skipped ? `, ${data.skipped} dilewati` : ""}`,
    "success",
  );
  renderPrograms();
}

// ============ FINANCE ============
// ============ FINANCE ============
let _financeTab = "invoices"; // "invoices" | "report"

function switchFinanceTab(tab) {
  _financeTab = tab;
  if (tab === "report") renderFinanceReport();
  else renderFinance();
}

async function renderFinance(statusFilter = "", search = "") {
  _financeTab = "invoices";
  const { data: summary } = await api("/api/finance/summary");
  let url = "/api/finance/invoices?";
  if (statusFilter) url += `status=${statusFilter}&`;
  if (search) url += `search=${encodeURIComponent(search)}`;
  const { data: invoices } = await api(url);

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Keuangan</div>
          <div class="page-subtitle">Manajemen invoice dan pembayaran</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary" onclick="window.open('/api/export/finance.xlsx','_blank')">⭳ Export Excel</button>
          <button class="btn btn-primary" onclick="showInvoiceForm()">+ Buat Invoice</button>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="page-tabs">
        <button class="page-tab active" onclick="switchFinanceTab('invoices')">Daftar Invoice</button>
        <button class="page-tab" onclick="switchFinanceTab('report')">Laporan per Program</button>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat-card"><div class="stat-label">Total Revenue</div><div class="stat-value green">${fmt(summary.totalRevenue)}</div></div>
        <div class="stat-card"><div class="stat-label">Belum Lunas</div><div class="stat-value red">${fmt(summary.unpaid + summary.partial)}</div></div>
        <div class="stat-card"><div class="stat-label">Invoice Lunas</div><div class="stat-value">${summary.paidInvoices}</div><div class="stat-sub">dari ${summary.totalInvoices} total</div></div>
        <div class="stat-card"><div class="stat-label">Piutang Jatuh Tempo</div><div class="stat-value yellow">${fmt(summary.unpaid)}</div></div>
      </div>

      <div class="toolbar">
        <div class="search-input">
          <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Cari nama peserta, no. invoice..." id="finSearch" value="${search}" oninput="_debouncedFinSearch(document.getElementById('finStatus').value, this.value)" />
        </div>
        <select class="filter-select" id="finStatus" onchange="renderFinance(this.value, document.getElementById('finSearch').value)">
          <option value="">Semua Status</option>
          <option value="unpaid" ${statusFilter === "unpaid" ? "selected" : ""}>Belum Bayar</option>
          <option value="partial" ${statusFilter === "partial" ? "selected" : ""}>Bayar Sebagian</option>
          <option value="paid" ${statusFilter === "paid" ? "selected" : ""}>Lunas</option>
          <option value="cancelled" ${statusFilter === "cancelled" ? "selected" : ""}>Dibatalkan</option>
        </select>
      </div>

      <div class="table-card">
        <div class="table-wrapper">
          <table>
            <thead><tr><th>No. Invoice</th><th>Peserta</th><th>Program/Kelas</th><th>Jumlah</th><th>Diskon</th><th>Total</th><th>Jatuh Tempo</th><th>Status</th><th></th></tr></thead>
            <tbody>
              ${
                invoices
                  .map(
                    (i) => `<tr>
                <td class="text-muted">${i.invoice_number}</td>
                <td><div class="fw-600">${i.student_name}</div><div class="text-muted">${i.student_email}</div></td>
                <td class="text-muted">${i.program_name ? `${i.program_name}<div style="font-size:12px">${i.batch_name || ""}</div>` : "-"}</td>
                <td>${fmt(i.amount)}</td>
                <td class="text-muted">${i.discount ? fmt(i.discount) : "-"}</td>
                <td class="fw-600">${fmt(i.total)}</td>
                <td class="text-muted">${fmtDate(i.due_date)}</td>
                <td>${statusBadge[i.status] || ""}</td>
                <td>
                  <div style="display:flex;gap:4px">
                    ${i.status !== "paid" && i.status !== "cancelled" ? `<button class="btn btn-sm btn-primary" onclick="showPaymentForm('${i.id}', '${i.invoice_number}', ${i.total})">Bayar</button>` : ""}
                    <button class="action-btn" onclick="viewInvoice('${i.id}')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>
                    ${i.status !== "paid" && i.status !== "cancelled" ? `<button class="action-btn" title="Edit Invoice" onclick="showEditInvoiceForm('${i.id}')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : ""}
                    <button class="action-btn" title="Export PDF" onclick="window.open('/api/export/invoices/${i.id}/pdf','_blank')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></button>
                  </div>
                </td>
              </tr>`,
                  )
                  .join("") ||
                `<tr><td colspan="9">${emptyState("Belum ada invoice")}</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function pelunasanPillClass(rate) {
  if (rate >= 80) return "high";
  if (rate >= 40) return "mid";
  return "low";
}

function pelunasanBarClass(rate) {
  if (rate >= 80) return "ok";
  if (rate >= 40) return "warn";
  return "full";
}

async function renderFinanceReport() {
  _financeTab = "report";
  const { data: summary } = await api("/api/finance/summary");
  const { data: report } = await api("/api/finance/report-by-program");
  const { programs, grandTotal } = report;

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Keuangan</div>
          <div class="page-subtitle">Manajemen invoice dan pembayaran</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary" onclick="window.open('/api/export/finance.xlsx','_blank')">⭳ Export Excel</button>
          <button class="btn btn-primary" onclick="showInvoiceForm()">+ Buat Invoice</button>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="page-tabs">
        <button class="page-tab" onclick="switchFinanceTab('invoices')">Daftar Invoice</button>
        <button class="page-tab active" onclick="switchFinanceTab('report')">Laporan per Program</button>
      </div>

      <div class="stats-grid" style="grid-template-columns:repeat(4,1fr)">
        <div class="stat-card"><div class="stat-label">Total Revenue</div><div class="stat-value green">${fmt(summary.totalRevenue)}</div></div>
        <div class="stat-card"><div class="stat-label">Total Tertagih</div><div class="stat-value">${fmt(grandTotal.total_billed)}</div><div class="stat-sub">dari ${grandTotal.invoice_count} invoice</div></div>
        <div class="stat-card"><div class="stat-label">Sisa Tagihan</div><div class="stat-value red">${fmt(grandTotal.total_outstanding)}</div></div>
        <div class="stat-card"><div class="stat-label">Rata-rata Pelunasan</div><div class="stat-value ${grandTotal.payment_rate >= 80 ? "green" : grandTotal.payment_rate >= 40 ? "yellow" : "red"}">${grandTotal.payment_rate}%</div></div>
      </div>

      <div id="programReportList">
        ${
          programs.length === 0
            ? `<div class="table-card" style="padding:30px">${emptyState("Belum ada data invoice untuk direkap")}</div>`
            : programs
                .map((p) => {
                  const pillCls = pelunasanPillClass(p.payment_rate);
                  const barCls = pelunasanBarClass(p.payment_rate);
                  return `
              <div class="report-program-card">
                <div class="report-program-header">
                  <div>
                    <div class="report-program-title">${p.program_name}</div>
                    ${p.program_type ? programTypeBadge[p.program_type] || "" : ""}
                  </div>
                  <div class="report-program-stats">
                    <div class="report-stat-mini"><div class="label">Total Pendapatan</div><div class="value">${fmt(p.total_paid)}</div></div>
                    <div class="report-stat-mini"><div class="label">Sisa Tagihan</div><div class="value">${fmt(p.total_outstanding)}</div></div>
                    <div class="report-stat-mini"><div class="label">Total Ditagih</div><div class="value">${fmt(p.total_billed)}</div></div>
                    <div class="report-stat-mini">
                      <div class="label">Pelunasan</div>
                      <span class="report-pelunasan-pill ${pillCls}">${p.payment_rate}%</span>
                    </div>
                  </div>
                </div>
                <div class="table-wrapper">
                  <table>
                    <thead><tr><th>Batch/Kelas</th><th>Status</th><th># Invoice</th><th>Total Ditagih</th><th>Terbayar</th><th>Sisa Tagihan</th><th>% Lunas</th></tr></thead>
                    <tbody>
                      ${p.batches
                        .map((b) => {
                          const bBar = pelunasanBarClass(b.payment_rate);
                          return `
                        <tr>
                          <td class="fw-600">${b.batch_name}</td>
                          <td>${b.class_status ? statusBadge[b.class_status] || "" : '<span class="text-muted">-</span>'}</td>
                          <td class="text-muted">${b.invoice_count}</td>
                          <td>${fmt(b.total_billed)}</td>
                          <td class="text-muted">${fmt(b.total_paid)}</td>
                          <td class="${b.total_outstanding > 0 ? "fw-600" : "text-muted"}">${fmt(b.total_outstanding)}</td>
                          <td style="min-width:90px">
                            <div style="font-size:12px;font-weight:600;margin-bottom:2px">${b.payment_rate}%</div>
                            <div class="capacity-bar-wrap"><div class="capacity-bar-fill ${bBar}" style="width:${Math.min(100, b.payment_rate)}%"></div></div>
                          </td>
                        </tr>`;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>
              </div>`;
                })
                .join("")
        }
      </div>
    </div>
  `;
}

async function viewInvoice(id) {
  const { data } = await api(`/api/finance/invoices/${id}`);
  showModal(
    `Invoice ${data.invoice_number}`,
    `
    <div class="form-grid" style="margin-bottom:16px">
      <div class="form-group"><label>Peserta</label><div class="fw-600">${data.student_name}</div><div class="text-muted">${data.student_email}</div></div>
      <div class="form-group"><label>Status</label>${statusBadge[data.status] || ""}</div>
      <div class="form-group span-2"><label>Program/Kelas</label><div>${data.program_name ? `${programTypeBadge[data.program_type] || ""} ${data.program_name} — ${data.batch_name || ""}` : '<span class="text-muted">Tidak terhubung ke kelas manapun</span>'}</div></div>
      <div class="form-group"><label>Jumlah</label><div>${fmt(data.amount)}</div></div>
      <div class="form-group"><label>Diskon</label><div>${fmt(data.discount)}</div></div>
      <div class="form-group"><label>Total</label><div class="fw-600" style="font-size:18px">${fmt(data.total)}</div></div>
      <div class="form-group"><label>Jatuh Tempo</label><div>${fmtDate(data.due_date)}</div></div>
    </div>
    ${
      data.payments.length
        ? `
    <div class="section-title">Riwayat Pembayaran</div>
    ${data.payments
      .map(
        (p) => `
      <div class="flex-between" style="padding:8px 0;border-bottom:1px solid var(--border)">
        <div>
          <div class="fw-600">${fmt(p.amount)}</div>
          <div class="text-muted">${fmtDate(p.payment_date)} · ${p.method || "-"}</div>
        </div>
        ${p.reference ? `<span class="text-muted">${p.reference}</span>` : ""}
      </div>`,
      )
      .join("")}
    `
        : '<div class="text-muted">Belum ada pembayaran</div>'
    }
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="window.open('/api/export/invoices/${data.id}/pdf','_blank')">⭳ Export PDF</button>
      ${data.status !== "paid" && data.status !== "cancelled" ? `<button class="btn btn-secondary" onclick="closeModal();showEditInvoiceForm('${data.id}')">Edit Invoice</button>` : ""}
      ${data.status !== "paid" ? `<button class="btn btn-primary" onclick="showPaymentForm('${data.id}', '${data.invoice_number}', ${data.total});closeModal()">Catat Pembayaran</button>` : ""}
    </div>
  `,
  );
}

async function showInvoiceForm() {
  const { data: students } = await api("/api/students");
  showModal(
    "Buat Invoice Baru",
    `
    <div class="form-grid">
      <div class="form-group span-2"><label>Peserta *</label>
        <select class="form-input" id="fi_student" onchange="loadStudentEnrollmentsForInvoice(this.value)">
          <option value="">-- Pilih Peserta --</option>
          ${students.map((s) => `<option value="${s.id}">${s.full_name} (${s.email})</option>`).join("")}
        </select>
      </div>
      <div class="form-group span-2" id="fi_enrollment_wrap" style="display:none">
        <label>Program/Kelas yang Diikuti (opsional)</label>
        <select class="form-input" id="fi_enrollment">
          <option value="">-- Tidak terhubung ke kelas --</option>
        </select>
      </div>
      <div class="form-group"><label>Jumlah (Rp) *</label><input class="form-input" id="fi_amount" type="number" placeholder="3500000" /></div>
      <div class="form-group"><label>Diskon (Rp)</label><input class="form-input" id="fi_disc" type="number" placeholder="0" value="0" /></div>
      <div class="form-group"><label>Jatuh Tempo</label><input class="form-input" id="fi_due" type="date" /></div>
      <div class="form-group"></div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="fi_notes" placeholder="Keterangan invoice..."></textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveInvoice()">Buat Invoice</button>
    </div>
  `,
  );
}

async function loadStudentEnrollmentsForInvoice(studentId) {
  const wrap = $("fi_enrollment_wrap");
  const select = $("fi_enrollment");
  if (!studentId) {
    wrap.style.display = "none";
    return;
  }
  const { data } = await api(`/api/students/${studentId}`);
  if (!data.enrollments || data.enrollments.length === 0) {
    wrap.style.display = "none";
    return;
  }
  select.innerHTML =
    '<option value="">-- Tidak terhubung ke kelas --</option>' +
    data.enrollments
      .map(
        (e) =>
          `<option value="${e.id}">${e.program_name} — ${e.batch_name}</option>`,
      )
      .join("");
  wrap.style.display = "block";
}

async function saveInvoice() {
  const body = {
    student_id: $("fi_student").value,
    enrollment_id: $("fi_enrollment") ? $("fi_enrollment").value || null : null,
    amount: parseFloat($("fi_amount").value),
    discount: parseFloat($("fi_disc").value) || 0,
    due_date: $("fi_due").value || null,
    notes: $("fi_notes").value.trim(),
  };
  if (!body.student_id || !body.amount)
    return toast("Peserta dan jumlah wajib diisi", "error");
  await api("/api/finance/invoices", {
    method: "POST",
    body: JSON.stringify(body),
  });
  toast("Invoice berhasil dibuat", "success");
  closeModal();
  renderFinance();
}

async function showEditInvoiceForm(invoiceId) {
  const { data } = await api(`/api/finance/invoices/${invoiceId}`);
  const { data: students } = await api("/api/students");
  // load enrollments for the student
  let enrollmentOptions =
    '<option value="">-- Tidak terhubung ke kelas --</option>';
  if (data.student_id) {
    const { data: sd } = await api(`/api/students/${data.student_id}`);
    if (sd.enrollments && sd.enrollments.length > 0) {
      enrollmentOptions += sd.enrollments
        .map(
          (e) =>
            `<option value="${e.id}" ${data.enrollment_id === e.id ? "selected" : ""}>${e.program_name} — ${e.batch_name}</option>`,
        )
        .join("");
    }
  }
  showModal(
    `Edit Invoice ${data.invoice_number}`,
    `
    <div class="form-grid">
      <div class="form-group span-2"><label>Peserta</label><div class="fw-600">${data.student_name}</div></div>
      <div class="form-group span-2">
        <label>Program/Kelas (opsional)</label>
        <select class="form-input" id="ei_enrollment">${enrollmentOptions}</select>
      </div>
      <div class="form-group"><label>Jumlah (Rp) *</label><input class="form-input" id="ei_amount" type="number" value="${data.amount}" /></div>
      <div class="form-group"><label>Diskon (Rp)</label><input class="form-input" id="ei_disc" type="number" value="${data.discount || 0}" /></div>
      <div class="form-group"><label>Jatuh Tempo</label><input class="form-input" id="ei_due" type="date" value="${data.due_date ? data.due_date.substring(0, 10) : ""}" /></div>
      <div class="form-group"></div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="ei_notes">${data.notes || ""}</textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveEditInvoice('${invoiceId}')">Simpan Perubahan</button>
    </div>
  `,
  );
}

async function saveEditInvoice(invoiceId) {
  const body = {
    enrollment_id: $("ei_enrollment").value || null,
    amount: parseFloat($("ei_amount").value),
    discount: parseFloat($("ei_disc").value) || 0,
    due_date: $("ei_due").value || null,
    notes: $("ei_notes").value.trim(),
  };
  if (!body.amount) return toast("Jumlah wajib diisi", "error");
  await api(`/api/finance/invoices/${invoiceId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
  toast("Invoice berhasil diperbarui", "success");
  closeModal();
  renderFinance();
}

function showPaymentForm(invoiceId, invoiceNumber, total) {
  showModal(
    `Catat Pembayaran — ${invoiceNumber}`,
    `
    <div class="form-grid">
      <div class="form-group span-2">
        <div class="flex-between">
          <label style="margin:0">Total Invoice</label>
          <button class="btn btn-secondary btn-sm" onclick="window.open('/api/export/invoices/${invoiceId}/pdf','_blank')">⭳ Export PDF</button>
        </div>
        <div class="fw-600" style="font-size:20px">${fmt(total)}</div>
      </div>
      <div class="form-group"><label>Jumlah Bayar (Rp) *</label><input class="form-input" id="fp_amount" type="number" placeholder="${total}" /></div>
      <div class="form-group"><label>Tanggal Bayar</label><input class="form-input" id="fp_date" type="date" value="${new Date().toISOString().split("T")[0]}" /></div>
      <div class="form-group"><label>Metode Bayar</label>
        <select class="form-input" id="fp_method">
          <option value="transfer">Transfer Bank</option>
          <option value="qris">QRIS</option>
          <option value="cash">Cash</option>
          <option value="cc">Kartu Kredit</option>
          <option value="other">Lainnya</option>
        </select>
      </div>
      <div class="form-group"><label>Referensi / No. Bukti</label><input class="form-input" id="fp_ref" placeholder="TRX123456" /></div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="fp_notes" placeholder="Catatan pembayaran..."></textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="savePayment('${invoiceId}')">Konfirmasi Bayar</button>
    </div>
  `,
  );
}

async function savePayment(invoiceId) {
  const body = {
    amount: parseFloat($("fp_amount").value),
    payment_date: $("fp_date").value,
    method: $("fp_method").value,
    reference: $("fp_ref").value.trim(),
    notes: $("fp_notes").value.trim(),
  };
  if (!body.amount) return toast("Jumlah pembayaran wajib diisi", "error");
  await api(`/api/finance/invoices/${invoiceId}/pay`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  toast("Pembayaran berhasil dicatat", "success");
  closeModal();
  renderFinance();
}

// ============ HR ============
async function renderHR(search = "", dept = "", status = "") {
  const { data: summary } = await api("/api/hr/summary");
  let url = `/api/hr?search=${encodeURIComponent(search)}&department=${dept}&status=${status}`;
  const { data: staff } = await api(url);

  const deptLabels = {
    academic: "Akademik",
    finance: "Keuangan",
    marketing: "Marketing",
    operations: "Operasional",
    it: "IT",
    management: "Manajemen",
    other: "Lainnya",
  };

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Staff & HR</div>
          <div class="page-subtitle">${summary.totalActive} staff aktif</div>
        </div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary" onclick="window.open('/api/export/hr.xlsx','_blank')">⭳ Export Excel</button>
          <button class="btn btn-primary" onclick="showStaffForm()">+ Tambah Staff</button>
        </div>
      </div>
    </div>
    <div class="page-body">
      <div class="stats-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
        <div class="stat-card"><div class="stat-label">Total Staff Aktif</div><div class="stat-value">${summary.totalActive}</div></div>
        <div class="stat-card"><div class="stat-label">Total Gaji / Bulan</div><div class="stat-value blue">${fmt(summary.totalMonthlySalary)}</div></div>
        ${summary.byDepartment
          .slice(0, 2)
          .map(
            (d) => `
          <div class="stat-card"><div class="stat-label">${deptLabels[d.department] || d.department}</div><div class="stat-value">${d.count}</div><div class="stat-sub">staff</div></div>
        `,
          )
          .join("")}
      </div>

      <div class="toolbar">
        <div class="search-input">
          <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" placeholder="Cari nama, email, posisi..." id="hrSearch" value="${search}" oninput="_debouncedHRSearch(this.value, document.getElementById('hrDept').value, document.getElementById('hrStatus').value)" />
        </div>
        <select class="filter-select" id="hrDept" onchange="renderHR(document.getElementById('hrSearch').value, this.value, document.getElementById('hrStatus').value)">
          <option value="">Semua Dept</option>
          ${Object.entries(deptLabels)
            .map(
              ([v, l]) =>
                `<option value="${v}" ${dept === v ? "selected" : ""}>${l}</option>`,
            )
            .join("")}
        </select>
        <select class="filter-select" id="hrStatus" onchange="renderHR(document.getElementById('hrSearch').value, document.getElementById('hrDept').value, this.value)">
          <option value="">Semua Status</option>
          <option value="active" ${status === "active" ? "selected" : ""}>Aktif</option>
          <option value="inactive" ${status === "inactive" ? "selected" : ""}>Nonaktif</option>
          <option value="resigned" ${status === "resigned" ? "selected" : ""}>Resign</option>
          <option value="terminated" ${status === "terminated" ? "selected" : ""}>Terminated</option>
        </select>
      </div>

      <div class="table-card">
        <div class="table-wrapper">
          <table>
            <thead><tr><th>Nama Staff</th><th>Posisi</th><th>Departemen</th><th>No. HP</th><th>Gaji</th><th>Bergabung</th><th>Status</th><th></th></tr></thead>
            <tbody>
              ${
                staff
                  .map(
                    (s) => `<tr>
                <td><div class="fw-600">${s.full_name}</div><div class="text-muted">${s.email}</div></td>
                <td>${s.position}</td>
                <td><span class="badge badge-purple">${deptLabels[s.department] || s.department}</span></td>
                <td class="text-muted">${s.phone || "-"}</td>
                <td class="fw-600">${fmt(s.salary)}</td>
                <td class="text-muted">${fmtDate(s.join_date)}</td>
                <td>${statusBadge[s.status] || ""}</td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="action-btn" onclick="showStaffForm('${s.id}')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                    <button class="action-btn danger" onclick="deleteStaff('${s.id}', '${s.full_name}')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
                  </div>
                </td>
              </tr>`,
                  )
                  .join("") ||
                `<tr><td colspan="8">${emptyState("Belum ada staff")}</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

async function showStaffForm(id = null) {
  let s = {
    full_name: "",
    email: "",
    phone: "",
    position: "",
    department: "other",
    join_date: "",
    salary: "",
    address: "",
    notes: "",
    status: "active",
  };
  if (id) {
    const { data } = await api(`/api/hr/${id}`);
    s = data;
  }
  showModal(
    id ? "Edit Staff" : "Tambah Staff Baru",
    `
    <div class="form-grid">
      <div class="form-group"><label>Nama Lengkap *</label><input class="form-input" id="fs_name" value="${s.full_name}" /></div>
      <div class="form-group"><label>Email *</label><input class="form-input" id="fs_email" type="email" value="${s.email}" /></div>
      <div class="form-group"><label>No. HP</label><input class="form-input" id="fs_phone" value="${s.phone || ""}" /></div>
      <div class="form-group"><label>Posisi / Jabatan *</label><input class="form-input" id="fs_pos" value="${s.position}" placeholder="Frontend Developer" /></div>
      <div class="form-group"><label>Departemen</label>
        <select class="form-input" id="fs_dept">
          ${[
            ["academic", "Akademik"],
            ["finance", "Keuangan"],
            ["marketing", "Marketing"],
            ["operations", "Operasional"],
            ["it", "IT"],
            ["management", "Manajemen"],
            ["other", "Lainnya"],
          ]
            .map(
              ([v, l]) =>
                `<option value="${v}" ${s.department === v ? "selected" : ""}>${l}</option>`,
            )
            .join("")}
        </select>
      </div>
      <div class="form-group"><label>Tanggal Bergabung</label><input class="form-input" id="fs_join" type="date" value="${s.join_date || ""}" /></div>
      <div class="form-group"><label>Gaji (Rp)</label><input class="form-input" id="fs_sal" type="number" value="${s.salary || ""}" /></div>
      ${
        id
          ? `<div class="form-group"><label>Status</label>
        <select class="form-input" id="fs_status">
          <option value="active" ${s.status === "active" ? "selected" : ""}>Aktif</option>
          <option value="inactive" ${s.status === "inactive" ? "selected" : ""}>Nonaktif</option>
          <option value="resigned" ${s.status === "resigned" ? "selected" : ""}>Resign</option>
          <option value="terminated" ${s.status === "terminated" ? "selected" : ""}>Terminated</option>
        </select>
      </div>`
          : ""
      }
      <div class="form-group span-2"><label>Alamat</label><textarea class="form-input" id="fs_addr">${s.address || ""}</textarea></div>
      <div class="form-group span-2"><label>Catatan</label><textarea class="form-input" id="fs_notes">${s.notes || ""}</textarea></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveStaff('${id || ""}')">Simpan</button>
    </div>
  `,
  );
}

async function saveStaff(id) {
  const body = {
    full_name: $("fs_name").value.trim(),
    email: $("fs_email").value.trim(),
    phone: $("fs_phone").value.trim(),
    position: $("fs_pos").value.trim(),
    department: $("fs_dept").value,
    join_date: $("fs_join").value,
    salary: parseFloat($("fs_sal").value) || 0,
    status: id ? $("fs_status").value : "active",
    address: $("fs_addr").value.trim(),
    notes: $("fs_notes").value.trim(),
  };
  if (!body.full_name || !body.email || !body.position)
    return toast("Nama, email, dan posisi wajib diisi", "error");
  if (id)
    await api(`/api/hr/${id}`, { method: "PUT", body: JSON.stringify(body) });
  else await api("/api/hr", { method: "POST", body: JSON.stringify(body) });
  toast(id ? "Staff diperbarui" : "Staff berhasil ditambahkan", "success");
  closeModal();
  renderHR();
}

async function deleteStaff(id, name) {
  if (!confirm(`Hapus staff "${name}"?`)) return;
  await api(`/api/hr/${id}`, { method: "DELETE" });
  toast("Staff berhasil dihapus", "success");
  renderHR();
}

// ============ SETTINGS ============
async function renderSettings() {
  const { data: settings } = await api("/api/settings");
  const isAdmin = currentUser?.role === "admin";

  $("page-content").innerHTML = `
    <div class="page-header">
      <div class="page-header-inner">
        <div>
          <div class="page-title">Settings</div>
          <div class="page-subtitle">Pengaturan organisasi dan akun Anda</div>
        </div>
      </div>
    </div>
    <div class="page-body">
      ${
        isAdmin
          ? `
      <div class="table-card" style="padding:20px;margin-bottom:20px">
        <h3 style="margin:0 0 16px">Info Organisasi</h3>
        <div class="form-grid">
          <div class="form-group"><label>Nama Organisasi</label><input class="form-input" id="st_org_name" value="${settings.org_name || ""}" /></div>
          <div class="form-group"><label>Mata Uang</label>
            <select class="form-input" id="st_currency">
              <option value="IDR" ${settings.currency === "IDR" ? "selected" : ""}>IDR</option>
              <option value="USD" ${settings.currency === "USD" ? "selected" : ""}>USD</option>
            </select>
          </div>
          <div class="form-group span-2"><label>Tagline</label><input class="form-input" id="st_org_tagline" value="${settings.org_tagline || ""}" /></div>
          <div class="form-group"><label>Prefix Invoice</label><input class="form-input" id="st_invoice_prefix" value="${settings.invoice_prefix || ""}" /></div>
          <div class="form-group span-2"><label>Catatan Kaki Invoice</label><textarea class="form-input" id="st_invoice_footer">${settings.invoice_footer_note || ""}</textarea></div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:16px">
          <button class="btn btn-primary" onclick="saveOrgSettings()">Simpan Perubahan</button>
        </div>
      </div>`
          : ""
      }

      <div class="table-card" style="padding:20px;margin-bottom:20px">
        <h3 style="margin:0 0 16px">Akun Saya</h3>
        <div class="form-grid">
          <div class="form-group"><label>Nama Lengkap</label><input class="form-input" id="st_full_name" value="${currentUser?.full_name || ""}" /></div>
          <div class="form-group"><label>Username</label><input class="form-input" id="st_username" value="${currentUser?.username || ""}" /></div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:16px">
          <button class="btn btn-primary" onclick="saveProfile()">Simpan Profil</button>
        </div>
      </div>

      <div class="table-card" style="padding:20px;${isAdmin ? "margin-bottom:20px" : ""}">
        <h3 style="margin:0 0 16px">Ganti Password</h3>
        <div class="form-grid">
          <div class="form-group"><label>Password Lama</label><input class="form-input" type="password" id="st_pw_old" /></div>
          <div class="form-group"><label>Password Baru</label><input class="form-input" type="password" id="st_pw_new" placeholder="Minimal 6 karakter" /></div>
        </div>
        <div style="display:flex;justify-content:flex-end;margin-top:16px">
          <button class="btn btn-primary" onclick="changePassword()">Ubah Password</button>
        </div>
      </div>

      ${isAdmin ? `<div id="userManagementSection"></div>` : ""}
    </div>
  `;

  if (isAdmin) renderUserManagement();
}

// ============ USER MANAGEMENT (admin only) ============
function roleOptionsHTML(selected) {
  return ["admin", "staff", "finance"]
    .map(
      (r) =>
        `<option value="${r}" ${selected === r ? "selected" : ""}>${ROLE_LABEL[r]}</option>`,
    )
    .join("");
}

async function renderUserManagement() {
  const { data: users } = await api("/api/users");

  $("userManagementSection").innerHTML = `
    <div class="table-card" style="padding:20px">
      <div class="flex-between" style="margin-bottom:16px">
        <h3 style="margin:0">Manajemen User</h3>
        <button class="btn btn-primary btn-sm" onclick="showUserForm()">+ Tambah User</button>
      </div>
      <div class="table-wrapper">
        <table>
          <thead><tr><th>Nama</th><th>Username</th><th>Role</th><th>Dibuat</th><th></th></tr></thead>
          <tbody>
            ${
              users
                .map(
                  (u) => `<tr>
              <td class="fw-600">${u.full_name || "-"}</td>
              <td class="text-muted">${u.username}</td>
              <td><span class="badge badge-role-${u.role}">${ROLE_LABEL[u.role] || u.role}</span></td>
              <td class="text-muted">${fmtDate(u.created_at)}</td>
              <td>
                <div style="display:flex;gap:4px">
                  <button class="action-btn" onclick="showUserForm('${u.id}')" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                  ${u.id !== currentUser?.id ? `<button class="action-btn danger" onclick="deleteUser('${u.id}', '${(u.full_name || u.username).replace(/'/g, "\\'")}')" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>` : ""}
                </div>
              </td>
            </tr>`,
                )
                .join("") ||
              `<tr><td colspan="5">${emptyState("Belum ada user")}</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  window._currentUserList = users;
}

async function showUserForm(id = null) {
  const user = id ? window._currentUserList?.find((u) => u.id === id) : null;
  showModal(
    user ? "Edit User" : "Tambah User",
    `
    <div class="form-grid">
      <div class="form-group"><label>Nama Lengkap</label><input class="form-input" id="u_full_name" value="${user?.full_name || ""}" /></div>
      <div class="form-group"><label>Username</label><input class="form-input" id="u_username" value="${user?.username || ""}" ${user ? "disabled" : ""} /></div>
      <div class="form-group"><label>Role</label>
        <select class="form-input" id="u_role">${roleOptionsHTML(user?.role || "staff")}</select>
      </div>
      <div class="form-group"><label>${user ? "Password Baru (opsional)" : "Password"}</label><input class="form-input" type="password" id="u_password" placeholder="${user ? "Kosongkan jika tidak diubah" : "Minimal 6 karakter"}" /></div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px">
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveUser('${id || ""}')">${user ? "Simpan" : "Tambah"}</button>
    </div>
  `,
    480,
  );
}

async function saveUser(id) {
  const full_name = $("u_full_name").value.trim();
  const username = $("u_username").value.trim();
  const role = $("u_role").value;
  const password = $("u_password").value;

  if (!full_name) return toast("Nama lengkap wajib diisi", "error");

  try {
    if (id) {
      const body = { full_name, role };
      if (password) body.password = password;
      await api(`/api/users/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      toast("User berhasil diperbarui", "success");
    } else {
      if (!username) return toast("Username wajib diisi", "error");
      if (!password) return toast("Password wajib diisi", "error");
      await api("/api/users", {
        method: "POST",
        body: JSON.stringify({ username, password, full_name, role }),
      });
      toast("User berhasil ditambahkan", "success");
    }
    closeModal();
    renderUserManagement();
  } catch (err) {
    // toast sudah ditampilkan oleh api()
  }
}

async function deleteUser(id, name) {
  if (!confirm(`Hapus user "${name}"? Tindakan ini tidak bisa dibatalkan.`))
    return;
  try {
    await api(`/api/users/${id}`, { method: "DELETE" });
    toast("User berhasil dihapus", "success");
    renderUserManagement();
  } catch (err) {
    // toast sudah ditampilkan oleh api()
  }
}

async function saveOrgSettings() {
  const body = {
    org_name: $("st_org_name").value.trim(),
    org_tagline: $("st_org_tagline").value.trim(),
    invoice_prefix: $("st_invoice_prefix").value.trim(),
    invoice_footer_note: $("st_invoice_footer").value.trim(),
    currency: $("st_currency").value,
  };
  await api("/api/settings", { method: "PUT", body: JSON.stringify(body) });
  toast("Pengaturan organisasi disimpan", "success");
}

async function saveProfile() {
  const body = {
    full_name: $("st_full_name").value.trim(),
    username: $("st_username").value.trim(),
  };
  if (!body.full_name || !body.username)
    return toast("Nama dan username wajib diisi", "error");
  const { data } = await api("/api/auth/profile", {
    method: "PUT",
    body: JSON.stringify(body),
  });
  currentUser = data;
  $("sidebarUserName").textContent = data.full_name || data.username;
  $("sidebarUserAvatar").textContent = initials(
    data.full_name || data.username,
  );
  toast("Profil berhasil diperbarui", "success");
}

async function changePassword() {
  const current_password = $("st_pw_old").value;
  const new_password = $("st_pw_new").value;
  if (!current_password || !new_password)
    return toast("Password lama dan baru wajib diisi", "error");
  if (new_password.length < 6)
    return toast("Password baru minimal 6 karakter", "error");
  await api("/api/auth/password", {
    method: "PUT",
    body: JSON.stringify({ current_password, new_password }),
  });
  toast("Password berhasil diubah", "success");
  $("st_pw_old").value = "";
  $("st_pw_new").value = "";
}

// ============ DEBOUNCE ============
const debounce = (fn, ms) => {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
};

// ============ NAMED DEBOUNCERS ============
const _debouncedStudentSearch = debounce(
  (val, status) => renderStudents(val, status),
  400,
);
const _debouncedFinSearch = debounce(
  (status, val) => renderFinance(status, val),
  400,
);
const _debouncedHRSearch = debounce(
  (val, dept, status) => renderHR(val, dept, status),
  400,
);
const _debouncedProgSearch = debounce((val) => {
  _progFilters.search = val;
  renderPrograms();
}, 400);

// ============ INIT ============
document.addEventListener("DOMContentLoaded", () => {
  // Nav clicks
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      navigate(el.dataset.page);
    });
  });

  // Modal close
  $("modalClose").addEventListener("click", closeModal);
  $("modalOverlay").addEventListener("click", (e) => {
    if (e.target === $("modalOverlay")) closeModal();
  });

  // Theme toggle
  $("themeToggle").addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = next;
    localStorage.setItem("nufa-theme", next);
  });

  // Restore theme
  const savedTheme = localStorage.getItem("nufa-theme");
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;

  // Login form
  $("loginForm").addEventListener("submit", handleLoginSubmit);

  // Logout button
  $("logoutBtn").addEventListener("click", handleLogout);

  // Check session, then start app
  checkSession();
});
