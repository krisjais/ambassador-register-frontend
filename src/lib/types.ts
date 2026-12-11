export const YEAR_OF_STUDY_OPTIONS = [
  'First Year',
  'Second Year',
  'Third Year',
  'Fourth Year',
  'Postgraduate',
  'Other',
] as const;

export type YearOfStudy = (typeof YEAR_OF_STUDY_OPTIONS)[number];
export type ApplicationStatus = 'Registered' | 'Pending Review' | 'Approved' | 'Rejected';
export type RegistrationSource = 'qr' | 'referral' | 'direct';
export type AdminRole = 'super_admin' | 'reviewer';

export const FORM_FIELD_TYPES = [
  'text',
  'textarea',
  'email',
  'tel',
  'url',
  'number',
  'select',
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export interface FormFieldConfig {
  key: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  required: boolean;
  enabled: boolean;
  isBuiltIn: boolean;
  options?: string[];
}

export interface BenefitItem {
  title: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface PublicEventConfig {
  eventName: string;
  eventSubtitle: string;
  eventDates: string;
  eventLocation: string;
  programIntroduction: string;
  registrationDeadline: string;
  isRegistrationOpen: boolean;
  deadlinePassed: boolean;
  canAcceptRegistrations: boolean;
  closedMessage: string;
  defaultQrCampaign: string;
  registrationFields: FormFieldConfig[];
  benefits: BenefitItem[];
  responsibilities: string[];
  eligibilityCriteria: string[];
  faqs: FaqItem[];
  contact: {
    email: string;
    phone: string;
    officeHours: string;
    coordinatorName: string;
  };
  publicAppUrl: string;
}

export interface RegistrationResponse {
  applicationId: string;
  fullName: string;
  status: ApplicationStatus;
  confirmationEmailSent: boolean;
  notice: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

export interface DashboardStats {
  totalApplications: number;
  participatingColleges: number;
  qrRegistrations: number;
  directRegistrations: number;
}

export interface ApplicationRecord {
  _id: string;
  applicationId: string;
  fullName?: string;
  email?: string;
  phone?: string;
  city?: string;
  collegeName?: string;
  courseDegree?: string;
  yearOfStudy?: string;
  linkedinUrl?: string;
  approachedBy?: string;
  customFields?: Record<string, string>;
  agreedToTerms: boolean;
  consentedToDataProcessing: boolean;
  source: RegistrationSource;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referredByCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress: string;
  createdAt: string;
}
