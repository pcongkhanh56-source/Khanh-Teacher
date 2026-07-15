import { useState, useEffect, useRef } from "react";
import { auth, db } from "../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Button } from "../components/ui/button";
import { ClassItem, Student, Test, Score, Topic, Assignment, AssignmentSubmission, AttendanceRecord } from "../types";
import { fetchClasses, fetchStudents } from "../lib/db";
import { Brain, Sparkles, Loader2, Download, Printer } from "lucide-react";
import { toast } from "sonner";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from "recharts";

import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ImageRun, PageBreak } from "docx";
import { saveAs } from "file-saver";

interface ChartData {
  progressData: any[];
  topicData: any[];
  attendanceData: any[];
  evidenceImages: { testName: string; evidenceUrl: string; date: string }[];
}

const computeInsightAndCharts = (
    stuName: string,
    studentId: string,
    scores: Score[], 
    tests: Test[], 
    topics: Topic[], 
    subs: AssignmentSubmission[], 
    assigns: Assignment[], 
    attendances: AttendanceRecord[]
) => {
    const progressData = scores.map(s => {
      const t = tests.find(x => x.id === s.testId);
      return {
        date: t ? t.date : "",
        timestamp: t ? t.createdAt : 0,
        score: s.score,
        name: t ? t.name : "N/A",
        maxScore: t ? t.maxScore : 10,
        percent: t ? (s.score / t.maxScore) * 100 : 0
      };
    }).sort((a, b) => a.timestamp - b.timestamp);

    const evidenceImages: { testName: string; evidenceUrl: string; date: string }[] = [];
    scores.forEach(s => {
      if (s.evidenceUrl) {
         const t = tests.find(x => x.id === s.testId);
         if (t) {
             evidenceImages.push({
                 testName: t.name,
                 date: t.date,
                 evidenceUrl: s.evidenceUrl
             });
         }
      }
    });

    const topicScores: Record<string, { total: number; count: number }> = {};
    scores.forEach(s => {
      const t = tests.find(x => x.id === s.testId);
      if (t) {
        const topic = topics.find(tp => tp.id === t.topicId)?.name || "Khác";
        if (!topicScores[topic]) topicScores[topic] = { total: 0, count: 0 };
        topicScores[topic].total += (s.score / t.maxScore) * 100;
        topicScores[topic].count += 1;
      }
    });
    const topicData = Object.keys(topicScores).map(k => ({
      topic: k,
      averagePercent: Math.round(topicScores[k].total / topicScores[k].count)
    }));

    let present = 0, late = 0, absent = 0, excused = 0, total = 0;
    attendances.forEach(a => {
      const rec = a.records[studentId];
      if (rec) {
        total++;
        if (rec === "present") present++;
        else if (rec === "late") late++;
        else if (rec === "absent") absent++;
        else if (rec === "excused") excused++;
      }
    });

    const attendanceData = [
      { name: 'Có mặt', value: present, color: '#10b981' },
      { name: 'Đi muộn', value: late, color: '#f59e0b' },
      { name: 'Vắng', value: absent, color: '#ef4444' },
      { name: 'Có phép', value: excused, color: '#3b82f6' },
    ].filter(d => d.value > 0);

    let res = `**Báo cáo phân tích học tập: ${stuName}**\n\n`;
    
    const attendanceRate = total > 0 ? (present / total) * 100 : 100;
    res += `**1. Đánh giá Chuyên cần:**\n`;
    if (attendanceRate >= 90) res += `- Học sinh duy trì thái độ đi học cực kỳ đầy đủ (${Math.round(attendanceRate)}%). Đây là điểm tựa rất tốt để tiếp thu trọn vẹn kiến thức.\n`;
    else if (attendanceRate >= 75) res += `- Tỷ lệ chuyên cần khá (${Math.round(attendanceRate)}%), tuy nhiên cần hạn chế việc nghỉ học hoặc đi muộn để không bị hổng kiến thức.\n`;
    else res += `- Tỷ lệ chuyên cần thấp (${Math.round(attendanceRate)}%). Phụ huynh cần đôn đốc và theo dõi sát sao hơn việc đến lớp của em để đảm bảo chất lượng học tập.\n`;

    const submitted = subs.filter(s => s.status === 'submitted' || s.status === 'late').length;
    const hwRate = assigns.length > 0 ? (submitted / assigns.length) * 100 : 100;
    res += `\n**2. Ý thức làm bài tập:**\n`;
    if (hwRate >= 90) res += `- Rất có ý thức hoàn thành bài tập về nhà (${Math.round(hwRate)}%). Khả năng tự học và rèn luyện tại nhà được đánh giá cao.\n`;
    else if (hwRate >= 60) res += `- Đã làm bài tập tương đối đủ (${Math.round(hwRate)}%), nhưng đôi lúc còn quên hoặc chưa hoàn thành. Cần rèn luyện tính kỷ luật cao hơn.\n`;
    else res += `- Tỷ lệ làm bài tập thấp (${Math.round(hwRate)}%). Cần có sự phối hợp nhắc nhở từ gia đình, nếu không kiến thức sẽ nhanh chóng bị mai một.\n`;

    res += `\n**3. Năng lực theo Chủ đề:**\n`;
    if (topicData.length > 0) {
      const bestTopic = topicData.reduce((prev, curr) => (prev.averagePercent > curr.averagePercent) ? prev : curr);
      const weakestTopic = topicData.reduce((prev, curr) => (prev.averagePercent < curr.averagePercent) ? prev : curr);
      
      if (bestTopic.averagePercent >= 80) res += `- **Điểm mạnh:** Thể hiện sự vượt trội ở chủ đề "${bestTopic.topic}" (Trung bình ${bestTopic.averagePercent}%). Học sinh nắm rất vững tư duy ở phần này.\n`;
      else res += `- **Điểm mạnh:** Chủ đề tốt nhất hiện tại là "${bestTopic.topic}" (Trung bình ${bestTopic.averagePercent}%).\n`;

      if (weakestTopic.averagePercent < 60) res += `- **Điểm yếu:** Đang gặp khó khăn và hổng kiến thức ở chủ đề "${weakestTopic.topic}" (Trung bình ${weakestTopic.averagePercent}%). Cần sắp xếp lịch ôn tập bổ sung ngay phần này.\n`;
      else if (weakestTopic.topic !== bestTopic.topic) res += `- **Cần chú ý:** Chủ đề "${weakestTopic.topic}" (${weakestTopic.averagePercent}%) chưa đạt mức điểm tối ưu, cần rèn luyện thêm nhiều dạng bài tập.\n`;
    } else {
      res += `- Chưa có đủ dữ liệu kiểm tra để đánh giá sâu về năng lực từng chủ đề.\n`;
    }

    res += `\n**4. Xu hướng học tập:**\n`;
    if (progressData.length >= 2) {
      const firstHalf = progressData.slice(0, Math.floor(progressData.length / 2));
      const secondHalf = progressData.slice(Math.floor(progressData.length / 2));
      const firstAvg = firstHalf.reduce((sum, item) => sum + item.percent, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((sum, item) => sum + item.percent, 0) / secondHalf.length;
      
      if (secondAvg - firstAvg > 10) res += `- Đang có dấu hiệu **tiến bộ rõ rệt** qua thời gian. Điểm số các bài test gần đây cải thiện đáng kể so với trước đó. Tiếp tục phát huy!\n`;
      else if (firstAvg - secondAvg > 10) res += `- Đang có dấu hiệu **sa sút**. Kết quả gần đây đang thấp hơn so với giai đoạn trước. Cần tìm hiểu nguyên nhân (tâm lý, độ khó của bài) để có biện pháp hỗ trợ kịp thời.\n`;
      else res += `- Phong độ duy trì ở mức **ổn định**, không có nhiều biến động lớn.\n`;
    } else {
      res += `- Cần thêm các bài kiểm tra định kỳ để đánh giá chính xác xu hướng phát triển.\n`;
    }

    return { insight: res, chartData: { progressData, topicData, attendanceData, evidenceImages } };
}

const base64ToUint8Array = (base64: string) => {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
};

const generateWordParagraphs = (
  stuName: string, 
  insight: string, 
  attendanceImg: string | null, 
  topicImg: string | null, 
  progressImg: string | null, 
  evidenceImages: { testName: string; evidenceUrl: string; date: string }[],
  isFirst: boolean = true
) => {
      const paragraphs: Paragraph[] = [];
      
      if (!isFirst) {
          paragraphs.push(new Paragraph({ children: [new PageBreak()] }));
      }
      
      paragraphs.push(
        new Paragraph({
          text: "BÁO CÁO KẾT QUẢ HỌC TẬP",
          heading: HeadingLevel.HEADING_1,
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 }
        })
      );
      
      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: "Học sinh: ", bold: true }),
            new TextRun({ text: stuName }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 }
        })
      );
      
      const lines = insight.split('\n');
      for (const line of lines) {
        if (!line.trim()) {
           paragraphs.push(new Paragraph({ text: "", spacing: { after: 200 } }));
           continue;
        }
        
        const parts = line.split(/(\*\*.*?\*\*)/g);
        const runs = parts.map(part => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return new TextRun({ text: part.slice(2, -2), bold: true });
          }
          return new TextRun({ text: part });
        });
        
        paragraphs.push(new Paragraph({
          children: runs,
          spacing: { after: 120 }
        }));
      }

      if (attendanceImg || topicImg || progressImg) {
         paragraphs.push(new Paragraph({
            text: "Biểu đồ học tập",
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 400, after: 200 }
         }));
      }

      if (attendanceImg) {
        paragraphs.push(new Paragraph({ text: "1. Chuyên cần", bold: true, spacing: { before: 200, after: 100 } }));
        paragraphs.push(new Paragraph({
          children: [
            new ImageRun({
              data: base64ToUint8Array(attendanceImg.split(",")[1]),
              transformation: { width: 400, height: 250 }
            })
          ],
          alignment: AlignmentType.CENTER
        }));
      }

      if (topicImg) {
        paragraphs.push(new Paragraph({ text: "2. Điểm trung bình theo chủ đề", bold: true, spacing: { before: 400, after: 100 } }));
        paragraphs.push(new Paragraph({
          children: [
            new ImageRun({
              data: base64ToUint8Array(topicImg.split(",")[1]),
              transformation: { width: 400, height: 250 }
            })
          ],
          alignment: AlignmentType.CENTER
        }));
      }

      if (progressImg) {
        paragraphs.push(new Paragraph({ text: "3. Sự tiến bộ qua các bài kiểm tra", bold: true, spacing: { before: 400, after: 100 } }));
        paragraphs.push(new Paragraph({
          children: [
            new ImageRun({
              data: base64ToUint8Array(progressImg.split(",")[1]),
              transformation: { width: 500, height: 300 }
            })
          ],
          alignment: AlignmentType.CENTER
        }));
      }

      if (evidenceImages && evidenceImages.length > 0) {
        paragraphs.push(new Paragraph({
          text: "MINH CHỨNG BÀI KIỂM TRA",
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 600, after: 200 }
        }));
        
        evidenceImages.forEach((ev, index) => {
          paragraphs.push(new Paragraph({ 
            text: `${index + 1}. Bài: ${ev.testName} (Ngày: ${ev.date})`, 
            bold: true, 
            spacing: { before: 300, after: 100 } 
          }));
          try {
            const base64Data = ev.evidenceUrl.split(",")[1];
            if (base64Data) {
              paragraphs.push(new Paragraph({
                children: [
                  new ImageRun({
                    data: base64ToUint8Array(base64Data),
                    transformation: { width: 450, height: 450 }
                  })
                ],
                alignment: AlignmentType.CENTER,
                spacing: { after: 200 }
              }));
            }
          } catch (e) {
            console.error("Lỗi chèn ảnh minh chứng", e);
          }
        });
      }
      
      return paragraphs;
}

export function AIInsights() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  
  const [filterClass, setFilterClass] = useState<string>("");
  const [filterStudent, setFilterStudent] = useState<string>("");
  const [loadingData, setLoadingData] = useState(true);
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  
  const [bulkExportData, setBulkExportData] = useState<{ student: Student, insight: string, chartData: ChartData }[] | null>(null);
  const [isExportingAll, setIsExportingAll] = useState(false);

  const reportRef = useRef<HTMLDivElement>(null);
  const attendanceChartRef = useRef<HTMLDivElement>(null);
  const topicChartRef = useRef<HTMLDivElement>(null);
  const progressChartRef = useRef<HTMLDivElement>(null);
  
  const bulkExportRef = useRef<HTMLDivElement>(null);

  const getSvgAsBase64 = (container: HTMLDivElement | null): Promise<string | null> => {
    if (!container) return Promise.resolve(null);
    const svg = container.querySelector("svg");
    if (!svg) return Promise.resolve(null);
    
    return new Promise((resolve) => {
      try {
        const clone = svg.cloneNode(true) as SVGSVGElement;
        const width = svg.clientWidth || 400;
        const height = svg.clientHeight || 250;
        clone.setAttribute("width", width.toString());
        clone.setAttribute("height", height.toString());
        
        // Inline styles for recharts to ensure rendering
        const style = document.createElement('style');
        style.innerHTML = `
          text { font-family: sans-serif; }
          .recharts-text { fill: #333; }
        `;
        clone.insertBefore(style, clone.firstChild);

        const svgData = new XMLSerializer().serializeToString(clone);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        
        const img = new Image();
        const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);
        
        img.onload = () => {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL("image/png"));
        };
        img.onerror = () => {
          resolve(null);
        };
        img.src = url;
      } catch (e) {
        console.error(e);
        resolve(null);
      }
    });
  };

  useEffect(() => {
    const loadData = async () => {
      if (!auth.currentUser) return;
      setLoadingData(true);
      try {
        const uid = auth.currentUser.uid;
        const cls = await fetchClasses(uid);
        setClasses(cls);
        if (cls.length > 0) setFilterClass(cls[0].id);
        const stu = await fetchStudents(uid);
        setStudents(stu);
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingData(false);
      }
    };
    loadData();
  }, []);

  const handleGenerateInsight = async () => {
    if (!auth.currentUser || !filterStudent) {
      toast.error("Vui lòng chọn học sinh");
      return;
    }
    setIsGenerating(true);
    setInsight(null);
    setChartData(null);
    try {
      const uid = auth.currentUser.uid;
      
      const [scoresSnap, testsSnap, topicsSnap, subsSnap, assignsSnap, attSnap] = await Promise.all([
        getDocs(query(collection(db, "scores"), where("userId", "==", uid), where("studentId", "==", filterStudent))),
        getDocs(query(collection(db, "tests"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "topics"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "assignmentSubmissions"), where("userId", "==", uid), where("studentId", "==", filterStudent))),
        getDocs(query(collection(db, "assignments"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "attendance"), where("userId", "==", uid), where("classId", "==", filterClass))),
      ]);

      const scores = scoresSnap.docs.map(d => d.data() as Score);
      const tests = testsSnap.docs.map(d => ({id: d.id, ...d.data()} as Test));
      const topics = topicsSnap.docs.map(d => ({id: d.id, ...d.data()} as Topic));
      const subs = subsSnap.docs.map(d => d.data() as AssignmentSubmission);
      const assigns = assignsSnap.docs.map(d => ({id: d.id, ...d.data()} as Assignment));
      const attendances = attSnap.docs.map(d => d.data() as AttendanceRecord);

      const stuName = students.find(s => s.id === filterStudent)?.name || "N/A";

      const data = computeInsightAndCharts(stuName, filterStudent, scores, tests, topics, subs, assigns, attendances);

      // Simulate a bit of delay for UI feel
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      setChartData(data.chartData);
      setInsight(data.insight);
    } catch (e) {
      console.error(e);
      toast.error("Có lỗi xảy ra khi phân tích");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExportWord = async () => {
    const stuName = students.find(s => s.id === filterStudent)?.name || "Report";
    
    if (!insight) return;

    const toastId = toast.loading("Đang tạo file Word...");
    try {
      const attendanceImg = await getSvgAsBase64(attendanceChartRef.current);
      const topicImg = await getSvgAsBase64(topicChartRef.current);
      const progressImg = await getSvgAsBase64(progressChartRef.current);
      
      const paragraphs = generateWordParagraphs(
        stuName, 
        insight, 
        attendanceImg, 
        topicImg, 
        progressImg, 
        chartData.evidenceImages,
        true
      );

      const doc = new Document({
        sections: [
          {
            properties: {},
            children: paragraphs,
          },
        ],
      });
      
      const blob = await Packer.toBlob(doc);
      saveAs(blob, `BaoCao_HocTap_${stuName}.docx`);
      toast.success("Xuất báo cáo Word thành công", { id: toastId });
    } catch (error) {
      console.error(error);
      toast.error("Có lỗi xảy ra khi tạo file Word", { id: toastId });
    }
  };
  
  const handleExportAllWord = async () => {
    if (!auth.currentUser || !filterClass) {
      toast.error("Vui lòng chọn lớp học");
      return;
    }
    
    const toastId = toast.loading("Đang thu thập dữ liệu lớp...");
    setIsExportingAll(true);
    
    try {
      const uid = auth.currentUser.uid;
      const classStudents = students.filter(s => s.classId === filterClass);
      
      if (classStudents.length === 0) {
          toast.error("Lớp không có học sinh", { id: toastId });
          setIsExportingAll(false);
          return;
      }
      
      const [scoresSnap, testsSnap, topicsSnap, subsSnap, assignsSnap, attSnap] = await Promise.all([
        getDocs(query(collection(db, "scores"), where("userId", "==", uid))),
        getDocs(query(collection(db, "tests"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "topics"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "assignmentSubmissions"), where("userId", "==", uid))),
        getDocs(query(collection(db, "assignments"), where("userId", "==", uid), where("classId", "==", filterClass))),
        getDocs(query(collection(db, "attendance"), where("userId", "==", uid), where("classId", "==", filterClass))),
      ]);
      
      const allScores = scoresSnap.docs.map(d => d.data() as Score);
      const tests = testsSnap.docs.map(d => ({id: d.id, ...d.data()} as Test));
      const topics = topicsSnap.docs.map(d => ({id: d.id, ...d.data()} as Topic));
      const allSubs = subsSnap.docs.map(d => d.data() as AssignmentSubmission);
      const assigns = assignsSnap.docs.map(d => ({id: d.id, ...d.data()} as Assignment));
      const attendances = attSnap.docs.map(d => d.data() as AttendanceRecord);
      
      const exportData = classStudents.map(student => {
          const stuScores = allScores.filter(s => s.studentId === student.id);
          const stuSubs = allSubs.filter(s => s.studentId === student.id);
          
          const data = computeInsightAndCharts(student.name, student.id, stuScores, tests, topics, stuSubs, assigns, attendances);
          return { student, insight: data.insight, chartData: data.chartData };
      });
      
      setBulkExportData(exportData);
      toast.loading("Đang tạo biểu đồ và file Word...", { id: toastId });
    } catch(e) {
      console.error(e);
      toast.error("Có lỗi xảy ra", { id: toastId });
      setIsExportingAll(false);
    }
  };
  
  useEffect(() => {
      const processBulkExport = async () => {
          if (!bulkExportData || bulkExportData.length === 0 || !bulkExportRef.current) return;
          
          try {
              // Wait for charts to render
              await new Promise(resolve => setTimeout(resolve, 1000));
              
              let allParagraphs: Paragraph[] = [];
              
              for (let i = 0; i < bulkExportData.length; i++) {
                  const data = bulkExportData[i];
                  const container = bulkExportRef.current.querySelector(`#bulk-student-${data.student.id}`);
                  
                  let attendanceImg = null;
                  let topicImg = null;
                  let progressImg = null;
                  
                  if (container) {
                      attendanceImg = await getSvgAsBase64(container.querySelector(".bulk-attendance") as HTMLDivElement);
                      topicImg = await getSvgAsBase64(container.querySelector(".bulk-topic") as HTMLDivElement);
                      progressImg = await getSvgAsBase64(container.querySelector(".bulk-progress") as HTMLDivElement);
                  }
                  
                  const studentParagraphs = generateWordParagraphs(
                      data.student.name, 
                      data.insight, 
                      attendanceImg, 
                      topicImg, 
                      progressImg, 
                      data.chartData.evidenceImages,
                      i === 0
                  );
                  allParagraphs = [...allParagraphs, ...studentParagraphs];
              }
              
              const cls = classes.find(c => c.id === filterClass);
              const clsName = cls ? cls.name : "Class";
              
              const doc = new Document({
                sections: [
                  {
                    properties: {},
                    children: allParagraphs,
                  },
                ],
              });
              
              const blob = await Packer.toBlob(doc);
              saveAs(blob, `BaoCao_HocTap_${clsName}.docx`);
              toast.success("Xuất báo cáo hàng loạt thành công");
          } catch(e) {
              console.error(e);
              toast.error("Lỗi tạo file Word hàng loạt");
          } finally {
              setBulkExportData(null);
              setIsExportingAll(false);
          }
      };
      
      if (bulkExportData) {
          processBulkExport();
      }
  }, [bulkExportData, classes, filterClass]);

  if (loadingData) return <div>Đang tải...</div>;
  const classStudents = students.filter(s => s.classId === filterClass);

  return (
    <div className="space-y-6 relative">
      <div className="flex items-center gap-2 print:hidden">
        <Brain className="w-8 h-8 text-blue-600" />
        <h2 className="text-2xl font-bold tracking-tight text-gray-900">Báo Cáo Học Tập & AI Insights</h2>
      </div>
      
      <Card className="max-w-4xl print:hidden">
        <CardHeader>
          <CardTitle>Công cụ Phân tích</CardTitle>
          <CardDescription>
            Tạo báo cáo toàn diện với biểu đồ và nhận xét chi tiết.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4 flex-wrap">
            <Select value={filterClass} onValueChange={setFilterClass}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Chọn lớp" />
              </SelectTrigger>
              <SelectContent>
                {classes.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStudent} onValueChange={setFilterStudent}>
              <SelectTrigger className="w-full sm:w-[250px]">
                <SelectValue placeholder="Chọn học sinh" />
              </SelectTrigger>
              <SelectContent>
                {classStudents.map(s => (
                  <SelectItem key={s.id} value={s.id}>{s.name} - {s.studentCode}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button onClick={handleGenerateInsight} disabled={isGenerating || !filterStudent} className="bg-blue-600 hover:bg-blue-700">
              {isGenerating ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang phân tích...</>
              ) : (
                <><Sparkles className="mr-2 h-4 w-4" /> Phân tích ngay</>
              )}
            </Button>

            {insight && (
               <Button onClick={handleExportWord} variant="outline" className="border-blue-600 text-blue-600 hover:bg-blue-50">
                 <Download className="mr-2 h-4 w-4" /> Xuất Word (Cá nhân)
               </Button>
            )}
            
            <Button onClick={handleExportAllWord} disabled={isExportingAll || classStudents.length === 0} variant="secondary">
               {isExportingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
               Xuất hàng loạt lớp này
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Single Export Display */}
      {insight && chartData && (
        <div ref={reportRef} className="bg-white p-8 rounded-xl border border-gray-200 shadow-sm space-y-8 max-w-4xl print:border-none print:shadow-none print:p-0">
          <div className="text-center border-b pb-6">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">BÁO CÁO KẾT QUẢ HỌC TẬP</h1>
            <p className="text-lg text-gray-600">
              Học sinh: <span className="font-semibold text-gray-900">{students.find(s => s.id === filterStudent)?.name}</span>
            </p>
          </div>

          <div className="space-y-4">
            <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Brain className="h-5 w-5 text-blue-600" /> Nhận xét từ Hệ thống
            </h3>
            <div className="bg-blue-50/50 p-6 rounded-lg border border-blue-100 text-gray-800 leading-relaxed whitespace-pre-wrap text-sm md:text-base">
              {insight}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6">
            {/* Biểu đồ chuyên cần */}
            <div className="space-y-4">
              <h4 className="text-lg font-semibold text-gray-800 text-center">Biểu đồ Chuyên cần</h4>
              <div className="h-[250px] w-full" ref={attendanceChartRef}>
                {chartData.attendanceData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData.attendanceData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        isAnimationActive={false}
                      >
                        {chartData.attendanceData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 italic">Chưa có dữ liệu chuyên cần</div>
                )}
              </div>
            </div>

            {/* Biểu đồ năng lực theo chủ đề */}
            <div className="space-y-4">
              <h4 className="text-lg font-semibold text-gray-800 text-center">Điểm Trung bình theo Chủ đề (%)</h4>
              <div className="h-[250px] w-full" ref={topicChartRef}>
                {chartData.topicData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData.topicData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="topic" fontSize={12} tickFormatter={(val) => val.length > 10 ? val.substring(0, 10) + '...' : val} />
                      <YAxis fontSize={12} domain={[0, 100]} />
                      <RechartsTooltip />
                      <Bar dataKey="averagePercent" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Trung bình (%)" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 italic">Chưa có dữ liệu điểm chủ đề</div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-6 border-t space-y-4">
            <h4 className="text-lg font-semibold text-gray-800">Sự tiến bộ qua các bài kiểm tra (%)</h4>
            <div className="h-[300px] w-full mt-4" ref={progressChartRef}>
              {chartData.progressData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData.progressData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={12} tickFormatter={(val) => val.length > 10 ? val.substring(0, 10) + '...' : val} />
                    <YAxis fontSize={12} domain={[0, 100]} />
                    <RechartsTooltip />
                    <Line type="monotone" dataKey="percent" stroke="#8b5cf6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Tỷ lệ đạt (%)" isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-gray-400 italic border rounded-lg bg-gray-50">
                  Chưa có dữ liệu bài kiểm tra
                </div>
              )}
            </div>
          </div>
          
          <div className="pt-8 text-center text-gray-400 text-sm">
            --- Báo cáo được tạo tự động bởi hệ thống AI ---
          </div>
        </div>
      )}
      
      {/* Hidden Bulk Export Elements */}
      {bulkExportData && (
        <div ref={bulkExportRef} className="absolute -left-[9999px] top-0 opacity-0 pointer-events-none w-[800px]">
          {bulkExportData.map(data => (
              <div key={data.student.id} id={`bulk-student-${data.student.id}`}>
                  <div className="bulk-attendance h-[250px] w-[400px]">
                    {data.chartData.attendanceData.length > 0 && (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.chartData.attendanceData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            isAnimationActive={false}
                          >
                            {data.chartData.attendanceData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  
                  <div className="bulk-topic h-[250px] w-[400px]">
                    {data.chartData.topicData.length > 0 && (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.chartData.topicData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                          <XAxis dataKey="topic" fontSize={12} tickFormatter={(val) => val.length > 10 ? val.substring(0, 10) + '...' : val} />
                          <YAxis fontSize={12} domain={[0, 100]} />
                          <Bar dataKey="averagePercent" fill="#3b82f6" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  
                  <div className="bulk-progress h-[300px] w-[500px]">
                    {data.chartData.progressData.length > 0 && (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data.chartData.progressData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                          <XAxis dataKey="name" fontSize={12} tickFormatter={(val) => val.length > 10 ? val.substring(0, 10) + '...' : val} />
                          <YAxis fontSize={12} domain={[0, 100]} />
                          <Line type="monotone" dataKey="percent" stroke="#8b5cf6" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </div>
              </div>
          ))}
        </div>
      )}
    </div>
  );
}
