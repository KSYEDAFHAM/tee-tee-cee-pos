export interface IndianState {
  code: string;
  name: string;
}

export const INDIAN_STATES: IndianState[] = [
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "29", name: "Karnataka" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "36", name: "Telangana" },
  { code: "27", name: "Maharashtra" },
  { code: "30", name: "Goa" },
  { code: "24", name: "Gujarat" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "19", name: "West Bengal" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "10", name: "Bihar" },
  { code: "20", name: "Jharkhand" },
  { code: "06", name: "Haryana" },
  { code: "03", name: "Punjab" },
  { code: "34", name: "Puducherry" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "05", name: "Uttarakhand" },
  { code: "18", name: "Assam" },
  { code: "01", name: "Jammu and Kashmir" },
];

export function findStateByCode(code: string): IndianState | undefined {
  return INDIAN_STATES.find((s) => s.code === code.trim());
}
