import { useSession } from "./game/useSession";
import Home from "./components/Home";
import Lobby from "./components/Lobby";
import GameScreen from "./components/GameScreen";

export default function App() {
  const session = useSession();
  const { mode, state } = session;

  if (mode === "menu" || !state) return <Home session={session} />;
  if (state.phase === "lobby") return <Lobby session={session} />;
  // key by game so animation state resets between sessions
  return <GameScreen session={session} state={state} />;
}
