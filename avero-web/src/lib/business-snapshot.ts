import type { Business } from "@/lib/businessTypes";

let businesses: Business[] = [];

export function getBusinessSnapshot(): Business[] {
  return businesses;
}

export function setBusinessSnapshot(value: Business[]): void {
  businesses = value;
}
