import { useCallback, useEffect, useState } from "react";
import { api, setToken } from "./api";
import Login from "./Login";
import Students from "./Students";
import Timetable from "./Timetable";
import SetupPage from "./SetupPage";
import Home from "./Home";
import Attendance from "./Attendance";
import Report from "./Report";
import "./App.css";
import "./screens.css";

type Page = "Home" | "Attendance" | "Students" | "Timetable" | "Report" | "Setup";

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [page, setPage] = useState<Page>("Home");
  const [courseId, setCourseId] = useState(0); // class picked on Home

  // The server enforces roles; this only decides which buttons to show.
  useEffect(() => {
    if (!loggedIn) return;
    api<{ role: string }>("/auth/me")
      .then((u) => setIsAdmin(u.role === "admin"))
      .catch(() => setIsAdmin(false));
  }, [loggedIn]);

  const signOut = useCallback(() => {
    setToken("");
    setLoggedIn(false);
    setIsAdmin(false);
    setPage("Home");
    setCourseId(0);
  }, []);

  if (!loggedIn) return <Login onLogin={() => setLoggedIn(true)} />;

  const pages: Page[] = isAdmin ? ["Home", "Attendance", "Students", "Timetable", "Report", "Setup"]
    : ["Home", "Attendance", "Students", "Timetable"];

  return (
    <>
      <header>
        <strong>Tuition Manager</strong>
        <nav className="row">
          {pages.map((p) => (
            <button key={p} disabled={p === page} onClick={() => { setCourseId(0); setPage(p); }}>{p}</button>
          ))}
        </nav>
        <button onClick={() => api("/auth/logout", {}).finally(signOut)}>Sign out</button>
      </header>
      {page === "Home" && <Home onExpired={signOut}
        onAttendance={(id) => { setCourseId(id); setPage("Attendance"); }} />}
      {page === "Attendance" && <Attendance initial={courseId} />}
      {page === "Students" && <Students onExpired={signOut} />}
      {page === "Timetable" && <Timetable />}
      {page === "Report" && <Report />}
      {page === "Setup" && <SetupPage onExpired={signOut} />}
    </>
  );
}
