import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Pencil, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { ClassItem, Topic } from "../types";
import { fetchClasses } from "../lib/db";

export function Topics() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [filterClass, setFilterClass] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [classId, setClassId] = useState("");

  const loadData = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const cls = await fetchClasses(auth.currentUser.uid);
      setClasses(cls);
      if (cls.length > 0 && filterClass === "all") {
        setFilterClass(cls[0].id);
      }

      const q = query(collection(db, "topics"), where("userId", "==", auth.currentUser.uid));
      const snap = await getDocs(q);
      setTopics(snap.docs.map(d => ({ id: d.id, ...d.data() } as Topic)).sort((a,b) => b.createdAt - a.createdAt));
    } catch (e) {
      console.error(e);
      toast.error("Lỗi tải dữ liệu chủ đề");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenDialog = (topic?: Topic) => {
    if (topic) {
      setEditingId(topic.id);
      setName(topic.name);
      setClassId(topic.classId);
    } else {
      setEditingId(null);
      setName("");
      setClassId(filterClass !== "all" ? filterClass : (classes[0]?.id || ""));
    }
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    if (!name || !classId) {
      toast.error("Vui lòng điền đủ thông tin");
      return;
    }

    try {
      const topicData = {
        userId: auth.currentUser.uid,
        name,
        classId,
      };

      if (editingId) {
        await updateDoc(doc(db, "topics", editingId), topicData);
        toast.success("Đã cập nhật chủ đề");
      } else {
        await addDoc(collection(db, "topics"), { ...topicData, createdAt: Date.now() });
        toast.success("Đã thêm chủ đề");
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
      await deleteDoc(doc(db, "topics", id));
      toast.success("Đã xóa chủ đề");
      loadData();
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra");
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const filteredTopics = topics.filter(t => filterClass === "all" || t.classId === filterClass);

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý Chủ đề học</h2>
        
        <div className="flex items-center gap-4">
          <Select value={filterClass} onValueChange={setFilterClass}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Chọn lớp" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả các lớp</SelectItem>
              {classes.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button onClick={() => handleOpenDialog()} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="mr-2 h-4 w-4" />
            Thêm Chủ đề
          </Button>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingId ? "Sửa chủ đề" : "Thêm chủ đề mới"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-2">
                  <Label>Lớp học</Label>
                  <Select value={classId} onValueChange={setClassId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn lớp" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map(c => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Tên chủ đề</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Hình học không gian" required />
                </div>
                <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700">
                  Lưu
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={!!deleteConfirmId} onOpenChange={(open) => !open && setDeleteConfirmId(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Xác nhận xóa</DialogTitle>
              </DialogHeader>
              <div className="py-4">
                <p>Bạn có chắc chắn muốn xóa chủ đề này? Hành động này không thể hoàn tác.</p>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Hủy</Button>
                <Button variant="destructive" onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}>Xóa</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredTopics.map(topic => (
          <Card key={topic.id} className="overflow-hidden hover:shadow-md transition-shadow">
            <CardHeader className="bg-gray-50 border-b pb-4">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-lg text-blue-700">{topic.name}</CardTitle>
                  <p className="text-sm text-gray-500 mt-1">
                    Lớp: {classes.find(c => c.id === topic.classId)?.name || "N/A"}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500 hover:text-blue-600" onClick={() => handleOpenDialog(topic)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500 hover:text-red-600" onClick={() => setDeleteConfirmId(topic.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardHeader>
          </Card>
        ))}
        {filteredTopics.length === 0 && (
          <div className="col-span-full py-12 text-center text-gray-500">
            Chưa có chủ đề nào được tạo cho lớp này.
          </div>
        )}
      </div>
    </div>
  );
}
