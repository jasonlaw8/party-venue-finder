/** Shapes returned by the database read models (see supabase/migrations/*_read_models.sql). */
import type { QuoteInput, QuoteResult } from "@/lib/quote/engine";

export type Requirement = { key: string; level: "must" | "prefer" };

export type DateOption = { id: string; local_date: string; start_time: string; starts_at: string };

export type Brief = {
  request_id: string;
  status: string;
  revision_no: number;
  kind: "meal" | "activity" | "either";
  occasion: string;
  area_label: string;
  place_id: string;
  radius_km: number;
  time_zone: string;
  headcount_min: number;
  headcount_max: number;
  includes_minors: boolean;
  participants: number | null;
  duration_minutes: number;
  dates_flexible: boolean;
  flexibility_note: string | null;
  budget_type: "none" | "total" | "per_person";
  budget_cents: number | null;
  budget_strict: boolean;
  payer: "organizer" | "guests" | "split";
  seating: string;
  privacy: string;
  privacy_required: boolean;
  service_style: string;
  separate_checks: boolean;
  dietary_notes: string | null;
  activity_notes: string | null;
  requirements: Requirement[];
  notes: string | null;
  response_deadline_at: string;
  published_at: string;
  date_options: DateOption[];
};

export type OfferLink = { label: string; url: string };

export type OfferVersion = {
  id: string;
  version_no: number;
  request_revision_no: number;
  space_id: string;
  space_name: string;
  space_kind: string;
  date_option_id: string | null;
  is_alternative_date: boolean;
  local_date: string;
  start_time: string;
  end_time: string;
  time_zone: string;
  starts_at: string;
  ends_at: string;
  headcount_min: number;
  headcount_max: number;
  headcount_basis: number;
  price_type: QuoteResult["price_type"];
  quote: QuoteResult;
  total_cents: number;
  due_now_cents: number;
  payer: string;
  seating: string | null;
  service_style: string | null;
  inclusions: string | null;
  bar_rules: string | null;
  check_rules: string | null;
  guarantee: string | null;
  cancellation_terms: string | null;
  venue_note: string | null;
  links: OfferLink[];
  verified_requirements: Record<string, boolean>;
  availability_status: "confirmed" | "hold" | "pending_recheck";
  availability_as_of: string;
  hold_until: string | null;
  expires_at: string;
  final_headcount_days: number;
  published_at: string;
  handoff_url?: string | null;
  handoff_instructions?: string | null;
  event_contact_name?: string | null;
  event_contact_phone?: string | null;
};

export type OfferFit = {
  must_haves: { key: string; confirmed: boolean }[];
  preferences: { key: string; met: boolean }[];
  privacy_met: boolean;
  privacy_required: boolean;
  minors_confirmed: boolean;
  covers_headcount: boolean;
  is_alternative_date: boolean;
  written_for_current_brief: boolean;
};

export type Attachment = { id: string; file_name: string; mime_type: string; size_bytes: number };

export type Message = { id: string; sender_role: "organizer" | "venue"; body: string; created_at: string };

export type Thread = {
  thread_id: string;
  location_id: string;
  venue_name: string;
  unread: number;
  messages: Message[];
};

export type Offer = {
  proposal_id: string;
  label: string;
  status: string;
  status_reason: string | null;
  needs_reconfirmation: boolean;
  is_expired: boolean;
  created_at: string;
  location: {
    id: string;
    name: string;
    venue_type: string;
    city: string | null;
    area: string | null;
    description: string | null;
    website_url: string | null;
    address?: string;
    phone?: string | null;
  };
  version: OfferVersion;
  fit: OfferFit;
  attachments: Attachment[];
  thread?: Thread | null;
  quote_input?: QuoteInput;
  version_count?: number;
};

export type BookingChange = {
  id: string;
  seq: number;
  proposed_by_role: "organizer" | "venue";
  new_headcount: number | null;
  new_local_date: string | null;
  new_start_time: string | null;
  new_end_time: string | null;
  new_total_cents: number | null;
  note: string | null;
  status: "proposed" | "accepted" | "rejected" | "withdrawn";
  created_at: string;
  responded_at: string | null;
};

export type Booking = {
  id: string;
  reference: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  request_id: string;
  proposal_id: string;
  location_id: string;
  headcount: number;
  starts_at: string;
  ends_at: string;
  total_cents: number;
  change_seq: number;
  /** The accepted offer version exactly as it was when the venue confirmed. */
  terms: OfferVersion & { venue_name: string; venue_address: string };
  final_headcount_due_at: string | null;
  venue_reference: string | null;
  confirmed_at: string;
  deposit_status: string;
  payment_verification: string | null;
  payment_note: string | null;
  cancelled_at: string | null;
  cancelled_by_role: string | null;
  cancel_reason: string | null;
  refund_status: string;
  refund_note: string | null;
  outcome_recorded_at: string | null;
  time_zone: string;
  changes: BookingChange[];
  occasion?: string;
  invitation_id?: string;
  contact_name?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
};

export type Selection = {
  id: string;
  status: string;
  proposal_id: string;
  version_id: string;
  confirm_by: string;
  created_at: string;
  resolution_reason?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  contact_email?: string | null;
};

export type OrganizerRequestSummary = {
  id: string;
  occasion: string;
  status: string;
  kind: string;
  area_label: string;
  headcount_min: number;
  headcount_max: number;
  time_zone: string;
  response_deadline_at: string;
  published_at: string;
  first_date: string | null;
  offers: number;
  unread: number;
  booking_reference: string | null;
};

export type ShareLink = {
  id: string;
  label: string | null;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  active: boolean;
};

export type OrganizerRequest = {
  request: Brief & { closed_reason: string | null; closed_at: string | null; waves_sent: number; accepting_offers: boolean };
  max_offers: number;
  offers: Offer[];
  questions: Thread[];
  selection: Selection | null;
  booking: Booking | null;
  matching: {
    waves_sent: number;
    invited: number;
    working: number;
    passed: number;
    evaluated: number;
    exclusions: { reason: string; venues: number }[];
  };
  shares: ShareLink[];
};

export type SharedShortlist = {
  label: string | null;
  expires_at: string;
  request: Pick<
    Brief,
    | "occasion" | "status" | "kind" | "area_label" | "time_zone" | "headcount_min" | "headcount_max" | "duration_minutes"
    | "budget_type" | "budget_cents" | "budget_strict" | "payer" | "privacy" | "privacy_required" | "requirements" | "date_options"
  >;
  offers: Offer[];
};

export type Capabilities = { propose: boolean; manage: boolean; confirm: boolean; billing: boolean; access: boolean };

export type VenueHome = {
  joined: number;
  billing_mode: "free_pilot" | "paid";
  organizations: {
    id: string;
    name: string;
    status: string;
    role: string;
    can_confirm: boolean;
    can_manage_billing: boolean;
    membership_id: string;
    notify_opportunities: boolean;
  }[];
  locations: {
    id: string;
    org_id: string;
    name: string;
    status: string;
    opted_in: boolean;
    status_note: string | null;
    venue_type: string;
    live: boolean;
    spaces: number;
    open_invitations: number;
    awaiting_confirmation: number;
    upcoming_bookings: number;
    can: Capabilities;
  }[];
};

export type Slots = { max: number; taken: number; mine: boolean };

export type InboxItem = {
  invitation_id: string;
  status: string;
  wave: number;
  invited_at: string;
  snoozed_until: string | null;
  reasons: string[];
  needs_verification: string[];
  request_status: string;
  occasion: string;
  kind: string;
  area_label: string;
  headcount_min: number;
  headcount_max: number;
  time_zone: string;
  budget_type: string;
  budget_cents: number | null;
  payer: string;
  response_deadline_at: string;
  open: boolean;
  first_date: string | null;
  date_count: number;
  slots: Slots;
  my_offers: number;
  needs_reconfirmation: boolean;
  unread: number;
};

export type Space = {
  id: string;
  name: string;
  kind: string;
  seated_capacity: number | null;
  standing_capacity: number | null;
  active_capacity: number | null;
  fb_minimum_cents: number | null;
  room_fee_cents: number | null;
  features: Record<string, string>;
  offers_meal: boolean;
  offers_activity: boolean;
};

export type OfferTemplate = { id: string; name: string; space_id: string | null; payload: Record<string, unknown> };

export type VenueOpportunity = {
  invitation: {
    id: string;
    status: string;
    wave: number;
    invited_at: string;
    reasons: string[];
    needs_verification: string[];
    pass_reason: string | null;
    snoozed_until: string | null;
    matched_space_id: string | null;
  };
  brief: Brief;
  can_propose: boolean;
  blocked_reason: string | null;
  slots: Slots;
  location: {
    id: string;
    name: string;
    time_zone: string;
    booking_url: string | null;
    phone: string | null;
    default_cancellation_terms: string | null;
    features: Record<string, string>;
    age_policy: string;
    can: { propose: boolean; confirm: boolean };
  };
  spaces: Space[];
  templates: OfferTemplate[];
  offers: Offer[];
  thread: Thread | null;
  selection: Selection | null;
  booking: Booking | null;
};

export type AwaitingSelection = {
  selection_id: string;
  invitation_id: string;
  proposal_id: string;
  label: string;
  occasion: string;
  confirm_by: string;
  selected_at: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  headcount: number;
  space_name: string;
  total_cents: number;
  due_now_cents: number;
  price_type: string;
  handoff_url: string | null;
};

export type VenueBookings = { can_confirm: boolean; awaiting: AwaitingSelection[]; bookings: Booking[] };

export type VenueUsage = {
  billing_mode: "free_pilot" | "paid";
  free_proposals_per_period: number;
  subscription_price_cents: number;
  period_start: string;
  period_end: string;
  used: number;
  subscription_status: string;
  subscription_period_end: string | null;
  can_manage_billing: boolean;
  entries: { created_at: string; kind: string; quantity: number; period_start: string; note: string | null; occasion: string | null }[];
};

export type PublicConfig = {
  billing_mode: "free_pilot" | "paid";
  free_proposals_per_period: number;
  subscription_price_cents: number;
  max_offers: number;
  wave_size: number;
  response_window_hours: number;
  support_email: string | null;
  areas: {
    id: string;
    slug: string;
    name: string;
    region: string;
    time_zone: string;
    accepting_requests: boolean;
    places: { id: string; name: string }[];
  }[];
};

export type TeamMember = {
  membership_id: string;
  user_id: string;
  is_me: boolean;
  email: string;
  full_name: string | null;
  role: "owner" | "manager" | "sales";
  can_confirm: boolean;
  can_manage_billing: boolean;
  all_locations: boolean;
  location_ids: string[];
  joined_at: string;
};

export type TeamInvite = {
  id: string;
  email: string;
  role: "owner" | "manager" | "sales";
  can_confirm: boolean;
  can_manage_billing: boolean;
  all_locations: boolean;
  location_ids: string[];
  created_at: string;
  expires_at: string;
};

export type VenueTeam = {
  org: { id: string; name: string; status: string };
  locations: { id: string; name: string }[];
  members: TeamMember[];
  invites: TeamInvite[];
};

/** Rows read straight from the settings tables (row-level security applies). */
export type LocationRow = {
  id: string;
  org_id: string;
  name: string;
  venue_type: string;
  description: string | null;
  address_line: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  place_id: string | null;
  time_zone: string;
  phone: string | null;
  website_url: string | null;
  booking_url: string | null;
  booking_system: string | null;
  status: string;
  opted_in: boolean;
  min_notice_hours: number;
  age_policy: string;
  features: Record<string, string>;
  default_cancellation_terms: string | null;
  referral_code: string;
  status_note: string | null;
};

export type SpaceRow = Space & { description: string | null; min_guests: number; active: boolean; position: number };

export type ServiceWindowRow = { id: string; weekday: number; start_time: string; end_time: string; space_id: string | null };

export type BlackoutRow = { id: string; space_id: string | null; start_date: string; end_date: string; reason: string | null };
