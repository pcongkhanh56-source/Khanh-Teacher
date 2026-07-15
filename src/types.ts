export interface ClassItem {
  id: string;
  userId: string;
  name: string;
  grade: string;
  monthlyFee: number;
  schedule: string;
  notes?: string;
  createdAt: number;
  isDeleted?: boolean;
  deletedAt?: number;
}

export interface Student {
  id: string;
  userId: string;
  name: string;
  studentCode: string;
  classId: string;
  parentPhone: string;
  school?: string;
  dob?: string;
  enrollmentDate?: string;
  avatar?: string;
  notes?: string;
  createdAt: number;
  isDeleted?: boolean;
  deletedAt?: number;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  classId: string;
  date: string; // YYYY-MM-DD
  records: Record<string, "present" | "excused" | "unexcused">; // studentId -> status
  createdAt: number;
}

export interface FeeRecord {
  id: string;
  userId: string;
  studentId: string;
  classId: string;
  month: string; // YYYY-MM
  amountDue: number;
  amountPaid: number;
  status: "paid" | "partial" | "unpaid";
  paymentDate?: string; // YYYY-MM-DD
  notes?: string;
  createdAt: number;
}

export interface Topic {
  id: string;
  userId: string;
  classId: string;
  name: string;
  createdAt: number;
}

export interface Test {
  id: string;
  userId: string;
  classId: string;
  topicId: string;
  name: string;
  type: "quiz" | "exam" | "mock" | "homework" | "end_of_topic";
  date: string;
  maxScore: number;
  createdAt: number;
}

export interface Score {
  id: string;
  userId: string;
  classId: string;
  testId: string;
  studentId: string;
  score: number;
  evidenceUrl?: string;
  createdAt: number;
}

export interface Assignment {
  id: string;
  userId: string;
  classId: string;
  topicId: string;
  title: string;
  assignDate: string;
  dueDate: string;
  createdAt: number;
}

export interface AssignmentSubmission {
  id: string;
  userId: string;
  assignmentId: string;
  studentId: string;
  status: "submitted" | "unsubmitted" | "late" | "not_done";
  createdAt: number;
}

export interface BehaviorLog {
  id: string;
  userId: string;
  classId: string;
  studentId: string;
  date: string;
  positive: string[];
  negative: string[];
  createdAt: number;
}

export interface TeacherNote {
  id: string;
  userId: string;
  classId: string;
  studentId: string;
  date: string;
  note: string;
  createdAt: number;
}

export interface Alert {
  id: string;
  userId: string;
  studentId: string;
  type: "absence" | "score_drop" | "no_hw" | "unpaid_fee" | "low_attendance";
  message: string;
  isRead: boolean;
  createdAt: number;
}
