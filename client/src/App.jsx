import { Routes, Route } from "react-router-dom";
import Host from "./pages/Host";
import Join from "./pages/Join";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Host />} />
      <Route path="/join/:token" element={<Join />} />
      <Route path="*" element={<Host />} />
    </Routes>
  );
}