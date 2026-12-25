export type UserRole =
  | 'owner'
  | 'site_engineer'
  | 'supervisor'
  | 'purchaser'
  | 'accountant';

export type ProjectStatus =
  | 'Planned'
  | 'Active'
  | 'On Hold'
  | 'Completed'
  | 'Archived';

export type MilestoneStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Ready for Inspection'
  | 'Completed'
  | 'Delayed';

export type WorkLogStatus =
  | 'Draft'
  | 'Submitted'
  | 'Verified'
  | 'Rework'
  | 'Rejected';

export type AttendanceStatus =
  | 'Present'
  | 'Half-Day'
  | 'Absent'
  | 'Overtime';

export type LabourRole =
  | 'Mason'
  | 'Bar Bender'
  | 'Carpenter'
  | 'Electrician'
  | 'Plumber'
  | 'Welder'
  | 'Helper'
  | 'Operator'
  | 'Foreman';

export type ShiftType = 'Day (08:00–17:00)' | 'Evening (14:00–22:00)' | 'Night (22:00–06:00)';

export type MaterialStatus =
  | 'In Stock'
  | 'Low Stock'
  | 'Out of Stock'
  | 'Reorder Pending';

export type MaterialRequestStatus =
  | 'Requested'
  | 'Approved'
  | 'Partially Issued'
  | 'Issued'
  | 'Rejected';

export type StockMovementType =
  | 'Receipt'
  | 'Issue'
  | 'Transfer In'
  | 'Transfer Out'
  | 'Adjustment'
  | 'Return';

export type PurchaseStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled';

export type ExpenseCategory =
  | 'Materials'
  | 'Labour Subcontract'
  | 'Plant & Machinery'
  | 'Site Utilities'
  | 'Transport & Freight'
  | 'Safety & PPE'
  | 'Testing & QA'
  | 'Office & Misc';

export type BillingStatus =
  | 'Draft'
  | 'Submitted'
  | 'Approved'
  | 'Partially Paid'
  | 'Paid'
  | 'Overdue'
  | 'Void';

export type OutputQualityBucket = 'accepted' | 'rejected' | 'held' | 'available';

export interface Client {
  id: string;
  refCode: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  gstin: string;
  archived?: boolean;
}

export interface Site {
  id: string;
  refCode: string;
  name: string;
  location: string;
  district: string;
  branchCode: string;
  engineerName: string;
  status: 'Active' | 'Mobilizing' | 'Closed';
}

export interface Contractor {
  id: string;
  refCode: string;
  name: string;
  specialty: string;
  contactPerson: string;
  phone: string;
  city: string;
  rating: number;
  active: boolean;
}

export interface Worker {
  id: string;
  refCode: string;
  name: string;
  contractorId: string;
  role: LabourRole;
  dailyWageRate: number;
  phone: string;
  active: boolean;
}

export interface Supplier {
  id: string;
  refCode: string;
  name: string;
  category: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  gstin: string;
  paymentTermsDays: number;
  balancePayable: number;
  active: boolean;
}

export interface Milestone {
  id: string;
  refCode: string;
  projectId: string;
  name: string;
  phase: string;
  startDate: string;
  endDate: string;
  plannedWeightPct: number;
  progressPct: number;
  contractAllocation: number;
  status: MilestoneStatus;
  assignee: string;
  notes?: string;
}

export interface Project {
  id: string;
  refCode: string;
  name: string;
  clientId: string;
  siteId: string;
  contractValue: number;
  startDate: string;
  endDate: string;
  manager: string;
  status: ProjectStatus;
  batchCode: string;
  description: string;
  specNotes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkProgressLog {
  id: string;
  refCode: string;
  projectId: string;
  siteId: string;
  milestoneId: string;
  taskName: string;
  batchLotCode: string;
  plannedQty: number;
  actualQty: number;
  acceptedQty: number;
  rejectedQty: number;
  heldQty: number;
  unit: string;
  workDate: string;
  supervisor: string;
  status: WorkLogStatus;
  photoNote: string;
  photoDataUrl?: string;
  observations: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LabourEntry {
  id: string;
  refCode: string;
  workerId: string;
  contractorId: string;
  projectId: string;
  siteId: string;
  role: LabourRole;
  shift: ShiftType;
  date: string;
  attendance: AttendanceStatus;
  hoursWorked: number;
  overtimeHours: number;
  unitsCompleted: number;
  wageRate: number;
  wageEstimate: number;
  approvalStatus: 'Pending' | 'Approved' | 'Flagged';
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialItem {
  id: string;
  refCode: string;
  siteId: string;
  name: string;
  category: string;
  batchLotCode: string;
  unit: string;
  stockQty: number;
  acceptedQty: number;
  heldQty: number;
  rejectedQty: number;
  requestQty: number;
  issuedQty: number;
  transferredQty: number;
  reorderLevel: number;
  unitRate: number;
  status: MaterialStatus;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialRequest {
  id: string;
  refCode: string;
  materialId: string;
  siteId: string;
  projectId: string;
  requestedBy: string;
  requestedQty: number;
  issuedQty: number;
  requiredDate: string;
  status: MaterialRequestStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  refCode: string;
  materialId: string;
  siteId: string;
  targetSiteId?: string;
  type: StockMovementType;
  qty: number;
  unitRate: number;
  batchLotCode: string;
  referenceDoc: string;
  notes: string;
  performedBy: string;
  createdAt: string;
}

export interface PurchaseLineItem {
  id: string;
  materialId?: string;
  description: string;
  qty: number;
  receivedQty: number;
  unit: string;
  rate: number;
  discountPct: number;
  taxPct: number;
}

export interface PurchaseOrder {
  id: string;
  refCode: string;
  poNumber: string;
  supplierId: string;
  projectId: string;
  siteId: string;
  items: PurchaseLineItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalCost: number;
  expenseCategory: ExpenseCategory;
  orderDate: string;
  expectedDate: string;
  receivedDate?: string;
  status: PurchaseStatus;
  approvedBy?: string;
  approvalNote?: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  refCode: string;
  date: string;
  amount: number;
  mode: 'NEFT/RTGS' | 'Cheque' | 'UPI' | 'Bank Transfer' | 'Adjustment';
  referenceNo: string;
  notes: string;
  isSimulated: boolean;
}

export interface ClientBill {
  id: string;
  refCode: string;
  invoiceNumber: string;
  projectId: string;
  milestoneId: string;
  clientId: string;
  description: string;
  baseAmount: number;
  discountAmount: number;
  taxPct: number;
  taxAmount: number;
  retentionPct: number;
  retentionAmount: number;
  grossAmount: number;
  netPayable: number;
  paidAmount: number;
  dueDate: string;
  billDate: string;
  status: BillingStatus;
  postedSnapshot?: {
    projectName: string;
    milestoneName: string;
    clientName: string;
    gstin: string;
    taxPct: number;
    retentionPct: number;
  };
  payments: PaymentRecord[];
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: UserRole;
  module:
    | 'Projects'
    | 'Work Progress'
    | 'Labour'
    | 'Materials'
    | 'Purchases'
    | 'Billing'
    | 'Settings'
    | 'System';
  action: string;
  entityRef: string;
  summary: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  module: ActivityLog['module'];
  route: string;
  read: boolean;
  createdAt: string;
  severity: 'info' | 'warning' | 'success';
}

export interface AppSettings {
  companyName: string;
  tagline: string;
  gstin: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  website: string;
  defaultTaxPct: number;
  defaultRetentionPct: number;
  defaultOvertimeMultiplier: number;
  lowStockThresholdPct: number;
  dateFormat: 'DD/MM/YYYY' | 'DD-MMM-YYYY' | 'YYYY-MM-DD';
  currencySymbol: string;
  workingHoursStart: string;
  workingHoursEnd: string;
  workingDays: string[];
  holidays: { date: string; name: string }[];
  refPrefixes: {
    project: string;
    milestone: string;
    workLog: string;
    labour: string;
    material: string;
    materialRequest: string;
    purchaseOrder: string;
    clientBill: string;
  };
  notifications: {
    lowStockAlerts: boolean;
    pendingApprovalAlerts: boolean;
    overdueInvoiceAlerts: boolean;
    dailySummaryBanner: boolean;
  };
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeUserName: string;
  language: 'en-IN' | 'en-GB';
  statusLabels: Record<string, string>;
}

export interface BuildFlowData {
  schemaVersion: number;
  clients: Client[];
  sites: Site[];
  contractors: Contractor[];
  workers: Worker[];
  suppliers: Supplier[];
  projects: Project[];
  milestones: Milestone[];
  workLogs: WorkProgressLog[];
  labourEntries: LabourEntry[];
  materials: MaterialItem[];
  materialRequests: MaterialRequest[];
  stockMovements: StockMovement[];
  purchaseOrders: PurchaseOrder[];
  clientBills: ClientBill[];
  activityLogs: ActivityLog[];
  notifications: AppNotification[];
  settings: AppSettings;
  lastBackupAt?: string;
}
