import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { fetchStudents, fetchClasses } from "../lib/db";
import { Student, ClassItem } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { doc, setDoc, deleteDoc, addDoc, collection, updateDoc } from "firebase/firestore";
import { Pencil, Trash2, Plus, Search, User, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export function Students() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [search, setSearch] = useState("");
  const [filterClass, setFilterClass] = useState("all");

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [classId, setClassId] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [notes, setNotes] = useState("");

  const loadData = async () => {
    if (!auth.currentUser) return;
    const [stu, cls] = await Promise.all([
      fetchStudents(auth.currentUser.uid),
      fetchClasses(auth.currentUser.uid)
    ]);
    setStudents(stu);
    setClasses(cls);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenDialog = (stu?: Student) => {
    if (stu) {
      setEditingId(stu.id);
      setName(stu.name);
      setStudentCode(stu.studentCode);
      setClassId(stu.classId);
      setParentPhone(stu.parentPhone);
      setNotes(stu.notes || "");
    } else {
      setEditingId(null);
      setName("");
      setStudentCode("");
      setClassId("");
      setParentPhone("");
      setNotes("");
    }
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    try {
      const stuData = {
        userId: auth.currentUser.uid,
        name,
        studentCode,
        classId,
        parentPhone,
        notes,
      };

      if (editingId) {
        await setDoc(doc(db, "students", editingId), { ...stuData, createdAt: students.find(s => s.id === editingId)?.createdAt || Date.now() });
        toast.success("Cập nhật học sinh thành công");
      } else {
        await addDoc(collection(db, "students"), { ...stuData, createdAt: Date.now() });
        toast.success("Thêm học sinh mới thành công");
      }
      setIsDialogOpen(false);
      loadData();
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await updateDoc(doc(db, "students", id), {
        isDeleted: true,
        deletedAt: Date.now()
      });
      toast.success("Đã chuyển học sinh vào thùng rác");
      loadData();
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra");
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const filteredStudents = students.filter(s => {
    const matchSearch = s.name.toLowerCase().includes(search.toLowerCase()) || s.studentCode.toLowerCase().includes(search.toLowerCase());
    const matchClass = filterClass === "all" || s.classId === filterClass;
    return matchSearch && matchClass;
  });

  const getClassName = (id: string) => classes.find(c => c.id === id)?.name || "N/A";

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý học sinh</h2>
        <Button onClick={() => handleOpenDialog()} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" /> Thêm học sinh
        </Button>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? "Sửa học sinh" : "Thêm học sinh mới"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4 pt-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Họ tên *</Label>
                <Input id="name" value={name} onChange={e => setName(e.target.value)} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="code">Mã học sinh *</Label>
                <Input id="code" value={studentCode} onChange={e => setStudentCode(e.target.value)} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="class">Lớp học *</Label>
                <Select value={classId} onValueChange={setClassId} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn lớp..." />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="phone">SĐT Phụ huynh *</Label>
                <Input id="phone" value={parentPhone} onChange={e => setParentPhone(e.target.value)} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="notes">Ghi chú</Label>
                <Input id="notes" value={notes} onChange={e => setNotes(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Hủy</Button>
                <Button type="submit" className="bg-blue-600">Lưu</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={!!deleteConfirmId} onOpenChange={(open) => !open && setDeleteConfirmId(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Xác nhận xóa</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p>Bạn có chắc chắn muốn xóa học sinh này? Hành động này không thể hoàn tác.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Hủy</Button>
              <Button variant="destructive" onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}>Xóa</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
          <Input 
            placeholder="Tìm theo tên hoặc mã..." 
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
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
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-4 font-medium">Học sinh</th>
                <th className="px-6 py-4 font-medium">Mã HS</th>
                <th className="px-6 py-4 font-medium">Lớp</th>
                <th className="px-6 py-4 font-medium">SĐT Phụ huynh</th>
                <th className="px-6 py-4 font-medium text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    Không tìm thấy học sinh nào
                  </td>
                </tr>
              ) : (
                filteredStudents.map(stu => (
                  <tr key={stu.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600">
                          <User className="h-4 w-4" />
                        </div>
                        <div className="font-medium text-gray-900">{stu.name}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{stu.studentCode}</td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md text-xs font-medium">
                        {getClassName(stu.classId)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{stu.parentPhone}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link to={`/students/${stu.id}`}>
                          <Button variant="ghost" size="sm" className="h-8 px-2 text-gray-500 hover:text-blue-600">
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </Link>
                        <Button variant="ghost" size="sm" onClick={() => handleOpenDialog(stu)} className="h-8 px-2 text-gray-500 hover:text-blue-600">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setDeleteConfirmId(stu.id)} className="h-8 px-2 text-gray-500 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
