export type AttestationType = 
  | 'identity'
  | 'credential'
  | 'ownership'
  | 'membership'
  | 'financial'
  | 'social'
  | 'custom';

export type AttestationStatus = 
  | 'pending'
  | 'verified'
  | 'failed'
  | 'expired';

export interface AttestationSchema {
  id: string;
  name: string;
  description: string;
  type: AttestationType;
  requiredFields: string[];
  optionalFields?: string[];
  validationRules?: ValidationRule[];
}

export interface ValidationRule {
  field: string;
  operator: 'equals' | 'contains' | 'greater_than' | 'less_than' | 'regex' | 'exists';
  value?: string | number | boolean;
  pattern?: string;
}

export interface AttestationRequest {
  schemaId: string;
  sourceUrl: string;
  selectors: DataSelector[];
  claims: ClaimDefinition[];
  expiresAt?: number;
  metadata?: Record<string, unknown>;
}

export interface DataSelector {
  id: string;
  type: 'xpath' | 'css' | 'json' | 'regex';
  path: string;
  transform?: DataTransform;
}

export interface DataTransform {
  type: 'extract' | 'hash' | 'compare' | 'range' | 'membership';
  params?: Record<string, unknown>;
}

export interface ClaimDefinition {
  id: string;
  description: string;
  selectorId: string;
  assertion: AssertionType;
  publicOutput: boolean;
}

export type AssertionType = 
  | { type: 'equals'; value: string | number }
  | { type: 'greater_than'; value: number }
  | { type: 'less_than'; value: number }
  | { type: 'in_range'; min: number; max: number }
  | { type: 'contains'; value: string }
  | { type: 'matches'; pattern: string }
  | { type: 'exists' }
  | { type: 'membership'; set: string[] };

export interface Attestation {
  id: string;
  schemaId: string;
  issuer: string;
  subject: string;
  claims: VerifiedClaim[];
  proof: AttestationProof;
  issuedAt: number;
  expiresAt?: number;
  status: AttestationStatus;
  metadata?: Record<string, unknown>;
}

export interface VerifiedClaim {
  id: string;
  description: string;
  verified: boolean;
  publicValue?: string | number | boolean;
  proofHash: string;
}

export interface AttestationProof {
  protocol: 'groth16' | 'plonk' | 'stark';
  proof: string;
  publicSignals: string[];
  verificationKey?: string;
  tlsProof?: TLSProof;
}

export interface TLSProof {
  serverName: string;
  timestamp: number;
  certificateHash: string;
  sessionId: string;
  notarySignature: string;
}

export interface ZkTLSConfig {
  notaryUrl: string;
  proxyUrl?: string;
  timeout?: number;
  maxRetries?: number;
  tlsVersion?: '1.2' | '1.3';
}

export interface ZkTLSSession {
  id: string;
  serverName: string;
  startedAt: number;
  status: 'active' | 'completed' | 'failed';
  requests: ZkTLSRequest[];
}

export interface ZkTLSRequest {
  id: string;
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  body?: string;
  response?: ZkTLSResponse;
  proof?: TLSProof;
}

export interface ZkTLSResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  timestamp: number;
}

export interface VerificationResult {
  valid: boolean;
  attestation?: Attestation;
  errors?: string[];
  verifiedAt: number;
}

export interface ZkAttestConfig {
  zkTLS?: ZkTLSConfig;
  proofSystem?: 'groth16' | 'plonk';
  circuitPath?: string;
  verificationKeyPath?: string;
  cacheTTL?: number;
}

export interface AttestationBuilder {
  setSchema(schema: AttestationSchema): AttestationBuilder;
  setSource(url: string): AttestationBuilder;
  addSelector(selector: DataSelector): AttestationBuilder;
  addClaim(claim: ClaimDefinition): AttestationBuilder;
  setExpiry(timestamp: number): AttestationBuilder;
  setMetadata(metadata: Record<string, unknown>): AttestationBuilder;
  build(): AttestationRequest;
}
