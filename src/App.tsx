import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { auth } from "./lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { Layout } from "./components/Layout";
import { Dashboard } from "./pages/Dashboard";
import { Classes } from "./pages/Classes";
import { Students } from "./pages/Students";
import { Attendance } from "./pages/Attendance";
import { Fees } from "./pages/Fees";
import { Debts } from "./pages/Debts";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { Login } from "./pages/Login";

// New Pages
import { Topics } from "./pages/Topics";
import { Scores } from "./pages/Scores";
import { Assignments } from "./pages/Assignments";
import { AcademicReports } from "./pages/AcademicReports";
import { AIInsights } from "./pages/AIInsights";
import { StudentProfile } from "./pages/StudentProfile";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
      
      {/* Protected Routes */}
      <Route element={user ? <Layout user={user} /> : <Navigate to="/login" />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/classes" element={<Classes />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/:id" element={<StudentProfile />} />
        <Route path="/topics" element={<Topics />} />
        <Route path="/scores" element={<Scores />} />
        <Route path="/assignments" element={<Assignments />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/debts" element={<Debts />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/academic-reports" element={<AcademicReports />} />
        <Route path="/insights" element={<AIInsights />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
    </Routes>
  );
}
