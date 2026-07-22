/**
 * Tipos de la base de datos — espejo manual de supabase/migrations.
 *
 * Cuando el proyecto Supabase esté vinculado, regenerar con:
 *   supabase gen types typescript --linked > src/types/database.types.ts
 * (la forma es compatible; este archivo existe para no bloquear el desarrollo
 * tipado antes de aprovisionar el proyecto).
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      universities: {
        Row: {
          id: string
          name: string
          short_name: string
          lat: number
          lng: number
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          short_name: string
          lat: number
          lng: number
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          short_name?: string
          lat?: number
          lng?: number
          created_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          role: Database['public']['Enums']['user_role'] | null
          full_name: string
          avatar_url: string | null
          university_id: string | null
          is_admin: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          role?: Database['public']['Enums']['user_role'] | null
          full_name?: string
          avatar_url?: string | null
          university_id?: string | null
          is_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          role?: Database['public']['Enums']['user_role'] | null
          full_name?: string
          avatar_url?: string | null
          university_id?: string | null
          is_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          id: string
          landlord_id: string
          title: string
          description: string
          property_type: Database['public']['Enums']['property_type']
          price_cop: number
          deposit_cop: number | null
          locality: string
          neighborhood: string
          address_private: string
          unit_details: string | null
          contact_phone: string | null
          services_other: string | null
          review_note: string | null
          lat: number
          lng: number
          amenities: Json
          rules: Json
          services_included: Json
          available_from: string
          status: Database['public']['Enums']['property_status']
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          landlord_id: string
          title: string
          description: string
          property_type: Database['public']['Enums']['property_type']
          price_cop: number
          deposit_cop?: number | null
          locality: string
          neighborhood: string
          address_private: string
          unit_details?: string | null
          contact_phone?: string | null
          services_other?: string | null
          review_note?: string | null
          lat: number
          lng: number
          amenities?: Json
          rules?: Json
          services_included?: Json
          available_from?: string
          status?: Database['public']['Enums']['property_status']
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          landlord_id?: string
          title?: string
          description?: string
          property_type?: Database['public']['Enums']['property_type']
          price_cop?: number
          deposit_cop?: number | null
          locality?: string
          neighborhood?: string
          address_private?: string
          unit_details?: string | null
          contact_phone?: string | null
          services_other?: string | null
          review_note?: string | null
          lat?: number
          lng?: number
          amenities?: Json
          rules?: Json
          services_included?: Json
          available_from?: string
          status?: Database['public']['Enums']['property_status']
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      property_photos: {
        Row: {
          id: string
          property_id: string
          storage_path: string
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          property_id: string
          storage_path: string
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          property_id?: string
          storage_path?: string
          position?: number
          created_at?: string
        }
        Relationships: []
      }
      favorites: {
        Row: {
          student_id: string
          property_id: string
          created_at: string
        }
        Insert: {
          student_id: string
          property_id: string
          created_at?: string
        }
        Update: {
          student_id?: string
          property_id?: string
          created_at?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          id: string
          property_id: string
          student_id: string
          landlord_id: string
          status: Database['public']['Enums']['conversation_status']
          last_message_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          property_id: string
          student_id: string
          /** Lo fija el trigger desde la propiedad; opcional en el insert */
          landlord_id?: string
          status?: Database['public']['Enums']['conversation_status']
          last_message_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          property_id?: string
          student_id?: string
          landlord_id?: string
          status?: Database['public']['Enums']['conversation_status']
          last_message_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          id: string
          conversation_id: string
          sender_id: string
          content: string
          flagged: boolean
          flag_reason: string | null
          created_at: string
        }
        Insert: {
          id?: string
          conversation_id: string
          sender_id: string
          content: string
          flagged?: boolean
          flag_reason?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          conversation_id?: string
          sender_id?: string
          content?: string
          flagged?: boolean
          flag_reason?: string | null
          created_at?: string
        }
        Relationships: []
      }
      contracts: {
        Row: {
          id: string
          property_id: string
          landlord_id: string
          student_id: string
          conversation_id: string
          monthly_rent_cop: number
          duration_months: number
          start_date: string
          status: Database['public']['Enums']['contract_status']
          /** Columna generada: 6 meses → 0.5 × canon; 12 meses → 1.0 × canon */
          commission_cop: number
          responded_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          property_id: string
          landlord_id: string
          student_id: string
          conversation_id: string
          monthly_rent_cop: number
          duration_months: number
          start_date: string
          status?: Database['public']['Enums']['contract_status']
          responded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          property_id?: string
          landlord_id?: string
          student_id?: string
          conversation_id?: string
          monthly_rent_cop?: number
          duration_months?: number
          start_date?: string
          status?: Database['public']['Enums']['contract_status']
          responded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      moderation_log: {
        Row: {
          id: string
          user_id: string
          conversation_id: string | null
          original_content: string
          detected_patterns: string[]
          created_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      admin_docs: {
        Row: {
          key: string
          html: string
          updated_at: string
        }
        Insert: {
          key: string
          html: string
          updated_at?: string
        }
        Update: {
          key?: string
          html?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      profiles_public: {
        Row: {
          id: string
          full_name: string
          role: Database['public']['Enums']['user_role'] | null
          avatar_url: string | null
        }
        Relationships: []
      }
      properties_public: {
        Row: {
          id: string
          landlord_id: string
          title: string
          description: string
          property_type: Database['public']['Enums']['property_type']
          price_cop: number
          deposit_cop: number | null
          locality: string
          neighborhood: string
          lat_approx: number
          lng_approx: number
          amenities: Json
          rules: Json
          services_included: Json
          available_from: string
          created_at: string
        }
        Relationships: []
      }
    }
    Functions: {
      haversine_km: {
        Args: { lat1: number; lng1: number; lat2: number; lng2: number }
        Returns: number
      }
      detect_contact_leak: {
        Args: { p_content: string }
        Returns: string[]
      }
      is_admin: {
        Args: { p_uid?: string }
        Returns: boolean
      }
      conversation_property_cards: {
        Args: { p_conversation_ids: string[] }
        Returns: {
          conversation_id: string
          property_id: string
          title: string
          price_cop: number
          property_type: Database['public']['Enums']['property_type']
          property_status: Database['public']['Enums']['property_status']
          cover_path: string | null
        }[]
      }
      search_properties: {
        Args: {
          p_min_price?: number | null
          p_max_price?: number | null
          p_localities?: string[] | null
          p_types?: Database['public']['Enums']['property_type'][] | null
          p_university_id?: string | null
          p_radius_km?: number
          p_available_before?: string | null
          p_amenities?: string[] | null
        }
        Returns: {
          id: string
          landlord_id: string
          title: string
          description: string
          property_type: Database['public']['Enums']['property_type']
          price_cop: number
          deposit_cop: number | null
          locality: string
          neighborhood: string
          lat_approx: number
          lng_approx: number
          amenities: Json
          rules: Json
          services_included: Json
          available_from: string
          created_at: string
          distance_km: number | null
        }[]
      }
    }
    Enums: {
      user_role: 'landlord' | 'student'
      property_type: 'habitacion' | 'apartaestudio' | 'apartamento'
      property_status: 'draft' | 'in_review' | 'active' | 'paused' | 'rented'
      conversation_status: 'active' | 'archived'
      contract_status:
        | 'proposed'
        | 'accepted'
        | 'rejected'
        | 'pending_payment'
        | 'active'
        | 'completed'
        | 'cancelled'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
