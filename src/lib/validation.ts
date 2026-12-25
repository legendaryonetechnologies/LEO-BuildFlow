import { z } from 'zod';

export const projectSchema = z
  .object({
    name: z.string().trim().min(3, 'Project name must be at least 3 characters'),
    clientId: z.string().min(1, 'Select a client'),
    siteId: z.string().min(1, 'Select a site'),
    contractValue: z.coerce.number().min(0, 'Contract value cannot be negative'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    manager: z.string().trim().min(2, 'Manager name is required'),
    status: z.enum(['Planned', 'Active', 'On Hold', 'Completed', 'Archived']),
    batchCode: z.string().trim().min(2, 'Batch/Job code is required'),
    description: z.string().trim().optional(),
    specNotes: z.string().trim().optional(),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export const milestoneSchema = z
  .object({
    projectId: z.string().min(1, 'Project is required'),
    name: z.string().trim().min(3, 'Milestone name is required'),
    phase: z.string().trim().min(2, 'Phase is required'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    plannedWeightPct: z.coerce.number().min(0).max(100),
    progressPct: z.coerce.number().min(0).max(100),
    contractAllocation: z.coerce.number().min(0),
    status: z.enum(['Not Started', 'In Progress', 'Ready for Inspection', 'Completed', 'Delayed']),
    assignee: z.string().trim().min(2, 'Assignee is required'),
    notes: z.string().optional(),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: 'Milestone end date must be on or after start date',
    path: ['endDate'],
  });

export const workLogSchema = z.object({
  projectId: z.string().min(1, 'Select a project'),
  siteId: z.string().min(1, 'Select a site'),
  milestoneId: z.string().min(1, 'Select a milestone'),
  taskName: z.string().trim().min(3, 'Task name is required'),
  batchLotCode: z.string().trim().min(2, 'Batch/Lot code is required'),
  plannedQty: z.coerce.number().min(0, 'Planned quantity must be non-negative'),
  actualQty: z.coerce.number().min(0, 'Actual quantity must be non-negative'),
  acceptedQty: z.coerce.number().min(0, 'Accepted quantity must be non-negative'),
  rejectedQty: z.coerce.number().min(0, 'Rejected quantity must be non-negative'),
  heldQty: z.coerce.number().min(0, 'Held quantity must be non-negative'),
  unit: z.string().trim().min(1, 'Unit is required'),
  workDate: z.string().min(1, 'Work date is required'),
  supervisor: z.string().trim().min(2, 'Supervisor is required'),
  status: z.enum(['Draft', 'Submitted', 'Verified', 'Rework', 'Rejected']),
  photoNote: z.string().trim().optional(),
  observations: z.string().trim().optional(),
});

export const labourEntrySchema = z.object({
  workerId: z.string().min(1, 'Select a worker'),
  contractorId: z.string().min(1, 'Select a contractor'),
  projectId: z.string().min(1, 'Select a project'),
  siteId: z.string().min(1, 'Select a site'),
  role: z.enum([
    'Mason',
    'Bar Bender',
    'Carpenter',
    'Electrician',
    'Plumber',
    'Welder',
    'Helper',
    'Operator',
    'Foreman',
  ]),
  shift: z.enum(['Day (08:00–17:00)', 'Evening (14:00–22:00)', 'Night (22:00–06:00)']),
  date: z.string().min(1, 'Date is required'),
  attendance: z.enum(['Present', 'Half-Day', 'Absent', 'Overtime']),
  hoursWorked: z.coerce.number().min(0).max(16),
  overtimeHours: z.coerce.number().min(0).max(12),
  unitsCompleted: z.coerce.number().min(0),
  wageRate: z.coerce.number().min(0, 'Wage rate cannot be negative'),
  notes: z.string().optional(),
});

export const materialSchema = z.object({
  siteId: z.string().min(1, 'Select a site'),
  name: z.string().trim().min(2, 'Material name is required'),
  category: z.string().trim().min(2, 'Category is required'),
  batchLotCode: z.string().trim().min(2, 'Batch/Lot code is required'),
  unit: z.string().trim().min(1, 'Unit is required'),
  stockQty: z.coerce.number().min(0),
  acceptedQty: z.coerce.number().min(0),
  heldQty: z.coerce.number().min(0),
  rejectedQty: z.coerce.number().min(0),
  reorderLevel: z.coerce.number().min(0),
  unitRate: z.coerce.number().min(0),
});

export const clientBillSchema = z.object({
  projectId: z.string().min(1, 'Select a project'),
  milestoneId: z.string().min(1, 'Select a milestone'),
  description: z.string().trim().min(3, 'Description is required'),
  baseAmount: z.coerce.number().positive('Bill amount must be greater than zero'),
  discountAmount: z.coerce.number().min(0).default(0),
  taxPct: z.coerce.number().min(0).max(100),
  retentionPct: z.coerce.number().min(0).max(50),
  billDate: z.string().min(1, 'Bill date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  notes: z.string().optional(),
});
