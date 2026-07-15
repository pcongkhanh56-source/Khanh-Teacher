import { useEffect, useState } from "react";
import { auth } from "../lib/firebase";
import { fetchClasses, fetchStudents, fetchFees } from "../lib/db";
import { ClassItem, Student, FeeRecord } from "../types";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Users, BookOpen, DollarSign, Receipt, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

export function Dashboard() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const currentMonth = format(new Date(), 'yyyy-MM');

  useEffect(() => {
    const loadData = async () => {
      const user = auth.currentUser;
      if (!user) return;
      const [cls, stu, fee] = await Promise.all([
        fetchClasses(user.uid),
        fetchStudents(user.uid),
        fetchFees(user.uid)
      ]);
      setClasses(cls);
      setStudents(stu);
      setFees(fee);
      setLoading(false);
    };
    loadData();
  }, []);

  if (loading) return <div className="animate-pulse flex space-x-4">Đang tải dữ liệu...</div>;

  const activeFees = fees.filter(f => students.some(s => s.id === f.studentId));

  const currentMonthFees = activeFees.filter(f => f.month === currentMonth);
  const totalStudents = students.length;
  const totalClasses = classes.length;
  const totalRevenueThisMonth = currentMonthFees.reduce((acc, f) => acc + f.amountPaid, 0);
  const totalDebt = activeFees.reduce((acc, f) => acc + (f.amountDue - f.amountPaid), 0);
  
  const unpaidStudents = currentMonthFees.filter(f => f.status === 'unpaid').length;
  const partialStudents = currentMonthFees.filter(f => f.status === 'partial').length;

  const topDebtors = activeFees
    .filter(f => f.amountDue > f.amountPaid)
    .reduce((acc, fee) => {
      acc[fee.studentId] = (acc[fee.studentId] || 0) + (fee.amountDue - fee.amountPaid);
      return acc;
    }, {} as Record<string, number>);

  const topDebtorsList = Object.entries(topDebtors)
    .sort(([, a], [, b]) => (b as number) - (a as number))
    .slice(0, 10)
    .map(([studentId, amount]) => ({
      student: students.find(s => s.id === studentId),
      amount
    }))
    .filter(d => d.student);

  // Chart data
  const revenueByMonth = activeFees.reduce((acc, fee) => {
    acc[fee.month] = (acc[fee.month] || 0) + fee.amountPaid;
    return acc;
  }, {} as Record<string, number>);

  const chartData = Object.entries(revenueByMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, revenue]) => ({ month, DoanhThu: revenue }));

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900">Dashboard</h2>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng học sinh</CardTitle>
            <Users className="h-4 w-4 text-gray-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStudents}</div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng số lớp</CardTitle>
            <BookOpen className="h-4 w-4 text-gray-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalClasses}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Doanh thu {currentMonth}</CardTitle>
            <DollarSign className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{totalRevenueThisMonth.toLocaleString('vi-VN')} đ</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tổng công nợ</CardTitle>
            <Receipt className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{totalDebt.toLocaleString('vi-VN')} đ</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Chưa đóng {currentMonth}</CardTitle>
            <AlertCircle className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{unpaidStudents} hs</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Đóng thiếu {currentMonth}</CardTitle>
            <AlertCircle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{partialStudents} hs</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4">
          <CardHeader>
            <CardTitle>Doanh thu theo tháng</CardTitle>
          </CardHeader>
          <CardContent className="pl-2">
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `${value / 1000}k`} />
                  <Tooltip formatter={(value: number) => [`${value.toLocaleString('vi-VN')} đ`, 'Doanh thu']} />
                  <Bar dataKey="DoanhThu" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-3">
          <CardHeader>
            <CardTitle>Top 10 học sinh còn nợ</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {topDebtorsList.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">Không có học sinh nợ</p>
              ) : (
                topDebtorsList.map((item, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">
                        {i + 1}
                      </div>
                      <div>
                        <p className="text-sm font-medium leading-none">{item.student?.name}</p>
                        <p className="text-xs text-gray-500 mt-1">{item.student?.studentCode}</p>
                      </div>
                    </div>
                    <div className="font-medium text-red-600 text-sm">
                      {(item.amount as number).toLocaleString('vi-VN')} đ
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
