import {
  bigint, date, index, integer, pgEnum, pgTable, text, timestamp, uuid,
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
