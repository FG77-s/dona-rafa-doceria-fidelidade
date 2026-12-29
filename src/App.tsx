import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import RegisterPage from './pages/RegisterPage';
import CounterPage from './pages/CounterPage';
import LoginPage from './pages/LoginPage';
import AdminPage from './pages/AdminPage';
import CardPage from './pages/CardPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RegisterPage />} />
        <Route path="/c/:token" element={<CardPage />} />
        <Route path="/balcao" element={<CounterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
