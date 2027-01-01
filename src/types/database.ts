export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      action_rate_hits: {
        Row: {
          bucket: string;
          created_at: string;
          id: number;
          key: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          created_at?: string;
          id?: never;
          key: string;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          id?: never;
          key?: string;
        };
        Relationships: [];
      };
      admin_users: {
        Row: {
          granted_at: string;
          note: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          note?: string | null;
          user_id: string;
        };
        Update: {
          granted_at?: string;
          note?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          anonymous_id: string | null;
          event_name: string;
          id: string;
          occurred_at: string;
          properties: NonNullable<Json>;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          anonymous_id?: string | null;
          event_name: string;
          id?: string;
          occurred_at?: string;
          properties?: NonNullable<Json>;
          user_id?: string | null;
        };
        Update: {
          anonymous_id?: string | null;
          event_name?: string;
          id?: string;
          occurred_at?: string;
          properties?: NonNullable<Json>;
          user_id?: string | null;
        };
        Relationships: [];
      };
      assets: {
        Row: {
          block_reason: Database["public"]["Enums"]["asset_block_reason"] | null;
          bucket: string;
          category: Database["public"]["Enums"]["asset_category"];
          created_at: string;
          id: string;
          mime_type: string;
          object_key: string;
          original_filename: string;
          owner_id: string;
          received_at: string | null;
          scan_attempts: number;
          scan_claimed_until: string | null;
          scanned_at: string | null;
          security_status: Database["public"]["Enums"]["asset_security_status"];
          size_bytes: number;
          storage_provider: string;
          visibility: Database["public"]["Enums"]["asset_visibility"];
        };
        ComputedFields: never;
        Insert: {
          block_reason?: Database["public"]["Enums"]["asset_block_reason"] | null;
          bucket: string;
          category: Database["public"]["Enums"]["asset_category"];
          created_at?: string;
          id?: string;
          mime_type: string;
          object_key: string;
          original_filename: string;
          owner_id: string;
          received_at?: string | null;
          scan_attempts?: number;
          scan_claimed_until?: string | null;
          scanned_at?: string | null;
          security_status?: Database["public"]["Enums"]["asset_security_status"];
          size_bytes: number;
          storage_provider?: string;
          visibility: Database["public"]["Enums"]["asset_visibility"];
        };
        Update: {
          block_reason?: Database["public"]["Enums"]["asset_block_reason"] | null;
          bucket?: string;
          category?: Database["public"]["Enums"]["asset_category"];
          created_at?: string;
          id?: string;
          mime_type?: string;
          object_key?: string;
          original_filename?: string;
          owner_id?: string;
          received_at?: string | null;
          scan_attempts?: number;
          scan_claimed_until?: string | null;
          scanned_at?: string | null;
          security_status?: Database["public"]["Enums"]["asset_security_status"];
          size_bytes?: number;
          storage_provider?: string;
          visibility?: Database["public"]["Enums"]["asset_visibility"];
        };
        Relationships: [];
      };
      audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          entity_id: string;
          entity_type: string;
          id: string;
          metadata: NonNullable<Json>;
          new_state: string | null;
          occurred_at: string;
          previous_state: string | null;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_role: Database["public"]["Enums"]["audit_actor_role"];
          entity_id: string;
          entity_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
          new_state?: string | null;
          occurred_at?: string;
          previous_state?: string | null;
          reason?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_role?: Database["public"]["Enums"]["audit_actor_role"];
          entity_id?: string;
          entity_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          new_state?: string | null;
          occurred_at?: string;
          previous_state?: string | null;
          reason?: string | null;
        };
        Relationships: [];
      };
      brief_question_choices: {
        Row: {
          display_order: number;
          id: string;
          label: string;
          question_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          display_order?: number;
          id?: string;
          label: string;
          question_id: string;
          service_id: string;
        };
        Update: {
          display_order?: number;
          id?: string;
          label?: string;
          question_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brief_question_choices_service_id_question_id_fkey";
            columns: ["service_id", "question_id"];
            isOneToOne: false;
            referencedRelation: "brief_questions";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      brief_questions: {
        Row: {
          allow_multiple: boolean;
          condition_equals: string | null;
          condition_source_question_id: string | null;
          description: string | null;
          display_order: number;
          guidance: string | null;
          id: string;
          label: string;
          required: boolean;
          section_id: string;
          service_id: string;
          type: Database["public"]["Enums"]["brief_question_type"];
        };
        ComputedFields: never;
        Insert: {
          allow_multiple?: boolean;
          condition_equals?: string | null;
          condition_source_question_id?: string | null;
          description?: string | null;
          display_order?: number;
          guidance?: string | null;
          id?: string;
          label: string;
          required?: boolean;
          section_id: string;
          service_id: string;
          type: Database["public"]["Enums"]["brief_question_type"];
        };
        Update: {
          allow_multiple?: boolean;
          condition_equals?: string | null;
          condition_source_question_id?: string | null;
          description?: string | null;
          display_order?: number;
          guidance?: string | null;
          id?: string;
          label?: string;
          required?: boolean;
          section_id?: string;
          service_id?: string;
          type?: Database["public"]["Enums"]["brief_question_type"];
        };
        Relationships: [
          {
            foreignKeyName: "brief_questions_service_id_condition_source_question_id_fkey";
            columns: ["service_id", "condition_source_question_id"];
            isOneToOne: false;
            referencedRelation: "brief_questions";
            referencedColumns: ["service_id", "id"];
          },
          {
            foreignKeyName: "brief_questions_service_id_section_id_fkey";
            columns: ["service_id", "section_id"];
            isOneToOne: false;
            referencedRelation: "brief_sections";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      brief_sections: {
        Row: {
          display_order: number;
          id: string;
          intro: string | null;
          service_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          display_order?: number;
          id?: string;
          intro?: string | null;
          service_id: string;
          title: string;
        };
        Update: {
          display_order?: number;
          id?: string;
          intro?: string | null;
          service_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brief_sections_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      brief_visual_examples: {
        Row: {
          description: string | null;
          display_order: number;
          id: string;
          image_asset_id: string | null;
          label: string | null;
          question_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          display_order?: number;
          id?: string;
          image_asset_id?: string | null;
          label?: string | null;
          question_id: string;
          service_id: string;
        };
        Update: {
          description?: string | null;
          display_order?: number;
          id?: string;
          image_asset_id?: string | null;
          label?: string | null;
          question_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "brief_visual_examples_image_asset_id_fkey";
            columns: ["image_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "brief_visual_examples_service_id_question_id_fkey";
            columns: ["service_id", "question_id"];
            isOneToOne: false;
            referencedRelation: "brief_questions";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      capacity_prices: {
        Row: {
          amount_minor: number;
          effective_from: string;
          effective_until: string | null;
          id: string;
          market: Database["public"]["Enums"]["subscription_market"];
          published_service_limit: number;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          effective_from: string;
          effective_until?: string | null;
          id?: string;
          market: Database["public"]["Enums"]["subscription_market"];
          published_service_limit: number;
        };
        Update: {
          amount_minor?: number;
          effective_from?: string;
          effective_until?: string | null;
          id?: string;
          market?: Database["public"]["Enums"]["subscription_market"];
          published_service_limit?: number;
        };
        Relationships: [];
      };
      commercial_agreements: {
        Row: {
          agreed_at: string;
          agreed_price_minor: number;
          commitment_amount_minor: number | null;
          commitment_bps: number | null;
          currency: Database["public"]["Enums"]["currency"];
          id: string;
          proposal_id: string | null;
          request_id: string;
          scope: NonNullable<Json>;
          superseded_at: string | null;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        ComputedFields: never;
        Insert: {
          agreed_at?: string;
          agreed_price_minor: number;
          commitment_amount_minor?: number | null;
          commitment_bps?: number | null;
          currency: Database["public"]["Enums"]["currency"];
          id?: string;
          proposal_id?: string | null;
          request_id: string;
          scope: NonNullable<Json>;
          superseded_at?: string | null;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        Update: {
          agreed_at?: string;
          agreed_price_minor?: number;
          commitment_amount_minor?: number | null;
          commitment_bps?: number | null;
          currency?: Database["public"]["Enums"]["currency"];
          id?: string;
          proposal_id?: string | null;
          request_id?: string;
          scope?: NonNullable<Json>;
          superseded_at?: string | null;
          turnaround_unit?: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_agreements_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_agreements_request_id_proposal_id_fkey";
            columns: ["request_id", "proposal_id"];
            isOneToOne: false;
            referencedRelation: "commercial_proposals";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      commercial_proposals: {
        Row: {
          charges: NonNullable<Json>;
          commitment_amount_minor: number | null;
          commitment_bps: number | null;
          created_at: string;
          currency: Database["public"]["Enums"]["currency"];
          discount: Json | null;
          id: string;
          kind: Database["public"]["Enums"]["proposal_kind"];
          note: string | null;
          proposed_by: string;
          request_id: string;
          responded_at: string | null;
          scope: NonNullable<Json>;
          status: Database["public"]["Enums"]["proposal_status"];
          subtotal_minor: number;
          total_minor: number;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
          valid_until: string | null;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          charges?: NonNullable<Json>;
          commitment_amount_minor?: number | null;
          commitment_bps?: number | null;
          created_at?: string;
          currency: Database["public"]["Enums"]["currency"];
          discount?: Json | null;
          id?: string;
          kind: Database["public"]["Enums"]["proposal_kind"];
          note?: string | null;
          proposed_by: string;
          request_id: string;
          responded_at?: string | null;
          scope: NonNullable<Json>;
          status?: Database["public"]["Enums"]["proposal_status"];
          subtotal_minor: number;
          total_minor: number;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
          valid_until?: string | null;
          version: number;
        };
        Update: {
          charges?: NonNullable<Json>;
          commitment_amount_minor?: number | null;
          commitment_bps?: number | null;
          created_at?: string;
          currency?: Database["public"]["Enums"]["currency"];
          discount?: Json | null;
          id?: string;
          kind?: Database["public"]["Enums"]["proposal_kind"];
          note?: string | null;
          proposed_by?: string;
          request_id?: string;
          responded_at?: string | null;
          scope?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["proposal_status"];
          subtotal_minor?: number;
          total_minor?: number;
          turnaround_unit?: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value?: number;
          valid_until?: string | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "commercial_proposals_proposed_by_fkey";
            columns: ["proposed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commercial_proposals_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      creative_commercial_defaults: {
        Row: {
          creative_id: string;
          default_commitment_bps: number | null;
          default_currency: Database["public"]["Enums"]["currency"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          creative_id: string;
          default_commitment_bps?: number | null;
          default_currency?: Database["public"]["Enums"]["currency"];
          updated_at?: string;
        };
        Update: {
          creative_id?: string;
          default_commitment_bps?: number | null;
          default_currency?: Database["public"]["Enums"]["currency"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creative_commercial_defaults_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: true;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      creative_disciplines: {
        Row: {
          creative_id: string;
          discipline: Database["public"]["Enums"]["discipline"];
        };
        ComputedFields: never;
        Insert: {
          creative_id: string;
          discipline: Database["public"]["Enums"]["discipline"];
        };
        Update: {
          creative_id?: string;
          discipline?: Database["public"]["Enums"]["discipline"];
        };
        Relationships: [
          {
            foreignKeyName: "creative_disciplines_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      creative_links: {
        Row: {
          creative_id: string;
          display_order: number;
          id: string;
          label: string | null;
          type: Database["public"]["Enums"]["creative_link_type"];
          url: string;
        };
        ComputedFields: never;
        Insert: {
          creative_id: string;
          display_order: number;
          id?: string;
          label?: string | null;
          type: Database["public"]["Enums"]["creative_link_type"];
          url: string;
        };
        Update: {
          creative_id?: string;
          display_order?: number;
          id?: string;
          label?: string | null;
          type?: Database["public"]["Enums"]["creative_link_type"];
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creative_links_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      creative_payment_methods: {
        Row: {
          active: boolean;
          created_at: string;
          creative_id: string;
          id: string;
          instructions: string;
          label: string;
          type: Database["public"]["Enums"]["payment_method_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          creative_id: string;
          id?: string;
          instructions: string;
          label: string;
          type: Database["public"]["Enums"]["payment_method_type"];
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          creative_id?: string;
          id?: string;
          instructions?: string;
          label?: string;
          type?: Database["public"]["Enums"]["payment_method_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creative_payment_methods_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      creative_profiles: {
        Row: {
          about: string | null;
          availability: Database["public"]["Enums"]["availability"];
          availability_note: string | null;
          avatar_asset_id: string | null;
          created_at: string;
          display_name: string;
          introduction: string;
          location: string | null;
          professional_title: string;
          selected_free_service_id: string | null;
          updated_at: string;
          user_id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          about?: string | null;
          availability?: Database["public"]["Enums"]["availability"];
          availability_note?: string | null;
          avatar_asset_id?: string | null;
          created_at?: string;
          display_name: string;
          introduction: string;
          location?: string | null;
          professional_title: string;
          selected_free_service_id?: string | null;
          updated_at?: string;
          user_id: string;
          username: string;
        };
        Update: {
          about?: string | null;
          availability?: Database["public"]["Enums"]["availability"];
          availability_note?: string | null;
          avatar_asset_id?: string | null;
          created_at?: string;
          display_name?: string;
          introduction?: string;
          location?: string | null;
          professional_title?: string;
          selected_free_service_id?: string | null;
          updated_at?: string;
          user_id?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creative_profiles_avatar_asset_id_fkey";
            columns: ["avatar_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "creative_profiles_free_service_fkey";
            columns: ["user_id", "selected_free_service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["creative_id", "id"];
          },
          {
            foreignKeyName: "creative_profiles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      creative_subscriptions: {
        Row: {
          billing_anchor_day: number | null;
          cancel_at_period_end: boolean;
          card_brand: string | null;
          card_expires: string | null;
          card_last4: string | null;
          created_at: string;
          creative_id: string;
          current_period_end: string | null;
          current_period_start: string | null;
          grace_reminded_at: string | null;
          id: string;
          market: Database["public"]["Enums"]["subscription_market"] | null;
          next_charge_at: string | null;
          past_due_since: string | null;
          paystack_customer_code: string | null;
          paystack_subscription_code: string | null;
          published_service_limit: number;
          renewal_attempts: number;
          scheduled_keep_service_ids: string[] | null;
          scheduled_service_limit: number | null;
          status: Database["public"]["Enums"]["subscription_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          billing_anchor_day?: number | null;
          cancel_at_period_end?: boolean;
          card_brand?: string | null;
          card_expires?: string | null;
          card_last4?: string | null;
          created_at?: string;
          creative_id: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          grace_reminded_at?: string | null;
          id?: string;
          market?: Database["public"]["Enums"]["subscription_market"] | null;
          next_charge_at?: string | null;
          past_due_since?: string | null;
          paystack_customer_code?: string | null;
          paystack_subscription_code?: string | null;
          published_service_limit?: number;
          renewal_attempts?: number;
          scheduled_keep_service_ids?: string[] | null;
          scheduled_service_limit?: number | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Update: {
          billing_anchor_day?: number | null;
          cancel_at_period_end?: boolean;
          card_brand?: string | null;
          card_expires?: string | null;
          card_last4?: string | null;
          created_at?: string;
          creative_id?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          grace_reminded_at?: string | null;
          id?: string;
          market?: Database["public"]["Enums"]["subscription_market"] | null;
          next_charge_at?: string | null;
          past_due_since?: string | null;
          paystack_customer_code?: string | null;
          paystack_subscription_code?: string | null;
          published_service_limit?: number;
          renewal_attempts?: number;
          scheduled_keep_service_ids?: string[] | null;
          scheduled_service_limit?: number | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "creative_subscriptions_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: true;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      draft_configurations: {
        Row: {
          answers: NonNullable<Json>;
          client_id: string;
          created_at: string;
          id: string;
          idempotency_key: string;
          selection: NonNullable<Json>;
          service_id: string;
          updated_at: string;
          validated_against_service_at: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          client_id: string;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          selection?: NonNullable<Json>;
          service_id: string;
          updated_at?: string;
          validated_against_service_at: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          client_id?: string;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          selection?: NonNullable<Json>;
          service_id?: string;
          updated_at?: string;
          validated_against_service_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "draft_configurations_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      email_delivery_jobs: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          idempotency_key: string;
          last_error: string | null;
          next_attempt_at: string;
          notification_id: string | null;
          payload: NonNullable<Json>;
          sent_at: string | null;
          status: Database["public"]["Enums"]["email_job_status"];
          template: string;
          to_email: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          last_error?: string | null;
          next_attempt_at?: string;
          notification_id?: string | null;
          payload?: NonNullable<Json>;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_job_status"];
          template: string;
          to_email: string;
          user_id?: string | null;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          notification_id?: string | null;
          payload?: NonNullable<Json>;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_job_status"];
          template?: string;
          to_email?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_delivery_jobs_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_delivery_jobs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      guest_starts: {
        Row: {
          created_at: string;
          id: number;
          ip: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          ip: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          ip?: string;
        };
        Relationships: [];
      };
      job_runs: {
        Row: {
          job: string;
          last_ok: boolean;
          last_ok_at: string | null;
          last_run_at: string;
        };
        ComputedFields: never;
        Insert: {
          job: string;
          last_ok: boolean;
          last_ok_at?: string | null;
          last_run_at: string;
        };
        Update: {
          job?: string;
          last_ok?: boolean;
          last_ok_at?: string | null;
          last_run_at?: string;
        };
        Relationships: [];
      };
      notification_email_preferences: {
        Row: {
          email_enabled: boolean;
          event_type: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          email_enabled: boolean;
          event_type: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          email_enabled?: boolean;
          event_type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_email_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string;
          created_at: string;
          entity_id: string;
          entity_type: Database["public"]["Enums"]["notification_entity"];
          href: string;
          id: string;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          entity_id: string;
          entity_type: Database["public"]["Enums"]["notification_entity"];
          href: string;
          id?: string;
          read_at?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          entity_id?: string;
          entity_type?: Database["public"]["Enums"]["notification_entity"];
          href?: string;
          id?: string;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      page_view_counts: {
        Row: {
          creative_id: string;
          day: string;
          service_id: string | null;
          views: number;
        };
        ComputedFields: never;
        Insert: {
          creative_id: string;
          day: string;
          service_id?: string | null;
          views?: number;
        };
        Update: {
          creative_id?: string;
          day?: string;
          service_id?: string | null;
          views?: number;
        };
        Relationships: [
          {
            foreignKeyName: "page_view_counts_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "page_view_counts_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      phone_verifications: {
        Row: {
          attempts_left: number;
          code_hash: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          ip: string | null;
          phone: string;
          provider_ref: string | null;
          state: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts_left: number;
          code_hash?: string | null;
          created_at?: string;
          expires_at: string;
          id?: string;
          ip?: string | null;
          phone: string;
          provider_ref?: string | null;
          state?: string;
          user_id: string;
        };
        Update: {
          attempts_left?: number;
          code_hash?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          ip?: string | null;
          phone?: string;
          provider_ref?: string | null;
          state?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "phone_verifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"];
          anonymised_at: string | null;
          avatar_asset_id: string | null;
          created_at: string;
          deletion_requested_at: string | null;
          email: string;
          email_verified_at: string | null;
          full_name: string;
          id: string;
          phone: string | null;
          phone_verified_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"];
          anonymised_at?: string | null;
          avatar_asset_id?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          email: string;
          email_verified_at?: string | null;
          full_name: string;
          id: string;
          phone?: string | null;
          phone_verified_at?: string | null;
          updated_at?: string;
        };
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"];
          anonymised_at?: string | null;
          avatar_asset_id?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          email?: string;
          email_verified_at?: string | null;
          full_name?: string;
          id?: string;
          phone?: string | null;
          phone_verified_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_avatar_asset_id_fkey";
            columns: ["avatar_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
        ];
      };
      project_payment_adjustments: {
        Row: {
          amount_minor: number;
          created_at: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id: string;
          reason: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          created_at?: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id?: string;
          reason: string;
          request_id: string;
        };
        Update: {
          amount_minor?: number;
          created_at?: string;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          id?: string;
          reason?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_payment_adjustments_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_payment_adjustments_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      project_payment_confirmations: {
        Row: {
          confirmed_amount_minor: number;
          confirmed_at: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          declaration_id: string | null;
          id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          confirmed_amount_minor: number;
          confirmed_at?: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          declaration_id?: string | null;
          id?: string;
          request_id: string;
        };
        Update: {
          confirmed_amount_minor?: number;
          confirmed_at?: string;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          declaration_id?: string | null;
          id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_payment_confirmations_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_payment_confirmations_request_id_declaration_id_fkey";
            columns: ["request_id", "declaration_id"];
            isOneToOne: false;
            referencedRelation: "project_payment_declarations";
            referencedColumns: ["request_id", "id"];
          },
          {
            foreignKeyName: "project_payment_confirmations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      project_payment_declarations: {
        Row: {
          client_id: string;
          currency: Database["public"]["Enums"]["currency"];
          declared_amount_minor: number;
          declared_at: string;
          evidence_asset_id: string | null;
          id: string;
          paid_on: string;
          payment_method_id: string;
          payment_method_label: string;
          payment_method_type: Database["public"]["Enums"]["payment_method_type"];
          reference: string | null;
          request_id: string;
          resolution: Database["public"]["Enums"]["declaration_resolution"];
          resolution_note: string | null;
          resolved_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          currency: Database["public"]["Enums"]["currency"];
          declared_amount_minor: number;
          declared_at?: string;
          evidence_asset_id?: string | null;
          id?: string;
          paid_on: string;
          payment_method_id: string;
          payment_method_label: string;
          payment_method_type: Database["public"]["Enums"]["payment_method_type"];
          reference?: string | null;
          request_id: string;
          resolution?: Database["public"]["Enums"]["declaration_resolution"];
          resolution_note?: string | null;
          resolved_at?: string | null;
        };
        Update: {
          client_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          declared_amount_minor?: number;
          declared_at?: string;
          evidence_asset_id?: string | null;
          id?: string;
          paid_on?: string;
          payment_method_id?: string;
          payment_method_label?: string;
          payment_method_type?: Database["public"]["Enums"]["payment_method_type"];
          reference?: string | null;
          request_id?: string;
          resolution?: Database["public"]["Enums"]["declaration_resolution"];
          resolution_note?: string | null;
          resolved_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "project_payment_declarations_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_payment_declarations_evidence_fkey";
            columns: ["evidence_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_payment_declarations_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          agreed_turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          agreed_turnaround_value: number;
          agreement_id: string;
          client_id: string;
          completed_at: string | null;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id: string;
          outstanding_balance_minor: number;
          project_total_minor: number;
          request_id: string;
          required_commitment_minor: number | null;
          started_at: string;
          status: Database["public"]["Enums"]["project_status"];
          title: string;
          total_confirmed_minor: number;
        };
        ComputedFields: never;
        Insert: {
          agreed_turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          agreed_turnaround_value: number;
          agreement_id: string;
          client_id: string;
          completed_at?: string | null;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id?: string;
          outstanding_balance_minor: number;
          project_total_minor: number;
          request_id: string;
          required_commitment_minor?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["project_status"];
          title: string;
          total_confirmed_minor: number;
        };
        Update: {
          agreed_turnaround_unit?: Database["public"]["Enums"]["turnaround_unit"];
          agreed_turnaround_value?: number;
          agreement_id?: string;
          client_id?: string;
          completed_at?: string | null;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          id?: string;
          outstanding_balance_minor?: number;
          project_total_minor?: number;
          request_id?: string;
          required_commitment_minor?: number | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["project_status"];
          title?: string;
          total_confirmed_minor?: number;
        };
        Relationships: [
          {
            foreignKeyName: "projects_agreement_id_fkey";
            columns: ["agreement_id"];
            isOneToOne: false;
            referencedRelation: "commercial_agreements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_brief_assets: {
        Row: {
          asset_id: string;
          client_id: string;
          request_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          client_id: string;
          request_id: string;
        };
        Update: {
          asset_id?: string;
          client_id?: string;
          request_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_brief_assets_asset_id_fkey";
            columns: ["asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_brief_assets_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_response_attachments: {
        Row: {
          asset_id: string;
          request_id: string;
          response_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          request_id: string;
          response_id: string;
        };
        Update: {
          asset_id?: string;
          request_id?: string;
          response_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_response_attachments_asset_id_fkey";
            columns: ["asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_response_attachments_request_id_response_id_fkey";
            columns: ["request_id", "response_id"];
            isOneToOne: false;
            referencedRelation: "request_responses";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      request_responses: {
        Row: {
          author_id: string;
          author_role: Database["public"]["Enums"]["participant_role"];
          created_at: string;
          id: string;
          message: string;
          proposal_id: string | null;
          request_id: string;
          type: Database["public"]["Enums"]["request_response_type"];
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          author_role: Database["public"]["Enums"]["participant_role"];
          created_at?: string;
          id?: string;
          message: string;
          proposal_id?: string | null;
          request_id: string;
          type: Database["public"]["Enums"]["request_response_type"];
        };
        Update: {
          author_id?: string;
          author_role?: Database["public"]["Enums"]["participant_role"];
          created_at?: string;
          id?: string;
          message?: string;
          proposal_id?: string | null;
          request_id?: string;
          type?: Database["public"]["Enums"]["request_response_type"];
        };
        Relationships: [
          {
            foreignKeyName: "request_responses_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_responses_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_responses_request_id_proposal_id_fkey";
            columns: ["request_id", "proposal_id"];
            isOneToOne: false;
            referencedRelation: "commercial_proposals";
            referencedColumns: ["request_id", "id"];
          },
        ];
      };
      requests: {
        Row: {
          agreed: boolean;
          awaiting_client_reason: Database["public"]["Enums"]["awaiting_client_reason"] | null;
          brief_snapshot: NonNullable<Json>;
          client_id: string;
          closed_at: string | null;
          closure_reason: string | null;
          commitment_snapshot: NonNullable<Json>;
          confirmed_minor: number;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          final_terms_accepted: boolean;
          id: string;
          idempotency_key: string;
          pending_declarations: number;
          price_snapshot: NonNullable<Json>;
          reference: string;
          required_commitment_minor: number | null;
          scope_snapshot: NonNullable<Json>;
          service_id: string;
          service_snapshot: NonNullable<Json>;
          status: Database["public"]["Enums"]["request_status"];
          submitted_at: string;
          submitted_commitment_bps: number | null;
          submitted_price_state: Database["public"]["Enums"]["price_state"];
          submitted_total_minor: number | null;
          terms_snapshot: NonNullable<Json>;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agreed?: boolean;
          awaiting_client_reason?: Database["public"]["Enums"]["awaiting_client_reason"] | null;
          brief_snapshot: NonNullable<Json>;
          client_id: string;
          closed_at?: string | null;
          closure_reason?: string | null;
          commitment_snapshot: NonNullable<Json>;
          confirmed_minor?: number;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          final_terms_accepted?: boolean;
          id?: string;
          idempotency_key: string;
          pending_declarations?: number;
          price_snapshot: NonNullable<Json>;
          reference?: string;
          required_commitment_minor?: number | null;
          scope_snapshot: NonNullable<Json>;
          service_id: string;
          service_snapshot: NonNullable<Json>;
          status?: Database["public"]["Enums"]["request_status"];
          submitted_at?: string;
          submitted_commitment_bps?: number | null;
          submitted_price_state: Database["public"]["Enums"]["price_state"];
          submitted_total_minor?: number | null;
          terms_snapshot: NonNullable<Json>;
          title: string;
          updated_at?: string;
        };
        Update: {
          agreed?: boolean;
          awaiting_client_reason?: Database["public"]["Enums"]["awaiting_client_reason"] | null;
          brief_snapshot?: NonNullable<Json>;
          client_id?: string;
          closed_at?: string | null;
          closure_reason?: string | null;
          commitment_snapshot?: NonNullable<Json>;
          confirmed_minor?: number;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          final_terms_accepted?: boolean;
          id?: string;
          idempotency_key?: string;
          pending_declarations?: number;
          price_snapshot?: NonNullable<Json>;
          reference?: string;
          required_commitment_minor?: number | null;
          scope_snapshot?: NonNullable<Json>;
          service_id?: string;
          service_snapshot?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["request_status"];
          submitted_at?: string;
          submitted_commitment_bps?: number | null;
          submitted_price_state?: Database["public"]["Enums"]["price_state"];
          submitted_total_minor?: number | null;
          terms_snapshot?: NonNullable<Json>;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "requests_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_creative_id_service_id_fkey";
            columns: ["creative_id", "service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["creative_id", "id"];
          },
        ];
      };
      reserved_usernames: {
        Row: {
          username: string;
        };
        ComputedFields: never;
        Insert: {
          username: string;
        };
        Update: {
          username?: string;
        };
        Relationships: [];
      };
      service_addons: {
        Row: {
          active: boolean;
          allows_quantity: boolean;
          amount_minor: number;
          description: string | null;
          display_order: number;
          id: string;
          maximum_quantity: number | null;
          minimum_quantity: number | null;
          name: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          allows_quantity?: boolean;
          amount_minor: number;
          description?: string | null;
          display_order?: number;
          id?: string;
          maximum_quantity?: number | null;
          minimum_quantity?: number | null;
          name: string;
          service_id: string;
        };
        Update: {
          active?: boolean;
          allows_quantity?: boolean;
          amount_minor?: number;
          description?: string | null;
          display_order?: number;
          id?: string;
          maximum_quantity?: number | null;
          minimum_quantity?: number | null;
          name?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_addons_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_categories: {
        Row: {
          active: boolean;
          created_at: string;
          display_order: number;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          display_order: number;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          display_order?: number;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      service_charges: {
        Row: {
          display_order: number;
          id: string;
          label: string;
          modifier_amount_minor: number | null;
          modifier_bps: number | null;
          modifier_kind: Database["public"]["Enums"]["modifier_kind"];
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          display_order?: number;
          id?: string;
          label: string;
          modifier_amount_minor?: number | null;
          modifier_bps?: number | null;
          modifier_kind: Database["public"]["Enums"]["modifier_kind"];
          service_id: string;
        };
        Update: {
          display_order?: number;
          id?: string;
          label?: string;
          modifier_amount_minor?: number | null;
          modifier_bps?: number | null;
          modifier_kind?: Database["public"]["Enums"]["modifier_kind"];
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_charges_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_deliverables: {
        Row: {
          description: string | null;
          display_order: number;
          id: string;
          name: string;
          package_id: string | null;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          display_order?: number;
          id?: string;
          name: string;
          package_id?: string | null;
          service_id: string;
        };
        Update: {
          description?: string | null;
          display_order?: number;
          id?: string;
          name?: string;
          package_id?: string | null;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_deliverables_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_deliverables_service_id_package_id_fkey";
            columns: ["service_id", "package_id"];
            isOneToOne: false;
            referencedRelation: "service_packages";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      service_delivery_options: {
        Row: {
          display_order: number;
          id: string;
          is_standard: boolean;
          label: string;
          modifier_amount_minor: number | null;
          modifier_bps: number | null;
          modifier_kind: Database["public"]["Enums"]["modifier_kind"] | null;
          service_id: string;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        ComputedFields: never;
        Insert: {
          display_order?: number;
          id?: string;
          is_standard?: boolean;
          label: string;
          modifier_amount_minor?: number | null;
          modifier_bps?: number | null;
          modifier_kind?: Database["public"]["Enums"]["modifier_kind"] | null;
          service_id: string;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        Update: {
          display_order?: number;
          id?: string;
          is_standard?: boolean;
          label?: string;
          modifier_amount_minor?: number | null;
          modifier_bps?: number | null;
          modifier_kind?: Database["public"]["Enums"]["modifier_kind"] | null;
          service_id?: string;
          turnaround_unit?: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "service_delivery_options_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_dependencies: {
        Row: {
          dependent_id: string;
          dependent_type: Database["public"]["Enums"]["priced_item_type"];
          id: string;
          prerequisite_id: string;
          prerequisite_type: Database["public"]["Enums"]["priced_item_type"];
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          dependent_id: string;
          dependent_type: Database["public"]["Enums"]["priced_item_type"];
          id?: string;
          prerequisite_id: string;
          prerequisite_type: Database["public"]["Enums"]["priced_item_type"];
          service_id: string;
        };
        Update: {
          dependent_id?: string;
          dependent_type?: Database["public"]["Enums"]["priced_item_type"];
          id?: string;
          prerequisite_id?: string;
          prerequisite_type?: Database["public"]["Enums"]["priced_item_type"];
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_dependencies_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_option_groups: {
        Row: {
          description: string | null;
          display_order: number;
          id: string;
          label: string;
          required: boolean;
          selection_mode: Database["public"]["Enums"]["option_selection_mode"];
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          display_order?: number;
          id?: string;
          label: string;
          required?: boolean;
          selection_mode: Database["public"]["Enums"]["option_selection_mode"];
          service_id: string;
        };
        Update: {
          description?: string | null;
          display_order?: number;
          id?: string;
          label?: string;
          required?: boolean;
          selection_mode?: Database["public"]["Enums"]["option_selection_mode"];
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_option_groups_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_options: {
        Row: {
          description: string | null;
          display_order: number;
          id: string;
          label: string;
          option_group_id: string;
          price_modifier_minor: number;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          display_order?: number;
          id?: string;
          label: string;
          option_group_id: string;
          price_modifier_minor?: number;
          service_id: string;
        };
        Update: {
          description?: string | null;
          display_order?: number;
          id?: string;
          label?: string;
          option_group_id?: string;
          price_modifier_minor?: number;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_options_service_id_option_group_id_fkey";
            columns: ["service_id", "option_group_id"];
            isOneToOne: false;
            referencedRelation: "service_option_groups";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      service_package_addons: {
        Row: {
          addon_id: string;
          package_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          addon_id: string;
          package_id: string;
          service_id: string;
        };
        Update: {
          addon_id?: string;
          package_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_package_addons_service_id_addon_id_fkey";
            columns: ["service_id", "addon_id"];
            isOneToOne: false;
            referencedRelation: "service_addons";
            referencedColumns: ["service_id", "id"];
          },
          {
            foreignKeyName: "service_package_addons_service_id_package_id_fkey";
            columns: ["service_id", "package_id"];
            isOneToOne: false;
            referencedRelation: "service_packages";
            referencedColumns: ["service_id", "id"];
          },
        ];
      };
      service_packages: {
        Row: {
          amount_minor: number;
          description: string | null;
          display_order: number;
          id: string;
          limits_addons: boolean;
          name: string;
          recommended: boolean;
          revision_count: number | null;
          revision_kind: Database["public"]["Enums"]["revision_kind"];
          service_id: string;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          description?: string | null;
          display_order?: number;
          id?: string;
          limits_addons?: boolean;
          name: string;
          recommended?: boolean;
          revision_count?: number | null;
          revision_kind: Database["public"]["Enums"]["revision_kind"];
          service_id: string;
          turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value: number;
        };
        Update: {
          amount_minor?: number;
          description?: string | null;
          display_order?: number;
          id?: string;
          limits_addons?: boolean;
          name?: string;
          recommended?: boolean;
          revision_count?: number | null;
          revision_kind?: Database["public"]["Enums"]["revision_kind"];
          service_id?: string;
          turnaround_unit?: Database["public"]["Enums"]["turnaround_unit"];
          turnaround_value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "service_packages_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_payment_methods: {
        Row: {
          creative_id: string;
          payment_method_id: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          creative_id: string;
          payment_method_id: string;
          service_id: string;
        };
        Update: {
          creative_id?: string;
          payment_method_id?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_payment_methods_creative_id_payment_method_id_fkey";
            columns: ["creative_id", "payment_method_id"];
            isOneToOne: false;
            referencedRelation: "creative_payment_methods";
            referencedColumns: ["creative_id", "id"];
          },
          {
            foreignKeyName: "service_payment_methods_creative_id_service_id_fkey";
            columns: ["creative_id", "service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["creative_id", "id"];
          },
        ];
      };
      service_pending_changes: {
        Row: {
          document: NonNullable<Json>;
          service_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          document: NonNullable<Json>;
          service_id: string;
          updated_at?: string;
        };
        Update: {
          document?: NonNullable<Json>;
          service_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_pending_changes_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: true;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_quantity_rules: {
        Row: {
          default_quantity: number;
          display_order: number;
          id: string;
          maximum: number | null;
          minimum: number;
          service_id: string;
          unit_amount_minor: number;
          unit_name: string;
        };
        ComputedFields: never;
        Insert: {
          default_quantity: number;
          display_order?: number;
          id?: string;
          maximum?: number | null;
          minimum: number;
          service_id: string;
          unit_amount_minor: number;
          unit_name: string;
        };
        Update: {
          default_quantity?: number;
          display_order?: number;
          id?: string;
          maximum?: number | null;
          minimum?: number;
          service_id?: string;
          unit_amount_minor?: number;
          unit_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_quantity_rules_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_slug_redirects: {
        Row: {
          created_at: string;
          creative_id: string;
          expires_at: string;
          old_slug: string;
          service_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          creative_id: string;
          expires_at: string;
          old_slug: string;
          service_id: string;
        };
        Update: {
          created_at?: string;
          creative_id?: string;
          expires_at?: string;
          old_slug?: string;
          service_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_slug_redirects_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "service_slug_redirects_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      service_work_samples: {
        Row: {
          description: string | null;
          display_order: number;
          external_url: string | null;
          id: string;
          image_asset_id: string | null;
          service_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          display_order?: number;
          external_url?: string | null;
          id?: string;
          image_asset_id?: string | null;
          service_id: string;
          title: string;
        };
        Update: {
          description?: string | null;
          display_order?: number;
          external_url?: string | null;
          id?: string;
          image_asset_id?: string | null;
          service_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "service_work_samples_image_asset_id_fkey";
            columns: ["image_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_work_samples_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          additional_revision_amount_minor: number | null;
          base_amount_minor: number | null;
          brief_intro: string | null;
          category_id: string | null;
          commitment_bps: number | null;
          commitment_mode: Database["public"]["Enums"]["commitment_mode"];
          cover_asset_id: string | null;
          created_at: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          detailed_description: string | null;
          display_order: number;
          id: string;
          lifecycle: Database["public"]["Enums"]["service_lifecycle"];
          moderation: Database["public"]["Enums"]["service_moderation"];
          name: string;
          pricing_mode: Database["public"]["Enums"]["pricing_mode"];
          published_at: string | null;
          revision_count: number | null;
          revision_kind: Database["public"]["Enums"]["revision_kind"] | null;
          short_description: string;
          slug: string;
          terms_content: string;
          terms_updated_at: string;
          terms_version: number;
          terms_version_was_public: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          additional_revision_amount_minor?: number | null;
          base_amount_minor?: number | null;
          brief_intro?: string | null;
          category_id?: string | null;
          commitment_bps?: number | null;
          commitment_mode?: Database["public"]["Enums"]["commitment_mode"];
          cover_asset_id?: string | null;
          created_at?: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          detailed_description?: string | null;
          display_order?: number;
          id?: string;
          lifecycle?: Database["public"]["Enums"]["service_lifecycle"];
          moderation?: Database["public"]["Enums"]["service_moderation"];
          name: string;
          pricing_mode: Database["public"]["Enums"]["pricing_mode"];
          published_at?: string | null;
          revision_count?: number | null;
          revision_kind?: Database["public"]["Enums"]["revision_kind"] | null;
          short_description?: string;
          slug: string;
          terms_content?: string;
          terms_updated_at?: string;
          terms_version?: number;
          terms_version_was_public?: boolean;
          updated_at?: string;
        };
        Update: {
          additional_revision_amount_minor?: number | null;
          base_amount_minor?: number | null;
          brief_intro?: string | null;
          category_id?: string | null;
          commitment_bps?: number | null;
          commitment_mode?: Database["public"]["Enums"]["commitment_mode"];
          cover_asset_id?: string | null;
          created_at?: string;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          detailed_description?: string | null;
          display_order?: number;
          id?: string;
          lifecycle?: Database["public"]["Enums"]["service_lifecycle"];
          moderation?: Database["public"]["Enums"]["service_moderation"];
          name?: string;
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"];
          published_at?: string | null;
          revision_count?: number | null;
          revision_kind?: Database["public"]["Enums"]["revision_kind"] | null;
          short_description?: string;
          slug?: string;
          terms_content?: string;
          terms_updated_at?: string;
          terms_version?: number;
          terms_version_was_public?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "service_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_cover_asset_id_fkey";
            columns: ["cover_asset_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      subscription_billing_events: {
        Row: {
          amount_minor: number | null;
          currency: Database["public"]["Enums"]["currency"] | null;
          id: string;
          occurred_at: string;
          paystack_event_id: string | null;
          paystack_reference: string | null;
          published_service_limit: number;
          recorded_at: string;
          subscription_id: string;
          type: Database["public"]["Enums"]["billing_event_type"];
        };
        ComputedFields: never;
        Insert: {
          amount_minor?: number | null;
          currency?: Database["public"]["Enums"]["currency"] | null;
          id?: string;
          occurred_at: string;
          paystack_event_id?: string | null;
          paystack_reference?: string | null;
          published_service_limit: number;
          recorded_at?: string;
          subscription_id: string;
          type: Database["public"]["Enums"]["billing_event_type"];
        };
        Update: {
          amount_minor?: number | null;
          currency?: Database["public"]["Enums"]["currency"] | null;
          id?: string;
          occurred_at?: string;
          paystack_event_id?: string | null;
          paystack_reference?: string | null;
          published_service_limit?: number;
          recorded_at?: string;
          subscription_id?: string;
          type?: Database["public"]["Enums"]["billing_event_type"];
        };
        Relationships: [
          {
            foreignKeyName: "subscription_billing_events_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "creative_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_checkouts: {
        Row: {
          amount_minor: number;
          completed_at: string | null;
          created_at: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id: string;
          market: Database["public"]["Enums"]["subscription_market"];
          problem: string | null;
          published_service_limit: number;
          reason: Database["public"]["Enums"]["checkout_reason"];
          reference: string;
          status: Database["public"]["Enums"]["checkout_status"];
          subscription_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          completed_at?: string | null;
          created_at?: string;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          id?: string;
          market: Database["public"]["Enums"]["subscription_market"];
          problem?: string | null;
          published_service_limit: number;
          reason: Database["public"]["Enums"]["checkout_reason"];
          reference: string;
          status?: Database["public"]["Enums"]["checkout_status"];
          subscription_id: string;
        };
        Update: {
          amount_minor?: number;
          completed_at?: string | null;
          created_at?: string;
          creative_id?: string;
          currency?: Database["public"]["Enums"]["currency"];
          id?: string;
          market?: Database["public"]["Enums"]["subscription_market"];
          problem?: string | null;
          published_service_limit?: number;
          reason?: Database["public"]["Enums"]["checkout_reason"];
          reference?: string;
          status?: Database["public"]["Enums"]["checkout_status"];
          subscription_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_checkouts_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "subscription_checkouts_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "creative_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_payment_authorizations: {
        Row: {
          authorization_code: string;
          customer_email: string;
          saved_at: string;
          subscription_id: string;
        };
        ComputedFields: never;
        Insert: {
          authorization_code: string;
          customer_email: string;
          saved_at?: string;
          subscription_id: string;
        };
        Update: {
          authorization_code?: string;
          customer_email?: string;
          saved_at?: string;
          subscription_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_payment_authorizations_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: true;
            referencedRelation: "creative_subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      terms_acceptances: {
        Row: {
          accepted_at: string;
          client_id: string;
          id: string;
          kind: Database["public"]["Enums"]["terms_acceptance_kind"];
          request_id: string;
          terms: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          client_id: string;
          id?: string;
          kind: Database["public"]["Enums"]["terms_acceptance_kind"];
          request_id: string;
          terms: NonNullable<Json>;
        };
        Update: {
          accepted_at?: string;
          client_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["terms_acceptance_kind"];
          request_id?: string;
          terms?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "terms_acceptances_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "terms_acceptances_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      username_redirects: {
        Row: {
          created_at: string;
          creative_id: string;
          expires_at: string;
          old_username: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          creative_id: string;
          expires_at: string;
          old_username: string;
        };
        Update: {
          created_at?: string;
          creative_id?: string;
          expires_at?: string;
          old_username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "username_redirects_creative_id_fkey";
            columns: ["creative_id"];
            isOneToOne: false;
            referencedRelation: "creative_profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_final_terms: { Args: { p_client: string; p_request: string }; Returns: undefined };
      accept_proposal: {
        Args: { p_client: string; p_proposal: string; p_request: string };
        Returns: undefined;
      };
      accept_request: { Args: { p_creative: string; p_request: string }; Returns: undefined };
      accounts_due_for_anonymising: {
        Args: { p_limit: number };
        Returns: {
          files: Json;
          user_id: string;
        }[];
      };
      activate_if_verified: { Args: { p_user: string }; Returns: undefined };
      add_billing_month: { Args: { p_anchor_day: number; p_from: string }; Returns: string };
      admin_category_command: {
        Args: {
          p_active?: boolean;
          p_admin: string;
          p_direction?: string;
          p_id?: string;
          p_name?: string;
          p_type: string;
        };
        Returns: string;
      };
      admin_insights: { Args: { p_days: number }; Returns: Json };
      admin_set_account_status: {
        Args: { p_action: string; p_admin: string; p_reason: string; p_user: string };
        Returns: Database["public"]["Enums"]["account_status"];
      };
      admin_set_service_moderation: {
        Args: { p_action: string; p_admin: string; p_reason: string; p_service: string };
        Returns: Database["public"]["Enums"]["service_moderation"];
      };
      admin_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      anonymise_account: { Args: { p_user: string }; Returns: boolean };
      answer_phone_code: {
        Args: { p_code_hash: string; p_id: string; p_provider_ok: boolean; p_user: string };
        Returns: {
          attempts_left: number;
          outcome: string;
        }[];
      };
      apply_service_changes: {
        Args: { p_rows: Json; p_service: string; p_user: string };
        Returns: string;
      };
      ask_client: {
        Args: {
          p_attachments?: string[];
          p_creative: string;
          p_message: string;
          p_request: string;
        };
        Returns: string;
      };
      attach_phone_code: { Args: { p_id: string; p_provider_ref: string }; Returns: undefined };
      attach_response_files: {
        Args: { p_assets: string[]; p_request: string; p_response: string };
        Returns: undefined;
      };
      audit: {
        Args: {
          p_action: string;
          p_actor: string;
          p_entity_id: string;
          p_entity_type: string;
          p_metadata?: Json;
          p_new?: string;
          p_previous?: string;
          p_role: Database["public"]["Enums"]["audit_actor_role"];
        };
        Returns: undefined;
      };
      become_creative: {
        Args: {
          p_availability: Database["public"]["Enums"]["availability"];
          p_availability_note: string;
          p_default_commitment_bps: number;
          p_default_currency: Database["public"]["Enums"]["currency"];
          p_disciplines: Database["public"]["Enums"]["discipline"][];
          p_display_name: string;
          p_introduction: string;
          p_links: Json;
          p_location: string;
          p_payment_methods: Json;
          p_professional_title: string;
          p_user: string;
          p_username: string;
        };
        Returns: string;
      };
      can_read_asset: { Args: { asset: string }; Returns: boolean };
      capacity_price_at: {
        Args: {
          p_at?: string;
          p_capacity: number;
          p_market: Database["public"]["Enums"]["subscription_market"];
        };
        Returns: number;
      };
      change_username: { Args: { new_username: string }; Returns: undefined };
      claim_billing_work: {
        Args: { p_limit?: number };
        Returns: {
          amount_minor: number;
          authorization_code: string;
          currency: string;
          email: string;
          kind: string;
          reference: string;
        }[];
      };
      claim_email_jobs: {
        Args: { p_limit: number };
        Returns: {
          attempts: number;
          first_name: string;
          id: string;
          payload: Json;
          template: string;
          to_email: string;
        }[];
      };
      claim_scan_batch: {
        Args: { p_lease_seconds?: number; p_limit: number };
        Returns: {
          attempts: number;
          bucket: string;
          id: string;
          mime_type: string;
          object_key: string;
          received: boolean;
          size_bytes: number;
        }[];
      };
      client_name: { Args: { p_client: string }; Returns: string };
      close_project: { Args: { p_creative: string; p_project: string }; Returns: undefined };
      close_request: {
        Args: {
          p_actor: string;
          p_reason: string;
          p_request: string;
          p_role: Database["public"]["Enums"]["participant_role"];
        };
        Returns: undefined;
      };
      complete_checkout: {
        Args: {
          p_amount_minor: number;
          p_authorization?: Json;
          p_currency: string;
          p_customer_code?: string;
          p_paid_at: string;
          p_paystack_event_id?: string;
          p_reference: string;
        };
        Returns: string;
      };
      confirm_payment: {
        Args: {
          p_amount_minor: number;
          p_creative: string;
          p_declaration: string;
          p_request: string;
        };
        Returns: string;
      };
      counterpart_names: {
        Args: { p_ids: string[] };
        Returns: {
          display_name: string;
          full_name: string;
          id: string;
        }[];
      };
      create_service_draft: {
        Args: {
          p_currency: Database["public"]["Enums"]["currency"];
          p_display_order: number;
          p_document: Json;
          p_id: string;
        };
        Returns: undefined;
      };
      create_upload: {
        Args: {
          p_bucket: string;
          p_category: Database["public"]["Enums"]["asset_category"];
          p_filename: string;
          p_id: string;
          p_key: string;
          p_mime: string;
          p_owner: string;
          p_size: number;
        };
        Returns: undefined;
      };
      creative_name: { Args: { p_creative: string }; Returns: string };
      declare_payment: {
        Args: {
          p_amount_minor: number;
          p_client: string;
          p_currency: Database["public"]["Enums"]["currency"];
          p_evidence_asset: string;
          p_paid_on: string;
          p_payment_method: string;
          p_reference: string;
          p_request: string;
        };
        Returns: string;
      };
      delete_expired_guest: { Args: { p_guest: string }; Returns: boolean };
      delete_expired_records: { Args: Record<PropertyKey, never>; Returns: Json };
      derive_agreed_status: {
        Args: {
          confirmed: number;
          final_terms_accepted: boolean;
          pending: number;
          required: number;
        };
        Returns: Database["public"]["Enums"]["request_status"];
      };
      discuss_proposal: {
        Args: {
          p_actor: string;
          p_attachments?: string[];
          p_message: string;
          p_request: string;
          p_role: Database["public"]["Enums"]["participant_role"];
        };
        Returns: string;
      };
      effective_capacity: {
        Args: { purchased: number; status: Database["public"]["Enums"]["subscription_status"] };
        Returns: number;
      };
      end_paid_capacity: {
        Args: {
          p_status: Database["public"]["Enums"]["subscription_status"];
          p_sub: Omit<
            Database["public"]["Tables"]["creative_subscriptions"]["Row"],
            Database["public"]["Tables"]["creative_subscriptions"]["ComputedFields"]
          >;
        };
        Returns: undefined;
      };
      expired_guests: {
        Args: { p_limit: number };
        Returns: {
          files: Json;
          guest_id: string;
        }[];
      };
      fail_checkout: { Args: { p_problem: string; p_reference: string }; Returns: undefined };
      fail_phone_code: { Args: { p_id: string }; Returns: undefined };
      finish_email_job: {
        Args: { p_error?: string; p_id: string; p_permanent?: boolean; p_sent: boolean };
        Returns: string;
      };
      finish_upload: {
        Args: { p_asset: string; p_clean: boolean; p_owner: string };
        Returns: Database["public"]["Enums"]["asset_security_status"];
      };
      first_name: { Args: { p_name: string }; Returns: string };
      fit_services_to_capacity: {
        Args: { p_creative: string; p_keep: string[]; p_limit: number };
        Returns: string[];
      };
      forget_retired_image: { Args: { p_asset: string }; Returns: boolean };
      forget_unused_file: { Args: { p_asset: string }; Returns: boolean };
      format_amount: { Args: { p_currency: string; p_minor: number }; Returns: string };
      guest_last_used: { Args: { p_guest: string }; Returns: string };
      in_payment_stage: {
        Args: { status: Database["public"]["Enums"]["request_status"] };
        Returns: boolean;
      };
      inactive_sentence: { Args: { p_names: string[] }; Returns: string };
      invalid_transition: {
        Args: { action: string; status: Database["public"]["Enums"]["request_status"] };
        Returns: undefined;
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_closed_request_status: {
        Args: { status: Database["public"]["Enums"]["request_status"] };
        Returns: boolean;
      };
      is_public_creative: { Args: { creative: string }; Returns: boolean };
      is_request_participant: { Args: { request: string }; Returns: boolean };
      issue_phone_code: {
        Args: { p_code_hash: string; p_ip: string; p_phone: string; p_user: string };
        Returns: {
          outcome: string;
          retry_after_seconds: number;
          verification_id: string;
        }[];
      };
      keep_current_capacity: { Args: { p_creative: string }; Returns: undefined };
      limits_apply: { Args: Record<PropertyKey, never>; Returns: boolean };
      lock_request_for: {
        Args: {
          p_actor: string;
          p_request: string;
          p_role: Database["public"]["Enums"]["participant_role"];
        };
        Returns: {
          agreed: boolean;
          awaiting_client_reason: Database["public"]["Enums"]["awaiting_client_reason"] | null;
          brief_snapshot: NonNullable<Json>;
          client_id: string;
          closed_at: string | null;
          closure_reason: string | null;
          commitment_snapshot: NonNullable<Json>;
          confirmed_minor: number;
          creative_id: string;
          currency: Database["public"]["Enums"]["currency"];
          final_terms_accepted: boolean;
          id: string;
          idempotency_key: string;
          pending_declarations: number;
          price_snapshot: NonNullable<Json>;
          reference: string;
          required_commitment_minor: number | null;
          scope_snapshot: NonNullable<Json>;
          service_id: string;
          service_snapshot: NonNullable<Json>;
          status: Database["public"]["Enums"]["request_status"];
          submitted_at: string;
          submitted_commitment_bps: number | null;
          submitted_price_state: Database["public"]["Enums"]["price_state"];
          submitted_total_minor: number | null;
          terms_snapshot: NonNullable<Json>;
          title: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      mark_past_due: {
        Args: {
          p_amount_minor: number;
          p_can_retry: boolean;
          p_currency: Database["public"]["Enums"]["currency"];
          p_sub: Omit<
            Database["public"]["Tables"]["creative_subscriptions"]["Row"],
            Database["public"]["Tables"]["creative_subscriptions"]["ComputedFields"]
          >;
        };
        Returns: undefined;
      };
      mark_payment_not_received: {
        Args: { p_creative: string; p_declaration: string; p_note: string; p_request: string };
        Returns: undefined;
      };
      market_currency: {
        Args: { market: Database["public"]["Enums"]["subscription_market"] };
        Returns: Database["public"]["Enums"]["currency"];
      };
      move_guest_drafts: {
        Args: { p_guest: string; p_new_account?: boolean; p_user: string };
        Returns: number;
      };
      moved_public_path: {
        Args: { p_slug?: string; p_username: string };
        Returns: {
          slug: string;
          username: string;
        }[];
      };
      name_list: { Args: { p_names: string[] }; Returns: string };
      new_renewal_checkout: {
        Args: {
          p_amount_minor: number;
          p_sub: Omit<
            Database["public"]["Tables"]["creative_subscriptions"]["Row"],
            Database["public"]["Tables"]["creative_subscriptions"]["ComputedFields"]
          >;
        };
        Returns: string;
      };
      note_action_rate: {
        Args: { p_bucket: string; p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      note_funnel_step: {
        Args: { p_id: string; p_step: string; p_user: string };
        Returns: boolean;
      };
      note_guest_start: { Args: { p_ip: string }; Returns: boolean };
      note_job_run: { Args: { p_job: string; p_ok: boolean }; Returns: undefined };
      notify: {
        Args: {
          p_body: string;
          p_entity: Database["public"]["Enums"]["notification_entity"];
          p_entity_id: string;
          p_href: string;
          p_payload?: Json;
          p_switch: string;
          p_title: string;
          p_type: string;
          p_user: string;
        };
        Returns: undefined;
      };
      open_phone_code: {
        Args: { p_user: string };
        Returns: {
          outcome: string;
          phone: string;
          provider_ref: string;
          verification_id: string;
        }[];
      };
      open_work: { Args: { p_user: string }; Returns: Json };
      owns_draft_service: { Args: { service: string }; Returns: boolean };
      owns_service: { Args: { service: string }; Returns: boolean };
      percent_of: { Args: { amount: number; bps: number }; Returns: number };
      private_file_in_use: { Args: { p_asset: string; p_owner: string }; Returns: boolean };
      public_commercial_defaults: {
        Args: { creative: string };
        Returns: {
          default_commitment_bps: number;
          default_currency: Database["public"]["Enums"]["currency"];
        }[];
      };
      public_image_in_use: { Args: { p_asset: string; p_owner: string }; Returns: boolean };
      publish_service: {
        Args: { p_rows: Json; p_service: string; p_user: string };
        Returns: string;
      };
      raising_events: { Args: Record<PropertyKey, never>; Returns: boolean };
      receive_private_upload: { Args: { p_asset: string; p_owner: string }; Returns: boolean };
      recent_request_messages: { Args: { p_author: string; p_request: string }; Returns: number };
      record_admin_file_read: { Args: { p_admin: string; p_asset: string }; Returns: undefined };
      record_page_view: {
        Args: { p_kind: string; p_target: string; p_viewer: string };
        Returns: boolean;
      };
      record_payment_adjustment: {
        Args: { p_amount_minor: number; p_creative: string; p_reason: string; p_request: string };
        Returns: string;
      };
      record_scan: {
        Args: { p_asset: string; p_result: string };
        Returns: Database["public"]["Enums"]["asset_security_status"];
      };
      reject_proposal: {
        Args: { p_client: string; p_note: string; p_proposal: string; p_request: string };
        Returns: undefined;
      };
      release_email_job: { Args: { p_id: string }; Returns: undefined };
      release_private_upload: { Args: { p_asset: string; p_owner: string }; Returns: undefined };
      renewal_failed: { Args: { p_problem?: string; p_reference: string }; Returns: string };
      reply_to_clarification: {
        Args: { p_attachments?: string[]; p_client: string; p_message: string; p_request: string };
        Returns: string;
      };
      request_account_deletion: { Args: { p_user: string }; Returns: string };
      request_href: { Args: { p_request: string; p_role: string }; Returns: string };
      request_payment_methods: {
        Args: { p_request: string };
        Returns: {
          creative_id: string;
          id: string;
          instructions: string;
          label: string;
          type: Database["public"]["Enums"]["payment_method_type"];
        }[];
      };
      require_admin: { Args: { p_admin: string }; Returns: undefined };
      require_reason: { Args: { p_reason: string }; Returns: string };
      retire_unused_image: { Args: { p_asset: string }; Returns: boolean };
      save_service_working_copy: {
        Args: { p_document: Json; p_name: string; p_service: string; p_slug: string };
        Returns: undefined;
      };
      schedule_capacity_change: {
        Args: { p_creative: string; p_keep?: string[]; p_target: number };
        Returns: undefined;
      };
      send_proposal: {
        Args: {
          p_charges: Json;
          p_commitment_bps: number;
          p_creative: string;
          p_currency: Database["public"]["Enums"]["currency"];
          p_discount: Json;
          p_kind: Database["public"]["Enums"]["proposal_kind"];
          p_note: string;
          p_request: string;
          p_scope: Json;
          p_subtotal_minor: number;
          p_total_minor: number;
          p_turnaround_unit: Database["public"]["Enums"]["turnaround_unit"];
          p_turnaround_value: number;
          p_valid_until: string;
        };
        Returns: string;
      };
      service_is_public: { Args: { service: string }; Returns: boolean };
      service_item_exists: {
        Args: {
          item: string;
          item_type: Database["public"]["Enums"]["priced_item_type"];
          service: string;
        };
        Returns: boolean;
      };
      service_write_outcome: {
        Args: { p_constraint: string; p_message: string; p_state: string };
        Returns: string;
      };
      services_needing_payment_method: {
        Args: { p_creative: string };
        Returns: {
          id: string;
          name: string;
        }[];
      };
      set_creative_disciplines: {
        Args: { p_disciplines: Database["public"]["Enums"]["discipline"][] };
        Returns: undefined;
      };
      set_creative_links: { Args: { p_links: Json }; Returns: undefined };
      set_creative_payment_methods: { Args: { p_methods: Json }; Returns: undefined };
      set_service_lifecycle: {
        Args: { p_action: string; p_service: string; p_user: string };
        Returns: string;
      };
      set_service_order: { Args: { p_ids: string[] }; Returns: undefined };
      start_checkout: {
        Args: {
          p_amount_minor: number;
          p_creative: string;
          p_market: Database["public"]["Enums"]["subscription_market"];
          p_reference: string;
          p_target: number;
        };
        Returns: Database["public"]["Enums"]["checkout_reason"];
      };
      start_project: { Args: { p_creative: string; p_request: string }; Returns: string };
      submit_request: {
        Args: {
          p_brief_assets?: string[];
          p_brief_snapshot: Json;
          p_client: string;
          p_commitment_bps: number;
          p_commitment_snapshot: Json;
          p_currency: Database["public"]["Enums"]["currency"];
          p_idempotency_key: string;
          p_price_snapshot: Json;
          p_price_state: Database["public"]["Enums"]["price_state"];
          p_scope_snapshot: Json;
          p_service: string;
          p_service_snapshot: Json;
          p_terms_snapshot: Json;
          p_title: string;
          p_total_minor: number;
        };
        Returns: string;
      };
      subscription_date: { Args: { p_at: string }; Returns: string };
      track: { Args: { p_event: string; p_properties?: Json; p_user: string }; Returns: undefined };
      unused_private_files: {
        Args: { p_limit: number };
        Returns: {
          bucket: string;
          id: string;
          object_key: string;
        }[];
      };
      unused_public_images: {
        Args: { p_limit: number };
        Returns: {
          bucket: string;
          id: string;
          object_key: string;
        }[];
      };
      username_problem: { Args: { candidate: string; for_creative?: string }; Returns: string };
      write_service_content: { Args: { p_rows: Json; p_service: string }; Returns: undefined };
    };
    Enums: {
      account_status: "PENDING_VERIFICATION" | "ACTIVE" | "SUSPENDED" | "DELETION_PENDING";
      asset_block_reason: "NOT_AS_NAMED" | "VIRUS" | "UNSCANNABLE" | "MISSING";
      asset_category:
        | "PROFILE_IMAGE"
        | "SERVICE_COVER"
        | "WORK_SAMPLE"
        | "BRIEF_VISUAL_EXAMPLE"
        | "CLIENT_BRIEF_UPLOAD"
        | "PAYMENT_EVIDENCE"
        | "CLARIFICATION_ATTACHMENT";
      asset_security_status: "PENDING_SCAN" | "CLEAN" | "BLOCKED";
      asset_visibility: "PUBLIC" | "PRIVATE";
      audit_actor_role: "CREATIVE" | "CLIENT" | "ADMIN" | "SYSTEM";
      availability: "AVAILABLE" | "LIMITED" | "UNAVAILABLE";
      awaiting_client_reason: "CHANGES_PROPOSED" | "QUOTE_PROPOSED" | "CLARIFICATION_REQUESTED";
      billing_event_type:
        | "SUBSCRIPTION_CREATED"
        | "PAYMENT_SUCCEEDED"
        | "PAYMENT_FAILED"
        | "SUBSCRIPTION_UPGRADED"
        | "DOWNGRADE_SCHEDULED"
        | "SUBSCRIPTION_EXPIRED"
        | "SUBSCRIPTION_CANCELLED";
      brief_question_type:
        | "SHORT_TEXT"
        | "LONG_TEXT"
        | "SINGLE_CHOICE"
        | "MULTIPLE_CHOICE"
        | "DROPDOWN"
        | "NUMBER"
        | "URL"
        | "FILE"
        | "MULTIPLE_FILE"
        | "VISUAL_SELECTION";
      checkout_reason: "UPGRADE" | "RENEW" | "RECOVER" | "RENEWAL";
      checkout_status: "PENDING" | "SUCCEEDED" | "FAILED" | "MISMATCH" | "SUPERSEDED";
      commitment_mode: "NONE" | "CREATIVE_DEFAULT" | "CUSTOM";
      creative_link_type: "PORTFOLIO" | "LINKEDIN" | "BEHANCE" | "DRIBBBLE" | "GITHUB" | "OTHER";
      currency: "NGN" | "USD" | "GBP" | "EUR";
      declaration_resolution: "PENDING" | "CONFIRMED" | "NOT_RECEIVED";
      discipline: "DESIGN" | "DEVELOPMENT" | "WRITING" | "MOTION_MEDIA";
      email_job_status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "SKIPPED";
      modifier_kind: "FIXED" | "PERCENT";
      notification_entity: "REQUEST" | "PROJECT" | "SERVICE" | "SUBSCRIPTION";
      option_selection_mode: "SINGLE" | "MULTIPLE";
      participant_role: "CREATIVE" | "CLIENT";
      payment_method_type: "BANK_TRANSFER" | "PAYPAL" | "MOBILE_MONEY" | "CUSTOM";
      price_state: "CALCULATED" | "ESTIMATED" | "QUOTE_REQUIRED";
      priced_item_type: "PACKAGE" | "ADDON" | "OPTION";
      pricing_mode: "FIXED" | "STARTING_FROM" | "QUANTITY" | "PACKAGE" | "CUSTOM_QUOTE";
      project_status: "ACTIVE" | "COMPLETED";
      proposal_kind: "CHANGES" | "QUOTE";
      proposal_status: "PROPOSED" | "ACCEPTED" | "REJECTED" | "SUPERSEDED" | "EXPIRED";
      request_response_type:
        | "CHANGE_REQUEST_NOTE"
        | "CLIENT_CLARIFICATION"
        | "CREATIVE_CLARIFICATION"
        | "PROPOSAL_NOTE"
        | "PROPOSAL_RESPONSE";
      request_status:
        | "SUBMITTED"
        | "AWAITING_CLIENT"
        | "ACCEPTED"
        | "AWAITING_TERMS"
        | "AWAITING_COMMITMENT"
        | "AWAITING_PAYMENT_CONFIRMATION"
        | "PARTIALLY_CONFIRMED"
        | "READY_TO_START"
        | "CONVERTED_TO_PROJECT"
        | "DECLINED"
        | "WITHDRAWN"
        | "EXPIRED";
      revision_kind: "NONE" | "FIXED" | "UNLIMITED";
      service_lifecycle:
        "DRAFT" | "PUBLISHED" | "UNAVAILABLE" | "SUBSCRIPTION_INACTIVE" | "ARCHIVED";
      service_moderation: "NORMAL" | "PLATFORM_DISABLED";
      subscription_market: "NG" | "INTL";
      subscription_status: "FREE" | "ACTIVE" | "PAST_DUE" | "EXPIRED" | "CANCELLED";
      terms_acceptance_kind: "SUBMISSION" | "FINAL";
      turnaround_unit: "BUSINESS_DAYS" | "CALENDAR_DAYS" | "WEEKS";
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
  public: {
    Enums: {
      account_status: ["PENDING_VERIFICATION", "ACTIVE", "SUSPENDED", "DELETION_PENDING"],
      asset_block_reason: ["NOT_AS_NAMED", "VIRUS", "UNSCANNABLE", "MISSING"],
      asset_category: [
        "PROFILE_IMAGE",
        "SERVICE_COVER",
        "WORK_SAMPLE",
        "BRIEF_VISUAL_EXAMPLE",
        "CLIENT_BRIEF_UPLOAD",
        "PAYMENT_EVIDENCE",
        "CLARIFICATION_ATTACHMENT",
      ],
      asset_security_status: ["PENDING_SCAN", "CLEAN", "BLOCKED"],
      asset_visibility: ["PUBLIC", "PRIVATE"],
      audit_actor_role: ["CREATIVE", "CLIENT", "ADMIN", "SYSTEM"],
      availability: ["AVAILABLE", "LIMITED", "UNAVAILABLE"],
      awaiting_client_reason: ["CHANGES_PROPOSED", "QUOTE_PROPOSED", "CLARIFICATION_REQUESTED"],
      billing_event_type: [
        "SUBSCRIPTION_CREATED",
        "PAYMENT_SUCCEEDED",
        "PAYMENT_FAILED",
        "SUBSCRIPTION_UPGRADED",
        "DOWNGRADE_SCHEDULED",
        "SUBSCRIPTION_EXPIRED",
        "SUBSCRIPTION_CANCELLED",
      ],
      brief_question_type: [
        "SHORT_TEXT",
        "LONG_TEXT",
        "SINGLE_CHOICE",
        "MULTIPLE_CHOICE",
        "DROPDOWN",
        "NUMBER",
        "URL",
        "FILE",
        "MULTIPLE_FILE",
        "VISUAL_SELECTION",
      ],
      checkout_reason: ["UPGRADE", "RENEW", "RECOVER", "RENEWAL"],
      checkout_status: ["PENDING", "SUCCEEDED", "FAILED", "MISMATCH", "SUPERSEDED"],
      commitment_mode: ["NONE", "CREATIVE_DEFAULT", "CUSTOM"],
      creative_link_type: ["PORTFOLIO", "LINKEDIN", "BEHANCE", "DRIBBBLE", "GITHUB", "OTHER"],
      currency: ["NGN", "USD", "GBP", "EUR"],
      declaration_resolution: ["PENDING", "CONFIRMED", "NOT_RECEIVED"],
      discipline: ["DESIGN", "DEVELOPMENT", "WRITING", "MOTION_MEDIA"],
      email_job_status: ["PENDING", "SENDING", "SENT", "FAILED", "SKIPPED"],
      modifier_kind: ["FIXED", "PERCENT"],
      notification_entity: ["REQUEST", "PROJECT", "SERVICE", "SUBSCRIPTION"],
      option_selection_mode: ["SINGLE", "MULTIPLE"],
      participant_role: ["CREATIVE", "CLIENT"],
      payment_method_type: ["BANK_TRANSFER", "PAYPAL", "MOBILE_MONEY", "CUSTOM"],
      price_state: ["CALCULATED", "ESTIMATED", "QUOTE_REQUIRED"],
      priced_item_type: ["PACKAGE", "ADDON", "OPTION"],
      pricing_mode: ["FIXED", "STARTING_FROM", "QUANTITY", "PACKAGE", "CUSTOM_QUOTE"],
      project_status: ["ACTIVE", "COMPLETED"],
      proposal_kind: ["CHANGES", "QUOTE"],
      proposal_status: ["PROPOSED", "ACCEPTED", "REJECTED", "SUPERSEDED", "EXPIRED"],
      request_response_type: [
        "CHANGE_REQUEST_NOTE",
        "CLIENT_CLARIFICATION",
        "CREATIVE_CLARIFICATION",
        "PROPOSAL_NOTE",
        "PROPOSAL_RESPONSE",
      ],
      request_status: [
        "SUBMITTED",
        "AWAITING_CLIENT",
        "ACCEPTED",
        "AWAITING_TERMS",
        "AWAITING_COMMITMENT",
        "AWAITING_PAYMENT_CONFIRMATION",
        "PARTIALLY_CONFIRMED",
        "READY_TO_START",
        "CONVERTED_TO_PROJECT",
        "DECLINED",
        "WITHDRAWN",
        "EXPIRED",
      ],
      revision_kind: ["NONE", "FIXED", "UNLIMITED"],
      service_lifecycle: ["DRAFT", "PUBLISHED", "UNAVAILABLE", "SUBSCRIPTION_INACTIVE", "ARCHIVED"],
      service_moderation: ["NORMAL", "PLATFORM_DISABLED"],
      subscription_market: ["NG", "INTL"],
      subscription_status: ["FREE", "ACTIVE", "PAST_DUE", "EXPIRED", "CANCELLED"],
      terms_acceptance_kind: ["SUBMISSION", "FINAL"],
      turnaround_unit: ["BUSINESS_DAYS", "CALENDAR_DAYS", "WEEKS"],
    },
  },
} as const;
