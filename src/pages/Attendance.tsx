import { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { fetchClasses, fetchStudents } from "../lib/db";
import { ClassItem, Student, AttendanceRecord } from "../types";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { doc, setDoc, query, collection, where, getDocs } from "firebase/firestore";
import { format } from "date-fns";
import { toast } from "sonner";
import { Check, X, Minus } from "lucide-react";

export function Attendance() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [localRecords, setLocalRecords] = useState<Record<string, "present" | "excused" | "unexcused">>({});

  const loadData = async () => {
    if (!auth.currentUser) return;
    const [cls, stu] = await Promise.all([
      fetchClasses(auth.currentUser.uid),
      fetchStudents(auth.currentUser.uid)
    ]);
    setClasses(cls);
    setStudents(stu);
    if (cls.length > 0) setSelectedClass(cls[0].id);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const loadAttendance = async () => {
      if (!auth.currentUser || !selectedClass || !selectedDate) return;
      const q = query(
        collection(db, "attendance"),
        where("userId", "==", auth.currentUser.uid),
        where("classId", "==", selectedClass),
        where("date", "==", selectedDate)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const record = snap.docs[0].data() as AttendanceRecord;
        record.id = snap.docs[0].id;
        setAttendance(record);
        setLocalRecords(record.records || {});
      } else {
        setAttendance(null);
        setLocalRecords({});
      }
    };
    loadAttendance();
  }, [selectedClass, selectedDate]);

  const handleStatusChange = (studentId: string, status: "present" | "excused" | "unexcused") => {
    setLocalRecords(prev => ({ ...prev, [studentId]: status }));
  };

  const handleSave = async () => {
    if (!auth.currentUser || !selectedClass || !selectedDate) return;
    
    try {
      const recordData = {
        userId: auth.currentUser.uid,
        classId: selectedClass,
        date: selectedDate,
        records: localRecords,
        createdAt: attendance ? attendance.createdAt : Date.now()
      };

      const docRef = attendance?.id ? doc(db, "attendance", attendance.id) : doc(collection(db, "attendance"));
      await setDoc(docRef, recordData);
      
      setAttendance({ id: docRef.id, ...recordData } as AttendanceRecord);
      toast.success("Đã lưu điểm danh");
    } catch (error) {
      console.error(error);
      toast.error("Lỗi khi lưu điểm danh");
    }
  };

  const handleMarkAllPresent = () => {
    const newRecords = { ...localRecords };
    const currentClassStudents = students.filter(s => s.classId === selectedClass);
    currentClassStudents.forEach(s => {
      newRecords[s.id] = "present";
    });
    setLocalRecords(newRecords);
    toast.success("Đã chọn có mặt cho toàn bộ học sinh");
  };

  if (loading) return <div>Đang tải...</div>;

  const currentClassStudents = students.filter(s => s.classId === selectedClass);
  const presentCount = Object.values(localRecords).filter(v => v === "present").length;
  const absentCount = Object.values(localRecords).filter(v => v === "excused" || v === "unexcused").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Điểm danh</h2>
        <div className="flex items-center gap-2">
          <Button onClick={handleMarkAllPresent} variant="outline" className="text-green-600 border-green-200 hover:bg-green-50">
            Có mặt toàn bộ
          </Button>
          <Button onClick={handleSave} className="bg-blue-600 hover:bg-blue-700">
            Lưu điểm danh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4 border-b bg-gray-50/50">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Chọn lớp học</label>
              <Select value={selectedClass} onValueChange={setSelectedClass}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Chọn lớp..." />
                </SelectTrigger>
                <SelectContent>
                  {classes.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1">
              <label className="text-xs font-medium text-gray-500 mb-1 block">Ngày điểm danh</label>
              <Input 
                type="date" 
                value={selectedDate} 
                onChange={(e) => setSelectedDate(e.target.value)} 
                className="bg-white"
              />
            </div>
          </div>
          
          <div className="flex gap-4 mt-4 pt-4 border-t">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500">Sĩ số:</span>
              <span className="font-bold">{currentClassStudents.length}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500">Có mặt:</span>
              <span className="font-bold text-green-600">{presentCount}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500">Vắng:</span>
              <span className="font-bold text-red-600">{absentCount}</span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
                <tr>
                  <th className="px-6 py-4 font-medium w-16">STT</th>
                  <th className="px-6 py-4 font-medium">Học sinh</th>
                  <th className="px-6 py-4 font-medium text-center">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {currentClassStudents.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-gray-500">
                      Lớp chưa có học sinh
                    </td>
                  </tr>
                ) : (
                  currentClassStudents.map((stu, idx) => {
                    const status = localRecords[stu.id] || "present";
                    return (
                      <tr key={stu.id} className="hover:bg-gray-50/50">
                        <td className="px-6 py-4 text-gray-500">{idx + 1}</td>
                        <td className="px-6 py-4 font-medium text-gray-900">{stu.name}</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <Button 
                              size="sm" 
                              variant={status === "present" ? "default" : "outline"}
                              className={status === "present" ? "bg-green-600 hover:bg-green-700 h-8" : "h-8"}
                              onClick={() => handleStatusChange(stu.id, "present")}
                            >
                              <Check className="w-4 h-4 mr-1" /> Có mặt
                            </Button>
                            <Button 
                              size="sm" 
                              variant={status === "excused" ? "default" : "outline"}
                              className={status === "excused" ? "bg-yellow-500 hover:bg-yellow-600 h-8 text-white" : "h-8"}
                              onClick={() => handleStatusChange(stu.id, "excused")}
                            >
                              <Minus className="w-4 h-4 mr-1" /> Có phép
                            </Button>
                            <Button 
                              size="sm" 
                              variant={status === "unexcused" ? "default" : "outline"}
                              className={status === "unexcused" ? "bg-red-500 hover:bg-red-600 h-8 text-white" : "h-8"}
                              onClick={() => handleStatusChange(stu.id, "unexcused")}
                            >
                              <X className="w-4 h-4 mr-1" /> K.Phép
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
