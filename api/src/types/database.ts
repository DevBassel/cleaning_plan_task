export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type JsonObject = { [key: string]: Json | undefined };

export const USER_ROLES = ["admin", "staff"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CLEANING_FREQUENCIES = [
  "daily",
  "weekdays",
  "weekends",
  "weekly",
  "biweekly",
  "monthly",
] as const;
export type CleaningFrequency = (typeof CLEANING_FREQUENCIES)[number];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          name: string;
          role: UserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          role: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          name: string;
          floor: string;
          qr_token: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          floor: string;
          qr_token?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          floor?: string;
          qr_token?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cleaning_schedules: {
        Row: {
          id: string;
          room_id: string;
          assigned_to: string;
          frequency: CleaningFrequency;
          window_start: string;
          window_end: string;
          start_date: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          assigned_to: string;
          frequency: CleaningFrequency;
          window_start: string;
          window_end: string;
          start_date?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          room_id?: string;
          assigned_to?: string;
          frequency?: CleaningFrequency;
          window_start?: string;
          window_end?: string;
          start_date?: string;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cleaning_schedules_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cleaning_schedules_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      scans: {
        Row: {
          id: string;
          room_id: string;
          user_id: string;
          scanned_at: string;
          synced_at: string;
          checklist: JsonObject;
          photo_url: string | null;
          created_at: string;
        };
        Insert: {
          /** Client-generated UUID used as the offline synchronization idempotency key. */
          id: string;
          room_id: string;
          user_id: string;
          scanned_at: string;
          synced_at?: string;
          checklist?: JsonObject;
          photo_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          room_id?: string;
          user_id?: string;
          scanned_at?: string;
          synced_at?: string;
          checklist?: JsonObject;
          photo_url?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scans_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scans_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          id: string;
          scan_id: string;
          actor_id: string;
          action: string;
          created_at: string;
          prev_hash: string | null;
          hash: string;
        };
        Insert: {
          id?: string;
          scan_id: string;
          actor_id: string;
          action: string;
          created_at?: string;
          prev_hash?: string | null;
          hash: string;
        };
        /**
         * `audit_log` is append-only; updates are blocked at the database layer.
         * Included only to satisfy Supabase's `GenericTable` contract.
         */
        Update: {
          id?: never;
          scan_id?: never;
          actor_id?: never;
          action?: never;
          created_at?: never;
          prev_hash?: never;
          hash?: never;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_scan_id_fkey";
            columns: ["scan_id"];
            isOneToOne: false;
            referencedRelation: "scans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_log_prev_hash_fkey";
            columns: ["prev_hash"];
            isOneToOne: false;
            referencedRelation: "audit_log";
            referencedColumns: ["hash"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      generate_qr_token: {
        Args: Record<string, never>;
        Returns: string;
      };
      record_cleaning_scan: {
        Args: {
          p_scan_id: string;
          p_room_id: string;
          p_user_id: string;
          p_scanned_at: string;
          p_checklist?: JsonObject;
          p_audit_action?: string;
        };
        Returns: Json;
      };
      record_cleaning_scans: {
        Args: {
          p_user_id: string;
          p_scans: Json[];
          p_audit_action?: string;
        };
        Returns: Json;
      };
      attach_scan_photo: {
        Args: {
          p_scan_id: string;
          p_user_id: string;
          p_photo_url: string;
          p_audit_action?: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type PublicTableName = keyof Database["public"]["Tables"];

export type TableRow<T extends PublicTableName> =
  Database["public"]["Tables"][T]["Row"];
export type TableInsert<T extends PublicTableName> =
  Database["public"]["Tables"][T]["Insert"];
export type TableUpdate<T extends PublicTableName> =
  Database["public"]["Tables"][T]["Update"];

export type Profile = TableRow<"profiles">;
export type ProfileInsert = TableInsert<"profiles">;
export type ProfileUpdate = TableUpdate<"profiles">;

export type Room = TableRow<"rooms">;
export type RoomInsert = TableInsert<"rooms">;
export type RoomUpdate = TableUpdate<"rooms">;

export type CleaningSchedule = TableRow<"cleaning_schedules">;
export type CleaningScheduleInsert = TableInsert<"cleaning_schedules">;
export type CleaningScheduleUpdate = TableUpdate<"cleaning_schedules">;

export type Scan = TableRow<"scans">;
export type ScanInsert = TableInsert<"scans">;
export type ScanUpdate = TableUpdate<"scans">;

export type AuditLogEntry = TableRow<"audit_log">;
export type AuditLogInsert = TableInsert<"audit_log">;
