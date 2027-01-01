import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DirectSocketListener } from "./components/DirectSocketListener";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { BootGate, GuestOnly, RequireAuth, SessionKeeper } from "./components/Guards";
import { NativePlatform } from "./components/NativePlatform";
import { NetworkStatus } from "./components/NetworkStatus";
import { NotificationCenter } from "./components/NotificationCenter";
import { ToastProvider } from "./components/Toast";
import ForgotPage from "./pages/ForgotPage";
import FriendsPage from "./pages/FriendsPage";
import GamePage from "./pages/GamePage";
import LobbiesPage from "./pages/LobbiesPage";
import LobbyRoomPage from "./pages/LobbyRoomPage";
import LoginPage from "./pages/LoginPage";
import MenuPage from "./pages/MenuPage";
import MessagesPage from "./pages/MessagesPage";
import ProfilePage from "./pages/ProfilePage";
import RegisterPage from "./pages/RegisterPage";
import SplashPage from "./pages/SplashPage";

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <BootGate>
            <SessionKeeper />
            <DirectSocketListener />
            <NetworkStatus />
            <NativePlatform />
            <NotificationCenter />
            <Routes>
              <Route path="/" element={<SplashPage />} />
              <Route element={<GuestOnly />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot" element={<ForgotPage />} />
              </Route>
              <Route element={<RequireAuth />}>
                <Route path="/menu" element={<MenuPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/friends" element={<FriendsPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/lobbies" element={<LobbiesPage />} />
                <Route path="/lobby/:gameId" element={<LobbyRoomPage />} />
                <Route path="/game/:gameId" element={<GamePage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BootGate>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
