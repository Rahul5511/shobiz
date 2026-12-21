export interface RegistrationPreviewConfiguration {
  eventId: string;
  clientId: string;
  rules: { id: string; Field: string; Visible: boolean; Required: boolean; Order: number }[];
  status: 'Draft' | 'Published' | 'Closed';
  opens: string;
  closes: string;
  path: string;
  consent: string;
  message: string;
  logo?: string;
  banner?: string;
}
export interface PublishedPreview {
  config: RegistrationPreviewConfiguration;
  eventName: string;
  clientName: string;
}
