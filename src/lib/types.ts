export const YEAR_OF_STUDY_OPTIONS = [
  'First Year',
  'Second Year',
  'Third Year',
  'Fourth Year',
  'Postgraduate',
  'Other',
] as const;

export type YearOfStudy = (typeof YEAR_OF_STUDY_OPTIONS)[number];
export type ApplicationStatus = 'Pending Review' | 'Approved' | 'Rejected';
export type RegistrationSource = 'qr' | 'referral' | 'direct';
export type AdminRole = 'super_admin' | 'reviewer';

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
  pendingApplications: number;
  approvedApplications: number;
  rejectedApplications: number;
  participatingColleges: number;
  qrRegistrations: number;
  referralRegistrations: number;
}

export interface ApplicationRecord {
  _id: string;
  applicationId: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  collegeName: string;
  courseDegree: string;
  yearOfStudy: YearOfStudy;
  linkedinUrl?: string;
  approachedBy?: string;
  agreedToTerms: boolean;
  consentedToDataProcessing: boolean;
  status: ApplicationStatus;
  source: RegistrationSource;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referredByCode?: string;
  ambassadorId?: string;
  referralCode?: string;
  referralLink?: string;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  reviewNote?: string;
  confirmationEmailSent: boolean;
  approvalEmailSent: boolean;
  lastEmailError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralStatItem {
  _id: string;
  applicationId: string;
  fullName: string;
  email: string;
  collegeName: string;
  city: string;
  ambassadorId: string;
  referralCode: string;
  referralLink: string;
  approvedAt: string;
  totalReferrals: number;
  approvedReferrals: number;
  pendingReferrals: number;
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
