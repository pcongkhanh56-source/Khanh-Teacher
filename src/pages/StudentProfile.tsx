import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { auth, db } from "../lib/firebase";
import { doc, getDoc, collection, query, where, getDocs, updateDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Student, ClassItem, FeeRecord, AttendanceRecord, Score, Test, Topic, Assignment, AssignmentSubmission, BehaviorLog, TeacherNote } from "../types";
import { ArrowLeft, User, Phone, MapPin, Calendar, Clock, BookOpen, AlertCircle, TrendingUp, TrendingDown, Edit3 } from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from "recharts";
import { fetchClasses } from "../lib/db";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

export function StudentProfile() {
  const { id } = useParams<{ id: string }>();
  const [student, setStudent] = useState<Student | null>(null);
  const [classItem, setClassItem] = useState<ClassItem | null>(null);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [behaviorLogs, setBehaviorLogs] = useState<BehaviorLog[]>([]);
  const [teacherNotes, setTeacherNotes] = useState<TeacherNote[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit fields
  const [isEditing, setIsEditing] = useState(false);
  const [editSchool, setEditSchool] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editEnrollDate, setEditEnrollDate] = useState("");

  useEffect(() => {
    const loadData = async () => {
      if (!auth.currentUser || !id) return;
      const uid = auth.currentUser.uid;
      try {
        const docRef = doc(db, "students", id);
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists() || docSnap.data().userId !== uid) {
          toast.error("Không tìm thấy học sinh");
          return;
        }
        const stuData = { id: docSnap.id, ...docSnap.data() } as Student;
        setStudent(stuData);
        setEditSchool(stuData.school || "");
        setEditDob(stuData.dob || "");
        setEditEnrollDate(stuData.enrollmentDate || "");

        const clsSnap = await getDoc(doc(db, "classes", stuData.classId));
        if (clsSnap.exists()) setClassItem({ id: clsSnap.id, ...clsSnap.data() } as ClassItem);

        // Fetch fees
        const fq = query(collection(db, "fees"), where("userId", "==", uid), where("studentId", "==", id));
        const fSnap = await getDocs(fq);
        setFees(fSnap.docs.map(d => ({ id: d.id, ...d.data() } as FeeRecord)));

        // Fetch attendance
        const aq = query(collection(db, "attendance"), where("userId", "==", uid), where("classId", "==", stuData.classId));
        const aSnap = await getDocs(aq);
        setAttendance(aSnap.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceRecord)));

        // Fetch scores
        const sq = query(collection(db, "scores"), where("userId", "==", uid), where("studentId", "==", id));
        const sqSnap = await getDocs(sq);
        setScores(sqSnap.docs.map(d => ({ id: d.id, ...d.data() } as Score)));

        // Fetch tests
        const testQ = query(collection(db, "tests"), where("userId", "==", uid), where("classId", "==", stuData.classId));
        const testSnap = await getDocs(testQ);
        setTests(testSnap.docs.map(d => ({ id: d.id, ...d.data() } as Test)));

        // Fetch topics
        const topQ = query(collection(db, "topics"), where("userId", "==", uid), where("classId", "==", stuData.classId));
        const topSnap = await getDocs(topQ);
        setTopics(topSnap.docs.map(d => ({ id: d.id, ...d.data() } as Topic)));

        // Fetch submissions
        const subQ = query(collection(db, "assignmentSubmissions"), where("userId", "==", uid), where("studentId", "==", id));
        const subSnap = await getDocs(subQ);
        setSubmissions(subSnap.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentSubmission)));

      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id]);

  const handleSaveProfile = async () => {
    if (!student) return;
    try {
      await updateDoc(doc(db, "students", student.id), {
        school: editSchool,
        dob: editDob,
        enrollmentDate: editEnrollDate
      });
      setStudent({...student, school: editSchool, dob: editDob, enrollmentDate: editEnrollDate});
      setIsEditing(false);
      toast.success("Cập nhật hồ sơ thành công");
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra");
    }
  };

  if (loading) return <div>Đang tải...</div>;
  if (!student) return <div>Học sinh không tồn tại</div>;

  // Compute stats
  const totalFeesPaid = fees.reduce((acc, f) => acc + f.amountPaid, 0);
  const currentDebt = fees.reduce((acc, f) => acc + (f.amountDue - f.amountPaid), 0);
  
  const presentCount = attendance.filter(a => a.records[student.id] === "present").length;
  const totalLessons = attendance.filter(a => a.records[student.id]).length;
  const attendanceRate = totalLessons > 0 ? Math.round((presentCount / totalLessons) * 100) : 0;

  // Calculate normalized average score
  let totalScoreRatio = 0;
  let scoreCount = 0;
  scores.forEach(s => {
    const t = tests.find(x => x.id === s.testId);
    if (t && t.maxScore > 0) {
      totalScoreRatio += (s.score / t.maxScore);
      scoreCount++;
    }
  });
  const avgScore = scoreCount > 0 ? (totalScoreRatio / scoreCount) * 10 : 0; // scale to 10

  // Radar chart data (Topic averages)
  const radarData = topics.map(topic => {
    const topicTests = tests.filter(t => t.topicId === topic.id);
    const topicTestIds = topicTests.map(t => t.id);
    const topicScores = scores.filter(s => topicTestIds.includes(s.testId));
    let tRatio = 0;
    let tCount = 0;
    topicScores.forEach(s => {
      const t = topicTests.find(x => x.id === s.testId);
      if (t && t.maxScore > 0) {
        tRatio += (s.score / t.maxScore);
        tCount++;
      }
    });
    return {
      subject: topic.name,
      A: tCount > 0 ? (tRatio / tCount) * 10 : 0,
      fullMark: 10,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link to="/students">
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Hồ sơ học sinh 360°</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Profile Card */}
        <Card className="md:col-span-1">
          <CardHeader className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-t-lg text-white">
            <div className="flex justify-between items-start">
              <div className="h-20 w-20 rounded-full bg-white text-blue-600 flex items-center justify-center text-3xl font-bold shadow-md">
                {student.name.charAt(0)}
              </div>
              <Button variant="ghost" size="icon" className="text-white hover:text-white/80 hover:bg-white/20" onClick={() => setIsEditing(!isEditing)}>
                <Edit3 className="h-4 w-4" />
              </Button>
            </div>
            <CardTitle className="mt-4 text-xl">{student.name}</CardTitle>
            <p className="text-blue-100">{student.studentCode}</p>
          </CardHeader>
          <CardContent className="pt-6 space-y-4 text-sm">
            {isEditing ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Trường học</Label>
                  <Input value={editSchool} onChange={e => setEditSchool(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Ngày sinh</Label>
                  <Input type="date" value={editDob} onChange={e => setEditDob(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Ngày nhập học</Label>
                  <Input type="date" value={editEnrollDate} onChange={e => setEditEnrollDate(e.target.value)} />
                </div>
                <Button onClick={handleSaveProfile} className="w-full">Lưu thay đổi</Button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 text-gray-600">
                  <BookOpen className="w-4 h-4" />
                  <span>Lớp: <span className="font-medium text-gray-900">{classItem?.name}</span></span>
                </div>
                <div className="flex items-center gap-3 text-gray-600">
                  <MapPin className="w-4 h-4" />
                  <span>Trường: <span className="font-medium text-gray-900">{student.school || "Chưa cập nhật"}</span></span>
                </div>
                <div className="flex items-center gap-3 text-gray-600">
                  <Calendar className="w-4 h-4" />
                  <span>Ngày sinh: <span className="font-medium text-gray-900">{student.dob || "Chưa cập nhật"}</span></span>
                </div>
                <div className="flex items-center gap-3 text-gray-600">
                  <Clock className="w-4 h-4" />
                  <span>Ngày nhập học: <span className="font-medium text-gray-900">{student.enrollmentDate || "Chưa cập nhật"}</span></span>
                </div>
                <div className="flex items-center gap-3 text-gray-600 pt-4 border-t">
                  <Phone className="w-4 h-4 text-green-600" />
                  <span>PH: <span className="font-medium text-gray-900">{student.parentPhone}</span></span>
                </div>
                {student.notes && (
                  <div className="pt-4 border-t text-gray-600 italic">
                    "{student.notes}"
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Stats & Charts */}
        <div className="md:col-span-2 space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-gray-500 font-medium">Chuyên cần</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-gray-900">{attendanceRate}%</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{presentCount}/{totalLessons} buổi</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-gray-500 font-medium">Điểm trung bình</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-blue-600">{avgScore.toFixed(1)}</span>
                  <span className="text-sm text-gray-500">/10</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{scoreCount} bài kiểm tra</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-gray-500 font-medium">Đã đóng</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-xl font-bold text-green-600">{totalFeesPaid.toLocaleString()}đ</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">Tổng học phí</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-gray-500 font-medium">Công nợ</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className={`text-xl font-bold ${currentDebt > 0 ? 'text-red-600' : 'text-gray-900'}`}>{currentDebt.toLocaleString()}đ</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">Hiện tại</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Phân tích Năng lực</CardTitle>
            </CardHeader>
            <CardContent>
              {radarData.length > 0 ? (
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="subject" />
                      <PolarRadiusAxis angle={30} domain={[0, 10]} />
                      <Radar name="Điểm TB" dataKey="A" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.4} />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[200px] flex items-center justify-center text-gray-500">
                  Chưa có dữ liệu điểm để phân tích
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
