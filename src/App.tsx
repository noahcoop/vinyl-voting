import { useState } from "react";
import { session } from "./api";
import NameGate from "./components/NameGate";
import Jukebox from "./components/Jukebox";
import Admin from "./components/Admin";
import Backdrop from "./components/Backdrop";

type View = { kind: "gate" } | { kind: "jukebox"; name: string } | { kind: "admin"; pw: string };

function initialView(): View {
  if (session.adminPw) return { kind: "admin", pw: session.adminPw };
  if (session.token && session.name) return { kind: "jukebox", name: session.name };
  return { kind: "gate" };
}

export default function App() {
  const [view, setView] = useState<View>(initialView);

  return (
    <>
      <Backdrop />
      {view.kind === "gate" && (
        <NameGate
          onGuest={(name) => setView({ kind: "jukebox", name })}
          onAdmin={(pw) => {
            session.adminPw = pw;
            setView({ kind: "admin", pw });
          }}
        />
      )}
      {view.kind === "jukebox" && (
        <Jukebox
          name={view.name}
          onSignOut={() => {
            session.clear();
            setView({ kind: "gate" });
          }}
        />
      )}
      {view.kind === "admin" && (
        <Admin
          pw={view.pw}
          onExit={() => {
            session.adminPw = null;
            setView(initialView());
          }}
        />
      )}
    </>
  );
}
