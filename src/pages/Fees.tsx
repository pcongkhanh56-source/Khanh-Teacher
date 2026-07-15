import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { fetchClasses, fetchStudents, fetchFees, createFeeRecordsForMonth } from "../lib/db";
import { ClassItem, Student, FeeRecord } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { doc, updateDoc } from "firebase/firestore";
import { format } from "date-fns";
import { toast } from "sonner";
import { Search } from "lucide-react";

export function Fees() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [filterClass, setFilterClass] = useState("all");
  const [search, setSearch] = useState("");

  const [isPayDialogOpen, setIsPayDialogOpen] = useState(false);
  const [activeFee, setActiveFee] = useState<FeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState("");

  const loadData = async () => {
    if (!auth.currentUser) return;
    const [cls, stu, f] = await Promise.all([
      fetchClasses(auth.currentUser.uid),
      fetchStudents(auth.currentUser.uid),
      fetchFees(auth.currentUser.uid, selectedMonth)
    ]);
    setClasses(cls);
    setStudents(stu);
    setFees(f);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [selectedMonth]);

  const handleGenerateFees = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    await createFeeRecordsForMonth(auth.currentUser.uid, selectedMonth);
    toast.success(`Đã khởi tạo học phí tháng ${selectedMonth}`);
    await loadData();
  };

  const handleOpenPay = (fee: FeeRecord) => {
    setActiveFee(fee);
    setPayAmount((fee.amountDue - fee.amountPaid).toString());
    setIsPayDialogOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFee || !auth.currentUser) return;
    const amount = Number(payAmount);
    if (isNaN(amount) || amount < 0) return toast.error("Số tiền không hợp lệ");

    const newAmountPaid = activeFee.amountPaid + amount;
    let newStatus = activeFee.status;
    if (newAmountPaid >= activeFee.amountDue) newStatus = "paid";
    else if (newAmountPaid > 0) newStatus = "partial";

    try {
      await updateDoc(doc(db, "fees", activeFee.id), {
        amountPaid: newAmountPaid,
        status: newStatus,
        paymentDate: format(new Date(), 'yyyy-MM-dd')
      });
      toast.success("Cập nhật thanh toán thành công");
      setIsPayDialogOpen(false);
      loadData();
    } catch (err) {
      console.error(err);
      toast.error("Lỗi cập nhật");
    }
  };

  if (loading && classes.length === 0) return <div>Đang tải...</div>;

  const filteredFees = fees.filter(f => {
    const student = students.find(s => s.id === f.studentId);
    if (!student) return false;
    const matchSearch = student.name.toLowerCase().includes(search.toLowerCase()) || student.studentCode.toLowerCase().includes(search.toLowerCase());
    const matchClass = filterClass === "all" || f.classId === filterClass;
    return matchSearch && matchClass;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý học phí</h2>
        <Button onClick={handleGenerateFees} className="bg-blue-600 hover:bg-blue-700">
          Tạo kỳ thu {selectedMonth}
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="w-full sm:w-48">
          <Input type="month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} />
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
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
          <Input 
            placeholder="Tìm theo tên học sinh..." 
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-4 font-medium">Học sinh</th>
                <th className="px-6 py-4 font-medium">Lớp</th>
                <th className="px-6 py-4 font-medium">Phải đóng</th>
                <th className="px-6 py-4 font-medium">Đã đóng</th>
                <th className="px-6 py-4 font-medium">Còn thiếu</th>
                <th className="px-6 py-4 font-medium">Trạng thái</th>
                <th className="px-6 py-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredFees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                    Chưa có dữ liệu học phí tháng {selectedMonth}. Hãy bấm "Tạo kỳ thu".
                  </td>
                </tr>
              ) : (
                filteredFees.map(fee => {
                  const student = students.find(s => s.id === fee.studentId);
                  const cls = classes.find(c => c.id === fee.classId);
                  const missing = fee.amountDue - fee.amountPaid;
                  
                  return (
                    <tr key={fee.id} className="hover:bg-gray-50/50">
                      <td className="px-6 py-4 font-medium text-gray-900">{student?.name}</td>
                      <td className="px-6 py-4 text-gray-600">{cls?.name}</td>
                      <td className="px-6 py-4 text-gray-900 font-medium">{fee.amountDue.toLocaleString('vi-VN')} đ</td>
                      <td className="px-6 py-4 text-green-600 font-medium">{fee.amountPaid.toLocaleString('vi-VN')} đ</td>
                      <td className="px-6 py-4 text-red-600 font-medium">{missing > 0 ? `${missing.toLocaleString('vi-VN')} đ` : '0 đ'}</td>
                      <td className="px-6 py-4">
                        {fee.status === 'paid' && <span className="px-2.5 py-1 bg-green-100 text-green-700 rounded-md text-xs font-medium">Đã đóng đủ</span>}
                        {fee.status === 'partial' && <span className="px-2.5 py-1 bg-yellow-100 text-yellow-700 rounded-md text-xs font-medium">Đóng thiếu</span>}
                        {fee.status === 'unpaid' && <span className="px-2.5 py-1 bg-red-100 text-red-700 rounded-md text-xs font-medium">Chưa đóng</span>}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {fee.status !== 'paid' && (
                          <Button size="sm" onClick={() => handleOpenPay(fee)} className="bg-blue-50 text-blue-600 hover:bg-blue-100 h-8">
                            Thu tiền
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={isPayDialogOpen} onOpenChange={setIsPayDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thu tiền học phí</DialogTitle>
          </DialogHeader>
          {activeFee && (
            <form onSubmit={handleSavePayment} className="space-y-4 pt-4">
              <div className="bg-gray-50 p-4 rounded-lg space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Học sinh:</span><span className="font-medium">{students.find(s=>s.id === activeFee.studentId)?.name}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Còn thiếu:</span><span className="font-medium text-red-600">{(activeFee.amountDue - activeFee.amountPaid).toLocaleString('vi-VN')} đ</span></div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="payAmount">Số tiền thu (VNĐ)</Label>
                <Input id="payAmount" type="number" value={payAmount} onChange={e => setPayAmount(e.target.value)} required />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsPayDialogOpen(false)}>Hủy</Button>
                <Button type="submit" className="bg-blue-600">Xác nhận thu</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
