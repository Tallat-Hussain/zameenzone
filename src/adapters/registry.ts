import {
  AiProvider,
  EmailSender,
  FileStorage,
  GeoRepository,
  IdentityVerifier,
  PaymentGateway,
  SearchEngine,
  SmsSender,
  VirusScanner,
} from "./interfaces";
import { HybridAiProvider } from "./local/ai-provider";
import { LocalDiskFileStorage } from "./local/file-storage";
import { TurfGeoRepository } from "./local/geo-repository";
import { SandboxIdentityVerifier } from "./local/identity-verifier";
import { LocalOutboxEmailSender, LocalOutboxSmsSender } from "./local/outbox";
import { SandboxPaymentGateway } from "./local/payment-gateway";
import { PostgresSearchEngine } from "./postgres/search-engine";
import { LocalVirusScanner } from "./local/virus-scanner";

export interface AdapterRegistry {
  emailSender: EmailSender;
  smsSender: SmsSender;
  paymentGateway: PaymentGateway;
  fileStorage: FileStorage;
  searchEngine: SearchEngine;
  geoRepository: GeoRepository;
  aiProvider: AiProvider;
  identityVerifier: IdentityVerifier;
  virusScanner: VirusScanner;
}

let singleton: AdapterRegistry | null = null;

/**
 * Central port-to-adapter registry.
 * To swap in SES/Twilio/JazzCash-Live/S3/OpenSearch/PostGIS/ClamAV, replace the adapter instance here.
 */
export function getAdapters(): AdapterRegistry {
  if (!singleton) {
    singleton = {
      emailSender: new LocalOutboxEmailSender(),
      smsSender: new LocalOutboxSmsSender(),
      paymentGateway: new SandboxPaymentGateway(),
      fileStorage: new LocalDiskFileStorage(),
      searchEngine: new PostgresSearchEngine(),
      geoRepository: new TurfGeoRepository(),
      aiProvider: new HybridAiProvider(),
      identityVerifier: new SandboxIdentityVerifier(),
      virusScanner: new LocalVirusScanner(),
    };
  }
  return singleton;
}
