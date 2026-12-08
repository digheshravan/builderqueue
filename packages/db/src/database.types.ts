export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      accounts: {
        Row: {
          bb_builder_count: number;
          builder_count: number;
          builder_count_manual: boolean;
          coc_verified_at: string | null;
          created_at: string;
          id: string;
          last_export_at: string | null;
          nickname: string;
          raw_export: Json | null;
          tag: string;
          th_level: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          bb_builder_count?: number;
          builder_count: number;
          builder_count_manual?: boolean;
          coc_verified_at?: string | null;
          created_at?: string;
          id?: string;
          last_export_at?: string | null;
          nickname: string;
          raw_export?: Json | null;
          tag: string;
          th_level?: number | null;
          user_id: string;
        };
        Update: {
          bb_builder_count?: number;
          builder_count?: number;
          builder_count_manual?: boolean;
          coc_verified_at?: string | null;
          created_at?: string;
          id?: string;
          last_export_at?: string | null;
          nickname?: string;
          raw_export?: Json | null;
          tag?: string;
          th_level?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      blacksmith_plans: {
        Row: {
          account_id: string;
          glowy: number | null;
          priorities: NonNullable<Json>;
          revision: number;
          shiny: number | null;
          starry: number | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          glowy?: number | null;
          priorities?: NonNullable<Json>;
          revision?: number;
          shiny?: number | null;
          starry?: number | null;
        };
        Update: {
          account_id?: string;
          glowy?: number | null;
          priorities?: NonNullable<Json>;
          revision?: number;
          shiny?: number | null;
          starry?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "blacksmith_plans_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: true;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      coc_profile_cache: {
        Row: {
          fetched_at: string | null;
          profile: Json | null;
          refresh_after: string;
          tag: string;
        };
        ComputedFields: never;
        Insert: {
          fetched_at?: string | null;
          profile?: Json | null;
          refresh_after?: string;
          tag: string;
        };
        Update: {
          fetched_at?: string | null;
          profile?: Json | null;
          refresh_after?: string;
          tag?: string;
        };
        Relationships: [];
      };
      coc_verify_limits: {
        Row: {
          attempts: number;
          user_id: string;
          window_started: string;
        };
        ComputedFields: never;
        Insert: {
          attempts: number;
          user_id: string;
          window_started: string;
        };
        Update: {
          attempts?: number;
          user_id?: string;
          window_started?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coc_verify_limits_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      import_undo: {
        Row: {
          account_id: string;
          after_state: NonNullable<Json>;
          before_state: NonNullable<Json>;
          expires_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          after_state: NonNullable<Json>;
          before_state: NonNullable<Json>;
          expires_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          account_id?: string;
          after_state?: NonNullable<Json>;
          before_state?: NonNullable<Json>;
          expires_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "import_undo_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "import_undo_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      lanes: {
        Row: {
          account_id: string;
          confirmed_at: string | null;
          current_from_level: number | null;
          current_item_id: number | null;
          finish_at: string | null;
          flags: NonNullable<Json>;
          id: string;
          kind: string;
          reminder_revision: number;
          reminders_dirty: boolean;
          slot: number;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          confirmed_at?: string | null;
          current_from_level?: number | null;
          current_item_id?: number | null;
          finish_at?: string | null;
          flags?: NonNullable<Json>;
          id?: string;
          kind: string;
          reminder_revision?: number;
          reminders_dirty?: boolean;
          slot: number;
        };
        Update: {
          account_id?: string;
          confirmed_at?: string | null;
          current_from_level?: number | null;
          current_item_id?: number | null;
          finish_at?: string | null;
          flags?: NonNullable<Json>;
          id?: string;
          kind?: string;
          reminder_revision?: number;
          reminders_dirty?: boolean;
          slot?: number;
        };
        Relationships: [
          {
            foreignKeyName: "lanes_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      loot: {
        Row: {
          account_id: string;
          dark: number | null;
          dark_rate: number;
          elixir: number | null;
          elixir_rate: number;
          gold: number | null;
          gold_rate: number;
          storage_dark: number | null;
          storage_elixir: number | null;
          storage_gold: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          dark?: number | null;
          dark_rate?: number;
          elixir?: number | null;
          elixir_rate?: number;
          gold?: number | null;
          gold_rate?: number;
          storage_dark?: number | null;
          storage_elixir?: number | null;
          storage_gold?: number | null;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          dark?: number | null;
          dark_rate?: number;
          elixir?: number | null;
          elixir_rate?: number;
          gold?: number | null;
          gold_rate?: number;
          storage_dark?: number | null;
          storage_elixir?: number | null;
          storage_gold?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loot_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: true;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          busy_end: string | null;
          busy_start: string | null;
          quiet: boolean;
          sleep_end: string;
          sleep_start: string;
          telegram_chat_id: number | null;
          telegram_code_expires_at: string | null;
          telegram_link_code: string | null;
          timezone: string;
          user_id: string;
          wake_buffer_min: number;
          warn_hours: number;
          warn_kinds: string[];
        };
        ComputedFields: never;
        Insert: {
          busy_end?: string | null;
          busy_start?: string | null;
          quiet?: boolean;
          sleep_end?: string;
          sleep_start?: string;
          telegram_chat_id?: number | null;
          telegram_code_expires_at?: string | null;
          telegram_link_code?: string | null;
          timezone?: string;
          user_id: string;
          wake_buffer_min?: number;
          warn_hours?: number;
          warn_kinds?: string[];
        };
        Update: {
          busy_end?: string | null;
          busy_start?: string | null;
          quiet?: boolean;
          sleep_end?: string;
          sleep_start?: string;
          telegram_chat_id?: number | null;
          telegram_code_expires_at?: string | null;
          telegram_link_code?: string | null;
          timezone?: string;
          user_id?: string;
          wake_buffer_min?: number;
          warn_hours?: number;
          warn_kinds?: string[];
        };
        Relationships: [];
      };
      queue_items: {
        Row: {
          cost: number;
          created_at: string;
          duration_sec: number;
          id: string;
          item_id: number;
          lane_id: string;
          position: number;
          resource: string;
          status: string;
          target_level: number;
        };
        ComputedFields: never;
        Insert: {
          cost: number;
          created_at?: string;
          duration_sec: number;
          id?: string;
          item_id: number;
          lane_id: string;
          position: number;
          resource: string;
          status?: string;
          target_level: number;
        };
        Update: {
          cost?: number;
          created_at?: string;
          duration_sec?: number;
          id?: string;
          item_id?: number;
          lane_id?: string;
          position?: number;
          resource?: string;
          status?: string;
          target_level?: number;
        };
        Relationships: [
          {
            foreignKeyName: "queue_items_lane_id_fkey";
            columns: ["lane_id"];
            isOneToOne: false;
            referencedRelation: "lanes";
            referencedColumns: ["id"];
          },
        ];
      };
      reminders: {
        Row: {
          account_id: string;
          attempts: number;
          claim_token: string | null;
          due_at: string;
          id: string;
          lane_id: string | null;
          lease_until: string | null;
          occurrence: string | null;
          payload: NonNullable<Json>;
          queue_item_id: string | null;
          retry_at: string | null;
          send_at: string;
          sent_at: string | null;
          snooze_count: number;
          status: string;
          telegram_message_id: number | null;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          attempts?: number;
          claim_token?: string | null;
          due_at: string;
          id?: string;
          lane_id?: string | null;
          lease_until?: string | null;
          occurrence?: string | null;
          payload?: NonNullable<Json>;
          queue_item_id?: string | null;
          retry_at?: string | null;
          send_at: string;
          sent_at?: string | null;
          snooze_count?: number;
          status?: string;
          telegram_message_id?: number | null;
          type: string;
        };
        Update: {
          account_id?: string;
          attempts?: number;
          claim_token?: string | null;
          due_at?: string;
          id?: string;
          lane_id?: string | null;
          lease_until?: string | null;
          occurrence?: string | null;
          payload?: NonNullable<Json>;
          queue_item_id?: string | null;
          retry_at?: string | null;
          send_at?: string;
          sent_at?: string | null;
          snooze_count?: number;
          status?: string;
          telegram_message_id?: number | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_lane_id_fkey";
            columns: ["lane_id"];
            isOneToOne: false;
            referencedRelation: "lanes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_queue_item_id_fkey";
            columns: ["queue_item_id"];
            isOneToOne: false;
            referencedRelation: "queue_items";
            referencedColumns: ["id"];
          },
        ];
      };
      telegram_callbacks: {
        Row: {
          callback_id: string;
          chat_id: number;
          edited: boolean;
          message_id: number;
          result: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          callback_id: string;
          chat_id: number;
          edited?: boolean;
          message_id: number;
          result: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          callback_id?: string;
          chat_id?: number;
          edited?: boolean;
          message_id?: number;
          result?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "telegram_callbacks_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      telegram_import_attempts: {
        Row: {
          attempted_at: string;
          chat_id: number;
          message_id: number;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          chat_id: number;
          message_id: number;
        };
        Update: {
          attempted_at?: string;
          chat_id?: number;
          message_id?: number;
        };
        Relationships: [];
      };
      telegram_import_messages: {
        Row: {
          chat_id: number;
          expired_edit: boolean;
          expires_at: string;
          id: string;
          message_id: number | null;
          raw_text: string | null;
          result: Json | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chat_id: number;
          expired_edit?: boolean;
          expires_at?: string;
          id?: string;
          message_id?: number | null;
          raw_text?: string | null;
          result?: Json | null;
          user_id: string;
        };
        Update: {
          chat_id?: number;
          expired_edit?: boolean;
          expires_at?: string;
          id?: string;
          message_id?: number | null;
          raw_text?: string | null;
          result?: Json | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "telegram_import_messages_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_queue_item: {
        Args: {
          p_cost: number;
          p_duration_sec: number;
          p_item_id: number;
          p_lane_id: string;
          p_max_copies: number;
          p_resource: string;
          p_target_level: number;
        };
        Returns: string;
      };
      apply_import: {
        Args: {
          p_builder_count: number;
          p_exported_at: string;
          p_lanes: Json;
          p_raw: Json;
          p_tag: string;
          p_th_level: number;
        };
        Returns: {
          account_id: string;
          created: boolean;
        }[];
      };
      apply_telegram_button: {
        Args: {
          p_action: string;
          p_callback: string;
          p_chat: number;
          p_message: number;
          p_reminder: string;
        };
        Returns: Json;
      };
      claim_coc_profile_refresh: { Args: { p_now: string; p_tag: string }; Returns: boolean };
      claim_coc_verification: { Args: { p_user: string }; Returns: boolean };
      claim_telegram_reminder: {
        Args: { p_user?: string };
        Returns: {
          account_id: string;
          attempts: number;
          claim_token: string | null;
          due_at: string;
          id: string;
          lane_id: string | null;
          lease_until: string | null;
          occurrence: string | null;
          payload: NonNullable<Json>;
          queue_item_id: string | null;
          retry_at: string | null;
          send_at: string;
          sent_at: string | null;
          snooze_count: number;
          status: string;
          telegram_message_id: number | null;
          type: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "reminders";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      commit_village_import: {
        Args: {
          p_at: string;
          p_chat: number;
          p_confirmed: boolean;
          p_count: number;
          p_lanes: Json;
          p_raw: Json;
          p_reminders: Json;
          p_revisions: Json;
          p_settings: Json;
          p_source: string;
          p_started: string[];
          p_tag: string;
          p_th: number;
          p_user: string;
        };
        Returns: Json;
      };
      consume_telegram_link: { Args: { p_chat: number; p_token: string }; Returns: boolean };
      disconnect_telegram: { Args: Record<PropertyKey, never>; Returns: undefined };
      issue_telegram_link: { Args: Record<PropertyKey, never>; Returns: string };
      lane_in_account: { Args: { p_account_id: string; p_lane_id: string }; Returns: boolean };
      owns_account: { Args: { p_account_id: string }; Returns: boolean };
      owns_lane: { Args: { p_lane_id: string }; Returns: boolean };
      queue_item_in_account: {
        Args: { p_account_id: string; p_queue_item_id: string };
        Returns: boolean;
      };
      read_coc_cached_profile: { Args: { p_tag: string }; Returns: Json };
      reconcile_import: {
        Args: {
          p_at: string;
          p_count: number;
          p_lanes: Json;
          p_raw: Json;
          p_snapshot: Json;
          p_started: string[];
          p_tag: string;
          p_th: number;
        };
        Returns: {
          account_id: string;
          created: boolean;
          outcome: string;
        }[];
      };
      reorder_queue: { Args: { p_ids: string[]; p_lane_id: string }; Returns: undefined };
      replace_lane_reminders: {
        Args: { p_lane: string; p_revision: number; p_rows: Json };
        Returns: boolean;
      };
      replace_unclaimed_reminders: {
        Args: { p_lane: string; p_revision: number; p_rows: Json };
        Returns: boolean;
      };
      reserve_telegram_import: {
        Args: { p_chat: number; p_message: number; p_user: string };
        Returns: string;
      };
      save_blacksmith_plan: {
        Args: {
          p_account_id: string;
          p_balances: Json;
          p_expected_export: string;
          p_expected_revision: number;
          p_priorities: Json;
        };
        Returns: number;
      };
      set_builder_count: { Args: { p_account_id: string; p_count: number }; Returns: undefined };
      telegram_delivery_context: {
        Args: { p_id: string; p_token: string };
        Returns: {
          chat_id: number;
          multi: boolean;
          nickname: string;
          timezone: string;
        }[];
      };
      toggle_telegram_quiet: { Args: { p_chat: number }; Returns: boolean };
      undo_village_import: {
        Args: { p_chat: number; p_snapshot: string; p_user: string };
        Returns: boolean;
      };
      village_import_state: { Args: { p_account: string }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
