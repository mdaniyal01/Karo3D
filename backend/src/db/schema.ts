import {
  bigint, boolean, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["user", "designer", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "suspended"]);

export const modelSource = pgEnum("model_source", ["editor", "upload"]);
export const modelVisibility = pgEnum("model_visibility", ["private", "unlisted", "public"]);
export const modelStatus = pgEnum("model_status", ["draft", "processing", "ready", "failed"]);
export const downloadPolicy = pgEnum("download_policy", ["none", "free"]);
export const printPolicy = pgEnum("print_policy", ["none", "owner_only", "anyone"]);
export const modelFileKind = pgEnum("model_file_kind", [
  "original", "project", "export_stl", "export_3mf", "step", "preview_glb", "thumbnail",
]);

export const requestStatus = pgEnum("request_status", [
  "new", "under_review", "design_in_progress", "preview_sent", "quotation_sent",
  "awaiting_approval", "approved", "manufacturing", "quality_check", "dispatched",
  "delivered", "cancelled",
]);

export const orderStatus = pgEnum("order_status", [
  "requested", "quoted", "approved", "printing", "quality_check", "dispatched", "delivered", "cancelled", "rejected",
]);
export const paymentMethod = pgEnum("payment_method", ["bank_transfer", "jazzcash", "easypaisa", "cash_on_delivery"]);
export const paymentStatus = pgEnum("payment_status", ["pending", "confirmed", "rejected", "refunded"]);
export const printerStatus = pgEnum("printer_status", ["active", "maintenance", "offline"]);
export const printJobStatus = pgEnum("print_job_status", ["queued", "printing", "completed", "failed", "cancelled"]);
export const reportStatus = pgEnum("report_status", ["open", "resolved", "dismissed"]);

export type ModelStats = {
  unit: string;
  triangles: number | null;
  closedMesh: boolean | null;
  openEdges: number | null;
  warnings: string[];
};

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  username: text("username").notNull().unique(),
  displayName: text("display_name"),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("user"),
  status: userStatus("status").notNull().default("active"),
  ...timestamps,
});

/** Stores a hash of the session token, never the token itself. */
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  userAgent: text("user_agent"),
  ip: text("ip"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

/** One record per model, whether it was created in the editor or uploaded. */
export const models = pgTable("models", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  source: modelSource("source").notNull(),
  status: modelStatus("status").notNull().default("draft"),
  visibility: modelVisibility("visibility").notNull().default("private"),
  allowDownload: downloadPolicy("allow_download").notNull().default("none"),
  allowPrinting: printPolicy("allow_printing").notNull().default("owner_only"),
  licence: text("licence"),
  category: text("category"),
  dimensionsMm: jsonb("dimensions_mm").$type<{ x: number; y: number; z: number } | null>(),
  stats: jsonb("stats").$type<ModelStats | null>(),
  featured: boolean("featured").notNull().default(false),
  hiddenByAdmin: boolean("hidden_by_admin").notNull().default(false),
  allowRemix: boolean("allow_remix").notNull().default(false),
  remixOfId: uuid("remix_of_id"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  tags: text("tags").array().notNull().default([]),
  ...timestamps,
}, (t) => [index("models_owner_idx").on(t.ownerId), index("models_visibility_idx").on(t.visibility)]);

/** Original uploads, projects, exports and previews are separate rows. Originals are never overwritten. */
export const modelFiles = pgTable("model_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  modelId: uuid("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
  kind: modelFileKind("kind").notNull(),
  format: text("format").notNull(),
  storageKey: text("storage_key").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  sha256: text("sha256"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("model_files_model_idx").on(t.modelId)]);

export const customRequests = pgTable("custom_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  intendedUse: text("intended_use"),
  dimensionsNote: text("dimensions_note"),
  materialNote: text("material_note"),
  deliveryAddress: text("delivery_address"),
  phone: text("phone"),
  quotedAmountPkr: integer("quoted_amount_pkr"),
  quoteNote: text("quote_note"),
  quantity: integer("quantity").notNull().default(1),
  deadline: date("deadline"),
  status: requestStatus("status").notNull().default("new"),
  ...timestamps,
}, (t) => [index("custom_requests_customer_idx").on(t.customerId), index("custom_requests_status_idx").on(t.status)]);

/** Every status change is recorded: who, when, from what, to what. */
export const customRequestEvents = pgTable("custom_request_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id").notNull().references(() => customRequests.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  fromStatus: requestStatus("from_status"),
  toStatus: requestStatus("to_status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("custom_request_events_request_idx").on(t.requestId)]);

export const modelLikes = pgTable("model_likes", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  modelId: uuid("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.modelId] }), index("model_likes_model_idx").on(t.modelId)]);

export const modelBookmarks = pgTable("model_bookmarks", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  modelId: uuid("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.modelId] })]);

export const follows = pgTable("follows", {
  followerId: uuid("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  followingId: uuid("following_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.followerId, t.followingId] }), index("follows_following_idx").on(t.followingId)]);

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  modelId: uuid("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id"),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
}, (t) => [index("comments_model_idx").on(t.modelId)]);

export const customRequestFiles = pgTable("custom_request_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id").notNull().references(() => customRequests.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("custom_request_files_request_idx").on(t.requestId)]);

export const materials = pgTable("materials", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description"),
  colors: text("colors").array().notNull().default([]),
  active: boolean("active").notNull().default(true),
  ...timestamps,
});

export const printOrders = pgTable("print_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  modelId: uuid("model_id").references(() => models.id, { onDelete: "set null" }),
  modelTitle: text("model_title").notNull(),
  material: text("material").notNull(),
  color: text("color").notNull(),
  quantity: integer("quantity").notNull().default(1),
  scalePercent: integer("scale_percent").notNull().default(100),
  notes: text("notes"),
  deliveryAddress: text("delivery_address").notNull(),
  phone: text("phone").notNull(),
  status: orderStatus("status").notNull().default("requested"),
  quotedAmountPkr: integer("quoted_amount_pkr"),
  quoteNote: text("quote_note"),
  ...timestamps,
}, (t) => [index("print_orders_customer_idx").on(t.customerId), index("print_orders_status_idx").on(t.status)]);

export const printOrderEvents = pgTable("print_order_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().references(() => printOrders.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  fromStatus: orderStatus("from_status"),
  toStatus: orderStatus("to_status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("print_order_events_order_idx").on(t.orderId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body"),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]);

export const reports = pgTable("reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
  modelId: uuid("model_id").references(() => models.id, { onDelete: "cascade" }),
  commentId: uuid("comment_id").references(() => comments.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  details: text("details"),
  status: reportStatus("status").notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const adminActions = pgTable("admin_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  adminId: uuid("admin_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  meta: jsonb("meta"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  orderId: uuid("order_id").references(() => printOrders.id, { onDelete: "restrict" }),
  requestId: uuid("request_id").references(() => customRequests.id, { onDelete: "restrict" }),
  amountPkr: integer("amount_pkr").notNull(),
  method: paymentMethod("method").notNull(),
  reference: text("reference").notNull(),
  note: text("note"),
  status: paymentStatus("status").notNull().default("pending"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("payments_order_idx").on(t.orderId), index("payments_request_idx").on(t.requestId), index("payments_status_idx").on(t.status)]);

export const printers = pgTable("printers", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  model: text("model"),
  status: printerStatus("status").notNull().default("active"),
  materials: text("materials").array().notNull().default([]),
  colors: text("colors").array().notNull().default([]),
  buildVolume: text("build_volume"),
  notes: text("notes"),
  ...timestamps,
});

export const printJobs = pgTable("print_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  printerId: uuid("printer_id").references(() => printers.id, { onDelete: "set null" }),
  orderId: uuid("order_id").references(() => printOrders.id, { onDelete: "set null" }),
  requestId: uuid("request_id").references(() => customRequests.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  status: printJobStatus("status").notNull().default("queued"),
  estimatedMinutes: integer("estimated_minutes"),
  estimatedGrams: integer("estimated_grams"),
  actualGrams: integer("actual_grams"),
  failureReason: text("failure_reason"),
  notes: text("notes"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [index("print_jobs_status_idx").on(t.status), index("print_jobs_printer_idx").on(t.printerId)]);

export const challenges = pgTable("challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  brief: text("brief").notNull(),
  prize: text("prize"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  winnerSubmissionId: uuid("winner_submission_id"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const challengeSubmissions = pgTable("challenge_submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  challengeId: uuid("challenge_id").notNull().references(() => challenges.id, { onDelete: "cascade" }),
  modelId: uuid("model_id").notNull().references(() => models.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("challenge_submissions_challenge_idx").on(t.challengeId), uniqueIndex("challenge_submissions_user_uq").on(t.challengeId, t.userId)]);

export const challengeVotes = pgTable("challenge_votes", {
  submissionId: uuid("submission_id").notNull().references(() => challengeSubmissions.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.submissionId, t.userId] })]);

/** Stores a hash of the reset token, never the token itself. */
export const passwordResets = pgTable("password_resets", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
