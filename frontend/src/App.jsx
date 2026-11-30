
import { useEffect, useState } from "react";
import {
  LayoutDashboard, CalendarDays, Users, Scissors, Settings,
  Clock, IndianRupee, RefreshCw, Menu, X, Plus, Pencil,
  Ban, Trash2, Sparkles, Flower2, Hand, Star
} from "lucide-react";
import api from "./api";
import "./App.css";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const emptyForm = {
  name: "", phone: "", email: "", notes: "",
  serviceId: "", customerId: "", startTime: "",
  description: "", durationMinutes: 30, price: 0,
  businessName: "", openingTime: "09:00",
  closingTime: "20:00", timezone: "Asia/Kolkata",
  workingDays: [1, 2, 3, 4, 5, 6]
};

function toLocalInput(date) {
  if (!date) return "";
  const d = new Date(date);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function getBusinessDateTime(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(date).replace(", ", "T");
}
function getAvailableTimeSlots(date, duration, appointments, settings, editingId) {
  if (!date || !settings) return [];

  const workingDays = settings.workingDays || [1, 2, 3, 4, 5, 6];

  // Check whether the selected date is a working day.
  const selectedDate = new Date(`${date}T12:00:00+05:30`);

  if (!workingDays.includes(selectedDate.getUTCDay())) {
    return [];
  }

  const [openHour, openMinute] = (settings.openingTime || "09:00")
    .split(":").map(Number);

  const [closeHour, closeMinute] = (settings.closingTime || "20:00")
    .split(":").map(Number);

  const openingMinutes = openHour * 60 + openMinute;
  const closingMinutes = closeHour * 60 + closeMinute;

  const slots = [];

  // Start at the next valid 30-minute interval.
  const firstSlot = Math.ceil(openingMinutes / 30) * 30;

  for (
    let minutes = firstSlot;
    minutes + duration <= closingMinutes;
    minutes += 30
  ) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;

    const time =
      `${String(hour).padStart(2, "0")}:` +
      `${String(minute).padStart(2, "0")}`;

    const start = new Date(`${date}T${time}:00+05:30`);
    const end = new Date(start.getTime() + duration * 60 * 1000);

    // Do not offer past times.
    if (start <= new Date()) continue;

    // Check whether this time overlaps another appointment.
    const isBooked = appointments.some(appointment => {
      if (
        appointment.status === "cancelled" ||
        appointment._id === editingId
      ) {
        return false;
      }

      const existingStart = new Date(appointment.startTime);
      const existingEnd = new Date(appointment.endTime);

      return start < existingEnd && end > existingStart;
    });

    if (!isBooked) {
      slots.push(time);
    }
  }

  return slots;
}
function App() {
  const [activePage, setActivePage] = useState("Overview");
  const [appointments, setAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [formType, setFormType] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const navigation = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Appointments", icon: CalendarDays },
    { name: "Customers", icon: Users },
    { name: "Services", icon: Scissors },
    { name: "Settings", icon: Settings }
  ];

  async function loadDashboard() {
    try {
      setLoading(true);
      setError("");
      const [a, c, s, st] = await Promise.all([
        api.get("/appointments"),
        api.get("/customers"),
        api.get("/services"),
        api.get("/settings")
      ]);
      setAppointments(a.data.data || []);
      setCustomers(c.data.data || []);
      setServices(s.data.data || []);
      setSettings(st.data.data || null);
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Unable to load data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadDashboard(); }, []);

  function showNotice(message) {
    setNotice(message);
    setTimeout(() => setNotice(""), 4000);
  }

  function openForm(type, record = null) {
    setFormType(type);
    setEditingId(record?._id || null);
    let data = { ...emptyForm };

    if (type === "appointment" && record) {
      data = {
        ...data,
        startTime: toLocalInput(record.startTime),
        notes: record.notes || ""
      };
    } else if (type === "appointment") {
      const nextSlot = new Date(Date.now() + 60 * 60 * 1000);
nextSlot.setMinutes(nextSlot.getMinutes() < 30 ? 30 : 0);
if (nextSlot.getMinutes() === 0) {
  nextSlot.setHours(nextSlot.getHours() + 1);
}
nextSlot.setSeconds(0, 0);
data.startTime = toLocalInput(nextSlot);
    }

    if (type === "customer" && record) {
      data = { ...data, ...record };
    }

    if (type === "service" && record) {
      data = { ...data, ...record };
    }

    if (type === "settings" && settings) {
      data = {
        ...data,
        businessName: settings.businessName || "",
        openingTime: settings.openingTime || "09:00",
        closingTime: settings.closingTime || "20:00",
        timezone: settings.timezone || "Asia/Kolkata",
        workingDays: settings.workingDays || [1, 2, 3, 4, 5, 6]
      };
    }

    setFormData(data);
  }

  function closeForm() {
    setFormType("");
    setEditingId(null);
    setFormData(emptyForm);
  }

  function updateField(event) {
    const { name, value } = event.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  }

  function toggleDay(day) {
    setFormData(prev => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter(d => d !== day)
        : [...prev.workingDays, day].sort()
    }));
  }

  async function saveForm(event) {
    event.preventDefault();
    setSaving(true);

    try {
      if (formType === "appointment") {
        const payload = {
          startTime: new Date(formData.startTime).toISOString(),
          notes: formData.notes
        };

        if (editingId) {
          await api.put(`/appointments/${editingId}`, payload);
          showNotice("Appointment updated successfully.");
        } else {
          await api.post("/appointments", {
            customerId: formData.customerId,
            serviceId: formData.serviceId,
            ...payload
          });
          showNotice("Appointment created successfully.");
        }
      }

      if (formType === "customer") {
        const payload = {
          name: formData.name,
          phone: formData.phone,
          email: formData.email,
          notes: formData.notes
        };

        if (editingId) {
          await api.put(`/customers/${editingId}`, payload);
          showNotice("Customer updated successfully.");
        } else {
          await api.post("/customers", payload);
          showNotice("Customer added successfully.");
        }
      }

      if (formType === "service") {
        const payload = {
          name: formData.name,
          description: formData.description,
          durationMinutes: Number(formData.durationMinutes),
          price: Number(formData.price)
        };

        if (editingId) {
          await api.put(`/services/${editingId}`, payload);
          showNotice("Service updated successfully.");
        } else {
          await api.post("/services", payload);
          showNotice("Service added successfully.");
        }
      }

      if (formType === "settings") {
        await api.put("/settings", {
          businessName: formData.businessName,
          openingTime: formData.openingTime,
          closingTime: formData.closingTime,
          timezone: formData.timezone,
          workingDays: formData.workingDays
        });
        showNotice("Business settings saved successfully.");
      }

      closeForm();
      await loadDashboard();
    } catch (err) {
      showNotice(err.response?.data?.message || err.message || "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function cancelAppointment(id) {
    if (!window.confirm("Are you sure you want to cancel this appointment?")) return;
    try {
      await api.patch(`/appointments/${id}/cancel`);
      showNotice("Appointment cancelled.");
      await loadDashboard();
    } catch (err) {
      showNotice(err.response?.data?.message || "Could not cancel appointment.");
    }
  }

  async function deactivateService(id) {
    if (!window.confirm("Deactivate this service?")) return;
    try {
      await api.delete(`/services/${id}`);
      showNotice("Service deactivated.");
      await loadDashboard();
    } catch (err) {
      showNotice(err.response?.data?.message || "Could not deactivate service.");
    }
  }

  function formatDate(date) {
    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit", month: "short", year: "numeric"
    });
  }

  function formatTime(date) {
    return new Date(date).toLocaleTimeString("en-IN", {
      hour: "2-digit", minute: "2-digit", hour12: true,
      timeZone: settings?.timezone || "Asia/Kolkata"
    });
  }

  const confirmed = appointments.filter(a => a.status === "confirmed");
  const today = new Date().toLocaleDateString("en-IN", { timeZone: settings?.timezone || "Asia/Kolkata" });
  const todayAppointments = appointments.filter(a =>
    a.status !== "cancelled" &&
    new Date(a.startTime).toLocaleDateString("en-IN", { timeZone: settings?.timezone || "Asia/Kolkata" }) === today
  );
  const bookingValue = confirmed.reduce((sum, a) => sum + (a.service?.price || 0), 0);

  function AppointmentTable({ rows }) {
    return (
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Customer</th><th>Service</th><th>Date</th>
              <th>Time</th><th>Amount</th><th>Status</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(a => (
              <tr key={a._id}>
                <td><strong>{a.customer?.name || "Unknown"}</strong></td>
                <td>{a.service?.name || "Unknown"}</td>
                <td>{formatDate(a.startTime)}</td>
                <td>{formatTime(a.startTime)} – {formatTime(a.endTime)}</td>
                <td>₹{a.service?.price || 0}</td>
                <td><span className={`status-badge ${a.status}`}>{a.status}</span></td>
                <td className="action-cell">
                  {a.status !== "cancelled" && (
                    <>
                      <button className="icon-button" title="Reschedule / edit" onClick={() => openForm("appointment", a)}><Pencil size={16} /></button>
                      <button className="icon-button danger" title="Cancel appointment" onClick={() => cancelAppointment(a._id)}><Ban size={16} /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="empty-message">No appointments found.</p>}
      </div>
    );
  }

  function renderOverview() {
    return (
      <>
        <div className="welcome-section">
          <div><h2>Good day!</h2><p>Here's what's happening at your business today.</p></div>
          <button className="refresh-button" onClick={loadDashboard}><RefreshCw size={16} /> Refresh</button>
        </div>
        <div className="stats-grid">
          <StatCard title="Total Appointments" value={appointments.length} icon={<CalendarDays />} color="purple" />
          <StatCard title="Today's Appointments" value={todayAppointments.length} icon={<Clock />} color="blue" />
          <StatCard title="Total Customers" value={customers.length} icon={<Users />} color="green" />
          <StatCard title="Confirmed Booking Value" value={`₹${bookingValue.toLocaleString("en-IN")}`} icon={<IndianRupee />} color="orange" />
        </div>
        <div className="content-card">
          <div className="card-heading">
            <div><h3>Recent Appointments</h3><p>Your latest booking activity</p></div>
            <button className="text-button" onClick={() => setActivePage("Appointments")}>View all</button>
          </div>
          <AppointmentTable rows={appointments.slice(0, 6)} />
        </div>
        <div className="content-card">
          <div className="card-heading"><div><h3>Your Services</h3><p>Currently active services</p></div></div>
          <div className="service-grid">
            {services.slice(0, 4).map(s => (
              <div className="service-card" key={s._id}>
                {(() => {
  const name = (s.name || "").toLowerCase();

  if (name.includes("facial") || name.includes("skin")) {
    return <Sparkles size={20} />;
  } else if (name.includes("spa")) {
    return <Flower2 size={20} />;
  } else if (name.includes("massage")) {
    return <Hand size={20} />;
  } else if (name.includes("nail") || name.includes("manicure")) {
    return <Hand size={20} />;
  } else if (name.includes("hair") || name.includes("cut")) {
    return <Scissors size={20} />;
  }

  return <Star size={20} />;
})()}
<h4>{s.name}</h4>
                <p>{s.durationMinutes} minutes</p><strong>₹{s.price}</strong>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  function renderAppointments() {
    return (
      <div className="content-card">
        <div className="card-heading">
          <div><h3>All Appointments</h3><p>Manage your salon bookings</p></div>
          <button className="primary-button" onClick={() => openForm("appointment")}><Plus size={17} /> New appointment</button>
        </div>
        <AppointmentTable rows={appointments} />
      </div>
    );
  }

  function renderCustomers() {
    return (
      <div className="content-card">
        <div className="card-heading">
          <div><h3>Customers</h3><p>{customers.length} registered customers</p></div>
          <button className="primary-button" onClick={() => openForm("customer")}><Plus size={17} /> Add customer</button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Registered</th><th>Action</th></tr></thead>
            <tbody>
              {customers.map(c => (
                <tr key={c._id}>
                  <td><strong>{c.name}</strong></td><td>{c.phone}</td><td>{c.email || "—"}</td>
                  <td>{c.createdAt ? formatDate(c.createdAt) : "—"}</td>
                  <td><button className="icon-button" title="Edit customer" onClick={() => openForm("customer", c)}><Pencil size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {customers.length === 0 && <p className="empty-message">No customers found.</p>}
        </div>
      </div>
    );
  }

  function renderServices() {
    return (
      <div className="content-card">
        <div className="card-heading">
          <div><h3>Services</h3><p>Manage your salon services and prices</p></div>
          <button className="primary-button" onClick={() => openForm("service")}><Plus size={17} /> Add service</button>
        </div>
        <div className="service-grid">
          {services.map(s => (
            <div className="service-card" key={s._id}>
              {(() => {
  const name = (s.name || "").trim().toLowerCase();

  if (name.includes("facial") || name.includes("skin")) {
    return <Sparkles size={22} />;
  }

  if (name.includes("spa")) {
    return <Flower2 size={22} />;
  }

  if (name.includes("massage")) {
    return <Hand size={22} />;
  }

  if (name.includes("nail") || name.includes("manicure")) {
    return <Hand size={22} />;
  }

  if (name.includes("hair") || name.includes("cut")) {
    return <Scissors size={22} />;
  }

  return <Star size={22} />;
})()}
<h4>{s.name}</h4>
              <p>{s.description || "Professional service"}</p>
              <p>{s.durationMinutes} minutes</p><strong>₹{s.price}</strong>
              <div className="service-actions">
                <button className="icon-button" title="Edit service" onClick={() => openForm("service", s)}><Pencil size={16} /></button>
                <button className="icon-button danger" title="Deactivate service" onClick={() => deactivateService(s._id)}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
        {services.length === 0 && <p className="empty-message">No active services found.</p>}
      </div>
    );
  }

  function renderSettings() {
    return (
      <div className="content-card">
        <div className="card-heading">
          <div><h3>Business Settings</h3><p>Configure your salon's operating hours</p></div>
          <button className="primary-button" onClick={() => openForm("settings")}><Pencil size={16} /> Edit settings</button>
        </div>
        {settings && (
          <div className="settings-list">
            <div className="settings-row"><span>Business Name</span><strong>{settings.businessName}</strong></div>
            <div className="settings-row"><span>Opening Time</span><strong>{settings.openingTime}</strong></div>
            <div className="settings-row"><span>Closing Time</span><strong>{settings.closingTime}</strong></div>
            <div className="settings-row"><span>Timezone</span><strong>{settings.timezone}</strong></div>
            <div className="settings-row"><span>Working Days</span><strong>{(settings.workingDays || []).map(d => DAYS[d].slice(0, 3)).join(", ")}</strong></div>
          </div>
        )}
      </div>
    );
  }

  function renderFormFields() {
    const selectedDate = formData.startTime?.split("T")[0] || "";
const selectedTime = formData.startTime?.split("T")[1] || "";

const editingAppointment = appointments.find(
  appointment => appointment._id === editingId
);

const appointmentServiceId =
  editingAppointment?.service?._id || editingAppointment?.service;

const selectedService =
  services.find(service => service._id === formData.serviceId) ||
  services.find(service => service._id === appointmentServiceId);

const serviceDuration = selectedService?.durationMinutes || 30;

const availableSlots = getAvailableTimeSlots(
  selectedDate,
  serviceDuration,
  appointments,
  settings,
  editingId
);
    if (formType === "appointment") {
      return (
        <>
          {!editingId && <>
            <label>Customer<select name="customerId" value={formData.customerId} onChange={updateField} required>
              <option value="">Select customer</option>
              {customers.map(c => <option key={c._id} value={c._id}>{c.name} — {c.phone}</option>)}
            </select></label>
            
<div className="service-picker">
  <span className="field-title">Choose a service</span>
  <div className="service-choice-grid">
    {services.map(service => (
      <button
        type="button"
        key={service._id}
        className={`service-choice ${formData.serviceId === service._id ? "selected" : ""}`}
        onClick={() => setFormData(prev => ({
          ...prev,
          serviceId: service._id
        }))}
      >
        <Scissors size={22} />
        <strong>{service.name}</strong>
        <span>{service.durationMinutes} minutes</span>
        <b>₹{service.price}</b>
        {formData.serviceId === service._id && (
          <span className="selected-label">Selected ✓</span>
        )}
      </button>
    ))}
  </div>
</div>

          </>}
          
<label>
  Appointment date
  <input
    type="date"
    value={selectedDate}
    min={getBusinessDateTime(new Date()).split("T")[0]}
    onChange={(e) =>
      setFormData(prev => ({
        ...prev,
        startTime: `${e.target.value}T`
      }))
    }
    required
  />
</label>

<label>
  Available time
  <select
    value={selectedTime}
    onChange={(e) =>
      setFormData(prev => ({
        ...prev,
        startTime: `${selectedDate}T${e.target.value}`
      }))
    }
    required
    disabled={!selectedDate || (!editingId && !formData.serviceId)}
  >
    <option value="">Select a time</option>
    {availableSlots.map(time => (
      <option key={time} value={time}>
        {time}
      </option>
    ))}
  </select>
  {selectedDate && availableSlots.length === 0 && (
    <span className="form-hint">
      No available times for this date. Try another date.
    </span>
  )}
</label>

          <label>Notes<textarea name="notes" value={formData.notes} onChange={updateField} /></label>
          {editingId && <p className="form-hint">You can change the booking time and notes. Customer and service remain unchanged.</p>}
          {!editingId && (customers.length === 0 || services.length === 0) && <p className="form-hint">Add at least one customer and one service before creating an appointment.</p>}
        </>
      );
    }

    if (formType === "customer") return (
      <>
        <label>Customer name<input name="name" value={formData.name} onChange={updateField} required /></label>
        <label>Phone number<input name="phone" value={formData.phone} onChange={updateField} required /></label>
        <label>Email<input type="email" name="email" value={formData.email || ""} onChange={updateField} /></label>
        <label>Notes<textarea name="notes" value={formData.notes || ""} onChange={updateField} /></label>
      </>
    );

    if (formType === "service") return (
      <>
        <label>Service name<input name="name" value={formData.name} onChange={updateField} required /></label>
        <label>Description<textarea name="description" value={formData.description || ""} onChange={updateField} /></label>
        <label>Duration (minutes)<input type="number" min="1" name="durationMinutes" value={formData.durationMinutes} onChange={updateField} required /></label>
        <label>Price (₹)<input type="number" min="0" name="price" value={formData.price} onChange={updateField} required /></label>
      </>
    );

    if (formType === "settings") return (
      <>
        <label>Business name<input name="businessName" value={formData.businessName} onChange={updateField} required /></label>
        <label>Opening time<input type="time" name="openingTime" value={formData.openingTime} onChange={updateField} required /></label>
        <label>Closing time<input type="time" name="closingTime" value={formData.closingTime} onChange={updateField} required /></label>
        <label>Timezone<input name="timezone" value={formData.timezone} onChange={updateField} required /></label>
        <div className="day-picker"><strong>Working days</strong>
          <div className="day-options">
            {DAYS.map((day, index) => (
              <label key={day} className="day-option">
                <input type="checkbox" checked={formData.workingDays.includes(index)} onChange={() => toggleDay(index)} />
                {day.slice(0, 3)}
              </label>
            ))}
          </div>
        </div>
      </>
    );
    return null;
  }

  function pageContent() {
    if (loading) return <div className="loading">Loading your SlotFlow dashboard...</div>;
    if (error) return <div className="error-card"><h3>Unable to load dashboard</h3><p>{error}</p><button className="refresh-button" onClick={loadDashboard}>Try again</button></div>;

    switch (activePage) {
      case "Appointments": return renderAppointments();
      case "Customers": return renderCustomers();
      case "Services": return renderServices();
      case "Settings": return renderSettings();
      default: return renderOverview();
    }
  }

  return (
    <div className="app-layout">
      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-icon">S</div><span>SlotFlow</span>
          <button className="close-sidebar" onClick={() => setSidebarOpen(false)}><X size={20} /></button>
        </div>
        <p className="nav-label">MENU</p>
        <nav>{navigation.map(item => {
          const Icon = item.icon;
          return <button key={item.name} className={`nav-item ${activePage === item.name ? "active" : ""}`} onClick={() => { setActivePage(item.name); setSidebarOpen(false); }}>
            <Icon size={19} /><span>{item.name}</span>
          </button>;
        })}</nav>
        <div className="sidebar-bottom"><div className="business-profile"><div className="profile-avatar">S</div>
          <div><strong>{settings?.businessName || "SlotFlow Studio"}</strong><span>Business account</span></div>
        </div></div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="menu-button" onClick={() => setSidebarOpen(true)}><Menu size={22} /></button>
          <div><h1>{activePage}</h1><p>Manage your business with SlotFlow</p></div>
          <div className="topbar-right"><span className="online-indicator" /><span>Dashboard</span></div>
        </header>
        {notice && <div className="notice-message">{notice}</div>}
        <section className="page-content">{pageContent()}</section>
        <footer className="footer">SlotFlow © 2026 · Smart appointment management</footer>
      </main>

      {formType && (
        <div className="modal-backdrop" onClick={closeForm}>
          <div className="form-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-heading">
              <h2>{editingId ? "Edit" : "Add"} {formType === "appointment" ? "Appointment" : formType === "customer" ? "Customer" : formType === "service" ? "Service" : "Business Settings"}</h2>
              <button className="icon-button" onClick={closeForm}><X size={20} /></button>
            </div>
            <form onSubmit={saveForm}>
              {renderFormFields()}
              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={closeForm}>Cancel</button>
                <button type="submit" className="primary-button" disabled={saving || (formType === "appointment" && !editingId && (!customers.length || !services.length))}>
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


function StatCard({ title, value, icon, color }) {
  return (
    <div className={`stat-card stat-card-${color}`}>
      <div className="stat-card-top">
        <span>{title}</span>
        <div className="stat-icon">{icon}</div>
      </div>

      <div className="stat-card-bottom">
        <h2>{value}</h2>
        <span className="stat-card-caption">Live business overview</span>
      </div>

      <div className="stat-card-decoration" />
    </div>
  );
}
export default App;