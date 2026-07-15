import { useState, useEffect } from "react";
import { auth } from "../lib/firebase";
import { fetchClasses, fetchStudents, fetchFees } from "../lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { FileSpreadsheet, Download } from "lucide-react";
import * as XLSX from "xlsx";

export function Reports() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!auth.currentUser) return;
      const [cls, stu, f] = await Promise.all([
        fetchClasses(auth.currentUser.uid),
        fetchStudents(auth.currentUser.uid),
        fetchFees(auth.currentUser.uid)
      ]);
      setData({ classes: cls, students: stu, fees: f });
      setLoading(false);
    };
    loadData();
  }, []);

  const exportExcel = (type: string) => {
    if (!data) return;
    
    const wb = XLSX.utils.book_new();
    let wsData: any[] = [];
    let sheetName = "";

    if (type === "students") {
      sheetName = "Danh sach hoc sinh";
      wsData = [
        ["DANH SÁCH HỌC SINH"],
        [],
        ["Mã HS", "Họ tên", "Lớp", "SĐT Phụ huynh", "Ghi chú"]
      ];
      data.students.forEach((s: any) => {
        const cls = data.classes.find((c: any) => c.id === s.classId);
        wsData.push([s.studentCode, s.name, cls?.name || "", s.parentPhone, s.notes || ""]);
      });
    } else if (type === "debts") {
      sheetName = "Cong no";
      wsData = [
        ["DANH SÁCH CÔNG NỢ"],
        [],
        ["Mã HS", "Họ tên", "Lớp", "Tháng nợ", "Phải đóng", "Đã đóng", "Còn nợ"]
      ];
      const debts = data.fees.filter((f: any) => f.status !== "paid" && data.students.some((s:any) => s.id === f.studentId));
      debts.forEach((f: any) => {
        const student = data.students.find((s: any) => s.id === f.studentId);
        const cls = data.classes.find((c: any) => c.id === f.classId);
        const missing = f.amountDue - f.amountPaid;
        wsData.push([
          student.studentCode, 
          student.name, 
          cls?.name || "", 
          f.month, 
          f.amountDue, 
          f.amountPaid, 
          missing
        ]);
      });
    } else if (type === "revenue") {
      sheetName = "Doanh thu";
      wsData = [
        ["BÁO CÁO DOANH THU THEO THÁNG"],
        [],
        ["Tháng", "Tổng phải thu", "Đã thu", "Tỷ lệ thu"]
      ];
      const activeFees = data.fees.filter((f: any) => data.students.some((s:any) => s.id === f.studentId));
      const revenueByMonth = activeFees.reduce((acc: any, fee: any) => {
        if (!acc[fee.month]) acc[fee.month] = { due: 0, paid: 0 };
        acc[fee.month].due += fee.amountDue;
        acc[fee.month].paid += fee.amountPaid;
        return acc;
      }, {});
      Object.entries(revenueByMonth).sort(([a], [b]) => a.localeCompare(b)).forEach(([month, d]: any) => {
        wsData.push([month, d.due, d.paid, `${((d.paid / d.due) * 100).toFixed(1)}%`]);
      });
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    
    // Style header (very basic in free SheetJS)
    ws['!cols'] = [{wch: 15}, {wch: 25}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 15}];
    ws['!autofilter'] = { ref: `A3:${XLSX.utils.encode_col(wsData[2].length-1)}${wsData.length}` };

    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${sheetName}_${Date.now()}.xlsx`);
  };

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900">Báo cáo & Xuất Excel</h2>
      
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-green-600" />
              Danh sách học sinh
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-4">Xuất danh sách toàn bộ học sinh cùng thông tin liên hệ và lớp học.</p>
            <Button className="w-full bg-green-600 hover:bg-green-700" onClick={() => exportExcel("students")}>
              <Download className="w-4 h-4 mr-2" /> Xuất Excel
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-red-600" />
              Danh sách công nợ
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-4">Xuất danh sách các khoản học phí chưa đóng hoặc đóng thiếu.</p>
            <Button className="w-full bg-green-600 hover:bg-green-700" onClick={() => exportExcel("debts")}>
              <Download className="w-4 h-4 mr-2" /> Xuất Excel
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-blue-600" />
              Báo cáo doanh thu
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-4">Xuất tổng hợp doanh thu theo từng tháng.</p>
            <Button className="w-full bg-green-600 hover:bg-green-700" onClick={() => exportExcel("revenue")}>
              <Download className="w-4 h-4 mr-2" /> Xuất Excel
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
