export interface Place {
  id: string;
  name: string;
  slug: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  website: string;
  city_code: string;
  state_code: string;
  services: string;
  isDeleted: string;
  lat: string;
  lng: string;
  distance: string;
}

export interface ApiResponse {
  state: string;
  city: string;
  lat: string;
  lng: string;
  places: Place[];
}

export interface ScrapeProgress {
  total: number;
  completed: number;
  currentCity: string;
  results: Place[];
  errors: string[];
  status: "idle" | "running" | "done" | "error";
}
