import { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { toast } from "sonner";
import { Settings as SettingsIcon, Trash2, RotateCcw } from "lucide-react";
import { fetchClasses, fetchStudents, fetchFees } from "../lib/db";
import { ClassItem, Student, FeeRecord } from "../types";

export function Settings() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrash = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const cls = await fetchClasses(auth.currentUser.uid, true);
      const stu = await fetchStudents(auth.currentUser.uid, true);
      const f = await fetchFees(auth.currentUser.uid);
      setClasses(cls);
      setStudents(stu);
      setFees(f);
    } catch (e) {
      console.error(e);
      toast.error("Không thể tải dữ liệu thùng rác");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrash();
  }, []);

  const handleRestoreStudent = async (id: string) => {
    try {
      await updateDoc(doc(db, "students", id), {
        isDeleted: false,
        deletedAt: null
      });
      toast.success("Đã khôi phục học sinh");
      loadTrash();
    } catch (e) {
      console.error(e);
      toast.error("Lỗi khi khôi phục");
    }
  };

  const handleRestoreClass = async (id: string) => {
    try {
      await updateDoc(doc(db, "classes", id), {
        isDeleted: false,
        deletedAt: null
      });
      toast.success("Đã khôi phục lớp");
      loadTrash();
    } catch (e) {
      console.error(e);
      toast.error("Lỗi khi khôi phục");
    }
  };

  const deletedStudents = students.filter(s => s.isDeleted);
  const deletedClasses = classes.filter(c => c.isDeleted);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
        <SettingsIcon className="w-6 h-6" />
        Cài đặt
      </h2>

      <div className="grid gap-6 max-w-4xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-red-600" />
              Thùng rác
            </CardTitle>
            <CardDescription>
              Các học sinh và lớp học đã xóa sẽ được lưu trữ tại đây. Bạn có thể xem thông tin nợ phí của học sinh đã xóa hoặc khôi phục lại.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {loading ? (
              <div>Đang tải...</div>
            ) : (
              <>
                <div>
                  <h3 className="text-lg font-medium mb-3">Học sinh đã xóa</h3>
                  {deletedStudents.length === 0 ? (
                    <p className="text-sm text-gray-500">Không có học sinh nào trong thùng rác.</p>
                  ) : (
                    <div className="border rounded-lg overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tên HS</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Lớp</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tháng nợ phí</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tổng nợ</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {deletedStudents.map(stu => {
                            const className = classes.find(c => c.id === stu.classId)?.name || "N/A";
                            const studentFees = fees.filter(f => f.studentId === stu.id && f.status !== "paid");
                            const totalDebt = studentFees.reduce((sum, f) => sum + (f.amountDue - f.amountPaid), 0);
                            const unpaidMonths = studentFees.map(f => f.month).join(", ") || "Không có";

                            return (
                              <tr key={stu.id}>
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{stu.name}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{className}</td>
                                <td className="px-4 py-3 text-sm text-gray-500">{unpaidMonths}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-red-600">{totalDebt.toLocaleString()} đ</td>
                                <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                                  <Button variant="ghost" size="sm" onClick={() => handleRestoreStudent(stu.id)} className="text-blue-600 hover:text-blue-900">
                                    <RotateCcw className="w-4 h-4 mr-1" /> Khôi phục
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-medium mb-3">Lớp học đã xóa</h3>
                  {deletedClasses.length === 0 ? (
                    <p className="text-sm text-gray-500">Không có lớp nào trong thùng rác.</p>
                  ) : (
                    <div className="border rounded-lg overflow-hidden">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Tên lớp</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Khối</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {deletedClasses.map(cls => (
                            <tr key={cls.id}>
                              <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{cls.name}</td>
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{cls.grade}</td>
                              <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                                <Button variant="ghost" size="sm" onClick={() => handleRestoreClass(cls.id)} className="text-blue-600 hover:text-blue-900">
                                  <RotateCcw className="w-4 h-4 mr-1" /> Khôi phục
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
