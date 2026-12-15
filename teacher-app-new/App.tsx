import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StatusBar, View } from "react-native";
import { restoreToken, saveToken } from "./src/api";
import type { Session } from "./src/api";
import Login from "./src/Login";
import Sessions from "./src/Sessions";
import SessionDetail from "./src/SessionDetail";
import { c } from "./src/theme";

export default function App() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [open, setOpen] = useState<{ session: Session; date: string } | null>(null);

  useEffect(() => {
    restoreToken().then((has) => { setSignedIn(has); setReady(true); });
  }, []);

  const signOut = useCallback(() => {
    saveToken("");
    setOpen(null);
    setSignedIn(false);
  }, []);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: "center" }}><ActivityIndicator color={c.lime} /></View>;
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar barStyle="light-content" />
      {!signedIn ? <Login onLogin={() => setSignedIn(true)} />
        : open ? <SessionDetail initial={open.session} date={open.date} onBack={() => setOpen(null)} onSignOut={signOut} />
        : <Sessions onOpen={(session, date) => setOpen({ session, date })} onSignOut={signOut} />}
    </View>
  );
}
