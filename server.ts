import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post("/api/generate-reminder", async (req, res) => {
    try {
      const { studentName, month, amount, style } = req.body;
      
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "Gemini API key is missing" });
      }

      const ai = new GoogleGenAI({ apiKey });
      
      let prompt = `Bạn là một trợ lý ảo hỗ trợ giáo viên viết tin nhắn nhắc nợ học phí cho phụ huynh.
Thông tin:
- Tên học sinh: ${studentName}
- Tháng nợ: ${month}
- Số tiền còn thiếu: ${amount}
`;

      if (style === "polite") {
        prompt += `Yêu cầu: Viết một tin nhắn ngắn gọn, lịch sự, trang trọng để gửi cho phụ huynh. Không thêm lời chào hỏi hay kết thúc thừa, chỉ xuất ra nội dung tin nhắn. Ví dụ mẫu: "Kính gửi phụ huynh em Nguyễn Văn A. Học phí tháng 7 của em hiện còn thiếu 500.000 đồng. Kính mong phụ huynh sắp xếp hoàn thành trước ngày 05/08. Xin cảm ơn."`;
      } else {
        prompt += `Yêu cầu: Viết một tin nhắn ngắn gọn, thân thiện, nhẹ nhàng để gửi cho phụ huynh qua Zalo. Không thêm lời chào hỏi hay kết thúc thừa, chỉ xuất ra nội dung tin nhắn. Ví dụ mẫu: "Chào phụ huynh em Nguyễn Văn A. Em xin nhắc nhẹ học phí tháng 7 của con hiện còn thiếu 500.000 đồng. Phụ huynh thuận tiện thì hỗ trợ giúp em nhé. Em cảm ơn nhiều ạ."`;
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
      });

      res.json({ message: response.text });
    } catch (error) {
      console.error("Error generating reminder:", error);
      res.status(500).json({ error: "Failed to generate reminder" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
