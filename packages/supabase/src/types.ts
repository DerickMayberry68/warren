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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      booking_assignments: {
        Row: {
          booking_id: string
          staff_id: string
        }
        Insert: {
          booking_id: string
          staff_id: string
        }
        Update: {
          booking_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_assignments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          created_at: string
          end_at: string | null
          end_day: string | null
          id: string
          instructions: string
          job_id: string
          kind: string
          lead_id: string
          location: string
          start_at: string | null
          start_day: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_at?: string | null
          end_day?: string | null
          id?: string
          instructions?: string
          job_id: string
          kind: string
          lead_id: string
          location?: string
          start_at?: string | null
          start_day?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_at?: string | null
          end_day?: string | null
          id?: string
          instructions?: string
          job_id?: string
          kind?: string
          lead_id?: string
          location?: string
          start_at?: string | null
          start_day?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          phone: string | null
          service: string
          source: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          service?: string
          source?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          service?: string
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          blocker: string
          completed_at: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string
          due_date: string | null
          equipment: string
          geo_lat: number | null
          geo_lng: number | null
          geo_location: string | null
          id: string
          instructions: string
          job_number: number
          location: string
          priority: string
          source: string
          status: string
          title: string
          updated_at: string
          work_site: string
        }
        Insert: {
          blocker?: string
          completed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name: string
          customer_phone?: string
          due_date?: string | null
          equipment?: string
          geo_lat?: number | null
          geo_lng?: number | null
          geo_location?: string | null
          id?: string
          instructions?: string
          job_number?: never
          location?: string
          priority?: string
          source?: string
          status?: string
          title: string
          updated_at?: string
          work_site?: string
        }
        Update: {
          blocker?: string
          completed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          due_date?: string | null
          equipment?: string
          geo_lat?: number | null
          geo_lng?: number | null
          geo_location?: string | null
          id?: string
          instructions?: string
          job_number?: never
          location?: string
          priority?: string
          source?: string
          status?: string
          title?: string
          updated_at?: string
          work_site?: string
        }
        Relationships: []
      }
      scheduling_settings: {
        Row: { daily_job_limit: number; id: boolean; updated_at: string }
        Insert: { daily_job_limit?: number; id?: boolean; updated_at?: string }
        Update: { daily_job_limit?: number; id?: boolean; updated_at?: string }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      save_booking: {
        // These SQL arguments intentionally accept NULL; the generator cannot infer argument nullability.
        Args: {
          p_day: string | null
          p_end: string | null
          p_id: string | null
          p_instructions: string
          p_job: string
          p_kind: string
          p_last_day: string | null
          p_lead: string
          p_location: string
          p_override?: boolean
          p_staff: string[]
          p_start: string | null
        }
        Returns: string
      }
      schedule_job: {
        // NULL-able arguments, as with save_booking.
        Args: {
          p_day: string | null
          p_end: string | null
          p_instructions: string
          p_job: string
          p_kind: string
          p_location: string
          p_override?: boolean
          p_replace?: string[]
          p_staff: string
          p_start: string | null
        }
        Returns: string
      }
      submit_service_request: {
        Args: {
          p_address: string
          p_details: string
          p_email: string
          p_equipment: string
          p_name: string
          p_phone: string
          p_service: string
          p_where: string
        }
        Returns: number
      }
      staff_day_jobs: {
        Args: { p_day: string; p_staff: string }
        Returns: {
          booking_id: string
          customer_name: string
          end_at: string | null
          job_id: string
          job_number: number
          kind: string
          start_at: string | null
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
