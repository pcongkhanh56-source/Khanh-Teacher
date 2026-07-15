import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { fetchClasses } from "../lib/db";
import { ClassItem } from "../types";
import { Card, CardContent } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { doc, setDoc, deleteDoc, addDoc, collection, updateDoc } from "firebase/firestore";
import { Pencil, Trash2, Plus } from "lucide-react";
import { toast } from "sonner"; // Assuming sonner is installed, shadcn installed it.

export function Classes() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [monthlyFee, setMonthlyFee] = useState("");
  const [schedule, setSchedule] = useState("");
  const [notes, setNotes] = useState("");

  const loadClasses = async () => {
    if (!auth.currentUser) return;
    const data = await fetchClasses(auth.currentUser.uid);
    setClasses(data);
    setLoading(false);
  };

  useEffect(() => {
    loadClasses();
  }, []);

  const handleOpenDialog = (cls?: ClassItem) => {
    if (cls) {
      setEditingId(cls.id);
      setName(cls.name);
      setGrade(cls.grade);
      setMonthlyFee(cls.monthlyFee.toString());
      setSchedule(cls.schedule);
      setNotes(cls.notes || "");
    } else {
      setEditingId(null);
      setName("");
      setGrade("");
      setMonthlyFee("");
      setSchedule("");
      setNotes("");
    }
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    try {
      const classData = {
        userId: auth.currentUser.uid,
        name,
        grade,
        monthlyFee: Number(monthlyFee),
        schedule,
        notes,
      };

      if (editingId) {
        await setDoc(doc(db, "classes", editingId), { ...classData, createdAt: classes.find(c => c.id === editingId)?.createdAt || Date.now() });
        toast.success("Cập nhật lớp thành công");
      } else {
        await addDoc(collection(db, "classes"), { ...classData, createdAt: Date.now() });
        toast.success("Thêm lớp mới thành công");
      }
      setIsDialogOpen(false);
      loadClasses();
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await updateDoc(doc(db, "classes", id), {
        isDeleted: true,
        deletedAt: Date.now()
      });
      toast.success("Đã chuyển lớp vào thùng rác");
      loadClasses();
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra");
    } finally {
      setDeleteConfirmId(null);
    }
  };

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý lớp học</h2>
        <Button onClick={() => handleOpenDialog()} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" /> Thêm lớp
        </Button>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingId ? "Sửa lớp học" : "Thêm lớp học mới"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSave} className="space-y-4 pt-4">
              <div className="grid gap-2">
                <Label htmlFor="name">Tên lớp *</Label>
                <Input id="name" value={name} onChange={e => setName(e.target.value)} required placeholder="Vd: Toán 7A" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="grade">Khối lớp *</Label>
                <Input id="grade" value={grade} onChange={e => setGrade(e.target.value)} required placeholder="Vd: Khối 7" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fee">Học phí mỗi tháng (VNĐ) *</Label>
                <Input id="fee" type="number" value={monthlyFee} onChange={e => setMonthlyFee(e.target.value)} required placeholder="500000" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="schedule">Lịch học</Label>
                <Input id="schedule" value={schedule} onChange={e => setSchedule(e.target.value)} placeholder="Vd: T2, T4 (18h-20h)" />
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
              <p>Bạn có chắc chắn muốn xóa lớp này? Hành động này không thể hoàn tác.</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Hủy</Button>
              <Button variant="destructive" onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}>Xóa</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {classes.length === 0 ? (
          <div className="col-span-full p-8 text-center text-gray-500 bg-white rounded-xl border border-dashed">
            Chưa có lớp học nào. Hãy thêm lớp học đầu tiên!
          </div>
        ) : (
          classes.map((cls) => (
            <Card key={cls.id} className="overflow-hidden hover:shadow-md transition-shadow">
              <CardContent className="p-0">
                <div className="bg-blue-50 px-5 py-4 border-b border-blue-100 flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg text-blue-900">{cls.name}</h3>
                    <span className="inline-block mt-1 px-2 py-0.5 bg-blue-200 text-blue-800 text-xs rounded-full font-medium">
                      {cls.grade}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500 hover:text-blue-600" onClick={() => handleOpenDialog(cls)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500 hover:text-red-600" onClick={() => setDeleteConfirmId(cls.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Học phí:</span>
                    <span className="font-medium text-gray-900">{cls.monthlyFee.toLocaleString('vi-VN')} đ/tháng</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Lịch học:</span>
                    <span className="font-medium text-gray-900 text-right">{cls.schedule || '-'}</span>
                  </div>
                  {cls.notes && (
                    <div className="pt-3 border-t mt-3 text-sm text-gray-600">
                      {cls.notes}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
