/**
 * Complete Database TypeScript definitions representing the Supabase PostgreSQL
 * schema for OrgFinance after Migration 018 (Production Readiness & Security).
 *
 * Generated and validated by m1_exp_3 for Milestone 1.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type OrganizationRole = 'owner' | 'admin' | 'member'
export type TransactionType =
  | 'income'
  | 'expense_business'
  | 'expense_personal'
  | 'held_allocate'
  | 'held_return'
  | 'transfer'
export type FundedByType = 'business' | 'personal'
export type KeepAliveStatus = 'success' | 'error' | 'warning'
export type ReimbursementStatus = 'pending' | 'approved' | 'paid' | 'rejected'

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          full_name: string | null
          avatar_url: string | null
          created_at: string
        }
        Insert: {
          id: string
          full_name?: string | null
          avatar_url?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          full_name?: string | null
          avatar_url?: string | null
          created_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          id: string
          name: string
          description: string | null
          owner_id: string
          currency: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          owner_id: string
          currency?: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          owner_id?: string
          currency?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'organizations_owner_id_fkey'
            columns: ['owner_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      organization_members: {
        Row: {
          organization_id: string
          user_id: string
          role: OrganizationRole
          invited_by: string | null
          created_at: string
          is_active: boolean
          deactivated_at: string | null
        }
        Insert: {
          organization_id: string
          user_id: string
          role: OrganizationRole
          invited_by?: string | null
          created_at?: string
          is_active?: boolean
          deactivated_at?: string | null
        }
        Update: {
          organization_id?: string
          user_id?: string
          role?: OrganizationRole
          invited_by?: string | null
          created_at?: string
          is_active?: boolean
          deactivated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'organization_members_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organization_members_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'organization_members_invited_by_fkey'
            columns: ['invited_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      transactions: {
        Row: {
          id: string
          organization_id: string
          user_id: string | null
          type: TransactionType
          amount: number
          description: string | null
          category: string | null
          funded_by_type: FundedByType
          funded_by_user_id: string | null
          updated_by_user_id: string | null
          occurred_at: string
          created_at: string
          updated_at: string
          is_initial: boolean
          is_capital: boolean
          category_id: string | null
          account_id: string | null
          transfer_to_account_id: string | null
          mirrored_from_tx_id: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          user_id?: string | null
          type: TransactionType
          amount: number
          description?: string | null
          category?: string | null
          funded_by_type?: FundedByType
          funded_by_user_id?: string | null
          updated_by_user_id?: string | null
          occurred_at?: string
          created_at?: string
          updated_at?: string
          is_initial?: boolean
          is_capital?: boolean
          category_id?: string | null
          account_id?: string | null
          transfer_to_account_id?: string | null
          mirrored_from_tx_id?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string | null
          type?: TransactionType
          amount?: number
          description?: string | null
          category?: string | null
          funded_by_type?: FundedByType
          funded_by_user_id?: string | null
          updated_by_user_id?: string | null
          occurred_at?: string
          created_at?: string
          updated_at?: string
          is_initial?: boolean
          is_capital?: boolean
          category_id?: string | null
          account_id?: string | null
          transfer_to_account_id?: string | null
          mirrored_from_tx_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'transactions_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_funded_by_user_id_fkey'
            columns: ['funded_by_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_updated_by_user_id_fkey'
            columns: ['updated_by_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'transaction_categories'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_account_id_fkey'
            columns: ['account_id']
            isOneToOne: false
            referencedRelation: 'wallet_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_transfer_to_account_id_fkey'
            columns: ['transfer_to_account_id']
            isOneToOne: false
            referencedRelation: 'wallet_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transactions_mirrored_from_tx_id_fkey'
            columns: ['mirrored_from_tx_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      transaction_categories: {
        Row: {
          id: string
          organization_id: string
          normalized_name: string
          aliases: string[] | null
          is_custom: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          normalized_name: string
          aliases?: string[] | null
          is_custom?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          normalized_name?: string
          aliases?: string[] | null
          is_custom?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transaction_categories_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_accounts: {
        Row: {
          id: string
          organization_id: string
          name: string
          starting_value: number
          is_active: boolean
          linked_org_id: string | null
          linked_org_balance: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          starting_value?: number
          is_active?: boolean
          linked_org_id?: string | null
          linked_org_balance?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          starting_value?: number
          is_active?: boolean
          linked_org_id?: string | null
          linked_org_balance?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_accounts_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_accounts_linked_org_id_fkey'
            columns: ['linked_org_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
        ]
      }
      invite_codes: {
        Row: {
          id: string
          organization_id: string
          code: string
          created_by: string | null
          created_at: string
          max_uses: number | null
          current_uses: number
          is_active: boolean
        }
        Insert: {
          id?: string
          organization_id: string
          code: string
          created_by?: string | null
          created_at?: string
          max_uses?: number | null
          current_uses?: number
          is_active?: boolean
        }
        Update: {
          id?: string
          organization_id?: string
          code?: string
          created_by?: string | null
          created_at?: string
          max_uses?: number | null
          current_uses?: number
          is_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'invite_codes_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'invite_codes_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      keep_alive_logs: {
        Row: {
          id: string
          executed_at: string
          database_active: boolean
          organization_count: number
          transaction_count: number
          response_time_ms: number
          status: KeepAliveStatus
          error_message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          executed_at?: string
          database_active?: boolean
          organization_count: number
          transaction_count: number
          response_time_ms: number
          status: KeepAliveStatus
          error_message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          executed_at?: string
          database_active?: boolean
          organization_count?: number
          transaction_count?: number
          response_time_ms?: number
          status?: KeepAliveStatus
          error_message?: string | null
          created_at?: string
        }
        Relationships: []
      }
      reimbursement_requests: {
        Row: {
          id: string
          organization_id: string
          transaction_id: string | null
          from_user_id: string
          to_user_id: string | null
          amount: number
          status: ReimbursementStatus
          approval_required: boolean
          notes: string | null
          created_at: string
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          id?: string
          organization_id: string
          transaction_id?: string | null
          from_user_id: string
          to_user_id?: string | null
          amount: number
          status?: ReimbursementStatus
          approval_required?: boolean
          notes?: string | null
          created_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          id?: string
          organization_id?: string
          transaction_id?: string | null
          from_user_id?: string
          to_user_id?: string | null
          amount?: number
          status?: ReimbursementStatus
          approval_required?: boolean
          notes?: string | null
          created_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'reimbursement_requests_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reimbursement_requests_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reimbursement_requests_from_user_id_fkey'
            columns: ['from_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reimbursement_requests_to_user_id_fkey'
            columns: ['to_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reimbursement_requests_resolved_by_fkey'
            columns: ['resolved_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      user_contributions: {
        Row: {
          organization_id: string
          user_id: string
          total_contributed: number
          total_received: number
          net_balance: number
          last_calculated_at: string | null
        }
        Insert: {
          organization_id: string
          user_id: string
          total_contributed?: number
          total_received?: number
          last_calculated_at?: string | null
        }
        Update: {
          organization_id?: string
          user_id?: string
          total_contributed?: number
          total_received?: number
          last_calculated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'user_contributions_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'user_contributions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      transaction_allocations: {
        Row: {
          transaction_id: string
          user_id: string
          allocated_amount: number
          allocation_reason: string | null
          created_at: string
        }
        Insert: {
          transaction_id: string
          user_id: string
          allocated_amount: number
          allocation_reason?: string | null
          created_at?: string
        }
        Update: {
          transaction_id?: string
          user_id?: string
          allocated_amount?: number
          allocation_reason?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transaction_allocations_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transaction_allocations_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      salary_schedules: {
        Row: {
          id: string
          organization_id: string
          member_user_id: string
          monthly_amount: number
          pay_day: number
          is_active: boolean
          last_accrued_month: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          member_user_id: string
          monthly_amount: number
          pay_day?: number
          is_active?: boolean
          last_accrued_month?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          member_user_id?: string
          monthly_amount?: number
          pay_day?: number
          is_active?: boolean
          last_accrued_month?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'salary_schedules_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_schedules_member_user_id_fkey'
            columns: ['member_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      salary_ledger: {
        Row: {
          id: string
          organization_id: string
          entry_type: 'accrual' | 'payout'
          recipient_user_id: string | null
          recipient_name: string | null
          amount: number
          period_month: string | null
          schedule_id: string | null
          transaction_id: string | null
          applies_to_accrual: boolean
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          entry_type: 'accrual' | 'payout'
          recipient_user_id?: string | null
          recipient_name?: string | null
          amount: number
          period_month?: string | null
          schedule_id?: string | null
          transaction_id?: string | null
          applies_to_accrual?: boolean
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          entry_type?: 'accrual' | 'payout'
          recipient_user_id?: string | null
          recipient_name?: string | null
          amount?: number
          period_month?: string | null
          schedule_id?: string | null
          transaction_id?: string | null
          applies_to_accrual?: boolean
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'salary_ledger_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_ledger_recipient_user_id_fkey'
            columns: ['recipient_user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_ledger_schedule_id_fkey'
            columns: ['schedule_id']
            isOneToOne: false
            referencedRelation: 'salary_schedules'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'salary_ledger_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_schedules: {
        Row: {
          id: string
          organization_id: string
          user_id: string
          kind: 'income' | 'bill'
          bill_mode: 'fixed_auto' | 'variable_prompt'
          title: string
          amount: number | null
          account_id: string | null
          category_id: string | null
          category: string | null
          notes: string | null
          frequency: 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly' | 'yearly'
          day_of_month: number | null
          second_day_of_month: number | null
          month_of_year: number | null
          next_due_date: string
          is_active: boolean
          last_processed_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          user_id: string
          kind: 'income' | 'bill'
          bill_mode?: 'fixed_auto' | 'variable_prompt'
          title: string
          amount?: number | null
          account_id?: string | null
          category_id?: string | null
          category?: string | null
          notes?: string | null
          frequency: 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly' | 'yearly'
          day_of_month?: number | null
          second_day_of_month?: number | null
          month_of_year?: number | null
          next_due_date: string
          is_active?: boolean
          last_processed_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string
          kind?: 'income' | 'bill'
          bill_mode?: 'fixed_auto' | 'variable_prompt'
          title?: string
          amount?: number | null
          account_id?: string | null
          category_id?: string | null
          category?: string | null
          notes?: string | null
          frequency?: 'weekly' | 'biweekly' | 'semi_monthly' | 'monthly' | 'yearly'
          day_of_month?: number | null
          second_day_of_month?: number | null
          month_of_year?: number | null
          next_due_date?: string
          is_active?: boolean
          last_processed_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_schedules_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_schedules_account_id_fkey'
            columns: ['account_id']
            isOneToOne: false
            referencedRelation: 'wallet_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_schedules_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'transaction_categories'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_schedule_runs: {
        Row: {
          id: string
          schedule_id: string
          organization_id: string
          due_date: string
          status: 'posted' | 'pending_confirmation' | 'skipped'
          expected_amount: number | null
          posted_amount: number | null
          transaction_id: string | null
          processed_at: string
        }
        Insert: {
          id?: string
          schedule_id: string
          organization_id: string
          due_date: string
          status: 'posted' | 'pending_confirmation' | 'skipped'
          expected_amount?: number | null
          posted_amount?: number | null
          transaction_id?: string | null
          processed_at?: string
        }
        Update: {
          id?: string
          schedule_id?: string
          organization_id?: string
          due_date?: string
          status?: 'posted' | 'pending_confirmation' | 'skipped'
          expected_amount?: number | null
          posted_amount?: number | null
          transaction_id?: string | null
          processed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_schedule_runs_schedule_id_fkey'
            columns: ['schedule_id']
            isOneToOne: false
            referencedRelation: 'wallet_schedules'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_schedule_runs_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_schedule_runs_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_utang: {
        Row: {
          id: string
          organization_id: string
          user_id: string
          direction: 'lent' | 'borrowed'
          person_name: string
          principal_amount: number
          paid_amount: number
          status: 'open' | 'partial' | 'settled'
          occurred_date: string
          due_date: string | null
          account_id: string | null
          initial_transaction_id: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          user_id: string
          direction: 'lent' | 'borrowed'
          person_name: string
          principal_amount: number
          paid_amount?: number
          status?: 'open' | 'partial' | 'settled'
          occurred_date?: string
          due_date?: string | null
          account_id?: string | null
          initial_transaction_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string
          direction?: 'lent' | 'borrowed'
          person_name?: string
          principal_amount?: number
          paid_amount?: number
          status?: 'open' | 'partial' | 'settled'
          occurred_date?: string
          due_date?: string | null
          account_id?: string | null
          initial_transaction_id?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_utang_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_utang_account_id_fkey'
            columns: ['account_id']
            isOneToOne: false
            referencedRelation: 'wallet_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_utang_initial_transaction_id_fkey'
            columns: ['initial_transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_utang_payments: {
        Row: {
          id: string
          utang_id: string
          organization_id: string
          amount: number
          paid_at: string
          account_id: string | null
          transaction_id: string | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          utang_id: string
          organization_id: string
          amount: number
          paid_at?: string
          account_id?: string | null
          transaction_id?: string | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          utang_id?: string
          organization_id?: string
          amount?: number
          paid_at?: string
          account_id?: string | null
          transaction_id?: string | null
          notes?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_utang_payments_utang_id_fkey'
            columns: ['utang_id']
            isOneToOne: false
            referencedRelation: 'wallet_utang'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_utang_payments_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_utang_payments_account_id_fkey'
            columns: ['account_id']
            isOneToOne: false
            referencedRelation: 'wallet_accounts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_utang_payments_transaction_id_fkey'
            columns: ['transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['id']
          },
        ]
      }
      wallet_notifications: {
        Row: {
          id: string
          organization_id: string
          user_id: string
          type:
            | 'income_received'
            | 'income_due_prompt'
            | 'bill_auto_paid'
            | 'bill_due_prompt'
            | 'utang_overdue'
          title: string
          body: string
          action_url: string | null
          schedule_run_id: string | null
          utang_id: string | null
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          user_id: string
          type:
            | 'income_received'
            | 'income_due_prompt'
            | 'bill_auto_paid'
            | 'bill_due_prompt'
            | 'utang_overdue'
          title: string
          body: string
          action_url?: string | null
          schedule_run_id?: string | null
          utang_id?: string | null
          is_read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          user_id?: string
          type?:
            | 'income_received'
            | 'income_due_prompt'
            | 'bill_auto_paid'
            | 'bill_due_prompt'
            | 'utang_overdue'
          title?: string
          body?: string
          action_url?: string | null
          schedule_run_id?: string | null
          utang_id?: string | null
          is_read?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_notifications_organization_id_fkey'
            columns: ['organization_id']
            isOneToOne: false
            referencedRelation: 'organizations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_notifications_schedule_run_id_fkey'
            columns: ['schedule_run_id']
            isOneToOne: false
            referencedRelation: 'wallet_schedule_runs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wallet_notifications_utang_id_fkey'
            columns: ['utang_id']
            isOneToOne: false
            referencedRelation: 'wallet_utang'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_org_member_emails: {
        Args: {
          p_org_id: string
        }
        Returns: {
          user_id: string
          email: string | null
        }[]
      }
      deactivate_member: {
        Args: {
          p_organization_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      reactivate_member: {
        Args: {
          p_organization_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      transfer_organization_ownership: {
        Args: {
          p_org_id: string
          p_new_owner_id: string
        }
        Returns: void
      }
      use_invite_code: {
        Args: {
          p_code: string
          p_user_id: string
        }
        Returns: {
          organization_id: string | null
          organization_name: string | null
          success: boolean
          error_message: string | null
        }[]
      }
      get_or_create_category: {
        Args: {
          p_org_id: string
          p_input_name: string
          p_max_distance?: number
        }
        Returns: string | null
      }
      levenshtein_distance: {
        Args: {
          s1: string
          s2: string
        }
        Returns: number
      }
      fn_is_org_member: {
        Args: {
          p_org_id: string
        }
        Returns: boolean
      }
      fn_has_org_role: {
        Args: {
          p_org_id: string
          p_roles: string[]
        }
        Returns: boolean
      }
      get_member_business_held: {
        Args: {
          p_org_id: string
          p_user_id: string
        }
        Returns: number
      }
      process_due_salary_accruals: {
        Args: {
          p_org_id?: string | null
        }
        Returns: {
          accrued_count: number
        }[]
      }
      record_salary_payout: {
        Args: {
          p_org_id: string
          p_actor_user_id: string
          p_funded_by_user_id: string
          p_recipient_user_id: string | null
          p_recipient_name: string | null
          p_amount: number
          p_occurred_at: string
          p_category_id: string | null
          p_applies_to_accrual?: boolean
          p_notes?: string | null
        }
        Returns: Json
      }
      compute_next_schedule_date: {
        Args: {
          p_current: string
          p_frequency: string
          p_day_of_month?: number | null
          p_second_day_of_month?: number | null
          p_month_of_year?: number | null
        }
        Returns: string
      }
      process_due_wallet_schedules: {
        Args: {
          p_org_id?: string | null
        }
        Returns: {
          processed_count: number
        }[]
      }
      confirm_variable_bill_run: {
        Args: {
          p_org_id: string
          p_run_id: string
          p_user_id: string
          p_actual_amount: number
          p_account_id: string
          p_notes?: string | null
        }
        Returns: {
          transaction_id: string
        }[]
      }
      create_wallet_utang: {
        Args: {
          p_org_id: string
          p_user_id: string
          p_direction: string
          p_person_name: string
          p_amount: number
          p_occurred_date: string
          p_due_date?: string | null
          p_sync_to_wallet?: boolean
          p_account_id?: string | null
          p_notes?: string | null
        }
        Returns: {
          utang_id: string
          transaction_id: string | null
        }[]
      }
      record_utang_payment: {
        Args: {
          p_org_id: string
          p_utang_id: string
          p_user_id: string
          p_amount: number
          p_sync_to_wallet?: boolean
          p_account_id?: string | null
          p_notes?: string | null
        }
        Returns: {
          payment_id: string
          transaction_id: string | null
          new_status: string
        }[]
      }
    }
    Enums: {
      organization_role: OrganizationRole
      transaction_type: TransactionType
      funded_by_type: FundedByType
      keep_alive_status: KeepAliveStatus
      reimbursement_status: ReimbursementStatus
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

/**
 * Convenience Table Alias: "invitations" aliases to "invite_codes"
 */
export type InvitationsTable = Database['public']['Tables']['invite_codes']

/**
 * Generic Supabase helper types
 */
export type Tables<
  PublicTableNameOrOptions extends
    | keyof (Database['public']['Tables'] & Database['public']['Views'])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions['schema']]['Tables'] &
        Database[PublicTableNameOrOptions['schema']]['Views'])
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions['schema']]['Tables'] &
      Database[PublicTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (Database['public']['Tables'] &
        Database['public']['Views'])
    ? (Database['public']['Tables'] &
        Database['public']['Views'])[PublicTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof Database['public']['Tables']
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions['schema']]['Tables']
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof Database['public']['Tables']
    ? Database['public']['Tables'][PublicTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof Database['public']['Tables']
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions['schema']]['Tables']
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof Database['public']['Tables']
    ? Database['public']['Tables'][PublicTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  PublicEnumNameOrOptions extends
    | keyof Database['public']['Enums']
    | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = PublicEnumNameOrOptions extends { schema: keyof Database }
  ? Database[PublicEnumNameOrOptions['schema']]['Enums'][EnumName]
  : PublicEnumNameOrOptions extends keyof Database['public']['Enums']
    ? Database['public']['Enums'][PublicEnumNameOrOptions]
    : never

// Convenience Model Type Aliases
export type Profile = Tables<'profiles'>
export type Organization = Tables<'organizations'>
export type OrganizationMember = Tables<'organization_members'>
export type Transaction = Tables<'transactions'>
export type TransactionCategory = Tables<'transaction_categories'>
export type WalletAccount = Tables<'wallet_accounts'>
export type InviteCode = Tables<'invite_codes'>
export type KeepAliveLog = Tables<'keep_alive_logs'>
export type ReimbursementRequest = Tables<'reimbursement_requests'>
export type SalarySchedule = Tables<'salary_schedules'>
export type SalaryLedgerEntry = Tables<'salary_ledger'>
export type WalletScheduleRow = Tables<'wallet_schedules'>
export type WalletScheduleRunRow = Tables<'wallet_schedule_runs'>
export type WalletUtangRow = Tables<'wallet_utang'>
export type WalletUtangPaymentRow = Tables<'wallet_utang_payments'>
export type WalletNotificationRow = Tables<'wallet_notifications'>
