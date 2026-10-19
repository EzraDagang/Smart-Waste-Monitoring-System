import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  numeric,
  boolean,
  jsonb,
  bigint,
  date,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// Enum types matching the database CHECK constraints and USER-DEFINED types
export const userRoleEnum = pgEnum('user_role', ['super_admin', 'admin', 'ptj']);
export const submissionStatusEnum = pgEnum('submission_status', ['Pending', 'Approved', 'Rejected']);
export const dataResourceEnum = pgEnum('data_resource', ['Manual Entry', 'Automated']);
export const auditActionTypeEnum = pgEnum('audit_action_type', ['INSERT', 'UPDATE', 'DELETE', 'ADD COLUMN', 'DROP COLUMN', 'RESTORE']);
export const auditLogStatusEnum = pgEnum('audit_log_status', ['INFO LOG', 'RESTORED', 'EXPIRED', 'PENDING RESTORE']);
export const anomalyStatusEnum = pgEnum('anomaly_status', ['ACTIVE', 'INACTIVE']);

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    role: userRoleEnum('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    emailUnique: uniqueIndex('user_roles_email_key').on(table.email),
  }),
);

export const config = pgTable(
  'config',
  {
    id: bigint('id', { mode: 'number' }).primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    configKey: text('config_key').notNull(),
    configValue: text('config_value').notNull(),
  },
  (table) => ({
    configKeyUnique: uniqueIndex('config_config_key_key').on(table.configKey),
  }),
);

export const wasteSubmissions = pgTable(
  'waste_submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    date: date('date').notNull(),
    wetWasteMix: numeric('wet_waste_mix', { precision: 10, scale: 2 }).notNull().default('0.00'),
    dryWasteLandscape: numeric('dry_waste_landscape', { precision: 10, scale: 2 }).notNull().default('0.00'),
    foodWasteCompostOpenAir: numeric('food_waste_compost_open_air', { precision: 10, scale: 2 }).notNull().default('0.00'),
    foodWasteAnaerobicDigestion: numeric('food_waste_anaerobic_digestion', { precision: 10, scale: 2 }).notNull().default('0.00'),
    greenWasteCompostOpenAir: numeric('green_waste_compost_open_air', { precision: 10, scale: 2 }).notNull().default('0.00'),
    textileWasteRecycledReused: numeric('textile_waste_recycled_reused', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteSeparatedCollected: numeric('waste_separated_collected', { precision: 10, scale: 2 }).notNull().default('0.00'),
    usedCookingOil: numeric('used_cooking_oil', { precision: 10, scale: 2 }).notNull().default('0.00'),
    aerobicComposting: numeric('aerobic_composting', { precision: 10, scale: 2 }).notNull().default('0.00'),
    anaerobicComposting: numeric('anaerobic_composting', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteComposted: numeric('waste_composted', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteToLandfill: numeric('waste_to_landfill', { precision: 10, scale: 2 }).notNull().default('0.00'),
    mainDisposalMethod: text('main_disposal_method'),
    mainCollectionArea: text('main_collection_area'),
    dataResource: dataResourceEnum('data_resource').notNull(),
    status: submissionStatusEnum('status').notNull(),
    reviewedBy: text('reviewed_by'),
    submittedBy: text('submitted_by').notNull(),
    batchId: text('batch_id').default(''),
  },
  (table) => ({
    dateIdx: index('idx_waste_submissions_date').on(table.date),
  }),
);

export const wasteSubmissionsRecovery = pgTable(
  'waste_submissions_recovery',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    date: date('date').notNull(),
    wetWasteMix: numeric('wet_waste_mix', { precision: 10, scale: 2 }).notNull().default('0.00'),
    dryWasteLandscape: numeric('dry_waste_landscape', { precision: 10, scale: 2 }).notNull().default('0.00'),
    foodWasteCompostOpenAir: numeric('food_waste_compost_open_air', { precision: 10, scale: 2 }).notNull().default('0.00'),
    foodWasteAnaerobicDigestion: numeric('food_waste_anaerobic_digestion', { precision: 10, scale: 2 }).notNull().default('0.00'),
    greenWasteCompostOpenAir: numeric('green_waste_compost_open_air', { precision: 10, scale: 2 }).notNull().default('0.00'),
    textileWasteRecycledReused: numeric('textile_waste_recycled_reused', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteSeparatedCollected: numeric('waste_separated_collected', { precision: 10, scale: 2 }).notNull().default('0.00'),
    usedCookingOil: numeric('used_cooking_oil', { precision: 10, scale: 2 }).notNull().default('0.00'),
    aerobicComposting: numeric('aerobic_composting', { precision: 10, scale: 2 }).notNull().default('0.00'),
    anaerobicComposting: numeric('anaerobic_composting', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteComposted: numeric('waste_composted', { precision: 10, scale: 2 }).notNull().default('0.00'),
    wasteToLandfill: numeric('waste_to_landfill', { precision: 10, scale: 2 }).notNull().default('0.00'),
    mainDisposalMethod: text('main_disposal_method'),
    mainCollectionArea: text('main_collection_area'),
    status: submissionStatusEnum('status').notNull().default('Pending'),
    reviewedBy: text('reviewed_by'),
    submittedBy: text('submitted_by').notNull(),
    batchId: text('batch_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
    dataResource: dataResourceEnum('data_resource').notNull(),
    deleteLogId: uuid('delete_log_id'),
  },
  (table) => ({
    dateIdx: index('waste_submissions_recovery_date_idx').on(table.date),
  }),
);

export const submissionAnomalies = pgTable('submission_anomalies', {
  id: bigint('id', { mode: 'number' }).primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  columnName: text('column_name').notNull().default(''),
  status: anomalyStatusEnum('status').notNull(),
  submissionId: uuid('submission_id').notNull(),
  reason: text('reason').default(''),
});

export const wasteColumns = pgTable(
  'waste_columns',
  {
    id: bigint('id', { mode: 'number' }).primaryKey(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    columnName: text('column_name').notNull(),
    label: text('label').notNull(),
    isDeletable: boolean('is_deletable').notNull().default(true),
    isInForm: boolean('is_in_form').notNull().default(false),
    type: text('type').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    isEditable: boolean('is_editable').notNull().default(true),
    isPublic: boolean('is_public').notNull().default(true),
  },
  (table) => ({
    columnNameUnique: uniqueIndex('waste_columns_column_name_key').on(table.columnName),
    labelUnique: uniqueIndex('waste_columns_label_key').on(table.label),
  }),
);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  performedBy: text('performed_by').notNull(),
  actionType: auditActionTypeEnum('action_type').notNull(),
  recordId: text('record_id'),
  oldData: jsonb('old_data'),
  newData: jsonb('new_data'),
  status: auditLogStatusEnum('status').notNull().default('INFO LOG'),
});
