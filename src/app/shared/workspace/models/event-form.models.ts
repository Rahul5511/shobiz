export interface EventCity {
  country: string;
  state: string;
  city: string;
  stage: string;
  status: string;
  start: string;
  end: string;
  pax: number | '';
  venue: string;
  dbRequired: string;
  responseRequired: string;
  checkInRequired: string;
}

export interface EventRequirementEntry {
  author: string;
  at: string;
  city: string;
  remarks: string;
  files: { name: string; data: string }[];
}

export interface EventCityListRow extends EventCity {
  clientContact: string;
  sheetId: string;
}

export interface EventPerson {
  name: string;
  designation: string;
  email: string;
  phone1: string;
  phone2: string;
  portalAccess: string;
  extra: { label: string; value: string }[];
}
