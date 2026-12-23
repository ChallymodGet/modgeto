-- Phase 12b (D-066): Modgeto's own monthly charge to the saved card. Added on
-- its own because a new enum value can't be used in the transaction that adds it.
alter type public.checkout_reason add value 'RENEWAL';
