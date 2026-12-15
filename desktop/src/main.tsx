import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import SessionWindow from "./SessionWindow";

// A session window is the same app opened with ?session=<class>&date=<day>.
const params = new URLSearchParams(window.location.search);
const session = Number(params.get("session"));

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {session ? <SessionWindow courseId={session} date={params.get("date") ?? ""} /> : <App />}
  </React.StrictMode>,
);
