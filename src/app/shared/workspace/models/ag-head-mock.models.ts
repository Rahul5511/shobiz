/** Positional legacy fixture contract, contained at the existing workspace adapter boundary. */
export interface MockRecord {
  id: string;
  values: string[];
  details: Record<string, any>;
  eventId?: string;
  cityIds?: string[];
  version?: number;
  flow?: string;
  created?: string;
  history?: Record<string, string>[];
}
export interface MockManager {
  id: string;
  name: string;
  roles: string[];
  status: string;
}
