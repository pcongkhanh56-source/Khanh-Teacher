import { Outlet, Link, useLocation } from "react-router-dom";
import { User } from "firebase/auth";
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  CalendarCheck, 
  CreditCard, 
  Receipt,
  Settings,
  LogOut,
  Menu,
  Brain,
  FileCheck,
  BookMarked,
  LineChart
} from "lucide-react";
import { auth, signOut } from "../lib/firebase";
import { useState } from "react";
import { Button } from "./ui/button";

const NAV_ITEMS = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Lớp học", path: "/classes", icon: BookOpen },
  { name: "Học sinh", path: "/students", icon: Users },
  { name: "Chủ đề", path: "/topics", icon: BookMarked },
  { name: "Điểm số", path: "/scores", icon: FileCheck },
  { name: "Bài tập", path: "/assignments", icon: BookOpen },
  { name: "Điểm danh", path: "/attendance", icon: CalendarCheck },
  { name: "Học phí", path: "/fees", icon: CreditCard },
  { name: "Công nợ", path: "/debts", icon: Receipt },
  { name: "Báo cáo điểm", path: "/academic-reports", icon: LineChart },
  { name: "Báo cáo thu", path: "/reports", icon: LayoutDashboard },
  { name: "AI Insights", path: "/insights", icon: Brain },
  { name: "Cài đặt", path: "/settings", icon: Settings },
];

export function Layout({ user }: { user: User }) {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await signOut(auth);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-r">
      <div className="flex h-16 items-center border-b px-6">
        <h1 className="text-lg font-bold text-blue-600 flex items-center gap-2">
          <BookOpen className="w-6 h-6" />
          FeeManager
        </h1>
      </div>
      <nav className="flex-1 space-y-1 p-4 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = location.pathname === item.path || (item.path !== "/" && location.pathname.startsWith(item.path));
          return (
            <Link
              key={item.name}
              to={item.path}
              onClick={() => setIsMobileMenuOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-blue-50 text-blue-700"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              <item.icon className={`h-5 w-5 ${isActive ? "text-blue-600" : "text-gray-400"}`} />
              {item.name}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-4">
        <div className="flex items-center gap-3 px-3 py-2">
          <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}`} alt="Avatar" className="h-10 w-10 rounded-full" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{user.displayName}</p>
            <p className="text-xs text-gray-500 truncate">{user.email}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="h-5 w-5" />
          Đăng xuất
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden print:h-auto print:overflow-visible print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 flex-shrink-0 print:hidden">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer (Custom since Shadcn Sheet isn't installed) */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex print:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setIsMobileMenuOpen(false)}></div>
          <div className="relative flex w-64 flex-col bg-white h-full transform transition-transform">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden print:h-auto print:overflow-visible">
        {/* Mobile Header */}
        <header className="md:hidden flex h-16 items-center justify-between border-b bg-white px-4 print:hidden">
          <h1 className="text-lg font-bold text-blue-600 flex items-center gap-2">
            <BookOpen className="w-6 h-6" />
            FeeManager
          </h1>
          <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(true)}>
            <Menu className="h-6 w-6" />
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 print:p-0 print:overflow-visible">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
