import type { Collection } from "@/types/Collection";
import type { PropertyAddress } from "@/types/Property";
import { getUpcomingCollections } from "@/utils/collections";

const COUNCIL_API_URL =
  "https://cms.northnorthants.gov.uk/bin-collection-search";

export async function searchProperties(
  postcode: string
): Promise<PropertyAddress[]> {
  const normalizedPostcode = postcode.trim().toUpperCase().replace(/\s+/g, " ");
  if (!normalizedPostcode) {
    throw new Error("Enter a postcode to search for an address.");
  }

  const response = await fetch(
    `${COUNCIL_API_URL}/premiselist/${encodeURIComponent(normalizedPostcode)}`
  );

  if (!response.ok) {
    throw new Error(`Failed to search addresses: ${response.status}`);
  }

  const data: unknown = await response.json();

  if (
    typeof data !== "object" ||
    data === null ||
    !("data" in data) ||
    !Array.isArray(data.data) ||
    !data.data.every(isPropertyAddress)
  ) {
    throw new Error("The council API returned an invalid address list.");
  }

  return data.data.map((property) => ({
    uprn: property.UPRN,
    address: property.Address,
  }));
}

export async function getCollections(uprn: string): Promise<Collection[]> {
  if (!/^\d+$/.test(uprn)) {
    throw new Error("A valid UPRN is required to load collection dates.");
  }

  const today = new Date();

  const endDate = new Date();
  endDate.setDate(endDate.getDate() + 30);

  const fromDate = today.toISOString().split("T")[0];

  const toDate = endDate.toISOString().split("T")[0];

  const response = await fetch(
    `${COUNCIL_API_URL}/calendarevents/${encodeURIComponent(uprn)}/${fromDate}/${toDate}`
  );

  if (!response.ok) {
    throw new Error(`Failed to load collections: ${response.status}`);
  }

  const data: unknown = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("The council API returned an invalid collection list.");
  }

  const collections = data.filter(isCollection);

  if (collections.length !== data.length) {
    throw new Error("The council API returned an invalid collection list.");
  }

  return getUpcomingCollections(collections);
}

function isPropertyAddress(
  value: unknown
): value is { UPRN: string; Address: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "UPRN" in value &&
    typeof value.UPRN === "string" &&
    /^\d+$/.test(value.UPRN) &&
    "Address" in value &&
    typeof value.Address === "string" &&
    value.Address.trim().length > 0
  );
}

function isCollection(value: unknown): value is Collection {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "title" in value &&
    typeof value.title === "string" &&
    "start" in value &&
    typeof value.start === "string"
  );
}
