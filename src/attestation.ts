import {
  Attestation,
  AttestationRequest,
  AttestationSchema,
  AttestationStatus,
  AttestationBuilder,
  ClaimDefinition,
  DataSelector,
  VerifiedClaim,
  VerificationResult,
} from './types.js';
import { generateAttestationProof, verifyAttestationProof } from './proof.js';

export function generateAttestationId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `attest_${timestamp}_${random}`;
}

export function generateClaimHash(claim: ClaimDefinition, value: unknown): string {
  const data = JSON.stringify({ claim, value });
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16).padStart(16, '0');
}

export function validateSchema(schema: AttestationSchema): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!schema.id || typeof schema.id !== 'string') {
    errors.push('Schema must have a valid id');
  }

  if (!schema.name || typeof schema.name !== 'string') {
    errors.push('Schema must have a valid name');
  }

  if (!schema.type) {
    errors.push('Schema must have a type');
  }

  if (!Array.isArray(schema.requiredFields) || schema.requiredFields.length === 0) {
    errors.push('Schema must have at least one required field');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateRequest(request: AttestationRequest): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!request.schemaId) {
    errors.push('Request must have a schemaId');
  }

  if (!request.sourceUrl) {
    errors.push('Request must have a sourceUrl');
  }

  try {
    new URL(request.sourceUrl);
  } catch {
    errors.push('Invalid sourceUrl format');
  }

  if (!Array.isArray(request.selectors) || request.selectors.length === 0) {
    errors.push('Request must have at least one selector');
  }

  if (!Array.isArray(request.claims) || request.claims.length === 0) {
    errors.push('Request must have at least one claim');
  }

  for (const claim of request.claims) {
    const selectorExists = request.selectors.some(s => s.id === claim.selectorId);
    if (!selectorExists) {
      errors.push(`Claim "${claim.id}" references non-existent selector "${claim.selectorId}"`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export async function createAttestation(
  request: AttestationRequest,
  extractedData: Record<string, unknown>,
  issuer: string,
  subject: string
): Promise<Attestation> {
  const validation = validateRequest(request);
  if (!validation.valid) {
    throw new Error(`Invalid attestation request: ${validation.errors.join(', ')}`);
  }

  const verifiedClaims: VerifiedClaim[] = [];

  for (const claim of request.claims) {
    const value = extractedData[claim.selectorId];
    const verified = evaluateAssertion(claim.assertion, value);
    
    verifiedClaims.push({
      id: claim.id,
      description: claim.description,
      verified,
      publicValue: claim.publicOutput ? formatPublicValue(value) : undefined,
      proofHash: generateClaimHash(claim, value),
    });
  }

  const allClaimsVerified = verifiedClaims.every(c => c.verified);
  
  const proof = await generateAttestationProof(
    request,
    extractedData,
    verifiedClaims
  );

  const attestation: Attestation = {
    id: generateAttestationId(),
    schemaId: request.schemaId,
    issuer,
    subject,
    claims: verifiedClaims,
    proof,
    issuedAt: Date.now(),
    expiresAt: request.expiresAt,
    status: allClaimsVerified ? 'verified' : 'failed',
    metadata: request.metadata,
  };

  return attestation;
}

function evaluateAssertion(assertion: ClaimDefinition['assertion'], value: unknown): boolean {
  if (value === undefined || value === null) {
    return assertion.type === 'exists' ? false : false;
  }

  switch (assertion.type) {
    case 'exists':
      return true;

    case 'equals':
      return value === assertion.value;

    case 'greater_than':
      return typeof value === 'number' && value > assertion.value;

    case 'less_than':
      return typeof value === 'number' && value < assertion.value;

    case 'in_range':
      return typeof value === 'number' && value >= assertion.min && value <= assertion.max;

    case 'contains':
      return typeof value === 'string' && value.includes(assertion.value);

    case 'matches':
      return typeof value === 'string' && new RegExp(assertion.pattern).test(value);

    case 'membership':
      return assertion.set.includes(String(value));

    default:
      return false;
  }
}

function formatPublicValue(value: unknown): string | number | boolean {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

export async function verifyAttestation(attestation: Attestation): Promise<VerificationResult> {
  const errors: string[] = [];

  if (attestation.expiresAt && Date.now() > attestation.expiresAt) {
    errors.push('Attestation has expired');
  }

  if (attestation.status === 'failed') {
    errors.push('Attestation verification failed during creation');
  }

  const proofValid = await verifyAttestationProof(attestation.proof);
  if (!proofValid) {
    errors.push('Proof verification failed');
  }

  const allClaimsVerified = attestation.claims.every(c => c.verified);
  if (!allClaimsVerified) {
    errors.push('Not all claims were verified');
  }

  return {
    valid: errors.length === 0,
    attestation: errors.length === 0 ? attestation : undefined,
    errors: errors.length > 0 ? errors : undefined,
    verifiedAt: Date.now(),
  };
}

export function isAttestationExpired(attestation: Attestation): boolean {
  if (!attestation.expiresAt) return false;
  return Date.now() > attestation.expiresAt;
}

export function getAttestationStatus(attestation: Attestation): AttestationStatus {
  if (isAttestationExpired(attestation)) return 'expired';
  return attestation.status;
}

export class AttestationRequestBuilder implements AttestationBuilder {
  private schema?: AttestationSchema;
  private sourceUrl?: string;
  private selectors: DataSelector[] = [];
  private claims: ClaimDefinition[] = [];
  private expiresAt?: number;
  private metadata?: Record<string, unknown>;

  setSchema(schema: AttestationSchema): AttestationBuilder {
    this.schema = schema;
    return this;
  }

  setSource(url: string): AttestationBuilder {
    this.sourceUrl = url;
    return this;
  }

  addSelector(selector: DataSelector): AttestationBuilder {
    this.selectors.push(selector);
    return this;
  }

  addClaim(claim: ClaimDefinition): AttestationBuilder {
    this.claims.push(claim);
    return this;
  }

  setExpiry(timestamp: number): AttestationBuilder {
    this.expiresAt = timestamp;
    return this;
  }

  setMetadata(metadata: Record<string, unknown>): AttestationBuilder {
    this.metadata = metadata;
    return this;
  }

  build(): AttestationRequest {
    if (!this.schema) {
      throw new Error('Schema is required');
    }
    if (!this.sourceUrl) {
      throw new Error('Source URL is required');
    }
    if (this.selectors.length === 0) {
      throw new Error('At least one selector is required');
    }
    if (this.claims.length === 0) {
      throw new Error('At least one claim is required');
    }

    return {
      schemaId: this.schema.id,
      sourceUrl: this.sourceUrl,
      selectors: this.selectors,
      claims: this.claims,
      expiresAt: this.expiresAt,
      metadata: this.metadata,
    };
  }
}

export function createAttestationBuilder(): AttestationBuilder {
  return new AttestationRequestBuilder();
}
