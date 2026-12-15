import { useCallback, useEffect, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { api, getToken, setToken } from "./api";
import Login from "./Login";
import Students from "./Students";
import Timetable from "./Timetable";
import SetupPage from "./SetupPage";
import Overview from "./Overview";
import Classes from "./Classes";
import Teachers from "./Teachers";
import ClassControl from "./ClassControl";
import Report from "./Report";
import EndAlerts from "./EndAlerts";
import logoMark from "./assets/logo-mark.png";
import "./App.css";
import "./screens.css";

type Page = "Home" | "Students" | "Teachers" | "Classes" | "Timetable" | "Sessions" | "Report" | "Setup";

const NAV: { page: Page; label: string; icon: string; group: string }[] = [
  { page: "Home", label: "Overview", icon: "⌂", group: "Workspace" },
  { page: "Students", label: "Students", icon: "♙", group: "Workspace" },
  { page: "Teachers", label: "Teachers", icon: "♔", group: "Workspace" },
  { page: "Classes", label: "Classes", icon: "☰", group: "Workspace" },
  { page: "Timetable", label: "Timetable", icon: "▦", group: "Workspace" },
  { page: "Sessions", label: "Sessions", icon: "▶", group: "Workspace" },
  { page: "Report", label: "Reports & fees", icon: "▤", group: "Management" },
  { page: "Setup", label: "Settings", icon: "⚙", group: "Management" },
];

const PAGE_META: Record<Page, { title: string; subtitle: string }> = {
  Home: { title: "Overview", subtitle: "Today's classes, in the order they start." },
  Students: { title: "Students", subtitle: "Search, add and edit students and their enrolments." },
  Teachers: { title: "Teachers", subtitle: "Teacher contact details. Click a teacher to view or edit." },
  Classes: { title: "Classes", subtitle: "Every class, with its teacher, hall and students." },
  Timetable: { title: "Timetable", subtitle: "A clear view of your weekly class schedule." },
  Sessions: { title: "Sessions", subtitle: "Start, end and manage the day's sessions." },
  Report: { title: "Reports & fees", subtitle: "Review collections and keep payments up to date." },
  Setup: { title: "Settings", subtitle: "Configure classes, fees and staff access." },
};

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [page, setPage] = useState<Page>("Home");
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!loggedIn) return;

    api<{ role: string }>("/auth/me")
      .then((u) => setIsAdmin(u.role === "admin"))
      .catch(() => setIsAdmin(false));
  }, [loggedIn]);

  // Session windows ask this window for the login token when they open.
  useEffect(() => {
    if (!loggedIn) return;
    const off = listen<{ label: string }>("session-ready", (e) =>
      emit("session-auth", { label: e.payload.label, token: getToken() }));
    return () => { off.then((f) => f()); };
  }, [loggedIn]);

  const signOut = useCallback(() => {
    emit("session-signout").catch(() => {}); // closes any open session windows
    setToken("");
    setLoggedIn(false);
    setIsAdmin(false);
    setPage("Home");
    setDrawerOpen(false);
  }, []);

  if (!loggedIn) {
    return <Login onLogin={() => setLoggedIn(true)} />;
  }

  const pages = NAV.filter(
    ({ page: p }) => (p !== "Report" && p !== "Setup") || isAdmin,
  );

  const navigate = (next: Page) => {
    setPage(next);
    setDrawerOpen(false);
  };

  const meta = PAGE_META[page];

  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="app-frame">
      <EndAlerts />
      {drawerOpen && (
        <button
          className="drawer-backdrop"
          aria-label="Close navigation"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${drawerOpen ? "sidebar-open" : ""}`}
        aria-label="Main navigation"
      >
        <div className="brand">
          <div className="brand-mark"><img src={logoMark} alt="" /></div>

          <div className="brand-copy">
            <strong>ACME</strong>
            <span>INSTITUTE</span>
          </div>

          <button
            className="drawer-close"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
          >
            ×
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-icon">A</div>

          <div>
            <strong>Academy workspace</strong>
            <span>Education centre</span>
          </div>

          <span className="workspace-chevron">⌄</span>
        </div>

        <nav className="sidebar-nav">
          {(["Workspace", "Management"] as const).map((group) => (
            <div className="nav-group" key={group}>
              <p className="nav-caption">{group}</p>

              {pages
                .filter((item) => item.group === group)
                .map((item) => (
                  <button
                    key={item.page}
                    className={`nav-link ${
                      page === item.page ? "active" : ""
                    }`}
                    aria-current={
                      page === item.page ? "page" : undefined
                    }
                    onClick={() => navigate(item.page)}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      {item.icon}
                    </span>

                    <span>{item.label}</span>

                    {page === item.page && (
                      <span className="nav-active-dot" />
                    )}
                  </button>
                ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">✦</span>
            <strong>Need a hand?</strong>

            <p>
              Your workspace, organised and ready for the day.
            </p>
          </div>

          <div className="user-profile">
            <div className="user-avatar">AD</div>

            <div className="user-copy">
              <strong>Administrator</strong>
              <span>
                {isAdmin ? "Admin account" : "Staff account"}
              </span>
            </div>

            <button
              className="signout-icon"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => api("/auth/logout", {}).finally(signOut)}
            >
              ↗
            </button>
          </div>
        </div>
      </aside>

      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-toggle"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              ☰
            </button>

            <div className="breadcrumb">
              <span>Workspace</span>
              <b>/</b>
              <strong>{meta.title}</strong>
            </div>
          </div>

          <div className="topbar-right">
            <span className="today-label">{today}</span>

            <span className="status-pill">
              <i />
              All systems normal
            </span>

            <div className="topbar-avatar">AD</div>
          </div>
        </header>

        <main className="page-wrap">
          <div className="page-heading">
            <div>
              <p className="eyebrow">TUITION MANAGEMENT</p>
              <h1>{meta.title}</h1>
              <p className="page-subtitle">{meta.subtitle}</p>
            </div>
          </div>

          {page === "Home" && <Overview onExpired={signOut} />}

          {page === "Students" && <Students onExpired={signOut} />}

          {page === "Teachers" && <Teachers onExpired={signOut} />}

          {page === "Classes" && <Classes onExpired={signOut} />}

          {page === "Timetable" && <Timetable />}

          {page === "Sessions" && <ClassControl onExpired={signOut} />}

          {page === "Report" && <Report />}

          {page === "Setup" && (
            <SetupPage onExpired={signOut} />
          )}
        </main>
      </div>
    </div>
  );
}
