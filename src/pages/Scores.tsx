import React, { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { collection, query, where, getDocs, addDoc, doc, updateDoc, writeBatch, deleteDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Trash2, Upload, X, FileImage } from "lucide-react";
import { toast } from "sonner";
import { ClassItem, Topic, Test, Score, Student } from "../types";
import { fetchClasses, fetchStudents } from "../lib/db";

const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
};

export function Scores() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  
  const [filterClass, setFilterClass] = useState<string>("");
  const [filterTopic, setFilterTopic] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const [isTestDialogOpen, setIsTestDialogOpen] = useState(false);
  const [isScoreDialogOpen, setIsScoreDialogOpen] = useState(false);
  const [deleteConfirmTestId, setDeleteConfirmTestId] = useState<string | null>(null);

  // Test Form
  const [testName, setTestName] = useState("");
  const [testType, setTestType] = useState<Test["type"]>("quiz");
  const [testDate, setTestDate] = useState(new Date().toISOString().split("T")[0]);
  const [maxScore, setMaxScore] = useState("10");

  // Score Input State
  const [selectedTest, setSelectedTest] = useState<Test | null>(null);
  const [localScores, setLocalScores] = useState<Record<string, string>>({}); // studentId -> score string
  const [localEvidence, setLocalEvidence] = useState<Record<string, string>>({}); // studentId -> base64 image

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

      const testq = query(collection(db, "tests"), where("userId", "==", uid));
      const testSnap = await getDocs(testq);
      setTests(testSnap.docs.map(d => ({ id: d.id, ...d.data() } as Test)).sort((a,b) => b.createdAt - a.createdAt));

      const sq = query(collection(db, "scores"), where("userId", "==", uid));
      const scoreSnap = await getDocs(sq);
      setScores(scoreSnap.docs.map(d => ({ id: d.id, ...d.data() } as Score)));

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

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !filterClass || filterTopic === "all") {
      toast.error("Vui lòng chọn lớp và chủ đề");
      return;
    }
    
    try {
      const newTest: Omit<Test, "id"> = {
        userId: auth.currentUser.uid,
        classId: filterClass,
        topicId: filterTopic,
        name: testName,
        type: testType,
        date: testDate,
        maxScore: Number(maxScore),
        createdAt: Date.now()
      };
      
      await addDoc(collection(db, "tests"), newTest);
      toast.success("Tạo bài kiểm tra thành công");
      setIsTestDialogOpen(false);
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra");
    }
  };

  const handleOpenScoreDialog = (test: Test) => {
    setSelectedTest(test);
    // Init local scores
    const initScores: Record<string, string> = {};
    const initEvidence: Record<string, string> = {};
    const classStudents = students.filter(s => s.classId === test.classId);
    classStudents.forEach(stu => {
      const existingScore = scores.find(s => s.testId === test.id && s.studentId === stu.id);
      initScores[stu.id] = existingScore ? String(existingScore.score) : "";
      if (existingScore?.evidenceUrl) {
        initEvidence[stu.id] = existingScore.evidenceUrl;
      }
    });
    setLocalScores(initScores);
    setLocalEvidence(initEvidence);
    setIsScoreDialogOpen(true);
  };

  const handleSaveScores = async () => {
    if (!auth.currentUser || !selectedTest) return;
    
    try {
      const batch = writeBatch(db);
      const uid = auth.currentUser.uid;
      
      Object.entries(localScores).forEach(([studentId, val]) => {
        const scoreStr = String(val);
        const evidenceStr = localEvidence[studentId] || "";
        if (scoreStr.trim() === "" && evidenceStr === "") return; // Skip empty
        
        const existingScore = scores.find(s => s.testId === selectedTest.id && s.studentId === studentId);
        
        const scoreData: Partial<Score> = {
          score: scoreStr ? Number(scoreStr) : 0,
        };
        if (evidenceStr) {
          scoreData.evidenceUrl = evidenceStr;
        } else if (existingScore && existingScore.evidenceUrl) {
          scoreData.evidenceUrl = ""; // clear evidence if it was deleted
        }

        if (existingScore) {
          batch.update(doc(db, "scores", existingScore.id), scoreData);
        } else {
          const newScoreRef = doc(collection(db, "scores"));
          batch.set(newScoreRef, {
            userId: uid,
            classId: selectedTest.classId,
            testId: selectedTest.id,
            studentId,
            ...scoreData,
            createdAt: Date.now()
          });
        }
      });
      
      await batch.commit();
      toast.success("Lưu điểm và ảnh thành công");
      setIsScoreDialogOpen(false);
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra");
    }
  };

  const handleDeleteTest = async (testId: string) => {
    if (!auth.currentUser) return;
    try {
      // 1. Get all scores for this test to delete them
      const testScoresQuery = query(collection(db, "scores"), where("userId", "==", auth.currentUser.uid), where("testId", "==", testId));
      const testScoresSnap = await getDocs(testScoresQuery);
      
      const batch = writeBatch(db);
      testScoresSnap.forEach(docSnap => {
        batch.delete(docSnap.ref);
      });
      // 2. Delete the test itself
      batch.delete(doc(db, "tests", testId));
      
      await batch.commit();
      toast.success("Đã xóa bài kiểm tra");
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra khi xóa");
    } finally {
      setDeleteConfirmTestId(null);
    }
  };

  const classTopics = topics.filter(t => t.classId === filterClass);
  const classTests = tests.filter(t => t.classId === filterClass && (filterTopic === "all" || t.topicId === filterTopic));

  if (loading) return <div>Đang tải...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Quản lý Điểm số</h2>
        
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

          <Button className="bg-blue-600 hover:bg-blue-700" disabled={filterTopic === "all"} onClick={() => setIsTestDialogOpen(true)}>
            Tạo bài đánh giá
          </Button>

          <Dialog open={isTestDialogOpen} onOpenChange={setIsTestDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Tạo bài đánh giá mới</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateTest} className="space-y-4">
                <div className="space-y-2">
                  <Label>Tên bài</Label>
                  <Input value={testName} onChange={e => setTestName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label>Loại</Label>
                  <Select value={testType} onValueChange={(val: any) => setTestType(val)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="quiz">Quiz (Kiểm tra nhanh)</SelectItem>
                      <SelectItem value="exam">Bài kiểm tra</SelectItem>
                      <SelectItem value="mock">Thi thử</SelectItem>
                      <SelectItem value="homework">Bài tập về nhà</SelectItem>
                      <SelectItem value="end_of_topic">Đánh giá cuối chủ đề</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Ngày</Label>
                    <Input type="date" value={testDate} onChange={e => setTestDate(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Điểm tối đa</Label>
                    <Input type="number" value={maxScore} onChange={e => setMaxScore(e.target.value)} required />
                  </div>
                </div>
                <Button type="submit" className="w-full">Tạo mới</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {classTests.map(test => {
          const testScores = scores.filter(s => s.testId === test.id);
          const classStudentCount = students.filter(s => s.classId === test.classId).length;
          const topicName = topics.find(t => t.id === test.topicId)?.name;
          
          return (
            <Card key={test.id}>
              <CardHeader className="bg-gray-50 border-b relative">
                <div className="flex justify-between items-start">
                  <div>
                    <CardTitle className="text-lg text-blue-700">{test.name}</CardTitle>
                    <p className="text-sm text-gray-500">{topicName} - {test.date}</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-500 hover:text-red-600" onClick={() => setDeleteConfirmTestId(test.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex justify-between items-center mb-4 text-sm">
                  <span className="text-gray-600">Loại: {test.type}</span>
                  <span className="font-medium">Đã nhập: {testScores.length}/{classStudentCount}</span>
                </div>
                <Button onClick={() => handleOpenScoreDialog(test)} variant="outline" className="w-full">
                  Nhập điểm
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={isScoreDialogOpen} onOpenChange={setIsScoreDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-6 border-b shrink-0">
            <DialogTitle>Nhập điểm & Ảnh bài làm: {selectedTest?.name}</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto p-6 space-y-4 flex-1">
            <div className="grid grid-cols-12 gap-4 font-medium text-sm text-gray-500 border-b pb-2">
              <div className="col-span-3">Họ tên</div>
              <div className="col-span-2">Mã HS</div>
              <div className="col-span-3">Điểm (Tối đa: {selectedTest?.maxScore})</div>
              <div className="col-span-4">Ảnh bài làm</div>
            </div>
            {students.filter(s => s.classId === selectedTest?.classId).map(stu => (
              <div key={stu.id} className="grid grid-cols-12 gap-4 items-center">
                <div className="col-span-3 font-medium text-gray-900">{stu.name}</div>
                <div className="col-span-2 text-sm text-gray-500">{stu.studentCode}</div>
                <div className="col-span-3">
                  <Input 
                    type="number" 
                    step="0.1"
                    max={selectedTest?.maxScore}
                    value={localScores[stu.id] || ""}
                    onChange={(e) => setLocalScores({...localScores, [stu.id]: e.target.value})}
                    placeholder="Nhập điểm"
                  />
                </div>
                <div className="col-span-4 flex items-center gap-2">
                  {localEvidence[stu.id] ? (
                    <div className="relative group">
                       <img src={localEvidence[stu.id]} alt="Evidence" className="h-10 w-10 object-cover rounded border cursor-pointer hover:opacity-80" onClick={() => window.open(localEvidence[stu.id], '_blank')} />
                       <button
                          onClick={() => {
                             const newEvi = { ...localEvidence };
                             delete newEvi[stu.id];
                             setLocalEvidence(newEvi);
                          }}
                          className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                       >
                          <X className="w-3 h-3" />
                       </button>
                    </div>
                  ) : (
                    <div>
                      <Label htmlFor={`evidence-${stu.id}`} className="cursor-pointer flex items-center justify-center h-10 px-3 bg-gray-50 border border-dashed rounded text-gray-600 hover:bg-gray-100 transition-colors">
                        <Upload className="w-4 h-4 mr-2" />
                        <span className="text-xs">Tải ảnh</span>
                      </Label>
                      <Input 
                        id={`evidence-${stu.id}`}
                        type="file" 
                        accept="image/*" 
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                             try {
                               const base64 = await compressImage(file);
                               setLocalEvidence({...localEvidence, [stu.id]: base64});
                             } catch (error) {
                               console.error(error);
                               toast.error("Lỗi xử lý ảnh");
                             }
                          }
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 p-6 border-t bg-gray-50 shrink-0">
            <Button variant="outline" onClick={() => setIsScoreDialogOpen(false)}>Hủy</Button>
            <Button onClick={handleSaveScores} className="bg-blue-600 hover:bg-blue-700">Lưu thông tin</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteConfirmTestId} onOpenChange={(open) => !open && setDeleteConfirmTestId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận xóa</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <p>Bạn có chắc chắn muốn xóa bài kiểm tra này? Tất cả điểm số liên quan cũng sẽ bị xóa vĩnh viễn.</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteConfirmTestId(null)}>Hủy</Button>
            <Button variant="destructive" onClick={() => deleteConfirmTestId && handleDeleteTest(deleteConfirmTestId)}>Xóa</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
