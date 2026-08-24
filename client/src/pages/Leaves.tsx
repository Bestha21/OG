import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useEntity } from "@/lib/entityContext";
import { useCurrentEmployee } from "@/hooks/use-employees";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { 
  CalendarPlus, CheckCircle, XCircle, Calendar, Clock, 
  Gift, AlertTriangle, Plus, Shield, FileText,
  CalendarDays, Heart, Baby, Award, Info, Search, Users, User, Download
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Employee, LeaveRequest, Holiday, LeaveType, LeaveBalance } from "@shared/schema";

const LEAVE_POLICY = [
  {
    code: "EL", name: "Earned Leave", entitlement: 18, icon: Gift,
    credited: "End of Quarter (4.5 days/quarter)", halfDay: true, probation: false,
    onJoining: "Pro-rata basis", maxAtOnce: "As per availability",
    carryForward: "Max 30 days, rest lapsed", encashment: "Yes, on separation only",
    clubbing: "Yes, with SL, BL, PL, ML, CO & LWP", sandwich: "No", noticePeriod: "No",
    color: "bg-green-500", bgColor: "bg-green-50", textColor: "text-green-700"
  },
  {
    code: "CL", name: "Casual Leave", entitlement: 7, icon: Calendar,
    credited: "Bi-Annually (3.5 days on 1st Jan & 1st Jul)", halfDay: true, probation: true,
    onJoining: "Pro-rata basis", maxAtOnce: "Max 02 days (excess converts to EL)",
    carryForward: "No (lapses at year-end & on exit)", encashment: "No",
    clubbing: "Only with CO & LWP", sandwich: "No", noticePeriod: "No",
    color: "bg-blue-500", bgColor: "bg-blue-50", textColor: "text-blue-700"
  },
  {
    code: "GL", name: "General Leave", entitlement: 6.5, icon: Calendar,
    credited: "Bi-Annually (3.25 days on 1st Jan & 1st Jul)", halfDay: true, probation: true,
    onJoining: "Pro-rata basis", maxAtOnce: "Max 02 days",
    carryForward: "No (lapses at year-end & on exit)", encashment: "No",
    clubbing: "Only with CO & LWP", sandwich: "No", noticePeriod: "No",
    color: "bg-teal-500", bgColor: "bg-teal-50", textColor: "text-teal-700",
    consultantOnly: true
  },
  {
    code: "SL", name: "Sick Leave", entitlement: 7, icon: AlertTriangle,
    credited: "Bi-Annually (3.5 days on 1st Jan & 1st Jul)", halfDay: true, probation: true,
    onJoining: "Pro-rata basis", maxAtOnce: "As per availability",
    carryForward: "No (lapses at year-end)", encashment: "No",
    clubbing: "No", sandwich: "No", noticePeriod: "VP approval required",
    color: "bg-red-500", bgColor: "bg-red-50", textColor: "text-red-700"
  },
  {
    code: "BL", name: "Bereavement Leave", entitlement: 2, icon: Heart,
    credited: "Per Occurrence", halfDay: true, probation: true,
    onJoining: "-", maxAtOnce: "-",
    carryForward: "No (lapses at year-end)", encashment: "No",
    clubbing: "Yes, with EL", sandwich: "No", noticePeriod: "VP approval required",
    color: "bg-slate-500", bgColor: "bg-slate-50", textColor: "text-slate-700"
  },
  {
    code: "PL", name: "Paternity Leave", entitlement: 4, icon: Baby,
    credited: "Per Occurrence", halfDay: false, probation: false,
    onJoining: "-", maxAtOnce: "4 days (single stretch, within 30 days of childbirth)",
    carryForward: "No", encashment: "No",
    clubbing: "No", sandwich: "No", noticePeriod: "No",
    color: "bg-purple-500", bgColor: "bg-purple-50", textColor: "text-purple-700",
    gender: "male"
  },
  {
    code: "ML", name: "Maternity Leave", entitlement: 182, icon: Baby,
    credited: "Per Occurrence", halfDay: false, probation: false,
    onJoining: "-", maxAtOnce: "26 weeks (182 days)",
    carryForward: "No", encashment: "No",
    clubbing: "No", sandwich: "No", noticePeriod: "No",
    color: "bg-pink-500", bgColor: "bg-pink-50", textColor: "text-pink-700",
    gender: "female"
  },
  {
    code: "CO", name: "Comp Off", entitlement: null, icon: Award,
    credited: "On approval of weekend/holiday work", halfDay: true, probation: true,
    onJoining: "-", maxAtOnce: "As per availability",
    carryForward: "Lapses after 60 days", encashment: "No",
    clubbing: "Only with CL & LWP", sandwich: "No", noticePeriod: "No",
    color: "bg-orange-500", bgColor: "bg-orange-50", textColor: "text-orange-700"
  },
];

const BASE_LEAVE_TYPE_OPTIONS = [
  { value: "earned", label: "Earned Leave (EL)" },
  { value: "casual", label: "Casual Leave (CL)" },
  { value: "general", label: "General Leave (GL)", consultantOnly: true },
  { value: "sick", label: "Sick Leave (SL)" },
  { value: "bereavement", label: "Bereavement Leave (BL)" },
  { value: "paternity", label: "Paternity Leave (PL)", gender: "male" },
  { value: "maternity", label: "Maternity Leave (ML)", gender: "female" },
  { value: "comp_off", label: "Comp Off (CO)" },
  { value: "lop", label: "Loss of Pay (LOP)" },
];

function getLeaveStatusBadge(status: string | null) {
  switch (status) {
    case 'approved':
      return <Badge className="bg-green-100 text-green-700">Approved</Badge>;
    case 'rejected':
      return <Badge className="bg-red-100 text-red-700">Rejected</Badge>;
    case 'cancelled':
      return <Badge className="bg-slate-100 text-slate-700">Cancelled</Badge>;
    default:
      return <Badge className="bg-yellow-100 text-yellow-700">Pending</Badge>;
  }
}

export default function Leaves() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [leaveType, setLeaveType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [medicalCertificateUrl, setMedicalCertificateUrl] = useState("");
  const [medicalCertificateFile, setMedicalCertificateFile] = useState<File | null>(null);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState("first_half");
  const [rejectRemarks, setRejectRemarks] = useState("");
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [compOffDialogOpen, setCompOffDialogOpen] = useState(false);
  const [compOffWorkDate, setCompOffWorkDate] = useState("");
  const [compOffHours, setCompOffHours] = useState("8");
  const [compOffReason, setCompOffReason] = useState("");

  const [viewMode, setViewMode] = useState<"self" | "all" | "specific">("self");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);

  const { entityFilterParam, selectedEntityIds, entities } = useEntity();
  const { data: employees } = useQuery<Employee[]>({
    queryKey: ["/api/employees", selectedEntityIds],
    queryFn: async () => {
      const res = await fetch(`/api/employees${entityFilterParam ? `?${entityFilterParam}` : ''}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const { data: leaves } = useQuery<LeaveRequest[]>({
    queryKey: ["/api/leaves"],
  });

  const { data: holidays } = useQuery<Holiday[]>({
    queryKey: ["/api/holidays"],
  });

  const { data: leaveTypesDb } = useQuery<LeaveType[]>({
    queryKey: ["/api/leave-types"],
  });

  const { data: selfEmployee } = useCurrentEmployee();
  const currentEmployee = selfEmployee ?? employees?.find(e => e.email?.toLowerCase() === user?.email?.toLowerCase());
  const userRoles = (currentEmployee?.accessRole || "employee").split(",").map((r: string) => r.trim());
  const isAdmin = userRoles.includes("admin") || userRoles.includes("hr") || userRoles.includes("hr_manager");
  const isManager = !isAdmin && employees?.some(e =>
    e.reportingManagerId === currentEmployee?.employeeCode ||
    String(e.reportingManagerId) === String(currentEmployee?.id)
  );
  const hasReportees = isAdmin || isManager;

  const { data: leaveBalances } = useQuery<LeaveBalance[]>({
    queryKey: [`/api/leave-balances?employeeId=${currentEmployee?.id}`],
    enabled: !!currentEmployee?.id,
  });

  const { data: exitRecords } = useQuery<any[]>({
    queryKey: [`/api/exit-records?employeeId=${currentEmployee?.id}`],
    enabled: !!currentEmployee?.id,
  });
  const isOnNoticePeriod = exitRecords?.some((er: any) => !['completed', 'cancelled', 'rejected'].includes(er.clearanceStatus));

  const { data: myCompOffRequests } = useQuery<any[]>({
    queryKey: ["/api/my-comp-off-requests"],
    enabled: !!currentEmployee?.id,
  });

  const { data: compOffBalance } = useQuery<any>({
    queryKey: ["/api/my-comp-off-balance"],
    enabled: !!currentEmployee?.id,
  });

  const { data: allCompOffRequests } = useQuery<any[]>({
    queryKey: ["/api/comp-off-requests"],
    enabled: isAdmin || !!isManager,
  });

  const viewableMembers = useMemo(() => {
    if (!employees || !currentEmployee) return [];
    if (isAdmin) return employees.filter(e => e.status === "active");
    return employees.filter(e => e.status === "active" && e.reportingManagerId === currentEmployee.employeeCode);
  }, [employees, currentEmployee, isAdmin]);

  const filteredSearchMembers = useMemo(() => {
    if (!memberSearch.trim()) return viewableMembers;
    const q = memberSearch.toLowerCase();
    return viewableMembers.filter(e =>
      `${e.firstName} ${e.lastName || ''} ${e.employeeCode || ''} ${e.email || ''}`.toLowerCase().includes(q)
    );
  }, [viewableMembers, memberSearch]);

  const viewTargetEmployee = useMemo(() => {
    if (viewMode === "self") return currentEmployee;
    if (viewMode === "specific" && selectedMemberId) {
      return employees?.find(e => e.id === selectedMemberId) || null;
    }
    return null;
  }, [viewMode, selectedMemberId, currentEmployee, employees]);

    const { data: viewTargetBalances } = useQuery<LeaveBalance[]>({
    queryKey: [`/api/leave-balances?employeeId=${viewTargetEmployee?.id}`],
    enabled: !!viewTargetEmployee?.id && viewMode !== "self",
  });

  const { data: specificMemberLeaves } = useQuery<LeaveRequest[]>({
    queryKey: ["/api/leaves", "employee", selectedMemberId],
    queryFn: async () => {
      const res = await fetch(`/api/leaves?employeeId=${selectedMemberId}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch leaves");
      return res.json();
    },
    enabled: viewMode === "specific" && !!selectedMemberId,
  });

  const activeBalances = viewMode === "self" ? leaveBalances : viewTargetBalances;

  const leaveTypeCodeMap: Record<string, string> = {
    earned: "EL", casual: "CL", general: "GL", sick: "SL",
    bereavement: "BL", paternity: "PL", maternity: "ML", comp_off: "CO", lop: "LOP"
  };

  const buildBalanceMap = (balances: LeaveBalance[] | undefined, empLeaves: LeaveRequest[]) => {
    const map: Record<string, { used: number; balance: number; total: number }> = {};
    if (balances && balances.length > 0 && leaveTypesDb) {
      const currentYear = new Date().getFullYear();
      const latestByType: Record<number, LeaveBalance> = {};
      for (const bal of balances) {
        const existing = latestByType[bal.leaveTypeId];
        const balYear = (bal as any).year ?? 0;
        const existingYear = existing ? ((existing as any).year ?? 0) : -1;
        if (balYear === currentYear) {
          latestByType[bal.leaveTypeId] = bal;
        } else if (!existing || balYear > existingYear) {
          if (existingYear !== currentYear) latestByType[bal.leaveTypeId] = bal;
        }
      }
            // Compute used days live from approved leave records for the current year
      const approvedThisYear = empLeaves.filter(l =>
        l.status === 'approved' && new Date(l.startDate + 'T00:00:00').getFullYear() === currentYear
      );
      for (const bal of Object.values(latestByType)) {
        const lt = leaveTypesDb.find(t => t.id === bal.leaveTypeId);
        if (lt) {
          const accrued = parseFloat((bal as any).accrued || "0");
          const opening = parseFloat((bal as any).opening || "0");
          const arrears = parseFloat((bal as any).arrears || "0");
          // A balance row is authoritative: total = opening + accrued + arrears.
          // Only fall back to the annual allowance for legacy rows with no data at all (no opening/accrued/arrears).
          const hasData = (opening + accrued) > 0 || arrears !== 0;
          const total = hasData ? (opening + accrued + arrears) : (lt.annualAllowance || 0);
          // Count used days from actual approved leave requests (always accurate)
          const used = approvedThisYear
            .filter(l => l.leaveTypeId === lt.id || l.leaveType === lt.code || leaveTypeCodeMap[l.leaveType] === lt.code)
            .reduce((sum, l) => sum + parseFloat(l.days || "1"), 0);
          const remaining = Math.max(total - used, 0);
          map[lt.code] = {
            used,
            balance: remaining,
            total,
          };
        }
      }
      // If the employee has balance rows, accrual-tracked types (EL/CL/SL/GL) without a row
      // have no earned balance yet — show 0, not the full annual allowance.
      for (const code of ["EL", "CL", "SL", "GL"]) {
        if (!map[code]) {
          const usedDays = approvedThisYear
            .filter(l => l.leaveType === code || leaveTypeCodeMap[l.leaveType] === code)
            .reduce((sum, l) => sum + parseFloat(l.days || "1"), 0);
          map[code] = { used: usedDays, balance: 0, total: usedDays };
        }
      }
    } else if (leaveTypesDb && empLeaves.length > 0) {
      const approvedLeaves = empLeaves.filter(l => l.status === 'approved');
      for (const lt of leaveTypesDb) {
        const usedDays = approvedLeaves
          .filter(l => l.leaveTypeId === lt.id || leaveTypeCodeMap[l.leaveType] === lt.code)
          .reduce((sum, l) => sum + parseFloat(l.days || "1"), 0);
        if (usedDays > 0 || lt.annualAllowance) {
          map[lt.code] = {
            used: usedDays,
            balance: Math.max((lt.annualAllowance || 0) - usedDays, 0),
            total: lt.annualAllowance || 0,
          };
        }
      }
    }
    return map;
  };

   const getViewLeaves = () => {
    if (viewMode === "specific" && selectedMemberId) {
      return specificMemberLeaves || [];
    }
    if (!leaves) return [];
    if (viewMode === "self") return leaves.filter(l => l.employeeId === currentEmployee?.id);
    if (viewMode === "all") {
      if (isAdmin) return leaves;
      return leaves.filter(l => {
        const emp = employees?.find(e => e.id === l.employeeId);
        return emp?.reportingManagerId === currentEmployee?.employeeCode;
      });
    }
    return [];
  };

  const viewLeaves = getViewLeaves().slice().sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  const viewBalanceMap = buildBalanceMap(
    activeBalances,
    viewMode === "self" ? viewLeaves : viewLeaves
  );

  const myLeaves = leaves?.filter(l => l.employeeId === currentEmployee?.id) || [];
  const selfBalanceMap = buildBalanceMap(leaveBalances, myLeaves);

  const pendingCompOffs = (allCompOffRequests || []).filter((r: any) => {
    if (r.status !== 'pending') return false;
    if (r.employeeId === currentEmployee?.id) return false;
    if (isAdmin) return true;
    const reqEmp = employees?.find(e => e.id === r.employeeId);
    return reqEmp?.reportingManagerId === currentEmployee?.employeeCode;
  });

  const allPendingRequests = leaves?.filter(l => {
    if (l.status !== 'pending') return false;
    if (!currentEmployee) return false;
    if (l.employeeId === currentEmployee.id) return false;
    if (isAdmin) return true;
    const leaveEmp = employees?.find(e => e.id === l.employeeId);
    return leaveEmp?.reportingManagerId === currentEmployee?.employeeCode;
  }) || [];

  const pendingRequests = viewMode === "specific" && selectedMemberId
    ? allPendingRequests.filter(l => l.employeeId === selectedMemberId)
    : allPendingRequests;

  const teamLeaves = leaves?.filter(l => {
    if (!currentEmployee) return false;
    if (l.employeeId === currentEmployee.id) return false;
    if (isAdmin) return true;
    const leaveEmp = employees?.find(e => e.id === l.employeeId);
    return leaveEmp?.reportingManagerId === currentEmployee?.employeeCode;
  }) || [];

  const leaveTargetEmployee = viewTargetEmployee || currentEmployee;
  const rawGender = (leaveTargetEmployee?.gender || '').toString().trim().toLowerCase();
  const employeeGender =
    rawGender.startsWith('f') ? 'female' :
    rawGender.startsWith('m') ? 'male' :
    '';
  const joinDate = leaveTargetEmployee?.joinDate ? new Date(leaveTargetEmployee.joinDate) : null;
  const daysSinceJoining = joinDate ? Math.floor((new Date().getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24)) : 999;
  // EL/ML/PL eligibility is based on completing 180 days of service from join date,
  // NOT on probation status.
  const isBelow180Days = viewMode === "self" && daysSinceJoining < 180;

  const targetEntityText = ((leaveTargetEmployee as any)?.entity || '').toString().toLowerCase();
  const targetEntityLinked = (entities?.find(en => en.id === (leaveTargetEmployee as any)?.entityId)?.name || '').toLowerCase();
  const isConsultantEntityEmp = targetEntityText.includes('consult') || targetEntityLinked.includes('consult');

  const activeBalanceMap = viewMode === "self" ? selfBalanceMap : viewBalanceMap;
  const leaveTypeOptions = BASE_LEAVE_TYPE_OPTIONS.filter(opt => {
    if ((opt as any).consultantOnly && !isConsultantEntityEmp) return false;
    if (!opt.gender) {
      if (opt.value === 'casual' && viewMode === "self" && isOnNoticePeriod) return false;
      if (opt.value === 'general' && viewMode === "self" && isOnNoticePeriod) return false;
      if (opt.value === 'comp_off' && viewMode === "self" && isOnNoticePeriod) return false;
      return true;
    }
    if (isAdmin) return true;
    if (employeeGender === 'female') {
      return opt.gender === 'female';
    }
    return opt.gender === 'male';
  });

  const filteredLeavePolicy = LEAVE_POLICY.filter((p: any) => {
    if (p.consultantOnly && !isConsultantEntityEmp && !isAdmin) return false;
    if (!p.gender) return true;
    if (isAdmin) return true;
    if (employeeGender === 'female') return p.gender === 'female';
    return p.gender === 'male';
  });

  const LEAVE_TYPE_TO_CODE: Record<string, string> = {
    earned: "EL", casual: "CL", general: "GL", sick: "SL",
    bereavement: "BL", paternity: "PL", maternity: "ML",
    comp_off: "CO", lop: "LOP",
  };

  const computeRequestedDays = (): number => {
    if (!startDate || !endDate) return 0;
    if (isHalfDay) return 0.5;
    const s = new Date(startDate);
    const e = new Date(endDate);
    const holidayDates = new Set((holidays || []).map((h: any) => h.date));
    let count = 0;
    const cursor = new Date(s);
    while (cursor <= e) {
      const dow = cursor.getDay();
      const ds = cursor.toISOString().split('T')[0];
      // Weekly off = Sundays + 2nd/4th Saturdays (1st/3rd/5th Saturdays are working days)
      const satOrdinal = Math.ceil(cursor.getDate() / 7);
      const isWeeklyOff = dow === 0 || (dow === 6 && (satOrdinal === 2 || satOrdinal === 4));
      if (!isWeeklyOff && !holidayDates.has(ds)) count++;
      cursor.setDate(cursor.getDate() + 1);
    }
    return count > 0 ? count : 1;
  };

  const selectedLeaveBalance = (() => {
    const code = LEAVE_TYPE_TO_CODE[leaveType];
    if (!code) return null;
    return selfBalanceMap[code] || null;
  })();

  const requestedDays = computeRequestedDays();
  const insufficientBalance = !!(
    selectedLeaveBalance &&
    leaveType && !['lop', 'comp_off'].includes(leaveType) &&
    requestedDays > 0 && requestedDays > selectedLeaveBalance.balance
  );

  const applyLeaveMutation = useMutation({
    mutationFn: async () => {
      if (!currentEmployee) throw new Error("Employee not found");
      if (!leaveType || !startDate || !endDate) throw new Error("Please fill all required fields");
      if (insufficientBalance) {
        throw new Error("Sufficient leave balance not available to submit the request");
      }
      if (leaveType === 'earned') {
        const elBalance = activeBalanceMap['EL']?.balance ?? 0;
        if (viewMode === "self" && isOnNoticePeriod) throw new Error("Earned Leave is not available during notice period.");
        // Eligibility is evaluated at the leave START date (matches server rule)
        const daysAtStart = joinDate && startDate ? Math.floor((new Date(startDate).getTime() - joinDate.getTime()) / (1000 * 60 * 60 * 24)) : 999;
        if (viewMode === "self" && daysAtStart < 180) throw new Error(`Earned Leave will be available after completing 180 days of service (${Math.max(0, 180 - daysAtStart)} more day(s) from the selected start date).`);
      }

      if (leaveType === "sick" && !isHalfDay && startDate && endDate) {
        const s = new Date(startDate);
        const e = new Date(endDate);
        const d = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        if (d > 1 && !medicalCertificateFile) {
          throw new Error("Medical certificate is required for sick leave of more than 1 day");
        }
      }

      const formData = new FormData();
      formData.append("employeeId", String(currentEmployee.id));
      formData.append("leaveType", leaveType);
      formData.append("startDate", startDate);
      formData.append("endDate", endDate);
      formData.append("reason", reason || "");
      if (isHalfDay) formData.append("days", "0.5");
      if (isHalfDay) formData.append("halfDayPeriod", halfDayPeriod);
      if (leaveType === "sick" && medicalCertificateFile) formData.append("medicalCertificateFile", medicalCertificateFile);

      const res = await fetch("/api/leaves", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      if (!res.ok) {
        const fallback = res.status === 413
          ? "The attached file is too large for the server. Please compress it (under 5 MB) and try again."
          : `Failed to submit leave (server error ${res.status})`;
        const err = await res.json().catch(() => ({ message: fallback }));
        throw new Error(err.message || fallback);
      }
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leaves"] });
      queryClient.invalidateQueries({ queryKey: [`/api/leave-balances?employeeId=${currentEmployee?.id}`] });
      setDialogOpen(false);
      setLeaveType("");
      setStartDate("");
      setEndDate("");
      setReason("");
      setMedicalCertificateUrl("");
      setMedicalCertificateFile(null);
      setIsHalfDay(false);
      toast({ title: "Leave request submitted successfully" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to submit leave", description: err.message, variant: "destructive" });
    }
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status, remarks }: { id: number; status: string; remarks?: string }) => {
      return apiRequest("PATCH", `/api/leaves/${id}/status`, { status, remarks });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leaves"] });
      queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.startsWith('/api/leave-balances') });
      toast({ title: "Leave status updated" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to update status", description: err.message, variant: "destructive" });
    }
  });

  const cancelLeaveMutation = useMutation({
    mutationFn: async (leaveId: number) => {
      return apiRequest("PATCH", `/api/leaves/${leaveId}/cancel`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leaves"] });
      queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.startsWith('/api/leave-balances') });
      toast({ title: "Leave request cancelled successfully" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to cancel leave", description: err.message, variant: "destructive" });
    }
  });

  const uploadCertMutation = useMutation({
    mutationFn: async ({ leaveId, file }: { leaveId: number; file: File }) => {
      const formData = new FormData();
      formData.append("medicalCertificateFile", file);
      const res = await fetch(`/api/leaves/${leaveId}/medical-certificate`, {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Upload failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leaves"] });
      toast({ title: "Medical certificate attached", description: "Your approver can now view it." });
    },
    onError: (err: any) => {
      toast({ title: "Failed to attach certificate", description: err.message, variant: "destructive" });
    }
  });

  const applyCompOffMutation = useMutation({
    mutationFn: async () => {
      if (!compOffWorkDate) throw new Error("Work date is required");
      return apiRequest("POST", "/api/comp-off-requests", {
        workDate: compOffWorkDate,
        hours: compOffHours,
        reason: compOffReason || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-balance"] });
      queryClient.invalidateQueries({ queryKey: ["/api/comp-off-requests"] });
      setCompOffDialogOpen(false);
      setCompOffWorkDate("");
      setCompOffHours("8");
      setCompOffReason("");
      setViewMode("self");
      toast({ title: "Comp-Off request submitted. Pending approval from your reporting manager." });
    },
    onError: (err: any) => {
      toast({ title: "Failed to submit comp-off request", description: err.message, variant: "destructive" });
    }
  });

  const approveCompOffMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("POST", `/api/comp-off-requests/${id}/approve`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-balance"] });
      queryClient.invalidateQueries({ queryKey: [`/api/leave-balances?employeeId=${currentEmployee?.id}`] });
      toast({ title: "Comp-Off request approved" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to approve", description: err.message, variant: "destructive" });
    }
  });

  const rejectCompOffMutation = useMutation({
    mutationFn: async ({ id, remarks }: { id: number; remarks?: string }) => {
      return apiRequest("POST", `/api/comp-off-requests/${id}/reject`, { remarks });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-balance"] });
      toast({ title: "Comp-Off request rejected" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to reject", description: err.message, variant: "destructive" });
    }
  });

  const cancelCompOffMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("POST", `/api/comp-off-requests/${id}/cancel`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/my-comp-off-balance"] });
      toast({ title: "Comp-Off request cancelled" });
    },
    onError: (err: any) => {
      toast({ title: "Failed to cancel", description: err.message, variant: "destructive" });
    }
  });

  const getViewCompOffs = () => {
    if (viewMode === "self") {
      // Admins have no personal comp-off requests — show all by default
      if (isAdmin) return allCompOffRequests || [];
      return myCompOffRequests || [];
    }
    if (viewMode === "specific" && selectedMemberId) {
      return (allCompOffRequests || []).filter((r: any) => r.employeeId === selectedMemberId);
    }
    if (viewMode === "all") return allCompOffRequests || [];
    return [];
  };

  const viewCompOffs = getViewCompOffs();

  const renderMemberFilter = () => {
    if (!hasReportees) return null;
    return (
      <Card className="mb-4" data-testid="card-member-filter">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-600">View:</span>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant={viewMode === "self" ? "default" : "outline"}
                onClick={() => { setViewMode("self"); setSelectedMemberId(null); setMemberSearch(""); }}
                data-testid="button-view-self"
              >
                <User className="w-3.5 h-3.5 mr-1" /> Self
              </Button>
              <Button
                size="sm"
                variant={viewMode === "all" ? "default" : "outline"}
                onClick={() => { setViewMode("all"); setSelectedMemberId(null); setMemberSearch(""); }}
                data-testid="button-view-all"
              >
                <Users className="w-3.5 h-3.5 mr-1" /> All Members
              </Button>
              <Button
                size="sm"
                variant={viewMode === "specific" ? "default" : "outline"}
                onClick={() => { setViewMode("specific"); setMemberSearch(""); }}
                data-testid="button-view-specific"
              >
                <Search className="w-3.5 h-3.5 mr-1" /> Specific Member
              </Button>
            </div>
            {viewMode === "specific" && (
              <div className="flex-1 min-w-[250px] relative">
                <Input
                  placeholder="Search by name, email or employee code..."
                  value={memberSearch}
                  onChange={(e) => { setMemberSearch(e.target.value); setSelectedMemberId(null); }}
                  className="h-9"
                  data-testid="input-member-search"
                />
                {memberSearch && !selectedMemberId && filteredSearchMembers.length > 0 && (
                  <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border rounded-lg shadow-lg max-h-60 overflow-y-auto">
                    {filteredSearchMembers.map(emp => (
                      <button
                        key={emp.id}
                        className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm flex items-center gap-2"
                        onClick={() => {
                          setSelectedMemberId(emp.id);
                          setMemberSearch(`${emp.firstName} ${emp.lastName || ''} (${emp.employeeCode})`);
                        }}
                        data-testid={`option-member-${emp.id}`}
                      >
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                          {emp.firstName?.[0]}{emp.lastName?.[0]}
                        </div>
                        <span>{emp.firstName} {emp.lastName || ''}</span>
                        <Badge variant="outline" className="text-xs ml-auto">{emp.employeeCode}</Badge>
                      </button>
                    ))}
                  </div>
                )}
                {memberSearch && !selectedMemberId && filteredSearchMembers.length === 0 && (
                  <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border rounded-lg shadow-lg p-3 text-sm text-muted-foreground">
                    No members found
                  </div>
                )}
              </div>
            )}
            {viewMode !== "self" && viewTargetEmployee && (
              <Badge variant="secondary" className="text-xs">
                Viewing: {viewTargetEmployee.firstName} {viewTargetEmployee.lastName || ''} ({viewTargetEmployee.employeeCode})
              </Badge>
            )}
            {viewMode === "all" && (
              <Badge variant="secondary" className="text-xs">
                Showing all {isAdmin ? "employees" : "reportees"} ({viewLeaves.length} records)
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderBalanceCards = () => {
    if (viewMode === "all") {
      return (
        <div className="p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800 text-sm text-blue-800 dark:text-blue-300 flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>Leave balances are shown per employee. Select <strong>Self</strong> or a <strong>Specific Member</strong> to view individual balances.</span>
        </div>
      );
    }
    /*if (viewMode === "specific" && !selectedMemberId) {
      return (
        <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg border text-sm text-slate-500 flex items-center gap-2">
          <Search className="w-4 h-4 shrink-0" />
          <span>Search and select a member above to view their leave balances.</span>
        </div>
      );
    }*/
    const bMap = viewMode === "self" ? selfBalanceMap : viewBalanceMap;
    const showProbationInfo = isBelow180Days;
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {filteredLeavePolicy.map(leave => {
          const bal = bMap[leave.code];
          const used = bal?.used || 0;
          const total = bal ? bal.total : (leave.entitlement || 0);
          const remaining = bal?.balance ?? (total - used);
          const showProbationLock = showProbationInfo && !leave.probation;
          return (
            <Card key={leave.code} data-testid={`card-balance-${leave.code}`} className={showProbationLock ? "opacity-60" : ""}>
              <CardContent className="pt-4 pb-3">
                <div className="flex items-center justify-between mb-2">
                  <Badge variant="secondary" className="text-xs">{leave.code}</Badge>
                  <span className="text-xs text-slate-500">{used}/{total || 0}</span>
                </div>
                <p className="text-xs font-medium text-slate-700 mb-2">{leave.name}</p>
                {total > 0 && (
                  <Progress value={total > 0 ? (used / total) * 100 : 0} className="h-1.5" />
                )}
                <p className="text-xs text-slate-400 mt-1">
                  {showProbationLock ? (
                    <span className="text-amber-600 flex items-center gap-1"><Shield className="w-3 h-3" /> After 180 days</span>
                  ) : (
                    leave.entitlement ? `${remaining} remaining` : 'As applicable'
                  )}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900" data-testid="text-page-title">Leave Management</h1>
          <p className="text-slate-500">FC TecNrgy Pvt. Ltd. - Leave Policy</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-apply-leave">
              <CalendarPlus className="w-4 h-4 mr-2" />
              Apply Leave
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Apply for Leave</DialogTitle>
            </DialogHeader>
            <form className="space-y-4 mt-4" onSubmit={(e) => { e.preventDefault(); applyLeaveMutation.mutate(); }}>
              <div className="space-y-2">
                <label className="text-sm font-medium">Leave Type</label>
                <Select value={leaveType} onValueChange={setLeaveType}>
                  <SelectTrigger data-testid="select-leave-type">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {leaveTypeOptions.map(type => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {leaveType === 'earned' && (() => {
                  const elBalance = activeBalanceMap['EL']?.balance ?? 0;
                  if (viewMode === "self" && isOnNoticePeriod)
                    return <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800"><Info className="w-3 h-3 inline mr-1" />Earned Leave is not available during notice period.</div>;
                  if (isBelow180Days)
                    return <div className="p-2 bg-blue-50 border border-blue-200 rounded text-xs text-blue-800"><Info className="w-3 h-3 inline mr-1" />Earned Leave will be available after completing 180 days of service ({Math.max(0, 180 - daysSinceJoining)} days remaining).</div>;
                  if (elBalance <= 0)
                    return <div className="p-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800"><Info className="w-3 h-3 inline mr-1" />No Earned Leave balance available. You may apply as Loss of Pay.</div>;
                  return null;
                })()}
                {selectedLeaveBalance && !['lop', 'comp_off'].includes(leaveType) && (
                  <div
                    className="text-xs text-muted-foreground"
                    data-testid="text-selected-leave-balance"
                  >
                    Available balance: <span className="font-medium text-foreground">{selectedLeaveBalance.balance}</span> day(s)
                    {requestedDays > 0 && (
                      <> · Requested: <span className="font-medium text-foreground">{requestedDays}</span> day(s)</>
                    )}
                  </div>
                )}
                {insufficientBalance && (
                  <div
                    className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700"
                    data-testid="text-insufficient-balance"
                  >
                    Sufficient leave balance not available to submit the request.
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="halfDay"
                  checked={isHalfDay}
                  onChange={(e) => setIsHalfDay(e.target.checked)}
                  className="rounded"
                  data-testid="checkbox-half-day"
                />
                <label htmlFor="halfDay" className="text-sm font-medium">Half Day</label>
                {isHalfDay && (
                  <Select value={halfDayPeriod} onValueChange={setHalfDayPeriod}>
                    <SelectTrigger className="w-64" data-testid="select-half-day-period">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="first_half">First Half (09:30 AM – 02:00 PM)</SelectItem>
                      <SelectItem value="second_half">Second Half (02:00 PM – 06:30 PM)</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Start Date</label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} data-testid="input-start-date" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">End Date</label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} data-testid="input-end-date" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Reason</label>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Enter reason..." data-testid="input-reason" />
              </div>
              {leaveType === "sick" && (
                <div className="space-y-3">
                  <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-sm text-amber-800">
                    <AlertTriangle className="w-4 h-4 inline mr-1" />
                    Medical certificate required for SL of more than 1 day (MBBS/MD from registered hospital/clinic with proper sign and seal)
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Medical Certificate {!isHalfDay && startDate && endDate && (() => { const s = new Date(startDate); const e = new Date(endDate); const d = Math.ceil((e.getTime()-s.getTime())/(1000*60*60*24))+1; return d > 1 ? <span className="text-red-500">*</span> : null; })()}</label>
                    <div className="space-y-2">
                      {/* URL / reference-text option removed: certificates must be uploaded
                          as files so they are stored in the database and viewable by approvers. */}
                      <Input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => setMedicalCertificateFile(e.target.files?.[0] || null)}
                        data-testid="input-medical-certificate-file"
                      />
                    </div>
                        <p className="text-xs text-muted-foreground">Required for sick leave of more than 1 day</p>
                  </div>
                </div>
              )}
              {leaveType === "bereavement" && (
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 text-sm text-blue-800">
                  <Info className="w-4 h-4 inline mr-1" />
                  Applicable to spouse, children, parents and blood relations (siblings)
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={applyLeaveMutation.isPending} data-testid="button-submit-leave">
                  {applyLeaveMutation.isPending ? "Submitting..." : "Submit Request"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {renderMemberFilter()}
      {renderBalanceCards()}

      <Tabs defaultValue="leaves" className="space-y-4">
        <TabsList>
          <TabsTrigger value="leaves" data-testid="tab-leaves">
            {viewMode === "self" ? "My Leaves" : "Leave History"}
          </TabsTrigger>
          {hasReportees && (
            <TabsTrigger value="approvals" data-testid="tab-approvals">
              Approvals{allPendingRequests.length > 0 ? ` (${allPendingRequests.length})` : ''}
            </TabsTrigger>
          )}
          <TabsTrigger value="compoff" data-testid="tab-compoff">
            Comp-Off{pendingCompOffs.length > 0 ? ` (${pendingCompOffs.length})` : ''}
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="automation" data-testid="tab-automation">
              Leave Automation
            </TabsTrigger>
          )}
          {isAdmin && (
            <TabsTrigger value="leavebulkupload" data-testid="tab-leavebulkupload">
              Bulk Upload
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="leaves">
          <div className="space-y-4">
            <Card data-testid="card-leave-history">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary" />
                    {viewMode === "self" ? "My Leave History" : viewMode === "all" ? `All ${isAdmin ? "Employee" : "Reportee"} Leave History` : viewTargetEmployee ? `${viewTargetEmployee.firstName} ${viewTargetEmployee.lastName || ''}'s Leave History` : "Select a member"}
                  </CardTitle>
                  {viewLeaves.length > 0 && (
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => {
                      const headers = viewMode !== "self" ? ['Employee', 'Code', 'Type', 'Start Date', 'End Date', 'Days', 'Reason', 'Status', 'Applied On'] : ['Type', 'Start Date', 'End Date', 'Days', 'Reason', 'Status', 'Applied On'];
                      const rows = viewLeaves.map(l => {
                        const emp = employees?.find(e => e.id === l.employeeId);
                        const base = [l.leaveType || '', l.startDate || '', l.endDate || '', String(l.days || '1'), l.reason || '', l.status || '', l.createdAt ? format(new Date(l.createdAt), 'dd MMM yyyy') : ''];
                        return viewMode !== "self" ? [`${emp?.firstName || ''} ${emp?.lastName || ''}`.trim(), emp?.employeeCode || '', ...base] : base;
                      });
                      const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
                      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'leave_history.csv'; a.click();
                    }}><Download className="w-3 h-3" /> Export CSV</Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {viewMode === "specific" && !selectedMemberId ? (
                  <div className="text-center py-12 text-slate-400">
                    <Search className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Search and select a member above to view their leave history</p>
                  </div>
                ) : viewLeaves.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No leave history found</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full" data-testid="table-leaves">
                      <thead>
                        <tr className="border-b text-left text-sm text-slate-500">
                          {viewMode !== "self" && <th className="pb-3 font-medium">Employee</th>}
                          <th className="pb-3 font-medium">Type</th>
                          <th className="pb-3 font-medium">Duration</th>
                          <th className="pb-3 font-medium">Days</th>
                          <th className="pb-3 font-medium">Reason</th>
                          <th className="pb-3 font-medium">Status</th>
                          <th className="pb-3 font-medium">Applied On</th>
                          {(viewMode === "self" || hasReportees) && <th className="pb-3 font-medium">Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {viewLeaves.map(leave => {
                          const emp = employees?.find(e => e.id === leave.employeeId);
                          const start = new Date(leave.startDate + 'T00:00:00');
                          const end = new Date(leave.endDate + 'T00:00:00');
                          return (
                            <tr key={leave.id} className="border-b last:border-0" data-testid={`row-leave-${leave.id}`}>
                              {viewMode !== "self" && (
                                <td className="py-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                                      {emp?.firstName?.[0]}{emp?.lastName?.[0]}
                                    </div>
                                    <div>
                                      <span className="text-sm font-medium">{emp?.firstName} {emp?.lastName}</span>
                                      <p className="text-xs text-slate-400">{emp?.employeeCode}</p>
                                    </div>
                                  </div>
                                </td>
                              )}
                              <td className="py-3">
                                <Badge variant="secondary" className="capitalize">{leave.leaveType}</Badge>
                              </td>
                              <td className="py-3 text-sm text-slate-600">
                                {format(start, 'dd MMM')} - {format(end, 'dd MMM yyyy')}
                              </td>
                              <td className="py-3 font-medium">{leave.days || '1'}</td>
                              <td className="py-3 text-sm text-slate-600 max-w-[200px]">
                                <span className="block whitespace-normal break-words line-clamp-4">{leave.reason || '-'}</span>
                                {((leave as any).hasMedicalCertificateFile || leave.medicalCertificateUrl) && (
                                  <a
                                    href={(leave as any).hasMedicalCertificateFile ? `/api/leaves/${leave.id}/medical-certificate` : (leave.medicalCertificateUrl || '#')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1"
                                    data-testid={`link-certificate-history-${leave.id}`}
                                  >
                                    <FileText className="w-3 h-3" />
                                    View certificate
                                  </a>
                                )}
                                {leave.leaveType === 'sick' &&
                                  !(leave as any).hasMedicalCertificateFile &&
                                  (leave.employeeId === currentEmployee?.id || isAdmin) &&
                                  leave.status !== 'rejected' && leave.status !== 'cancelled' && (
                                  <label
                                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1 cursor-pointer"
                                    data-testid={`label-upload-certificate-${leave.id}`}
                                  >
                                    <Plus className="w-3 h-3" />
                                    {uploadCertMutation.isPending ? 'Uploading...' : 'Attach certificate'}
                                    <input
                                      type="file"
                                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                                      className="hidden"
                                      disabled={uploadCertMutation.isPending}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) uploadCertMutation.mutate({ leaveId: leave.id, file });
                                        e.target.value = '';
                                      }}
                                      data-testid={`input-upload-certificate-${leave.id}`}
                                    />
                                  </label>
                                )}
                              </td>
                              <td className="py-3">{getLeaveStatusBadge(leave.status)}</td>
                              <td className="py-3 text-xs text-slate-500">
                                {leave.createdAt ? format(new Date(leave.createdAt), 'dd MMM yyyy') : '-'}
                              </td>
                              {(viewMode === "self" || hasReportees) && (
                                <td className="py-3">
                                  {leave.status === 'pending' && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-red-600 border-red-200 hover:bg-red-50"
                                      onClick={() => {
                                        if (confirm(`Are you sure you want to cancel this ${leave.leaveType} leave request from ${leave.startDate} to ${leave.endDate}?`)) {
                                          cancelLeaveMutation.mutate(leave.id);
                                        }
                                      }}
                                      disabled={cancelLeaveMutation.isPending}
                                      data-testid={`button-cancel-leave-${leave.id}`}
                                    >
                                      <XCircle className="w-3 h-3 mr-1" />
                                      Cancel
                                    </Button>
                                  )}
                                  {leave.status === 'approved' && hasReportees && leave.employeeId !== currentEmployee?.id && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-red-600 border-red-200 hover:bg-red-50"
                                      onClick={() => {
                                        if (confirm(`Cancel this approved ${leave.leaveType} leave from ${leave.startDate} to ${leave.endDate}? This will restore the leave balance.`)) {
                                          cancelLeaveMutation.mutate(leave.id);
                                        }
                                      }}
                                      disabled={cancelLeaveMutation.isPending}
                                      data-testid={`button-cancel-approved-leave-${leave.id}`}
                                    >
                                      <XCircle className="w-3 h-3 mr-1" />
                                      Cancel
                                    </Button>
                                  )}
                                  {leave.status === 'approved' && leave.employeeId === currentEmployee?.id && (
                                    <span className="text-xs text-muted-foreground italic">Contact HR/Manager to withdraw</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {hasReportees && (
        <TabsContent value="approvals">
          <div className="space-y-4">
            <Card data-testid="card-pending-approvals">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-yellow-500" />
                  Pending Approvals ({allPendingRequests.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {allPendingRequests.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <CheckCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No pending requests</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full" data-testid="table-pending-leaves">
                      <thead>
                        <tr className="border-b text-left text-sm text-slate-500">
                          <th className="pb-3 font-medium">Employee</th>
                          <th className="pb-3 font-medium">Type</th>
                          <th className="pb-3 font-medium">Duration</th>
                          <th className="pb-3 font-medium">Days</th>
                          <th className="pb-3 font-medium">Reason</th>
                          <th className="pb-3 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {allPendingRequests.map(leave => {
                          const emp = employees?.find(e => e.id === leave.employeeId);
                          const start = new Date(leave.startDate + 'T00:00:00');
                          const end = new Date(leave.endDate + 'T00:00:00');
                          return (
                            <tr key={leave.id} className="border-b last:border-0" data-testid={`row-pending-${leave.id}`}>
                              <td className="py-3">
                                <div className="flex items-center gap-2">
                                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                                    {emp?.firstName?.[0]}{emp?.lastName?.[0]}
                                  </div>
                                  <div>
                                    <p className="text-sm font-medium">{emp?.firstName} {emp?.lastName}</p>
                                    <p className="text-xs text-slate-500">{emp?.designation}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3">
                                <Badge variant="secondary" className="capitalize">{leave.leaveType}</Badge>
                              </td>
                              <td className="py-3 text-sm text-slate-600">
                                {format(start, 'dd MMM')} - {format(end, 'dd MMM yyyy')}
                              </td>
                              <td className="py-3 font-medium">{leave.days || '1'}</td>
                              <td className="py-3 text-sm text-slate-600 max-w-[200px]">
                                <span className="block whitespace-normal break-words italic line-clamp-4">{leave.reason || '-'}</span>
                                {((leave as any).hasMedicalCertificateFile || leave.medicalCertificateUrl) && (
                                  <a
                                    href={(leave as any).hasMedicalCertificateFile ? `/api/leaves/${leave.id}/medical-certificate` : (leave.medicalCertificateUrl || '#')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1"
                                    data-testid={`link-certificate-${leave.id}`}
                                  >
                                    <FileText className="w-3 h-3" />
                                    View certificate
                                  </a>
                                )}
                              </td>
                              <td className="py-3">
                                {rejectingId === leave.id ? (
                                  <div className="flex flex-col gap-2">
                                    <Input
                                      placeholder="Reason for rejection..."
                                      value={rejectRemarks}
                                      onChange={(e) => setRejectRemarks(e.target.value)}
                                      className="text-sm h-8"
                                      data-testid={`input-reject-remarks-${leave.id}`}
                                    />
                                    <div className="flex gap-1">
                                      <Button
                                        size="sm"
                                        variant="destructive"
                                        onClick={() => {
                                          updateStatusMutation.mutate({ id: leave.id, status: 'rejected', remarks: rejectRemarks });
                                          setRejectingId(null);
                                          setRejectRemarks("");
                                        }}
                                        disabled={updateStatusMutation.isPending}
                                        data-testid={`button-confirm-reject-${leave.id}`}
                                      >
                                        Confirm
                                      </Button>
                                      <Button size="sm" variant="ghost" onClick={() => { setRejectingId(null); setRejectRemarks(""); }}>
                                        Cancel
                                      </Button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex gap-2">
                                    <Button
                                      size="sm"
                                      className="bg-green-600 hover:bg-green-700"
                                      onClick={() => updateStatusMutation.mutate({ id: leave.id, status: 'approved' })}
                                      disabled={updateStatusMutation.isPending}
                                      data-testid={`button-approve-${leave.id}`}
                                    >
                                      <CheckCircle className="w-3 h-3 mr-1" />
                                      Approve
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-red-600 border-red-200"
                                      onClick={() => setRejectingId(leave.id)}
                                      disabled={updateStatusMutation.isPending}
                                      data-testid={`button-reject-${leave.id}`}
                                    >
                                      <XCircle className="w-3 h-3 mr-1" />
                                      Reject
                                    </Button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {pendingCompOffs.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-yellow-500" />
                    Pending Comp-Off Approvals ({pendingCompOffs.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left p-2">Employee</th>
                          <th className="text-left p-2">Work Date</th>
                          <th className="text-left p-2">Type</th>
                          <th className="text-left p-2">Hours</th>
                          <th className="text-left p-2">Days</th>
                          <th className="text-left p-2">Reason</th>
                          <th className="text-left p-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingCompOffs.map((r: any) => {
                          const emp = employees?.find(e => e.id === r.employeeId);
                          return (
                            <tr key={r.id} className="border-b hover:bg-muted/50">
                              <td className="p-2 font-medium">{emp ? `${emp.firstName} ${emp.lastName || ''}` : `Emp #${r.employeeId}`}</td>
                              <td className="p-2">{r.workDate}</td>
                              <td className="p-2 capitalize">{r.workType}</td>
                              <td className="p-2">{r.hours}h</td>
                              <td className="p-2">{r.daysEarned}</td>
                              <td className="p-2 text-muted-foreground max-w-[200px] whitespace-normal break-words">{r.reason || '-'}</td>
                              <td className="p-2">
                                <div className="flex gap-1">
                                  <Button size="sm" variant="outline" className="text-green-600 border-green-300 hover:bg-green-50 h-7 px-2"
                                    onClick={() => approveCompOffMutation.mutate(r.id)}
                                    disabled={approveCompOffMutation.isPending}
                                    data-testid={`button-approve-compoff-${r.id}`}>
                                    <CheckCircle className="w-3 h-3 mr-1" /> Approve
                                  </Button>
                                  <Button size="sm" variant="outline" className="text-red-600 border-red-300 hover:bg-red-50 h-7 px-2"
                                    onClick={() => rejectCompOffMutation.mutate({ id: r.id })}
                                    disabled={rejectCompOffMutation.isPending}
                                    data-testid={`button-reject-compoff-${r.id}`}>
                                    <XCircle className="w-3 h-3 mr-1" /> Reject
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card data-testid="card-team-leave-history">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Team Leave History
                </CardTitle>
              </CardHeader>
              <CardContent>
                {teamLeaves.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>No team leave records found</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full" data-testid="table-team-leaves">
                      <thead>
                        <tr className="border-b text-left text-sm text-slate-500">
                          <th className="pb-3 font-medium">Employee</th>
                          <th className="pb-3 font-medium">Type</th>
                          <th className="pb-3 font-medium">Duration</th>
                          <th className="pb-3 font-medium">Days</th>
                          <th className="pb-3 font-medium">Reason</th>
                          <th className="pb-3 font-medium">Status</th>
                          <th className="pb-3 font-medium">Applied On</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teamLeaves.map(leave => {
                          const emp = employees?.find(e => e.id === leave.employeeId);
                          const start = new Date(leave.startDate + 'T00:00:00');
                          const end = new Date(leave.endDate + 'T00:00:00');
                          return (
                            <tr key={leave.id} className="border-b last:border-0" data-testid={`row-team-leave-${leave.id}`}>
                              <td className="py-3">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                                    {emp?.firstName?.[0]}{emp?.lastName?.[0]}
                                  </div>
                                  <span className="text-sm font-medium">{emp?.firstName} {emp?.lastName}</span>
                                </div>
                              </td>
                              <td className="py-3">
                                <Badge variant="secondary" className="capitalize">{leave.leaveType}</Badge>
                              </td>
                              <td className="py-3 text-sm text-slate-600">
                                {format(start, 'dd MMM')} - {format(end, 'dd MMM yyyy')}
                              </td>
                              <td className="py-3 font-medium">{leave.days || '1'}</td>
                              <td className="py-3 text-sm text-slate-600 max-w-[200px]">
                                <span className="block whitespace-normal break-words line-clamp-4">{leave.reason || '-'}</span>
                                {((leave as any).hasMedicalCertificateFile || leave.medicalCertificateUrl) && (
                                  <a
                                    href={(leave as any).hasMedicalCertificateFile ? `/api/leaves/${leave.id}/medical-certificate` : (leave.medicalCertificateUrl || '#')}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1"
                                    data-testid={`link-certificate-team-${leave.id}`}
                                  >
                                    <FileText className="w-3 h-3" />
                                    View certificate
                                  </a>
                                )}
                              </td>
                              <td className="py-3">{getLeaveStatusBadge(leave.status)}</td>
                              <td className="py-3 text-xs text-slate-500">
                                {leave.createdAt ? format(new Date(leave.createdAt), 'dd MMM yyyy') : '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        )}

        <TabsContent value="compoff">
          <div className="space-y-4">
            {viewMode === "self" && !isAdmin && (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <Card data-testid="card-compoff-pending">
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-yellow-600">
                      {(myCompOffRequests || []).filter((r: any) => r.status === 'pending').length}
                    </p>
                    <p className="text-xs text-muted-foreground">Pending Approval</p>
                  </CardContent>
                </Card>
                <Card data-testid="card-compoff-available">
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-green-600">{compOffBalance?.available || 0}</p>
                    <p className="text-xs text-muted-foreground">Available</p>
                  </CardContent>
                </Card>
                <Card data-testid="card-compoff-availed">
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-blue-600">{compOffBalance?.availed || 0}</p>
                    <p className="text-xs text-muted-foreground">Availed</p>
                  </CardContent>
                </Card>
                <Card data-testid="card-compoff-expired">
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-red-600">{compOffBalance?.expired || 0}</p>
                    <p className="text-xs text-muted-foreground">Expired (60 days)</p>
                  </CardContent>
                </Card>
                <Card data-testid="card-compoff-total">
                  <CardContent className="p-4 text-center">
                    <p className="text-2xl font-bold text-slate-700">{compOffBalance?.total || 0}</p>
                    <p className="text-xs text-muted-foreground">Total Earned</p>
                  </CardContent>
                </Card>
              </div>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-yellow-500" />
                  {viewMode === "self" ? (isAdmin ? "All Comp-Off Requests" : "My Comp-Off Requests") : viewMode === "all" ? "All Comp-Off Requests" : viewTargetEmployee ? `${viewTargetEmployee.firstName}'s Comp-Off Requests` : "Comp-Off Requests"}
                </CardTitle>
                {viewMode === "self" && !!(currentEmployee as any)?.compOffEligible && (
                  <Dialog open={compOffDialogOpen} onOpenChange={setCompOffDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" data-testid="button-request-compoff">
                        <Plus className="w-4 h-4 mr-1" /> Request Comp-Off
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Request Comp-Off</DialogTitle>
                      </DialogHeader>
                      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); applyCompOffMutation.mutate(); }}>
                        <div>
                          <label className="text-sm font-medium">Date Worked (Weekend/Holiday) *</label>
                          <Input type="date" value={compOffWorkDate} onChange={(e) => setCompOffWorkDate(e.target.value)} required data-testid="input-compoff-date" />
                          <p className="text-xs text-muted-foreground mt-1">Only weekends (Sat/Sun) or company holidays are eligible</p>
                        </div>
                        <div>
                          <label className="text-sm font-medium">Hours Worked</label>
                          <Select value={compOffHours} onValueChange={setCompOffHours}>
                            <SelectTrigger data-testid="select-compoff-hours">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="4.5">4.5 Hours (Half Day)</SelectItem>
                              <SelectItem value="5">5 Hours (Half Day)</SelectItem>
                              <SelectItem value="5.5">5.5 Hours (Half Day)</SelectItem>
                              <SelectItem value="6">6 Hours (Half Day)</SelectItem>
                              <SelectItem value="7">7 Hours (Half Day)</SelectItem>
                              <SelectItem value="8">8 Hours (Half Day)</SelectItem>
                              <SelectItem value="8.5">8.5 Hours (Full Day)</SelectItem>
                              <SelectItem value="9">9+ Hours (Full Day)</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground mt-1">4.5–8 hours = 0.5 day, 8.5+ hours = 1 full day</p>
                        </div>
                        <div>
                          <label className="text-sm font-medium">Reason</label>
                          <Textarea value={compOffReason} onChange={(e) => setCompOffReason(e.target.value)} placeholder="Briefly describe the work done" data-testid="input-compoff-reason" />
                        </div>
                        <Button type="submit" className="w-full" disabled={applyCompOffMutation.isPending} data-testid="button-submit-compoff">
                          {applyCompOffMutation.isPending ? "Submitting..." : "Submit Request"}
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </CardHeader>
              <CardContent>
                {viewMode === "specific" && !selectedMemberId ? (
                  <div className="text-center py-8 text-slate-400">
                    <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>Search and select a member above to view their comp-off requests</p>
                  </div>
                ) : viewCompOffs.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <Award className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>No comp-off requests found</p>
                    {viewMode === "self" && <p className="text-xs mt-1">Work on a weekend or holiday? Request a comp-off!</p>}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          {(viewMode !== "self" || isAdmin) && <th className="text-left p-2">Employee</th>}
                          <th className="text-left p-2">Work Date</th>
                          <th className="text-left p-2">Type</th>
                          <th className="text-left p-2">Hours</th>
                          <th className="text-left p-2">Days Earned</th>
                          <th className="text-left p-2">Expiry</th>
                          <th className="text-left p-2">Status</th>
                          <th className="text-left p-2">Reason</th>
                          <th className="text-left p-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewCompOffs.map((r: any) => {
                          const emp = employees?.find(e => e.id === r.employeeId);
                          const isExpired = r.status === 'approved' && !r.availedDate && r.expiryDate && r.expiryDate < format(new Date(), 'yyyy-MM-dd');
                          return (
                            <tr key={r.id} className="border-b hover:bg-muted/50">
                              {(viewMode !== "self" || isAdmin) && (
                                <td className="p-2 font-medium">{emp ? `${emp.firstName} ${emp.lastName || ''}` : `Emp #${r.employeeId}`}</td>
                              )}
                              <td className="p-2">{r.workDate}</td>
                              <td className="p-2 capitalize">{r.workType}</td>
                              <td className="p-2">{r.hours}h</td>
                              <td className="p-2">{r.daysEarned}</td>
                              <td className="p-2">
                                {r.expiryDate || '-'}
                                {isExpired && <Badge className="ml-1 bg-red-100 text-red-700 text-[10px]">Expired</Badge>}
                              </td>
                              <td className="p-2">{getLeaveStatusBadge(r.status)}</td>
                              <td className="p-2 text-muted-foreground max-w-[200px] whitespace-normal break-words">{r.reason || '-'}</td>
                              <td className="p-2">
                                <div className="flex gap-1 flex-wrap">
                                  {r.status === "pending" && r.employeeId !== currentEmployee?.id && (isAdmin || employees?.find(e => e.id === r.employeeId)?.reportingManagerId === currentEmployee?.employeeCode) && (
                                    <>
                                      <Button size="sm" variant="outline"
                                        className="text-green-600 border-green-300 hover:bg-green-50 h-7 px-2"
                                        onClick={() => approveCompOffMutation.mutate(r.id)}
                                        disabled={approveCompOffMutation.isPending}
                                        data-testid={`button-approve-compoff-${r.id}`}>
                                        <CheckCircle className="w-3 h-3 mr-1" /> Approve
                                      </Button>
                                      <Button size="sm" variant="outline"
                                        className="text-red-600 border-red-300 hover:bg-red-50 h-7 px-2"
                                        onClick={() => rejectCompOffMutation.mutate({ id: r.id })}
                                        disabled={rejectCompOffMutation.isPending}
                                        data-testid={`button-reject-compoff-${r.id}`}>
                                        <XCircle className="w-3 h-3 mr-1" /> Reject
                                      </Button>
                                    </>
                                  )}
                                  {r.status === "pending" && !isAdmin && r.employeeId === currentEmployee?.id && (
                                    <Button size="sm" variant="outline"
                                      className="text-red-600 border-red-300 hover:bg-red-50 h-7 px-2"
                                      onClick={() => { if (confirm("Cancel this comp-off request?")) cancelCompOffMutation.mutate(r.id); }}
                                      disabled={cancelCompOffMutation.isPending}
                                      data-testid={`button-cancel-compoff-${r.id}`}>
                                      <XCircle className="w-3 h-3 mr-1" /> Cancel
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {viewMode === "self" && (
              <Card>
                <CardContent className="p-4">
                  <div className="flex items-start gap-2">
                    <Info className="w-5 h-5 text-blue-500 mt-0.5 shrink-0" />
                    <div className="text-sm text-muted-foreground">
                      <p className="font-medium text-foreground mb-1">Comp-Off Policy</p>
                      <ul className="list-disc pl-4 space-y-1">
                        <li>Comp-Off is earned when you work on a weekend (Saturday/Sunday) or a company holiday.</li>
                        <li>4.5+ hours of work earns 0.5 day; 8.5+ hours earns 1 full day.</li>
                        <li>Request must be raised and approved by your reporting manager.</li>
                        <li>Approved comp-off must be availed within <strong>60 days</strong> from the work date, or it expires automatically.</li>
                        <li>Comp-Off balance is reflected in your leave balance under "CO" leave type.</li>
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {isAdmin && (
          <TabsContent value="automation">
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Leave Credit & Year-End Automation</CardTitle>
                  <p className="text-sm text-muted-foreground">Run leave credit cycles and year-end carry forward/lapse processing</p>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card className="border-2 border-green-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">EL Quarterly Credit</CardTitle>
                        <p className="text-xs text-muted-foreground">Credits 4.5 days per quarter (pro-rata for new joiners, 180-day eligibility check)</p>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Quarter:</span>
                          <select
                            data-testid="select-el-quarter"
                            className="border rounded px-2 py-1 text-sm"
                            id="el-quarter"
                            defaultValue={Math.ceil((new Date().getMonth() + 1) / 3)}
                          >
                            <option value={1}>Q1 (Jan-Mar)</option>
                            <option value={2}>Q2 (Apr-Jun)</option>
                            <option value={3}>Q3 (Jul-Sep)</option>
                            <option value={4}>Q4 (Oct-Dec)</option>
                          </select>
                        </div>
                        <Button
                          data-testid="btn-credit-el"
                          className="w-full"
                          onClick={async () => {
                            const q = (document.getElementById('el-quarter') as HTMLSelectElement)?.value;
                            if (!confirm(`Are you sure you want to credit EL for Q${q}? This will add 4.5 days (pro-rata) to all eligible employees.`)) return;
                            try {
                              const res = await apiRequest('POST', '/api/admin/leave-credit-el-quarterly', { quarter: parseInt(q) });
                              const data = await res.json();
                              alert(`${data.message}\n\nCredited: ${data.credited} employees`);
                              queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.includes('leave-balance') });
                            } catch (err: any) { alert('Error: ' + (err.message || err)); }
                          }}
                        >
                          Run EL Credit
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="border-2 border-blue-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">CL/SL Bi-Annual Credit</CardTitle>
                        <p className="text-xs text-muted-foreground">Credits 3.5 days CL + 3.5 days SL per half-year (pro-rata for new joiners)</p>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Half:</span>
                          <select
                            data-testid="select-cl-sl-half"
                            className="border rounded px-2 py-1 text-sm"
                            id="cl-sl-half"
                            defaultValue={new Date().getMonth() < 6 ? 1 : 2}
                          >
                            <option value={1}>H1 (Jan 1)</option>
                            <option value={2}>H2 (Jul 1)</option>
                          </select>
                        </div>
                        <Button
                          data-testid="btn-credit-cl-sl"
                          className="w-full"
                          variant="outline"
                          onClick={async () => {
                            const h = (document.getElementById('cl-sl-half') as HTMLSelectElement)?.value;
                            if (!confirm(`Are you sure you want to credit CL & SL for H${h}? This will add 3.5 days each (pro-rata) to all active employees.`)) return;
                            try {
                              const res = await apiRequest('POST', '/api/admin/leave-credit-cl-sl', { half: parseInt(h) });
                              const data = await res.json();
                              alert(`${data.message}\n\nCredited: ${data.credited} employees`);
                              queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.includes('leave-balance') });
                            } catch (err: any) { alert('Error: ' + (err.message || err)); }
                          }}
                        >
                          Run CL/SL Credit
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="border-2 border-amber-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">Year-End Process</CardTitle>
                        <p className="text-xs text-muted-foreground">EL: carry forward max 30 days (excess lapsed). CL, SL, BL, CO: reset to zero.</p>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Year:</span>
                          <select
                            data-testid="select-year-end"
                            className="border rounded px-2 py-1 text-sm"
                            id="year-end-year"
                            defaultValue={new Date().getFullYear()}
                          >
                            <option value={new Date().getFullYear() - 1}>{new Date().getFullYear() - 1}</option>
                            <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                          </select>
                        </div>
                        <Button
                          data-testid="btn-year-end"
                          className="w-full"
                          variant="destructive"
                          onClick={async () => {
                            const y = (document.getElementById('year-end-year') as HTMLSelectElement)?.value;
                            if (!confirm(`⚠️ Year-End Process for ${y}:\n\n• EL: Carry forward up to 30 days → ${parseInt(y)+1}\n• CL, SL, BL, CO: All balances LAPSE to zero\n\nThis action cannot be undone. Proceed?`)) return;
                            try {
                              const res = await apiRequest('POST', '/api/admin/leave-year-end-process', { year: parseInt(y) });
                              const data = await res.json();
                              alert(`${data.message}\n\nProcessed: ${data.processed} employees`);
                              queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.includes('leave-balance') });
                            } catch (err: any) { alert('Error: ' + (err.message || err)); }
                          }}
                        >
                          Run Year-End Process
                        </Button>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card className="border-2 border-purple-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">Recalculate Leave Balances</CardTitle>
                        <p className="text-xs text-muted-foreground">Repairs incorrect balances: caps Accrued at the policy entitlement for the year so far, rebuilds Used from approved leaves, and sets Balance = Opening + Accrued − Used.</p>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <Button
                          data-testid="btn-recalc-balances"
                          className="w-full"
                          onClick={async () => {
                            if (!confirm(`This will recalculate all leave balances for ${new Date().getFullYear()} from policy rules and approved leave records.\n\nProceed?`)) return;
                            try {
                              const res = await apiRequest('POST', '/api/admin/leave-balance-recalculate', {});
                              const data = await res.json();
                              alert(`${data.message}\n\nCorrected: ${data.fixed} balance rows`);
                              queryClient.invalidateQueries({ predicate: (query) => (query.queryKey[0] as string)?.includes('leave-balance') });
                            } catch (err: any) { alert('Error: ' + (err.message || err)); }
                          }}
                        >
                          Recalculate Balances
                        </Button>
                      </CardContent>
                    </Card>
                    <Card className="border-2 border-red-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">Auto-LWP Processing</CardTitle>
                        <p className="text-xs text-muted-foreground">Converts all unapproved absences (status &apos;Absent&apos;) to LWP for payroll deduction. Run after the 26th attendance lock.</p>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Month:</span>
                          <select data-testid="select-lwp-month" className="border rounded px-2 py-1 text-sm" id="lwp-month" defaultValue={new Date().getMonth() + 1}>
                            {[...Array(12)].map((_, i) => (
                              <option key={i+1} value={i+1}>{new Date(2026, i, 1).toLocaleString('default', { month: 'long' })}</option>
                            ))}
                          </select>
                          <select data-testid="select-lwp-year" className="border rounded px-2 py-1 text-sm" id="lwp-year" defaultValue={new Date().getFullYear()}>
                            <option value={new Date().getFullYear() - 1}>{new Date().getFullYear() - 1}</option>
                            <option value={new Date().getFullYear()}>{new Date().getFullYear()}</option>
                          </select>
                        </div>
                        <Button
                          data-testid="btn-auto-lwp"
                          className="w-full"
                          variant="destructive"
                          onClick={async () => {
                            const m = (document.getElementById('lwp-month') as HTMLSelectElement)?.value;
                            const y = (document.getElementById('lwp-year') as HTMLSelectElement)?.value;
                            if (!confirm(`This will convert ALL unapproved absences in ${new Date(2026, parseInt(m)-1, 1).toLocaleString('default', { month: 'long' })} ${y} to LWP for payroll deduction.\n\nProceed?`)) return;
                            try {
                              const res = await apiRequest('POST', '/api/admin/auto-lwp-process', { month: parseInt(m), year: parseInt(y) });
                              const data = await res.json();
                              alert(`${data.message}\n\nConverted: ${data.converted} records`);
                            } catch (err: any) { alert('Error: ' + (err.message || err)); }
                          }}
                        >
                          Process Auto-LWP
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="border-2 border-gray-200">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">Attendance Lock Status</CardTitle>
                        <p className="text-xs text-muted-foreground">Portal locks on the 26th of every month. Unmarked absences become LWP.</p>
                      </CardHeader>
                      <CardContent>
                        {new Date().getDate() >= 26 ? (
                          <div className="p-3 bg-red-50 border border-red-200 rounded text-sm">
                            <p className="font-semibold text-red-700">Portal is LOCKED</p>
                            <p className="text-red-600 mt-1">Attendance updates are locked for this cycle. Run Auto-LWP to convert remaining absences.</p>
                          </div>
                        ) : (
                          <div className="p-3 bg-green-50 border border-green-200 rounded text-sm">
                            <p className="font-semibold text-green-700">Portal is OPEN</p>
                            <p className="text-green-600 mt-1">Employees can update attendance until the 25th. Lock date: {new Date().getFullYear()}-{String(new Date().getMonth() + 1).padStart(2, '0')}-26</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <Card className="bg-muted/50">
                    <CardContent className="pt-4">
                      <h4 className="font-semibold mb-2">Leave Credit Schedule Reference</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="font-medium text-green-700">Earned Leave (EL) - 18 days/year</p>
                          <ul className="list-disc list-inside text-muted-foreground space-y-1">
                            <li>1 day per 20 days worked</li>
                            <li>4.5 days credited at end of each quarter</li>
                            <li>Eligible after 180 days of service</li>
                            <li>Max 30 days carry forward; excess lapsed Dec 31</li>
                            <li>Encashable only on separation</li>
                          </ul>
                        </div>
                        <div>
                          <p className="font-medium text-blue-700">CL & SL - 7 days each/year</p>
                          <ul className="list-disc list-inside text-muted-foreground space-y-1">
                            <li>3.5 days credited on Jan 1st</li>
                            <li>3.5 days credited on Jul 1st</li>
                            <li>Pro-rata for mid-year joiners</li>
                            <li>No carry forward — lapses Dec 31</li>
                            <li>No encashment</li>
                          </ul>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="leavebulkupload">
            <LeaveBulkUploadTab />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function LeaveBulkUploadTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState("");
  const [results, setResults] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);

  const { data: leaveTypes } = useQuery<any[]>({ queryKey: ["/api/leave-types"] });

  const TEMPLATE_HEADERS = "employee_code,leave_type_code,start_date,end_date,days,reason,status";
  const TEMPLATE_EXAMPLE = "EMP001,CL,2026-06-01,2026-06-01,1,Annual leave,approved\nEMP002,SL,2026-06-03,2026-06-04,2,Sick leave,approved";

  function downloadTemplate() {
    const csv = TEMPLATE_HEADERS + "\n" + TEMPLATE_EXAMPLE;
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "leaves_bulk_upload_template.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  function parseCSV(text: string) {
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
    return lines.slice(1).map(line => {
      const vals = line.split(",").map(v => v.trim());
      const obj: any = {};
      headers.forEach((h, i) => { obj[h] = vals[i] || ""; });
      return {
        employeeCode: obj.employee_code,
        leaveTypeCode: obj.leave_type_code,
        startDate: obj.start_date,
        endDate: obj.end_date || obj.start_date,
        days: obj.days || "1",
        reason: obj.reason || "",
        status: obj.status || "approved",
      };
    }).filter(r => r.employeeCode && r.startDate && r.leaveTypeCode);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResults(null);
    const reader = new FileReader();
    reader.onload = ev => { setRows(parseCSV(ev.target?.result as string)); };
    reader.readAsText(file);
  }

  async function handleSubmit() {
    if (!rows.length) return;
    setLoading(true);
    try {
      const res = await apiRequest("POST", "/api/leave-requests/bulk-upload", { rows });
      const data = await res.json();
      setResults(data.results);
      toast({ title: `Done: ${data.success} succeeded, ${data.errors} failed` });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Leave Bulk Upload</CardTitle>
          <p className="text-xs text-muted-foreground">Upload a CSV to create leave records for multiple employees at once. Status defaults to "approved" if not specified.</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={downloadTemplate}>Download CSV Template</Button>
            <span className="text-xs text-muted-foreground">Columns: employee_code, leave_type_code, start_date, end_date, days, reason, status</span>
          </div>
          {leaveTypes && leaveTypes.length > 0 && (
            <div className="text-xs text-muted-foreground">
              <strong>Available leave type codes:</strong> {leaveTypes.map((lt: any) => lt.code).join(" · ")}
            </div>
          )}
          <div className="text-xs text-muted-foreground">
            <strong>Status values:</strong> pending · approved
          </div>
          <div className="flex items-center gap-3">
            <label className="cursor-pointer">
              <input type="file" accept=".csv" className="hidden" onChange={handleFile} />
              <span className="inline-flex items-center gap-2 px-3 py-2 rounded border border-input bg-background text-sm hover:bg-accent cursor-pointer">
                Choose CSV File
              </span>
            </label>
            {fileName && <span className="text-sm text-muted-foreground">{fileName} — {rows.length} row(s)</span>}
          </div>

          {rows.length > 0 && !results && (
            <div className="space-y-3">
              <p className="text-sm font-medium">Preview ({rows.length} rows)</p>
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      {["Employee Code","Leave Type","Start Date","End Date","Days","Reason","Status"].map(h => (
                        <th key={h} className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 20).map((r, i) => (
                      <tr key={i} className="border-t">
                        <td className="px-3 py-2 font-medium">{r.employeeCode}</td>
                        <td className="px-3 py-2">{r.leaveTypeCode}</td>
                        <td className="px-3 py-2">{r.startDate}</td>
                        <td className="px-3 py-2">{r.endDate}</td>
                        <td className="px-3 py-2">{r.days}</td>
                        <td className="px-3 py-2 max-w-[160px] whitespace-normal break-words">{r.reason || '-'}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${r.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{r.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 20 && <p className="text-xs text-muted-foreground">Showing first 20 of {rows.length} rows</p>}
              <Button onClick={handleSubmit} disabled={loading}>
                {loading ? "Uploading..." : `Upload ${rows.length} Records`}
              </Button>
            </div>
          )}

          {results && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="px-2 py-1 rounded text-xs font-medium bg-green-100 text-green-700">{results.filter(r => r.success).length} succeeded</span>
                <span className="px-2 py-1 rounded text-xs font-medium bg-red-100 text-red-700">{results.filter(r => !r.success).length} failed</span>
                <Button variant="outline" size="sm" onClick={() => { setRows([]); setResults(null); setFileName(""); }}>Upload Another</Button>
              </div>
              {results.some(r => !r.success) && (
                <div className="overflow-x-auto rounded border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        {["Employee Code","Leave Type","Start Date","Action","Error"].map(h => (
                          <th key={h} className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {results.filter(r => !r.success).map((r, i) => (
                        <tr key={i} className="border-t">
                          <td className="px-3 py-2">{r.employeeCode}</td>
                          <td className="px-3 py-2">{r.leaveTypeCode}</td>
                          <td className="px-3 py-2">{r.startDate}</td>
                          <td className="px-3 py-2"><span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-700">Failed</span></td>
                          <td className="px-3 py-2 text-red-600">{r.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
