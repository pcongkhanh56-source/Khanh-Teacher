import { db } from "./firebase";
import { collection, query, where, getDocs, doc, setDoc, updateDoc, deleteDoc, addDoc, getDoc } from "firebase/firestore";
import { ClassItem, Student, AttendanceRecord, FeeRecord } from "../types";

export const fetchClasses = async (userId: string, includeDeleted = false): Promise<ClassItem[]> => {
  const q = query(collection(db, "classes"), where("userId", "==", userId));
  const snap = await getDocs(q);
  let results = snap.docs.map(d => ({ id: d.id, ...d.data() } as ClassItem));
  if (!includeDeleted) results = results.filter(c => !c.isDeleted);
  return results.sort((a,b) => b.createdAt - a.createdAt);
};

export const fetchStudents = async (userId: string, includeDeleted = false): Promise<Student[]> => {
  const q = query(collection(db, "students"), where("userId", "==", userId));
  const snap = await getDocs(q);
  let results = snap.docs.map(d => ({ id: d.id, ...d.data() } as Student));
  if (!includeDeleted) results = results.filter(s => !s.isDeleted);
  return results.sort((a,b) => b.createdAt - a.createdAt);
};

export const fetchFees = async (userId: string, month?: string): Promise<FeeRecord[]> => {
  let q = query(collection(db, "fees"), where("userId", "==", userId));
  if (month) {
    q = query(collection(db, "fees"), where("userId", "==", userId), where("month", "==", month));
  }
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as FeeRecord)).sort((a,b) => b.createdAt - a.createdAt);
};

export const createFeeRecordsForMonth = async (userId: string, month: string) => {
  // Find all students
  const students = await fetchStudents(userId);
  const classes = await fetchClasses(userId);
  const existingFees = await fetchFees(userId, month);
  
  const classMap = new Map(classes.map(c => [c.id, c]));
  const existingStudentIds = new Set(existingFees.map(f => f.studentId));

  const promises = students.map(async (student) => {
    if (!existingStudentIds.has(student.id)) {
      const cls = classMap.get(student.classId);
      if (cls) {
        const newFee: Omit<FeeRecord, 'id'> = {
          userId,
          studentId: student.id,
          classId: student.classId,
          month,
          amountDue: cls.monthlyFee,
          amountPaid: 0,
          status: "unpaid",
          createdAt: Date.now()
        };
        await addDoc(collection(db, "fees"), newFee);
      }
    }
  });

  await Promise.all(promises);
};
