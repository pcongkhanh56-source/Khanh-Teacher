import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { collection, query, where, getDocs, addDoc, doc, writeBatch } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { toast } from "sonner";
import { ClassItem, Topic, Assignment, AssignmentSubmission, Student } from "../types";
import { fetchClasses, fetchStudents } from "../lib/db";

export function Assignments() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  
  const [filterClass, setFilterClass] = useState<string>("");
  const [filterTopic, setFilterTopic] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitDialogOpen, setIsSubmitDialogOpen] = useState(false);
  
  const [title, setTitle] = useState("");
  const [assignDate, setAssignDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 86400000).toISOString().split("T")[0]);

  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [localStatuses, setLocalStatuses] = useState<Record<string, AssignmentSubmission["status"]>>({});

  const loadData = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const uid = auth.currentUser.uid;
      const cls = await fetchClasses(uid);
      setClasses(cls);
      if (cls.length > 0 && !filterClass) {
        setFilterClass(cls[0].id);
      }

      const stu = await fetchStudents(uid);
      setStudents(stu);

      const tq = query(collection(db, "topics"), where("userId", "==", uid));
      const topicsSnap = await getDocs(tq);
      setTopics(topicsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Topic)));

      const aq = query(collection(db, "assignments"), where("userId", "==", uid));
      const aSnap = await getDocs(aq);
      setAssignments(aSnap.docs.map(d => ({ id: d.id, ...d.data() } as Assignment)).sort((a,b) => b.createdAt - a.createdAt));

      const sq = query(collection(db, "assignmentSubmissions"), where("userId", "==", uid));
      const sSnap = await getDocs(sq);
      setSubmissions(sSnap.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentSubmission)));

    } catch (e) {
      console.error(e);
      toast.error("Lỗi tải dữ liệu");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filterClass]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !filterClass || filterTopic === "all") {
      toast.error("Vui lòng chọn lớp và chủ đề");
      return;
    }
    
    try {
      const newAssignment: Omit<Assignment, "id"> = {
        userId: auth.currentUser.uid,
        classId: filterClass,
        topicId: filterTopic,
        title,
        assignDate,
        dueDate,
        createdAt: Date.now()
      };
      
      await addDoc(collection(db, "assignments"), newAssignment);
      toast.success("Đã giao bài tập");
      setIsDialogOpen(false);
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra");
    }
  };

  const handleOpenSubmitDialog = (assign: Assignment) => {
    setSelectedAssignment(assign);
    const initStatuses: Record<string, AssignmentSubmission["status"]> = {};
    const classStudents = students.filter(s => s.classId === assign.classId);
    classStudents.forEach(stu => {
      const existing = submissions.find(s => s.assignmentId === assign.id && s.studentId === stu.id);
      initStatuses[stu.id] = existing ? existing.status : "unsubmitted";
    });
    setLocalStatuses(initStatuses);
    setIsSubmitDialogOpen(true);
  };

  const handleSaveSubmissions = async () => {
    if (!auth.currentUser || !selectedAssignment) return;
    
    try {
      const batch = writeBatch(db);
      const uid = auth.currentUser.uid;
      
      Object.entries(localStatuses).forEach(([studentId, status]) => {
        const existing = submissions.find(s => s.assignmentId === selectedAssignment.id && s.studentId === studentId);
        if (existing) {
          batch.update(doc(db, "assignmentSubmissions", existing.id), { status });
        } else {
          const newRef = doc(collection(db, "assignmentSubmissions"));
          batch.set(newRef, {
            userId: uid,
            assignmentId: selectedAssignment.id,
            studentId,
            status,
            createdAt: Date.now()
          });
        }
      });
      
      await batch.commit();
      toast.success("Đã cập nhật trạng thái nộp bài");
      setIsSubmitDialogOpen(false);
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra");
    }
  };

  const classTopics = topics.filter(t => t.classId === filterClass);
  const classAssignments = assignments.filter(a => a.classId === filterClass && (filterTopic === "all" || a.topicId === filterTopic));

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý Bài tập</h2>
        
        <div className="flex items-center gap-4">
          <Select value={filterClass} onValueChange={setFilterClass}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Chọn lớp" />
            </SelectTrigger>
            <SelectContent>
              {classes.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={filterTopic} onValueChange={setFilterTopic}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Chọn chủ đề" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả chủ đề</SelectItem>
              {classTopics.map(t => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button className="bg-blue-600 hover:bg-blue-700" disabled={filterTopic === "all"} onClick={() => setIsDialogOpen(true)}>
            Giao bài tập
          </Button>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Giao bài tập mới</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-2">
                  <Label>Tiêu đề</Label>
                  <Input value={title} onChange={e => setTitle(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Ngày giao</Label>
                    <Input type="date" value={assignDate} onChange={e => setAssignDate(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Hạn nộp</Label>
                    <Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} required />
                  </div>
                </div>
                <Button type="submit" className="w-full">Tạo bài tập</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {classAssignments.map(assign => {
          const assignSubs = submissions.filter(s => s.assignmentId === assign.id);
          const submittedCount = assignSubs.filter(s => s.status === "submitted" || s.status === "late").length;
          const classStudentCount = students.filter(s => s.classId === assign.classId).length;
          const topicName = topics.find(t => t.id === assign.topicId)?.name;
          
          return (
            <Card key={assign.id}>
              <CardHeader className="bg-gray-50 border-b">
                <CardTitle className="text-lg text-blue-700">{assign.title}</CardTitle>
                <p className="text-sm text-gray-500">{topicName}</p>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="space-y-2 mb-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Ngày giao:</span>
                    <span>{assign.assignDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Hạn nộp:</span>
                    <span className="text-red-600 font-medium">{assign.dueDate}</span>
                  </div>
                  <div className="flex justify-between font-medium pt-2 border-t mt-2">
                    <span>Đã nộp:</span>
                    <span>{submittedCount}/{classStudentCount}</span>
                  </div>
                </div>
                <Button onClick={() => handleOpenSubmitDialog(assign)} variant="outline" className="w-full">
                  Cập nhật trạng thái
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={isSubmitDialogOpen} onOpenChange={setIsSubmitDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tình trạng nộp bài: {selectedAssignment?.title}</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="grid grid-cols-12 gap-4 font-medium text-sm text-gray-500 border-b pb-2">
              <div className="col-span-5">Họ tên</div>
              <div className="col-span-3">Mã HS</div>
              <div className="col-span-4">Trạng thái</div>
            </div>
            {students.filter(s => s.classId === selectedAssignment?.classId).map(stu => (
              <div key={stu.id} className="grid grid-cols-12 gap-4 items-center">
                <div className="col-span-5 font-medium text-gray-900">{stu.name}</div>
                <div className="col-span-3 text-sm text-gray-500">{stu.studentCode}</div>
                <div className="col-span-4">
                  <Select 
                    value={localStatuses[stu.id]} 
                    onValueChange={(val: any) => setLocalStatuses({...localStatuses, [stu.id]: val})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="submitted">Đã nộp</SelectItem>
                      <SelectItem value="late">Nộp muộn</SelectItem>
                      <SelectItem value="not_done">Không làm</SelectItem>
                      <SelectItem value="unsubmitted">Chưa nộp</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => setIsSubmitDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleSaveSubmissions} className="bg-blue-600 hover:bg-blue-700">Lưu thay đổi</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
