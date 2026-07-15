import { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { fetchClasses, fetchStudents, fetchFees } from "../lib/db";
import { ClassItem, Student, FeeRecord } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { toast } from "sonner";
import { MessageSquare, Bot, Copy } from "lucide-react";

export function Debts() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [filterClass, setFilterClass] = useState("all");

  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [activeFee, setActiveFee] = useState<FeeRecord | null>(null);
  const [aiMessage, setAiMessage] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStyle, setAiStyle] = useState<"polite" | "friendly">("polite");

  const loadData = async () => {
    if (!auth.currentUser) return;
    const [cls, stu, f] = await Promise.all([
      fetchClasses(auth.currentUser.uid),
      fetchStudents(auth.currentUser.uid),
      // Fetch all fees to find all debts
      fetchFees(auth.currentUser.uid)
    ]);
    setClasses(cls);
    setStudents(stu);
    setFees(f);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const generateMessage = async (fee: FeeRecord, style: "polite" | "friendly") => {
    const student = students.find(s => s.id === fee.studentId);
    if (!student) return;
    
    setAiLoading(true);
    setAiStyle(style);
    
    try {
      const response = await fetch('/api/generate-reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.name,
          month: fee.month,
          amount: `${(fee.amountDue - fee.amountPaid).toLocaleString('vi-VN')} đ`,
          style
        })
      });
      
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      setAiMessage(data.message);
    } catch (err) {
      console.error(err);
      toast.error("Không thể tạo tin nhắn. Vui lòng thử lại.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleOpenAi = (fee: FeeRecord) => {
    setActiveFee(fee);
    setAiDialogOpen(true);
    setAiMessage("");
    generateMessage(fee, "polite");
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(aiMessage);
    toast.success("Đã copy tin nhắn Zalo");
  };

  if (loading) return <div>Đang tải...</div>;

  const debtFees = fees.filter(f => f.status !== 'paid');
  const filteredDebts = debtFees.filter(f => filterClass === "all" || f.classId === filterClass);

  // Group by student across all months
  const studentDebts = filteredDebts.reduce((acc, fee) => {
    if (!acc[fee.studentId]) {
      acc[fee.studentId] = { totalDebt: 0, months: [], records: [] };
    }
    acc[fee.studentId].totalDebt += (fee.amountDue - fee.amountPaid);
    acc[fee.studentId].months.push(fee.month);
    acc[fee.studentId].records.push(fee);
    return acc;
  }, {} as Record<string, { totalDebt: number, months: string[], records: FeeRecord[] }>);

  const flatDebtList = Object.entries(studentDebts).map(([studentId, data]: [string, any]) => {
    const student = students.find(s => s.id === studentId);
    const cls = classes.find(c => c.id === student?.classId);
    return {
      student,
      cls,
      totalDebt: data.totalDebt,
      months: data.months,
      records: data.records
    };
  }).filter(item => item.student).sort((a,b) => b.totalDebt - a.totalDebt);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý công nợ</h2>
      </div>

      <div className="w-full sm:w-64">
        <Select value={filterClass} onValueChange={setFilterClass}>
          <SelectTrigger>
            <SelectValue placeholder="Lọc theo lớp" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả lớp</SelectItem>
            {classes.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-4 font-medium">Học sinh</th>
                <th className="px-6 py-4 font-medium">Lớp</th>
                <th className="px-6 py-4 font-medium">Số tháng nợ</th>
                <th className="px-6 py-4 font-medium">Tổng tiền nợ</th>
                <th className="px-6 py-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {flatDebtList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    Không có học sinh nào đang nợ học phí.
                  </td>
                </tr>
              ) : (
                flatDebtList.map((item, idx) => (
                  <tr key={idx} className="hover:bg-gray-50/50">
                    <td className="px-6 py-4 font-medium text-gray-900">{item.student?.name}</td>
                    <td className="px-6 py-4 text-gray-600">{item.cls?.name}</td>
                    <td className="px-6 py-4">
                      <span className="font-medium text-red-600">{item.months.length} tháng</span>
                      <div className="text-xs text-gray-500 mt-1">{item.months.join(", ")}</div>
                    </td>
                    <td className="px-6 py-4 text-red-600 font-bold text-base">{item.totalDebt.toLocaleString('vi-VN')} đ</td>
                    <td className="px-6 py-4 text-right">
                      {/* Using the most recent debt record to generate AI message */}
                      <Button size="sm" onClick={() => handleOpenAi(item.records[item.records.length - 1])} className="bg-blue-50 text-blue-600 hover:bg-blue-100 h-8">
                        <Bot className="w-4 h-4 mr-1.5" /> Nhắc nợ AI
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-blue-600" />
              AI Nhắc học phí
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 pt-4">
            <div className="bg-blue-50/50 p-4 rounded-lg border border-blue-100 flex items-center justify-between text-sm">
              <div>
                <p className="text-gray-500">Học sinh: <span className="font-medium text-gray-900">{students.find(s => s.id === activeFee?.studentId)?.name}</span></p>
                <p className="text-gray-500 mt-1">Nợ tháng: <span className="font-medium text-gray-900">{activeFee?.month}</span></p>
              </div>
              <div className="text-right">
                <p className="text-gray-500">Số tiền: <span className="font-bold text-red-600">{((activeFee?.amountDue || 0) - (activeFee?.amountPaid || 0)).toLocaleString('vi-VN')} đ</span></p>
              </div>
            </div>

            <Tabs value={aiStyle} onValueChange={(val) => generateMessage(activeFee!, val as any)} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="polite">Trang trọng / Lịch sự</TabsTrigger>
                <TabsTrigger value="friendly">Gần gũi / Thân thiện</TabsTrigger>
              </TabsList>
              
              <div className="mt-4 min-h-[120px] bg-gray-50 border rounded-xl p-4 relative">
                {aiLoading ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  </div>
                ) : (
                  <p className="text-gray-700 whitespace-pre-wrap">{aiMessage}</p>
                )}
              </div>
            </Tabs>

            <div className="flex justify-between items-center pt-2">
              <Button variant="ghost" className="text-gray-500 hover:text-blue-600" onClick={() => generateMessage(activeFee!, aiStyle)} disabled={aiLoading}>
                Tạo lại
              </Button>
              <Button onClick={handleCopy} disabled={!aiMessage || aiLoading} className="bg-blue-600 hover:bg-blue-700">
                <Copy className="w-4 h-4 mr-2" /> Copy tin nhắn Zalo
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
