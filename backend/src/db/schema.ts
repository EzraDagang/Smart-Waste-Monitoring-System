import {
  integer,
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
import type {GenerationMetadata, TemplateManifest} from '../types/report.js';
import type { AnalyticalCall } from '../config/analyticalTools.js';

export const reportTemplates = pgTable('report_templates', {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    originalFilename: text('original_filename'),
    storageKey: text('storage_key').unique().notNull(),
    sha256: text('sha256').notNull(),
    manifest: jsonb('manifest').$type<TemplateManifest>().notNull(),
    contract: integer('contract').notNull(),
    generator: text('generator').notNull(),
    createdBy: uuid('created_by'),
    createdAt: timestamp('created_at', {withTimezone: true}).notNull().defaultNow(),
});
export const reportDefault = pgTable('report_default', {
    singleton: boolean('singleton').primaryKey().default(true),
    templateId: uuid('template_id').notNull().references(() => reportTemplates.id),
});
export const reportPendingUploads = pgTable('report_pending_uploads', {
    id: uuid('id').primaryKey(),
    createdAt: timestamp('created_at', {withTimezone: true}).notNull().defaultNow(),
});
export const reportGenerations = pgTable('report_generations', {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').notNull(),
    templateId: uuid('template_id').notNull().references(() => reportTemplates.id),
    year: integer('year').notNull(),
    status: text('status').notNull().default('running'),
    startedAt: timestamp('started_at', {withTimezone: true}).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', {withTimezone: true}),
    errorCode: text('error_code'),
    metadata: jsonb('metadata').$type<GenerationMetadata>(),
});

// Enum types matching the database CHECK constraints and USER-DEFINED types
export const submissionStatusEnum = pgEnum('Waste Submission Status', ['Approved', 'Rejected', 'Pending']);
export const dataResourceEnum = pgEnum('Data Resources Value', ['Form Submission', 'Manual Entry', 'Batch Upload']);
export const auditActionTypeEnum = pgEnum('Audit Log Action Type', ['INSERT', 'RESTORE', 'DROP COLUMN', 'ADD COLUMN', 'DELETE', 'UPDATE']);
export const auditLogStatusEnum = pgEnum('Audit Log Status', ['RESTORED', 'PENDING RESTORE', 'EXPIRED', 'INFO LOG']);
export const anomalyStatusEnum = pgEnum('Submission Anomaly Status', ['INACTIVE', 'ACTIVE']);
export const wasteFieldTypeEnum = pgEnum('Waste Field Types', ['text', 'numeric', 'date', 'integer', 'boolean']);
export const mainDisposalMethodEnum = pgEnum('Main Disposal Method', ['Landfill', 'Recycling', 'Composting', 'Anaerobic Digestion']);
export const kpiAggregationEnum = pgEnum('Kpi Aggregation', ['sum', 'average', 'count']);

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').primaryKey(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .default(sql`timezone('utc'::text, now())`),
  },
  (table) => ({
    emailUnique: uniqueIndex('user_roles_email_key').on(table.email),
  }),
);

export const aiConversations = pgTable('ai_conversations', {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id').notNull().references(() => userRoles.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    turnCount: integer('turn_count').notNull(),
    context: jsonb('context').$type<AnalyticalCall>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('ai_conversations_recent').on(table.ownerId, table.updatedAt.desc(), table.id.desc())]);

export const aiMessages = pgTable('ai_messages', {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id').notNull().references(() => aiConversations.id, { onDelete: 'cascade' }),
    turn: integer('turn').notNull(),
    role: text('role').$type<'user' | 'assistant'>().notNull(),
    question: text('question'),
    // Historical snapshots can outlive a particular version of the response contract.
    reply: jsonb('reply'),
    rerunOf: uuid('rerun_of'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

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
    mainDisposalMethod: mainDisposalMethodEnum('main_disposal_method'),
    mainCollectionArea: text('main_collection_area'),
    dataResource: dataResourceEnum('data_resource').notNull(),
    status: submissionStatusEnum('status').notNull(),
    reviewedBy: text('reviewed_by'),
    submittedBy: text('submitted_by').notNull(),
    batchId: text('batch_id').default(''),
    test2: text('test2').default(''),
    ezra1: text('ezra1').default(''),
    ezra3: numeric('ezra3'),
    ezranum: numeric('ezranum').default('2'),
    bool: boolean('bool'),
    bool1: boolean('bool1').default(true),
    bool3: boolean('bool3').default(false),
    date1: date('date1'),
    date3: date('date3'),
    testingHazim: date('testing_hazim').default('2026-10-02'),
    test: text('test').default('yey'),
    testtttt: text('testtttt'),
    yeyey: text('yeyey').default('yeyey'),
    drdr: boolean('drdr').default(false),
    mus1: date('mus1').default('2001-01-01'),
    mus2: date('mus2').default('2001-01-01'),
    ezra: numeric('ezra').default('2'),
    testtest: date('testtest').default('2026-10-09'),
    yoyo: text('yoyo').default('hmmm'),
    jippy: numeric('jippy').default('6767'),
    jiipypy: boolean('jiipypy').default(true),
    mus3: date('mus3').default('2001-01-01'),
    mus4: date('mus4').default('2001-01-01'),
    hazim: numeric('hazim').default('12'),
    '123': text('123'),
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
    mainDisposalMethod: mainDisposalMethodEnum('main_disposal_method'),
    mainCollectionArea: text('main_collection_area'),
    status: text('status').notNull().default('Pending'),
    reviewedBy: text('reviewed_by'),
    submittedBy: text('submitted_by').notNull(),
    batchId: text('batch_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
    dataResource: dataResourceEnum('data_resource').notNull(),
    deleteLogId: uuid('delete_log_id'),
    test2: text('test2').default(''),
    ezra1: text('ezra1').default(''),
    ezra3: numeric('ezra3'),
    ezranum: numeric('ezranum').default('2'),
    bool: boolean('bool'),
    bool1: boolean('bool1').default(true),
    bool3: boolean('bool3').default(false),
    date1: date('date1'),
    date3: date('date3'),
    testingHazim: date('testing_hazim').default('2026-10-02'),
    test: text('test').default('yey'),
    testtttt: text('testtttt'),
    yeyey: text('yeyey').default('yeyey'),
    drdr: boolean('drdr').default(false),
    mus1: date('mus1').default('2001-01-01'),
    mus2: date('mus2').default('2001-01-01'),
    ezra: numeric('ezra').default('2'),
    testtest: date('testtest').default('2026-10-09'),
    yoyo: text('yoyo').default('hmmm'),
    jippy: numeric('jippy').default('6767'),
    jiipypy: boolean('jiipypy').default(true),
    mus3: date('mus3').default('2001-01-01'),
    mus4: date('mus4').default('2001-01-01'),
    hazim: numeric('hazim').default('12'),
    '123': text('123'),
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
    type: wasteFieldTypeEnum('type').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    isEditable: boolean('is_editable').notNull().default(true),
    isPublic: boolean('is_public').notNull().default(true),
    unit: text('unit').default(""),
  },
  (table) => ({
    columnNameUnique: uniqueIndex('waste_columns_column_name_key').on(table.columnName),
    labelUnique: uniqueIndex('waste_columns_label_key').on(table.label),
  }),
);

export const kpiTarget = pgTable(
    'kpi_target',
    {
        id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        title: text('title').notNull().default(''),
        targetValue: bigint('targetValue', { mode: 'number' }).notNull().default(0),
        unit: text('unit'),
        startDate: date('startDate').notNull(),
        endDate: date('endDate').notNull(),
        category: text('category'),
        metricKey: text('metric_key').references(() => wasteColumns.columnName),
        aggregation: kpiAggregationEnum('aggregation').notNull(),
        collectionPointId: bigint("collection_point_id", {mode: 'number'}),
        disposalMethod: mainDisposalMethodEnum('disposal_method'),
        archived: boolean('archived').default(false),
    },
    (table) => ({
        titleUnique: uniqueIndex('kpi_target_title_key').on(table.title),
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

export const collectionPoint = pgTable('collection_point', {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    name: text('name').notNull(),
    capacityLitres: numeric('capacity_litres'),
    fillLevel: numeric('fill_level').default('0'),
    readyForCollection: boolean('ready_for_collection').notNull().default(false),
    notReadyReason: text('not_ready_reason'),
    isActive: boolean('is_active').default(true).notNull(),
    label: text('label').notNull(),
});

export const userCollectionPoint = pgTable('user_collection_point', {
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    userId: uuid('user_id').notNull().references(() => userRoles.id),
    collectionPointId: bigint('collection_point_id', { mode: 'number' })
    .notNull()
    .references(() => collectionPoint.id),
    }, (table) => ({
    pairUnique: uniqueIndex('user_collection_point_user_id_collection_point_id_key').on(table.userId, table.collectionPointId),
}));
