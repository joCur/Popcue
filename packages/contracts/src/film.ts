export type ReleaseType = "premiere" | "limited" | "theatrical" | "digital" | "physical" | "tv";

// A release of a film in one country.
export interface Release {
  // Calendar day as YYYY-MM-DD.
  date: string;
  type: ReleaseType;
}
