export type EmergencyContact = {
  label: string;
  number: string;
  description: string;
};

// Numbers for India. Verify before release.
export const emergencyContacts: EmergencyContact[] = [
  {
    label: "All-in-one emergency",
    number: "112",
    description: "Police, fire and ambulance",
  },
  {
    label: "Police",
    number: "100",
    description: "Police assistance",
  },
  {
    label: "Fire",
    number: "101",
    description: "Fire and rescue services",
  },
  {
    label: "Ambulance",
    number: "102",
    description: "Emergency medical services",
  },
  {
    label: "Ambulance (many states)",
    number: "108",
    description: "Ambulance service in many states",
  },
  {
    label: "Tourist helpline",
    number: "1363",
    description: "Support and guidance for tourists",
  },
  {
    label: "Women in distress",
    number: "1091",
    description: "Emergency support for women",
  },
];
