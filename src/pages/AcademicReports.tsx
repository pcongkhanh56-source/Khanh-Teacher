import { useState, useEffect } from "react";
import { auth, db } from "../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { ClassItem, Student, Test, Score, Topic } from "../types";
import { fetchClasses, fetchStudents } from "../lib/db";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

export function AcademicReports() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  
  const [filterClass, setFilterClass] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      if (!auth.currentUser) return;
      setLoading(true);
      try {
        const uid = auth.currentUser.uid;
        const cls = await fetchClasses(uid);
        setClasses(cls);
        if (cls.length > 0) setFilterClass(cls[0].id);

        const stu = await fetchStudents(uid);
        setStudents(stu);

        const tq = query(collection(db, "tests"), where("userId", "==", uid));
        const testSnap = await getDocs(tq);
        setTests(testSnap.docs.map(d => ({ id: d.id, ...d.data() } as Test)));

        const sq = query(collection(db, "scores"), where("userId", "==", uid));
        const scoreSnap = await getDocs(sq);
        setScores(scoreSnap.docs.map(d => ({ id: d.id, ...d.data() } as Score)));

        const topQ = query(collection(db, "topics"), where("userId", "==", uid));
        const topSnap = await getDocs(topQ);
        setTopics(topSnap.docs.map(d => ({ id: d.id, ...d.data() } as Topic)));

      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  if (loading) return <div>Đang tải...</div>;

  const classStudents = students.filter(s => s.classId === filterClass);
  const classTests = tests.filter(t => t.classId === filterClass);
  const classScores = scores.filter(s => s.classId === filterClass);
  const classTopics = topics.filter(t => t.classId === filterClass);

  // Compute average score per topic for the class
  const topicAverages = classTopics.map(topic => {
    const topicTests = classTests.filter(t => t.topicId === topic.id);
    const topicTestIds = topicTests.map(t => t.id);
    const tScores = classScores.filter(s => topicTestIds.includes(s.testId));
    
    let totalRatio = 0;
    tScores.forEach(s => {
      const t = topicTests.find(x => x.id === s.testId);
      if (t && t.maxScore > 0) totalRatio += (s.score / t.maxScore);
    });
    
    return {
      name: topic.name,
      avg: tScores.length > 0 ? (totalRatio / tScores.length) * 10 : 0
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between gap-4 items-center">
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Phân tích Điểm số</h2>
        <div className="w-[200px]">
          <Select value={filterClass} onValueChange={setFilterClass}>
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Điểm trung bình theo chủ đề</CardTitle>
            <CardDescription>Thang điểm 10</CardDescription>
          </CardHeader>
          <CardContent>
            {topicAverages.length > 0 ? (
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topicAverages} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 10]} />
                    <Tooltip formatter={(value: number) => value.toFixed(1)} />
                    <Bar dataKey="avg" fill="#3b82f6" name="Điểm TB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-gray-500">Chưa có dữ liệu</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bảng điểm tổng hợp lớp {classes.find(c => c.id === filterClass)?.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 font-medium">Học sinh</th>
                  {classTopics.map(t => (
                    <th key={t.id} className="px-4 py-3 font-medium text-center">{t.name}</th>
                  ))}
                  <th className="px-4 py-3 font-medium text-center text-blue-600">Điểm TB</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {classStudents.map(stu => {
                  let overallRatio = 0;
                  let overallCount = 0;

                  return (
                    <tr key={stu.id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3 font-medium">{stu.name}</td>
                      {classTopics.map(topic => {
                        const topicTests = classTests.filter(t => t.topicId === topic.id);
                        const topicTestIds = topicTests.map(t => t.id);
                        const tScores = classScores.filter(s => s.studentId === stu.id && topicTestIds.includes(s.testId));
                        
                        let tRatio = 0;
                        tScores.forEach(s => {
                          const t = topicTests.find(x => x.id === s.testId);
                          if (t && t.maxScore > 0) {
                            tRatio += (s.score / t.maxScore);
                            overallRatio += (s.score / t.maxScore);
                            overallCount++;
                          }
                        });
                        const topicAvg = tScores.length > 0 ? (tRatio / tScores.length) * 10 : null;
                        
                        return (
                          <td key={topic.id} className="px-4 py-3 text-center">
                            {topicAvg !== null ? topicAvg.toFixed(1) : "-"}
                          </td>
                        );
                      })}
                      <td className="px-4 py-3 text-center font-bold text-blue-600">
                        {overallCount > 0 ? ((overallRatio / overallCount) * 10).toFixed(1) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
