export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  meta?: Record<string, unknown>;
}

export interface EmailSender {
  send(msg: EmailMessage): Promise<{ messageId: string }>;
}

export interface SmsMessage {
  to: string;
  body: string;
  channel?: "SMS" | "WHATSAPP";
  meta?: Record<string, unknown>;
}

export interface SmsSender {
  send(msg: SmsMessage): Promise<{ messageId: string }>;
}

export interface PaymentInitRequest {
  invoiceId: string;
  invoiceNumber: string;
  amountPaisa: bigint;
  gateway: "SANDBOX_CARD" | "JAZZCASH_MOCK" | "EASYPAISA_MOCK" | "RAAST_MOCK";
  returnUrl: string;
}

export interface PaymentGateway {
  initiatePayment(req: PaymentInitRequest): Promise<{
    gatewayRef: string;
    checkoutUrl: string;
  }>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
  signWebhookPayload(rawBody: string): string;
}

export interface StoredFile {
  storageKey: string;
  publicUrl: string;
  sizeBytes: number;
  mimeType: string;
}

export interface PresignedUploadResult {
  mode: "s3-presigned" | "server-upload";
  storageKey: string;
  uploadUrl: string;
  headers?: Record<string, string>;
}

export interface FileStorage {
  save(params: {
    folder: "public" | "private";
    filename: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFile>;
  read(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  createPresignedUpload?(params: {
    folder: "public" | "private";
    filename: string;
    mimeType: string;
  }): Promise<PresignedUploadResult>;
  getSignedDownloadUrl?(storageKey: string, ttlSeconds?: number): Promise<string | null>;
}

export interface SearchQueryInput {
  q?: string;
  purpose?: string;
  category?: string;
  subType?: string;
  city?: string;
  locality?: string;
  societyId?: string;
  phase?: string;
  block?: string;
  minPriceRupees?: number;
  maxPriceRupees?: number;
  minAreaSqFt?: number;
  maxAreaSqFt?: number;
  bedrooms?: number;
  bathrooms?: number;
  furnished?: boolean;
  condition?: string;
  verifiedOnly?: boolean;
  postedWithinDays?: number;
  sellerType?: "OWNER" | "AGENT";
  amenities?: string[];
  amenitiesMode?: "AND" | "OR";
  bounds?: { minLat: number; maxLat: number; minLng: number; maxLng: number };
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort?: "relevance" | "price_asc" | "price_desc" | "newest" | "area_asc" | "area_desc";
  page: number;
  pageSize: number;
}

export interface SearchEngine {
  searchListings(input: SearchQueryInput): Promise<{
    ids: string[];
    total: number;
    parsedQuery?: {
      normalizedTerms: string[];
      inferredCity?: string;
      inferredMaxPrice?: number;
      inferredCategory?: string;
    };
  }>;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoRepository {
  isPointInPolygon(point: GeoPoint, polygonGeoJson: string): boolean;
  distanceKm(a: GeoPoint, b: GeoPoint): number;
  withinRadius(center: GeoPoint, candidate: GeoPoint, radiusKm: number): boolean;
  detectPolygonOverlap(polygonAGeoJson: string, polygonBGeoJson: string): boolean;
}

export interface AiValuationInput {
  city: string;
  locality?: string;
  category: string;
  subType: string;
  areaSqFt: number;
  bedrooms: number;
  comparables: Array<{
    pricePaisa: bigint;
    areaSqFt: number;
    city: string;
    locality: string;
    subType: string;
  }>;
}

export interface AiValuationOutput {
  status: "COMPLETED" | "INSUFFICIENT_DATA";
  estimatePaisa: bigint | null;
  rangeLowPaisa: bigint | null;
  rangeHighPaisa: bigint | null;
  comparablesCount: number;
  modelVersion: string;
  factors: string[];
  disclaimer: string;
}

export interface AiProvider {
  estimateValuation(input: AiValuationInput): Promise<AiValuationOutput>;
  parseNaturalLanguageSearch(query: string): Promise<{
    city?: string;
    purpose?: string;
    subType?: string;
    maxPriceRupees?: number;
    minAreaSqFt?: number;
    bedrooms?: number;
    keywords: string[];
  }>;
  generateListingDescription(input: {
    title: string;
    city: string;
    locality: string;
    subType: string;
    purpose: string;
    areaLabel: string;
    bedrooms: number;
    bathrooms: number;
    amenities: string[];
  }): Promise<{ en: string; ur: string; source: "RULE_BASED" | "GEMINI" }>;
}

export interface IdentityCheckResult {
  provider: string;
  healthy: boolean;
  verified: boolean;
  reason?: string;
}

export interface IdentityVerifier {
  verifyCnic(cnic: string, fullName: string): Promise<IdentityCheckResult>;
  verifyBusiness(ntnOrSecp: string, businessName: string): Promise<IdentityCheckResult>;
}

export interface VirusScanResult {
  clean: boolean;
  threatName?: string;
  scanner: string;
}

export interface VirusScanner {
  scanBuffer(buffer: Buffer, filename: string, declaredMime: string): Promise<VirusScanResult>;
}
