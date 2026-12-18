export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_products: {
        Row: {
          account_id: string
          activated_on: string | null
          active_30d: boolean
          id: string
          monthly_tpv: number
          product: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          activated_on?: string | null
          active_30d?: boolean
          id?: string
          monthly_tpv?: number
          product: string
          workspace_id?: string
        }
        Update: {
          account_id?: string
          activated_on?: string | null
          active_30d?: boolean
          id?: string
          monthly_tpv?: number
          product?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_products_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_products_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      accounts: {
        Row: {
          annual_revenue: number
          churn_reason: string | null
          churned_on: string | null
          contract_start: string | null
          country: string
          created_at: string
          id: string
          language: string
          mcc: string | null
          name: string
          notes: string
          notes_fr: string | null
          owner_id: string | null
          parent_id: string | null
          plan: string
          renewal_date: string | null
          sector: string
          segment: string
          stage: string
          value_review_on: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          annual_revenue?: number
          churn_reason?: string | null
          churned_on?: string | null
          contract_start?: string | null
          country?: string
          created_at?: string
          id?: string
          language?: string
          mcc?: string | null
          name: string
          notes?: string
          notes_fr?: string | null
          owner_id?: string | null
          parent_id?: string | null
          plan?: string
          renewal_date?: string | null
          sector?: string
          segment?: string
          stage?: string
          value_review_on?: string | null
          workspace_id?: string
        }
        Update: {
          annual_revenue?: number
          churn_reason?: string | null
          churned_on?: string | null
          contract_start?: string | null
          country?: string
          created_at?: string
          id?: string
          language?: string
          mcc?: string | null
          name?: string
          notes?: string
          notes_fr?: string | null
          owner_id?: string | null
          parent_id?: string | null
          plan?: string
          renewal_date?: string | null
          sector?: string
          segment?: string
          stage?: string
          value_review_on?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          account_id: string
          author_id: string | null
          id: string
          occurred_on: string
          outcome: string
          outcome_fr: string | null
          summary: string
          summary_fr: string | null
          type: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          author_id?: string | null
          id?: string
          occurred_on?: string
          outcome?: string
          outcome_fr?: string | null
          summary?: string
          summary_fr?: string | null
          type: string
          workspace_id?: string
        }
        Update: {
          account_id?: string
          author_id?: string | null
          id?: string
          occurred_on?: string
          outcome?: string
          outcome_fr?: string | null
          summary?: string
          summary_fr?: string | null
          type?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_states: {
        Row: {
          account_id: string
          id: string
          note: string
          note_fr: string | null
          snoozed_until: string | null
          status: string
          type: string
          updated_at: string
          updated_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          id?: string
          note?: string
          note_fr?: string | null
          snoozed_until?: string | null
          status: string
          type: string
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          id?: string
          note?: string
          note_fr?: string | null
          snoozed_until?: string | null
          status?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_states_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_states_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      allowed_emails: {
        Row: {
          email: string
          email_error: string | null
          email_sent: boolean
          invited_at: string
          invited_by: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          setup_token: string
        }
        ComputedFields: never
        Insert: {
          email: string
          email_error?: string | null
          email_sent?: boolean
          invited_at?: string
          invited_by?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          setup_token?: string
        }
        Update: {
          email?: string
          email_error?: string | null
          email_sent?: boolean
          invited_at?: string
          invited_by?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          setup_token?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          account_id: string | null
          action: string
          changed_at: string
          changed_by: string | null
          changes: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          action: string
          changed_at?: string
          changed_by?: string | null
          changes?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: number
          workspace_id: string
        }
        Update: {
          account_id?: string | null
          action?: string
          changed_at?: string
          changed_by?: string | null
          changes?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      complaints: {
        Row: {
          account_id: string
          category: string
          channel: string
          created_at: string
          created_by: string | null
          id: string
          opened_on: string
          outcome: string
          outcome_fr: string | null
          redress_eur: number
          resolved_on: string | null
          status: string
          summary: string
          summary_fr: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          category: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          opened_on?: string
          outcome?: string
          outcome_fr?: string | null
          redress_eur?: number
          resolved_on?: string | null
          status?: string
          summary?: string
          summary_fr?: string | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          category?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          opened_on?: string
          outcome?: string
          outcome_fr?: string | null
          redress_eur?: number
          resolved_on?: string | null
          status?: string
          summary?: string
          summary_fr?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "complaints_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "complaints_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          account_id: string
          email: string
          id: string
          is_decision_maker: boolean
          is_owner: boolean
          name: string
          role: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          email?: string
          id?: string
          is_decision_maker?: boolean
          is_owner?: boolean
          name: string
          role?: string
          workspace_id?: string
        }
        Update: {
          account_id?: string
          email?: string
          id?: string
          is_decision_maker?: boolean
          is_owner?: boolean
          name?: string
          role?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          title: string | null
          user_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          title?: string | null
          user_id?: string | null
          workspace_id?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          title?: string | null
          user_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_runs: {
        Row: {
          account_id: string
          id: string
          name: string
          name_fr: string | null
          started_by: string | null
          started_on: string
          status: string
          template_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          id?: string
          name: string
          name_fr?: string | null
          started_by?: string | null
          started_on?: string
          status?: string
          template_id?: string | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          id?: string
          name?: string
          name_fr?: string | null
          started_by?: string | null
          started_on?: string
          status?: string
          template_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playbook_runs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playbook_runs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "playbook_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playbook_runs_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      playbook_templates: {
        Row: {
          description: string
          description_fr: string | null
          id: string
          key: string
          name: string
          name_fr: string | null
          steps: NonNullable<Json>
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string
          description_fr?: string | null
          id?: string
          key?: string
          name: string
          name_fr?: string | null
          steps?: NonNullable<Json>
          workspace_id?: string
        }
        Update: {
          description?: string
          description_fr?: string | null
          id?: string
          key?: string
          name?: string
          name_fr?: string | null
          steps?: NonNullable<Json>
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "playbook_templates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_outcomes: {
        Row: {
          account_id: string
          churn_reason: string | null
          id: string
          new_revenue: number
          outcome: string
          previous_revenue: number
          recorded_by: string | null
          recorded_on: string
          renewal_date: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          churn_reason?: string | null
          id?: string
          new_revenue?: number
          outcome: string
          previous_revenue?: number
          recorded_by?: string | null
          recorded_on?: string
          renewal_date?: string | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          churn_reason?: string | null
          id?: string
          new_revenue?: number
          outcome?: string
          previous_revenue?: number
          recorded_by?: string | null
          recorded_on?: string
          renewal_date?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_outcomes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_outcomes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      score_history: {
        Row: {
          account_id: string
          day: string
          score: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          day: string
          score: number
          workspace_id?: string
        }
        Update: {
          account_id?: string
          day?: string
          score?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_history_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_history_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          expansion_rules: NonNullable<Json>
          health_weights: NonNullable<Json>
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          expansion_rules: NonNullable<Json>
          health_weights: NonNullable<Json>
          workspace_id: string
        }
        Update: {
          expansion_rules?: NonNullable<Json>
          health_weights?: NonNullable<Json>
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      signal_history: {
        Row: {
          account_id: string
          as_of: string
          billing_status: string
          chargeback_rate: number
          complaints: number
          csat: number | null
          logins_per_week: number
          nps: number | null
          tickets_escalated: number
          tickets_opened: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          as_of: string
          billing_status?: string
          chargeback_rate?: number
          complaints?: number
          csat?: number | null
          logins_per_week?: number
          nps?: number | null
          tickets_escalated?: number
          tickets_opened?: number
          workspace_id?: string
        }
        Update: {
          account_id?: string
          as_of?: string
          billing_status?: string
          chargeback_rate?: number
          complaints?: number
          csat?: number | null
          logins_per_week?: number
          nps?: number | null
          tickets_escalated?: number
          tickets_opened?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signal_history_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signal_history_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      signals: {
        Row: {
          account_id: string
          as_of: string
          billing_status: string
          chargeback_rate: number
          complaints: number
          csat: number | null
          last_contact: string | null
          last_login: string | null
          logins_per_week: number
          main_contact_left: boolean
          nps: number | null
          tickets_escalated: number
          tickets_opened: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          as_of?: string
          billing_status?: string
          chargeback_rate?: number
          complaints?: number
          csat?: number | null
          last_contact?: string | null
          last_login?: string | null
          logins_per_week?: number
          main_contact_left?: boolean
          nps?: number | null
          tickets_escalated?: number
          tickets_opened?: number
          workspace_id?: string
        }
        Update: {
          account_id?: string
          as_of?: string
          billing_status?: string
          chargeback_rate?: number
          complaints?: number
          csat?: number | null
          last_contact?: string | null
          last_login?: string | null
          logins_per_week?: number
          main_contact_left?: boolean
          nps?: number | null
          tickets_escalated?: number
          tickets_opened?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signals_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      success_goals: {
        Row: {
          account_id: string
          agreed_on: string | null
          created_at: string
          created_by: string | null
          due_on: string | null
          goal: string
          id: string
          metric: string
          source: string
          status: string
          target: number | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          agreed_on?: string | null
          created_at?: string
          created_by?: string | null
          due_on?: string | null
          goal: string
          id?: string
          metric?: string
          source?: string
          status?: string
          target?: number | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          agreed_on?: string | null
          created_at?: string
          created_by?: string | null
          due_on?: string | null
          goal?: string
          id?: string
          metric?: string
          source?: string
          status?: string
          target?: number | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "success_goals_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "success_goals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          account_id: string
          done_at: string | null
          due_date: string
          id: string
          owner_id: string | null
          run_id: string | null
          title: string
          title_fr: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          done_at?: string | null
          due_date: string
          id?: string
          owner_id?: string | null
          run_id?: string | null
          title: string
          title_fr?: string | null
          workspace_id?: string
        }
        Update: {
          account_id?: string
          done_at?: string | null
          due_date?: string
          id?: string
          owner_id?: string | null
          run_id?: string | null
          title?: string
          title_fr?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "playbook_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tpv_monthly: {
        Row: {
          account_id: string
          id: string
          month: string
          tpv: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          id?: string
          month: string
          tpv?: number
          workspace_id?: string
        }
        Update: {
          account_id?: string
          id?: string
          month?: string
          tpv?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tpv_monthly_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tpv_monthly_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      workspaces: {
        Row: {
          demo_anchor: string | null
          id: string
          is_demo: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          demo_anchor?: string | null
          id: string
          is_demo?: boolean
          name: string
        }
        Update: {
          demo_anchor?: string | null
          id?: string
          is_demo?: boolean
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit_account: { Args: { _account_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "owner" | "csm" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "csm", "viewer"],
    },
  },
} as const
